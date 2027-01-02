// Live N-body engine for the sandbox. Runs inside a Web Worker (or Node, for the tests).
// A 2-D particle mesh, the flat version of python/simulate3d.py. Every star pulls on every other star.
// Units: G = 1, disk mass = 1, scale length Rd = 1 -> 3 kpc, 5e10 Msun, 10.96 Myr, 268 km/s.
const NG = 128, M = 2 * NG, H = 12 / NG, EPS = 0.14, DT = 0.1, MYR = 10.96;

// ---- FFT: radix-2, in place, one row or column at a time ----
const COS = new Float64Array(M / 2), SIN = new Float64Array(M / 2), REV = new Uint16Array(M);
for (let i = 0; i < M / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / M); SIN[i] = Math.sin(2 * Math.PI * i / M); }
for (let i = 0, bits = Math.log2(M); i < M; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); REV[i] = r; }
const tr = new Float64Array(M), ti = new Float64Array(M);
function line(re, im, off, step, inv) {
  for (let i = 0; i < M; i++) { const j = off + REV[i] * step; tr[i] = re[j]; ti[i] = im[j]; }
  for (let len = 2; len <= M; len <<= 1) {
    const h = len >> 1, s = M / len;
    for (let a = 0; a < M; a += len) for (let k = 0, t = 0; k < h; k++, t += s) {
      const c = COS[t], w = inv ? SIN[t] : -SIN[t], p = a + k, q = p + h;
      const x = tr[q] * c - ti[q] * w, y = tr[q] * w + ti[q] * c;
      tr[q] = tr[p] - x; ti[q] = ti[p] - y; tr[p] += x; ti[p] += y;
    }
  }
  for (let i = 0, j = off; i < M; i++, j += step) { re[j] = tr[i]; im[j] = ti[i]; }
}

// force kernel, both components packed as one complex number; zero padding keeps the galaxy isolated
const KR = new Float64Array(M * M), KI = new Float64Array(M * M);
for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
  const x = (i > NG ? i - M : i) * H, y = (j > NG ? j - M : j) * H, d = Math.pow(x * x + y * y + EPS * EPS, 1.5);
  KR[i * M + j] = i === NG ? 0 : -x / d; KI[i * M + j] = j === NG ? 0 : -y / d;
}
for (let i = 0; i < M; i++) line(KR, KI, i * M, 1, false);
for (let j = 0; j < M; j++) line(KR, KI, j, M, false);

