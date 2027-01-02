"""Second opinion from pynbody 2.8: same stars, its own centring and Fourier tools, against ours."""
import json,numpy as np,pynbody,warnings; warnings.filterwarnings('ignore')
from simulate3d import core
import sys; D=sys.argv[1]+"/"      # folder with the finished runs
def ab(p):
    R=np.hypot(p[:,0],p[:,1]); e=((p[:,0]+1j*p[:,1])/np.maximum(R,1e-6))**2; m=R<6; return abs((p[m,2]*e[m]).mean()),abs(e[m].mean())
for c in ('thin','thick','bulge'):
    H=json.load(open(D+c+'.json'))['hist']; raw=np.memmap(D+c+'.i16','<i2','r').reshape(-1,30000,6)
    for i in (int(np.argmax([h['Abuck'] for h in H])),len(H)-1):
        x=np.array(raw[i],'f8'); s=pynbody.new(star=30000)
        s['pos']=pynbody.array.SimArray(x[:,:3]/1000,'kpc'); s['vel']=pynbody.array.SimArray(x[:,3:]/8000*268,'km s**-1'); s['mass']=pynbody.array.SimArray(np.full(30000,5e10/30000),'Msol'); s['eps']=pynbody.array.SimArray(np.full(30000,.15),'kpc')
        ours=core(np.array(s['pos'])/3)*3; r=[]
        for mode in ('ssc','com'):
            cen=np.array(pynbody.analysis.halo.center(s,mode=mode,return_cen=True)); r.append((mode,np.linalg.norm(cen-ours),*ab(np.array(s['pos'])-cen)))
        print(c,'t=%.2f'%H[i]['t'],'ours bend %.4f A2 %.3f |'%ab(np.array(s['pos'])-ours),' | '.join('%s: %.2f kpc from ours, bend %.4f A2 %.3f'%q for q in r))
        s['pos']-=ours; pynbody.analysis.angmom.faceon(s,cen=(0,0,0)) if False else None
        p=pynbody.analysis.profile.Profile(s,rmin=0,rmax=8,nbins=16); f=p['fourier']; k=np.abs(f['amp'][2]) if isinstance(f,dict) else np.abs(f[2])
        R=np.hypot(s['pos'][:,0],s['pos'][:,1]); e=((s['pos'][:,0]+1j*s['pos'][:,1])/R)**2; b=(R*2).astype(int); mine=np.array([abs(e[b==j].mean()) for j in range(16)])
        print('   A2(R) pynbody',np.round(np.array(k)[1:9],2),'ours',np.round(mine[1:9],2)); print('   sigma_R pynbody',np.round(np.array(p['vr_disp'])[1:9]),'sigma_z',np.round(np.array(p['vz_disp'])[1:9]))
