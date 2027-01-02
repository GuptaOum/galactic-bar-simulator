// Page logic: loads recorded runs, draws the stars with custom shaders, and drives the live sandbox.
import * as THREE from 'three';
import { unpack as here_ } from './unpack.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';
const $ = id => document.getElementById(id), KPC = 3, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const VIEWS = {
  // moving halo and bulge. set = may be compared with each other, sub = opened from its parent view, duo = always opens beside this run, tag = its name in a comparison
  'real': { steady: 0.94, name: 'Python simulation', tag: 'No bulge', file: 'data/real.bin', more: 'data/real_more.bin', add: 6000, mb: 30, secs: 150, whole: 'data/all_real', total: '1,000,000', set: 'real', pair: 'realb', alt: 'realb', go: 'Show it with a dense bulge' },
  'realb': { steady: 1.99, name: 'Python simulation, dense bulge', tag: 'Dense bulge', file: 'data/realb.bin', more: 'data/realb_more.bin', add: 6000, mb: 34, secs: 150, whole: 'data/all_realb', total: '1,500,000', set: 'real', sub: 'real', pair: 'real', alt: 'real', go: 'Show it without a bulge' },
  'g4': { name: 'GADGET-4 simulation', tag: 'GADGET-4', file: 'data/g4.bin', more: 'data/g4_more.bin', add: 6000, mb: 11, secs: 70, set: 'check', pair: 'check', alt: 'g4b', go: 'Show it with a dense bulge' },
  'check': { name: 'Python against GADGET-4', tag: 'Our Python code', file: 'data/ours.bin', more: 'data/ours_more.bin', add: 6000, mb: 11, secs: 70, set: 'check', pair: 'g4', duo: 'g4', alt: 'checkb', go: 'Same check, dense bulge' },
  'checkb': { name: 'Python against GADGET-4, dense bulge', tag: 'Our Python code', file: 'data/oursb.bin', more: 'data/oursb_more.bin', add: 6000, mb: 12, secs: 70, set: 'checkb', sub: 'check', pair: 'g4b', duo: 'g4b', alt: 'check', go: 'Same check, no bulge' },
  'g4b': { name: 'GADGET-4 simulation, dense bulge', tag: 'GADGET-4', file: 'data/g4b.bin', more: 'data/g4b_more.bin', add: 6000, mb: 12, secs: 70, set: 'checkb', sub: 'g4', pair: 'checkb', alt: 'g4', go: 'Show it without a bulge' },
  'lab': { name: 'Galaxy lab', file: 'data/lab.bin', more: 'data/lab_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', tag: 'Standard galaxy', pair: 'lab_b50' },
  'lab_b10': { name: 'Small bulge, 10%', file: 'data/lab_b10.bin', more: 'data/lab_b10_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', extra: true, pair: 'lab' },
  'lab_b25': { name: 'Medium bulge, 25%', file: 'data/lab_b25.bin', more: 'data/lab_b25_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', extra: true, pair: 'lab' },
  'lab_b50': { name: 'Dense bulge, 50%', file: 'data/lab_b50.bin', more: 'data/lab_b50_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', extra: true, pair: 'lab' },
  'lab_q18': { name: 'Warm disk, Q 1.8', file: 'data/lab_q18.bin', more: 'data/lab_q18_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', extra: true, pair: 'lab' },
  'lab_q24': { name: 'Hot disk, Q 2.4', file: 'data/lab_q24.bin', more: 'data/lab_q24_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', extra: true, pair: 'lab' },
  'lab_spin': { name: 'Spinning halo', file: 'data/lab_spin.bin', more: 'data/lab_spin_more.bin', add: 6000, mb: 11, secs: 60, set: 'lab', extra: true, pair: 'lab' },
  'gadget': { own: true, name: 'Project data: 501 GADGET snapshots', file: 'data/gadget.bin', more: 'data/gadget_more.bin', mb: 40, secs: 120 },
  'sandbox': { name: 'Live sandbox' },
};
const nm = k => VIEWS[k].tag ?? VIEWS[k].name, ts_ = r => r.ts ?? r.t;      // ts = the times of the charts and maps, where they are not made for every saved moment
const am = r => !r.dm && r.hist.A6 ? 'A6' : 'A2';      // bar strength: average inside 6 kpc for our runs; the strongest ring for the GADGET snapshots, whose bar is faint in the middle
const BAR = .2, BEND = .06, framed = window.top !== window;

