// Steps the sandbox galaxy off the main thread and posts star positions to the page.
import { Galaxy } from './engine.js';
let base = null, rules = null, drift = null, sent = 0, g = null, run = false, busy = false, speed = 4;
// ring averages in km/s and kpc, plus the mean gravity of the stars in each cell of a 1.6 kpc grid
const V = 268, L = 3, grid = []; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const r = Math.hypot(i, j) * 1.6; if (r < 8.3 && r > .3) grid.push(i * 1.6, j * 1.6); }
function science(f) {
  const { N, x, y, vx, vy, ax, ay } = g, B = f.R.length, n = new Float64Array(B), t = new Float64Array(B), c = new Float64Array(121 * 3), A = V * V / L;
  for (let i = 0; i < N; i++) {
    const r = Math.hypot(x[i], y[i]), b = r / .2 | 0; if (b < B && r > 1e-4) { n[b]++; t[b] += (x[i] * vy[i] - y[i] * vx[i]) / r; }
    const p = Math.round(x[i] * L / 1.6) + 5, q = Math.round(y[i] * L / 1.6) + 5; if (p >= 0 && q >= 0 && p < 11 && q < 11) { const k = 3 * (q * 11 + p); c[k]++; const o = g.round(r * r); c[k + 1] += ax[i] - o * x[i]; c[k + 2] += ay[i] - o * y[i]; }
  }
  const F = []; for (let i = 0; i < grid.length; i += 2) { const k = 3 * ((Math.round(grid[i + 1] / 1.6) + 5) * 11 + Math.round(grid[i] / 1.6) + 5), m = c[k] > 4 ? A / c[k] : 0; F.push(c[k + 1] * m, c[k + 2] * m); }
  return { step: .6, grid, F, vt: Array.from(t, (a, b) => V * a / Math.max(n[b], 1)), sR: f.sR.map(a => a * V), Q: f.Q, g: f.om2.map((o, b) => o * f.R[b] * A) };
}
function send(first) {
  const pos = new Float32Array(g.N * 2); for (let i = 0; i < g.N; i++) { pos[2 * i] = g.x[i]; pos[2 * i + 1] = g.y[i]; }
  const f = g.profile(), q = f.Q.slice(3, 16);
  if (first) { base = g.conserved(); rules = g.rules(f); drift = { E: null, L: null }; sent = 0; } else if (g.fly) drift = null; else if (++sent % 24 === 0 && drift) { const c = g.conserved(); drift = { E: Math.abs((c.E - base.E) / base.K), L: Math.abs(c.L / base.L - 1) }; }      // a passing galaxy brings energy and spin of its own
  postMessage({ rules, drift, len: g.barLength(), first, pos, sci: science(f), bar: g.bar(), Q: q.reduce((a, b) => a + b) / q.length, Fb: f.Fb, fly: g.fly && Math.abs(g.flyPos(g.t)[1]) < 25 ? g.flyPos(g.t) : null }, [pos.buffer]);
}
function loop() { if (!run) { busy = false; return; } g.step(speed); send(false); setTimeout(loop, 0); }
onmessage = ({ data: d }) => {
  if (d.new) { g = new Galaxy(d.new); for (let i = 1; i <= 23; i++) { g.step(7); postMessage({ wait: i / 23 }); } send(true); }
  if (d.speed) speed = d.speed;
  if (d.fly && g) g.flyby(d.fly);
  if ('run' in d) { run = d.run; if (run && !busy) { busy = true; loop(); } }
};
