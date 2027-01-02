"""Pack one 3D run for the web page.   python pack.py RUNS_FOLDER CASE OUT.bin [STARS]

Layout after gunzip: uint32 length of the JSON header, header, star positions (int16, 0.01 kpc, frame / axis / star,
stored as differences between frames), then the density maps (uint8, all stars): 60x60 from above and 60x32 from the side.
"""
import sys, json, gzip, os, numpy as np, simulate3d as S
V, KP = 268.0, 3.0                                   # km/s and kpc per simulation unit

def rings(R, vr, vt, vz, m):
    """ring averages in 0.5 kpc steps out to 12 kpc: turning speed, random speeds, mass per area"""
    b = np.minimum((R/.5).astype(int), 24); n = np.bincount(b, minlength=25)[:24]; ok = np.maximum(n, 1)
    mean = lambda x: np.bincount(b, x, 25)[:24]/ok
    sd = lambda x: np.sqrt(np.maximum(mean(x*x)-mean(x)**2, 0))
    return mean(vt), sd(vr), sd(vz), n*m/(np.pi*.25*(2*np.arange(24)+1))

def science(raw, C, p):
    """per frame: ring profiles, Toomre Q, inward gravity, and the gravity field on a grid in the disk plane"""
    M = S.Mesh(); n = raw.shape[1]; R = (np.arange(24)+.5)*.5/KP; a = np.linspace(0, 2*np.pi, 16, endpoint=False)
    ring = np.stack([np.outer(R, np.cos(a)).ravel(), np.outer(R, np.sin(a)).ravel(), np.zeros(24*16)], 1)
    g = np.arange(-8, 8.1, 1.6)/KP; gx, gy = np.meshgrid(g, g); k = (np.hypot(gx, gy) < 8.3/KP) & (np.hypot(gx, gy) > .1); grid = np.stack([gx[k], gy[k], 0*gx[k]], 1)
    pts = np.concatenate([ring, grid]).astype('f4'); out = {x: [] for x in ('vt', 'sR', 'sz', 'S', 'Q', 'g', 'k', 'F')}
    for f, c in zip(raw, C):
        f = np.array(f, 'f4'); x = f[:, :3]/3000-c.astype('f4'); v = f[:, 3:]/8000; r = np.hypot(x[:, 0], x[:, 1]); v = v-v[r < .5].mean(0)
        u = np.maximum(r, 1e-6); vr = (x[:, 0]*v[:, 0]+x[:, 1]*v[:, 1])/u; vt = (x[:, 0]*v[:, 1]-x[:, 1]*v[:, 0])/u
        t, sr, sz, D = rings(r*KP, vr*V, vt*V, v[:, 2]*V, 5e10/n)
        F = M.force(x, pts, 1/n); q = pts+c.astype('f4'); F = F-S.halo((q**2).sum(1), p)[:, None]*q
        gr = -(F[:384, 0]*ring[:, 0]+F[:384, 1]*ring[:, 1]).reshape(24, 16).mean(1)/R
        om2 = np.convolve(np.pad(gr/R, 1, 'edge'), [.25, .5, .25], 'valid'); ka = np.sqrt(np.clip(4*om2+R*np.gradient(om2, R), om2, 4*om2))
        Q = sr/V*ka/(3.36*np.maximum(D*KP**2/5e10, 1e-9)); A = V*V/KP
        for key, val, d in (('vt', t, 0), ('sR', sr, 0), ('sz', sz, 0), ('S', D/1e6, 1), ('Q', np.minimum(Q, 99), 2), ('g', gr*A, 0), ('k', ka*V/KP, 1), ('F', F[384:, :2].ravel()*A, 0)):
            out[key].append([round(float(z), d) if d else int(round(float(z))) for z in val])
    out['grid'] = [round(float(z)*KP, 2) for z in grid[:, :2].ravel()]
    return out

def strongest(h, S):
    """bar strength: the strongest 1 kpc wide ring between 1 and 7 kpc"""
    a = np.array(h['A2R'])*np.exp(2j*np.array(h['phR'])); w = np.array(S)*(np.arange(24)+.5)
    return max(abs((a[i]*w[i]+a[i+1]*w[i+1])/max(w[i]+w[i+1], 1e-9)) for i in range(2, 14, 2))

