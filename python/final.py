"""Realistic isolated galaxy: exponential disk + Hernquist halo (10 disk masses) + bulge, every part made of particles.
Units as in simulate3d.py (3 kpc, 5e10 Msun, 10.96 Myr, 268 km/s). Gravity: three nested meshes, 75 pc cells and softening near the disk.
usage: python real.py check | python real.py OUT TEND CASE ..."""
import sys, os, json, time, numpy as np, simulate3d as S
from scipy.special import erf
try: import cupy as xp; GPU = True
except ImportError: import numpy as xp; GPU = False
if GPU: FFT = xp.fft; get = xp.asnumpy; KW = {}
else: import scipy.fft as FFT; get = np.asarray; KW = dict(workers=4)
env = lambda k, d: type(d)(os.environ.get(k, d))
ND, NH, DT, EPS = env('ND', 1000000), env('NH', 7652855), env('DT', .025), env('EPS', .025)
BASE = dict(Q=1.3, z0=.10, seed=7, Mh=10., ah=6., bulge=0., rb=.2, spin=0.)
CASES = dict(nobulge={}, small=dict(bulge=.1), dense=dict(bulge=.5), spin=dict(spin=.5))      # spin: share of backward halo orbits turned forward

class Level:
    def __init__(s, n, h, pad, kern):
        s.n, s.h, s.N = n, h, tuple(a+b for a, b in zip(n, pad)); ax = [np.minimum(np.arange(m), m-np.arange(m))*h for m in s.N]
        r = np.sqrt(ax[0][:, None, None]**2+ax[1][None, :, None]**2+ax[2][None, None, :]**2); s.k = FFT.rfftn(xp.asarray(kern(r).astype('f4')), **KW).real.astype('f4')
        s.o = xp.asarray([m/2-.5 for m in n], 'f4'); s.top = xp.asarray([m-3.01 for m in n], 'f4')
    def cells(s, p):
        g = p/s.h+s.o; j = xp.flatnonzero(((g > 2) & (g < s.top)).all(1)); g = g[j]; i = g.astype('i4'); f = (g-i).astype('f4'); e = 1-f; X = (e[:, 0], f[:, 0]); Y = (e[:, 1], f[:, 1]); Z = (e[:, 2], f[:, 2])
        return j, (i[:, 0]*s.n[1]+i[:, 1])*s.n[2]+i[:, 2], [((a*s.n[1]+c)*s.n[2]+d, X[a]*Y[c]*Z[d]) for a in (0, 1) for c in (0, 1) for d in (0, 1)]
    def add(s, src, m, p, out, pot):
        j, b, w = s.cells(src); M = m[j]; N = s.n[0]*s.n[1]*s.n[2]; rho = xp.zeros(N, 'f4')
        for o, a in w: rho += xp.bincount(b+o, a*M, N).astype('f4')
        F = FFT.rfftn(rho.reshape(s.n), s.N, **KW); F *= s.k; phi = FFT.irfftn(F, s.N, **KW)[:s.n[0], :s.n[1], :s.n[2]].astype('f4'); del F, rho
        if p is not src: j, b, w = s.cells(p)
        for c in range(3):
            g = ((xp.roll(phi, -2, c)-xp.roll(phi, 2, c))-8*(xp.roll(phi, -1, c)-xp.roll(phi, 1, c))).ravel()*(1/(12*s.h)); out[j, c] += sum(g[b+o]*a for o, a in w)
        if pot is not None: q = phi.ravel(); pot[j] += sum(q[b+o]*a for o, a in w)
        return j

