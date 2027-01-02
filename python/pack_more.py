"""Extra stars for the high-detail setting: the same runs, stars that the normal file does not hold.
python pack_more.py thin|thick|bulge RUNS ../web/data/CASE.bin OUT.bin
GADGET_DIR=folder python pack_more.py gadget ../web/data/gadget.bin OUT.bin"""
import sys, os, json, gzip, numpy as np
import simulate3d as S
KP = 3.0; NS, NX = 10000, 20000
def write(dest, i, base):
    d = i.copy(); d[1:] = np.diff(i, axis=0); b = np.ascontiguousarray(d.astype('<i2')).view('u1').reshape(d.shape[0], 3, -1, 2).transpose(0, 1, 3, 2)
    h = json.dumps(dict(kind='more', frames=i.shape[0], stars=i.shape[2], base=base, delta=True)).encode(); h += b' '*(-len(h) % 4)
    with open(dest, 'wb') as f: f.write(gzip.compress(np.uint32(len(h)).tobytes()+h+b.tobytes(), 9))
    print(dest, i.shape, '%.1f MB' % (os.path.getsize(dest)/1e6), flush=True)
def old(path):
    b = gzip.open(path).read(); n = int(np.frombuffer(b, '<u4', 1)[0]); h = json.loads(b[4:4+n]); F, s = h['frames'], h['stars']
    a = np.frombuffer(b, 'u1', F*3*2*s, 4+n).reshape(F, 3, 2, s).transpose(0, 1, 3, 2); return np.cumsum(np.ascontiguousarray(a).view('<i2')[..., 0].astype('i4'), 0)
def pick():
    N = 1000000; si = np.random.default_rng(4).choice(N, NS, replace=False); left = np.setdiff1d(np.arange(N), si); return si, np.random.default_rng(5).choice(left, NX, replace=False)
def one(n):
    import read_gadget as R
    N = R.N; f = R.D % n; rd = lambda off, k, t='f4': np.fromfile(f, t, k*N, offset=off+4*k*N).reshape(-1, k)
    p, v, i = rd(268, 3), rd(24000276, 3), rd(48000284, 1, 'u4')[:, 0]; p2, v2, c, L = R.align(p, v); o = (S.core(p2.astype('f8')/KP)*KP).astype('f4')
    a, b = pick(); so = np.argsort(i); return np.clip(np.round((p2[so[np.r_[a, b]]]-o).T*100), -32000, 32000).astype('i4')
if __name__ == '__main__':
    case = sys.argv[1]
    if case == 'gadget':
        from multiprocessing import Pool
        with Pool(3) as P: X = np.array(P.map(one, range(501), chunksize=4))
        q = old(sys.argv[2])[:, :, :NS]; print('largest difference from the published stars (0.01 kpc):', np.abs(q-X[:, :, :NS]).max()); write(sys.argv[3], X[:, :, NS:], NS)
    else:
        d, repo, dest = sys.argv[2:5]; raw = np.memmap(f'{d}/{case}.i16', '<i2', 'r').reshape(-1, 30000, 6)[::2]; o = old(repo); q = np.empty((len(o), 3, 30000), 'i4')
        for k in range(len(o)): f = np.array(raw[k][:, :3], 'f8')/3000; q[k] = np.round((f-S.core(f)).T*KP*100)
        print(case, 'largest difference from the published stars (0.01 kpc):', np.abs(q[:, :, :16000]-o).max()); write(dest, np.clip(q[:, :, 16000:], -32000, 32000), 16000)
