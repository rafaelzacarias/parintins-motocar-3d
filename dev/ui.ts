/**
 * Interface bench with mock data; no WebGL.
 *   /dev/ui.html?screen=hud|title|offline|loading|slots|erase|team|side|look|difficulty|overwrite|phone|map|see|active|help|pause|settings|controls|photo|album|shop|paint
 *               |horn|extras|mirror|summary|dialogue|outro|farewell|speech|ending|result|fail|levelup|chapter|feedback|touch|request|bulletin|art|cast|wardrobe
 *   screen=request&touch=1&job=pax&bonus=25 or screen=bulletin&touch=1&job=fish; &text=... overrides either message.
 *   screen=farewell &who=0..27 &cross=1; screen=speech &x=0..1 &y=0..1 (where the head is) &name=... &text=... &aboard=1
 *   &lang=pt|en &night=1 &save=0..3 (games saved) &sex=f &part=hair|wear (of the mirror) &static=1 (freeze the fake drive) &job=gas|pax|fish|lanche|flau|race|none &menu=1 (offers from the menu) &combo=3 &warn=fuel &prompt=1
 *   &offline=get|half|fail|no|ask|menu|iphone|done|app|app-get|app-fail|new (playing without internet; the title mentions it only with this)
 *   window.__go("screen=shop&lang=en", ms) switches scene without reloading and shows it `ms` later.
 *   ?host=1 runs every scene in a disposable frame instead; there &size=844x390 picks the viewport, scaled to fit.
 *   window.__check() drives menus, dialogue, phone, shop and touch with synthetic input and lists what failed.
 *   With &vt=1 time is virtual: timers, frames and CSS animations are stepped to exactly `ms`, so captures of
 *   short-lived things (stamps, pops, title cards) do not depend on how busy the machine is.
 */
import type { SfxName } from '../src/core/contracts';
import { setLang, setSex, tr, type Lang } from '../src/core/lang';
import { CLIENTS, tint, TOURISTS } from '../src/game/cast';
import { JOBS, LEVELS, SPEAKERS, STORY, type Speaker } from '../src/game/data';
import { GOODS } from '../src/game/goods';
import { newSave, SLOTS } from '../src/game/progress';
import type { JobOffer, LifeStats, Settings, VehicleStats } from '../src/game/types';
import { createUi } from '../src/ui';
import { logo, motocarSvg, oxSvg, setDriver } from '../src/ui/art';
import type { Blip, GameUi, HudState, JobHud, Offline, ShopState } from '../src/ui/contracts';
import { bottomSvg, driverFace, topSvg } from '../src/ui/driver';
import { localPortrait } from '../src/ui/faces';
import { icon, ICONS } from '../src/ui/icons';
import { portrait } from '../src/ui/portraits';
import { BOTTOMS, defaultLook, type DriverLook, HAIRS, HATS, TOPS } from '../src/vehicle/look';
import { Layout } from '../src/world/layout';

const w = window as unknown as Record<string, unknown>;
const L = new Layout();
const start = L.place('deposito_gas').stop;
const goal = L.place('mercado').stop;
const route = L.route(start.x, start.z, goal.x, goal.z).points;
let run = 0;

// ------------------------------------------------------------ virtual clock

const realFrame = requestAnimationFrame.bind(window);
const nextFrame = () => new Promise<void>((r) => realFrame(() => r()));
const vt = new URLSearchParams(location.search).get('vt') === '1';
let vnow = 1000;
if (vt) {
  let ids = 1;
  let timers: { id: number; at: number; fn: () => void }[] = [];
  let frames = new Map<number, FrameRequestCallback>();
  const born = new Map<Animation, number>();
  const fake = {
    setTimeout: (fn: (...a: unknown[]) => void, ms = 0, ...a: unknown[]) => (timers.push({ id: ++ids, at: vnow + ms, fn: () => fn(...a) }), ids),
    clearTimeout: (id: number) => void (timers = timers.filter((t) => t.id !== id)),
    requestAnimationFrame: (fn: FrameRequestCallback) => (frames.set(++ids, fn), ids),
    cancelAnimationFrame: (id: number) => void frames.delete(id),
  };
  // Installed only while stepping: the capture tool needs the real timers in between.
  const real = { setTimeout: window.setTimeout, clearTimeout: window.clearTimeout, requestAnimationFrame: window.requestAnimationFrame, cancelAnimationFrame: window.cancelAnimationFrame };
  const realNow = performance.now.bind(performance);
  w.__virtual = (on: boolean) => {
    Object.assign(window, on ? fake : real);
    performance.now = on ? () => vnow : realNow;
  };
  const adopt = () => {
    for (const a of document.getAnimations()) if (!born.has(a)) born.set(a, vnow);
  };
  w.__run = async (ms: number) => {
    const end = vnow + ms;
    adopt();
    for (let k = 0; vnow < end; k++) {
      vnow += 16;
      for (const t of timers.filter((x) => x.at <= vnow).sort((a, b) => a.at - b.at)) {
        timers = timers.filter((x) => x !== t);
        t.fn();
        await null;
        await null;
      }
      const now = [...frames.values()];
      frames = new Map();
      for (const f of now) f(vnow);
      if (k % 4 === 0) adopt();
      await null;
    }
    const settle = () => {
      adopt();
      for (const [a, t] of born) {
        a.pause();
        a.currentTime = vnow - t;
      }
    };
    settle();
    await nextFrame();
    await nextFrame();
    const late = [...frames.values()];
    frames = new Map();
    for (const f of late) f(vnow);
    settle();
    await nextFrame();
  };
}

/** Painted stand-in for the 3D view, bright and busy enough to judge legibility. */
const cv = document.createElement('canvas');
cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
function backdrop(night: boolean) {
  const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
  const g = cv.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, H * 0.55);
  (night ? ['#070d22', '#1a2350', '#4a2a4f'] : ['#4aa3e0', '#a8d8ee', '#ffe9b8']).forEach((c, i) => sky.addColorStop(i / 2, c));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const hz = H * 0.5;
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = night ? '#0d2418' : '#3c8a4e';
  for (let x = -40; x < W + 40; x += 26) {
    g.beginPath();
    g.arc(x, hz - 12, 26 + r() * 26, 0, 7);
    g.fill();
  }
  const road = (y: number) => 0.06 + ((y - hz) / (H - hz)) * 0.72;
  g.fillStyle = night ? '#1d2b22' : '#7f9b56';
  g.fillRect(0, hz, W, H - hz);
  g.fillStyle = night ? '#23282c' : '#6d6a66';
  g.beginPath();
  g.moveTo(W * (0.5 - road(hz) / 2), hz);
  g.lineTo(W * (0.5 + road(hz) / 2), hz);
  g.lineTo(W * (0.5 + road(H)), H);
  g.lineTo(W * (0.5 - road(H)), H);
  g.fill();
  g.fillStyle = '#ffe9a8';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) ** 2.2, b = a + 0.03 + a * 0.12;
    g.beginPath();
    g.moveTo(W * 0.5 - 2 - a * 9, hz + (H - hz) * a);
    g.lineTo(W * 0.5 + 2 + a * 9, hz + (H - hz) * a);
    g.lineTo(W * 0.5 + 3 + b * 9, hz + (H - hz) * b);
    g.lineTo(W * 0.5 - 3 - b * 9, hz + (H - hz) * b);
    g.fill();
  }
  const cols = ['#e8b04a', '#d8573c', '#4f9bd0', '#f3e4c0', '#58a86c', '#c86fa0', '#f07f3c'];
  for (const side of [-1, 1]) for (let i = 7; i >= 0; i--) {
    const d = (8 - i) / 8, h = H * (0.1 + 0.5 * d * d), bw = W * (0.05 + 0.2 * d * d);
    const x = W * 0.5 + side * W * (0.05 + 0.5 * d * d * 1.25) - (side < 0 ? bw : 0), y = hz + (H - hz) * d * d * 0.55;
    g.fillStyle = cols[Math.floor(r() * 7)];
    g.globalAlpha = night ? 0.35 : 1;
    g.fillRect(x, y - h, bw, h);
    g.fillStyle = '#7d3a22';
    g.fillRect(x - 4, y - h - h * 0.12, bw + 8, h * 0.14);
    g.globalAlpha = 1;
    g.fillStyle = night ? '#ffd36b' : '#2e4a5e';
    for (let k = 0; k < 2; k++) g.fillRect(x + bw * (0.16 + k * 0.42), y - h * 0.72, bw * 0.24, h * 0.3);
  }
  const u = H / 720;
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.ellipse(W / 2, H * 0.79, 92 * u, 18 * u, 0, 0, 7);
  g.fill();
  g.fillStyle = '#d7141a';
  g.fillRect(W / 2 - 66 * u, H * 0.63, 132 * u, 60 * u);
  g.fillStyle = '#222';
  g.fillRect(W / 2 - 74 * u, H * 0.71, 20 * u, 58 * u);
  g.fillRect(W / 2 + 54 * u, H * 0.71, 20 * u, 58 * u);
  g.fillStyle = '#4b8fd6';
  for (let i = -1; i < 2; i++) g.fillRect(W / 2 + i * 40 * u - 16 * u, H * 0.565, 32 * u, 50 * u);
}