// ---------- star drawing ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x08070a); renderer.autoClear = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 400), side = new THREE.OrthographicCamera(-9, 9, 4, -4, -200, 200);
cam.up.set(0, 0, 1); side.up.set(0, 0, 1); cam.position.set(0, -26, 20);
const orbit = new OrbitControls(cam, $('gl')); orbit.enableDamping = true; orbit.minDistance = 3; orbit.maxDistance = 90; orbit.maxTargetRadius = 15; let isFull = false;
const VERT = `
attribute vec3 p0, p1, p2, p3; attribute float born;
uniform float uF, uRot, uSize, uAlpha, uMode, uDark, uSmooth, uK, uHaze, uStep, uProf[24]; varying vec4 vC;
vec3 pick(float v, float s){ float a = clamp(v / s, -1., 1.); return mix(vec3(.55), a > 0. ? vec3(1.,.5,.15) : vec3(.15,.6,1.), abs(a)); }
void main(){
  float f = uF, g = f * f, h = g * f;
  // Catmull-Rom curve through four recorded positions of the same star
  vec3 p = uSmooth > .5 ? .5 * (2.*p1 + (p2-p0)*f + (2.*p0-5.*p1+4.*p2-p3)*g + (3.*p1-p0-3.*p2+p3)*h) : mix(p1, p2, f);
  if (uSmooth > 1.5) {                                            // stars near the centre circle within a few saved moments: curve their distance and their angle, so the centre does not pulse
    vec4 r = vec4(length(p0.xy), length(p1.xy), length(p2.xy), length(p3.xy)) + 1e-3, w = vec4(atan(p0.y, p0.x + 1e-4), atan(p1.y, p1.x + 1e-4), atan(p2.y, p2.x + 1e-4), atan(p3.y, p3.x + 1e-4));
    vec3 d = mod(w.yzw - w.xyz - .6 + 3.14159265, 6.2831853) - 3.14159265 + .6; float a0 = -d.x, a2 = d.y, a3 = d.y + d.z;
    float R = max(.5 * (2.*r.y + (r.z-r.x)*f + (2.*r.x-5.*r.y+4.*r.z-r.w)*g + (3.*r.y-r.x-3.*r.z+r.w)*h), 0.), A = w.y + .5 * ((a2-a0)*f + (2.*a0+4.*a2-a3)*g + (-a0-3.*a2+a3)*h); p.xy = R * vec2(cos(A), sin(A));
  }
  float c = cos(uRot), s = sin(uRot); p.xy = mat2(c, s, -s, c) * p.xy;
  vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
  bool flat_ = projectionMatrix[3][3] > .5; float size = uSize * (flat_ ? .7 : 30. / -m.z) * (uHaze > .5 ? 9. / 4. : 1.);
  size = min(size, uHaze > .5 ? 26. : 14.);      // a star right in front of the camera must not become a big ball
  float dim = min(size / 1.6, 1.); gl_PointSize = max(size, 1.6);
  float b = clamp(born / 13., 0., 1.);
  vec3 col = b < .35 ? mix(vec3(1.,.5,.28), vec3(1.,.83,.62), b / .35) : mix(vec3(1.,.83,.62), vec3(.45,.68,1.), (b - .35) / .65);
  if (uMode > 3.5) col = vec3(1.);                                // every star counts the same: the picture is then coloured by how many overlap
  else if (uMode > 2.5) {                                              // random in-and-out speed of the star's ring
    float r = clamp(length(p.xy) * uK / uStep - .5, 0., 22.9), a = 0.; for (int i = 0; i < 23; i++) if (int(r) == i) a = mix(uProf[i], uProf[i + 1], fract(r));
    float w = clamp((a - 20.) / 100., 0., 1.); col = w < .5 ? mix(vec3(.15,.45,1.), vec3(.62,.55,.6), w * 2.) : mix(vec3(.62,.55,.6), vec3(1.,.45,.12), w * 2. - 1.);
  } else if (uMode > .5) col = pick(p.z * uK, 1.);
  if (uDark > .5) col = vec3(.62,.38,.95);
  vC = vec4(col, uAlpha * dim * dim * (flat_ ? .3 : 1.) * (uHaze > .5 ? (flat_ ? 0. : .04) : 1.));
}`;
const FRAG = `varying vec4 vC; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; gl_FragColor = vec4(vC.rgb, vC.a * exp(-3. * r)); }`;
class Stars {
  constructor() {
    this.u = Object.fromEntries(['F', 'Rot', 'Size', 'Alpha', 'Mode', 'Dark', 'Smooth', 'K', 'Haze', 'Step'].map(k => ['u' + k, { value: 0 }])); this.u.uProf = { value: new Float32Array(24) };
    this.g = new THREE.BufferGeometry();
    this.o = new THREE.Points(this.g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    const hu = { ...this.u, uHaze: { value: 1 } }, mat = this.o.material.clone(); mat.uniforms = hu;    // the same stars again, large and faint, for the glow (drawn at quarter resolution)
    this.hg = new THREE.BufferGeometry(); const haze = new THREE.Points(this.hg, mat); haze.frustumCulled = false; haze.layers.set(1); this.o.add(haze);
    this.o.frustumCulled = false; this.o.visible = false; scene.add(this.o); this.key = '';
  }
  size(n, born, make) {                       // make = array type for the positions
    this.g.dispose(); this.key = '';
    for (const k of ['p0', 'p1', 'p2', 'p3']) { const a = new THREE.BufferAttribute(new make(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, a); }
    this.g.setAttribute('position', this.g.attributes.p1); this.g.setAttribute('born', new THREE.BufferAttribute(born, 1)); this.g.setDrawRange(0, n);
    this.hg.dispose(); for (const k in this.g.attributes) this.hg.setAttribute(k, this.g.attributes[k]); this.hg.setDrawRange(0, n);
  }
  count(n) { this.g.setDrawRange(0, n); this.hg.setDrawRange(0, n); }
  set(frames, key, ext) { if (key === this.key) return; this.key = key; frames.forEach((f, i) => { const a = this.g.attributes['p' + i]; a.array.set(f); if (ext) a.array.set(ext[i], f.length); a.needsUpdate = true; }); }
}
const A = new Stars(), B = new Stars(), DA = new Stars(), E = new Stars(), all = [A, B, DA, E];      // E = every star, for a still picture
DA.u.uDark.value = 1;
// Light is added up in high range, then compressed so that bright areas keep their average colour instead of turning white.
const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
const big = rt(), small = rt(), glow = rt(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Scene();
const tone = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, g: { value: null }, gl: { value: 0 }, bg: { value: new THREE.Vector3() }, hot: { value: 0 }, sci: { value: 0 }, lift: { value: 1 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D t, g; uniform vec3 bg; uniform float gl, hot, sci, lift;
    vec3 inferno(float x){ return clamp(vec3(.000219, .001651, -.019481) + x*(vec3(.106513, .563956, 3.932712) + x*(vec3(11.602493, -3.972854, -15.942394) + x*(vec3(-41.703996, 17.436399, 44.354145) + x*(vec3(77.162936, -33.402359, -81.807309) + x*(vec3(-71.319428, 32.626064, 73.209520) + x*vec3(25.131126, -12.242669, -23.070325)))))), 0., 1.); }
    void main(){ vec3 c = texture2D(t, u).rgb + gl * texture2D(g, u).rgb; float L = max(max(c.r, c.g), max(c.b, 1e-5)); vec3 h = c / L;
      if (sci > .5) { gl_FragColor = vec4(max(bg, inferno(.98 * min(log(1. + lift * L) / log(1. + 180.), 1.))), 1.); return; }
      h = mix(h, vec3(1., .95, .88), hot * .85 * smoothstep(1.5, 12., L)); gl_FragColor = vec4(bg + h * (.72 * (1. - exp(-1.7 * L)) + .28 * min(log(1. + L) / 2.4, 1.)), 1.); }` });
quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tone));
function develop(target, x, y, w, h, bg, c) {
  const p = renderer.getPixelRatio(); target.setSize(Math.max(w * p | 0, 1), Math.max(h * p | 0, 1)); renderer.setScissorTest(false);
  renderer.setRenderTarget(target); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, c);
  const haze = c === cam; if (haze) { glow.setSize(Math.max(w * p / 4 | 0, 1), Math.max(h * p / 4 | 0, 1)); renderer.setRenderTarget(glow); renderer.clear(); c.layers.set(1); renderer.render(scene, c); c.layers.set(0); }
  renderer.setRenderTarget(null); tone.uniforms.g.value = glow.texture; tone.uniforms.gl.value = haze ? THREE.MathUtils.smoothstep(Math.abs(cam.getWorldDirection(v3).z), .05, .45) : 0;      // no glow edge-on: it would make the disk look too thick
 
  tone.uniforms.t.value = target.texture; tone.uniforms.bg.value.set(...bg); tone.uniforms.hot.value = +$('col').value === 0 ? 1 : 0; tone.uniforms.sci.value = +$('col').value === 4 ? 1 : 0; tone.uniforms.lift.value = c === side ? 30 : run2 ? 6 : 20;      // brightness only: the same for both galaxies of a comparison

  renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.setScissorTest(true); renderer.render(quad, quadCam);
}
const comp = new THREE.Mesh(new THREE.SphereGeometry(.7, 24, 16), new THREE.MeshBasicMaterial({ color: 0x56b4e9 })); comp.visible = false; scene.add(comp);

// ---------- gravity arrows ----------
const over = new THREE.Scene(), shape = new THREE.Shape([[0, -.045], [.68, -.045], [.68, -.14], [1, 0], [.68, .14], [.68, .045], [0, .045]].map(a => new THREE.Vector2(...a)));
const arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x2fbf8f, side: THREE.DoubleSide, transparent: true, opacity: .9, depthTest: false }), 128); arrows.frustumCulled = false; arrows.visible = false; over.add(arrows);
// a dashed circle at 8 kpc, the Sun's distance from the centre of the Milky Way, only as a size comparison
const M4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 0, 1), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();

// ---------- recorded runs ----------
const cache = {};
/** a recorded run, downloaded and unpacked in a background thread */
function unpack(file, quiet) {
  const say = got => { if (!quiet) $('loadt').textContent = 'Loading the simulation, ' + (got / 1e6).toFixed(1) + ' MB'; }, url = new URL(file, location.href).href;
  const cut = ({ h, all, map }) => ({ h, map, n: h.stars, fr: Array.from({ length: h.frames }, (_, f) => all.subarray(f * h.stars * 4, (f + 1) * h.stars * 4)) });
  return new Promise((ok, no) => {
    let w; const here = () => { w?.terminate(); here_(url, say).then(d => ok(cut(d)), no); };      // browsers without module workers do the work in the page
    try { w = new Worker(new URL('./unpack.js', import.meta.url), { type: 'module' }); } catch { return here(); }
    w.onerror = here; w.onmessage = ({ data: d }) => { if (d.got) return say(d.got); w.terminate(); d.error ? no(Error(d.error)) : ok(cut(d)); }; w.postMessage(url);
  });
}
const born = q => Float32Array.from({ length: q.length / 4 }, (_, i) => Math.hypot(q[4 * i], q[4 * i + 1]) / 100);
async function load(v) {
  if (cache[v.file]) return cache[v.file]; const { h, fr, map, n } = await unpack(v.file); h.base = n - (h.dm || 0);
  h.map = map;
  h.fr = fr; h.born = born(fr[0]); h.end = h.t.at(-1); h.file = v.file;
  // events, found from the measured curves rather than typed in by hand
  const H = h.hist, at = i => i < 0 ? null : H.t[i]; const M = h.dm ? H.A2 : H.A6 ?? H.A2; const low = M.findLastIndex(a => a < .75 * BAR); h.barAt = at(M.findIndex((a, i) => i > low && a > BAR));      // steady = passes 0.2 and never drops below 0.15 again;      // averaged inside 6 kpc where we have it: spiral arms fool the single-ring value
  if (v.steady) h.barAt = v.steady;      // the two long runs: measured every 6.6 million years, finer than the 66 on the charts, which miss a short dip
  let k = 0; H.Abuck.forEach((b, i) => { if (b > H.Abuck[k]) k = i; }); h.buckMax = H.Abuck[k]; { const a = H.Abuck.findIndex(b => b > BEND); let m = a; if (a >= 0) for (let i = a; i < H.t.length && H.t[i] < H.t[a] + .2; i++) if (H.Abuck[i] > H.Abuck[m]) m = i; h.buckAt = m < 0 ? null : H.t[m]; }      // first strong bend
  h.calm = h.buckAt === null ? null : H.t[Math.min(H.Abuck.findLastIndex(b => b > .5 * h.buckMax) + 1, H.t.length - 1)];      // when the bending has dropped to half for good
  const late = M.filter((_, i) => H.t[i] > h.end - .5); h.late = late.reduce((a, b) => a + b) / late.length;
  return cache[v.file] = h;
}
/** the high-detail setting: more stars of the same run, kept in a second file. They stay in their own list, r.ext, and are drawn after the first stars. */
let many = !framed && matchMedia('(min-width:901px) and (pointer:fine)').matches && !navigator.connection?.saveData;
const big_ = r => r.stars - (r.dm || 0) > r.base, rich = r => many && big_(r) && (!run2 || (big_(run) && big_(run2))), shown = r => rich(r) ? r.stars - (r.dm || 0) : r.base;      // a comparison draws equal numbers
const wait_ = {};
function enrich(v, r) {
  if (!v.more || big_(r)) return Promise.resolve();
  return wait_[v.more] ??= (async () => {
    const { h, fr } = await unpack(v.more, true); if (fr.length !== r.fr.length || h.base !== r.base) throw Error('The extra stars do not match this run');
    const b = r.born; r.ext = fr; r.stars += h.stars; r.born = new Float32Array(r.stars); r.born.set(b.subarray(0, r.base)); r.born.set(born(fr[0]), r.base); r.born.set(b.subarray(r.base), r.base + h.stars); if (r === run) fill(A, r); if (r === run2) fill(B, r);
  })().catch(e => { delete wait_[v.more]; throw e; });
}
function fill(S, r) { const n = r.stars - (r.dm || 0); S.size(n, r.born.slice(0, n), Int16Array); S.u.uSmooth.value = r.live ? 2 : 1; S.o.visible = true; }
function manyLabel(msg) {
  const v = VIEWS[view], duo = !!run2 && !!v?.more && !VIEWS[vs].more, ok = !!(v?.more && run) && !duo, o = $('many').options; $('manybox').hidden = view === 'sandbox' || !run; if (!run) return;
  const extra = v.add ?? (view === 'gadget' ? 20000 : 14000); o[0].textContent = run.base.toLocaleString('en'); o[1].textContent = ok ? (run.base + extra).toLocaleString('en') + (msg ? ', ' + msg : big_(run) ? '' : ` (${v.mb} MB more)`) : duo ? 'No more were saved for the other run' : 'No more were saved for this run'; o[1].disabled = !ok; $('many').value = many && ok ? '1' : '0';
}
async function detail() {
  manyLabel(); if (!many || !run) return; const jobs = [[VIEWS[view], run], ...(run2 ? [[VIEWS[vs], run2]] : [])].filter(([v, r]) => v.more && !big_(r)), mine = seq; if (!jobs.length || (run2 && !(VIEWS[view].more && VIEWS[vs].more))) return;
  manyLabel('loading'); try { await Promise.all(jobs.map(j => enrich(...j))); if (mine === seq) manyLabel(); } catch (e) { console.warn(e); if (mine === seq) manyLabel('did not load'); }
}

// ---------- state ----------
let rate = 1, view = '', run = null, run2 = null, vs = '', now = 0, playing = !still, follow = false, live = null, seq = 0;
const at = (arr, ts, t) => { let i = 0; while (i < ts.length - 2 && ts[i + 1] <= t) i++; const f = Math.min(Math.max((t - ts[i]) / (ts[i + 1] - ts[i]), 0), 1); return arr[i] + (arr[i + 1] - arr[i]) * f; };
const phase = (r = run) => view === 'sandbox' ? (live?.phase ?? 0) : r ? at(r.phase, r.t, now) : 0, END = () => Math.min(run?.end ?? 1, run2?.end ?? 1e9);      // a comparison stops where the shorter run stops

/** ring profiles and gravity field for the moment on screen */
function science(r = run) {
  if (view === 'sandbox') return live?.sci; const S = r?.sci; if (!S) return null;
  const T = ts_(r); let i = 0; while (i < T.length - 2 && T[i + 1] <= now) i++; const f = Math.min(Math.max((now - T[i]) / (T[i + 1] - T[i]), 0), 1), o = { step: .5, grid: S.grid, A2R: r.A2R && r.A2R[f < .5 ? i : i + 1] };
  for (const k in S) if (k !== 'grid') o[k] = S[k][i].map((a, j) => a + (S[k][i + 1][j] - a) * f); return o;
}
function drawArrows(o) {
  const m = +$('arr').value; arrows.visible = !!(m && o?.F); if (!arrows.visible) return; let c = 0;
  for (let i = 0; i < o.grid.length; i += 2) {
    const x = o.grid[i], y = o.grid[i + 1], r = Math.hypot(x, y); let a = o.F[i], b = o.F[i + 1]; if (!a && !b) continue;
    if (m === 2) { const u = Math.min(Math.max(r / o.step - .5, 0), o.g.length - 1.001), k = u | 0, g = o.g[k] + (o.g[k + 1] - o.g[k]) * (u - k); a += g * x / r; b += g * y / r; }
    const n = Math.hypot(a, b), len = Math.min(n * (m === 2 ? 3 : 1) / 9000, 1.6); if (len < .08) continue;
    arrows.setMatrixAt(c++, M4.compose(v3.set(x, y, 0), qt.setFromAxisAngle(UP, Math.atan2(b, a)), s3.set(len, Math.min(len, 1.3), 1)));
  }
  arrows.count = c; arrows.instanceMatrix.needsUpdate = true;
}
let probe = 6;
const top_ = {};   // highest value worth showing on each chart, fixed per run so the axis does not jump
function ceil_(r, k) {
  const id = (r?.file ?? 'live') + k; if (r && top_[id]) return top_[id];
  const S = r?.sci ?? null; if (!S) return k === 'g' ? 16 : k === 'q' ? 5 : 120; let v = [];
  if (k === 'g') S.g.forEach(a => v.push(...a.slice(3).map(x => x / 1e3))); else if (k === 'q') S.Q.forEach(a => v.push(...a.slice(2, 16))); else S.g.forEach(a => a.slice(2).forEach((g, i) => v.push(Math.sqrt(g / ((i + 2.5) * .5)))));
  v.sort((a, b) => a - b); const m = v[v.length * .98 | 0], n = [2, 4, 5, 8, 10, 16, 20, 30, 40, 60, 80, 120, 160, 200].find(x => x >= m) ?? 300; return top_[id] = n;
}
const omega = o => o.g.map((g, i) => Math.sqrt(Math.max(g, 0) / ((i + .5) * o.step)));      // circling rate, km/s per kpc
function lines(o, k, r) {
  if (k === 'v') return [[o.vt, '#e8e9ec', 'Turning'], [o.sR, '#e69f00', 'Random, in and out (σR)'], ...(o.sz ? [[o.sz, '#56b4e9', 'Random, up and down (σz)']] : [])];
  if (k === 'a') return o.A2R ? [[o.A2R, '#e69f00', 'Bar strength A₂/A₀ in this ring']] : null;
  if (!o.g) return null;
  if (k === 'q') return [[o.Q, '#e69f00', 'Q']];
  if (k === 'g') return [[o.g.map(a => a / 1e3), '#2fbf8f', 'Pull of gravity'], [o.vt.map((v, i) => v * v / ((i + .5) * o.step) / 1e3), '#e8e9ec', 'Pull needed to circle, v²/R']];
  const w = omega(o); return o.k ? [[w, '#e8e9ec', 'Stars circle at Ω'], [w.map((a, i) => i < 2 ? NaN : a - o.k[i] / 2), '#56b4e9', 'Ω − κ/2']] : null;
}
function barRate(r = run) { return r?.hist.om && r.barAt !== null && now >= r.barAt && at(r.hist[am(r)], r.hist.t, now) > BAR ? at(r.hist.om, r.hist.t, now) : null; }
function corotation(o, w) { const W = omega(o); for (let i = 1; i < W.length; i++) if (W[i] < w && W[i - 1] >= w) return (i - .5 + (W[i - 1] - w) / (W[i - 1] - W[i])) * o.step; return null; }
const heat = v => inferno(Math.min(Math.max(v / .6, 0), 1) * .98), HEAT = [0, .15, .3, .45, .6];
let heatFor = null; const heatTile = document.createElement('canvas');
/** charts of a whole run against time: 'b' = the three signs of buckling, 'm' = bar strength in every ring */
function timeChart(x, W, Hh, k) {
  const l = 40, b = Hh - 36, w = W - l - 8, T = ts_(run), end = run.end, X = t => l + t / end * w, st = end > 5 ? 2 : .5; x.fillStyle = '#c9ccd2'; x.textAlign = 'center'; for (let t = 0; t <= end + 1e-6; t += st) x.fillText(String(+t.toFixed(1)), Math.min(X(t), W - 10), b + 16); x.fillText('Time, billion years', (l + W) / 2, Hh - 3); let h;
  if (k === 'm') {
    if (heatFor !== run) { heatFor = run; heatTile.width = T.length; heatTile.height = 24; const t = heatTile.getContext('2d'), im = t.createImageData(T.length, 24); run.A2R.forEach((a, i) => a.forEach((v, j) => { const c = heat(v), p = 4 * ((23 - j) * T.length + i); im.data[p] = c[0]; im.data[p + 1] = c[1]; im.data[p + 2] = c[2]; im.data[p + 3] = 255; })); t.putImageData(im, 0, 0); }
    x.imageSmoothingEnabled = false; x.drawImage(heatTile, l, 20, w, b - 20); const Y = r => b - r / 12 * (b - 20); x.fillStyle = '#c9ccd2'; x.textAlign = 'right'; for (const r of [0, 4, 8, 12]) x.fillText(r, l - 5, Y(r) + 4); x.textAlign = 'left'; x.fillStyle = '#e8e9ec'; x.fillText('Distance from the centre, kpc', l, 12);
    h = `<i class="ramp" style="background:linear-gradient(90deg,${HEAT.map(v => `rgb(${heat(v)})`)})"></i>Dark is round (0), yellow is strongly stretched (0.6 or more). Short bright patches far out are spiral arms. A bar is a band that stays.`;
    if (run.barAt !== null) { x.setLineDash([4, 3]); x.strokeStyle = '#e69f00'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(run.barAt), 20); x.lineTo(X(run.barAt), b); x.stroke(); x.setLineDash([]); h += ` ${sw('#e69f00', 'd')}The steady bar starts at ${run.barAt.toFixed(1)} billion years.`; }
  } else {
    const H = run.hist, rows = [['sz_sr', 1, '#e8e9ec', 'Up-down ÷ in-out speed'], ['Abuck', .1, '#56b4e9', 'Bend, kpc'], ['zrms', Math.max(...H.zrms) > .8 ? 1.5 : .8, '#2fbf8f', 'Thickness, kpc']], g = (b - 4) / 3;
    rows.forEach(([q, max, col, name], i) => { const y1 = 4 + g * (i + 1) - 3, y0 = 4 + g * i + 7, Y = v => y1 - Math.min(v / max, 1) * (y1 - y0); x.fillStyle = '#ffffff80'; x.fillRect(l, y1, w, 1); x.fillRect(l, y0, 1, y1 - y0); x.fillStyle = '#c9ccd2'; x.textAlign = 'right'; x.fillText('0', l - 5, y1 + 2); x.fillText(max, l - 5, y0 + 6); x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); H[q].forEach((v, j) => x.lineTo(X(H.t[j]), Y(v))); x.stroke(); });
    h = rows.map(([q, , col, name]) => `${sw(col)}<span style="color:${col}">${name}</span> <b>${at(H[q], H.t, now).toFixed(q === 'Abuck' ? 3 : 2)}</b>`).join('<br>') + '<br>' + 'When the top line gets low, the bar is more likely to bend. After a bend the disk is thicker.';
  }
  x.fillStyle = '#fff'; { const y = k === 'm' ? 20 : 4; x.fillRect(X(Math.min(now, end)) - 1, y, 2, b - y); } if (run2) h += `<br>Shows: ${nm(view).toLowerCase()}.`; if ($('pnote').innerHTML !== h && $('pnote').dataset.h !== h) { $('pnote').innerHTML = h; $('pnote').dataset.h = h; }
}
const timed = () => 'bm'.includes($('pc').value);
function profileChart(o, o2) {
  const c = $('prof'), W = c.clientWidth, Hh = c.clientHeight, d = Math.min(devicePixelRatio, 2); if (!W) return; if (c.width !== (W * d | 0)) { c.width = W * d | 0; c.height = Hh * d | 0; }
  const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, Hh); x.font = '13px "Schibsted Grotesk",sans-serif'; const k = $('pc').value; if (timed() && run) return timeChart(x, W, Hh, k); const L = o && !timed() && lines(o, k), L2 = o2 && lines(o2, k);
  if (!L) { $('pnote').textContent = !o ? '' : 'This chart is only worked out for the recorded 3D runs.'; return; }
  const max = k === 'v' ? 280 : k === 'a' ? .8 : Math.max(ceil_(run, k), o2 ? ceil_(run2, k) : 0), title = { v: 'Speed, km/s', g: 'Pull, thousand km²/s²/kpc', w: 'Turning rate, km/s per kpc', q: 'Toomre Q', a: 'Bar strength A₂/A₀' }[k], unit = { v: 'km/s', g: 'thousand km²/s²/kpc', w: 'km/s per kpc', q: '', a: '' }[k], dp = k === 'a' ? 2 : k === 'v' || k === 'w' ? 0 : 1;
  const l = 40, b = Hh - 36, X = r => l + r / 12 * (W - l - 8), Y = v => b - Math.min(Math.max(v / max, 0), 1) * (b - 24), mark = '#c9ccd2';
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; x.fillStyle = '#ffffff1c'; x.fillRect(l, Y(v), W - l - 8, 1); x.fillStyle = mark; x.textAlign = 'right'; x.fillText(String(+v.toFixed(1)), l - 5, Y(v) + 4); }
  x.textAlign = 'center'; for (let r = 0; r <= 12; r += 3) { x.fillStyle = '#ffffff80'; x.fillRect(X(r), b, 1, 4); x.fillStyle = mark; x.fillText(r, X(r), b + 17); } x.fillText('Distance from the centre, kpc', (l + W) / 2, Hh - 3);
  x.fillStyle = '#ffffff80'; x.fillRect(l, 24, 1, b - 24); x.fillRect(l, b, W - l - 8, 1); const dash = (v, col) => { x.strokeStyle = col; x.lineWidth = 1.5; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(l, Y(v)); x.lineTo(W - 8, Y(v)); x.stroke(); x.setLineDash([]); };
  if (k === 'q') dash(1, '#56b4e9'); let extra = '';
  const val = (a, r) => { const u = Math.min(Math.max(r / o.step - .5, 0), a.length - 1.001), i = u | 0; return a[i] + (a[i + 1] - a[i]) * (u - i); };
  x.fillStyle = '#ffffff66'; x.fillRect(X(probe), 24, 1, b - 24); let over_ = 0, from_ = 99, to_ = 0; { x.fillStyle = '#e8e9ec'; x.textAlign = 'left'; x.fillText(title, l, 12); }
  const draw = (S, faint) => { for (const [a, col] of S) { x.strokeStyle = col; x.globalAlpha = faint ? .75 : 1; x.setLineDash(faint ? [2, 3] : []); x.lineWidth = 2; x.beginPath(); let on = false; a.forEach((v, i) => { const r = (i + .5) * o.step; if (r > 12) return; if (!(v <= max)) { if (v > max) { over_ = Math.max(over_, v); from_ = Math.min(from_, r); to_ = Math.max(to_, r); } on = false; return; } on ? x.lineTo(X(r), Y(v)) : x.moveTo(X(r), Y(v)); on = true; }); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; } };
  draw(L); if (L2) draw(L2, true); for (const [a, col] of L) { const v = val(a, probe); if (v <= max) { x.fillStyle = col; x.beginPath(); x.arc(X(probe), Y(v), 3.5, 0, 7); x.fill(); } }
  if (k === 'w') { const w = barRate(); if (w) { dash(w, '#e69f00'); const R = corotation(o, w); extra = `<br>${sw('#e69f00', 'd')}<span style="color:#e69f00">The bar turns at</span> <b>${w.toFixed(0)} km/s per kpc</b>` + (R ? `<br>Stars about ${R.toFixed(1)} kpc out keep pace with it. That distance is called corotation.` : '<br>Stars that keep pace with it are more than 12 kpc out, off this chart, because this bar turns slowly.') + (L2 ? `<br>Bar and corotation: ${nm(view).toLowerCase()}.` : ''); } else extra = '<br>There is no steady bar at this moment.'; }
  else if (k === 'q') extra = '<br>' + sw('#56b4e9', 'd') + 'Below 1 a thin disk breaks into rings.'; else if (k === 'a') extra = '<br>0 is perfectly round. Spiral arms count too, mostly further out.';
  else if (k === 'g') { const g = val(L[0][0], probe), n = val(L[1][0], probe); extra = '<br>' + (g > n * 1.03 ? 'Gravity is stronger than circling needs. Random motion makes up the difference, and in a bar so do long, narrow orbits.' : 'Here the two are about equal, so most stars circle.'); if (n > g * 1.1) extra = '<br>So close to the centre a ring is too coarse for this comparison.'; }
  if (over_) extra += `<br>Off this scale ${from_ === to_ ? `at ${from_.toFixed(1)}` : `between ${from_.toFixed(1)} and ${to_.toFixed(1)}`} kpc: up to ${over_.toFixed(dp)}.`; if (L2) extra += `<br>${sw('#e8e9ec')}${nm(view)}, first number<br>${sw('#e8e9ec', 'o')}${nm(vs)}, second number`;
  const h = `At ${probe.toFixed(1)} kpc:` + L.map(([a, col, n], i) => `<br>${sw(col)}<span style="color:${col}">${n}</span> <b>${Number.isFinite(val(a, probe)) ? val(a, probe).toFixed(dp) : 'not clear this close in,'}${L2 && Number.isFinite(val(L2[i][0], probe)) ? ' and ' + val(L2[i][0], probe).toFixed(dp) : ''}${unit ? ' ' + unit : ''}</b>`).join('') + extra; if ($('pnote').innerHTML !== h) $('pnote').innerHTML = h;
}
// ---------- density maps, made from every simulated star ----------
const INF = [[.000219, .001651, -.019481], [.106513, .563956, 3.932712], [11.602493, -3.972854, -15.942394], [-41.703996, 17.436399, 44.354145], [77.162936, -33.402359, -81.807309], [-71.319428, 32.626064, 73.209520], [25.131126, -12.242669, -23.070325]];
const inferno = u => [0, 1, 2].map(c => Math.round(255 * Math.min(Math.max(INF.reduceRight((a, k) => a * u + k[c], 0), 0), 1))), lut = new Uint8ClampedArray(256 * 3);      // the "inferno" scale of matplotlib: equal steps in the data look like equal steps in brightness
for (let i = 0; i < 256; i++) lut.set(inferno(Math.min(i / 235, 1) * .98), 3 * i);
const tile = document.createElement('canvas'), smooth = (a, nx, ny) => { const o = new Float32Array(nx * ny); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { let s = 0, w = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const u = i + p, v = j + q; if (u < 0 || v < 0 || u >= nx || v >= ny) continue; const g = (2 - Math.abs(p)) * (2 - Math.abs(q)); s += g * a[u * ny + v]; w += g; } o[i * ny + j] = s / w; } return o; };
let mapKey = '';
function mapChart() {
  const c = $('map'), W = c.clientWidth; if (!W) return; c.style.height = Math.round((W - 32) * (1 + 9.6 / 18) + 84) + 'px'; const d = Math.min(devicePixelRatio, 2), Hh = c.clientHeight, i = run?.map ? Math.max(ts_(run).findLastIndex(t => t <= now + 1e-6), 0) : -1, id = view + i + W; if (id === mapKey) return; mapKey = id;
  c.width = W * d; c.height = Hh * d; const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.font = '13px "Schibsted Grotesk",sans-serif'; x.clearRect(0, 0, W, Hh);
  if (i < 0) { $('mnote').textContent = 'Maps are only made for the recorded 3D runs.'; return; }
  const l = 26, w = W - l - 6, s = w / 18, o = run.map.subarray(i * 5520, (i + 1) * 5520);
  const put = (a, nx, ny, y0, h, zr) => {
    tile.width = nx; tile.height = ny; const t = tile.getContext('2d'), im = t.createImageData(nx, ny);
    for (let p = 0; p < nx; p++) for (let q = 0; q < ny; q++) { const v = Math.min(a[p * ny + q] | 0, 255), k = 4 * ((ny - 1 - q) * nx + p); im.data[k] = lut[3 * v]; im.data[k + 1] = lut[3 * v + 1]; im.data[k + 2] = lut[3 * v + 2]; im.data[k + 3] = 255; }
    t.putImageData(im, 0, 0); x.imageSmoothingEnabled = true; x.drawImage(tile, l, y0, w, h);
    x.lineWidth = .8; const PX = p => l + (p + .5) / nx * w, PY = q => y0 + h - (q + .5) / ny * h;      // contour lines: each is a factor of about 2.5 in density
    for (let lev = 120; lev < 256; lev += 20) { x.strokeStyle = lev > 165 ? '#1b0b06c0' : '#ffffffb0'; x.beginPath(); for (let p = 0; p < nx - 1; p++) for (let q = 0; q < ny - 1; q++) { const A0 = a[p * ny + q], B0 = a[(p + 1) * ny + q], C0 = a[(p + 1) * ny + q + 1], D0 = a[p * ny + q + 1], e = []; const f = (u, v) => (lev - u) / (v - u);
      if (A0 < lev !== B0 < lev) e.push([p + f(A0, B0), q]); if (B0 < lev !== C0 < lev) e.push([p + 1, q + f(B0, C0)]); if (D0 < lev !== C0 < lev) e.push([p + f(D0, C0), q + 1]); if (A0 < lev !== D0 < lev) e.push([p, q + f(A0, D0)]);
      for (let k = 0; k + 1 < e.length; k += 2) { x.moveTo(PX(e[k][0]), PY(e[k][1])); x.lineTo(PX(e[k + 1][0]), PY(e[k + 1][1])); } } x.stroke(); }
    x.fillStyle = '#c9ccd2'; x.textAlign = 'right'; for (const v of zr) x.fillText(v, l - 5, y0 + h / 2 - v * h / (zr.at(-1) * 2 + (zr.at(-1) === 2 ? .8 : 6)) + 4);
  };
  const h2 = Math.round(s * 4.8 * 2); put(smooth(o.subarray(0, 3600), 60, 60), 60, 60, 4, w, [-6, 0, 6]); put(smooth(o.subarray(3600), 60, 32), 60, 32, w + 12, h2, [-2, 0, 2]);
  for (const [col, wd] of [['#0a1420', 5], ['#56b4e9', 2]]) { x.strokeStyle = col; x.lineWidth = wd; x.beginPath(); run.mid[i].forEach((z, p) => { if (Math.abs(p - 29.5) < 18) x.lineTo(l + (p + .5) / 60 * w, w + 12 + h2 / 2 - z * s * 2); }); x.stroke(); }
  x.fillStyle = '#c9ccd2'; x.textAlign = 'center'; for (const v of [-6, -3, 0, 3, 6]) x.fillText(v, l + w / 2 + v * s, w + 12 + h2 + 14); x.fillText('kpc along the bar', l + w / 2, w + 12 + h2 + 28);
  const yb = w + 12 + h2 + 38, g = x.createLinearGradient(l, 0, l + w, 0), XB = v => l + (Math.min(v, 235) - 50) / 185 * w; for (let v = 50; v <= 235; v += 5) g.addColorStop((v - 50) / 185, `rgb(${lut[3 * v]},${lut[3 * v + 1]},${lut[3 * v + 2]})`); x.fillStyle = g; x.fillRect(l, yb, w, 8); x.fillStyle = '#c9ccd2';      // colour value = 50 (log10 density + 1)
  for (const [v, t] of [[1, '1'], [10, '10'], [100, '100'], [1000, '1,000']]) { const p = 50 * (Math.log10(v) + 1); x.fillRect(XB(p), yb + 8, 1, 4); x.fillText(t, Math.max(XB(p), l + 3), yb + 24); }
  $('mnote').innerHTML = `Colour: Suns per square parsec (log scale). Made from all ${run.N.toLocaleString('en')} simulated stars, turned so the bar lies flat, lightly smoothed. Top: from above. Bottom: from the side, only stars within 3 kpc of the bar’s long axis, height stretched 2 times. Each line is 2.5 times denser than the next. <span style="color:#56b4e9">Blue line</span>: average height close to the axis. It curves when the bar bends.` + (run2 ? ` Shows: ${nm(view).toLowerCase()}.` : '');
}
/** what differs between two runs, read from the settings they were made with */
function differs(a, b) {
  const D = [['z0', 'thickness', v => (v * 3).toFixed(2) + ' kpc'], ['Q', 'random motion (Q)', v => v], ['bulge', 'bulge', v => v ? Math.round(v * 100) + '% of the disk’s mass' : 'none'], ['vh', 'halo', v => Math.round(v * 268) + ' km/s'], ['spin', 'halo', v => v ? 'spinning' : 'without spin'], ['seed', 'random star positions', null]].filter(([k]) => a.params[k] !== b.params[k]);
  if (!D.length) return ''; return (D.length === 1 ? 'Only one thing differs: ' : 'These differ: ') + D.map(([k, n, f]) => n + (f ? `, ${f(a.params[k])} against ${f(b.params[k])}` : '')).join('; ') + '.';
}
/** the question over a comparison, and its answer once the run has ended */
const ASK = {
  'real realb': ['Only the bulge differs. Which bar grows first, and which one bends?', ''],
  'check g4': ['The same starting galaxy in two programs. How close are they?', ''],
  'checkb g4b': ['The same starting galaxy, with a dense bulge, in two programs.', ''] };
const ask = done => { const a = ASK[[view, vs].sort().join(' ')]; if (!done || !VIEWS[view].set) return a?.[+done] || differs(run, run2); const f = r => r.barAt === null ? 'no steady bar' : `a steady bar from ${r.barAt.toFixed(1)} billion years, final strength ${r.late.toFixed(2)}`; return `${nm(view)}: ${f(run)}. ${nm(vs)}: ${f(run2)}.`; };
function story() {
  const r = run, S = (h, p, s, src = '') => { if ($('src').textContent !== src) $('src').textContent = src; $('src').hidden = !src; if ($('st').textContent !== h) $('st').textContent = h; if ($('sp').textContent !== p) $('sp').textContent = p; if ($('ss').textContent !== s) $('ss').textContent = s; };
  const done = !!r && now >= END() - 1e-6, nv = Object.keys(VIEWS).filter(k => !VIEWS[k].extra && !VIEWS[k].sub && !VIEWS[k].own), nx = nv[nv.indexOf(VIEWS[view].sub ?? view) + 1]; $('nextb').hidden = !(done && nx); if (nx) $('nextb').textContent = 'Next: ' + VIEWS[nx].name; $('nextb').dataset.v = nx ?? ''; $('bendb').hidden = true;
  if (run2) { const t = ask(done); if ($('ask').textContent !== t) $('ask').textContent = t; }
  if (VIEWS[view].set === 'lab') {
    S(run2 ? 'Watch both galaxies' : 'Test one idea at a time', run2 ? 'Both start from the same kind of galaxy and only one thing differs. Play to the end, then open Lab and compare the measurements.' : 'This is the standard galaxy. In Lab, pick a question, write down what you expect, and put a changed galaxy beside it.', `Recorded 3D runs: 200,000 disk stars and 800,000 dark-matter particles each, all pulling on each other. ${shown(r).toLocaleString('en')} stars are drawn. Every setting was run three times with different random stars; you watch the first. No gas and no new stars.`, 'Our own simulation, checked against GADGET-4.');
  } else if (VIEWS[view].set) {
    const n = (r.NB ? r.N.toLocaleString('en') + ' disk stars, ' + r.NB.toLocaleString('en') + ' bulge stars' : r.N.toLocaleString('en') + ' stars') + ' and ' + r.NH.toLocaleString('en') + ' dark-matter particles', e = `Recorded run: ${n}, all pulling on each other. ${(whole?.n ?? shown(r)).toLocaleString('en')} stars are drawn. No gas and no new stars. The colours are data, not what an eye would see.`, b = r.barAt ?? 1e9, lz = (1 - at(r.hist.Lz, r.hist.t, now) / r.hist.Lz[0]) * 100;
    if (r.code === 'gadget4' && !run2) S(now < .25 ? 'The same galaxy in GADGET-4' : now < b ? 'Arms wind up' : 'A bar in GADGET-4', now < .25 ? 'GADGET-4 is a simulation program that many astronomers use. We gave it exactly the same starting particles as our own code.' : now < b ? 'Small clumps are wound into spiral arms, and their gravity pulls in more stars.' : 'Nobody drew this bar: it grew from gravity alone. Put our Python code beside it and compare.', e, 'Run by us in GADGET-4. Not the 10-billion-year GADGET snapshots.');
    else if (VIEWS[view].set !== 'real') S(now < .25 ? 'One galaxy, two programs' : 'Do they agree?', now < .25 ? 'Both programs start from exactly the same particles. One is our own code. The other is GADGET-4, which many astronomers use.' : 'Small differences grow, so single stars end up in different places. Compare the whole: when the bar starts, how strong it is and how fast it turns.', e + ' Same start in both programs.', 'Run by us in our own code and in GADGET-4. Not the 10-billion-year GADGET snapshots.');
    else if (now < Math.min(b, 1) * .5) S('A galaxy in a living halo', r.NB ? 'This disk has a compact bulge half as heavy as itself. The bulge and the dark halo around it are made of moving particles. Can a bar still grow?' : 'A smooth disk of stars sits inside a large halo of dark matter. The halo is made of moving particles too, so it can push back. Watch the centre.', e, 'Our own simulation, checked against GADGET-4.');
    else if (now < b) S('Arms wind up', 'Small clumps are wound into spiral arms, and their gravity pulls in more stars.', e, 'Our own simulation, checked against GADGET-4.');
    else if (r.buckMax > BEND && Math.abs(now - r.buckAt) < .35) { $('bendb').hidden = false; S('The bar buckles', 'The middle of the bar bends away from the disk. Look at the side view.', e, 'Our own simulation, checked against GADGET-4.'); }
    else S('The bar slows down', `The bar hands its spin to the halo, so it turns slower and slower. ${lz > .5 ? `So far the stars have lost ${lz.toFixed(0)}% of their spin.` : 'This takes billions of years.'}`, e, 'Our own simulation, checked against GADGET-4.');
  }
  else if (view === 'gadget') S(now < 5.5 ? 'A slow start' : now < 8.7 ? 'An oval creeps in' : 'A bar at last', now < 5.5 ? 'This disk is thicker and hotter, and its dark halo is made of moving particles. For billions of years almost nothing happens.' : now < 8.7 ? 'A weak oval slowly grows. In a halo of moving particles, the bar can pass spin to the halo and get stronger. By the end the stars have lost 2.4% of their spin, and the halo has gained it.' : 'There is now a wide, weak bar, strongest about 8 kpc out and faint in the middle. It has not buckled: the bend stays below 0.02 kpc. This is one galaxy, not a rule.', `One million star particles, each about 49,000 Suns, and one million dark-matter particles, each about 500,000 Suns. Drawn: ${shown(r).toLocaleString('en')} stars and ${r.dm.toLocaleString('en')} dark-matter particles, the same ones in all ${r.t.length} snapshots. At the start the disk is ${r.hist.zrms[0].toFixed(2)} kpc thick. It differs from our runs in several ways, so do not compare them one to one.`, 'Made only from snapshots of the GADGET N-body simulator, not from our own simulations.');
  else if (view === 'sandbox') S('Can you stop the bar?', live?.t >= 1.5 ? `Bar strength is now ${live.A2.toFixed(2)}.` + (ghost && ghost.t.at(-1) >= 1.4 ? ` Your last build had ${at(ghost.A2, ghost.t, Math.min(live.t, ghost.t.at(-1))).toFixed(2)}${ghost.t.at(-1) < live.t ? ' when it ended' : ' at this time'}.` : '') + ' Open Checks to compare it with published rules.' : 'Watch until 1.5 billion years. Then change one slider, guess what will happen, and build again. Your computer works out the gravity live.', 'Live 2D run: stars move in a flat disk, so a bar can form but cannot buckle. The thickness you see is not simulated.');
}
const label = (r, v) => `<strong>${nm(v)}</strong> <span>${r === run ? sw(C1) : sw(C2, 'd')}A₂/A₀ <b>${at(r.hist[am(r)], r.hist.t, now).toFixed(2)}</b></span>`;
function keys() {
  const K = $('keys'), put = a => { const h = a.map(([c, l, v, tip]) => `<span class="${c}"${tip ? ` title="${tip}"` : ''}>${l} <b>${v}</b></span>`).join(''); if (K.innerHTML !== h) K.innerHTML = h; };
  if (view === 'sandbox') { if (live) put([['', 'Time', live.t.toFixed(2) + ' billion years'], ['k1', 'Bar strength', live.A2.toFixed(2)], ['', 'Random motion, Toomre Q', live.Q.toFixed(1)], ['', 'Playing at', live.rate.toFixed(0) + ' million years per second']]); return; }
  if (!run) return; const g = (k, r = run) => at(r.hist[k], r.hist.t, now), time = ['', 'Time', now.toFixed(2) + ' billion years']; { const t = `1 second is ${+(pace() * 1000).toPrecision(2)} million years`; if ($('pn').textContent !== t) $('pn').textContent = t; }
  if (wide.matches && !run2) put([time]); else if (run2) { put([time]); $('la').innerHTML = label(run, view); $('lb').innerHTML = label(run2, vs); }
  else { const w = barRate(); put([time, ['k1', 'Bar strength', g(am(run)).toFixed(2), (run.dm ? 'A₂/A₀ in the strongest ring inside 7 kpc.' : 'A₂/A₀ averaged inside 6 kpc.') + ' 0 is round; above 0.2 is a bar or a strong spiral. It is not a force'], ['k2', 'Bend', g('Abuck').toFixed(3) + ' kpc', 'An average over all stars inside 6 kpc, so the ends of the bar move further than this'], ['m', 'Thickness', g('zrms').toFixed(2) + ' kpc', 'Typical height of the stars above or below the middle of the disk, inside 6 kpc. It grows when the bar buckles'], ['m', 'Up-down speed', g('sz_sr').toFixed(2) + ' of in-out speed', 'σz ÷ σR. Low values mean the stars rush along the disk but hardly move up and down. Bars tend to buckle when this gets low'], ...(w ? [['m', 'Bar turns at', w.toFixed(0) + ' km/s per kpc', 'The pattern speed of the bar']] : [])]); }
  for (const [id, r] of [['insetnote', run], ['insetnote2', run2]]) if (r) $(id).textContent = g('zrms', r).toFixed(2) + ' kpc thick';
}
let hist = { t: [], A2: [] }, ghost = null, built = null;
let gutL = 38; const gutR = 9, sw = (c, k = '') => `<i class="sw ${k}" style="border-color:${c}"></i>`;      // room for the axis numbers, and a line sample for the legends
const C1 = '#56b4e9', C2 = '#e69f00', FIG = [      // name, unit, decimals, smallest top of the axis, reference level
  ['A', 'Bar strength A₂/A₀', '', 2, .6, BAR], ['om', 'Bar turning rate Ωp', 'km/s per kpc', 0, 20], ['zrms', 'Disk height, rms', 'kpc', 2, .6], ['Abuck', 'Bend of the disk', 'kpc', 3, .08, BEND], ['loss', 'Spin lost by the stars', '%', 1, 5], ['sz_sr', 'Up-down ÷ in-out speed σz/σR', '', 2, .8]];
const phone = matchMedia('(max-width:700px) and (orientation:portrait)'), wide = matchMedia('(min-width:901px) and (min-height:521px)');
const series = r => r.series ??= { A: r.hist[am(r)], zrms: r.hist.zrms, Abuck: r.hist.Abuck, sz_sr: r.hist.sz_sr, loss: r.hist.Lz?.map(v => 100 * (1 - v / r.hist.Lz[0])), om: r.hist.om?.map((v, i) => r.barAt !== null && r.hist.t[i] >= r.barAt ? v : null) };
/** lowest and highest of the three runs of a lab setting, or null */
function band(v, k) { const R = view === 'lab' && LAB?.runs[v === 'lab' ? 'std' : v.slice(4)]; if (!R) return null; const q = R.map(a => a.curves[k === 'A' ? 'A6' : k]); return q[0].map((_, i) => { const a = q.map(c => c[i]); return a.includes(null) ? null : [Math.min(...a), Math.max(...a)]; }); }
/** every measured quantity against the same time axis, drawn like a figure in a paper */
function stack(x, W, Hh) {
  const l = gutL, rt_ = W - gutR, end = END(), X = t => l + t / end * (rt_ - l), S = series(run), S2 = run2 && series(run2), T = run.hist.t, all6 = FIG.filter(f => S[f[0]]), top = run2 || view === 'lab' ? 20 : 2, n = Math.max(Math.min(all6.length, Math.floor((Hh - top - 34) / 74)), 1), h = (Hh - top - 34) / n, INK = '#c9ccd2';
  x.fillStyle = '#0b0c0e'; x.fillRect(0, 0, W, Hh); x.font = '12px "Schibsted Grotesk",sans-serif'; x.lineJoin = 'round'; const st = end > 5 ? 2 : .5;
  if (top > 2) { let u = l; const item = (c, d, t) => { x.strokeStyle = c; x.lineWidth = 2; x.setLineDash(d); x.beginPath(); x.moveTo(u, 9); x.lineTo(u + 20, 9); x.stroke(); x.setLineDash([]); x.fillStyle = INK; x.textAlign = 'left'; x.fillText(t, u + 25, 13); u += 39 + x.measureText(t).width; }; item(C1, [], nm(view)); if (run2) item(C2, [5, 3], nm(vs)); if (view === 'lab' && LAB && u + 62 < W) { x.fillStyle = '#7d828c80'; x.fillRect(u, 4, 20, 10); x.fillStyle = INK; x.fillText('3 runs', u + 25, 13); } }
  all6.slice(0, n).forEach(([k, name, unit, dp, min, ref], j) => {
    const a = top + j * h + 19, b = top + (j + 1) * h - 4, B1 = band(view, k), B2 = run2 && band(vs, k), hi = Math.max(min, ...S[k].filter(v => v !== null), ...(S2?.[k] ?? []).filter(v => v !== null), ...(B1 ?? []).filter(Boolean).map(v => v[1]), ...(B2 ?? []).filter(Boolean).map(v => v[1])) * 1.06, step = [.02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 50, 100].find(s => hi / s <= (b - a > 60 ? 4.5 : 3.2)) ?? 200, Y = v => b - Math.max(v, 0) / hi * (b - a);
    x.strokeStyle = '#ffffff12'; x.lineWidth = 1; x.beginPath(); for (let v = step; v < hi; v += step) { x.moveTo(l, Math.round(Y(v)) + .5); x.lineTo(rt_, Math.round(Y(v)) + .5); } x.stroke();
    for (const [B, c] of [[B1, C1], [B2, C2]]) if (B) { let run_ = []; const fill_ = () => { if (run_.length > 1) { x.beginPath(); run_.forEach(([t, v]) => x.lineTo(X(t), Y(v[1]))); run_.reverse().forEach(([t, v]) => x.lineTo(X(t), Y(v[0]))); x.globalAlpha = .25; x.fillStyle = c; x.fill(); x.globalAlpha = 1; } run_ = []; }; B.forEach((v, i) => { if (v && i * LAB.dt <= end) run_.push([i * LAB.dt, v]); else fill_(); }); fill_(); }
    if (ref) { x.strokeStyle = '#aab0ba'; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(l, Y(ref)); x.lineTo(rt_, Y(ref)); x.stroke(); x.setLineDash([]); }
    const line = (q, t, c, dash) => { x.strokeStyle = c; x.lineWidth = 1.7; x.setLineDash(dash); x.beginPath(); let on = false; q.forEach((v, i) => { if (v === null || t[i] > end + 1e-6) { on = false; return; } on ? x.lineTo(X(t[i]), Y(v)) : x.moveTo(X(t[i]), Y(v)); on = true; }); x.stroke(); x.setLineDash([]); };
    line(S[k], T, C1, []); if (S2?.[k]) line(S2[k], run2.hist.t, C2, [5, 3]);
    if (k === 'A') for (const [r, c] of [[run, C1], [run2, C2]]) if (r && r.barAt !== null && r.barAt < end) { x.fillStyle = c; x.beginPath(); x.moveTo(X(r.barAt), a + 8); x.lineTo(X(r.barAt) - 5, a); x.lineTo(X(r.barAt) + 5, a); x.fill(); }
    // a closed frame with the tick marks pointing in
    x.strokeStyle = '#8b909a'; x.lineWidth = 1; x.strokeRect(l + .5, Math.round(a) + .5, rt_ - l - 1, Math.round(b - a)); x.beginPath(); for (let t = st; t < end - 1e-6; t += st) { const u = Math.round(X(t)) + .5; x.moveTo(u, b); x.lineTo(u, b - 5); x.moveTo(u, a); x.lineTo(u, a + 5); } for (let v = step; v < hi; v += step) { const u = Math.round(Y(v)) + .5; x.moveTo(l, u); x.lineTo(l + 5, u); x.moveTo(rt_, u); x.lineTo(rt_ - 5, u); } x.stroke();
    x.fillStyle = INK; x.textAlign = 'right'; for (let v = 0; v < hi; v += step) if (Y(v) > a + 4) x.fillText(String(+v.toFixed(2)), l - 5, Y(v) + (v ? 4 : 1));
    x.textAlign = 'left'; x.fillStyle = '#e8e9ec'; x.fillText(name + (unit ? ', ' + unit : '') + (k === 'A' ? am(run) === 'A6' ? ', inside 6 kpc' : ', strongest ring' : ''), l, a - 6);
    const val = (r, q) => { if (!q?.[k]) return null; const t = Math.min(now, r.hist.t.at(-1)); let i = Math.max(r.hist.t.findLastIndex(z => z <= t + 1e-9), 0); return q[k][i] === null ? run2 || W < 340 ? '–' : 'no bar yet' : at(q[k], r.hist.t, t).toFixed(dp); }; x.textAlign = 'right'; let u = rt_; for (const [v, c] of [[run2 && val(run2, S2), C2], [val(run, S), C1]]) if (v) { x.fillStyle = c; x.fillText(v, u, a - 6); u -= x.measureText(v).width + 10; }
    x.fillStyle = '#e8e9ec'; x.fillRect(Math.round(X(now)), a, 1, b - a);
  });
  x.fillStyle = INK; const y = top + n * h + 9; x.textAlign = 'center'; for (let t = 0; t <= end + 1e-6; t += st) x.fillText(String(+t.toFixed(1)), Math.min(X(t), W - 10), y); x.fillText('Time, billion years', (l + rt_) / 2, y + 17);
  if (c_.stack !== n) { c_.stack = n; $('chart').setAttribute('aria-label', 'Charts against time: ' + all6.slice(0, n).map(f => f[1]).join(', ') + '. Use the time slider to move.'); }
}
const c_ = {};
/** wide windows keep the charts beside the galaxy; small ones keep two of them under it */
function settle() { const w = wide.matches; for (const id of ['inset', 'inset2']) w ? $('sides').append($(id)) : $('more').before($(id)); w ? $('figbox').append($('chart')) : $('scrub').before($('chart')); gutL = 0; }
wide.onchange = settle; settle();
function chart() {
  const c = $('chart'), W = c.clientWidth, Hh = c.clientHeight, d = Math.min(devicePixelRatio, 2); if (!W) return; if (c.width !== (W * d | 0) || c.height !== (Hh * d | 0)) { c.width = W * d | 0; c.height = Hh * d | 0; }
  const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, Hh);
  if (wide.matches && view !== 'sandbox') { if (gutL !== 40) { gutL = 40; $('scrub').style.setProperty('--pl', '38px'); } if (run) stack(x, W, Hh); return; }
  const sb = view === 'sandbox', H = sb ? hist : run?.hist, H2 = run2?.hist; if (!H) return; const two = !sb && !!H.Abuck; if (!H.t.length) return;
  const low = Hh < 125, tiny = Hh < 56, F = (low ? 11 : 13) + 'px "Schibsted Grotesk",sans-serif', INK = '#c9ccd2', AX = '#ffffff80', pl = low ? 28 : 38, end = sb ? Math.max(2, H.t.at(-1)) : END(), w = W - pl - gutR, X = t => pl + t / end * w; if (pl !== gutL || !$('scrub').style.getPropertyValue('--pl')) { gutL = pl; $('scrub').style.setProperty('--pl', pl + 'px'); }
  const base = Hh - (low ? 13 : 33), head = low ? 3 : 18, gap = low ? 7 : 6, h = two ? (base - gap) / 2 : base, P = [[head, h], [h + gap + head, base]];      // top and bottom of each panel's plot
  x.font = F; const st = end > 5 ? 2 : .5; for (let t = 0; t <= end + 1e-6; t += st) { P.slice(0, two ? 2 : 1).forEach(([a, b]) => { x.fillStyle = '#ffffff1c'; x.fillRect(X(t), a, 1, b - a); }); x.fillStyle = AX; x.fillRect(X(t), base, 1, 4); x.fillStyle = INK; x.textAlign = 'center'; if (!low || X(t) < W - 96) x.fillText(+t.toFixed(1), Math.min(X(t), W - 10), base + (low ? 12 : 16)); }
  if (low) { x.textAlign = 'right'; x.fillText('billion years', W - 2, base + 12); }
  if (!low) { x.fillStyle = INK; x.textAlign = 'center'; x.fillText('Time, billion years', pl + w / 2, Hh - 3); }
  const L = (G, k, max, [a, b], col, faint) => { x.strokeStyle = col; x.lineWidth = 2; x.lineJoin = 'round'; x.setLineDash(faint ? [2, 3] : []); x.beginPath(); G[k].forEach((v, i) => { if (G.t[i] <= end + 1e-6) x.lineTo(X(G.t[i]), b - Math.min(v / max, 1) * (b - a)); }); x.stroke(); x.setLineDash([]); };
  const panel = ([a, b], max, ticks, limit, col, title, keys_) => {
    x.textAlign = 'right'; for (const v of ticks) { const y = b - v / max * (b - a); x.fillStyle = '#ffffff1c'; if (v) x.fillRect(pl, y, w, 1); x.fillStyle = AX; x.fillRect(pl - 4, y, 4, 1); x.fillStyle = INK; if (!tiny) x.fillText(v, pl - 6, y + (v ? 4 : low ? 1 : 3)); }
    x.fillStyle = AX; x.fillRect(pl, a, 1, b - a); x.fillRect(pl, b, w, 1); const y = b - limit / max * (b - a); x.strokeStyle = col; x.globalAlpha = .8; x.lineWidth = 1; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(pl, y); x.lineTo(W - gutR, y); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    x.textAlign = 'left'; x.fillStyle = col; if (low) { if (!tiny) { x.textAlign = 'right'; x.lineWidth = 4; x.strokeStyle = '#08080b'; x.strokeText(title[0], W - gutR, a + 9); x.fillText(title[0], W - gutR, a + 9); } return; }
    // the legend sits on the line above its own curves: a line sample, then its meaning
    let u = pl; x.font = '700 ' + F; x.fillText(title[0], u, a - 6); u += x.measureText(title[0]).width + 6; x.font = F; x.fillStyle = INK; x.fillText(title[1], u, a - 6); u += x.measureText(title[1]).width + 22;
    for (const [c, dash, wide, text] of keys_) { const tw = x.measureText(text).width; if (u + 26 + tw > W) break; x.strokeStyle = c; x.lineWidth = wide; x.setLineDash(dash); x.beginPath(); x.moveTo(u, a - 10.5); x.lineTo(u + 20, a - 10.5); x.stroke(); x.setLineDash([]); x.fillText(text, u + 26, a - 6); u += tw + 46; }
  };
  const m1 = .75; panel(P[0], m1, h - head > 48 ? [0, .2, .4, .6] : h - head > 30 ? [0, .3, .6] : [0, .6], BAR, run2 ? '#c9ccd2' : '#e69f00', ['Bar strength', '0 is round'], [['#e69f00', [5, 4], 1.5, '0.2: a bar or strong spiral'], ...(run?.barAt != null && !sb && run.barAt < end ? [['#e69f00', [], 4, 'Steady bar']] : []), ...(ghost && sb ? [['#cc79a7', [2, 3], 2, 'Your last build']] : []), ...(run2 ? [[INK, [], 2, nm(view)], [INK, [2, 3], 2, nm(vs)]] : [])]);
  if (ghost && sb) L(ghost, 'A2', m1, P[0], '#cc79a7', true); if (run && !sb && run.barAt !== null && run.barAt < end) { x.fillStyle = run2 ? C1 : '#e69f00'; { const k = low ? 2 : 4; x.fillRect(X(run.barAt), P[0][1] - k, W - gutR - X(run.barAt), k); } } L(H, sb ? 'A2' : am(run), m1, P[0], run2 ? C1 : '#e69f00'); if (H2) L(H2, am(run2), m1, P[0], C2, true);
  if (two) { const m2 = Math.max(.1, ...H.Abuck, ...(H2?.Abuck ?? [])); panel(P[1], m2, h - head > 30 ? [0, .05, .1] : [0, .1], BEND, run2 ? '#c9ccd2' : '#56b4e9', [low ? 'Bend, kpc' : 'Bend', 'in kpc'], [['#56b4e9', [5, 4], 1.5, '0.06: strong bend']]); L(H, 'Abuck', m2, P[1], '#56b4e9'); if (H2) L(H2, 'Abuck', m2, P[1], C2, true); }
  if (!sb) { x.fillStyle = '#fff'; for (const [a, b] of P.slice(0, two ? 2 : 1)) x.fillRect(X(now) - 1, a, 2, b - a); }
}
/** scale marks and the average-height line on top of a side view */
let stretch = 1;
function insetMarks(cv, r, hw) {
  const W = cv.clientWidth, Hh = cv.clientHeight, d = Math.min(devicePixelRatio, 2); if (!W) return; if (cv.width !== (W * d | 0) || cv.height !== (Hh * d | 0)) { cv.width = W * d | 0; cv.height = Hh * d | 0; }
  const x = cv.getContext('2d'), s = W / (2 * hw), v = stretch; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, Hh); x.font = '12px "Schibsted Grotesk",sans-serif'; x.fillStyle = '#121015b0'; x.fillRect(W - 16 - Math.max(3 * s, 32), Hh - 29, Math.max(3 * s, 32) + 12, 24); x.fillRect(16, Hh - 24, 66, 17); x.fillStyle = '#c9ccd2';
  x.fillRect(W - 10 - 3 * s, Hh - 10, 3 * s, 2); x.textAlign = 'right'; x.fillText('3 kpc', W - 10, Hh - 15); x.fillRect(12, Hh - 10 - s * v, 2, s * v); x.textAlign = 'left'; x.fillText('1 kpc high', 19, Hh - 11);
  if (!r.mid || at(r.hist[am(r)], r.hist.t, now) < BAR) return; let i = Math.max(ts_(r).findLastIndex(t => t <= now), 0); i = Math.min(i, r.mid.length - 1);
  x.strokeStyle = '#56b4e9'; x.lineWidth = 2; x.beginPath(); r.mid[i].forEach((z, p) => { const u = (p - 29.5) * .3; if (Math.abs(u) < 5.2) x.lineTo(W / 2 + u * s, Hh / 2 - z * s * v); }); x.stroke();
}

// ---------- every star of a run, at the nearest of a few saved moments ----------
const MOMENTS = [0, .78912, 1.57824, 2.89344, 4.47168, 6.04992, 7.89120, 9.99552]; let whole = null, wholeSeq = 0;
function endWhole() { wholeSeq++; if (whole) { whole = null; E.o.visible = false; A.o.visible = !!run; E.size(0, new Float32Array(0), Int16Array); } wholeLabel(); }
function wholeLabel(msg) { const v = VIEWS[view], b = $('allb'); b.hidden = !v?.whole || !run || !!run2; b.textContent = msg ?? (whole ? 'Back to the moving stars' : `Show all ${v?.total} stars (still picture)`); b.disabled = !!msg; }
async function showWhole() {
  if (whole) return endWhole(); const v = VIEWS[view], mine = ++wholeSeq; let k = 0; MOMENTS.forEach((t, i) => { if (Math.abs(t - now) < Math.abs(MOMENTS[k] - now)) k = i; }); setPlay(false); wholeLabel('Loading every star');
  try {
    const r = await fetch(`${v.whole}_${k}.bin`); if (!r.ok) throw Error(r.status); const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); if (mine !== wholeSeq || !run) return;
    const hl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), q = new Uint8Array(buf, 4 + hl), n = h.stars, p = new Int16Array(4 * n), b = new Float32Array(n);
    for (let c = 0; c < 3; c++) for (let i = 0, o = 2 * n * c; i < n; i++) p[4 * i + c] = q[o + i] | q[o + n + i] << 8; for (let i = 0; i < n; i++) b[i] = q[6 * n + i] / 10;
    E.size(n, b, Int16Array); E.set([p, p, p, p], 'e' + mine); E.u.uSmooth.value = 0; E.u.uF.value = 0; E.o.scale.setScalar(.01); whole = { n, t: h.t }; E.o.visible = true; A.o.visible = false; now = h.t; scrubTo(); wholeLabel();
  } catch (e) { console.error(e); wholeLabel('It did not load. Try again'); $('allb').disabled = false; }
}

// ---------- each frame ----------
function place() {
  const rot = follow ? -phase() : 0, sm = Math.min(innerWidth, innerHeight) < 600 ? .75 : 1, px = renderer.getPixelRatio();
  for (const s of all) { s.u.uMode.value = +$('col').value; s.u.uRot.value = rot; s.u.uK.value = view === 'sandbox' ? 1 : .01; s.u.uStep.value = view === 'sandbox' ? .6 : .5; }
  over.rotation.z = rot; DA.o.visible = !!run?.dm && $('col').value !== '4';
  if (view === 'sandbox') { A.u.uSize.value = 3 * px * sm; A.u.uAlpha.value = Math.min(.5, 11000 / (live?.n ?? 3e4)); return; }
  if (!run) return; const px_ = 3.2 * px * sm;
  const tracked = (S, r, id) => { const t = Math.min(now, r.end), T = r.t, n = T.length, F = r.fr; let i = 0; while (i < n - 2 && T[i + 1] <= t) i++; const four = [Math.max(i - 1, 0), i, i + 1, Math.min(i + 2, n - 1)]; S.set(four.map(j => F[j]), id + i, r.ext && four.map(j => r.ext[j])); S.u.uF.value = Math.min(Math.max((t - T[i]) / (T[i + 1] - T[i]), 0), 1); const m = shown(r), k = r.base / m; S.count(m); S.u.uSize.value = px_ * k ** .25; S.u.uAlpha.value = .7 * k ** .5; S.u.uRot.value = follow ? -phase(r) : 0; };
  if (whole) { const k = run.base / whole.n; E.u.uRot.value = follow ? -phase() : 0; E.u.uSize.value = px_ * Math.max(k ** .25, .5); E.u.uAlpha.value = .7 * k ** .5; return; }
  if (run.kind === 'tracked') { tracked(A, run, view); if (run2) tracked(B, run2, vs); return; }
  // the GADGET run: the same stars and dark-matter particles, followed through every snapshot
  const T = run.t, n = T.length, F = run.fr, cut = run.base * 4; let i = 0; while (i < n - 2 && T[i + 1] <= now) i++; const f = Math.min(Math.max((now - T[i]) / (T[i + 1] - T[i]), 0), 1), four = [Math.max(i - 1, 0), i, i + 1, Math.min(i + 2, n - 1)];
  for (const [o, part, alpha] of [[A, a => a.subarray(0, cut), .75], [DA, a => a.subarray(cut), .3]]) { o.set(four.map(j => part(F[j])), 'g' + i, o === A && run.ext && four.map(j => run.ext[j])); o.u.uF.value = f; const k = o === A ? run.base / shown(run) : 1; if (o === A) o.count(shown(run)); o.u.uSize.value = px_ * 1.15 * k ** .25; o.u.uAlpha.value = alpha * k ** .5; }
}
let W = 0, Hh = 0, last = performance.now(), tick = 0;
function fit() { if (innerWidth === W && innerHeight === Hh) return; W = innerWidth; Hh = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, Hh, false); mapKey = ''; }
/** where the galaxies are drawn: the whole window with its centre in the free space between the panels, or two parts of that space for a comparison */
let focus = { w: 1, h: 1, H: 1 }, spot = '', preset = 'tilt', hold = 0;
function panes() {
  const r = $('free').getBoundingClientRect(); let P = [[0, 0, W, Hh, null]];
  if (!run2) { cam.setViewOffset(W, Hh, W / 2 - r.left - r.width / 2, Hh / 2 - r.top - r.height / 2, W, Hh); focus = { w: r.width, h: r.height, H: Hh }; }
  else {
    cam.clearViewOffset(); const pile = Math.min(r.width, r.height * .8) > Math.min(r.width / 2, r.height * 1.6), w = pile ? r.width : r.width / 2, h = pile ? r.height / 2 : r.height, y = Hh - r.bottom;
    P = pile ? [[r.left, y + h, w, h, A], [r.left, y, w, h, B]] : [[r.left, y, w, h, A], [r.left + w, y, w, h, B]]; focus = { w, h, H: h };
    [$('la'), $('lb')].forEach((l, i) => { l.style.left = P[i][0] + 'px'; l.style.top = Hh - P[i][1] - h + 'px'; l.style.maxWidth = w - 10 + 'px'; });
  }
  const s = Object.values(focus).map(Math.round).join(); if (s !== spot) { spot = s; if (preset && !isFull && performance.now() > hold) look(preset); } return P;      // the free space changed: fit again, unless the user has moved the camera or only switched full view
}
const goal = new THREE.Vector3(); let flying = 0;
const CAMS = { top: [0, -.0003, 1, 1], tilt: [0, -.822, .569, .7], edge: [0, -1, 0, .35] };      // direction, and how tall the disk then looks
function setPreset(k) { preset = k; for (const b of $('dock').querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', b.dataset.cam === k); }
/** a fixed camera angle, far enough away for the middle 20 kpc to fit in the free space */
function look(k) { const [x, y, z, tall] = CAMS[k], d = focus.H / (2 * Math.tan(cam.fov * Math.PI / 360)) * 20 * Math.max(1 / Math.max(focus.w, 50), tall / Math.max(focus.h, 50)); setPreset(k); goal.set(x, y, z).multiplyScalar(Math.min(Math.max(d, 12), 88)); if (still) { cam.position.copy(goal); orbit.target.set(0, 0, 0); } else flying = 1; }
const moved = () => { flying = 0; if (preset) setPreset(null); };
/** the scale bar: pixels per kpc at the depth of the galaxy's centre, for lengths across the screen */
function scaleBar(h) {
  const depth = -v3.set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse).z, k = h / (2 * Math.tan(cam.fov * Math.PI / 360) * depth), n = [.1, .2, .5, 1, 2, 5, 10, 20].find(a => a * k > 60) ?? 50, e = $('scale'); e.hidden = depth < .5; e.style.width = n * k + 'px';
  if (e.dataset.n !== String(n)) { e.dataset.n = n; e.firstChild.innerHTML = `${n} kpc at the centre<br>about ${(+(n * 3262).toPrecision(2)).toLocaleString('en')} light years`; }
}
/** billion years per second on screen: slower at the start of the first view, so that the captions can be read */
const pace = () => rate * run.end / VIEWS[view].secs * (now < VIEWS[view].slow ? .3 : 1);
function frame(t, once) {
  if (once !== true) requestAnimationFrame(frame); const dt = Math.min((t - last) / 1000, .1); last = t; fit();
  if (run && playing && view !== 'sandbox') { now += dt * pace(); if (now >= END()) { now = END(); setPlay(false); } scrubTo(); }
  if (view === 'sandbox' && live) { A.u.uF.value = Math.min((t - live.at) / live.gap, 1); }
  if (flying) { cam.position.lerp(goal, 1 - Math.exp(-5 * dt)); orbit.target.multiplyScalar(Math.exp(-5 * dt)); if (cam.position.distanceTo(goal) < .1) flying = 0; }
  if (whole && Math.abs(now - whole.t) > 1e-6) endWhole();      // the moment changed
  orbit.update(); place();
  if (comp.visible && live?.fly) { const c = Math.cos(follow ? -phase() : 0), s = Math.sin(follow ? -phase() : 0), [a, b] = live.fly; comp.position.set(KPC * (a * c - b * s), KPC * (a * s + b * c), 0); }
  renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setClearColor(0x090a0b, 1); renderer.clear();
  for (const [x, y, w, h, S] of panes()) {
    if (S) { A.o.visible = S === A; B.o.visible = S === B; } cam.aspect = w / h; cam.updateProjectionMatrix(); develop(big, x, y, w, h, [.035, .037, .043], cam); if (arrows.visible) { const a = arrows.visible; arrows.visible = a && S !== B; renderer.render(over, cam); arrows.visible = a; } if (S) A.o.visible = B.o.visible = true;
    if (S !== B) scaleBar(h);
  }
  for (const [id, S, r] of [['inset', A, run], ['inset2', B, run2]]) {
    const q = $(id).querySelector('canvas').getBoundingClientRect(); if (view === 'sandbox' || !r || !q.width) continue;       // second camera, always square to the bar
    const a = (follow ? 0 : phase(r)) - Math.PI / 2, hw = view === 'gadget' ? 10 : 7, v = stretch; side.left = -hw; side.right = hw; side.top = hw * q.height / q.width / v; side.bottom = -side.top; side.position.set(Math.cos(a) * 20, Math.sin(a) * 20, 0); side.lookAt(0, 0, 0); side.updateProjectionMatrix();
    const was = all.map(s => s.o.visible); all.forEach(s => s.o.visible = s === (whole && S === A ? E : S)); develop(small, q.left, Hh - q.bottom, q.width, q.height, [.035, .037, .043], side); all.forEach((s, i) => s.o.visible = was[i]); insetMarks($(id).querySelector('canvas'), r, hw);
  }
  if (tick++ % 6 === 0) { if (run || view === 'sandbox') { story(); keys(); chart(); const o = science(); const o2 = run2 && science(run2); [[A, o], [B, o2]].forEach(([S, q]) => q?.sR.forEach((a, i) => { if (i < 24) S.u.uProf.value[i] = a; })); drawArrows(o); profileChart(o, o2); mapChart(); if (view === 'sandbox') rubric(); } }
}

// ---------- Galaxy lab: one question, one change, three runs of each setting ----------
const ASKS = {
  bulge: { q: 'Can a dense centre stop a bar?', x: 'Bulge mass', why: 'A heavy, compact bulge may stop ripples from crossing the centre, so the bar grows late or not at all.', s: [['std', 'None'], ['b10', '10%'], ['b25', '25%'], ['b50', '50%']] },
  hot: { q: 'Does a hot disk resist a bar?', x: 'Random motion, Toomre Q', why: 'Stars that move at random drift out of a ripple before it can grow.', s: [['std', 'Q 1.3'], ['q18', 'Q 1.8'], ['q24', 'Q 2.4']] },
  spin: { q: 'Does a spinning halo change the bar?', x: 'Halo', why: 'A bar hands spin to the halo. A halo that already spins with the disk may take up less of it.', s: [['std', 'No spin'], ['spin', 'Spinning']] } };
const MEAS = { A2: ['Bar strength at the end', 2, ''], start: ['Steady bar from', 2, 'billion years'], om: ['Turning rate at the end', 0, 'km/s per kpc'], bend: ['Biggest bend', 3, 'kpc'], zrms: ['Thickness at the end', 2, 'kpc'], spin: ['Spin lost by the stars', 0, '%'] };
const GUESS = ['A stronger bar', 'About the same', 'A weaker bar', 'No bar']; let LAB = null, labQ = 'bulge', labS = '', labG = '', labShow = false, labM = 'A2';
async function labOpen() { if (!LAB) { try { const r = await fetch('data/lab.json'); if (!r.ok) throw Error(r.status); LAB = await r.json(); } catch (e) { console.error(e); } } labDraw(); }
const labName = k => ASKS[labQ].s.find(a => a[0] === k)[1];
function span(k, m) { const [, d, u] = MEAS[m], a = (LAB.runs[k] ?? []).map(r => r[m]), b = a.filter(v => v !== null).sort((p, q) => p - q); if (!a.length) return '…'; if (!b.length) return m === 'start' ? 'No steady bar' : 'No bar'; const lo = b[0].toFixed(d), hi = b.at(-1).toFixed(d); return (lo === hi ? lo : `${lo} to ${hi}`) + (u === '%' ? '%' : '') + (b.length < a.length ? ` (${b.length} of ${a.length} runs)` : ''); }
/** every run as one dot, setting by setting: the spread between equal runs is the part that is chance */
function labChart() {
  const A = ASKS[labQ], [n, d, u] = MEAS[labM], W = 268, H = 168, l = 42, b = H - 26, P = A.s.map(([k, t]) => [t, (LAB.runs[k] ?? []).map(r => r[labM]), k]), all_ = P.flatMap(p => p[1]).filter(v => v !== null), top = Math.max(...all_, 1e-6) * 1.15, st = [.005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20].find(s => top / s <= 4.5) ?? 50, Y = v => b - v / top * (b - 12), X = i => l + (i + .5) * (W - l - 6) / P.length; let s = '';
  for (let v = 0; v <= top; v += st) s += `<path d="M${l} ${Y(v)}H${W}" stroke="#ffffff1c"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(3)}</text>`;
  P.forEach(([t, v, k], i) => { s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${t}</text>`; v.forEach((y, j) => { s += y === null ? `<text x="${X(i) + (j - 1) * 14}" y="${b - 4}" text-anchor="middle">×</text>` : `<circle cx="${X(i) + (j - 1) * 9}" cy="${Y(y)}" r="5" fill="${k === labS ? '#e69f00' : k === 'std' ? '#e8e9ec' : '#7d828c'}"/>`; }); });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${n} for each setting, one dot per run">${s}<path d="M${l} 8V${b}H${W}" fill="none" stroke="#ffffff80"/></svg><p class="note">${n}${u ? ', ' + u : ''}. One dot is one run. × means no steady bar.</p>`;
}
function labDraw() {
  const A = ASKS[labQ]; if (!LAB) { $('lab').innerHTML = '<p class="note">The measurements did not load.</p>'; return; }
  const ready = labS && labG, rows = Object.keys(MEAS).map(m => `<tr><th scope="row">${MEAS[m][0]}${MEAS[m][2] && MEAS[m][2] !== '%' ? `<br><small>${MEAS[m][2]}</small>` : ''}</th><td>${span('std', m)}</td><td>${span(labS || 'std', m)}</td></tr>`).join('');
  $('lab').innerHTML = `<div class="h"><label>1. Pick a question<select id="lq">${Object.entries(ASKS).map(([k, a]) => `<option value="${k}"${k === labQ ? ' selected' : ''}>${a.q}</option>`).join('')}</select></label><details class="tip"><summary aria-label="Why ask this?" title="Why ask this?">i</summary><div class="note">${A.why}</div></details></div>
<div role="group" aria-label="${A.x}"><p>2. Change one thing: ${A.x.toLowerCase().replace('toomre q', 'Toomre Q')}</p><div class="row">${A.s.filter(a => a[0] !== 'std').map(([k, t]) => `<button data-ls="${k}" aria-pressed="${k === labS}">${t}</button>`).join('')}</div></div>
<div role="group" aria-label="Your prediction"><p>3. What do you expect, next to the standard galaxy?</p><div class="row">${GUESS.map(g => `<button data-lg="${g}" aria-pressed="${g === labG}">${g}</button>`).join('')}</div></div>
${!ready ? '<p class="note">Pick a setting and a prediction first. Then watch both galaxies and look at the measurements.</p>' : !labShow ? '<button id="lshow" class="go">4. Show the measurements</button>' : `<div><p>4. Measurements, lowest to highest of three runs</p><table><tr><th></th><th>Standard</th><th>${labName(labS)}</th></tr>${rows}</table></div>
<label>Chart<select id="lm">${Object.entries(MEAS).map(([k, m]) => `<option value="${k}"${k === labM ? ' selected' : ''}>${m[0]}</option>`).join('')}</select></label>${labChart()}
<label>5. Your conclusion<textarea id="lc" rows="3" placeholder="You expected: ${labG.toLowerCase()}. What do the three runs say?"></textarea></label><p class="note">If the two ranges overlap, three runs are not enough to tell the settings apart.</p><button id="lsave">Save lab report</button>`}`;
}
function labSave() { const r = k => LAB.runs[k].map(a => [labName(k), a.seed, a.start ?? 'none', a.A2, a.om ?? '', a.bend, a.zrms, a.spin, a.drift].join()).join('\n'), t = `# Galaxy lab report\n# Question: ${ASKS[labQ].q}\n# Changed: ${ASKS[labQ].x}, ${labName(labS)}\n# Prediction: ${labG}\n# Conclusion: ${$('lc').value.replace(/\s+/g, ' ')}\nsetting,seed,steady_bar_from_Gyr,A2_inside_6kpc_last_0.5_Gyr,turning_km_s_kpc,biggest_bend_kpc,thickness_kpc,spin_lost_percent,energy_drift_percent\n${r('std')}\n${r(labS)}\n`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = `galaxy-lab-${labS}.csv`; a.click(); }
$('lab').onchange = e => { if (e.target.id === 'lq') { labQ = e.target.value; labS = labG = ''; labShow = false; labDraw(); compare(''); } if (e.target.id === 'lm') { const c = $('lc').value; labM = e.target.value; labDraw(); $('lc').value = c; } };
$('lab').onclick = e => { const b = e.target.closest('button'); if (!b) return; const { ls, lg } = b.dataset, sel = ls ? `[data-ls="${ls}"]` : lg ? `[data-lg="${lg}"]` : ''; if (b.id === 'lsave') return labSave(); if (ls) { labS = ls; labShow = false; now = 0; compare('lab_' + ls); } if (lg) { labG = lg; } if (b.id === 'lshow') labShow = true; const c = $('lc')?.value; labDraw(); if (c && $('lc')) $('lc').value = c; (sel ? $('lab').querySelector(sel) : $('lm'))?.focus(); };

