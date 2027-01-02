"""Draw GADGET-4 and our own galaxy at the same moment, both with pynbody.   python draw_gadget4.py SNAPSHOT.hdf5 OURS.npz OUT.png TITLE"""
import sys, numpy as np, pynbody, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
snap, ours, out, title = sys.argv[1:5]
g = pynbody.load(snap); print(type(g).__name__, len(g), 'particles')
m = np.array(g['mass'].view(np.ndarray)); stars = np.flatnonzero(m < 1.5*m.min())[:200000]; a = np.array(g['pos'].view(np.ndarray), 'f8')[stars]; b = np.load(ours)['x'].astype('f8')          # pynbody files these disk stars under dark matter; they are the lighter particles
def make(p):
    s = pynbody.new(star=len(p)); s['pos'] = p*3; s['pos'].units = 'kpc'; s['vel'] = np.zeros_like(p); s['vel'].units = 'km s^-1'; s['mass'] = np.full(len(p), 5e10/len(p)); s['mass'].units = 'Msol'
    s['pos'] -= pynbody.analysis.halo.center(s, mode='ssc', return_cen=True, with_velocity=False); R = np.hypot(s['x'], s['y']); k = R < 6; ph = np.angle(np.exp(2j*np.arctan2(s['y'][k], s['x'][k])).mean())/2; A = abs(np.exp(2j*np.arctan2(s['y'][k], s['x'][k])).mean()); s.rotate_z(-np.degrees(ph)); return s, A
fig, ax = plt.subplots(2, 2, figsize=(11, 8.2), gridspec_kw=dict(height_ratios=[20, 9]), facecolor='#08070a')
for c, (p, n) in enumerate(((b, 'Our Python code'), (a, 'GADGET-4'))):
    s, A = make(p); print(n, 'bar strength inside 6 kpc measured on the pynbody-centred stars: %.3f' % A)
    for r in (0, 1):
        if r: s.rotate_x(90)
        im = pynbody.plot.sph.image(s.s, qty='rho', units='Msol pc^-2', width=20, resolution=500, noplot=True); plt.close(plt.gcf()) if plt.gcf() is not fig else None; x = ax[r, c]
        x.imshow(np.log10(np.maximum(np.asarray(im), 1e-3)), origin='lower', extent=(-10, 10, -10, 10), cmap='inferno', vmin=.5, vmax=3.5); x.set_facecolor('#08070a'); x.tick_params(colors='#d8d0cc'); x.set_xlabel('kpc', color='#d8d0cc')
        if r: x.set_ylim(-4.5, 4.5)
        else: x.set_title(f'{n}, bar strength {A:.2f}', color='#f3eee6')
fig.suptitle(title, color='#f3eee6'); fig.tight_layout(); fig.savefig(out, dpi=110, facecolor=fig.get_facecolor())
