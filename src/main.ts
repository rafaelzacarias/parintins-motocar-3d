import * as THREE from 'three';
import { createAnalytics } from './app/analytics';
import { buildWorld, type Built } from './app/build';
import { OfflineCopy } from './app/offline';
import { RideFeedback } from './app/ride';
import { loadSettings, saveSettings } from './app/settings';
import { createAudio } from './audio';
import type { FrameCtx } from './core/contracts';
import { Engine } from './core/engine';
import { Input } from './core/input';
import { setLang, tr } from './core/lang';
import { isPhone, type Mood, Pacer } from './core/pace';
import { Game } from './game/game';
import type { Settings } from './game/types';
import { G } from './gfx/globals';
import { STEP } from './physics/physics';
import { createUi } from './ui';
import type { UiCallbacks } from './ui/contracts';
import { Layout } from './world/layout';
import { terrainHeight } from './world/terrain';

const LOADING: Record<string, { pt: string; en: string }> = {
  physics: { pt: 'Calibrando as molas de cama...', en: 'Tuning the bed springs...' },
  sky: { pt: 'Acendendo o sol do Amazonas...', en: 'Lighting the Amazon sun...' },
  river: { pt: 'Enchendo o rio...', en: 'Filling the river...' },
  streets: { pt: 'Pendurando bandeirinhas...', en: 'Hanging the bunting...' },
  houses: { pt: 'Pintando casas de vermelho e azul...', en: 'Painting houses red and blue...' },
  arena: { pt: 'Montando o Bumbódromo...', en: 'Building the Bumbódromo...' },
  port: { pt: 'Atracando os recreios...', en: 'Docking the riverboats...' },
  places: { pt: 'Abrindo a oficina do Seu Zeca...', en: "Opening Seu Zeca's workshop..." },
  forest: { pt: 'Plantando a floresta...', en: 'Planting the rainforest...' },
  animals: { pt: 'Acordando o cachorro caramelo...', en: 'Waking the caramel dog...' },
  people: { pt: 'Chamando a galera...', en: 'Calling the crowd...' },
  traffic: { pt: 'Soltando as motos...', en: 'Releasing the motorbikes...' },
  motocar: { pt: 'Dando partida no motocar...', en: 'Kick-starting the motocar...' },
  lights: { pt: 'Últimos retoques...', en: 'Final touches...' },
};

/** Seconds the camera gets to come to rest before a frozen game stops being drawn. */
const SETTLE = 0.7;
/** Seconds at full pace after the motocar last moved. */
const LINGER = 1.2;
/** Milliseconds between two looks at the controls while nothing is drawn. */
const NAP = 100;

const $ = (id: string) => document.getElementById(id)!;

function fatal(message: string) {
  const el = $('fatal');
  el.textContent = message;
  el.style.display = 'grid';
}