// ---------- sandbox checks: what published rules expect, what happened, and how exact the run is ----------
let turn = [], rubric_ = '';
/** the bar's turning rate over the last 0.2 billion years, km/s per kpc */
function turning() { if (turn.length < 30) return null; let a = 0; for (let i = 1; i < turn.length; i++) { const d = turn[i][1] - turn[i - 1][1]; a += d - Math.PI * Math.round(d / Math.PI); } return a / (turn.at(-1)[0] - turn[0][0]) * .9778; }
/** when the strength passed 0.2 for good, or null */
function started() { const i = hist.A2.findLastIndex(a => a < .75 * BAR), k = hist.A2.findIndex((a, j) => j > i && a > BAR); return k >= 0 && hist.t.at(-1) - hist.t[k] > .25 ? hist.t[k] : null; }
const RULES = r => [
  ['Random motion, Toomre Q', r.Q.toFixed(2), 'below about 2', r.Q < 2, 'https://arxiv.org/abs/2110.05615', 'Sellwood & Masters 2022'],
  ['Ripple growth, X', r.X.toFixed(1), 'below about 3', r.X < 3, 'https://arxiv.org/abs/2110.05615', 'Toomre 1981, in Sellwood & Masters 2022'],
  ['Disk weight, ε', r.eps.toFixed(2), 'below 1.1', r.eps < 1.1, 'https://doi.org/10.1093/mnras/199.4.1069', 'Efstathiou and others 1982']];
