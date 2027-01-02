"""3-D particle-mesh N-body simulation of a stellar disk in a fixed (rigid) halo.

Every star feels the gravity of every other star (through a mesh) in all three
directions, so the bar can bend out of the plane and buckle.

Units: G = 1, disk mass = 1, disk scale length Rd = 1.
With Rd = 3 kpc and Md = 5e10 Msun: time unit = 10.96 Myr, speed unit = 268 km/s.

usage: python simulate3d.py CASE OUTDIR [N] [TEND]
"""
import sys, os, json, time
import numpy as np
from scipy import fft as sfft
from scipy.sparse import csr_array

NG, NZ = 128, 96
H, HZ = 12.0/NG, 0.04          # cell size in the plane and in height: the same for every run
EPS = 0.05                     # Plummer softening: the same for every run
SUB = 8                        # short steps for the fixed halo and bulge inside each long step (orbits near the bulge are fast)
DT, MYR, KPC = 0.10, 10.96, 3.0
RMAX, Z0 = 5.0, 0.10           # disk edge, sech^2 scale height
SAVE, NSHOW = 6, 30000         # save every SAVE steps, NSHOW tracked stars
RELAX = 16.0                   # settle under the round part of the force only
WORKERS = int(os.environ.get('FFT_WORKERS', 1))

# Runs come in pairs that differ in ONE thing:
#   thin  -> thick : thickness        thick -> bulge : bulge
#   thick -> puffy : thickness again  puffy -> hot   : random motion (Q)
# The hot disk has to be puffy too: a hot but thin disk bends as a whole, which is a different effect.
BASE = dict(Q=1.1, vh=0.50, rh=2.0, bulge=0.0, rb=0.2, z0=0.10, seed=7)
CASES = dict(thick={}, thin=dict(z0=0.05), thin_b=dict(z0=0.05, seed=11), bulge=dict(bulge=0.5), bulge_b=dict(bulge=0.5, seed=11), thin_d=dict(z0=0.05, seed=31), thin_e=dict(z0=0.05, seed=47), thin_f=dict(z0=0.05, seed=59), thin_g=dict(z0=0.05, seed=71), thick_d=dict(seed=31), thick_e=dict(seed=47), bulge_c=dict(bulge=0.5, seed=23), thin_c=dict(z0=0.05, seed=23), thick_b=dict(seed=11), thick_c=dict(seed=23), hot_b=dict(z0=0.25, Q=2.2, seed=11), puffy_b=dict(z0=0.25, seed=11), puffy=dict(z0=0.25), hot=dict(z0=0.25, Q=2.2))

def halo(r2, p):
    """inward acceleration / r of the rigid halo (cored log potential) + Plummer bulge"""
    return p['vh']**2/(r2+p['rh']**2) + p['bulge']/(r2+p['rb']**2)**1.5

