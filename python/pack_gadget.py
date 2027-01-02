"""Pack the GADGET run for the web page.   GADGET_DIR=folder python pack_gadget.py OUT.bin [STARS]

Reads the snapshots and never changes them. The same stars are followed through every snapshot by their particle ID.
Gravity is the acceleration GADGET itself stored for each star, not worked out again. File layout: see pack.py.
"""
import sys, os, json, gzip, numpy as np, simulate3d as S
from multiprocessing import Pool
from read_gadget import D, N, align
from pack import rings, strongest, V, KP
G = 4.30091e-6; NS = int(sys.argv[2]) if len(sys.argv) > 2 else 10000; ND = 1000          # G in kpc km2/s2 per Sun; stars and dark-matter particles drawn
def block(n, off, k, first, kind='f4'): a = np.fromfile(D % n, kind, k*N, offset=off+4*k*N*first); return a.reshape(-1, k) if k > 1 else a

def one(n):
    t = np.fromfile(D % n, 'f8', 1, offset=76)[0]*.978; p, v, i = block(n, 268, 3, 1), block(n, 24000276, 3, 1), block(n, 48000284, 1, 1, 'u4')
    m = float(block(n, 56000292, 1, 1)[0])*1e10; a = block(n, 72000308, 3, 1)
    p2, v2, c, L = align(p, v); x = np.cross([0, 1, 0], L); x /= np.linalg.norm(x); A = np.stack([x, np.cross(L, x), L]).astype('f4'); a = a@A.T
    q, top, edge = S.measure(p2.astype('f8')/KP, v2.astype('f8')/V, t*1000/S.MYR); o = (S.core(p2.astype('f8')/KP)*KP).astype('f4'); p2 = p2-o
    r3 = (p2*p2).sum(1); v2 = v2-v2[r3 < 2.25].mean(0); a = a-a[r3 < 2.25].mean(0); R = np.maximum(np.hypot(p2[:, 0], p2[:, 1]), 1e-6)
    vr, vt = (p2[:, 0]*v2[:, 0]+p2[:, 1]*v2[:, 1])/R, (p2[:, 0]*v2[:, 1]-p2[:, 1]*v2[:, 0])/R; T, sr, sz, den = rings(R, vr, vt, v2[:, 2], m)
    flat = np.abs(p2[:, 2]) < .5; b = np.minimum((R[flat]/.5).astype(int), 24); w = np.bincount(b, minlength=25)[:24]
    g = np.bincount(b, -(a[flat, 0]*p2[flat, 0]+a[flat, 1]*p2[flat, 1])/R[flat], 25)[:24]/np.maximum(w, 1); rad = (np.arange(24)+.5)*.5
    om2 = np.convolve(np.pad(g/rad, 1, 'edge'), [.25, .5, .25], 'valid'); ka = np.sqrt(np.maximum(np.clip(4*om2+rad*np.gradient(om2, rad), om2, 4*om2), 0)); Q = sr*ka/(3.36*G*np.maximum(den, 1))
    e = np.arange(-8, 8.1, 1.6); gx, gy = np.meshgrid(e, e); k = (np.hypot(gx, gy) < 8.3) & (np.hypot(gx, gy) > .3); F = np.zeros((k.sum(), 2))          # field: average over the stars around each grid point
    cx, cy = np.round((p2[flat, 0]+8)/1.6), np.round((p2[flat, 1]+8)/1.6); near = (np.hypot(p2[flat, 0]-(cx*1.6-8), p2[flat, 1]-(cy*1.6-8)) < .5) & (cx >= 0) & (cx < 11) & (cy >= 0) & (cy < 11)
    cell = (cy[near]*11+cx[near]).astype(int); cn = np.maximum(np.bincount(cell, minlength=121), 1); F = np.stack([(np.bincount(cell, a[flat][near, j], 121)/cn)[k.ravel()] for j in (0, 1)], 1)
    rng = np.random.default_rng(4); si, di = rng.choice(N, NS, replace=False), rng.choice(N, ND, replace=False); so = np.argsort(i)[si]
    dm = block(n, 268, 3, 0)[np.argsort(block(n, 48000284, 1, 0, 'u4'))[di]]; dm = (dm-c.astype('f4'))@A.T-o
    R_ = lambda x, d: [round(float(z), d) if d else int(round(float(z))) for z in x]
    sci = dict(vt=R_(T, 0), sR=R_(sr, 0), sz=R_(sz, 0), S=R_(den/1e6, 1), Q=R_(np.minimum(Q, 99), 2), g=R_(g, 0), k=R_(ka, 1), F=R_(F.ravel(), 0))
    return t, q, sci, np.concatenate([p2[so], dm]).T, v2[so].T, top, edge, [round(float(z), 2) for z in np.stack([gx[k], gy[k]], 1).ravel()], m

