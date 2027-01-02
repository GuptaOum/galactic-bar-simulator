"""The settled starting galaxy of final.py, then the smaller sample that both programs start from.   Needs cupy and an NVIDIA card.
usage: EK=.0225 python start.py nobulge s8 | EK=.0225 python start.py dense s9"""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'python'))
import numpy as np
SIZE, SEED = dict(s8=[200000, 800000], s9=[200000, 800000, 100000]), dict(s8=8, s9=9)      # disk, halo, bulge

def settle(case):
    import final as L, simulate3d as S
    xp = L.xp; G = L.Gravity(); p, info, sl, x, v, m = L.build(case, G); xp.random.seed(1); DT = L.DT; n0 = int(round(S.RELAX/DT)); a = G(L.spun(x), m, x)
    for s in range(n0): t = s*DT-S.RELAX; v += .5*DT*a; x += DT*v; a = G(L.spun(x) if t+DT < 0 else x, m, x); v += .5*DT*a
    return *(L.get(q) for q in (x, v, m)), [k.indices(len(x))[1]-k.indices(len(x))[0] for _, k in sl]

def sample(x, v, m, n, name):
    N = SIZE[name]; e = np.cumsum([0]+list(n)); r = np.random.default_rng(SEED[name])
    k = np.concatenate([np.sort(r.choice(np.arange(e[i], e[i+1]), N[i], replace=False)) for i in range(len(N))])
    w = np.concatenate([np.full(N[i], m[e[i]:e[i+1]].sum(dtype='f8')/N[i], 'f4') for i in range(len(N))]); x, v = x[k], v[k]
    for q in (x, v): q -= ((q*w[:, None]).sum(0, dtype='f8')/w.sum(dtype='f8')).astype('f4')
    return x, v, w, N

if __name__ == '__main__':
    case, name = sys.argv[1:3]; x, v, m, n = sample(*settle(case), name); np.savez(f'ic_{name}.npz', x=x, v=v, m=m, n=n); print(name, 'saved', n)