let PR = null, PI_ = null;      // potential kernel, made the first time the energy is asked for
function potentialKernel() {
  PR = new Float64Array(M * M); PI_ = new Float64Array(M * M); for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const x = (i > NG ? i - M : i) * H, y = (j > NG ? j - M : j) * H; PR[i * M + j] = -1 / Math.sqrt(x * x + y * y + EPS * EPS); }
  for (let i = 0; i < M; i++) line(PR, PI_, i * M, 1, false); for (let j = 0; j < M; j++) line(PR, PI_, j, M, false);
}
const re = new Float64Array(M * M), im = new Float64Array(M * M);
export class Galaxy {
  constructor(o = {}) {
    this.p = { N: 30000, Q: 1.1, vh: 0.55, rh: 2, bulge: 0, rb: 0.2, seed: 7, ...o };
    let s = this.p.seed >>> 0;
    this.rnd = () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    this.gauss = () => Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd());
    const N = this.p.N; this.N = N; this.t = -16; this.m = 1 / N; this.fly = null;
    for (const k of ['x', 'y', 'vx', 'vy', 'ax', 'ay']) this[k] = new Float32Array(N);
    this.setup(); this.accel(true);
  }
  round(R2) { const p = this.p; return p.vh ** 2 / (R2 + p.rh ** 2) + p.bulge / Math.pow(R2 + p.rb ** 2, 1.5); }
  /** gravity from the stars (and a passing galaxy) on every star. The fixed halo and bulge are added in step(). settle = spread each star around its circle first, so only the round part acts */
  accel(settle) {
    const { N, x, y, ax, ay, m } = this; re.fill(0); im.fill(0);
    for (let i = 0; i < N; i++) {
      let X = x[i], Y = y[i];
      if (settle) { const r = Math.hypot(X, Y), a = 6.2831853 * this.rnd(); X = r * Math.cos(a); Y = r * Math.sin(a); }
      const g = X / H + NG / 2 - .5, h = Y / H + NG / 2 - .5; if (!(g > 0 && h > 0 && g < NG - 1 && h < NG - 1)) continue;
      const a = g | 0, b = h | 0, u = g - a, v = h - b, k = a * M + b;
      re[k] += (1 - u) * (1 - v) * m; re[k + 1] += (1 - u) * v * m; re[k + M] += u * (1 - v) * m; re[k + M + 1] += u * v * m;
    }
    for (let i = 0; i < NG; i++) line(re, im, i * M, 1, false);          // rows beyond NG are empty
    for (let j = 0; j < M; j++) line(re, im, j, M, false);
    for (let i = 0; i < M * M; i++) { const a = re[i], b = im[i]; re[i] = a * KR[i] - b * KI[i]; im[i] = a * KI[i] + b * KR[i]; }
    for (let j = 0; j < M; j++) line(re, im, j, M, true);
    for (let i = 0; i < NG; i++) line(re, im, i * M, 1, true);
    const s = 1 / (M * M), f = this.fly, F = f && !settle ? this.flyPos(this.t) : null;
    let Dx = 0, Dy = 0; if (F) { const D = Math.pow(F[0] ** 2 + F[1] ** 2 + 1, 1.5); Dx = f.m * F[0] / D; Dy = f.m * F[1] / D; }
    for (let i = 0; i < N; i++) {
      const X = x[i], Y = y[i], r2 = X * X + Y * Y, g = X / H + NG / 2 - .5, h = Y / H + NG / 2 - .5; let gx, gy;
      if (g > 0 && h > 0 && g < NG - 1 && h < NG - 1) {
        const a = g | 0, b = h | 0, u = g - a, v = h - b, k = a * M + b, p = (1 - u) * (1 - v) * s, q = (1 - u) * v * s, c = u * (1 - v) * s, d = u * v * s;
        gx = re[k] * p + re[k + 1] * q + re[k + M] * c + re[k + M + 1] * d; gy = im[k] * p + im[k + 1] * q + im[k + M] * c + im[k + M + 1] * d;
      } else { const e = Math.pow(r2 + .25, 1.5); gx = -X / e; gy = -Y / e; }
      if (F) { const a = F[0] - X, b = F[1] - Y, d = Math.pow(a * a + b * b + 1, 1.5); gx += f.m * a / d - Dx; gy += f.m * b / d - Dy; }
      ax[i] = gx; ay[i] = gy;
    }
  }
  flyPos(t) { const f = this.fly, s = f.v * (t - f.t0); return [f.b, s]; }   // straight path, same sense as the spin
  flyby(m = 1) { this.fly = { m, b: 5, v: 1.1, t0: this.t + 14 }; }
  step(n = 1) {
    const { N, x, y, vx, vy, ax, ay } = this, h = DT / 2, sub = this.p.bulge > 0 ? 8 : 2, d = DT / sub;
    while (n--) {
      // two-speed leapfrog: long kicks from the stars, short steps in the fixed halo and bulge, where orbits near the centre are fast
      for (let i = 0; i < N; i++) {
        let X = x[i], Y = y[i], U = vx[i] + h * ax[i], V = vy[i] + h * ay[i], o = this.round(X * X + Y * Y);
        for (let k = 0; k < sub; k++) { U -= .5 * d * o * X; V -= .5 * d * o * Y; X += d * U; Y += d * V; o = this.round(X * X + Y * Y); U -= .5 * d * o * X; V -= .5 * d * o * Y; }
        x[i] = X; y[i] = Y; vx[i] = U; vy[i] = V;
      }
      this.t += DT; this.accel(this.t < 0);
      for (let i = 0; i < N; i++) { vx[i] += h * ax[i]; vy[i] += h * ay[i]; }
    }
  }
  /** ring averages: rotation, epicyclic frequency, random speed, Toomre Q, bulge share of the force at Rd */
  profile() {
    const { N, x, y, vx, vy, ax, ay, m } = this, B = 23, d = .2, n = new Float64Array(B), f = new Float64Array(B), v = new Float64Array(B), w = new Float64Array(B);
    for (let i = 0; i < N; i++) { const r = Math.hypot(x[i], y[i]), b = r / d | 0; if (b >= B || r < 1e-4) continue; const u = (x[i] * vx[i] + y[i] * vy[i]) / r; n[b]++; f[b] += this.round(r * r) - (x[i] * ax[i] + y[i] * ay[i]) / (r * r); v[b] += u; w[b] += u * u; }
    let o = Array.from(f, (a, b) => Math.max(a / Math.max(n[b], 1), 1e-4)); o = o.map((a, b) => (o[Math.max(b - 1, 0)] + a + o[Math.min(b + 1, B - 1)]) / 3);
    const R = [], Q = [], S = [], K = [], sR = [];
    for (let b = 0; b < B; b++) {
      const c = (b + .5) * d, i = Math.max(b - 1, 0), j = Math.min(b + 1, B - 1), k2 = Math.min(Math.max(4 * o[b] + c * (o[j] - o[i]) / ((j - i) * d), o[b]), 4 * o[b]);
      const sg = Math.sqrt(Math.max(w[b] / Math.max(n[b], 1) - (v[b] / Math.max(n[b], 1)) ** 2, 0)), su = n[b] * m / (Math.PI * d * d * (2 * b + 1));
      R.push(c); K.push(Math.sqrt(k2)); S.push(su); sR.push(sg); Q.push(sg * Math.sqrt(k2) / (3.36 * Math.max(su, 1e-9)));
    }
    const p = this.p, tot = (o[4] + o[5]) / 2;
    return { R, Q, S, K, sR, om2: o, Fb: p.bulge / Math.pow(1 + p.rb ** 2, 1.5) / tot };
  }
  setup() {
    const { N, x, y, vx, vy, p } = this, G = 2000, cdf = new Float64Array(G), sig = r => r > 5 ? 0 : Math.exp(-r) * (r < 4 ? 1 : .5 * (1 + Math.cos(Math.PI * (r - 4))));
    for (let i = 1; i < G; i++) cdf[i] = cdf[i - 1] + sig(i * 5 / G) * i;
    for (let i = 0, k = 0; i < N; i++) { const q = (i + .5) / N * cdf[G - 1]; while (cdf[k + 1] < q) k++; const r = (k + (q - cdf[k]) / (cdf[k + 1] - cdf[k])) * 5 / G, a = 6.2831853 * this.rnd(); x[i] = r * Math.cos(a); y[i] = r * Math.sin(a); }
    this.accel(true); const f = this.profile(), B = f.R.length, sR = [], vp = [], q = [];
    for (let b = 0; b < B; b++) { sR[b] = Math.min(p.Q * 3.36 * f.S[b] / f.K[b], .75 * Math.sqrt(f.om2[b] * f.R[b] ** 2 + .04)); q[b] = f.K[b] ** 2 / (4 * f.om2[b]); }
    for (let b = 0; b < B; b++) { const i = Math.max(b - 1, 0), j = Math.min(b + 1, B - 1), L = c => Math.log(Math.max(f.S[c], 1e-6) * sR[c] ** 2), g = Math.min(Math.max((L(j) - L(i)) / Math.log(f.R[j] / f.R[i]), -8), 0), c2 = f.om2[b] * f.R[b] ** 2; vp[b] = Math.sqrt(Math.max(c2 + sR[b] ** 2 * (1 - q[b] + g), .02 * c2)); }
    const at = (a, r) => { const u = Math.min(Math.max(r / .2 - .5, 0), B - 1.001), b = u | 0; return a[b] + (a[b + 1] - a[b]) * (u - b); };
    for (let i = 0; i < N; i++) { const r = Math.hypot(x[i], y[i]), c = x[i] / r, s = y[i] / r, d = at(sR, r), u = this.gauss() * d, w = at(vp, r) * Math.min(r / .1, 1) + this.gauss() * d * Math.sqrt(at(q, r)); vx[i] = u * c - w * s; vy[i] = u * s + w * c; }
  }
  /** total energy and spin of the stars. Neither may change by itself: the drift shows how exact the run is */
  conserved() {
    if (!PR) potentialKernel(); const { N, x, y, vx, vy, m, p } = this, s = 1 / (M * M); re.fill(0); im.fill(0); let E = 0, L = 0;
    const cell = i => { const g = x[i] / H + NG / 2 - .5, h = y[i] / H + NG / 2 - .5; if (!(g > 0 && h > 0 && g < NG - 1 && h < NG - 1)) return null; const a = g | 0, b = h | 0, u = g - a, v = h - b; return [a * M + b, (1 - u) * (1 - v), (1 - u) * v, u * (1 - v), u * v]; };
    for (let i = 0; i < N; i++) { const c = cell(i); if (!c) continue; re[c[0]] += c[1] * m; re[c[0] + 1] += c[2] * m; re[c[0] + M] += c[3] * m; re[c[0] + M + 1] += c[4] * m; }
    for (let i = 0; i < NG; i++) line(re, im, i * M, 1, false); for (let j = 0; j < M; j++) line(re, im, j, M, false);
    for (let i = 0; i < M * M; i++) { const a = re[i], b = im[i]; re[i] = a * PR[i] - b * PI_[i]; im[i] = a * PI_[i] + b * PR[i]; }
    for (let j = 0; j < M; j++) line(re, im, j, M, true); for (let i = 0; i < NG; i++) line(re, im, i * M, 1, true);
    for (let i = 0; i < N; i++) { const r2 = x[i] * x[i] + y[i] * y[i], c = cell(i), self = c ? (re[c[0]] * c[1] + re[c[0] + 1] * c[2] + re[c[0] + M] * c[3] + re[c[0] + M + 1] * c[4]) * s : -1 / Math.sqrt(r2 + .25); E += m * (.5 * (vx[i] * vx[i] + vy[i] * vy[i]) + .5 * self + .5 * p.vh ** 2 * Math.log(r2 + p.rh ** 2) - p.bulge / Math.sqrt(r2 + p.rb ** 2)); L += m * (x[i] * vy[i] - y[i] * vx[i]); }
    let K = 0; for (let i = 0; i < N; i++) K += .5 * m * (vx[i] * vx[i] + vy[i] * vy[i]); return { E, L, K };
  }
  /** what published rules of thumb say about this disk, worked out from the stars themselves. f = profile() */
  rules(f) {
    let V = 0; f.om2.forEach((o, b) => { if (f.R[b] < 4) V = Math.max(V, Math.sqrt(o) * f.R[b]); }); const q = f.Q.slice(3, 16), X = b => f.K[b] ** 2 * f.R[b] / (4 * Math.PI * f.S[b]);
    return { Q: q.reduce((a, b) => a + b) / q.length, Fb: f.Fb, eps: V, X: (X(9) + X(10)) / 2 };      // eps = top speed / sqrt(G disk mass / disk length); X for two arms at two disk lengths
  }
  /** how far out the bar reaches, in kpc: the first ring past its peak where the strength falls to half the peak. A rough measure */
  barLength() {
    const { N, x, y } = this, B = 24, C = new Float64Array(B), S = new Float64Array(B), n = new Float64Array(B); for (let i = 0; i < N; i++) { const r2 = x[i] * x[i] + y[i] * y[i], b = Math.sqrt(r2) * 6 | 0; if (b >= B || r2 < 1e-6) continue; C[b] += (x[i] * x[i] - y[i] * y[i]) / r2; S[b] += 2 * x[i] * y[i] / r2; n[b]++; }
    const a = Array.from(n, (k, b) => Math.hypot(C[b], S[b]) / Math.max(k, 1)); let k = 1; for (let b = 1; b < 14; b++) if (a[b] > a[k]) k = b; for (let b = k + 1; b < B; b++) if (a[b] < a[k] / 2) return b * .5; return null;
  }
  /** bar strength A2/A0: the strongest 1 kpc wide ring between 1 and 7 kpc, and the angle of the bar inside 6 kpc */
  bar() {
    const { N, x, y } = this, C = new Float64Array(7), S = new Float64Array(7), n = new Float64Array(7); let c = 0, s = 0, A2 = 0;
    for (let i = 0; i < N; i++) { const r2 = x[i] * x[i] + y[i] * y[i], b = Math.sqrt(r2) * 3 | 0; if (b > 6 || r2 < 1e-6) continue; const p = (x[i] * x[i] - y[i] * y[i]) / r2, q = 2 * x[i] * y[i] / r2; C[b] += p; S[b] += q; n[b]++; if (b < 6) { c += p; s += q; } }
    for (let b = 1; b < 7; b++) A2 = Math.max(A2, Math.hypot(C[b], S[b]) / Math.max(n[b], 1));
    return { A2, phase: Math.atan2(s, c) / 2, t: this.t * MYR / 1000 };
  }
}
