/**
 * Sound bench. Renders the real mixing desk through OfflineAudioContext, measures it and draws it, so that audio can be
 * reviewed without ears; open the page by hand and press "ligar som" to play with the live system.
 *
 *   window.__report            numbers and a list of failed checks
 *   window.__show(page)        'engine' | 'sfx' | 'music' | 'mix'
 */
import type { HornType, MusicTrack, SfxName, Surface } from '../src/core/contracts';
import { chroma, measure, spectrum, type Measured } from '../src/audio/analysis';
import { bake } from '../src/audio/bake';
import { Bank } from '../src/audio/bank';
import { createAudio, SoundStage } from '../src/audio/index';
import { tuneOf } from '../src/audio/player';
import { SFX } from '../src/audio/sfx';
import { SONGS } from '../src/audio/songs';

const SR = 44100;
const NOTES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
type Take = { name: string; ch: Float32Array[]; m: Measured; note?: string };
type Page = 'engine' | 'sfx' | 'music' | 'mix';
const takes: Record<Page, Take[]> = { engine: [], sfx: [], music: [], mix: [] };
const failures: string[] = [];
const bank = new Bank(bake);

const check = (ok: boolean, what: string) => {
  if (!ok) failures.push(what);
};

/** Renders `seconds` of the full desk; `frame` runs at 40 Hz of audio time. */
async function render(seconds: number, setup: (s: SoundStage) => void | Promise<void>, frame?: (s: SoundStage, t: number) => void): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * SR), SR), stage = new SoundStage(ctx, bank);
  stage.rig.tick();
  await setup(stage);
  stage.tick();
  const step = 0.025;
  for (let t = step; t < seconds - 0.02; t += step) {
    void ctx.suspend(t).then(() => {
      frame?.(stage, t);
      stage.tick();
      void ctx.resume();
    });
  }
  const out = await ctx.startRendering();
  return [out.getChannelData(0), out.getChannelData(1)];
}

function keep(page: Page, name: string, ch: Float32Array[], note?: string): Measured {
  const m = measure(ch, SR);
  takes[page].push({ name, ch, m, note });
  check(m.finite, `${name}: not finite`);
  check(m.peak < 0.98, `${name}: clips (${m.peak.toFixed(3)})`);
  check(m.momentary > -45, `${name}: silent (${m.momentary.toFixed(1)} LUFS)`);
  check(m.dc < 0.003, `${name}: DC offset ${m.dc.toFixed(4)}`);
  return m;
}

/** Idle, full pull, lift-off with crackles, boosted pull, back to idle. */
function drive(t: number, level: number) {
  if (t < 1) return { rpm: 0, load: 0, boost: 0, speed: 0, level };
  if (t < 4) return { rpm: 0.1 + 0.85 * ((t - 1) / 3) ** 0.7, load: 1, boost: 0, speed: (t - 1) * 5, level };
  if (t < 5.6) return { rpm: 0.95 - (t - 4) * 0.31, load: 0, boost: 0, speed: 15, level };
  if (t < 7.2) return { rpm: 0.45 + (t - 5.6) * 0.34, load: 1, boost: 1, speed: 19, level };
  return { rpm: Math.max(0, 1 - (t - 7.2) * 1.4), load: 0, boost: 0, speed: Math.max(0, 18 - (t - 7.2) * 9), level };
}

