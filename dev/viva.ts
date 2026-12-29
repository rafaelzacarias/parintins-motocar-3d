/** Local scenario picker. The live game runs as usual, but with no save store attached. */
import { Vector3 } from 'three';
import type { Team } from '../src/core/contracts';
import { getLang } from '../src/core/lang';
import { Rng } from '../src/core/rng';
import { LEVELS, PROLOGUE, STORY } from '../src/game/data';
import type { Game } from '../src/game/game';
import { makeJob } from '../src/game/jobs';
import { newSave } from '../src/game/progress';
import { requestFor, type RequestKind } from '../src/game/requests';
import type { Gathering } from '../src/game/streetLife';
import { el, html } from '../src/ui/dom';
import { PALCO_Z, STAGE_H } from '../src/world/arena/currais';
import { alongPoly } from '../src/world/layout';

const txt = (pt: string, en: string) => getLang() === 'pt' ? pt : en;
const requests = {
  away: ['Cliente ausente', 'Nobody home'], address: ['Endereço errado', 'Wrong address'],
  extra: ['Mais uma entrega', 'Extra order'], rain: ['Antes do toró', 'Beat the rain'],
  change: ['Novo destino', 'New destination'], return: ['Esqueci a carteira', 'Forgot my wallet'],
  errand: ['Passadinha', 'Quick stop'], boat: ['Pegar o recreio', 'Catch the boat'],
} as const;
const events = {
  procession: ['Procissão', 'Procession', 3, 8.3],
  football: ['Fim da pelada', 'Final whistle', 2, 16.1], heat: ['Quentura', 'Heat wave', 1, 12.1],
  boat: ['Recreio no Porto', 'Boat arrival', 2, 8.1], friday: ['Sexta no curral', 'Friday night', 5, 19.2],
} as const;

function watchRehearsal(g: Game, team: Team) {
  const L = g.w.layout, event = L.streetEvent!, edge = L.edges[event.edge!];
  const { x, z, dx, dz } = alongPoly(edge.pts, edge.length / 2);
  const at = (side: number, height: number, distance: number) =>
    new Vector3(x - dx * distance - dz * side, g.groundY(x, z) + height, z - dz * distance + dx * side);
  const red = team === 'garantido';
  const bar = el(html`<aside class="ensaio-view">
    <style>
      .ensaio-view { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:var(--st) var(--sr) var(--sb) var(--sl); }
      .ensaio-view h2 { color:white; font:1.1rem/1.2 var(--disp); text-align:center; border:.15rem solid var(--paper); border-radius:var(--leaf); padding:.55rem 1.1rem; box-shadow:0 .2rem .5rem #0007; background:${red ? '#aa1118' : '#0a47bd'}; }
      .ensaio-view nav { display:flex; gap:.6rem; pointer-events:auto; }
      .mpui .ensaio-view .btn { padding:.85rem .7rem; font-size:.88rem; }
      @media (max-width:420px) { .mpui .ensaio-view .btn { padding-inline:.45rem; font-size:.78rem; } }
    </style>
    <h2>${red ? 'Garantido · Batucada' : 'Caprichoso · Marujada de Guerra'}</h2>
    <nav>
      <button class="btn wood" data-back>${txt('Voltar', 'Back')}</button>
      <button class="btn" data-view></button>
      <button class="btn blue" data-stage></button>
      <button class="btn green" data-drive>${txt('Dirigir', 'Drive')}</button>
    </nav>
  </aside>`);
  g.mode = 'cut';
  g.sim.locked = true;
  g['clearMarkers']();
  if (g.radioOn) g.w.audio.music('none', 0);
  const lens = bar.querySelector('button[data-view]')!;
  const stage = bar.querySelector('button[data-stage]')!;
  const yard = L.place(`curral_${team}`);
  const scene = (x: number, y: number, z: number) => new Vector3(yard.x + x, yard.y + STAGE_H + y, yard.z + PALCO_Z + z);
  let palco = new URLSearchParams(location.search).get('view') === 'palco';
  let close = false;
  const frame = () => {
    const portrait = innerHeight > innerWidth;
    const aim = palco ? (close ? scene(-3.2, 1.3, 0.6) : scene(0, 1.15, 0.35)) : close ? at(0.42, 1.22, -0.6) : at(0, 1.15, 2.85);
    const fov = portrait ? (palco && !close ? 86 : 68) : palco && !close ? 49 : close ? 54 : 44;
    const stageDistance = Math.max(12.5, 3.5 + 8.4 * innerHeight / (innerWidth * Math.tan(fov * Math.PI / 360)));
    const eye = palco ? (close ? scene(-2.1, 2.2, 5.4) : scene(0, 4.4, stageDistance)) : close ? at(1.7, 2.8, 3.65) : at(0.12, 4.2, 12.5);
    g.rig.play({ from: eye, to: eye, lookFrom: aim, lookTo: aim, seconds: 1, fov });
    lens.textContent = close ? (palco ? txt('Geral', 'Wide') : txt('Ver o boi', 'See the boi')) : txt('Ritmistas', 'Players');
    stage.textContent = palco ? txt('Rua', 'Street') : txt('Palco', 'Stage');
  };
  lens.addEventListener('click', () => { close = !close; g.rig.ease(0.45); frame(); });
  stage.addEventListener('click', () => { palco = !palco; close = false; frame(); });
  bar.querySelector('[data-drive]')!.addEventListener('click', () => {
    removeEventListener('resize', frame);
    bar.remove();
    g['enterDrive']();
  });
  bar.querySelector('[data-back]')!.addEventListener('click', () => { location.search = '?dev=viva'; });
  document.querySelector('.mpui')!.append(bar);
  addEventListener('resize', frame);
  frame();
}

