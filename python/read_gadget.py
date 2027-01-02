"""Read-only analysis of the GADGET run: centre, align, measure."""
import numpy as np, sys, json
from multiprocessing import Pool
import os
D=os.environ.get('GADGET_DIR','gadget_snapshots')+'/snapshot_%03d'      # set GADGET_DIR to the folder with the snapshots
N=1000000
def rd(n):
    f=D%n
    t=np.fromfile(f,'f8',1,offset=4+72)[0]
    p=np.fromfile(f,'f4',3*N,offset=268+12*N).reshape(-1,3)
    v=np.fromfile(f,'f4',3*N,offset=24000276+12*N).reshape(-1,3)
    i=np.fromfile(f,'u4',N,offset=48000284+4*N)
    return t,p,v,i
def align(p,v):
    c=np.median(p,0)
    for r in (20,10,5,3,2,2,2):
        d=p-c; m=(d*d).sum(1)<r*r; c=c+d[m].mean(0)
    p=p-c; m=(p*p).sum(1)<25; v=v-v[m].mean(0)
    m=(p*p).sum(1)<225
    L=np.cross(p[m],v[m]).sum(0); L/=np.linalg.norm(L)
    x=np.cross([0,1,0],L); x/=np.linalg.norm(x); y=np.cross(L,x)
    A=np.stack([x,y,L]).astype('f4')
    return p@A.T,v@A.T,c,L
def meas(n):
    t,p,v,i=rd(n); p,v,c,L=align(p,v)
    R=np.hypot(p[:,0],p[:,1]); e2=((p[:,0]+1j*p[:,1])/np.maximum(R,1e-6))**2; z=p[:,2]
    b=np.minimum(R.astype(int),30); cnt=np.bincount(b,minlength=31)[:20]
    a2=np.bincount(b,e2.real,31)[:20]+1j*np.bincount(b,e2.imag,31)[:20]; a2/=np.maximum(cnt,1)
    k=int(np.argmax(np.abs(a2[1:10])))+1
    o=dict(n=n,t=t*.978,peak=abs(a2[k]),rk=k,a2=np.abs(a2).tolist(),ph=float(np.angle(e2[(R>1)&(R<5)].sum())/2),L=L.tolist(),c=c.tolist())
    for lo,hi in ((0,3),(0,6),(2,12)):
        m=(R>=lo)&(R<hi); o['bk%d_%d'%(lo,hi)]=float(abs((z[m]*e2[m]).mean())); 
    m=(R<6)&(np.abs(z)<4); o['sz']=float(v[m,2].std()); vr=(p[m,0]*v[m,0]+p[m,1]*v[m,1])/R[m]; o['sr']=float(vr.std()); o['zrms']=float(z[m].std())
    o['rmed']=float(np.median(R)); return o
if __name__=='__main__':
    ns=range(int(sys.argv[1]),502,int(sys.argv[2]))
    with Pool(2) as P: r=P.map(meas,ns,chunksize=2)
    json.dump(r,open(sys.argv[3],'w'))
    for o in r[::max(1,len(r)//26)]: print(o['n'],*(f"{k}={o[k]:.3f}" for k in ('t','peak','bk0_3','bk0_6','bk2_12','sz','sr','zrms','rmed')),o['rk'],np.round(o['L'],3))