/** Everything the driver may look like: hair by hat for him and for her, then every garment, on its hanger and in the saddle. */
function wardrobeSheet() {
  document.body.style.cssText = 'margin:0;background:#2c5a44;overflow:auto';
  const as = (o: Partial<DriverLook>, team: 'garantido' | 'caprichoso') => ({ ...defaultLook(team), ...o }) as DriverLook;
  const row = (cells: string[]) => `<div style="white-space:nowrap">${cells.join('')}</div>`;
  const heads = (['m', 'f'] as const).map((sex, s) => HATS.map((h, j) => row(HAIRS.map((x, i) => driverFace(as({ sex, hat: h.id, hair: x.id, skin: (['p2', 'p4', 'p6', 'p8'] as const)[(i + j) % 4], dye: (['preto', 'castanho', 'loiro', 'ruivo', 'boi'] as const)[(i + s) % 5], top: TOPS[(i + j) % 6].id, cloth: (['boi', 'branco', 'amarelo', 'verde'] as const)[i % 4] }, s ? 'caprichoso' : 'garantido'), s ? 'caprichoso' : 'garantido').s))).join('')).join('');
  const rides = (['m', 'f'] as const).map((sex, s) => row(HAIRS.map((x, i) => {
    setDriver(as({ sex, hair: x.id, hat: HATS[i % 5].id, top: TOPS[i % 6].id, bottom: BOTTOMS[i % 4].id, cloth: i % 2 ? 'amarelo' : 'boi', skin: 'p4', dye: i % 2 ? 'castanho' : 'preto' }, s ? 'caprichoso' : 'garantido'), s ? 'caprichoso' : 'garantido');
    return motocarSvg('mc').s;
  }))).join('');
  const garb = row([...TOPS.flatMap((x) => (['boi', 'branco'] as const).map((cloth) => topSvg(as({ top: x.id, cloth }, 'garantido'), 'garantido').s)), ...BOTTOMS.map((x) => bottomSvg(as({ bottom: x.id }, 'garantido'), 'garantido').s)]);
  document.body.innerHTML = `<style>.face{width:118px;border-radius:50%;border:3px solid #fff3dc;margin:2px}.mc{width:240px}.garb{width:88px}</style>${heads}${garb}${rides}`;
}

/** Contact sheet of every icon, portrait and illustration. */
function artSheet() {
  document.body.style.cssText = 'margin:0;background:#2c5a44;color:#fff3dc;font:600 11px "Baloo 2 Variable";overflow:auto';
  document.body.innerHTML = `<style>.ic{width:40px;height:40px}.i{display:inline-block;width:62px;text-align:center;margin:3px}.face{width:150px;border-radius:50%;border:5px solid #fff3dc}.logo{width:640px}.ox{width:250px}.crest{width:330px}.mc{width:320px}</style>
  <div style="display:flex">${logo()}<div>${motocarSvg('mc')}<br>${oxSvg('garantido')}${oxSvg('caprichoso')}</div></div>
  <div>${(Object.keys(SPEAKERS) as Speaker[]).map((s) => portrait(s, 'caprichoso')).join('')}</div>
  <div>${oxSvg('garantido', 'crest')}${oxSvg('caprichoso', 'crest')}</div>
  <div style="background:#10201a;padding:6px">${Object.keys(ICONS).map((k) => `<span class="i">${icon(k)}<br>${k}</span>`).join('')}</div>`;
}

const LOCALS = [...CLIENTS, ...TOURISTS];

/** Every regular, pleased and not so pleased. */
function castSheet() {
  document.body.style.cssText = 'margin:0;background:#2c5a44;color:#fff3dc;font:700 13px "Baloo 2 Variable";overflow:auto';
  document.body.innerHTML = `<style>.face{width:104px;border-radius:50%;border:4px solid #fff3dc}.i{display:inline-block;width:230px;text-align:center;margin:6px 2px}</style>
  ${LOCALS.map((l) => `<span class="i">${localPortrait(l.look, tint(l.look))}${localPortrait(l.look, tint(l.look), true)}<br>${l.name}</span>`).join('')}`;
}