async function run(want: Page[]) {
  if (want.includes('engine')) {
    for (let level = 0; level < 5; level++) {
      const ch = await render(9, (s) => s.engine.start(), (s, t) => s.engine.set(drive(t, level)));
      keep('engine', `motor ${level}`, ch, 'marcha lenta | aceleração | desaceleração | turbo | marcha lenta');
    }
  }
  if (want.includes('sfx')) {
    for (const name of Object.keys(SFX) as SfxName[]) {
      const len = bank.get(new OfflineAudioContext(1, 1, SR), `sfx:${name}:0`)!.duration;
      keep('sfx', name, await render(Math.max(0.5, len + 0.25), (s) => s.shots.play(name)));
    }
    for (const type of ['bibi', 'boi', 'barco', 'toada'] as HornType[]) {
      keep('sfx', `buzina ${type}`, await render(2.4, (s) => s.horn.set(true, type), (s, t) => t > 1.2 && s.horn.set(false, type)));
    }
  }
  if (want.includes('music')) {
    for (const track of Object.keys(SONGS) as Exclude<MusicTrack, 'none'>[]) {
      const tune = tuneOf(track), ch = await render(20, (s) => s.music.set(track, 1));
      const m = keep('music', track, ch, `${tune.bpm} bpm, ${tune.bars} compassos, ${tune.length.toFixed(0)} s`);
      const scale = SONGS[track].scale.split(' '), inKey = chroma(ch[0], SR).reduce((a, v, i) => a + (scale.includes(NOTES[i]) ? v : 0), 0);
      takes.music[takes.music.length - 1].note += `, ${(inKey * 100).toFixed(0)}% no tom`;
      check(inKey > 0.85, `${track}: only ${(inKey * 100).toFixed(0)}% in key`);
      check(m.onsets > 2, `${track}: no rhythm`);
      check(tune.bars >= 48, `${track}: too short`);
    }
    const loud = takes.music.map((t) => t.m.loudness);
    check(Math.max(...loud) - Math.min(...loud) < 4, `tracks differ by ${(Math.max(...loud) - Math.min(...loud)).toFixed(1)} LU`);
  }
  if (want.includes('mix')) {
    const surfaces: Surface[] = ['asphalt', 'dirt', 'wood', 'grass', 'water', 'metal'];
    keep('mix', 'pneus: 6 pisos, rodando e derrapando', await render(18, () => undefined, (s, t) => {
      const k = Math.min(5, Math.floor(t / 3)), u = t - k * 3;
      s.tyres.set(u > 1.6 ? 0.9 : 0, surfaces[k], 14);
    }));
    const beds = ['river', 'forest', 'city', 'crowd', 'rain', 'wind', 'night'] as const;
    keep('mix', 'ambiente: rio, mata, cidade, torcida, chuva, vento, noite', await render(28, () => undefined, (s, t) => {
      const k = beds[Math.min(6, Math.floor(t / 4))], on = (b: string) => (k === b ? 1 : 0);
      s.ambience.set({ river: on('river'), forest: on('forest') + on('night'), city: on('city'), crowd: on('crowd'), rain: on('rain'), wind: on('wind'), night: on('night') });
    }));
    keep('mix', 'caminhão do gás sobre a toada', await render(14, (s) => s.music.set('city', 0.8), (s, t) => s.gasTruck(t > 3 && t < 11)));
    keep('mix', 'troca de música: menu, cidade, festival', await render(16, (s) => s.music.set('menu', 1), (s, t) => s.music.set(t < 5 ? 'menu' : t < 10.5 ? 'city' : 'festival', 1)));
    const cues: [number, SfxName][] = [[2, 'jobAccept'], [3.4, 'load'], [5, 'nearMiss'], [6.2, 'combo'], [7.1, 'crash'], [8.3, 'cargoDrop'], [10, 'boost'], [12, 'jobDone'], [12.4, 'cash'], [15, 'explosion'], [16.5, 'crowdCheer'], [18, 'levelUp']];
    let next = 0;
    keep('mix', 'jogo completo: música, motor, pneus, ambiente e efeitos', await render(22, async (s) => {
      s.music.set('city', 0.9);
      await s.engine.start();
    }, (s, t) => {
      const u = (t * 0.7) % 9;
      s.engine.set(drive(u, 3));
      s.tyres.set(u > 4 && u < 5 ? 0.8 : 0.05, 'asphalt', 14);
      s.ambience.set({ river: 0.4, forest: 0, city: 0.8, crowd: 0.1, night: 0, rain: 0, wind: 0.3 });
      while (next < cues.length && t >= cues[next][0]) s.shots.play(cues[next++][1]);
    }));
  }
}

// ---------------------------------------------------------------- drawing

const canvas = document.createElement('canvas');

