/**
 * The motocar's voice: a single-cylinder four-stroke synthesised one combustion at a time.
 *
 * `engineKernel` MUST stay self-contained (no imports, no module constants): its source text is shipped to the
 * AudioWorklet through a Blob URL. The same function renders the loops used where AudioWorklet is unavailable
 * (plain http, old browsers) and is unit-tested directly.
 */
export interface EngineFrame {
  /** 0..1 each. */
  rpm: number;
  load: number;
  boost: number;
  /** Upgrade tier 0..4. */
  level: number;
  /** m/s: chain and gear whir. */
  speed: number;
  gain: number;
}

export const ENGINE_PARAMS = ['rpm', 'load', 'boost', 'level', 'speed', 'gain'] as const;

export function engineKernel(sr: number, seed: number) {
  let s = seed | 1;
  const rnd = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const filter = () => ({ a1: 0, a2: 0, a3: 0, k: 1, s1: 0, s2: 0 });
  type F = ReturnType<typeof filter>;
  const tune = (o: F, f: number, q: number) => {
    const g = Math.tan(Math.PI * Math.min(0.45, f / sr));
    o.k = 1 / q;
    o.a1 = 1 / (1 + g * (g + o.k));
    o.a2 = g * o.a1;
    o.a3 = g * o.a2;
  };
  const band = (o: F, x: number) => {
    const v3 = x - o.s2, v1 = o.a1 * o.s1 + o.a2 * v3, v2 = o.s2 + o.a2 * o.s1 + o.a3 * v3;
    o.s1 = 2 * v1 - o.s1;
    o.s2 = 2 * v2 - o.s2;
    return o.k * v1;
  };
  const low = (o: F, x: number) => {
    const v3 = x - o.s2, v1 = o.a1 * o.s1 + o.a2 * v3, v2 = o.s2 + o.a2 * o.s1 + o.a3 * v3;
    o.s1 = 2 * v1 - o.s1;
    o.s2 = 2 * v2 - o.s2;
    return v2;
  };

  // Tier character, from a tired 125 with a holed silencer to a turbocharged 300.
  // idle Hz, top Hz, size, thump, body, bark, rasp, air, leak, rattle, mech, vary, miss, pop, cutoff, drive, turbo
  const TIERS = [
    [9.2, 60, 1.28, 0.3, 0.75, 1.5, 1.35, 0.6, 0.8, 0.85, 1.0, 0.34, 0.07, 0.12, 4200, 0.8, 0],
    [10.4, 67, 1.12, 0.45, 0.85, 1.25, 0.95, 0.45, 0.14, 0.14, 0.6, 0.18, 0.01, 0.07, 3500, 0.72, 0],
    [10.8, 73, 1.0, 0.52, 0.9, 1.3, 1.0, 0.5, 0, 0.05, 0.45, 0.14, 0, 0.16, 3800, 0.74, 0],
    [11.6, 82, 0.95, 0.52, 0.85, 1.5, 1.3, 0.6, 0, 0, 0.4, 0.12, 0, 0.34, 4600, 0.78, 0],
    [10, 78, 0.84, 0.62, 0.9, 1.45, 1.2, 0.6, 0, 0, 0.34, 0.12, 0, 0.3, 4500, 0.78, 1],
  ];
  const P = TIERS[0].slice();
  let ready = false;

  // Parallel exhaust resonances: thump, body, bark, rasp, edge.
  const RES = [[96, 2.1], [205, 2.6], [430, 3], [880, 2.8], [1700, 2]];
  const res = RES.map(filter);
  const gains = [0, 0, 0, 0, 0];
  const air = filter(), leak = filter(), intake = filter(), tick1 = filter(), tick2 = filter();
  const rat1 = filter(), rat2 = filter(), wind = filter(), valve = filter(), out1 = filter(), out2 = filter(), dc = filter();
  tune(tick1, 2650, 6);
  tune(tick2, 4300, 7);
  tune(rat1, 1240, 9);
  tune(rat2, 3150, 8);
  tune(leak, 3000, 0.7);
  tune(dc, 32, 0.707);

  const pipe = new Float32Array(1024);
  let pi = 0, pipeLp = 0;
  let rpm = 0, load = 0, boost = 0, speed = 0, gain = 0;
  let ph = 0, jit = 1, amp = 1, tp = 1, even = 1, evt = 0;
  let popAt = 2, popAmp = 0, popT = 1, popEnv = 0, echoPop = 0, echoT = 0;
  let shake = 0, loose = 0.5, spool = 0, bov = 0, bovT = 0, lastLoad = 0, unburnt = 0;
  let w1 = 0, w2 = 0, w3 = 0;
  const EVENTS = [0.27, 0.36, 0.56, 0.8, 9];

  return (out: Float32Array, n: number, p: EngineFrame) => {
    const dtb = n / sr;
    const ease = (t: number) => 1 - Math.exp(-dtb / t);
    if (p.gain <= 0 && gain < 1e-4) {
      gain = 0;
      out.fill(0, 0, n);
      return;
    }
    const tier = TIERS[Math.max(0, Math.min(4, Math.round(p.level)))];
    for (let i = 0; i < P.length; i++) P[i] += (tier[i] - P[i]) * (ready ? ease(0.12) : 1);
    if (!ready) {
      rpm = p.rpm;
      load = p.load;
      speed = p.speed;
      ready = true;
    }
    rpm += (p.rpm - rpm) * ease(0.045);
    load += (p.load - load) * ease(0.05);
    boost += (p.boost - boost) * ease(0.12);
    speed += (p.speed - speed) * ease(0.1);
    const g0 = gain;
    gain += (p.gain - gain) * ease(0.06);

    const r = rpm < 0 ? 0 : rpm > 1.05 ? 1.05 : rpm, l = load < 0 ? 0 : load > 1 ? 1 : load;
    const hz = P[0] + (P[1] - P[0]) * r ** 1.12;
    const size = P[2], hot = 1 + 0.1 * l + 0.08 * r;
    const overrun = l < 0.14 && r > 0.26;
    // A quick gulp through the carb on throttle opening; only a little fuel left to crackle on lift-off.
    const gulp = Math.max(0, l - lastLoad);
    unburnt += (l - unburnt) * ease(l > unburnt ? 0.1 : 0.28);
    for (let i = 0; i < 5; i++) tune(res[i], RES[i][0] * size * hot, RES[i][1]);
    const bright = 0.45 + 0.55 * l + 0.35 * r;
    gains[0] = P[3] * (1.65 - 0.32 * r + 0.32 * l);
    gains[1] = P[4] * (1.25 - 0.2 * r + 0.15 * l);
    gains[2] = P[5] * (1.25 + 0.45 * r + 0.3 * l);
    gains[3] = P[6] * 2.4 * bright;
    gains[4] = P[6] * 1.7 * bright * bright;
    tune(air, 1250 * size, 0.6);
    tune(intake, (300 + 260 * r) * size, 1.6);
    tune(wind, 420 + 1500 * boost + 300 * r, 0.8);
    const cut = P[14] * (0.5 + 0.35 * l + 0.3 * r + 0.25 * boost);
    tune(out1, cut, 0.54);
    tune(out2, cut * 1.15, 1.1);
    const tau = (0.95 - 0.35 * r - 0.12 * l) * 0.001 * (0.8 + 0.2 / size);
    const delay = Math.min(1000, (sr * 0.0041) / size), di = delay | 0, df = delay - di;
    const drive = P[15] * (0.85 + 0.35 * l), level = 1.75 * (1 - 0.38 * r) * (1 - 0.26 * l) * (hz / 20) ** -0.16;

    // Turbo: spools with load, whistles, and dumps its pressure when the throttle snaps shut.
    const want = l * r * P[16];
    spool += (want - spool) * ease(want > spool ? 0.55 : 0.9);
    if (lastLoad - l > 0.0016 * (dtb * 344) && l < 0.5 && spool > 0.3 && bovT <= 0) {
      bov = spool;
      bovT = 0.42;
      spool *= 0.35;
    }
    lastLoad += (l - lastLoad) * ease(0.09);
    if (bovT > 0) {
      bovT -= dtb;
      tune(valve, 1500 + 3600 * Math.max(0, bovT / 0.42), 1.1);
    }
    loose += (rnd() - 0.5) * 0.05;
    loose = loose < 0.1 ? 0.1 : loose > 1 ? 1 : loose;

    const dt = 1 / sr, dph = hz / sr;
    const spin = 1 - Math.exp(-dt / 0.006);
    for (let i = 0; i < n; i++) {
      ph += dph * jit;
      tp += dt;
      if (ph >= 1) {
        ph -= 1;
        evt = 0;
        tp = (ph / dph) * dt;
        even = -even;
        const wild = P[11] * (1 - 0.62 * r);
        jit = 1 + wild * 0.16 * (rnd() - 0.5);
        amp = (0.62 + 0.38 * l) * (1 + wild * (2 * rnd() - 1) + even * 0.1 * (1 - r));
        if (rnd() < P[12] * (1 - 0.6 * r)) amp *= 0.1;
        if (overrun) {
          amp *= 0.5;
          if (rnd() < P[13] * unburnt * Math.min(1, r * 1.5)) {
            popAt = 0.08 + 0.85 * rnd();
            popAmp = 0.55 + 1.15 * rnd() * rnd();
          }
        }
      }
      const white = rnd() * 2 - 1;

      // Gas flow: sharp blow-down when the valve opens, then the piston pushing out the rest.
      let x = tp / tau;
      const blow = x < 12 ? x * Math.exp(1 - x) : 0;
      const u = ph * 3.8;
      const push = u < 1 ? 4 * u * (1 - u) * 0.2 : 0;
      let flow = amp * (blow + push);

      if (ph >= popAt) {
        popT = 0;
        popEnv = popAmp;
        popAt = 2;
        if (rnd() < 0.45) {
          echoT = 0.025 + 0.05 * rnd();
          echoPop = popAmp * 0.6;
        }
      }
      if (echoPop > 0 && (echoT -= dt) <= 0) {
        popT = 0;
        popEnv = echoPop;
        echoPop = 0;
      }
      let popNoise = 0;
      if (popEnv > 0.002) {
        x = popT / (tau * 0.8);
        popT += dt;
        if (x < 12) flow += popEnv * 1.5 * x * Math.exp(1 - x);
        popNoise = popEnv * white * Math.exp(-popT / 0.009);
        if (popT > 0.08) popEnv = 0;
      }

      const gas = flow * (1 + white * P[7] * (0.18 + 0.4 * l));
      // Pressure wave bouncing in the exhaust pipe, inverted at the open end.
      const a = pipe[(pi - di) & 1023], b = pipe[(pi - di - 1) & 1023];
      pipeLp += 0.42 * (a + (b - a) * df - pipeLp);
      const h = gas - 0.5 * pipeLp;
      pipe[pi] = h;
      pi = (pi + 1) & 1023;

      let y = 0;
      for (let k = 0; k < 5; k++) y += gains[k] * band(res[k], h);
      y += band(air, white * (amp * blow * 0.55 + push + popNoise * 1.6)) * P[7] * (0.35 + 0.9 * l);

      // Intake stroke: a breathy moan that opens up with the throttle.
      const v = (ph - 0.47) * 3.7;
      const suck = v > 0 && v < 1 ? 4 * v * (1 - v) : 0;
      y += band(intake, suck * (0.5 + 0.75 * white)) * (l * l * (0.35 + 0.5 * r) + 1.4 * gulp);

      // Everything below bypasses the silencer's low-pass.
      let z = 0;
      if (P[8] > 0.01) z += band(leak, white * amp * (blow + push * 1.6)) * P[8] * (0.13 + 0.1 * l);

      let hit = 0;
      if (ph > EVENTS[evt]) {
        evt++;
        hit = (0.35 + 0.65 * rnd()) * (0.5 + 0.5 * r);
      }
      z += (band(tick1, hit) * 1.1 + band(tick2, hit) * 0.8) * P[10] * (0.6 - 0.25 * l);

      shake += spin * (Math.abs(h) - shake);
      if (P[9] > 0.01) {
        const knock = rnd() < shake * 0.035 ? (rnd() - 0.5) * P[9] * loose * 2.4 : 0;
        z += band(rat1, knock) + band(rat2, knock) * 0.8;
      }

      w1 += (26 * speed + 40) * dt;
      if (w1 > 1) w1 -= 1;
      const tri = 1 - 4 * Math.abs(w1 - 0.5);
      z += tri * (1.5 - 0.5 * tri * tri) * 0.007 * Math.min(1, speed * 0.07) * (0.35 + l);

      if (boost > 0.004) z += band(wind, white) * boost * 0.3;
      if (spool > 0.02) {
        w2 += (2100 + 4300 * spool) * dt;
        w3 += (2117 + 4336 * spool) * dt;
        if (w2 > 1) w2 -= 1;
        if (w3 > 1) w3 -= 1;
        const a2 = w2 - 0.5, a3 = w3 - 0.5;
        z += (a2 * (1 - 2 * Math.abs(a2)) + a3 * (1 - 2 * Math.abs(a3))) * 0.075 * spool * spool * (1 + 0.25 * white);
      }
      if (bovT > 0) {
        const t = 0.42 - bovT, flap = 0.62 + 0.38 * Math.sin(t * 165);
        z += band(valve, white) * bov * 0.42 * Math.exp(-t / 0.13) * flap * Math.min(1, t * 300);
      }

      x = y * drive;
      x = x > 3 ? 1 : x < -3 ? -1 : (x * (27 + x * x)) / (27 + 9 * x * x);
      x = low(out2, low(out1, x));
      x -= low(dc, x);
      x = (x + z) * level;
      x = x > 1.5 ? 1 : x < -1.5 ? -1 : x - 0.148148 * x * x * x;
      out[i] = x * (g0 + ((gain - g0) * i) / n);
    }
  };
}

