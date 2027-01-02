// node engine.test.mjs  -> checks gravity against the exact sum, then one case per process: node engine.test.mjs '{"Q":2.2}'
import { Galaxy } from '../web/engine.js';
const a = process.argv[2];
if (!a) {
  const g = new Galaxy({ N: 6000, vh: 0.5 }); g.accel(false); let e = [], n = 400;
  for (let i = 0; i < n; i++) { let X = 0, Y = 0; for (let j = 0; j < g.N; j++) { const u = g.x[j] - g.x[i], v = g.y[j] - g.y[i], d = Math.pow(u * u + v * v + .14 ** 2, 1.5); X += u / d * g.m; Y += v / d * g.m; } e.push(Math.hypot(X - g.ax[i], Y - g.ay[i]) / Math.hypot(X, Y)); }
  e.sort((a, b) => a - b); console.log('force error: median', (100 * e[n / 2]).toFixed(2) + '%', '90th', (100 * e[n * .9 | 0]).toFixed(2) + '%');
  const h = new Galaxy({ N: 30000 }); let t = performance.now(); h.step(40); console.log('ms per step', (performance.now() - t) / 40);
} else {
  const o = JSON.parse(a), g = new Galaxy(o); g.step(161); const f = g.profile(), out = []; if (o.fly) g.flyby(o.fly);
  let hit = null, L = 0; for (let i = 0; i < 40; i++) { g.step(50); const b = g.bar(); if (hit === null && b.A2 > .2) hit = b.t; if (i % 5 == 4) out.push(b.A2.toFixed(3)); if (i > 29) L += b.A2 / 10; }
  console.log(a, 'Fb/Ftot', f.Fb.toFixed(2), '| A2:', out.join(' '), '| late', L.toFixed(3), '| >0.2 at Gyr', hit?.toFixed(2) ?? 'never');
}
