/** Holds baked sounds and turns them into AudioBuffers on first use. */
import type { Baked } from './dsp';

export class Bank {
  private raw = new Map<string, Baked>();
  private buffers = new Map<string, AudioBuffer>();
  private asked = new Set<string>();
  private missing = new Set<string>();
  private worker: Worker | null = null;
  private slow: string[] = [];
  private slowBusy = false;

  private inline: ((id: string) => Baked | null) | null;

  /** Pass `inline` to bake synchronously on request (bench, tests, offline rendering). */
  constructor(inline: ((id: string) => Baked | null) | null = null) {
    this.inline = inline;
    if (inline || typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: string; sound: Baked | null }>) => this.store(e.data.id, e.data.sound);
      this.worker.onerror = () => this.fallback();
    } catch {
      this.worker = null;
    }
  }

  private store(id: string, sound: Baked | null) {
    if (sound) this.raw.set(id, sound);
    else this.missing.add(id);
  }

  /** The worker could not start: bake on the main thread in small bites. */
  private fallback() {
    this.worker?.terminate();
    this.worker = null;
    this.slow = [...this.asked].filter((id) => !this.ready(id));
    this.crawl();
  }

  private crawl() {
    if (this.slowBusy || !this.slow.length) return;
    this.slowBusy = true;
    void import('./bake').then(({ bakeSafely }) => {
      const step = () => {
        const id = this.slow.shift();
        if (id === undefined) {
          this.slowBusy = false;
          return;
        }
        if (!this.ready(id)) this.store(id, bakeSafely(id));
        setTimeout(step, 8);
      };
      step();
    });
  }

  request(ids: readonly string[], urgent = false) {
    const fresh = ids.filter((id) => !this.ready(id) && (urgent || !this.asked.has(id)));
    if (!fresh.length) return;
    for (const id of fresh) this.asked.add(id);
    if (this.inline) for (const id of fresh) this.store(id, this.inline(id));
    else if (this.worker) this.worker.postMessage({ ids: fresh, urgent });
    else {
      this.slow = urgent ? [...fresh, ...this.slow] : [...this.slow, ...fresh];
      this.crawl();
    }
  }

  ready(id: string): boolean {
    return this.buffers.has(id) || this.raw.has(id) || this.missing.has(id);
  }

  allReady(ids: readonly string[]): boolean {
    for (const id of ids) if (!this.ready(id)) return false;
    return true;
  }

  /** The sound as an AudioBuffer, or null (and queued up front) when it is not baked yet. */
  get(ctx: BaseAudioContext, id: string): AudioBuffer | null {
    const hit = this.buffers.get(id);
    if (hit) return hit;
    const raw = this.raw.get(id);
    if (!raw) {
      if (!this.asked.has(id)) this.request([id], true);
      if (!this.raw.has(id)) return null;
      return this.get(ctx, id);
    }
    const b = ctx.createBuffer(raw.ch.length, raw.ch[0].length, raw.rate);
    raw.ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    this.buffers.set(id, b);
    this.raw.delete(id);
    return b;
  }
}