function rubric() {
  const L_ = live; if (!L_?.rules) { if (rubric_) { rubric_ = ''; $('rub').innerHTML = ''; } return; } const R = RULES(L_.rules), yes = R.filter(a => a[3]).length, b = started(), w = b !== null ? turning() : null, rc = w > 0 ? corotation(L_.sci, w) : null, D = L_.drift, old = L_.t >= 1.5, say = yes === 3 ? 'All three rules expect a bar.' : yes === 0 ? 'None of the three rules expects a bar.' : `${yes} of 3 rules ${yes === 1 ? 'expects' : 'expect'} a bar. ${R.filter(a => !a[3]).map(a => a[0].split(',')[0]).join(' and ')} ${yes === 2 ? 'says' : 'say'} no.`;
  const row = (a, v, n, c = '') => `<tr><th scope="row">${a}</th><td>${v}</td><td class="${c}">${n}</td></tr>`, h = `<h3>1. What published rules expect</h3><table><tr><th></th><th>Yours</th><th>Bar if</th></tr>${R.map(a => row(`${a[0]}<br><a href="${a[4]}" target="_blank" rel="noopener">${a[5]}</a>`, a[1], `${a[2]}<br><b>${a[3] ? 'Bar' : 'No bar'}</b>`)).join('')}</table><p class="note">${say}</p>
<h3>2. What happened</h3><table>${row('Steady bar', b === null ? (old ? 'None' : 'Not yet') : 'Yes', b === null ? '' : `from ${b.toFixed(2)} billion years`)}${row('Strength now', L_.A2.toFixed(2), 'above 0.2 is a bar')}${b === null ? '' : row('Turning rate', w === null ? '…' : w.toFixed(0), 'km/s per kpc') + row('Length, rough', L_.len ? L_.len.toFixed(1) : '…', 'kpc from the centre') + row('Corotation ÷ length', rc && L_.len ? (rc / L_.len).toFixed(1) : '…', '1 to 1.4 is called fast')}</table>
<p class="note">${!old ? 'Wait until 1.5 billion years before you judge.' : (yes >= 2) === (b !== null) ? 'The result fits what most of the rules expect.' : 'The result does not fit what most of the rules expect. That happens: they are rules of thumb, and here the halo and bulge cannot move.'}</p>
<h3>3. Can you trust this run?</h3><table>${row('Energy drift', D ? (D.E === null ? '…' : (100 * D.E).toFixed(2) + '%') : 'Not checked', D ? (D.E === null ? 'Checked in a moment' : D.E < .01 ? 'Good, below 1%' : 'Too large') : 'a galaxy is passing')}${row('Spin drift', D ? (D.L === null ? '…' : (100 * D.L).toFixed(3) + '%') : 'Not checked', D ? (D.L === null ? 'Checked in a moment' : D.L < .001 ? 'Good, below 0.1%' : 'Too large') : 'a galaxy is passing')}${row('One dot weighs', (5e10 / L_.n / 1e6).toFixed(1), 'million Suns, so chance clumps are strong')}${row('Seed', seed, 'repeat it, or try others')}</table>
<p class="note">One run is not a result. Keep the settings, change the seed at least three times, and report the range. The disk is flat, so nothing here can buckle.</p>`;
  if (h !== rubric_) { rubric_ = h; $('rub').innerHTML = h; }
}
function saveSandbox() { if (!live?.rules || !hist.t.length) return; const r = live.rules, D = live.drift?.E == null ? null : live.drift, a = document.createElement('a'), b = started(); a.href = URL.createObjectURL(new Blob([`# settings: ${built}, seed ${seed}\n# at the start: Toomre Q ${r.Q.toFixed(3)}, X ${r.X.toFixed(2)}, epsilon ${r.eps.toFixed(3)}, Fb/Ftot ${r.Fb.toFixed(3)}\n# steady bar from: ${b === null ? 'none' : b.toFixed(3) + ' Gyr'}\n# drift: ${D ? `energy ${(100 * D.E).toFixed(3)}%, spin ${(100 * D.L).toFixed(4)}%` : 'not checked'}\ntime_Gyr,bar_strength_strongest_ring\n` + hist.t.map((t, i) => t.toFixed(4) + ',' + hist.A2[i].toFixed(4)).join('\n')], { type: 'text/csv' })); a.download = `sandbox-seed-${seed}.csv`; a.click(); }