function spectrogram(g: CanvasRenderingContext2D, t: Take, x: number, y: number, w: number, h: number) {
  const mono = t.ch[0], strip = Math.round(h * 0.22), img = g.createImageData(w, h - strip), N = 1024, top = 14000, low = 40;
  g.fillStyle = '#0c0f16';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#58d6a0';
  const per = mono.length / w;
  for (let i = 0; i < w; i++) {
    let lo = 0, hi = 0;
    for (let k = Math.floor(i * per); k < (i + 1) * per; k++) {
      lo = Math.min(lo, mono[k]);
      hi = Math.max(hi, mono[k]);
    }
    g.fillRect(x + i, y + strip / 2 - (hi * strip) / 2, 1, Math.max(1, ((hi - lo) * strip) / 2));
    const m = spectrum(mono, Math.max(0, Math.floor(i * per) - N / 2), N);
    for (let j = 0; j < img.height; j++) {
      const f0 = low * (top / low) ** (1 - (j + 1) / img.height), f1 = low * (top / low) ** (1 - j / img.height);
      let v = 0;
      for (let b = Math.floor((f0 * N) / SR); b <= Math.max((f0 * N) / SR, (f1 * N) / SR - 1); b++) v = Math.max(v, m[b]);
      const q = Math.min(1, Math.max(0, (20 * Math.log10(v + 1e-9) + 86) / 80)), o = (j * w + i) * 4;
      img.data[o] = 255 * Math.min(1, q * 1.7) * q;
      img.data[o + 1] = 235 * q * q;
      img.data[o + 2] = 110 * q + 260 * q * (1 - q);
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, x, y + strip);
  g.font = '12px sans-serif';
  g.fillStyle = '#fff';
  g.fillText(t.name, x + 5, y + strip + 14);
  g.fillStyle = '#ffd27a';
  g.font = '10px sans-serif';
  g.fillText(`pico ${t.m.peak.toFixed(2)}  ${t.m.momentary.toFixed(0)} LUFS  ${Math.round(t.m.centroid)} Hz${w > 300 ? `  média ${t.m.loudness.toFixed(1)} LUFS  ${t.m.onsets.toFixed(1)} ataques/s  ${t.note ?? ''}` : ''}`, x + 5, y + strip + 27);
}

function show(page: Page) {
  const list = takes[page], cols = page === 'sfx' ? 8 : 1, rows = Math.ceil(list.length / cols), W = innerWidth, H = innerHeight;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!, w = Math.floor(W / cols), h = Math.floor(H / Math.max(1, rows));
  list.forEach((t, i) => spectrogram(g, t, (i % cols) * w, Math.floor(i / cols) * h, w - 3, h - 3));
}

// ---------------------------------------------------------------- live desk

function liveDesk() {
  const audio = createAudio(), s = { rpm: 0, load: 0, boost: 0, level: 2, speed: 0, slip: 0, intensity: 0.7, river: 0, forest: 0, city: 0, crowd: 0, night: 0, rain: 0, wind: 0 };
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#141a24;color:#fff;font:14px sans-serif;padding:12px';
  const button = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:2px;padding:6px 9px';
    b.onclick = fn;
    box.append(b);
    return b;
  };
  let track: MusicTrack = 'none', motor = false, gas = false;
  button('ligar som', () => void audio.unlock());
  for (const t of ['none', 'menu', 'garage', 'city', 'race', 'festival'] as MusicTrack[]) button(`música ${t}`, () => (track = t));
  for (const h of ['bibi', 'boi', 'barco', 'toada'] as HornType[]) {
    const b = button(`buzina ${h}`, () => undefined);
    b.onpointerdown = () => audio.horn(true, h);
    b.onpointerup = b.onpointerleave = () => audio.horn(false, h);
  }
  button('motor', () => (motor = !motor));
  button('caminhão do gás', () => audio.gasJingle((gas = !gas)));
  button('pausa', () => audio.setPaused(true));
  button('continuar', () => audio.setPaused(false));
  box.append(document.createElement('hr'));
  for (const n of Object.keys(SFX) as SfxName[]) button(n, () => audio.play(n));
  box.append(document.createElement('hr'));
  for (const k of Object.keys(s) as (keyof typeof s)[]) {
    const l = document.createElement('label'), r = document.createElement('input');
    r.type = 'range';
    r.max = k === 'level' ? '4' : k === 'speed' ? '30' : '1';
    r.step = k === 'level' ? '1' : '0.01';
    r.value = String(s[k]);
    r.oninput = () => (s[k] = Number(r.value));
    l.style.cssText = 'display:inline-block;width:230px';
    l.append(`${k} `, r);
    box.append(l);
  }
  document.body.append(box);
  const frame = () => {
    audio.music(track, s.intensity);
    audio.engine(motor ? s : null);
    audio.tires(s.slip, 'asphalt', s.speed);
    audio.ambience(s);
    requestAnimationFrame(frame);
  };
  frame();
}

const params = new URLSearchParams(location.search), w = window as unknown as Record<string, unknown>;
document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
if (params.has('live')) {
  liveDesk();
  w.__ready = true;
} else {
  document.body.append(canvas);
  const pages = (params.get('pages')?.split(',') ?? ['engine', 'sfx', 'music', 'mix']) as Page[];
  void run(pages).then(() => {
    const table = (p: Page) => Object.fromEntries(takes[p].map((t) => [t.name, `peak ${t.m.peak.toFixed(2)} | ${t.m.momentary.toFixed(1)} / ${t.m.loudness.toFixed(1)} LUFS | ${Math.round(t.m.centroid)} Hz | ${t.m.onsets.toFixed(1)}/s | dc ${t.m.dc.toFixed(5)}${t.note && p === 'music' ? ` | ${t.note}` : ''}`]));
    w.__report = { ok: failures.length === 0, failures, ...Object.fromEntries(pages.map((p) => [p, table(p)])) };
    w.__show = show;
    show(pages[0]);
    w.__ready = true;
  }, (e: unknown) => {
    w.__report = { ok: false, failures: [String(e), (e as Error).stack] };
    w.__ready = true;
  });
}