function scene(search: string) {
  const q = new URLSearchParams(search);
  const screen = q.get('screen') ?? 'title';
  const boi = q.get('boi') ?? (screen === 'outro' ? 'Caprichoso' : 'Garantido');
  const team = boi.toLowerCase() === 'caprichoso' ? 'caprichoso' : 'garantido';
  if (screen === 'art') return artSheet();
  if (screen === 'cast') return castSheet();
  if (screen === 'wardrobe') return wardrobeSheet();
  const lang = (q.get('lang') as Lang) || 'pt';
  const pt = lang === 'pt';
  const night = q.get('night') === '1';
  const me = ++run;
  document.querySelectorAll('.mpui').forEach((n) => n.remove());
  setLang(lang);
  backdrop(night);

  const stats: LifeStats = { jobs: 43, perfect: 17, earned: 8420, distance: 128400, bestCombo: 18250, bestAir: 2.4, topSpeed: 98, smashed: 212, gas: 96, pax: 38, playSeconds: 14520 };
  const sex = q.get('sex') === 'f' ? 'f' : 'm';
  setSex(sex);
  const me3: DriverLook = sex === 'f' ? { sex, skin: 'p4', hair: 'liso', dye: 'castanho', hat: 'palha', top: 'pesca', cloth: 'verde', bottom: 'jeans' } : defaultLook('garantido');
  const saves = [
    { ...newSave('garantido', me3), day: 4, level: 3, money: 640, stats },
    { ...newSave('caprichoso', { ...defaultLook('caprichoso'), sex: 'f', hair: 'cacheado', hat: 'nada', dye: 'boi', top: 'regata', cloth: 'branco' } as DriverLook, 'hard'), day: 23, level: 8, money: 12480, finished: true, stats: { ...stats, playSeconds: 41200 } },
    { ...newSave('garantido', { ...defaultLook('garantido'), skin: 'p7', hair: 'black', hat: 'faixa', top: 'camiseta', cloth: 'amarelo' } as DriverLook), day: 2, level: 1, money: 12, stats: { ...stats, playSeconds: 840 } },
  ];
  const settings: Settings = { lang, quality: 'auto', master: 0.8, music: 0.6, sfx: 0.9, cameraShake: true, invertY: false, analytics: true, units: 'kmh', fov: 64, touch: screen === 'touch' || q.get('touch') === '1' ? 'on' : 'auto', rival: 'classic', relaxed: false, saver: 'auto' };

  const job: JobHud = {
    kind: 'gas', icon: 'gas', keep: 'fresh', title: STORY[0].title[lang], client: 'Depósito Boto Gás', timeLeft: 84, timeTotal: 150, pay: 86,
    stops: [{ label: pt ? 'Pegar 4 botijões' : 'Load 4 canisters', done: true }, { label: 'Rua Sá Peixoto, 214', done: true }, { label: 'Rua Cordovil, 88', done: false }, { label: 'Av. Amazonas, 310', done: false }, { label: 'Rua Maués, 45', done: false }],
    cargo: { total: 4, aboard: 2, delivered: 1, integrity: 0.72 }, mood: null, fresh: null, race: null,
  };
  const jobs: Record<string, JobHud> = {
    gas: job,
    pax: { ...job, kind: 'pax', icon: 'pax', title: STORY[2].title[lang], client: 'Tia Nazaré', cargo: null, mood: 0.78, stops: [{ label: pt ? 'Pegar a galera' : 'Pick up the crew', done: true }, { label: 'Cidade Garantido', done: false }] },
    fish: { ...job, kind: 'fish', icon: 'fish', title: STORY[1].title[lang], client: 'Dona Socorro', cargo: { total: 3, aboard: 3, delivered: 0, integrity: 0.9 }, fresh: 0.3, timeLeft: 9, stops: [{ label: 'Mercado Municipal', done: true }, { label: 'Peixaria da Dona Socorro', done: false }] },
    lanche: { ...job, kind: 'lanche', icon: 'tacaca', keep: 'hot', title: pt ? 'Tacacá pelando' : 'Piping hot tacacá', client: 'Dona Neuza', cargo: { total: 3, aboard: 3, delivered: 0, integrity: 0.94 }, fresh: 0.72, stops: [{ label: 'Praça dos Bois', done: false }] },
    flau: { ...job, kind: 'lanche', icon: 'flau', keep: 'cold', title: pt ? 'Flau pra molecada' : 'Ice pops for the kids', client: 'Maninha', cargo: { total: 4, aboard: 3, delivered: 0, integrity: 0.8 }, fresh: 0.41, stops: [{ label: 'Campinho da Baixa', done: false }] },
    race: { ...job, kind: 'race', icon: 'race', title: STORY[3].title[lang], client: 'Tonho Trovão', cargo: null, race: { place: 2, of: 4, gate: 5, gates: 14 }, timeTotal: Infinity, timeLeft: Infinity, stops: [] },
  };
  const objectives: Record<string, HudState['objective']> = {
    gas: { icon: 'gas', color: 0xff8a1f, title: pt ? 'Entregue em Rua Jonathas Pedrosa, 214' : 'Deliver to Rua Jonathas Pedrosa, 214', detail: 'Depósito Boto Gás', distance: 340 },
    pax: { icon: 'pax', color: 0xff4fa0, title: pt ? 'Leva a galera pro curral' : 'Take the crew to rehearsal', detail: 'Cidade Garantido', distance: 1240 },
    fish: { icon: 'fish', color: 0x35c3d6, title: pt ? 'Corre com o pirarucu!' : 'Rush the pirarucu!', detail: 'Peixaria da Dona Socorro', distance: 86 },
    lanche: { icon: 'drop', color: 0xff9e6b, title: pt ? 'Entregue em Praça dos Bois' : 'Deliver to Praça dos Bois', detail: 'Dona Neuza', distance: 310 },
    flau: { icon: 'drop', color: 0xff9e6b, title: pt ? 'Entregue em Campinho da Baixa' : 'Deliver to Campinho da Baixa', detail: 'Maninha', distance: 270 },
    race: { icon: 'race', color: 0xff3b3b, title: pt ? 'Passa o contrário' : 'Beat the other side', detail: pt ? 'Próximo arco' : 'Next gate', distance: 120 },
    none: { icon: 'garage', color: 0xffc21c, title: pt ? 'Abre o Zap do Frete' : 'Open Zap do Frete', detail: pt ? 'Aperta Tab e escolhe uma corrida' : 'Press Tab and pick a job', distance: null },
  };
  const kind = q.get('job') ?? 'gas';
  const blips: Blip[] = [
    { x: goal.x, z: goal.z, icon: 'gas', color: 0xff8a1f, major: true },
    { x: start.x + 60, z: start.z + 30, icon: 'feather', color: 0xffc21c },
    { x: start.x - 50, z: start.z - 60, icon: 'pax', color: 0xff4fa0 },
  ];
  const hud: HudState = {
    visible: true, money: 1240, level: 3, title: tr(LEVELS[2].title), fame: 168, fameFrom: 120, fameTo: 220, day: 4, clock: night ? '19:20' : '14:35', dayProgress: night ? 0.93 : 0.56,
    speed: 55, rpm: 0.62, fuel: q.get('warn') === 'fuel' ? 0.1 : 0.64, health: q.get('warn') === 'damage' ? 0.15 : 0.86, boost: Number(q.get('boost') ?? 0.55), boosting: false, cruise: q.get('cruise') === '1',
    street: 'Rua Sá Peixoto', objective: objectives[kind], job: kind === 'none' ? null : jobs[kind],
    prompt: ({ 1: { key: 'E', text: pt ? 'Segure para abastecer · R$ 6/L' : 'Hold to refuel · R$ 6/L', progress: 0.6 }, 2: { key: '', text: pt ? 'Carregando' : 'Loading', progress: 0.4 }, 3: { key: pt ? 'ESPAÇO' : 'SPACE', text: pt ? 'Segura na curva pra fazer drift e encher o guaraná' : 'Hold in a corner to drift and fill the guaraná' } } as Record<string, HudState['prompt']>)[q.get('prompt') ?? ''] ?? null,
    combo: q.get('combo') ? { points: 2450, mult: Number(q.get('combo')), timeLeft: 0.6, saved: q.get('saved') === '1', label: q.get('saved') === '1' ? (pt ? 'Na conta!' : 'Banked!') : pt ? 'Derrapada' : 'Drift' } : null,
    goals: [{ text: pt ? 'Entrega 6 botijões' : 'Deliver 6 canisters', value: 4, target: 6, done: false, reward: 40 }, { text: pt ? 'Faz um combo de 3.000' : 'Land a 3,000 combo', value: 3000, target: 3000, done: true, reward: 30 }, { text: pt ? 'Ganha R$ 300 no dia' : 'Earn R$ 300 today', value: 186, target: 300, done: false, reward: 50 }],
    map: { x: start.x, z: start.z, heading: start.heading, blips, route }, warning: q.get('warn') as HudState['warning'], speech: null,
  };

  const offer = (o: Partial<JobOffer> & Pick<JobOffer, 'id' | 'kind' | 'title'>): JobOffer => ({ client: 'Seu Zeca', from: 'Depósito Boto Gás', to: 'Rua Cordovil, 88', stops: 1, distance: 640, pay: 60, time: 120, cargo: [], passengers: 0, tags: [], story: false, locked: null, x: -134, z: 185, icon: JOBS[o.kind].icon, ...o });
  const menu = GOODS.filter((g) => g.kind === 'feira' || g.kind === 'bebida' || g.kind === 'lanche').map((g, i) => offer({ id: g.id, kind: g.kind, icon: g.icon ?? JOBS[g.kind].icon, title: (g.titles ?? [g.name])[0][lang], client: 'Dona Neuza', from: 'Tacacá da Tia Nazaré', to: 'Praça dos Bois', cargo: [{ kind: g.cargo, n: g.n[1] }], x: -240 + i * 60, z: 120 + (i % 3) * 90 }));
  const offers: JobOffer[] = q.get('menu') ? menu : [
    offer({ id: 'g', kind: 'gas', title: pt ? 'Gás pra vizinhança' : 'Gas for the block', client: 'Depósito Boto Gás', stops: 3, distance: 980, pay: 72, time: 165, cargo: [{ kind: 'botijao', n: 3 }], tags: [pt ? 'frágil' : 'fragile'] }),
    offer({ id: 's', kind: 'fish', title: STORY[1].title[lang], client: 'Dona Socorro', from: 'Mercado Municipal', to: 'Peixaria da Dona Socorro', distance: 420, pay: 110, time: 75, cargo: [{ kind: 'pirarucu', n: 1 }], tags: [pt ? 'pesado' : 'heavy', pt ? 'fresco' : 'fresh'], story: true, x: 84, z: 24 }),
    offer({ id: 'p', kind: 'pax', title: pt ? 'Família pro Bumbódromo' : 'Family to the Bumbódromo', client: 'Dona Raimunda', from: 'Porto de Parintins', to: 'Bumbódromo', distance: 1340, pay: 95, time: 0, passengers: 3, locked: pt ? 'Precisa de cobertura e bancos' : 'Needs canopy and benches', x: -170, z: 24 }),
    offer({ id: 'e', kind: 'express', title: pt ? 'Remédio urgente' : 'Urgent medicine', client: 'Hospital Padre Colombo', from: 'Hospital Padre Colombo', to: 'Rua da Baixa, 12', distance: 1870, pay: 88, time: 140, cargo: [{ kind: 'remedio', n: 1 }], x: 218, z: 182 }),
  ];

  const vs = (n: number): VehicleStats => ({ speed: 38 + n, accel: 34 + n, grip: 46, braking: 40, stability: 52, capacity: 33, protection: 28, comfort: 22 });
  const shop: ShopState = {
    money: 640, level: 3, health: 0.58, repairCost: 42, canEndDay: true, ownedPaints: ['ferrugem', 'amarelo'], ownedHorns: ['bibi'], ownedAccessories: ['penas', 'sementes'], look: me3,
    loadout: { engine: 1, tires: 1, brakes: 0, suspension: 2, tank: 0, bed: 1, straps: 0, canopy: 1, guarana: 1, sound: 0, lights: 2, horn: 'bibi', paint: 'amarelo', accessories: ['sementes'], team: 'garantido' },
    stats: vs(0),
    preview: (id) => (id === 'engine' ? { ...vs(12), stability: 49 } : id === 'tires' ? { ...vs(0), grip: 60, stability: 56 } : { ...vs(0), braking: 52, protection: 40, comfort: 30 }),
  };

  const log: string[] = [];
  const t0 = Date.now();
  // As seen from the driver's seat: the motocar fills the lower half of the view, also behind the controls.
  const grabs = (_: number, y: number) => y > innerHeight / 2;
  // The game's part in photo mode; the painted street stands in for the 3D view.
  const onPhotoMode = (on: boolean) => (log.push(`onPhotoMode([${on}])`), ui.photoMode(on));
  let radio = true;
  const onRadio = () => ui.setRadio(radio = !radio);
  const onSnap = () => new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.9));
  const cb = new Proxy({ grabs, onPhotoMode, onRadio, onSnap } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? ((...a: unknown[]) => void log.push(k === 'sfx' ? `sfx:${a[0] as SfxName}` : `${k}(${JSON.stringify(a)})`)) });
  const ui: GameUi = createUi(document.body, L, cb as never, settings);
  Object.assign(w, { __ui: ui, __hud: hud, __log: log, __shop: shop, __boot: Date.now() - t0 });

  ui.setDriver(me3, 'garantido');
  const trip: Record<string, Partial<Offline>> = {
    get: { copy: 'loading' }, half: { copy: 'loading', install: 'ask' }, fail: { copy: 'failed', install: 'menu' }, no: { copy: 'no', install: 'iphone' },
    ask: { install: 'ask' }, menu: { install: 'menu' }, iphone: { install: 'iphone' }, done: { install: 'done' },
    app: { app: true }, 'app-get': { app: true, copy: 'loading' }, 'app-fail': { app: true, copy: 'failed' }, new: { update: true },
  };
  const kept = q.get('offline') ?? (screen === 'offline' ? 'ask' : '');
  if (kept) ui.setOffline({ copy: 'ready', progress: 0.43, update: false, app: false, install: null, ...trip[kept] });
  const click = (sel: string) => document.querySelector<HTMLElement>(sel)!.click();
  const part = () => { if (q.get('part')) click(`[data-a="part"][data-v="${q.get('part')}"]`); };
  const show: Record<string, () => void> = {
    title: () => {
      const n = Number(q.get('save') ?? 2);
      ui.showTitle({ slots: Array.from({ length: SLOTS }, (_, i) => (i < n ? saves[i] : null)), last: n ? 0 : -1 });
    },
    offline: () => (show.title(), click('[data-a="offline"]')),
    slots: () => (show.title(), click('[data-a="slots"]')),
    erase: () => (show.slots(), click('[data-a="erase"][data-n="1"]')),
    loading: () => ui.loading(0.62, pt ? 'Pendurando bandeirinhas' : 'Hanging the bunting'),
    team: () => (show.title(), click('[data-a="new"]')),
    side: () => (show.team(), click('.half.c')),
    look: () => {
      show.side();
      click('.confirm [data-v="1"]');
      setTimeout(part, 200);
    },
    difficulty: () => {
      show.look();
      queueMicrotask(() => click('.make [data-a="go"]'));
    },
    hud: () => {},
    touch: () => {},
    request: () => void ui.request({
      name: q.get('name') ?? 'Tia Nazaré',
      text: q.get('text') ?? (pt ? 'Maninho, dá pra passar no porto antes do curral? Minha irmã acabou de chegar de barco!' : 'Can we swing by the port before rehearsal? My sister just got off the boat!'),
      yes: pt ? 'Bora lá!' : 'Let’s go!', no: pt ? 'Hoje não' : 'Not today', bonus: Number(q.get('bonus') ?? 25),
    }).then((yes) => log.push(`request(${yes})`)),
    bulletin: () => ui.bulletin(q.get('text') ?? (pt ? 'Acabou de encostar o barco de Maués. Tem gente atrás de carona no porto!' : 'The boat from Maués just docked. Folks at the port need a ride!')),
    phone: () => ui.showPhone({ offers, active: null, money: hud.money }),
    map: () => (show.phone(), click('[data-t="map"]')),
    see: () => (show.phone(), click('[data-a="see"]')),
    active: () => ui.showPhone({ offers, active: job, money: hud.money }),
    help: () => (show.phone(), click('[data-t="help"]')),
    pause: () => ui.showPause(stats),
    settings: () => (show.title(), click('[data-a="settings"]')),
    controls: () => (show.title(), click('[data-a="controls"]')),
    photo: () => (show.pause(), click('[data-a="photo"]')),
    album: () => {
      show.photo();
      click('[data-a="snap"]');
      setTimeout(() => click('[data-a="album"]'), 700);
    },
    shop: () => {
      ui.showShop(shop);
      const id = q.get('sel');
      if (id) click(`[data-a="pick"][data-id="${id}"]`);
    },
    paint: () => (show.shop(), click('[data-t="paint"]')),
    horn: () => (show.shop(), click('[data-t="horn"]')),
    extras: () => (show.shop(), click('[data-t="extras"]')),
    mirror: () => (show.shop(), click('[data-t="look"]'), part()),
    dialogue: () => void ui.dialogue(STORY[Number(q.get('s') ?? 0)].brief, { team, boi, cor: team === 'garantido' ? 'vermelho' : 'azul' }),
    outro: () => void ui.dialogue(STORY[Number(q.get('s') ?? 0)].outro, { team, boi, cor: team === 'garantido' ? 'vermelho' : 'azul' }),
    farewell: () => {
      const l = LOCALS[Number(q.get('who') ?? 0)];
      void ui.dialogue([{ who: { name: l.name, look: l.look, color: tint(l.look), cross: q.get('cross') === '1' }, text: l.bye[0] }], { team, boi });
    },
    speech: () => {
      hud.speech = {
        id: 1, name: q.get('name') ?? '', text: q.get('text') ?? (pt ? 'Essa hora só tu e os carapanãs.' : "At this hour it's just you and the bugs."), color: '#ffb52e',
        x: Number(q.get('x') ?? 0.7), y: Number(q.get('y') ?? 0.45), aboard: q.get('aboard') === '1', minor: false,
      };
    },
    chapter: () => void ui.chapter(pt ? 'Capítulo 2' : 'Chapter 2', STORY[1].title[lang], pt ? 'O restaurante enche meio-dia' : 'The restaurant fills up at noon'),
    result: () => ui.jobResult({ ok: true, kind: 'gas', icon: 'gas', title: job.title, stars: Number(q.get('stars') ?? 5), lines: [{ label: pt ? 'Frete' : 'Fare', amount: 60 }, { label: pt ? 'Chegou inteiro' : 'Intact cargo', amount: 18 }, { label: pt ? 'Dentro do prazo' : 'On time', amount: 12 }, { label: pt ? 'Emoção' : 'Thrills', amount: 9 }], total: 99, fame: 46, comment: pt ? 'Égua, nem um amassado!' : 'Égua, not a single dent!' }),
    fail: () => ui.jobResult({ ok: false, kind: 'ice', icon: 'ice', title: pt ? 'Gelo pro recreio' : 'Ice for the riverboat', stars: 1, lines: [{ label: pt ? 'Multa do freguês' : 'Client fine', amount: -15 }], total: -15, fame: -4, comment: pt ? 'Isso aí é água, maninho.' : 'That is just water, pal.' }),
    levelup: () => ui.levelUp({ level: 4, title: tr(LEVELS[3].title), unlocks: pt ? ['Açaí da Francesa', 'Racha com o contrário', 'Motor 200 envenenado'] : ['Açaí haul', 'Race the other side', 'Tuned 200 engine'] }),
    feedback: () => {
      ui.toast(pt ? 'Pena sagrada 3/12' : 'Sacred feather 3/12', 'feather');
      ui.toast(pt ? 'Tanque cheio' : 'Tank full', 'fuel');
      ui.say(SPEAKERS.radio.name[lang], pt ? 'Caiu a temperatura: 33! Já dá pra pegar um casaco.' : 'Temperature dropped to 33! Time for a sweater.', SPEAKERS.radio.color);
      setTimeout(() => ui.pop(pt ? 'Fininha!' : 'Near miss!', 'good'), Number(q.get('at') ?? 500));
      setTimeout(() => ui.pop(pt ? 'VOO 2,1 s' : 'AIR 2.1 s', 'great'), Number(q.get('at') ?? 500) + 120);
      setTimeout(() => (hud.money += 45), Number(q.get('at') ?? 500));
    },
    count: () => ui.countdown((q.get('n') === 'go' ? 'go' : Number(q.get('n') ?? 3)) as number),
    summary: () => void ui.summary({ day: 4, jobs: 7, avgStars: 4.4, earned: 486, tips: 74, fuelCost: 38, repairCost: 42, upkeep: 25, goals: [...hud.goals.slice(1), { ...hud.goals[0], value: 6, done: true }], net: 455, money: 1695, bestCombo: 4820, fameGained: 38, headline: pt ? 'Motocar voa na lombada da Rui Barbosa e pousa de pé' : 'Motocar takes flight over Rui Barbosa speed bump, lands upright' }),
    ending: () => void ui.ending({ team: (q.get('team') as 'garantido') ?? 'garantido', look: me3, stats, days: 23 }),
  };

  const driving = !['title', 'offline', 'loading', 'slots', 'erase', 'team', 'side', 'look', 'settings', 'controls'].includes(screen);
  if (driving) ui.setHud(hud);
  show[screen]?.();
  if (!driving) return;
  let t = 0, last = performance.now(), i = 0, u = 0;
  const frozen = q.get('static') === '1';
  const loop = (now: number) => {
    if (me !== run) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    if (!frozen) {
      hud.speed = 43 + 40 * Math.sin(t * 0.5);
      hud.rpm = 0.5 + 0.45 * Math.sin(t * 2.1);
      hud.boost = 0.5 + 0.5 * Math.sin(t * 0.35);
      hud.boosting = hud.boost > 0.9;
      hud.fuel = 0.5 + 0.45 * Math.cos(t * 0.13);
      if (hud.job && Number.isFinite(hud.job.timeLeft)) hud.job.timeLeft = Math.max(0, hud.job.timeLeft - dt);
      u += ((hud.speed / 3.6) * dt) / Math.max(1, Math.hypot(route[i + 1].x - route[i].x, route[i + 1].z - route[i].z));
      if (u >= 1) {
        u = 0;
        i = (i + 1) % (route.length - 1);
        hud.street = L.streetName(route[i].x, route[i].z);
      }
      const a = route[i], b = route[i + 1];
      hud.map.x = a.x + (b.x - a.x) * u;
      hud.map.z = a.z + (b.z - a.z) * u;
      hud.map.heading = Math.atan2(b.x - a.x, b.z - a.z);
      if (hud.objective && hud.objective.distance !== null) hud.objective.distance = Math.hypot(goal.x - hud.map.x, goal.z - hud.map.z);
    }
    ui.setHud(hud);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** Behaviour that screenshots cannot show. Returns one line per check. */
async function check(): Promise<string[]> {
  const out: string[] = [];
  const ok = (name: string, v: unknown) => out.push(`${v ? 'ok  ' : 'FAIL'} ${name}`);
  const ui = () => w.__ui as GameUi;
  const log = () => w.__log as string[];
  const at = () => (document.activeElement as HTMLElement | null)?.dataset ?? {};
  const click = (sel: string) => document.querySelector<HTMLElement>(sel)!.click();
  let leaked = 0;
  const game = () => void leaked++;
  addEventListener('keydown', game);
  const key = (code: string, repeat = false) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, repeat, bubbles: true, cancelable: true }));
  const tick = () => new Promise((r) => setTimeout(r, 0));

  scene('screen=title&save=1');
  ok('title blocks and focuses Continue', ui().blocking && at().a === 'continue');
  key('KeyS', true);
  ok('a key held since driving does not move the menu', at().a === 'continue');
  key('ArrowDown');
  ui().nav('down');
  ok('key plus nav() for one press moves once', at().a === 'new');
  key('Enter');
  key('ArrowRight');
  ok('team pick reaches the right half', at().team === 'caprichoso');
  key('Enter');
  key('Escape');
  await tick();
  ok('Escape leaves the question, not the team screen', !document.querySelector('.confirm:not(.out)') && document.querySelector('.team:not(.out)'));
  key('Enter');
  key('Enter');
  await tick();
  const face = () => (log().filter((l) => l.startsWith('onTryLook(')).pop() ?? '');
  ok('then somebody has to drive, helmet off', document.querySelector('.make:not(.out)') && face().includes('"hat":"nada"'));
  key('ArrowRight');
  key('Enter');
  ok('the 3D driver follows every choice', face().includes('"sex":"f"') && at().v === 'f');
  document.querySelector<HTMLElement>('[data-a="dice"]')!.click();
  const rolled = face();
  document.querySelector<HTMLElement>('[data-a="dice"]')!.click();
  ok('the dice always show somebody new', face() !== rolled);
  document.querySelector<HTMLElement>('[data-a="skip"]')!.click();
  ok('skipping the mirror still asks for difficulty', at().a === 'normal' && !log().some((l) => l.startsWith('onNewGame')));
  key('Escape');
  ok('back keeps the driver without creating a game', document.querySelector('.make:not(.out)') && !log().some((l) => l.startsWith('onNewGame')));
  document.querySelector<HTMLElement>('[data-a="skip"]')!.click();
  key('ArrowDown');
  key('Enter');
  ok('Hard starts with the usual driver, in the free slot', log().some((l) => l.startsWith('onNewGame(["caprichoso",{"sex":"m"') && l.endsWith(',1,"hard"])')) && !ui().blocking);
  ok('menus kept every key to themselves', leaked === 0);

  scene('screen=slots&save=3');
  document.querySelector<HTMLElement>('[data-a="erase"][data-n="2"]')!.click();
  key('Enter');
  await tick();
  ok('a stray Enter never deletes a game', !log().some((l) => l.startsWith('onErase')) && !document.querySelector('.confirm:not(.out)'));
  document.querySelector<HTMLElement>('[data-a="erase"][data-n="2"]')!.click();
  document.querySelector<HTMLElement>('.confirm:not(.out) [data-v="1"]')!.click();
  await tick();
  ok('deleting asks first, then tells the game which one', log().includes('onErase([2])'));
  document.querySelector<HTMLElement>('[data-a="load"][data-n="1"]')!.click();
  ok('picking a saved game continues it', log().includes('onContinue([1])') && !ui().blocking);
  scene('screen=title&save=1&offline=half');
  document.querySelector<HTMLElement>('.fly')!.focus();
  key('Enter');
  const card = document.querySelector('.offline');
  ok('playing offline: the card opens on Install', at().a === 'install');
  key('ArrowLeft');
  ui().setOffline({ copy: 'loading', progress: 0.8, update: false, app: false, install: 'ask' });
  ok('it follows the download without opening again or moving the focus', card === document.querySelector('.offline:not(.out)') && card!.textContent!.includes('80%') && at().a === 'x');
  ui().setOffline({ copy: 'ready', progress: 1, update: false, app: false, install: 'done' });
  key('Escape');
  ok('and leads back to its button', at().a === 'offline' && !document.querySelector('.offline:not(.out)'));
  ui().setOffline({ copy: 'ready', progress: 1, update: true, app: false, install: null });
  key('Enter');
  ok('a new version starts straight from the button', log().includes('onOffline(["update"])') && !document.querySelector('.offline:not(.out)'));
  // A menu left open would go on catching keys in the scenes to come.
  click('[data-a="continue"]');

  scene('screen=settings&offline=app&save=1&lang=en');
  click('[data-a="check"]');
  ok('settings shows the installed version and requests a fresh check', document.querySelector('.st-version b')?.textContent?.includes('Version') && log().includes('onOffline(["check"])'));
  ui().setOffline({ copy: 'ready', progress: 1, update: true, app: true, install: null });
  ok('an update waits for the bare title', document.querySelector('.st-version [role="status"]')?.textContent?.includes('title screen') && log().at(-1) === 'onOffline(["check"])');
  key('Escape');
  ok('closing settings makes it safe to update', log().at(-1) === 'onTitleScreen([true])');
  click('[data-a="continue"]');

  scene('screen=title&save=3');
  document.querySelector<HTMLElement>('[data-a="new"]')!.click();
  ok('with every slot taken a new game leads to the list', document.querySelector('.slots:not(.out)') && !document.querySelector('.team'));
  // A menu left open would go on eating the keys of the scenes below.
  document.querySelector<HTMLElement>('[data-a="load"][data-n="0"]')!.click();

  scene('screen=hud&static=1');
  const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  ok('HUD lets the pointer through to the view', hit === cv);
  const drive = w.__hud as HudState;
  const credit = () => document.querySelector('.on-air:not(.hide)');
  drive.nowPlaying = { title: 'Vermelho', composer: 'Chico da Silva' };
  ui().setHud(drive);
  ok('radio credits the song and its composer', credit()?.querySelector('b')?.textContent === 'Vermelho' && credit()?.querySelector('small')?.textContent === 'Chico da Silva');
  drive.nowPlaying = { title: 'Waiá-Toré', composer: 'Ronaldo Barbosa Jr.' };
  ui().setHud(drive);
  ok('changing songs replaces the previous credit', credit()?.textContent?.includes('Ronaldo Barbosa Jr.') && !credit()?.textContent?.includes('Vermelho'));
  drive.nowPlaying = null;
  ui().setHud(drive);
  ok('turning the radio off clears the credit', !credit());
  let done = false;
  void ui().dialogue(STORY[0].brief.slice(0, 2), { team: 'garantido', boi: '<b>Garantido</b>' }).then(() => (done = true));
  ok('dialogue blocks', ui().blocking);
  key('Enter');
  ok('first press completes the line', document.querySelector('.dlg.ready'));
  key('Enter');
  ok('text from the game is never parsed as HTML', !document.querySelector('.dlg-t b'));
  key('Enter');
  key('Enter');
  await tick();
  ok('dialogue resolves after the last line', done && !ui().blocking);

  const headline = 'VIZINHO TOCA “PERRECHEIRO” 40 VEZES; RUA JÁ SABE DE COR';
  void ui().chapter('Dia 12', headline, 'Motocarreiro do Festival');
  const title = document.querySelector<HTMLElement>('.chapter .ch-t')!;
  const words = [...title.children];
  ok('day headlines wrap between whole words and fit the banner', title.textContent === headline
    && words.map(word => word.textContent).join(' ') === headline
    && words.every(word => word.firstElementChild && (word.firstElementChild as HTMLElement).offsetTop === (word.lastElementChild as HTMLElement).offsetTop)
    && title.scrollWidth <= title.clientWidth + 1);

  scene('screen=request&touch=1&static=1');
  const request = { name: 'Tia Nazaré', text: 'Passa no porto?', yes: 'Bora!', no: 'Hoje não', bonus: 0 };
  key('KeyD', true);
  key('Space', true);
  ok('a surprise request releases the pedals and held keys cannot accept', ui().blocking && !ui().touch.active && at().a === 'no');
  key('Escape');
  await tick();
  ok('Escape declines and restores driving', log().includes('request(false)') && !ui().blocking && ui().touch.active);
  const first = ui().request(request);
  const second = ui().request(request);
  key('ArrowRight');
  key('Enter');
  await tick();
  ok('only the current request can be accepted', !ui().blocking && !(await first) && await second);
  const cancel = ui().request(request);
  ui().hideRequest();
  ok('reset dismisses the request immediately', !ui().blocking && !document.querySelector('.request') && !(await cancel));

  scene('screen=bulletin&touch=1&static=1');
  const newsVisible = () => document.querySelector<HTMLElement>('.bulletin')!.offsetWidth > 0;
  ok('a compact radio update keeps the controls live', newsVisible() && ui().touch.active && !ui().blocking);
  const road = w.__hud as HudState;
  road.prompt = { key: 'E', text: 'Abastecer', act: true };
  ui().setHud(road);
  ok('a button prompt takes priority over the radio', !newsVisible());
  road.prompt = null;
  ui().setHud(road);
  ui().cinema(true);
  ui().cinema(false);
  ok('cutscenes clear the previous radio update', !newsVisible());

  scene('screen=shop&static=1');
  key('ArrowDown');
  ok('garage list follows the focus', document.querySelector('.det h3')?.textContent === 'Pneus');
  key('Escape');
  ok('garage asks to close and waits for the game', log().includes('onCloseShop([])') && ui().blocking);
  ui().hideShop();
  ok('hideShop unblocks', !ui().blocking);

  scene('screen=phone&static=1');
  leaked = 0;
  key('Tab');
  ok('Tab reaches the game so it can toggle the phone', leaked === 1);
  click('[data-t="map"]');
  await new Promise((r) => setTimeout(r, 120));
  document.querySelector<HTMLElement>('.mp-box canvas')!.focus();
  key('Enter');
  ok('OK on the map marks what is in the middle of it', log().some((l) => l.startsWith('onPin([{')));
  key('Escape');
  ok('Escape closes the phone', log().includes('onPhone([false])') && !ui().blocking);

  scene('screen=photo&static=1');
  /** Pictures are packed and stored in their own time. */
  const until = async (f: () => unknown) => {
    for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 25));
    return !!f();
  };
  const thumb = () => document.querySelector<HTMLImageElement>('.photo:not(.out) .cam-last img');
  const boxes = ['.cam-x', '.cam-say', '.cam-last', '.cam-shot', '.cam-send'].map((s) => [s, document.querySelector(s)!.getBoundingClientRect()] as const);
  const lost = boxes.filter(([, a], i) => a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight || boxes.some(([, b], j) => j !== i && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)).map(([s]) => s);
  ok(`photo mode has every button on screen, clear of the others (${lost})`, !lost.length);
  const kept = () => document.querySelector('.cam-say')?.textContent === 'Guardada neste aparelho';
  // As after framing the view with the mouse.
  (document.activeElement as HTMLElement).blur();
  key('Space');
  ok('Space takes a picture even when nothing has the focus, and it is stored', await until(kept));
  key('Escape');
  ok('leaving leads back to the pause menu', log().includes('onPhotoMode([false])') && document.querySelector('section.pause:not(.out)') && !thumb());
  key('Escape');
  scene('screen=photo&static=1');
  ok('the picture is still there next time', await until(() => thumb()?.naturalWidth === cv.width));
  // One thumb holds the view, the other one presses: that makes no click.
  const shutter = document.querySelector('.cam-shot')!, thumbs = [cv, shutter].map((target, identifier) => new Touch({ identifier, target }));
  shutter.dispatchEvent(new TouchEvent('touchstart', { touches: thumbs, changedTouches: thumbs.slice(1), bubbles: true }));
  ok('a second thumb can press the shutter', await until(kept));
  /** "Foto 2 de 3" */
  const page = () => document.querySelector('.album:not(.out) header b')?.textContent?.match(/\d+/g)?.map(Number) ?? [];
  const turned = (f: () => void, want: string) => (f(), until(() => String(page()) === want));
  const erase = (yes: boolean) => (click('.album:not(.out) [data-a="erase"]'), yes ? click('.confirm:not(.out) [data-v="1"]') : key('Enter'));
  click('.cam-last');
  await until(() => page().length);
  const [, n] = page();
  const older = await turned(() => click('.album [data-a="prev"]'), `${n - 1},${n}`);
  erase(false);
  await tick();
  const spared = String(page()) === `${n - 1},${n}`;
  ok('the album turns its pages, and deletes only when told twice', n > 1 && older && spared && (await turned(() => erase(true), `${n - 1},${n - 1}`)));
  for (let i = n - 1; i > 0; i--) await turned(() => erase(true), i > 1 ? `${i - 1},${i - 1}` : '');
  ok('an empty album closes and hands the focus to the shutter', !page().length && document.querySelector<HTMLButtonElement>('.cam-last')!.disabled && at().a === 'snap');
  key('Escape');
  key('Escape');

  // The widest line there is, from every direction: nothing may cover the road between the pavements, nor the thumbs.
  const covered = [0, 0.2, 0.45, 0.55, 0.8, 1].filter((x) => {
    scene(`screen=speech&static=1&touch=1&x=${x}&y=0.4&name=Professor Bosco&text=${encodeURIComponent('W'.repeat(10) + ' ' + 'W'.repeat(10))}`);
    ui().setHud(w.__hud as HudState);
    const r = document.querySelector('.say')!.getBoundingClientRect(), wide = innerWidth > innerHeight;
    const hits = (sel: string) => { const q = document.querySelector(sel)!.getBoundingClientRect(); return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; };
    return !r.width || (wide && r.left < innerWidth * 0.62 && r.right > innerWidth * 0.38) || ['.obj', '.mm', '.steer', '.tb.boost', '.tb.handbrake', '.tb.horn'].some(hits);
  });
  ok(`balloons keep clear of the road and the thumbs (${covered})`, !covered.length);

  // Big news is drawn over the street: whoever was talking when it came makes room for it.
  const receipt = (good: boolean) => ui().jobResult({ ok: good, kind: 'gas', icon: 'gas', title: 'O primeiro gás', stars: good ? 5 : 1, lines: [], total: 60, fame: 4, comment: 'Chegou inteiro.' });
  const news: [string, () => void][] = [['.result', () => receipt(true)], ['.stamp', () => receipt(true)], ['.stamp', () => receipt(false)], ['.lvlup', () => void ui().levelUp({ level: 4, title: LEVELS[3].title.pt, unlocks: ['Novo frete: Marmita quente', 'Nova missão: O gelo do recreio', 'No cardápio: Tacacá, Açaí, Pacovã'] })]];
  const buried: string[] = [];
  for (const [sel, arrive] of news) for (const x of [0.1, 0.6, 0.9]) {
    scene(`screen=speech&static=1&x=${x}&y=0.3`);
    ui().setHud(w.__hud as HudState);
    arrive();
    await new Promise((r) => setTimeout(r, 700));
    ui().setHud(w.__hud as HudState);
    const r = document.querySelector('.say')!.getBoundingClientRect(), q = document.querySelector(sel)!.getBoundingClientRect();
    if (!r.width || (q.width && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top)) buried.push(`${sel} ${x}`);
  }
  ok(`balloons make room for the receipt and the new level (${buried})`, !buried.length);

  scene('screen=touch&static=1');
  const touch = ui().touch;
  if (innerHeight >= innerWidth) {
    const steer = document.querySelector('.steer')!.getBoundingClientRect();
    const dial = document.querySelector('.hud .dial')!.getBoundingClientRect();
    const boost = document.querySelector('.tb.boost')!.getBoundingClientRect();
    ok('portrait steering clears the dial and turbo', steer.bottom <= dial.top && steer.right <= boost.left);
  }
  const hand = new Map<number, Touch>();
  /** One finger comes down, moves or lifts; the event carries the whole hand, as on a phone. `dx`, `dy` in pixels from the middle of `sel`. */
  const poke = (type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', id: number, sel: string, dx = 0, dy = 0) => {
    const n = document.querySelector(sel)!, r = n.getBoundingClientRect(), x = r.left + r.width / 2 + dx, y = r.top + r.height / 2 + dy;
    const f = new Touch({ identifier: id, target: hand.get(id)?.target ?? document.elementFromPoint(x, y) ?? n, clientX: x, clientY: y });
    if (type === 'touchstart' || type === 'touchmove') hand.set(id, f);
    else hand.delete(id);
    f.target.dispatchEvent(new TouchEvent(type, { touches: [...hand.values()], changedTouches: [f], bubbles: true, cancelable: true }));
  };
  poke('touchstart', 1, '.steer', -400);
  poke('touchstart', 2, '.tb.throttle');
  ok('two thumbs: full left lock plus throttle', touch.active && touch.steer === 1 && touch.throttle === 1);
  poke('touchmove', 2, '.tb.brake', -20);
  ok('a thumb that sweeps onto the brake brakes', touch.brake === 1 && touch.throttle === 0);
  hand.delete(2);
  poke('touchmove', 1, '.steer', -300);
  ok('a finger whose lift got lost lets go', touch.brake === 0 && touch.steer > 0);
  poke('touchstart', 3, '.tb.camera');
  poke('touchend', 3, '.tb.camera');
  ok('small buttons work while a thumb is steering', touch.camera);
  touch.camera = false;
  poke('touchstart', 3, '.tb.radio');
  poke('touchend', 3, '.tb.radio');
  ok('radio toggles once while steering without changing the camera', document.querySelector('.tb.radio[aria-pressed="false"]') && touch.steer > 0 && !touch.camera);
  const phone = document.querySelector<HTMLElement>('[data-tap="phone"]')!;
  const driving = w.__hud as HudState;
  driving.phoneHint = true;
  ui().setHud(driving);
  ok('the phone hint highlights Zap', phone.classList.contains('discover'));
  poke('touchstart', 3, '.tb.phone b');
  poke('touchend', 3, '.tb.phone b');
  driving.phoneHint = false;
  ui().setHud(driving);
  ok('the Zap label opens the phone and stays after the hint', touch.phone && !phone.classList.contains('discover') && phone.textContent === 'ZAP');
  touch.phone = false;
  const slot = document.querySelector('.slot')!, travel = slot.clientHeight - slot.clientWidth;
  /** Pushes the gas up in small steps, so many times the length of its slot, and lets go. Nothing else may be pressed on the way. */
  const push = (times: number) => {
    let clean = true;
    poke('touchstart', 4, '.slot', 0, travel / 2);
    for (let k = 0; k <= times; k += 0.1) {
      poke('touchmove', 4, '.slot', 0, travel * (0.5 - k));
      clean &&= !touch.boost && !touch.handbrake;
    }
    poke('touchend', 4, '.slot', 0, travel * (0.5 - times));
    return clean && touch.cruise;
  };
  ok('the gas stays when it is pushed up to the padlock', push(1) && touch.throttle === 0 && document.querySelector('.slot.cruise'));
  ok('also when the push goes on far past it', push(3.5));
  const s = slot.getBoundingClientRect(), r = s.width / 2;
  ok('the locked gas keeps clear of every other button', [...document.querySelectorAll('.pedals .tb:not(.throttle)')].every((n) => {
    const b = n.getBoundingClientRect();
    return Math.hypot(b.left + b.width / 2 - s.left - r, b.top + b.height / 2 - s.top - r) - b.width / 2 - r > 4;
  }));
  poke('touchstart', 5, '.tb.boost');
  poke('touchend', 5, '.tb.boost');
  ok('turbo leaves the lock alone', touch.cruise);
  poke('touchstart', 6, '.tb.brake');
  ok('the brake frees it at once', !touch.cruise && touch.brake === 1);
  poke('touchend', 6, '.tb.brake');
  /** Pixels the camera is dragged by a finger that comes down there and moves 60 to the right. */
  const drag = (sel: string, dx = 0, dy = 0) => {
    touch.lookX = 0;
    poke('touchstart', 8, sel, dx, dy);
    poke('touchmove', 8, sel, dx + 60, dy);
    poke('touchend', 8, sel, dx + 60, dy);
    return touch.lookX;
  };
  const above = (sel: string) => -document.querySelector(sel)!.getBoundingClientRect().height / 2 - 12;
  ok('a finger on the motocar turns the camera', drag('body > canvas', 0, innerHeight * 0.06) === 60);
  ok('one on the road does not', drag('body > canvas', 0, innerHeight * -0.06) === 0);
  ok('nor does a thumb that just missed the handlebar or a button in front of the motocar', drag('.steer', 0, above('.steer')) === 0 && drag('.tb.boost', 0, above('.tb.boost')) === 0);
  ok('nor one on the dial', drag('.hud .dial') === 0);
  poke('touchstart', 3, '.tb.snapshot');
  poke('touchend', 3, '.tb.snapshot');
  ok('Photo frames the picture without switching the driving view', !touch.camera && !touch.active && document.querySelector('.photo:not(.out) .cam-shot'));
  key('Escape');
  ok('leaving Photo from the road goes right back to driving', touch.active && !ui().blocking);
  touch.cruise = true;
  poke('touchstart', 7, '.tb.throttle');
  ui().showPause({ jobs: 0, perfect: 0, earned: 0, distance: 0, bestCombo: 0, bestAir: 0, topSpeed: 0, smashed: 0, gas: 0, pax: 0, playSeconds: 0 });
  ok('a menu releases the controls', !touch.active && touch.steer === 0 && touch.throttle === 0 && !touch.cruise);
  ok('the pause header keeps the radio state, with no Photo menu row', document.querySelector('.ps-col header .radio[aria-pressed="false"]') && !document.querySelector('.ps-col nav [data-a="photo"]'));
  click('.ps-col .radio');
  click('.ps-col [data-a="controls"]');
  click('.controls [data-a="layout"]');
  const horn = document.querySelector<HTMLElement>('.layout-editor .tb.horn')!;
  const old = horn.getBoundingClientRect(), x = innerWidth * 0.14, y = innerHeight * 0.54;
  // Synthetic pointer IDs cannot be captured; dispatch each event to the captured element.
  horn.setPointerCapture = () => {};
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    const start = type === 'pointerdown';
    horn.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: start ? old.left + old.width / 2 : x, clientY: start ? old.top + old.height / 2 : y }));
  }
  ok('a drag in the layout editor never honks', !touch.horn && !touch.active);
  click('.layout-editor [data-a="save"]');
  click('.controls footer [data-a="x"]');
  click('.ps-col [data-a="resume"]');
  await nextFrame();
  await nextFrame();
  const moved = document.querySelector('.touch.live .tb.horn')!.getBoundingClientRect();
  poke('touchstart', 9, '.tb.horn');
  ok('the horn responds at its saved position', touch.horn && Math.hypot(moved.left + moved.width / 2 - x, moved.top + moved.height / 2 - y) < 2);
  poke('touchend', 9, '.tb.horn');
  ok('the buttons follow the driver back from pause', document.querySelector('.minis .radio[aria-pressed="true"]') && touch.active);
  removeEventListener('keydown', game);
  return out;
}

