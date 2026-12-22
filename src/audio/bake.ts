/** One address book for every baked sound. Shared by the worker, the main-thread fallback, the tests and the bench. */
import type { SfxName } from '../core/contracts';
import type { Baked } from './dsp';
import { engineLoop } from './engine';
import { instrumentRecipe } from './instruments';
import { LOOPS } from './loops';
import { SFX, toadaRiff } from './sfx';
import { bird, frog, macaw, moo } from './voices';

/** Null for unknown ids and for a recipe that fails: one missing sound must not hold up the queue. */
export function bakeSafely(id: string): Baked | null {
  try {
    return bake(id);
  } catch {
    return null;
  }
}

/**
 *   sfx:<name>:<variant>   bird:<n>  macaw:<n>  frog:<n>   horn:boi  horn:toada
 *   engine:<tier>:<rpm %>:<load %>     steady engine loops, only used without AudioWorklet
 *   anything in LOOPS, anything instrumentRecipe() knows
 */
export function bake(id: string): Baked | null {
  const [kind, a, b, c] = id.split(':');
  switch (kind) {
    case 'sfx': return SFX[a as SfxName]?.make(Number(b)) ?? null;
    case 'bird': return bird(Number(a));
    case 'macaw': return macaw(Number(a));
    case 'frog': return frog(Number(a));
    case 'engine': return { rate: 32000, ch: [engineLoop(32000, { level: Number(a), rpm: Number(b) / 100, load: Number(c) / 100, boost: 0, speed: Number(b) * 0.18 })] };
  }
  if (id === 'horn:boi') return moo(0, true);
  if (id === 'horn:toada') return toadaRiff();
  return (LOOPS[id] ?? instrumentRecipe(id))?.() ?? null;
}
