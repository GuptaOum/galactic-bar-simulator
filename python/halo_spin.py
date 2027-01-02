"""Read-only: spin of the stars and of the halo in the GADGET run (set GADGET_DIR to the snapshot folder)."""
import numpy as np, sys
import os
D=os.environ.get('GADGET_DIR','gadget_snapshots')+'/snapshot_%03d'; N=1000000; G=43007.1
def go(n):
    f=D%n; npart=np.fromfile(f,'i4',6,offset=4); mt=np.fromfile(f,'f8',6,offset=4+24); t=np.fromfile(f,'f8',1,offset=76)[0]
    P=np.fromfile(f,'f4',6*N,offset=268).reshape(-1,3).astype('f8'); V=np.fromfile(f,'f4',6*N,offset=24000276).reshape(-1,3).astype('f8')
    m=np.fromfile(f,'f4',2*N,offset=56000292).astype('f8'); mt=[0,m[0],m[N]]
    if n==0: print('masses',m[0],m[N],'equal within type',m[:N].std()/m[0],m[N:].std()/m[N],'disk 1e10Msun',m[N:].sum(),'halo',m[:N].sum())
    if n==0: print('npart',npart,'mass table',mt)
    P-=(P*m[:,None]).sum(0)/m.sum(); V-=(V*m[:,None]).sum(0)/m.sum()
    L=np.cross(P,V)*m[:,None]; Lh=L[:N].sum(0); Ld=L[N:].sum(0); u=Ld/np.linalg.norm(Ld)
    r=np.linalg.norm(P[:N],axis=1); lz=(np.cross(P[:N],V[:N])@u); o={}
    out=dict(t=round(t*.978,2),Ldisk=round(Ld@u,2),Lhalo=round(Lh@u,2),tot=round((Ld+Lh)@u,2),cos=round(float(Lh@u/np.linalg.norm(Lh)),3),pro=round(float((lz>0).mean()),3))
    if n==0:
        Mh=mt[1]*N; p=P[N:]; R=np.hypot(p[:,0],p[:,1]); out['Rd~median/1.678']=round(float(np.median(R)/1.678),2); out['zrms']=round(float(p[:,2].std()),3); out['Mh']=Mh
        R2=np.sort(r); M=np.arange(1,N+1)*mt[1]; H=.1; k=np.where(M/(4/3*np.pi*R2**3)>200*3*H*H/(8*np.pi*G))[0][-1]; Rv,Mv=R2[k],M[k]; i=r<Rv; out['r200']=round(Rv,1); out['lambda_Bullock']=round(float((np.cross(P[:N],V[:N])[i].sum(0)*mt[1]@u)/(np.sqrt(2)*Mv*np.sqrt(G*Mv/Rv)*Rv)),4)
        E=.5*mt[1]*(V[:N]**2).sum(); out['KE_halo']=E; Lt=abs(Lh@u); out['lambda_Peebles(E=-K)']=round(float(Lt*np.sqrt(E)/(G*Mh**2.5)),4)
    print(out,flush=True)
for n in (0,100,250,400,500): go(n)