class Gravity:
    def __init__(s, ek=env('EK', .025)):      # ek: softening put in the kernel; the mesh adds a little more, so it may be smaller than EPS
        L = lambda r, a: np.where(r > 1e-6, erf(r/a)/np.maximum(r, 1e-6), 2/(a*np.sqrt(np.pi))); A, B = 2.5, .5; c = lambda a, h: np.sqrt(a*a-2*h*h/3)      # sharing mass over cells and reading back smears by h^2/3 per axis: take that off the kernel
        s.l = [Level((128,)*3, 1., (128,)*3, lambda r: -L(r, c(A, 1.))), Level((160,)*3, .2, (32,)*3, lambda r: L(r, c(A, .2))-L(r, c(B, .2))), Level((448, 448, 112), .025, (52, 52, 56), lambda r: L(r, c(B, .025))-1/np.sqrt(r*r+ek**2))]
    def __call__(s, src, m, p, pot=None):
        out = xp.zeros((len(p), 3), 'f4'); j = s.l[0].add(src, m, p, out, pot); [l.add(src, m, p, out, pot) for l in s.l[1:]]
        if len(j) < len(p): k = xp.ones(len(p), bool); k[j] = False; r2 = (p[k]**2).sum(1); out[k] = -m.sum()*p[k]/r2[:, None]**1.5; pot is not None and pot.__setitem__(k, -m.sum()/xp.sqrt(r2))
        return out
    def force(s, src, p, m): src = xp.asarray(src); return get(s(src, xp.full(len(src), m, 'f4'), xp.asarray(p)))      # same call as simulate3d.Mesh

def smooth(r2, p):
    """inward pull / r of the smooth halo and bulge, used only to set up the disk"""
    r = np.sqrt(r2)+1e-4; return p['Mh']/(r*(r+p['ah'])**2)+p['bulge']/(r2+p['rb']**2)**1.5
S.halo = smooth

def sphere(p, rng, NH, NB):
    r = np.geomspace(1e-3, 200, 6000); dl = np.log(r[1]/r[0]); cum = lambda y: np.concatenate([[0], np.cumsum(.5*(y[1:]+y[:-1])*np.diff(r))]); tap = .5*(1+np.cos(np.pi*np.clip((r-30)/25, 0, 1)))
    rh = p['Mh']*p['ah']/(2*np.pi*r*(r+p['ah'])**3)*tap; rb = 3*p['bulge']/(4*np.pi*p['rb']**3)*(1+(r/p['rb'])**2)**-2.5; Mh, Mb = cum(4*np.pi*r*r*rh), cum(4*np.pi*r*r*rb)
    q = np.minimum(r, 5); Md = 1-(1+q)*np.exp(-q); Md /= Md[-1]; M = Mh+Mb+Md; g = M/r**2; psi = np.cumsum((g*r)[::-1])[::-1]*dl; psi += M[-1]/r[-1]-psi[-1]
    def draw(rho, Mr, n):
        x = np.interp((np.arange(n)+.5)/n*Mr[-1], Mr, r); k = np.gradient(rho, r)/(-g); E = np.geomspace(psi[-1], psi[0]*.99999, 600); I = np.zeros(600)
        for i, e in enumerate(E[1:], 1): u = np.linspace(0, np.sqrt(e-psi[-1]), 1000); I[i] = 2*np.trapezoid(np.interp(e-u*u, psi[::-1], k[::-1]), u)
        f = np.gradient(I, E); f = np.maximum(f, 0); P = np.geomspace(psi[-1], psi[0], 800); w = np.linspace(0, 1, 400); c = np.cumsum(np.interp(P[:, None]*(1-w*w), E, f, left=0)*w*w, 1); c /= np.maximum(c[:, -1:], 1e-30)
        u = np.linspace(0, 1, 800); T = np.stack([np.interp(u, a, w) for a in c]); ps = np.interp(x, r, psi); a = np.clip(np.interp(ps, P, np.arange(800)), 0, 798.999); b = rng.random(n)*798.999; i, j = a.astype(int), b.astype(int); a -= i; b -= j
        v = np.sqrt(2*ps)*((1-a)*((1-b)*T[i, j]+b*T[i, j+1])+a*((1-b)*T[i+1, j]+b*T[i+1, j+1]))
        d = lambda: (lambda y: y/np.linalg.norm(y, axis=1)[:, None])(rng.normal(size=(n, 3)))
        return (x[:, None]*d()).astype('f4'), (v[:, None]*d()).astype('f4'), np.full(n, Mr[-1]/n, 'f4')
    h = draw(rh, Mh, NH)
    if p['spin']: k = (h[0][:, 0]*h[1][:, 1]-h[0][:, 1]*h[1][:, 0] < 0) & (rng.random(NH) < p['spin']); h[1][k, :2] *= -1
    return h, (draw(rb, Mb, NB) if p['bulge'] else None)

