"""Check the mesh gravity against the exact sum over every pair of stars."""
import numpy as np, time, simulate3d as S
rng = np.random.default_rng(3); n = 20000
r = rng.gamma(2, 1, n); r = np.minimum(r, 4.8); a = rng.uniform(0, 6.283, n)
p = np.stack([r*np.cos(a), r*np.sin(a), S.Z0*np.arctanh(rng.uniform(-.999, .999, n))], 1).astype('f4')
q = p[:1500]; d = p[None]-q[:, None]
ex = (d/((d*d).sum(2)+S.EPS**2)[:, :, None]**1.5).sum(1)/n
M = S.Mesh(); g = M.force(p, q, 1/n)
e = np.linalg.norm(g-ex, axis=1)/np.linalg.norm(ex, axis=1)
print('median error %.2f%%, 90th percentile %.2f%%' % (100*np.median(e), 100*np.quantile(e, .9)))
for j, c in enumerate('xyz'): print(c, 'slope mesh vs exact: %.3f' % (np.dot(g[:, j], ex[:, j])/np.dot(ex[:, j], ex[:, j])))