async function main() {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) return fatal('Este jogo precisa de WebGL 2. Atualize o navegador ou ative a aceleração de hardware. / This game needs WebGL 2: please update your browser or enable hardware acceleration.');
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  const params = new URLSearchParams(location.search);
  const manual = params.get('dev') === 'manual';
  const viva = (import.meta.env.DEV || import.meta.env.MODE === 'viva') && params.get('dev') === 'viva';
  let settings: Settings = loadSettings();
  if (params.get('q')) settings = { ...settings, quality: params.get('q') as Settings['quality'] };
  if (params.get('lang')) settings = { ...settings, lang: params.get('lang') as Settings['lang'] };
  setLang(settings.lang);

  const layout = new Layout();
  let game: Game | null = null;
  let offline: OfflineCopy | null = null;
  const audio = createAudio();
  const pacer = new Pacer(isPhone());
  pacer.watchBattery();

  const applySettings = (s: Settings) => {
    setLang(s.lang);
    pacer.saver = s.saver;
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    if (game) {
      game.rig.baseFov = s.fov;
      game.rig.shakeEnabled = s.cameraShake;
      game.pureRival = s.rival === 'pure';
      game.progress.relaxed = s.relaxed;
      input.invertY = s.invertY;
    }
  };

  const cb: UiCallbacks = {
    onNewGame: (team, look, slot, difficulty) => game?.newGame(team, look, slot, difficulty),
    onContinue: (slot) => game?.continueGame(slot),
    onSisterGame: () => analytics.capture('sister_game_clicked', { destination_game: 'bumbarush' }),
    onErase: (slot) => game?.eraseGame(slot),
    onTryLook: (look, team) => game?.tryLook(look, team),
    onLook: (look) => game?.wear(look),
    onPause: () => game?.pause(),
    onResume: () => game?.resume(),
    onQuit: () => {
      game?.progress.save();
      game?.resume();
      game?.toTitle();
    },
    onSettings: (s) => {
      const reload = s.quality !== settings.quality;
      settings = s;
      saveSettings(s);
      analytics.update(s);
      applySettings(s);
      ui.setSettings(s);
      // Textures, shadows and foliage density are baked per tier.
      if (reload) {
        game?.progress.save();
        location.reload();
      }
    },
    onPhone: (open) => {
      if (open && game?.mode === 'drive') game.openPhone();
    },
    onAcceptJob: (id) => game?.acceptById(id),
    onPin: (pin) => game?.setPin(pin),
    onAbandonJob: () => {
      ui.hidePhone();
      game?.abandonJob();
    },
    onRescue: () => game?.rescue(),
    onBuy: (id) => game?.buy(id),
    onPaint: (id) => game?.paint(id),
    onHorn: (id) => game?.hornBuy(id),
    onAccessory: (id) => game?.accessory(id),
    onRepair: () => game?.repair(),
    onCloseShop: () => void game?.closeShop(),
    onEndDay: () => void game?.endDay(),
    onPhotoMode: (on) => {
      if (on && !game?.paused) game?.action('photo');
      else game?.setPhoto(on);
    },
    onRadio: () => game?.action('radio'),
    onSnap: () => engine.snap(),
    onOffline: (what) => void offline?.[what](),
    onTitleScreen: (visible) => offline?.atTitle(visible),
    sfx: (n) => audio.play(n),
    grabs: (x, y, r) => !!game?.grabs((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, (r / innerHeight) * 2),
  };
  const ui = createUi($('ui'), layout, cb, settings);
  ui.loading(0, '');
  // Not while developing, where files change all the time, nor inside somebody else's page, which would not open offline.
  if (import.meta.env.PROD && !viva && isSecureContext && self === top) offline = new OfflineCopy((o) => ui.setOffline(o));

  // Every painted sign is drawn to a canvas while the world is built: the lettering must be ready first.
  const glyphs = 'AÁÂÃÇÉÊÍÓÔÕÚaáâãçéêíóôõúñ0123456789';
  await Promise.all(["32px 'Bungee'", "600 32px 'Baloo 2 Variable'", "800 32px 'Baloo 2 Variable'"].map((f) => document.fonts.load(f, glyphs))).catch(() => {});

  const engine = new Engine($('view'), settings.quality);
  const analytics = createAnalytics(settings, engine.quality);
  engine.adaptive = !manual;
  const input = new Input(engine.renderer.domElement, ui.touch);
  engine.renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fatal(tr({ pt: 'A placa de vídeo cansou. Recarregue a página para continuar (teu progresso está salvo).', en: 'The graphics card gave up. Reload the page to continue (your progress is saved).' }));
  });

  const built: Built = await buildWorld(engine, layout, ui, input, audio, (p, key) => ui.loading(p, tr(LOADING[key] ?? { pt: '', en: '' })));
  if (viva) built.world.store = null;
  game = new Game(built.world, analytics.capture);
  const g = game;
  applySettings(settings);
  input.onAction = (a, inMenu) => g.action(a, inMenu);
  input.onNav = (d) => ui.nav(d);
  const ride = new RideFeedback(g, built.world.fx, audio);

  const ctx: FrameCtx = {
    time: 0, dt: 0, camera: engine.camera, player: g.viewPos, playerVel: g.sim.vel, hour: g.hour, night: 0, rain: 0, wind: 0.35, festival: 0, quality: engine.quality,
  };
  const focus = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let acc = 0;

  let override: Partial<typeof input.drive> | null = null;
  const simulate = (dt: number) => {
    const hold = g.paused || g.photo || (ui.blocking && g.mode === 'drive');
    input.menu = ui.blocking;
    input.framing = g.photo;
    input.update(dt);
    if (override) Object.assign(input.drive, override);
    if (!hold) {
      acc = Math.min(acc + dt, STEP * 5);
      while (acc >= STEP) {
        g.fixed();
        acc -= STEP;
      }
    }
    return !hold;
  };

  const present = (dt: number, active: boolean) => {
    g.frame(dt, acc / STEP);
    ctx.dt = dt;
    ctx.time += dt;
    ctx.musicBeat = audio.musicBeat;
    ctx.hour = g.lookHour;
    ctx.night = g.night;
    ctx.rain = g.lookRain;
    ctx.festival = g.festival;
    ctx.wind = 0.32 + g.rain * 0.55;
    G.uTime.value = ctx.time;
    G.uNight.value = ctx.night;
    G.uRain.value = g.mode === 'shop' ? 0 : Math.max(g.rain, g.sim.wet * 0.75);
    G.uFlood.value = g.flood;
    G.uWind.value = ctx.wind;
    G.uFestival.value = ctx.festival;

    engine.camera.getWorldDirection(dir);
    if (g.rig.cinematic) {
      // Cutscenes may look at places far from the motocar: keep the shadows where the lens points.
      focus.copy(engine.camera.position).addScaledVector(dir, 26);
      focus.y = terrainHeight(focus.x, focus.z);
    } else focus.copy(g.viewPos);
    const a = built.atmosphere;
    a.setTime(g.lookHour, g.lookRain);
    a.follow(focus, dir, dt);
    a.update(ctx);
    // Bright, open shadows by day; nights stay dark so lamps and neon can do their job.
    engine.exposureScale = 1.27 - 0.3 * g.night;
    engine.exposure = a.exposure;
    engine.setLook({ night: g.night, flash: g.flash, focus: g.mode === 'shop' || g.mode === 'cut' ? 0.35 : 0 });
    const speed = g.mode === 'drive' ? Math.max(0, (Math.abs(g.sim.speed) - 13) / 16) : 0;
    engine.speedAmount = Math.min(1, speed * 0.7 + (g.sim.boosting && g.mode === 'drive' ? 0.45 : 0));
    built.headlight(g.sim.pose.headlight, g.progress.s.loadout.lights, dt);
    built.update(ctx);
    ride.update(dt, engine.camera, active && g.mode === 'drive');
  };

  ui.loading(0.96, tr(LOADING.lights));
  g.rig.orbitAround(g.sim.pos, 9, 3);
  present(1 / 60, false);
  await engine.preload().catch(() => {});
  ui.loading(1, '');
  if (import.meta.env.DEV || import.meta.env.MODE === 'viva') {
    if (viva) (await import('../dev/viva')).openViva(g);
    else g.toTitle();
  } else g.toTitle();
  offline?.settled();
  analytics.capture('game_loaded');

  const unlock = () => void audio.unlock();
  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { passive: true });
  document.addEventListener('visibilitychange', () => {
    audio.setPaused(document.hidden || g.paused);
    if (document.hidden && g.mode === 'drive' && !ui.blocking) g.pause();
    // Some browsers drop the picture of a page in the background.
    engine.stale = true;
  });

  if (manual || params.has('dev')) {
    Object.assign(window, {
      __g: g, __engine: engine, __ui: ui, __pacer: pacer, __built: built, THREE,
      /** Advances the game without drawing. */
      __run: (seconds: number, drive?: Partial<typeof input.drive>) => {
        for (let t = 0; t < seconds; t += 1 / 30) {
          override = drive ?? null;
          present(1 / 30, simulate(1 / 30));
        }
        override = null;
      },
      /** Free camera for screenshots: draws one frame from a fixed viewpoint. */
      __shot: (p: number[], l: number[], fov = 55, hour?: number) => {
        if (hour !== undefined) g.hour = hour;
        g.rig.play({ from: new THREE.Vector3(...p), to: new THREE.Vector3(...p), lookFrom: new THREE.Vector3(...l), lookTo: new THREE.Vector3(...l), seconds: 999, fov });
        for (let i = 0; i < 4; i++) present(1 / 30, false);
        engine.render(1 / 60);
        return { calls: engine.renderer.info.render.calls, tris: engine.renderer.info.render.triangles };
      },
      __draw: () => {
        engine.render(1 / 60);
        return { calls: engine.renderer.info.render.calls, tris: engine.renderer.info.render.triangles, geos: engine.renderer.info.memory.geometries, tex: engine.renderer.info.memory.textures };
      },
    });
  }
  if (manual) {
    (window as unknown as { __ready: boolean }).__ready = true;
    return;
  }

  let frozen = 0, idle = 0;
  const mood = (dt: number): Mood => {
    const hold = g.paused || (ui.blocking && g.mode === 'drive');
    frozen = hold && (!g.photo || ui.covered) ? frozen + dt : 0;
    if (frozen > SETTLE) return 'still';
    // A view that follows a finger has to keep up with it, wherever that is.
    const looking = input.looking || Math.abs(input.lookX) + Math.abs(input.lookY) > 0.0005;
    if (g.mode !== 'drive') idle = 0;
    else idle = looking || (!hold && (Math.abs(g.sim.speed) > 0.5 || input.drive.throttle > 0 || input.drive.brake > 0)) ? 0 : idle + dt;
    return looking || (g.mode === 'drive' && idle < LINGER) ? 'action' : 'calm';
  };

  let last = performance.now(), nap = 0;
  let ticked = last;
  const loop = (now: number) => {
    const m = mood(Math.min(0.1, (now - ticked) / 1000));
    ticked = now;
    const pace = pacer.interval(m), asleep = pace === Infinity;
    if (asleep) nap = window.setTimeout(wake, input.usingPad ? NAP / 3 : NAP);
    else requestAnimationFrame(loop);
    engine.plan(asleep ? 0 : pace, pace > pacer.interval('action'));
    const due = pacer.due(now, m) || engine.stale;
    if (due || asleep) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const active = simulate(dt);
      if (due) {
        present(dt, active);
        engine.render(dt);
        if (engine.struggling) pacer.strained = true;
      }
    }
  };
  const wake = () => {
    if (!nap) return;
    clearTimeout(nap);
    nap = 0;
    requestAnimationFrame(loop);
  };
  for (const e of ['click', 'keydown', 'resize', 'visibilitychange']) addEventListener(e, wake, { passive: true, capture: true });
  requestAnimationFrame(loop);
  (window as unknown as { __ready: boolean }).__ready = true;
}

main().catch((e: unknown) => {
  console.error(e);
  fatal('Deu ruim ao carregar o jogo. Recarregue a página. / Something went wrong while loading: please reload.');
});
