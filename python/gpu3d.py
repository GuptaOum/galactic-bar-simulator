"""simulate3d.py with the gravity and the star motion on an NVIDIA GPU (cupy). Same starting disks, same steps, same measurements.
usage: python gpu3d.py OUT N CASE:TEND [CASE:TEND ...]      or: python gpu3d.py check"""
import sys, os, json, time, numpy as np, cupy as cp, simulate3d as S
from multiprocessing import get_context
NG, NZ, H, HZ = S.NG, S.NZ, S.H, S.HZ
OFF = [(a*NG+b)*NZ+c for a in (0, 1) for b in (0, 1) for c in (0, 1)]
class Mesh:
    def __init__(s):
        a = lambda n, h: cp.where(cp.arange(2*n) > n, cp.arange(2*n)-2*n, cp.arange(2*n))*h
        x, y, z = cp.meshgrid(a(NG, H), a(NG, H), a(NZ, HZ), indexing='ij')
        s.k = cp.fft.rfftn((-1/cp.sqrt(x*x+y*y+z*z+S.EPS**2)).astype('f4')).real.copy(); s.h = cp.array([H, H, HZ], 'f4'); s.o = cp.array([NG/2-.5, NG/2-.5, NZ/2-.5], 'f4'); s.top = cp.array([NG-3.01, NG-3.01, NZ-3.01], 'f4')
    def cells(s, p):
        g = p/s.h+s.o; ok = ((g > 2) & (g < s.top)).all(1); g[~ok] = 2; i = g.astype('i4'); f = g-i; e = 1-f
        return (i[:, 0]*NG+i[:, 1])*NZ+i[:, 2], [(f if a else e)[:, 0]*(f if b else e)[:, 1]*(f if c else e)[:, 2]*ok for a in (0, 1) for b in (0, 1) for c in (0, 1)], ok
    def force(s, src, p, m):
        k, w, ok = s.cells(src); rho = cp.zeros(NG*NG*NZ, 'f8')
        for o, a in zip(OFF, w): rho += cp.bincount(k+o, a, NG*NG*NZ)
        phi = cp.fft.irfftn(cp.fft.rfftn((rho*m).astype('f4').reshape(NG, NG, NZ), (2*NG, 2*NG, 2*NZ))*s.k, (2*NG, 2*NG, 2*NZ))[:NG, :NG, :NZ].astype('f4')
        if p is not src: k, w, ok = s.cells(p)
        out = cp.empty((len(p), 3), 'f4')
        for j, h in enumerate((H, H, HZ)):
            g = ((cp.roll(phi, -2, j)-cp.roll(phi, 2, j))-8*(cp.roll(phi, -1, j)-cp.roll(phi, 1, j))).ravel()*(1/(12*h)); out[:, j] = sum(g[k+o]*a for o, a in zip(OFF, w))
        far = -p/((p*p).sum(1)+.25)[:, None]**1.5
        return cp.where(ok[:, None], out, far).astype('f4')
def spin(p):
    a = cp.random.uniform(0, 2*np.pi, len(p)); r = cp.hypot(p[:, 0], p[:, 1]); return cp.stack([r*cp.cos(a), r*cp.sin(a), p[:, 2]], 1).astype('f4')
def one(x): return S.measure(*x)
def run(case, out, N, tend, pool):
    p = {**S.BASE, **S.CASES[case]}; pos, vel, m, info = S.setup(S.Mesh(), N, p); info.update(NG=NG, NZ=NZ, H=H, HZ=HZ, EPS=S.EPS, DT=S.DT, SUB=S.SUB, gpu=True)
    show = np.random.default_rng(1).choice(N, 30000, replace=False); M = Mesh(); pos, vel = cp.asarray(pos), cp.asarray(vel); cp.random.seed(p['seed']); h, DT = S.DT/S.SUB, S.DT
    steps = int(round((tend+S.RELAX)/DT)); jobs = []; raw = open(f'{out}/{case}.i16', 'wb'); t0 = time.time(); acc = lambda settle: M.force(spin(pos) if settle else pos, pos, m); fixed = lambda: (S.halo((pos**2).sum(1), p)[:, None]*pos).astype('f4'); a = acc(True)
    for s in range(steps+1):
        t = s*DT-S.RELAX
        if s % S.SAVE == 0 and t >= -1e-6:
            P, V = cp.asnumpy(pos), cp.asnumpy(vel); jobs.append(pool.apply_async(one, ((P, V, t),)))
            np.clip(np.round(np.concatenate([P[show]*3000, V[show]*8000], 1)), -32767, 32767).astype('<i2').tofile(raw)
            if len(jobs) > 40: jobs[-40].wait()          # do not queue up too much memory
        vel += .5*DT*a; g = fixed()
        for _ in range(S.SUB): vel -= .5*h*g; pos += h*vel; g = fixed(); vel -= .5*h*g
        a = acc(t+DT < 0); vel += .5*DT*a
    raw.close(); R = [j.get() for j in jobs]
    with open(f'{out}/{case}.f4', 'wb') as f:
        for _, A, B in R: A.tofile(f); B.tofile(f)
    hist = [r[0] for r in R]; json.dump(dict(case=case, params=p, N=N, info=info, hist=hist), open(f'{out}/{case}.json', 'w'))
    print(case, 'done', '%.0fs' % (time.time()-t0), 'A2 %.3f' % hist[-1]['A2'], 'bend max %.3f' % max(x['Abuck'] for x in hist), 'spin change %.1e' % (hist[-1]['Lz']/hist[0]['Lz']-1), flush=True)
if __name__ == '__main__':
    if sys.argv[1] == 'check':
        p = {**S.BASE, **S.CASES['bulge']}; C = S.Mesh(); pos, vel, m, _ = S.setup(C, 200000, p); x = C.force(pos, pos, m); G = Mesh(); q = cp.asarray(pos); y = cp.asnumpy(G.force(q, q, m))
        e = np.linalg.norm(x-y, axis=1)/np.linalg.norm(x, axis=1); print('GPU against CPU gravity: median difference %.1e, largest %.1e' % (np.median(e), e.max())); t = time.time()
        for _ in range(50): G.force(q, q, m)
        cp.cuda.Device().synchronize(); print('one gravity step %.4f s' % ((time.time()-t)/50))
    else:
        os.makedirs(sys.argv[1], exist_ok=True)
        with get_context('spawn').Pool(3) as pool:
            for x in sys.argv[3:]: c, t = x.split(':'); run(c, sys.argv[1], int(sys.argv[2]), float(t), pool)