/** Runs a scene in its own frame, so each one gets a real viewport and leaves nothing behind. */
async function framed(search: string, ms: number) {
  document.querySelectorAll('iframe').forEach((f) => f.remove());
  const [fw, fh] = (new URLSearchParams(search).get('size') ?? `${innerWidth}x${innerHeight}`).split('x').map(Number);
  const f = document.createElement('iframe');
  f.style.cssText = `position:fixed;left:0;top:0;width:${fw}px;height:${fh}px;border:0;transform-origin:0 0;transform:scale(${Math.min(1, innerWidth / fw, innerHeight / fh)})`;
  f.src = '?screen=blank&vt=1';
  document.body.append(f);
  const inner = f.contentWindow as unknown as { __ready?: boolean; __go(q: string, ms: number): Promise<void>; __check(): Promise<string[]>; __boot: number };
  while (!inner.__ready) await nextFrame();
  if (search === 'check') return inner.__check();
  await inner.__go(search.replace(/&?size=[^&]*/, ''), ms);
  return inner.__boot;
}

async function main() {
  document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
  if (new URLSearchParams(location.search).get('host') === '1') {
    w.__go = framed;
    w.__ready = true;
    return;
  }
  document.body.append(cv);
  w.__check = check;
  w.__go = async (search: string, ms = 1500) => {
    const virtual = w.__virtual as ((on: boolean) => void) | undefined;
    virtual?.(true);
    scene(search);
    return virtual ? (w.__run as (n: number) => Promise<void>)(ms).finally(() => virtual(false)) : new Promise<void>((r) => setTimeout(r, ms));
  };
  await Promise.all(['40px Bungee', '600 16px "Baloo 2 Variable"', '700 16px "Baloo 2 Variable"'].map((f) => document.fonts.load(f)));
  if (!location.search.includes('screen=blank')) scene(location.search);
  if (!location.search) {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;z-index:99;right:0;top:0;width:96px;display:grid;gap:2px;padding:4px;background:#000c;font:12px sans-serif';
    for (const k of 'title offline loading slots erase team side look difficulty overwrite hud touch request bulletin phone map see active help pause settings controls photo album shop paint horn extras mirror dialogue farewell speech chapter result fail levelup feedback count summary ending art cast wardrobe'.split(' ')) {
      const b = document.createElement('button');
      b.textContent = k;
      b.onclick = () => scene(`screen=${k}`);
      bar.append(b);
    }
    document.body.append(bar);
  }
  w.__ready = true;
}
void main();
