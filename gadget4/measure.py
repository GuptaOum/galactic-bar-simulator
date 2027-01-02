"""The same measurements for both programs (simulate3d.measure), every 6.6 million years.
usage: python measure.py gadget4 s8 SNAPSHOT_FOLDER | EK=.0225 python measure.py ours s8 (runs our code from the same start; needs cupy and an NVIDIA card)"""
import glob, json, os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'python'))
import numpy as np, simulate3d as S
ND, NH = 200000, 800000

def frame(x, v, m, t):
    q = S.measure(x[:ND], v[:ND], t)[0]; h = slice(ND, ND+NH); q['L_halo'] = float((m[h]*(x[h, 0]*v[h, 1]-x[h, 1]*v[h, 0])).sum(dtype='f8')); return q

def snapshot(f):
    import h5py
    with h5py.File(f) as h:
        t = float(h['Header'].attrs['Time']); mt = h['Header'].attrs['MassTable']; K = [k for k in (2, 1, 3) if 'PartType%d' % k in h]; n = sum(len(h['PartType%d/ParticleIDs' % k]) for k in K); x, v = (np.empty((n, 3), 'f4') for _ in 'xv'); m = np.empty(n, 'f4')
        for k in K: g = h['PartType%d' % k]; i = g['ParticleIDs'][:].astype('i8')-1; x[i] = g['Coordinates'][:]; v[i] = g['Velocities'][:]; m[i] = mt[k]      # IDs put the particles back in their starting order
    return frame(x, v, m, t)

def ours(name, tend=320.4, DT=.025):
    import final as L
    xp, G, d = L.xp, L.Gravity(), np.load(f'ic_{name}.npz'); x, v, m = (xp.asarray(d[k]) for k in 'xvm'); a = G(x, m, x); out = []
    for i in range(int(round(tend/DT))+1):
        if i % 24 == 0: out.append(frame(L.get(x), L.get(v), d['m'], i*DT))
        v += .5*DT*a; x += DT*v; a = G(x, m, x); v += .5*DT*a
    return out

if __name__ == '__main__':
    who, name = sys.argv[1:3]; H = ours(name) if who == 'ours' else [snapshot(f) for f in sorted(glob.glob(sys.argv[3]+'/snapshot_*.hdf5'))]
    json.dump(H, open(f'{who}_{name}.json', 'w')); print(len(H), 'moments, last: t %.2f A2 %.3f' % (H[-1]['t'], H[-1]['A2']))
