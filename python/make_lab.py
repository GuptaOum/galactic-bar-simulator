"""Measure every lab run and write web/data/lab.json.   python make_lab.py FOLDER[,FOLDER] OUT.json"""
import sys, json, glob, numpy as np
R = {}
def curves(H, t, A, ph, k):
    """the whole run every 39 million years, for the bands on the charts. Turning rate only once the bar is steady, smoothed over 99 million years like the packed runs"""
    q = lambda a, d: [round(float(z), d) for z in a[::6]]; g = lambda n: np.array([h[n] for h in H]); om = np.convolve(np.pad(np.gradient(ph, t)*.9778, 7, 'edge'), np.ones(15)/15, 'valid')
    return dict(A6=q(A, 3), zrms=q(g('zrms'), 3), Abuck=q(g('Abuck'), 4), sz_sr=q(g('sz_sr'), 3), loss=q(100*(1-g('Lz')/g('Lz')[0]), 2), om=[None if k is None or t[j*6] < t[k] else v for j, v in enumerate(q(om, 1))])
for d in sys.argv[1].split(','):
    for f in glob.glob(d+'/*_1?.json'):
        J = json.load(open(f)); H = J['hist']; t = np.array([h['t'] for h in H]); A = np.array([h['A2'] for h in H]); ph = np.unwrap(2*np.array([h['phase'] for h in H]))/2; e = t > t[-1]-.5
        low = np.flatnonzero(A < .15); i = low[-1] if len(low) else 0; k = next((j for j in range(i, len(A)) if A[j] > .2), None); k = k if k is not None and t[-1]-t[k] > .25 else None; s, n = J['name'].split('_')
        R.setdefault(s, []).append(dict(seed=int(n), start=None if k is None else round(float(t[k]), 2), A2=round(float(A[e].mean()), 3), om=None if k is None else round(float(np.polyfit(t[e], ph[e], 1)[0]*.9778), 1), bend=round(max(h['Abuck'] for h in H), 4), zrms=round(float(np.mean([h['zrms'] for h in H[-20:]])), 3),
            spin=round(100*(1-np.mean([h['Lz'] for h in H[-20:]])/H[0]['Lz']), 1), szsr=round(min(h['sz_sr'] for h in H), 2), Fb=None if J['Fb'] is None else round(J['Fb'], 2), drift=round(100*J['drift'], 3), curves=curves(H, t, A, ph, k)))
        dt = t[6]-t[0]
for s in R: R[s].sort(key=lambda r: r['seed'])
json.dump(dict(dt=round(float(dt), 5), runs=R), open(sys.argv[2], 'w'), separators=(',', ':'))
for s, v in sorted(R.items()): print(s, [(r['start'], r['A2'], r['om'], r['bend'], r['zrms'], r['spin'], r['szsr'], r['Fb'], r['drift']) for r in v])