// ---------- live sandbox ----------
let worker = null; const val = () => ({ Q: +$('iQ').value, bulge: +$('iB').value, vh: +$('iV').value, N: +$('iN').value });
let seed = 0;
function build() {
  const o = val(); if (hist.t.length > 5) ghost = { ...hist, name: built }; built = `Q ${o.Q.toFixed(1)}, bulge ${Math.round(o.bulge * 100)}%, halo ${Math.round(o.vh * 268)} km/s, ${o.N.toLocaleString('en')} stars`; $('dirty').hidden = true; $('oldnote').hidden = !ghost; if (ghost) $('oldnote').textContent = `Dotted: your last build (${ghost.name}).`; hist = { t: [], A2: [] }; turn = []; live = null; comp.visible = false; $('load').hidden = false; $('prog').removeAttribute('value'); $('loadt').textContent = 'Placing ' + o.N.toLocaleString('en') + ' stars and letting them settle';
  if (worker) worker.terminate(); const me = worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  let z = null, prev = null;
  me.onerror = () => { $('loadt').textContent = 'The live engine could not start in this browser.'; };
  me.onmessage = ({ data: d }) => {
    if (me !== worker || view !== 'sandbox') return; if (d.wait) { $('prog').value = d.wait; return; } const n = d.pos.length / 2;
    const p = new Float32Array(n * 4); if (d.first) { z = Float32Array.from({ length: n }, () => { const u = Math.random() * 1.96 - .98; return .25 * Math.atanh(u); }); const born = new Float32Array(n); for (let i = 0; i < n; i++) born[i] = KPC * Math.hypot(d.pos[2 * i], d.pos[2 * i + 1]); A.size(n, born, Float32Array); A.o.scale.setScalar(1); A.u.uSmooth.value = 0; A.o.visible = true; $('load').hidden = true; me.postMessage({ run: playing }); }
    for (let i = 0; i < n; i++) { p[4 * i] = KPC * d.pos[2 * i]; p[4 * i + 1] = KPC * d.pos[2 * i + 1]; p[4 * i + 2] = z[i]; }
    A.set([prev ?? p, prev ?? p, p, p], 's' + seq++); prev = p;
    const t = performance.now(), g = live ? Math.min(t - live.at, 500) : 60; live = { ...d.bar, n, sci: d.sci, rules: d.rules, drift: d.drift, len: d.len, Q: d.Q, fly: d.fly, at: t, gap: live ? live.gap * .8 + g * .2 : 60, rate: live ? (live.rate * .9 + .1 * (d.bar.t - live.t) * 1e6 / Math.max(g, 1)) : 0 }; comp.visible = !!d.fly;
    if (d.bar.t >= 0) { hist.t.push(d.bar.t); hist.A2.push(d.bar.A2); turn.push([d.bar.t, d.bar.phase]); if (turn.length > 90) turn.shift(); if (hist.t.length > 4000) { hist.t = hist.t.filter((_, i) => i % 2); hist.A2 = hist.A2.filter((_, i) => i % 2); } }
    if (d.first) $('crit').textContent = d.Fb < .005 ? 'No bulge. The halo and the random motion decide whether a bar can grow.' : `Bulge share of the inward pull at one disk length: ${d.Fb.toFixed(2)}. A bigger bulge usually makes the bar come later.`;
  };
  { const k = Math.floor(+$('iS').value); seed = k >= 1 && k <= 999999999 ? k : 1 + Math.random() * 999999998 | 0; $('oS').textContent = seed; } rubric_ = ''; me.postMessage({ new: { ...o, seed }, speed: 2 });
}
function labels() { const o = val(); $('oQ').textContent = o.Q.toFixed(1); $('oB').textContent = Math.round(o.bulge * 100) + '%'; $('oV').textContent = Math.round(o.vh * 268) + ' km/s'; $('oN').textContent = o.N.toLocaleString('en'); }