def build(case, G):
    p = {**BASE, **CASES[case]}; NB = int(ND*p['bulge']); x, v, m, info = S.setup(G, ND, p); parts = [(x, v, np.full(ND, 1/ND, 'f4'))]+[a for a in sphere(p, np.random.default_rng(p['seed']+1000), NH, NB) if a]
    x, v, m = (np.concatenate([a[i] for a in parts]) for i in range(3)); M = m.sum(dtype='f8'); v -= (v*m[:, None]).sum(0, dtype='f8')/M; x -= (x*m[:, None]).sum(0, dtype='f8')/M
    sl = [('disk', slice(0, ND)), ('halo', slice(ND, ND+NH))]+([('bulge', slice(ND+NH, None))] if NB else []); return p, info, sl, *(xp.asarray(a.astype('f4')) for a in (x, v, m))

def spun(p): a = xp.random.uniform(0, 2*np.pi, len(p)); r = xp.hypot(p[:, 0], p[:, 1]); return xp.stack([r*xp.cos(a), r*xp.sin(a), p[:, 2]], 1).astype('f4')
RR = np.array([.1, .2, .4, .7, 1, 1.5, 2.2, 3, 4, 5, 8, 15])
def curve(G, x, m, c):
    t = np.linspace(0, 2*np.pi, 32, endpoint=False); q = xp.asarray(np.stack([np.outer(RR, np.cos(t)).ravel(), np.outer(RR, np.sin(t)).ravel(), np.zeros(32*len(RR))], 1).astype('f4')); a = G(x, m, q+xp.asarray(c.astype('f4'))); return (268*np.sqrt(np.maximum(get(-(a*q).sum(1)).reshape(-1, 32).mean(1), 0))).round(1).tolist()

