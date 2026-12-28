import { playlist, type Recording } from './playlist';
import type { BarClock } from './player';
import type { Rig } from './rig';

export type LoadSong = (url: string) => Promise<AudioBuffer>;

/** Each radio edit leaves a short pickup before the first drum attack. */
const PICKUP = 0.066;

interface Cut {
  song: Recording;
  buffer: AudioBuffer;
}

/** One continuous station through both the city and river soundscapes. */
export class Radio {
  private order = playlist();
  private bass: BiquadFilterNode;
  private output: GainNode;
  private level = -1;
  private speakers = -1;
  private current: Cut | null = null;
  private next: Cut | null = null;
  private loading = false;
  private waitUntil = 0;
  private retryAt = 0;
  private offset = 0;
  private live: { source: AudioBufferSourceNode; gain: GainNode; start: number; clock: BarClock } | null = null;

  constructor(private rig: Rig, private load: LoadSong) {
    this.bass = rig.ctx.createBiquadFilter();
    this.bass.type = 'lowshelf';
    this.bass.frequency.value = 170;
    this.output = rig.ctx.createGain();
    this.output.gain.value = 0.6;
    this.bass.connect(this.output).connect(rig.music);
  }

  get clock() {
    return this.live?.clock;
  }

  get nowPlaying() {
    return this.live ? this.current?.song ?? null : null;
  }

  private async prepare() {
    this.loading = true;
    this.waitUntil = this.rig.ctx.currentTime + 1.5;
    const song = this.order.next().value;
    try {
      this.next = { song, buffer: await this.load(song.url) };
      this.retryAt = 0;
    } catch {
      // Leave the synthesised station available on a bad connection.
      this.retryAt = this.rig.ctx.currentTime + 5;
    } finally {
      this.loading = false;
    }
  }

  /** Only decode a second recording near the outro; the other eighteen stay on disk. */
  tune(level: number, speakers: number) {
    const { ctx } = this.rig, now = ctx.currentTime;
    const elapsed = this.live ? now - this.live.start : this.offset;
    const left = this.current ? this.current.buffer.duration - elapsed : 0;
    if (left < 12 && !this.next && !this.loading && now >= this.retryAt) void this.prepare();
    if (this.live && (left <= 0 || (left <= 0.95 && this.next))) {
      this.live = null; // The outgoing file already has its own short fade to silence.
      this.current = null;
      this.offset = 0;
    }
    if (!this.current && this.next) {
      this.current = this.next;
      this.next = null;
    }
    // Don't start a few stray notes of the fallback while the first MP3 decodes.
    if (!this.current) return this.loading && !this.retryAt && now < this.waitUntil;
    if (!this.live) {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = this.current.buffer;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, now, 0.2);
      source.connect(gain).connect(this.bass);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start(now, this.offset);
      const start = now - this.offset;
      this.live = { source, gain, start, clock: { origin: start + PICKUP, seconds: 120 / this.current.song.bpm } };
    }
    if (this.level !== level || this.speakers !== speakers) {
      this.level = level;
      this.speakers = speakers;
      this.bass.gain.setTargetAtTime(speakers * 3.5, now, 0.2);
      this.output.gain.setTargetAtTime(0.57 + level * 0.12, now, 0.2);
    }
    return true;
  }

  stop() {
    if (!this.live) return;
    const now = this.rig.ctx.currentTime;
    this.offset = now - this.live.start;
    this.live.gain.gain.setTargetAtTime(0, now, 0.08);
    this.live.source.stop(now + 0.5);
    this.live = null;
    if (this.current && this.offset >= this.current.buffer.duration - 1) {
      this.current = null;
      this.offset = 0;
    }
  }
}
