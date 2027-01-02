import numpy as np
def clip_cells(P,N,U):
    """split one triangle along integer u and v lines so each piece sits inside one texture repeat"""
    polys=[(list(P),list(N),list(U))]
    for ax in(0,1):
        lo=int(np.floor(U[:,ax].min()+1e-6));hi=int(np.ceil(U[:,ax].max()-1e-6))
        new=[]
        for pp,nn,uu in polys:
            for k in range(lo,hi):
                # keep part with k<=u<=k+1
                cur=(pp,nn,uu)
                for side,lim in((1,k),(-1,k+1)):
                    p0,n0,u0=cur;rp,rn,ru=[],[],[]
                    m=len(u0)
                    for i in range(m):
                        a,b=i,(i+1)%m;da=(u0[a][ax]-lim)*side;db=(u0[b][ax]-lim)*side
                        if da>=-1e-9:rp.append(p0[a]);rn.append(n0[a]);ru.append(u0[a])
                        if (da>=-1e-9)!=(db>=-1e-9):
                            t=da/(da-db);rp.append(p0[a]+(p0[b]-p0[a])*t);rn.append(n0[a]+(n0[b]-n0[a])*t);ru.append(u0[a]+(u0[b]-u0[a])*t)
                    cur=(rp,rn,ru)
                if len(cur[0])>=3:new.append(cur)
        polys=new
    out=[]
    for pp,nn,uu in polys:
        for i in range(1,len(pp)-1):
            tri=[0,i,i+1];u=np.array([uu[j] for j in tri]);c=np.floor(u.mean(0)+1e-9)
            out.append((np.array([pp[j] for j in tri]),np.array([nn[j] for j in tri]),u-c))
    return out
