"""Galaxy lab: 200,000 stars + 800,000 halo particles, 3.5 billion years.  python lab.py OUT TEND setting_seed ...   Star paths are kept for seed 11 only."""
import os; os.environ.setdefault('EK', '.0225'); os.environ['ND'] = '200000'; os.environ['NH'] = '800000'
import sys, json, time, numpy as np, multiprocessing as mp, simulate3d as S
SET = dict(std={}, b10=dict(bulge=.10), b25=dict(bulge=.25), b50=dict(bulge=.5), q18=dict(Q=1.8), q24=dict(Q=2.4), spin=dict(spin=.5)); ND, NH = 200000, 800000
r = np.random.default_rng(1); ID, IH, IB = np.sort(r.choice(ND, 40000, replace=False)), ND+np.sort(r.choice(NH, 4000, replace=False)), None
def frame(a):
    x, v, m, t, keep = a; q, top, edge = S.measure(x[:ND], v[:ND], t); H = slice(ND, ND+NH); L = lambda k: float((m[k]*(x[k, 0]*v[k, 1]-x[k, 1]*v[k, 0])).sum(dtype='f8')); q['L_halo'] = L(H); q['L_bulge'] = L(slice(ND+NH, None))
    if not keep: return q, None
    p = lambda i, f: np.clip(np.rint(np.concatenate([x[i]*f, v[i]*8000], 1)), -32767, 32767).astype('<i2').tobytes(); nb = len(x)-ND-NH
    o = dict(disk=p(ID, 3000), halo=p(IH, 500), maps=top.tobytes()+edge.tobytes())
    if nb: o['bulge'] = p(ND+NH+np.sort(np.random.default_rng(2).choice(nb, 6000, replace=False)), 3000)
    return q, o
def run(name, out, tend, G, L, cp, pool):
    s, seed = name.split('_'); L.CASES[name] = dict(SET[s], seed=int(seed)); t0 = time.time(); p, info, sl, x, v, m = L.build(name, G); cp.random.seed(int(seed)); DT = L.DT; n0 = int(round(S.RELAX/DT)); M = cp.asnumpy(m); keep = seed == '11'; a = G(L.spun(x), m, x); hist, E, wait, F = [], [], [], {}
    def take():
        q, o = wait.pop(0).get(); hist.append(q)
        for k, b in (o or {}).items():
            if k not in F: F[k] = open(f'{out}/{name}_{k}.'+('f4' if k == 'maps' else 'i16'), 'wb')      # open once: opening again would empty the file
            F[k].write(b)
    for i in range(n0+int(round(tend/DT))+1):
        t = i*DT-S.RELAX
        if i >= n0 and (i-n0) % 24 == 0:
            wait.append(pool.apply_async(frame, ((cp.asnumpy(x), cp.asnumpy(v), M, t, keep),))); k = (i-n0)//24
            while len(wait) > 4: take()
            if k % 40 == 0: pot = cp.zeros(len(x), 'f4'); G(x, m, x, pot); E.append([t, float((m*(v*v).sum(1)).sum(dtype='f8')/2), float((m*pot).sum(dtype='f8')/2)]); print(f'{name} {time.time()-t0:.0f}s t {t*.01096:.2f} A2 {hist[-1]["A2"] if hist else 0:.3f} sz/sR {hist[-1]["sz_sr"] if hist else 0:.2f}', flush=True)
        v += .5*DT*a; x += DT*v; a = G(L.spun(x) if t+DT < 0 else x, m, x); v += .5*DT*a
    while wait: take()
    [f.close() for f in F.values()]; e = [k+u for _, k, u in E]; json.dump(dict(name=name, params=p, Fb=float(info['Fb_over_Ftot_at_Rd']) if 'Fb_over_Ftot_at_Rd' in info else None, Q=np.round(info['Q'], 3).tolist(), R=np.round(info['R'], 3).tolist(), energy=E, drift=max(abs(z/e[0]-1) for z in e), hist=hist), open(f'{out}/{name}.json', 'w')); print(f'{name} finished {time.time()-t0:.0f}s energy drift {100*max(abs(z/e[0]-1) for z in e):.3f}% thickness {hist[-1]["zrms"]:.2f} bend {max(h["Abuck"] for h in hist):.3f}', flush=True)
if __name__ == '__main__':
    out, tend = sys.argv[1], float(sys.argv[2]); os.makedirs(out, exist_ok=True); pool = mp.get_context('spawn').Pool(3)
    import final as L, cupy as cp; G = L.Gravity()
    for n in sys.argv[3:]: run(n, out, tend, G, L, cp, pool)
    print('ALL done', flush=True)