class Mesh:
    def __init__(s):
        a = lambda n, h: np.where(np.arange(2*n) > n, np.arange(2*n)-2*n, np.arange(2*n))*h
        x, y, z = np.meshgrid(a(NG, H), a(NG, H), a(NZ, HZ), indexing='ij')
        s.k = sfft.rfftn((-1/np.sqrt(x*x+y*y+z*z+EPS**2)).astype('f4'), workers=WORKERS).real.copy()
        s.off = np.array([(a*NG+b)*NZ+c for a in (0, 1) for b in (0, 1) for c in (0, 1)], 'i4')
    def cells(s, p):
        """each star shares its mass between the 8 mesh points around it: a sparse table, stars x mesh points"""
        g = p/np.array([H, H, HZ], 'f4') + np.array([NG/2-.5, NG/2-.5, NZ/2-.5], 'f4')
        ok = ((g > 2) & (g < np.array([NG-3.01, NG-3.01, NZ-3.01], 'f4'))).all(1)
        g[~ok] = 2; i = g.astype('i4'); f = g-i; e = 1-f; n = len(p)
        k = (i[:, 0]*NG+i[:, 1])*NZ+i[:, 2]; w = np.empty((n, 8), 'f4'); j = 0
        for a in (0, 1):
            for b in (0, 1):
                ab = (f if a else e)[:, 0]*(f if b else e)[:, 1]*ok
                w[:, j] = ab*e[:, 2]; w[:, j+1] = ab*f[:, 2]; j += 2
        W = csr_array((w.ravel(), (k[:, None]+s.off).ravel(), np.arange(0, 8*n+1, 8, dtype='i4')), shape=(n, NG*NG*NZ))
        return W, ok
    def force(s, src, p, m):
        """acceleration at p caused by stars at src"""
        W, ok = s.cells(src)
        rho = np.bincount(W.indices, W.data, NG*NG*NZ).reshape(NG, NG, NZ).astype('f4')*m
        R = sfft.rfftn(rho, (2*NG, 2*NG, 2*NZ), workers=WORKERS); R *= s.k
        if p is not src: W, ok = s.cells(p)
        # zero-padded (isolated) potential, keeping only the part of the box that holds stars
        phi = sfft.ifft(R, axis=0, workers=WORKERS, overwrite_x=True)[:NG]
        phi = sfft.ifft(phi, axis=1, workers=WORKERS)[:, :NG]
        phi = sfft.irfft(phi, 2*NZ, axis=2, workers=WORKERS)[:, :, :NZ].astype('f4')
        g = np.zeros((NG, NG, NZ, 3), 'f4'); c = slice(2, -2)       # acceleration = -gradient (4th-order difference)
        g[c, :, :, 0] = (8*(phi[1:-3]-phi[3:-1])-(phi[:-4]-phi[4:]))*(1/(12*H))
        g[:, c, :, 1] = (8*(phi[:, 1:-3]-phi[:, 3:-1])-(phi[:, :-4]-phi[:, 4:]))*(1/(12*H))
        g[:, :, c, 2] = (8*(phi[:, :, 1:-3]-phi[:, :, 3:-1])-(phi[:, :, :-4]-phi[:, :, 4:]))*(1/(12*HZ))
        out = np.asarray(W @ g.reshape(-1, 3), 'f4')
        if not ok.all():       # the few stars off the mesh feel the disk as a point mass
            q = p[~ok]; out[~ok] = -q/((q*q).sum(1)+.25)[:, None]**1.5
        return out

def spin(p, rng):
    a = rng.uniform(0, 2*np.pi, len(p)); r = np.hypot(p[:, 0], p[:, 1])
    return np.stack([r*np.cos(a), r*np.sin(a), p[:, 2]], 1).astype('f4')

