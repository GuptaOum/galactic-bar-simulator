"""Write the shared start as a GADGET HDF5 file: disk = type 2, halo = type 1, bulge = type 3.   python to_gadget.py s8"""
import sys, numpy as np, h5py
c = sys.argv[1]; d = np.load(f'ic_{c}.npz'); n = [int(i) for i in d['n']]; e = np.cumsum([0]+n); T = {0: 2, 1: 1, 2: 3}; cnt = np.zeros(6, 'u8'); mt = np.zeros(6)
with h5py.File(f'ic_{c}.hdf5', 'w') as f:
    i0 = 1
    for k in range(len(n)):
        s = slice(e[k], e[k+1]); g = f.create_group('PartType%d' % T[k]); assert np.ptp(d['m'][s]) == 0
        g['Coordinates'] = d['x'][s].astype('f8'); g['Velocities'] = d['v'][s].astype('f8'); g['ParticleIDs'] = np.arange(i0, i0+n[k], dtype='u4'); i0 += n[k]; cnt[T[k]] = n[k]; mt[T[k]] = d['m'][s].astype('f8').mean()
    h = f.create_group('Header').attrs; h['NumPart_ThisFile'] = cnt; h['NumPart_Total'] = cnt; h['MassTable'] = mt; h['Time'] = 0.; h['Redshift'] = 0.; h['BoxSize'] = 0.; h['NumFilesPerSnapshot'] = 1
print(c, cnt, mt)