// ---------- controls ----------
function setPlay(p) { playing = p; if (p && whole) endWhole(); $('play').textContent = p ? 'Pause' : 'Play'; if (view === 'sandbox') worker?.postMessage({ run: p }); }
const scrubTo = () => { $('scrub').value = now / END(); $('scrub').setAttribute('aria-valuetext', now.toFixed(2) + ' billion years'); };
/** second run for the side-by-side view; '' switches it off */
async function compare(v) {
  if (waiting) { waiting = false; $('load').hidden = true; setPlay(resume); }      // the last choice was still loading, or failed
  const sel = $('vs'); vs = VIEWS[v]?.file && v !== 'gadget' && v !== view && view !== 'gadget' && view !== 'sandbox' && VIEWS[v].set === VIEWS[view].set ? v : ''; run2 = null; B.o.visible = false; endWhole(); const mine = ++vsSeq, was = playing; let r = null; document.body.classList.remove('cmp'); $('inset2').hidden = $('diff').hidden = true;
  if (vs) { waiting = true; resume = was; setPlay(false); $('load').hidden = false; busy(true); try { r = await load(VIEWS[vs]); } catch (e) { fail(e, () => compare(v)); return; } if (mine !== vsSeq || !run) return; waiting = false; $('load').hidden = true; fill(B, r); run2 = r; detail(); $('diff').textContent = differs(run, r); setPlay(was); }
  sel.value = vs; document.body.classList.toggle('cmp', !!vs); wholeLabel(); $('inset2').hidden = !vs; $('diff').hidden = !vs; now = Math.min(now, END()); scrubTo(); if (vs) { $('insetlabel').textContent = nm(view) + ', from the side'; $('insetlabel2').textContent = nm(vs) + ', from the side'; } else $('insetlabel').textContent = 'Side view'; if (run) manyLabel(); stretchLabel(); keys(); chart();
}
let bent = false, vsSeq = 0, waiting = false, resume = false; const busy = on => { $('prog').hidden = !on; $('retry').hidden = on; }, fail = (e, again) => { console.error(e); $('loadt').textContent = 'The data did not load. Check your connection. (' + e.message + ')'; busy(false); $('retry').onclick = again; };
const stretchLabel = () => { for (const e of document.querySelectorAll('.side em')) { e.textContent = stretch > 1 ? 'Height shown 3× taller, so the bend is easier to see' : 'Real shape'; e.className = stretch > 1 ? 'on' : ''; } };
async function go(v, state = {}) {
  if (!VIEWS[v] || VIEWS[v].extra) v = 'real'; if (v === view && !state.force) return; if (bent && v !== view) { bent = false; if (!state.force) { hold_(false); stretch = 1; look('tilt'); } } compare('');      // "Show me the bend" is for one view only
  view = v; run = null; live = null; all.forEach(s => s.o.visible = false); comp.visible = false; const mine = ++seq;
  if (location.hash.slice(1).split('?')[0] !== v) history.replaceState(null, '', '#' + v);
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === (VIEWS[v].sub ?? v) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); $('navsel').value = VIEWS[v].sub ?? v; document.title = VIEWS[v].name + ' · Galactic bar simulator';
  const sb = v === 'sandbox'; document.body.classList.toggle('gad', v === 'gadget'); for (const b of $('tabs').querySelectorAll('[data-tab=sand],[data-tab=test]')) b.hidden = !sb; const lb = v === 'lab'; $('tabs').querySelector('[data-tab=lab]').hidden = !lb; if (lb) labOpen(); if (sb || lb || !$('sand').hidden || !$('test').hidden || !$('lab').hidden) tab(sb ? 'sand' : lb ? 'lab' : 'look'); stretchLabel(); more(document.body.classList.contains('ctl')); $('inset').hidden = sb; $('scrub').hidden = $('rate').hidden = $('pn').hidden = sb; document.body.classList.toggle('sb', sb); document.body.classList.toggle('lab', lb); note(); key(); if (sb && $('col').value === '1') { $('col').value = '4'; key(); } $('col').querySelector('[value="1"]').disabled = sb;
  if (!sb) { worker?.terminate(); worker = null; }
  $('load').hidden = false; busy(true); $('st').textContent = ''; $('sp').textContent = ''; $('ss').textContent = ''; $('keys').textContent = '';
  if (sb) { compareList(); story(); setPlay(!still || playing); build(); return; }
  try {
    const r = await load(VIEWS[v]); if (view !== v || seq !== mine) return; run = r; now = Math.min(state.t ?? 0, r.end); scrubTo(); compareList(); const ns = r.stars - (r.dm || 0);
    fill(A, r);
    if (r.dm) { DA.size(r.dm, r.born.slice(ns), Int16Array); DA.u.uSmooth.value = 1; DA.o.visible = true; }
    all.forEach(s => s.o.scale.setScalar(.01)); $('load').hidden = true; setPlay(!still && state.t === undefined); if (state.vs ?? VIEWS[v].duo) compare(state.vs ?? VIEWS[v].duo); else { compare(''); detail(); }
  } catch (e) { if (view === v) fail(e, () => go(v, { ...state, force: true })); }
}
$('nav').innerHTML = Object.entries(VIEWS).filter(([, v]) => !v.extra && !v.sub && !v.own).map(([k, v]) => `<button data-v="${k}">${v.name}</button>`).join('');
{ const o = Object.entries(VIEWS).filter(([, v]) => !v.extra && !v.sub && !v.own); $('navsel').innerHTML = o.map(([k, v], i) => `<option value="${k}">${v.name} (view ${i + 1} of ${o.length})</option>`).join('') + `<option value="gadget" hidden>${VIEWS.gadget.name}</option>`; $('navsel').onchange = e => go(e.target.value); }
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.v); }; addEventListener('hashchange', () => fromLink());
$('play').onclick = () => { if (run && !playing && now >= END()) now = 0; setPlay(!playing); };
$('rate').onclick = () => { const r = [.5, 1, 2, 4]; rate = r[(r.indexOf(rate) + 1) % 4]; $('rate').textContent = 'Speed ' + (rate === .5 ? '½' : rate) + '×'; $('rate').setAttribute('aria-label', 'Playback speed, ' + rate + '×'); };
$('allb').onclick = showWhole; $('scrub').oninput = e => { if (run) { endWhole(); now = e.target.value * END(); setPlay(false); scrubTo(); } };
$('chart').onpointerdown = e => { if (!run) return; endWhole(); const m = ev => { const r = $('chart').getBoundingClientRect(); now = Math.min(Math.max((ev.clientX - r.left - gutL) / (r.width - gutL - gutR), 0), 1) * END(); scrubTo(); setPlay(false); }; m(e); $('chart').setPointerCapture(e.pointerId); $('chart').onpointermove = m; $('chart').onpointerup = () => $('chart').onpointermove = null; };
$('dock').onclick = e => { const { cam: k, zoom: z } = e.target.dataset; if (k) look(k); if (z) { moved(); cam.position.sub(orbit.target).multiplyScalar(+z).clampLength(orbit.minDistance, orbit.maxDistance).add(orbit.target); } }; $('reset').onclick = () => { look('tilt'); stretch = 1; stretchLabel(); if (bent) { bent = false; hold_(false); } }; $('endcmp').onclick = () => { compare(''); $('reset').focus(); };
orbit.addEventListener('start', moved);
const hold_ = on => { follow = on; $('follow').setAttribute('aria-pressed', on); $('fnote').hidden = !on; }; $('follow').onclick = () => hold_(!follow); $('nextb').onclick = e => go(e.target.dataset.v);
$('bendb').onclick = () => { if (!run) return; setPlay(false); now = run.buckAt; scrubTo(); hold_(true); stretch = 3; stretchLabel(); look('edge'); bent = true; };
$('sand').oninput = () => { labels(); const o = val(); $('dirty').hidden = built === `Q ${o.Q.toFixed(1)}, bulge ${Math.round(o.bulge * 100)}%, halo ${Math.round(o.vh * 268)} km/s, ${o.N.toLocaleString('en')} stars`; }; $('sand').onsubmit = e => { e.preventDefault(); setPlay(true); build(); }; $('fly').onclick = () => { if (live) { worker?.postMessage({ fly: 1 }); setPlay(true); $('fly').textContent = 'It arrives in a few seconds'; setTimeout(() => $('fly').textContent = 'Send another galaxy past', 5000); } };
const more = o => { document.body.classList.toggle('ctl', o); $('more').setAttribute('aria-expanded', o); $('more').textContent = phone.matches ? view === 'sandbox' ? 'Build' : 'Controls' : o ? 'Hide controls' : view === 'sandbox' ? 'Build a galaxy' : 'Controls'; if (o) part('info', false); };
/** phones: each toggle shows or hides one part. Info and Controls take turns. */
const part = (k, on) => { document.body.classList.toggle('m-' + k, on); const b = document.querySelector(`[data-m=${k}]`); b.setAttribute('aria-pressed', on); };
$('mbar').onclick = e => { const k = e.target.dataset.m; if (!k) return; const on = document.body.classList.contains('ctl') || !document.body.classList.contains('m-' + k); more(false); part(k, on); if (on && k !== 'chart') part(k === 'info' ? 'side' : 'info', false); }; part('chart', true);
phone.onchange = () => { const o = document.body.classList.contains('ctl'); more(o); if (phone.matches && !$('phys').hidden | !$('maps').hidden | !$('test').hidden) tab(view === 'sandbox' ? 'sand' : view === 'lab' ? 'lab' : 'look'); };
const details = o => { document.body.classList.toggle('det', o); $('det').setAttribute('aria-expanded', o); };
$('more').onclick = () => more(!document.body.classList.contains('ctl')); $('det').onclick = () => details(!document.body.classList.contains('det'));
for (const [q, f] of [['(max-width:900px),(max-height:520px)', more], ['all', details]]) { const m = matchMedia(q), set = () => f(!m.matches); m.onchange = set; set(); }      // small screens start with the panels closed
/** full view: the whole screen where the browser allows it, otherwise the whole window. The camera stays as it is. */
let back = null; const calm = () => hold = performance.now() + 1500;
function full(on) {
  if (on === isFull) return; isFull = on; calm(); if (on) back = document.activeElement; document.body.classList.toggle('full', on); $('full').textContent = on ? 'Exit full view' : 'Full view'; panes();
  if (on) { $('full').focus(); try { document.documentElement.requestFullscreen?.()?.catch(() => {}); } catch {} }
  else { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); (back && back !== document.body && back.getClientRects().length ? back : $('full')).focus(); mapKey = ''; }
}
$('full').onclick = () => full(!isFull); document.addEventListener('fullscreenchange', () => { calm(); if (!document.fullscreenElement) full(false); else if (!isFull) document.exitFullscreen().catch(() => {}); });
addEventListener('keydown', e => {
  if ($('paper').open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (e.key === 'Escape' && isFull) full(false);
  else if (e.key.toLowerCase() === 'f' && e.target.type !== 'text' && !/SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); full(!isFull); }
});
/* laptop boxes: move by the title, resize by the corner, close, bring back from Panels. The layout is remembered on this computer. */
const BOX = { info: 'story', ctl: 'viewbox', side: 'sides', charts: 'figbox' }, KEEP = 'bar-sim-layout', css = document.body.classList;
let lay = {}; try { const o = JSON.parse(localStorage.getItem(KEEP)); for (const k in BOX) { const p = o?.[k]; if (p && typeof p === 'object') lay[k] = { off: !!p.off, ...([p.x, p.y, p.w, p.h].every(Number.isFinite) && { x: p.x, y: p.y, w: p.w, h: p.h }) }; } } catch {}
const keepLay = () => { try { localStorage.setItem(KEEP, JSON.stringify(lay)); } catch {} };
/** put every box where the saved layout says, always inside the window */
function arrange() {
  for (const k in BOX) {
    const e = $(BOX[k]), p = lay[k] ?? {}, fl = p.x !== undefined; e.classList.toggle('fl', fl);
    if (fl) { const w = Math.min(Math.max(p.w, 200), innerWidth - 16), h = Math.min(Math.max(p.h, 90), innerHeight - 16), x = Math.min(Math.max(p.x, 0), innerWidth - w), y = Math.min(Math.max(p.y, 0), innerHeight - 60); for (const [n, v] of [['x', x], ['y', y], ['w', w], ['h', h]]) e.style.setProperty('--' + n, Math.round(v) + 'px'); }
    css.toggle('x-' + k, !!p.off); css.toggle('out-' + k, !!p.off || fl);
  }
  if (wide.matches && css.contains('ctl') === !!lay.ctl?.off) more(!lay.ctl?.off);
}
const show = (k, on) => { (lay[k] ??= {}).off = !on; arrange(); keepLay(); };
const loose = k => { const e = $(BOX[k]), p = lay[k] ??= {}; if (p.x === undefined) { const r = e.getBoundingClientRect(); Object.assign(p, { x: r.left, y: r.top, w: r.width, h: r.height }); } return p; };
const front = k => { for (const j in BOX) $(BOX[j]).classList.toggle('top', j === k); };
for (const g of document.querySelectorAll('.grip')) {
  const k = g.dataset.g, mv = g.querySelector('.mv'), e = $(BOX[k]);
  e.addEventListener('pointerdown', () => front(k));
  mv.onpointerdown = d => {
    if (d.button) return; const r = e.getBoundingClientRect(), dx = d.clientX - r.left, dy = d.clientY - r.top; let on = false; mv.setPointerCapture(d.pointerId);
    mv.onpointermove = m => { if (!on && Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) < 5) return; on = true; const p = loose(k); p.x = Math.min(Math.max(m.clientX - dx, 0), innerWidth - p.w); p.y = Math.min(Math.max(m.clientY - dy, 0), innerHeight - 60); arrange(); };
    mv.onpointerup = mv.onpointercancel = () => { mv.onpointermove = null; if (on) keepLay(); };
  };
  mv.ondblclick = () => { lay[k] = {}; arrange(); keepLay(); };
  mv.onkeydown = q => { const s = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[q.key]; if (!s) return; q.preventDefault(); const p = loose(k); p.x = Math.min(Math.max(p.x + s[0], 0), innerWidth - p.w); p.y = Math.min(Math.max(p.y + s[1], 0), innerHeight - 60); arrange(); keepLay(); };
  g.querySelector('.x').onclick = () => { show(k, false); $('panels').focus(); };
  new ResizeObserver(() => { const p = lay[k]; if (!wide.matches || p?.x === undefined || p.off || isFull || !e.offsetWidth) return; if (Math.abs(p.w - e.offsetWidth) > 1 || k !== 'side' && Math.abs(p.h - e.offsetHeight) > 1) { if (!e.style.width && !e.style.height) return; p.w = e.offsetWidth; p.h = e.offsetHeight; e.style.width = e.style.height = ''; arrange(); keepLay(); } }).observe(e);
}
$('figi').onclick = () => { const o = $('fighelp').hidden; $('fighelp').hidden = !o; $('figi').setAttribute('aria-expanded', o); if (o) $('fighelp').focus(); };
const menu = o => { $('pmenu').hidden = !o; $('panels').setAttribute('aria-expanded', o); if (o) for (const c of $('pmenu').querySelectorAll('input')) { c.checked = !lay[c.dataset.c]?.off; c.disabled = c.dataset.c === 'info' && css.contains('cmp') || c.dataset.c === 'side' && view === 'sandbox'; } };
$('panels').onclick = () => menu($('pmenu').hidden); $('pmenu').onchange = e => show(e.target.dataset.c, e.target.checked); $('relay').onclick = () => { lay = {}; arrange(); keepLay(); menu(true); };
addEventListener('pointerdown', e => { if (!$('pmenu').hidden && !e.target.closest('#pmenu,#panels')) menu(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && !$('pmenu').hidden) { menu(false); $('panels').focus(); } });
addEventListener('resize', arrange); wide.addEventListener('change', arrange); arrange();
$('sci').onclick = () => $('paper').showModal(); { const f = $('film'), m = f.querySelector('video'); let was = false; const open = () => { $('paper').close(); was = playing; setPlay(false); f.showModal(); m.play().catch(() => {}); };      // the galaxy waits while the video plays
  $('vid').onclick = $('vid2').onclick = open; $('filmx').onclick = () => f.close(); f.onclick = e => { if (e.target === f) f.close(); }; f.onclose = () => { m.pause(); if (was) setPlay(true); }; }