export function openViva(g: Game) {
  const picker = el(html`<section class="scr viva scroll">
    <style>
      .mpui .viva { z-index:100; display:grid; place-items:center; background:var(--weave),#10291e; overflow:auto; padding:var(--st) var(--sr) var(--sb) var(--sl); }
      .viva article { width:min(100%,48rem); }
      .viva h1,.viva h2 { font:1.65rem/1.2 var(--disp); color:var(--gold); }
      .viva h2 { font-size:1.05rem; margin:1.3rem 0 .6rem; color:var(--paper); }
      .viva p { margin-top:.4rem; }
      .viva nav { display:grid; grid-template-columns:repeat(auto-fit,minmax(12rem,1fr)); gap:.8rem; }
      .viva .btn { font-size:.9rem; padding:.9rem .4rem; white-space:normal; text-align:center; min-height:3.4rem; }
      .viva nav.ensaios { margin-top:.95rem; grid-template-columns:1fr 1fr; }
      .viva a { color:var(--gold); display:inline-block; margin-top:1.6rem; }
      @media (max-height: 520px) and (min-aspect-ratio: 1/1) {
        .viva article { width:min(100%,65rem); }
        .viva h1 { display:inline; font-size:1.25rem; }
        .viva p { display:inline; margin-left:1rem; }
        .viva nav { grid-template-columns:repeat(4,1fr); gap:.65rem; }
        .viva h2,.viva a { margin-top:.8rem; }
        .viva .btn { min-height:2.9rem; padding:.55rem .35rem; }
      }
    </style>
    <article><h1>Parintins Viva</h1><p>${txt('Teste sem gravar. Recarregue para escolher de novo.', 'No saves. Reload to choose another scene.')}</p>
    <nav class="ensaios">
      <button class="btn red" data-team="garantido">${txt('Ensaio', 'Rehearsal')} · Garantido</button>
      <button class="btn blue" data-team="caprichoso">${txt('Ensaio', 'Rehearsal')} · Caprichoso</button>
    </nav>
    <h2>${txt('Zap · embarque e dirija uns 40 m', 'Zap · pick up and drive about 40 m')}</h2>
    <nav>${Object.entries(requests).map(([key, [pt, en]]) => html`<button class="btn" data-job="${key}">${txt(pt, en)}</button>`)}</nav>
    <h2>${txt('Na rua · confira o mapa e o Zap', 'In town · check the map and Zap')}</h2>
    <nav>${Object.entries(events).map(([key, [pt, en]]) => html`<button class="btn green" data-event="${key}">${txt(pt, en)}</button>`)}</nav>
    <h2>${txt('Memória da ilha', 'Island memories')}</h2>
    <nav><button class="btn wood" data-job="regular">${txt('Freguês que já esperou', 'Returning customer')}</button>
      <button class="btn wood" data-job="move">${txt('Mudança da Nazaré', 'Nazaré’s move')}</button></nav>
    <a href="./">${txt('Voltar ao jogo normal', 'Back to the regular game')}</a></article></section>`);
  document.querySelector('.mpui')!.append(picker);
  picker.addEventListener('click', async (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    const kind = button.dataset.job as RequestKind | 'regular' | 'move' | undefined;
    const team = button.dataset.team as Team | undefined;
    const event = button.dataset.event as Exclude<Gathering, 'rehearsal'> | undefined;
    const save = newSave(team ?? 'garantido');
    Object.assign(save, { day: team ? 1 : event ? events[event][2] : 2, level: 8, fame: LEVELS[7].fame, money: 750,
      pedalDone: PROLOGUE.length, storyDone: kind === 'move' ? 5 : STORY.length, finished: kind !== 'move' });
    Object.assign(save.loadout, { engine: 2, brakes: 2, bed: 1, canopy: 2, straps: 1 });
    g.progress.start(save, null);
    picker.remove();
    await g.startDay();
    g['storm'] = { at: 99, len: 0 };
    g.tutorial.hush(45);
    await new Promise(requestAnimationFrame);
    const L = g.w.layout;
    if (event || team) {
      g.hour = event ? events[event][3] : 19.35;
      g.updateStreets(event ?? 'rehearsal');
      const site = L.streetEvent!;
      const road = L.nearestEdge(site.x, site.z);
      const x = road.x - 26 * road.dx, z = road.z - 26 * road.dz;
      g.sim.teleport(x, g.groundY(x, z), z, Math.atan2(road.dx, road.dz));
    } else if (kind) {
      const c = g['jobContext']();
      const ride = ['change', 'errand', 'return', 'boat', 'regular'].includes(kind);
      for (let seed = 1; seed <= 100; seed++) {
        const j = kind === 'move' ? g.story! : makeJob({ ...c, rng: new Rng(seed) }, ride ? 'pax' : 'gas');
        if (kind === 'regular') {
          g.history.customers.push({ key: j.client, reaction: 'late' });
        } else if (kind !== 'move') {
          if (j.plan.length !== 1 || j.distance < 220) continue;
          if (kind === 'rain') g['storm'] = { at: g.hour + j.time * 0.8 / 29, len: 1.5 };
          if (!requestFor(j, { layout: L, slots: c.tune.slots, untilRain: g.untilRain }, kind)) continue;
        }
        await g.accept(j, true, kind === 'move' || kind === 'regular' ? undefined : kind);
        const p = j.pickup;
        const x = p.x - Math.sin(p.heading) * (kind === 'regular' ? 14 : 0);
        const z = p.z - Math.cos(p.heading) * (kind === 'regular' ? 14 : 0);
        g.sim.teleport(x, g.groundY(x, z), z, p.heading);
        break;
      }
    }
    g.rig.snap(g.sim);
    g.refreshRoute(true);
    if (team) watchRehearsal(g, team);
  });
  const team = new URLSearchParams(location.search).get('ensaio');
  if (team === 'garantido' || team === 'caprichoso') picker.querySelector<HTMLButtonElement>(`[data-team="${team}"]`)!.click();
}