/** Source of the AudioWorklet module. */
export function engineWorkletSource(): string {
  return `const make=${engineKernel.toString()};
const names=${JSON.stringify(ENGINE_PARAMS)};
registerProcessor('motocar-engine',class extends AudioWorkletProcessor{
static get parameterDescriptors(){return names.map((name)=>({name,defaultValue:0,automationRate:'k-rate'}))}
constructor(){super();this.run=make(sampleRate,20011);this.f={}}
process(_,out,p){const o=out[0],f=this.f;for(const k of names)f[k]=p[k][0];this.run(o[0],o[0].length,f);for(let c=1;c<o.length;c++)o[c].set(o[0]);return true}
});`;
}

/** Renders a steady seamless loop at one engine speed, for browsers without AudioWorklet. */
export function engineLoop(sr: number, f: Omit<EngineFrame, 'gain'>, seconds = 1.6): Float32Array {
  const run = engineKernel(sr, 991 + Math.round(f.rpm * 100)), xf = Math.round(sr * 0.12);
  const n = Math.round(sr * seconds), warm = Math.round(sr * 0.4), all = new Float32Array(warm + n + xf);
  const frame = { ...f, gain: 1 }, block = new Float32Array(128);
  for (let i = 0; i < all.length; i += 128) {
    run(block, 128, frame);
    all.set(block.subarray(0, Math.min(128, all.length - i)), i);
  }
  const out = all.slice(warm, warm + n);
  for (let i = 0; i < xf; i++) {
    const t = ((i / xf) * Math.PI) / 2;
    out[i] = out[i] * Math.sin(t) + all[warm + n + i] * Math.cos(t);
  }
  return out;
}
