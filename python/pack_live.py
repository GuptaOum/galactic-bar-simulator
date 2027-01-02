"""Pack a run whose halo and bulge are made of moving particles.   python pack_live.py PREFIX OUT TITLE PARAMS.json

PREFIX_disk.i16 (40,000 stars), PREFIX_bulge.i16 (6,000, if there is a bulge), PREFIX.json and PREFIX.f4 or PREFIX_maps.f4.
Writes OUT.bin and OUT_more.bin. Every star keeps its place in the list, and the lists are random picks, in the true ratio of disk to bulge.
Positions are stored as third differences between saved moments (order=3 in the header): smooth paths then pack smaller. See pack.py for the rest.
"""
import sys, os, json, gzip, numpy as np, simulate3d as S
from pack import rings, strongest, V, KP
BASE = 6000
pre, out, title, par = sys.argv[1:5]; par = json.loads(open(par).read()); J = json.load(open(pre+'.json')); big = 'N' in J; H = J['hist'] if isinstance(J, dict) else J      # big: a 10-billion-year run; otherwise a small one from the lab or the GADGET-4 check
N = int(J['N']['disk']) if big else 200000; raw = np.memmap(pre+'_disk.i16', '<i2', 'r').reshape(-1, 40000, 6); bul = np.memmap(pre+'_bulge.i16', '<i2', 'r').reshape(-1, 6000, 6) if os.path.exists(pre+'_bulge.i16') else None
n = len(raw) if bul is None else min(len(raw), len(bul)); t = np.arange(n)*.6*S.MYR/1000; r = np.random.default_rng(5); nd = BASE if bul is None else BASE*2//3
pd, pb = r.permutation(40000)[:2*nd], r.permutation(6000)[:2*(BASE-nd)]
C = []
for f in range(n): q = np.array(raw[f, ::2, :3], 'f8'); q = q if bul is None else np.concatenate([q, bul[f, :, :3]]); C.append(S.core(q/3000))
C = np.array(C); w = np.ones(9)/9; C = np.stack([np.convolve(np.pad(C[:, k], 4, 'edge'), w, 'valid') for k in range(3)], 1)
def stars(part):
    d = np.array(raw[:n, :, :3][:, part(pd, nd)], 'f4'); d = d if bul is None else np.concatenate([d, np.array(bul[:n, :, :3][:, part(pb, BASE-nd)], 'f4')], 1); return np.clip(np.rint((d/3000-C[:, None].astype('f4')).transpose(0, 2, 1)*KP*100), -32000, 32000).astype('i4')
def save(dest, head, i, m8=None):
    d = i.copy()
    for _ in range(3): d[1:] = d[1:]-d[:-1].copy()
    b = np.ascontiguousarray(d.astype('<i2')).view('u1').reshape(len(i), 3, -1, 2).transpose(0, 1, 3, 2); head = dict(head, frames=len(i), stars=i.shape[2], delta=True, order=3, maps=m8 is not None); h = json.dumps(head).encode(); h += b' '*(-len(h) % 4)
    with open(dest, 'wb') as f: f.write(gzip.compress(np.uint32(len(h)).tobytes()+h+b.tobytes()+(b'' if m8 is None else m8.tobytes()), 6))
    print(dest, i.shape, '%.1f MB' % (os.path.getsize(dest)/1e6))
step = 1 if big else 4; K = [h for h in H if h['t'] <= t[-1]+1e-6][::step]; ts = np.array([h['t'] for h in K])          # charts and maps: every 66 (big runs) or 26 million years
sci = {k: [] for k in ('vt', 'sR', 'sz', 'S', 'Q', 'g', 'k')}; rad = (np.arange(24)+.5)*.5
for h in K:
    f = int(round(h['t']/(.6*S.MYR/1000))); x = np.array(raw[f], 'f4'); p = (x[:, :3]/3000-C[f].astype('f4'))*KP; v = x[:, 3:]/8000*V; v = v-v[(p*p).sum(1) < 2.25].mean(0); R = np.maximum(np.hypot(p[:, 0], p[:, 1]), 1e-6)
    T, sr, sz, D = rings(R, (p[:, 0]*v[:, 0]+p[:, 1]*v[:, 1])/R, (p[:, 0]*v[:, 1]-p[:, 1]*v[:, 0])/R, v[:, 2], 5e10/40000)
    row = dict(vt=(T, 0), sR=(sr, 0), sz=(sz, 0), S=(D/1e6, 1))
    if 'curve' in h:                                   # circling speed measured from the gravity of every particle
        vc = np.interp(rad, np.r_[0, np.array(J['R'])*KP], np.r_[0, np.abs(h['curve'])]); g = vc**2/rad; om2 = g/rad; ka = np.sqrt(np.clip(4*om2+rad*np.gradient(om2, rad), om2, 4*om2)); row |= dict(g=(g, 0), k=(ka, 1), Q=(np.minimum(sr*ka/(3.36*4.30091e-6*np.maximum(D, 1)), 99), 2))
    for k, (a, d) in row.items(): sci[k].append([round(float(z), d) if d else int(round(float(z))) for z in a])
sci = {k: v for k, v in sci.items() if v}
if big: F = np.array(J['fast']); ph = np.unwrap(2*F[:n, 2])/2
else: ph = np.unwrap(2*np.array([h['phase'] for h in H[:n]]))/2
ph = np.pad(ph, (0, n-len(ph)), 'edge'); om = np.convolve(np.pad(np.gradient(ph, t)*.9778, 7, 'edge'), np.ones(15)/15, 'valid'); q = lambda k, d=4: [round(h[k], d) for h in K]; R_ = lambda x, d: [round(float(z), d) for z in x]
A2 = [round(strongest(h, s), 4) for h, s in zip(K, sci['S'])]
head = dict(kind='tracked', live=True, title=title, N=N, NB=par.pop('NB', 0), NH=par.pop('NH'), code=par.pop('code'), params=par, t=R_(t, 5), ts=R_(ts, 5), phase=R_(ph, 4), sci=sci, A2R=[[round(z, 2) for z in h['A2R']] for h in K], mid=[[round(z, 2) for z in h['mid']] for h in K],
            hist=dict(t=R_(ts, 5), A2=A2, A6=q('A2'), Abuck=q('Abuck'), Atilt=q('Atilt'), sz_sr=q('sz_sr'), zrms=q('zrms', 3), om=R_(np.interp(ts, t, om), 1), Lz=q('Lz', 6)))
mp = np.memmap(pre+('.f4' if big else '_maps.f4'), '<f4', 'r').reshape(-1, 5520)[::step][:len(K)]; area = np.r_[np.full(3600, 300.**2), np.full(1920, 300.*150.)]; s = np.array(mp)*(5e10/N)/area; m8 = np.where(s > 0, np.clip((np.log10(np.maximum(s, 1e-9))+1)*50, 1, 255), 0).astype('u1')
save(out+'.bin', head, stars(lambda p, k: p[:k]), m8); save(out+'_more.bin', dict(base=BASE), stars(lambda p, k: p[k:]))
print(title, '| bar strength at the end %.3f' % np.mean(A2[-5:]), '| turning %.1f' % om[-60:].mean(), '| thickness %.2f to %.2f' % (K[0]['zrms'], K[-1]['zrms']))