if __name__ == '__main__':
    with Pool(3) as P: X = P.map(one, range(501), chunksize=4)
    for k in ('g', 'k', 'Q', 'F'): X[0][2][k] = X[1][2][k]          # snapshot 0 holds no accelerations: use the next one, 20 million years later
    t = np.array([x[0] for x in X]); H = [x[1] for x in X]; sci = {k: [x[2][k] for x in X] for k in X[0][2]}; sci['grid'] = X[0][7]; pos = np.array([x[3] for x in X]); vel = np.array([x[4] for x in X])
    A2 = np.array([strongest(h, s) for h, s in zip(H, sci['S'])]); ph = np.unwrap(2*np.array([h['phase'] for h in H]))/2; A6 = np.array([h['A2'] for h in H])
    k = int(np.argmax(np.convolve(A6 > .05, np.ones(9), 'same') == 9)); sl = np.polyfit(t[k:k+60], ph[k:k+60], 1); ph[:k] = ph[k]+sl[0]*(t[:k]-t[k]); print('bar angle measured from %.2f Gyr, a steady turn before that' % t[k])
    om = np.convolve(np.pad(np.gradient(ph, t)*.9778, 7, 'edge'), np.ones(15)/15, 'valid'); r = lambda k, d=4: [round(h[k], d) for h in H]; R_ = lambda x, d: [round(float(z), d) for z in x]
    # how good is the smooth curve between snapshots? compare its midpoint with one that also uses GADGET's velocities
    e = np.arange(1, 500, 25); a = pos[:, :, :NS]; dt = (t[1]-t[0])*1.02271; mine = (9*(a[e]+a[e+1])-a[e-1]-a[e+2])/16; ref = (a[e]+a[e+1])/2+dt/8*(vel[e]-vel[e+1]); Rr = np.hypot(ref[:, 0], ref[:, 1]); er = np.linalg.norm(mine-ref, axis=1)
    for lo, hi in ((0, 1), (1, 2), (2, 4), (4, 8), (8, 15)): q = (Rr >= lo) & (Rr < hi); print('path check %d to %d kpc: median %.3f, 90th percentile %.3f kpc' % (lo, hi, np.median(er[q]), np.quantile(er[q], .9)))
    head = dict(kind='snapshots', dm=ND, N=N, t=R_(t, 4), phase=R_(ph, 4), sci=sci, A2R=[[round(z, 2) for z in h['A2R']] for h in H], mid=[[round(z, 2) for z in h['mid']] for h in H],
                hist=dict(t=R_(t, 4), A2=R_(A2, 4), A6=r('A2'), Abuck=r('Abuck'), Atilt=r('Atilt'), sz_sr=r('sz_sr'), zrms=r('zrms', 3), om=R_(om, 1), Lz=r('Lz', 6)))
    area = np.r_[np.full(3600, 300.**2), np.full(1920, 300.*150.)]; s = np.array([np.r_[x[5].ravel(), x[6].ravel()] for x in X])*X[0][8]/area
    m8 = np.where(s > 0, np.clip((np.log10(np.maximum(s, 1e-9))+1)*50, 1, 255), 0).astype('u1'); i = np.clip(np.round(pos*100), -32000, 32000).astype('i4'); head.update(frames=i.shape[0], stars=i.shape[2], delta=True, maps=True)
    d = i.copy(); d[1:] = np.diff(i, axis=0); d = d.astype('<i2'); b = np.ascontiguousarray(d).view('u1').reshape(d.shape[0], 3, -1, 2).transpose(0, 1, 3, 2); h = json.dumps(head).encode(); h += b' '*(-len(h) % 4)
    with open(sys.argv[1], 'wb') as f: f.write(gzip.compress(np.uint32(len(h)).tobytes()+h+b.tobytes()+m8.tobytes(), 9))
    B = np.array(r('Abuck')); print(i.shape, '%.1f MB' % (os.path.getsize(sys.argv[1])/1e6), '| star mass %.4g' % X[0][8], '| strongest ring %.3f at %.2f' % (A2.max(), t[A2.argmax()]), '| inside 6 kpc %.3f' % A6.max(), '| bend max %.4f at %.2f' % (B.max(), t[B.argmax()]), '| turning %.1f' % om[-50:].mean())