$('close').onclick = () => $('paper').close(); $('ownb').onclick = () => { $('paper').close(); go('gadget'); }; $('paper').onclick = e => { if (e.target === $('paper')) $('paper').close(); };
addEventListener('keydown', e => { if (e.code === 'Space' && !/BUTTON|INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); $('play').click(); } });
document.addEventListener('visibilitychange', () => { if (view === 'sandbox') worker?.postMessage({ run: !document.hidden && playing }); });
const bar_ = c => `<i class="ramp" style="background:linear-gradient(90deg,${c})"></i>`, KEY = [bar_('#ff8047,#ffd49e,#73adff') + 'Orange began near the centre, blue 13 kpc out or more. In a bar they mix.', bar_('#2699ff,#8c8c8c,#ff8026') + 'Blue is 1 kpc or more below the disk, orange 1 kpc or more above.', '', bar_('#2673ff,#9e8c99,#ff731f') + 'Spread of the in-and-out speeds at that distance (velocity dispersion): blue is 20 km/s or less, orange is 120 km/s or more.', bar_([0, .2, .4, .6, .8, 1].map(u => `rgb(${inferno(u * .98)})`).join()) + 'Dark to bright: fewer to more stars along the line of sight. Logarithmic and relative, for the stars drawn. For real units see Maps.'];
const key = () => { const c = $('col').value, E = { 0: ['Began near the centre', 'Began far out'], 1: ['Below the disk', 'Above the disk'], 4: ['Few stars', 'Many stars'] }[c], t = KEY[c].split('</i>'); $('ckey').innerHTML = t[0] + '</i>' + (E ? `<span class="ends"><span>${E[0]}</span><span>${E[1]}</span></span>` : '') + (view === 'gadget' && c !== '4' ? '<span style="color:#b98cff">Violet</span>: dark-matter particles.' : ''); $('ctext').innerHTML = t[1] + (view === 'gadget' && c === '4' ? ' Stars only: pick another colouring to see dark matter in violet.' : ''); }; $('many').onchange = e => { many = e.target.value === '1'; detail(); }; $('col').onchange = key;
const ANOTE = ['', 'Longer arrows mean a stronger pull from all the stars, the halo and any bulge.', 'The average inward pull is taken away. What is left comes from the bar and arms, drawn 3 times longer.'];
const note = () => { $('anote').textContent = ANOTE[$('arr').value]; $('anote').hidden = !$('anote').textContent; };
const tab = t => { for (const b of $('tabs').children) { const on = b.dataset.tab === t; b.setAttribute('aria-pressed', on); $(b.dataset.tab).hidden = !on; } mapKey = ''; $('viewbox').scrollTop = 0; };
$('arr').onchange = note; $('tabs').onclick = e => { const t = e.target.dataset.tab; if (t) tab(t); };
$('prof').onpointermove = $('prof').onpointerdown = e => { const r = $('prof').getBoundingClientRect(); if (timed()) { if (run && (e.type === 'pointerdown' || e.buttons)) { now = Math.min(Math.max((e.clientX - r.left - 40) / (r.width - 48), 0) * run.end, END()); scrubTo(); setPlay(false); } return; } probe = Math.min(Math.max((e.clientX - r.left - 40) / (r.width - 48) * 12, .3), 11.7); };
$('prof').onkeydown = e => { const s = { ArrowLeft: -.5, ArrowRight: .5 }[e.key]; if (s) { e.preventDefault(); if (timed()) { if (run) { now = Math.min(Math.max(now + s * run.end / 50, 0), END()); scrubTo(); setPlay(false); } return; } probe = Math.min(Math.max(probe + s, .3), 11.7); } };
$('gl').onkeydown = e => { const a = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1], '+': [0, 0, .9], '=': [0, 0, .9], '-': [0, 0, 1.1] }[e.key]; if (!a) return; e.preventDefault(); moved(); const p = cam.position.clone().sub(orbit.target), r = Math.min(Math.max(p.length() * (a[2] ?? 1), orbit.minDistance), orbit.maxDistance), th = Math.atan2(p.y, p.x) + a[0], ph = Math.min(Math.max(Math.acos(p.z / p.length()) + a[1], .01), Math.PI - .01); cam.position.set(r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)).add(orbit.target); };
$('vs').onchange = e => compare(e.target.value); $('pairb').onclick = () => compare(vs ? '' : VIEWS[view].pair);
function compareList() { $('altb').hidden = !VIEWS[view].alt; $('altb').textContent = VIEWS[view].go ?? ''; $('altb').onclick = () => go(VIEWS[view].alt); const ok = view !== 'gadget' && view !== 'sandbox'; $('cmpbox').hidden = !ok; $('pairb').hidden = !ok; const mt = document.querySelector('[data-tab=maps]'); mt.hidden = view === 'sandbox'; if (!ok) return; $('vs').innerHTML = '<option value="">Nothing</option>' + Object.entries(VIEWS).filter(([k, v]) => v.file && k !== 'gadget' && k !== view && v.set === VIEWS[view].set).map(([k]) => `<option value="${k}">${nm(k)}</option>`).join(''); $('pairb').textContent = VIEWS[view].set ? 'Show ' + (VIEWS[view].set === 'real' ? nm(VIEWS[view].pair).toLowerCase() : nm(VIEWS[view].pair).replace('Our', 'our')) + ' beside it' : 'Compare with the ' + VIEWS[VIEWS[view].pair].name.toLowerCase(); }
const PRESET = { cool: [1.1, 0, .5], hot: [2.4, 0, .5], bulge: [1.1, .5, .5], halo: [1.1, 0, 1.1] };
$('presets').onclick = e => { const p = PRESET[e.target.dataset.p]; if (!p) return; [$('iQ').value, $('iB').value, $('iV').value] = p; labels(); setPlay(true); build(); };
/** the address holds the view, the moment, the camera, the colour, the comparison and the side-view stretch */
$('link').onclick = async () => { const p = new URLSearchParams({ t: now.toFixed(3), cam: cam.position.toArray().map(a => a.toFixed(1)).join(), col: $('col').value, ...(vs && { vs }), ...(stretch > 1 && { tall: 1 }) }), u = location.href.split('#')[0] + '#' + view + (view === 'sandbox' ? '' : '?' + p); try { await navigator.clipboard.writeText(u); $('link').textContent = 'Link copied'; } catch { prompt('Copy this link', u); } setTimeout(() => $('link').textContent = 'Copy link to this moment', 2000); };
$('csv').onclick = () => { if (view === 'sandbox') return saveSandbox(); if (!run) return; const H = run.hist, k = Object.keys(H).filter(a => H[a].length === H.t.length), N = { t: 'time_Gyr', A2: 'bar_strength_strongest_ring', A6: 'A2_inside_6kpc', Abuck: 'bend_kpc', Atilt: 'bend_tilt_removed_kpc', sz_sr: 'sigma_z_over_sigma_R', zrms: 'thickness_kpc', om: 'bar_turning_km_s_kpc', Lz: 'disk_spin_code_units' }, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([k.map(x => N[x] ?? x).join() + '\n' + H.t.map((t, i) => k.map(x => x === 'om' && !(run.barAt !== null && t >= run.barAt && H.A2[i] > BAR) ? '' : H[x][i]).join()).join('\n')], { type: 'text/csv' })); a.download = view + '.csv'; a.click(); };
$('share').hidden = framed;       // inside another page these two are blocked by the browser
function fromLink() { const [v, q] = location.hash.slice(1).split('?'), p = new URLSearchParams(q ?? ''), s = {}, t = parseFloat(p.get('t')), c = (p.get('cam') ?? '').split(',').map(Number); if (t >= 0) s.t = t; if (VIEWS[p.get('vs')]) s.vs = p.get('vs'); if (p.get('tall')) stretch = 3; if (['0', '1', '4'].includes(p.get('col'))) { $('col').value = p.get('col'); key(); } if (c.length === 3 && c.every(Number.isFinite) && Math.hypot(...c) > 2) { cam.position.set(...c); orbit.target.set(0, 0, 0); moved(); } if (q) s.force = true; if (VIEWS[v] || !view) go(v, s); }
labels(); fit(); panes(); key(); fromLink(); requestAnimationFrame(frame);