def run(case, out, tend, G):
    t0 = time.time(); p, info, sl, x, v, m = build(case, G); print(case, 'setup %.0fs' % (time.time()-t0), flush=True); xp.random.seed(1); hist, fast = [], []; R = S.RELAX; n0 = int(round(R/DT)); steps = n0+int(round(tend/DT)); a = G(spun(x), m, x); rg = np.random.default_rng(1); show = [(n, xp.asarray(np.sort(rg.choice(np.arange(len(x))[k], min(c, len(x[k])), replace=False))), f) for (n, k), c, f in zip(sl, (40000, 4000, 6000), (3000, 500, 3000))]; info['rec'] = [(n, len(i), f, 8000) for n, i, f in show]; raw = {n: open(f'{out}/{case}_{n}.i16', 'wb') for n, _, _ in show}; maps = open(f'{out}/{case}.f4', 'wb'); glow = open(f'{out}/{case}_glow.u8', 'wb'); full = open(f'{out}/{case}_all.i16', 'wb'); stars = xp.r_[xp.arange(ND), xp.arange(ND+NH, len(x))]; gw = xp.asarray([96, 96, 32]); info['glow'] = 'every 1.2 units: 96 x 96 x 32 cells of 0.125 x 0.125 x 0.1, centred like the recorded middle, 17*log2(1+stars)'; info['all'] = [len(stars), 3000, 24]; cen = []; info['curve0'] = curve(G, x, m, np.zeros(3)); t0 = time.time(); tm = 0
    for s in range(steps+1):
        t = s*DT-R
        if s >= n0 and (s-n0) % int(round(.6/DT)) == 0: d = x[:ND]; d = d-xp.median(d[(d*d).sum(1) < 4], 0); r = xp.hypot(d[:, 0], d[:, 1]); k = r < 2; z = (((d[k, 0]+1j*d[k, 1])/xp.maximum(r[k], 1e-6))**2).mean(); fast.append([t*.01096, float(abs(z)), float(xp.angle(z)/2)]); [get(xp.clip(xp.rint(xp.concatenate([x[i]*f, v[i]*8000], 1)), -32767, 32767).astype('<i2')).tofile(raw[n]) for n, i, f in show]
        if s >= n0 and (s-n0) % int(round(1.2/DT)) == 0:
            y = x[stars]; c = xp.median(x[:ND][(x[:ND]**2).sum(1) < 4], 0); cen.append(get(c).tolist()); g = xp.floor((y-c)/xp.asarray([.125, .125, .1], 'f4')).astype('i4')+gw//2; g = g[((g >= 0) & (g < gw)).all(1)]
            get(xp.rint(17*xp.log2(1+xp.bincount((g[:, 0]*96+g[:, 1])*32+g[:, 2], minlength=96*96*32).astype('f4'))).clip(0, 255).astype('u1')).tofile(glow); info['glow_centre'] = cen
            if (s-n0) % int(round(24/DT)) == 0: get(xp.clip(xp.rint(y*3000), -32767, 32767).astype('<i2')).tofile(full)
        if s >= n0 and (s-n0) % int(round(6/DT)) == 0:
            t1 = time.time(); q, top, edge = S.measure(get(x[:ND]), get(v[:ND]), t); top.tofile(maps); edge.tofile(maps); pot = xp.zeros(len(x), 'f4'); G(x, m, x, pot); q['KE'] = float((m*(v*v).sum(1)).sum(dtype='f8')/2); q['PE'] = float((m*pot).sum(dtype='f8')/2)
            for n, k in sl: q['L_'+n] = float((m[k]*(x[k, 0]*v[k, 1]-x[k, 1]*v[k, 0])).sum(dtype='f8')); q['r_'+n] = get(xp.percentile(xp.sqrt((x[k]**2).sum(1)), xp.asarray([1, 10, 50, 90]))).round(4).tolist()
            q['curve'] = curve(G, x, m, S.core(get(x[:ND]))); hist.append(q); tm += time.time()-t1; print(case, '%.0fs' % (time.time()-t0), 't %.2f A2 %.3f zrms %.3f E %.5f L %.5f' % (q['t'], q['A2'], q['zrms'], q['KE']+q['PE'], sum(q['L_'+n] for n, _ in sl)), flush=True)
            json.dump(dict(case=case, params=p, info=info, R=RR.tolist(), hist=hist, fast=fast, N=dict(disk=ND, halo=NH), DT=DT, EPS=EPS), open(f'{out}/{case}.json', 'w'))
        v += .5*DT*a; x += DT*v; a = G(spun(x) if t+DT < 0 else x, m, x); v += .5*DT*a
    [f.close() for f in [maps, glow, full, *raw.values()]]
    if GPU: xp.cuda.Device().synchronize()
    print(case, 'done', 'step %.4f s, measuring %.1f s each' % ((time.time()-t0-tm)/(steps+1), tm/len(hist)), flush=True)

def check(G):
    global ND, NH; ND, NH = 20000, 40000; p, info, sl, x, v, m = build('dense', G); X, M = get(x), get(m); print('Q', np.round(info['Q'][5:50:9], 2), 'curve km/s', dict(zip(RR, curve(G, x, m, np.zeros(3)))))
    rng = np.random.default_rng(1); a = get(G(x, m, x)); V = get(v)
    for n, k in sl:
        i = rng.choice(np.arange(len(X))[k], 400, replace=False); e = np.stack([(M[:, None]*(X-X[j])/(((X-X[j])**2).sum(1)+EPS**2)[:, None]**1.5).sum(0) for j in i]); er = np.linalg.norm(a[i]-e, axis=1)/np.linalg.norm(e, axis=1)
        W = (M[k, None]*X[k]*a[k]).sum(); K = (M[k]*(V[k]**2).sum(1)).sum(); print(n, 'force error median %.3f 90%% %.3f slope %.3f | 2K/|W| %.3f' % (np.median(er), np.percentile(er, 90), (a[i]*e).sum()/(e*e).sum(), K/-W))
if __name__ == '__main__':
    G = Gravity()
    if sys.argv[1] == 'check': check(G)
    else: os.makedirs(sys.argv[1], exist_ok=True); [run(c, sys.argv[1], float(sys.argv[2]), G) for c in sys.argv[3:]]
