/** Minimal typed event emitter. */
export class Emitter<E extends object> {
  private map = new Map<keyof E, Set<(p: never) => void>>();

  on<K extends keyof E>(k: K, fn: (p: E[K]) => void): () => void {
    let set = this.map.get(k);
    if (!set) this.map.set(k, (set = new Set()));
    set.add(fn as (p: never) => void);
    return () => set.delete(fn as (p: never) => void);
  }

  emit<K extends keyof E>(k: K, p: E[K]): void {
    const set = this.map.get(k);
    if (set) for (const fn of [...set]) (fn as (p: E[K]) => void)(p);
  }

  clear() {
    this.map.clear();
  }
}