window.simBench = (n = 20) => { const g = renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { frame(performance.now(), true); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; };   // milliseconds per full frame
/** checks the scale bars against the cameras that draw the picture: known distances are projected to pixels and compared with the bars. All lengths in pixels. */
window.simScale = () => {
  frame(performance.now(), true); const h = run2 ? focus.H : Hh, w = run2 ? focus.w : W, bar = $('scale').getBoundingClientRect().width, n = +$('scale').dataset.n, x = s3.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(n / 2), px = (c, p, q, w, h) => { const a = p.clone().project(c), b = q.clone().project(c); return Math.hypot((a.x - b.x) * w / 2, (a.y - b.y) * h / 2); };
  const o = { kpc: n, bar, projected: px(cam, x.clone().negate(), x, w, h) }, q = $(run2 && $('inset2').getClientRects().length ? 'inset2' : 'inset').querySelector('canvas').getBoundingClientRect(); if (view === 'sandbox' || !q.width) return o;
  const u = new THREE.Vector3().setFromMatrixColumn(side.matrixWorld, 0).multiplyScalar(3), s = q.width / (2 * (view === 'gadget' ? 10 : 7)), O = new THREE.Vector3(); return { ...o, side3kpc: 3 * s, side3kpcProjected: px(side, O, u, q.width, q.height), high1kpc: s * stretch, high1kpcProjected: px(side, O, new THREE.Vector3(0, 0, 1), q.width, q.height) };
};