def setup(mesh, N, p):
    rng = np.random.default_rng(p['seed'])
    g = np.linspace(0, RMAX, 4000)
    sig = np.exp(-g)*np.where(g < 4, 1, .5*(1+np.cos(np.pi*np.clip(g-4, 0, 1))))
    cdf = np.cumsum(sig*g); norm = 2*np.pi*np.trapezoid(sig*g, g)
    r = np.interp((np.arange(N)+.5)/N*cdf[-1], cdf, g); th = rng.uniform(0, 2*np.pi, N)
    z = p['z0']*np.arctanh(rng.uniform(-.999, .999, N))
    pos = np.stack([r*np.cos(th), r*np.sin(th), z], 1).astype('f4'); m = 1/N
    a = mesh.force(spin(pos, rng), pos, m) - halo((pos**2).sum(1), p)[:, None]*pos
    e = np.linspace(0, 4.7, 61); c = .5*(e[1:]+e[:-1]); b = np.clip(np.digitize(r, e)-1, 0, 59)
    n = np.bincount(b, minlength=60); mean = lambda q: np.bincount(b, q, 60)/n
    from scipy.ndimage import gaussian_filter1d as sm
    om2 = sm(mean(-(pos[:, 0]*a[:, 0]+pos[:, 1]*a[:, 1])/r**2), 1)
    ka2 = np.clip(4*om2+c*np.gradient(om2, c), om2, 4*om2)
    sz = np.sqrt(np.maximum(sm(mean(-z*a[:, 2]), 1), 1e-6))       # vertical balance: sigma_z^2 = <z Kz>
    S = np.interp(c, g, sig)/norm; sR = p['Q']*3.36*S/np.sqrt(ka2)
    sR = np.minimum(sR, .75*np.sqrt(om2*c*c+.04))
    d = np.clip(np.gradient(np.log(np.maximum(S, 1e-6)*sR**2), np.log(c)), -8, 0); q = ka2/(4*om2)
    vp = np.sqrt(np.maximum(om2*c*c+sR**2*(1-q+d), .02*om2*c*c))
    f = lambda y: np.interp(r, c, y)
    vr = rng.normal(size=N)*f(sR); vt = f(vp)*np.minimum(r/c[0], 1)+rng.normal(size=N)*f(sR*np.sqrt(q))
    x, y = np.cos(th), np.sin(th)
    vel = np.stack([vr*x-vt*y, vr*y+vt*x, rng.normal(size=N)*f(sz)], 1).astype('f4')
    A = mesh.force(spin(pos, rng), np.stack([c, 0*c, 0*c], 1).astype('f4'), m)
    i = np.searchsorted(c, 1); Fb = p['bulge']*c[i]/(c[i]**2+p['rb']**2)**1.5       # both at the same radius
    info = dict(R=c.tolist(), Q=(sR*np.sqrt(ka2)/(3.36*S)).tolist(), Fb_over_Ftot_at_Rd=float(Fb/(om2[i]*c[i])))
    return pos, vel, m, info

def core(p):
    """centre of the densest part. A plain median misses it, because the bar's centre wanders by a few tenths of a kpc"""
    o = np.median(p, 0)
    for r in (2, 1.2, .8, .6, .5, .5, .5, .5):
        d = p-o; o = o+d[(d*d).sum(1) < r*r].mean(0)
    return o

XB, ZB = np.linspace(-3, 3, 61), np.linspace(-.8, .8, 33)     # map edges: +-9 kpc in the plane, +-2.4 kpc in height
def measure(p, v, t):
    """everything the page shows, from ALL stars, centred on the core. Lengths in kpc unless noted"""
    Lz = float((p[:, 0]*v[:, 1]-p[:, 1]*v[:, 0]).mean()); c = core(p); p = p-c
    v = v-v[(p*p).sum(1) < .25].mean(0)
    R = np.hypot(p[:, 0], p[:, 1]); u = np.maximum(R, 1e-6); e2 = ((p[:, 0]+1j*p[:, 1])/u)**2; m = R < 2; z = p[:, 2]
    a = e2[m].mean(); ph = np.angle(a)/2; b = np.minimum((R*6).astype(int), 24); n = np.maximum(np.bincount(b, minlength=25)[:24], 1)      # rings of 0.5 kpc
    ring = (np.bincount(b, e2.real, 25)[:24]+1j*np.bincount(b, e2.imag, 25)[:24])/n
    G = np.c_[p[m, 0], p[m, 1], np.ones(m.sum())]; k = np.linalg.lstsq(G, z[m], rcond=None)[0]     # overall tilt and offset
    n2 = m & (np.abs(z) < 1.5); vr = (p[n2, 0]*v[n2, 0]+p[n2, 1]*v[n2, 1])/u[n2]
    x = p[:, 0]*np.cos(ph)+p[:, 1]*np.sin(ph); y = p[:, 1]*np.cos(ph)-p[:, 0]*np.sin(ph)           # x runs along the bar
    top = np.histogram2d(x, y, (XB, XB))[0]; s = np.abs(y) < 1; edge = np.histogram2d(x[s], z[s], (XB, ZB))[0]
    w = np.abs(y) < .35; i = np.clip(((x[w]+3)*10).astype(int), 0, 59); nn = np.maximum(np.bincount(i, minlength=60), 1); mid = np.bincount(i, z[w], 60)/nn
    r = dict(t=t*MYR/1000, A2=float(abs(a)), phase=float(ph), Abuck=float(abs((z[m]*e2[m]).mean())*KPC), Atilt=float(abs(((z[m]-G@k)*e2[m]).mean())*KPC),
             sz_sr=float(v[n2, 2].std()/vr.std()), zrms=float(z[n2].std()*KPC), Lz=Lz, off=float(np.hypot(c[0], c[1])*KPC),
             A2R=np.abs(ring).round(3).tolist(), phR=(np.angle(ring*np.exp(-2j*ph))/2).round(3).tolist(), mid=(mid*KPC).round(3).tolist())
    return r, top.astype('f4'), edge.astype('f4')

