"""Every star of a run at a few moments.   python pack_stills.py PREFIX OUT STARS
One file per moment: uint32 header length, JSON header, x, y, z (int16, 0.01 kpc, low bytes then high bytes, axis by axis), then the starting radius of each star (uint8, 0.1 kpc)."""
import sys, os, json, gzip, numpy as np, simulate3d as S
pre, out, n = sys.argv[1], sys.argv[2], int(sys.argv[3]); a = np.memmap(pre+'_all.i16', '<i2', 'r').reshape(-1, n, 3); dt = 24*S.MYR/1000; o = np.random.default_rng(2).permutation(n); T = []
born = np.clip(np.hypot(a[0, :, 0]/1000., a[0, :, 1]/1000.)*10, 0, 255).astype('u1')[o]
for gyr in (0, .8, 1.6, 3, 4.5, 6, 8, 10):
    f = min(int(round(gyr/dt)), len(a)-1); p = np.array(a[f], 'f8')/3000; p = (p-S.core(p))*3; i = np.clip(np.rint(p[o]*100), -32000, 32000).astype('<i2').T; b = np.ascontiguousarray(i).view('u1').reshape(3, n, 2).transpose(0, 2, 1)
    h = json.dumps(dict(stars=n, t=round(f*dt, 5))).encode(); h += b' '*(-len(h) % 4); T.append(round(f*dt, 5))
    with open(f'{out}_{len(T)-1}.bin', 'wb') as g: g.write(gzip.compress(np.uint32(len(h)).tobytes()+h+np.ascontiguousarray(b).tobytes()+born.tobytes(), 6))
print('moments', T, 'MB each', [round(os.path.getsize(f'{out}_{k}.bin')/1e6, 1) for k in range(len(T))])