if __name__ == '__main__':
    d, case, dest = sys.argv[1:4]; ns = int(sys.argv[4]) if len(sys.argv) > 4 else 16000
    J = json.load(open(f'{d}/{case}.json')); H = J['hist']
    raw = np.memmap(f'{d}/{case}.i16', '<i2', 'r').reshape(-1, 30000, 6); mp = np.memmap(f'{d}/{case}.f4', '<f4', 'r').reshape(-1, 3600+1920)
    n = min(len(H), len(raw), len(mp)); H = H[:n]; keep = slice(0, n, 2); K = H[::2]
    C = np.array([S.core(np.array(f[:, :3], 'f8')/3000) for f in raw[keep]])
    q = np.stack([(np.array(f[:ns, :3], 'f4')/3000-c).T*KP for f, c in zip(raw[keep], C)])          # frame, axis, star, in kpc
    sci = science(raw[keep], C, J['params'])
    ph = np.unwrap(2*np.array([h['phase'] for h in H]))/2; r = lambda k, m=4: [round(h[k], m) for h in K]
    A2 = [round(strongest(h, s), 4) for h, s in zip(K, sci['S'])]; om = np.gradient(ph, [h['t'] for h in H])*.9778      # km/s per kpc
    w = np.ones(9)/9; om = np.convolve(np.pad(om, 4, 'edge'), w, 'valid')
    head = dict(kind='tracked', case=case, N=J['N'], params=J['params'], info={k: v for k, v in J['info'].items() if k not in ('R', 'Q')}, t=r('t'), phase=[round(float(x), 4) for x in ph[::2]], sci=sci,
                A2R=[[round(x, 2) for x in h['A2R']] for h in K], mid=[[round(x, 2) for x in h['mid']] for h in K],
                hist=dict(t=r('t'), A2=A2, A6=r('A2'), Abuck=r('Abuck'), Atilt=r('Atilt'), sz_sr=r('sz_sr'), zrms=r('zrms', 3), om=[round(float(x), 1) for x in om[::2]], Lz=r('Lz', 6)))
    area = np.r_[np.full(3600, 300.**2), np.full(1920, 300.*150.)]                                   # square parsecs in one map cell
    s = np.array(mp[keep])*(5e10/J['N'])/area; m8 = np.where(s > 0, np.clip((np.log10(np.maximum(s, 1e-9))+1)*50, 1, 255), 0).astype('u1')     # value = 50 (log10 density + 1)
    i = np.clip(np.round(q*100), -32000, 32000).astype('<i2'); head.update(frames=i.shape[0], stars=ns, delta=True, maps=True)
    i[1:] = np.diff(i.astype('i4'), axis=0).astype('<i2')
    b = np.ascontiguousarray(i).view('u1').reshape(i.shape[0], 3, -1, 2).transpose(0, 1, 3, 2)      # low and high bytes apart: packs better
    h = json.dumps(head).encode(); h += b' '*(-len(h) % 4)
    with open(dest, 'wb') as f: f.write(gzip.compress(np.uint32(len(h)).tobytes()+h+b.tobytes()+m8.tobytes(), 9))
    a, B, t = np.array(A2), np.array(r('Abuck')), np.array(r('t')); on = [k for k in range(len(a)-5) if (a[k:k+5] > .2).all()]
    print(case, i.shape, '%.1f MB' % (os.path.getsize(dest)/1e6), '| steady bar from', t[on[0]] if on else None, '| late strength %.3f' % a[t > t[-1]-.5].mean(), '| bend max %.3f at %.2f (tilt removed %.3f)' % (B.max(), t[B.argmax()], max(r('Atilt'))),
          '| thickness %.2f to %.2f' % (K[0]['zrms'], K[-1]['zrms']), '| turning %.0f' % om[-60:].mean(), '| spin change %.1e' % (H[-1]['Lz']/H[0]['Lz']-1))