def run(case, out, N, tend):
    p = {**BASE, **CASES[case]}; mesh = Mesh(); pos, vel, m, info = setup(mesh, N, p)
    rng = np.random.default_rng(99); show = np.random.default_rng(1).choice(N, min(NSHOW, N), replace=False)
    steps = int(round((tend+RELAX)/DT)); t0 = time.time(); hist = []; info.update(NG=NG, NZ=NZ, H=H, HZ=HZ, EPS=EPS, DT=DT, SUB=SUB)
    os.makedirs(out, exist_ok=True); raw = open(f'{out}/{case}.i16', 'wb'); maps = open(f'{out}/{case}.f4', 'wb')   # frames x stars x (x,y,z,vx,vy,vz); maps: 60x60 top, 60x32 side
    acc = lambda settle: mesh.force(spin(pos, rng) if settle else pos, pos, m)
    fixed = lambda: (halo((pos**2).sum(1), p)[:, None]*pos).astype('f4')
    a = acc(True); h = DT/SUB
    for s in range(steps+1):
        t = s*DT-RELAX
        if s % SAVE == 0 and t >= -1e-6:
            q, A, B = measure(pos, vel, t); hist.append(q); A.tofile(maps); B.tofile(maps)
            q = np.concatenate([pos[show]*3000, vel[show]*8000], 1)
            np.clip(np.round(q), -32767, 32767).astype('<i2').tofile(raw)
            if len(hist) % 10 == 1:
                print(case, s, '%.0fs' % (time.time()-t0), {k: round(x, 4) for k, x in hist[-1].items() if not isinstance(x, list)}, flush=True)
                raw.flush(); maps.flush(); json.dump(dict(case=case, params=p, N=N, info=info, hist=hist), open(f'{out}/{case}.json', 'w'))
        if s % 60 == 0:        # keep neighbours in space close in memory: faster, same physics
            o = np.argsort(((pos[:, 0]/H+64).astype('i4')*8192+(pos[:, 1]/H+64).astype('i4')*96+(pos[:, 2]/HZ+48).astype('i4')))
            pos, vel, a = pos[o], vel[o], a[o]; back = np.empty(N, 'i8'); back[o] = np.arange(N); show = back[show]
        # two-speed leapfrog: long kicks from the stars, short steps in the fixed halo and bulge
        vel += .5*DT*a; g = fixed()
        for _ in range(SUB): vel -= .5*h*g; pos += h*vel; g = fixed(); vel -= .5*h*g
        a = acc(t+DT < 0); vel += .5*DT*a
    raw.close(); maps.close(); json.dump(dict(case=case, params=p, N=N, info=info, hist=hist), open(f'{out}/{case}.json', 'w'))
    print(case, 'done', '%.0fs' % (time.time()-t0))

if __name__ == '__main__':
    a = sys.argv
    run(a[1], a[2], int(a[3]) if len(a) > 3 else 200000, float(a[4]) if len(a) > 4 else 300.)
