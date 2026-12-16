"""Loop subdivision with creases for YouPew library meshes (one level = 4x triangles).
Hard edges (authored normal split + a fold, boundaries, non-manifold, sharp folds) stay sharp; curved areas get rounder."""
import numpy as np
def subdivide(P,N,UV,PART,F,crease_deg=38,hard_deg=70,smooth_w=1.0,return_linear=False):
    nv=len(P)
    # weld coincident vertices of the same part into topology ids
    key={};W=np.zeros(nv,int)
    for v in range(nv):
        k=(round(P[v,0],5),round(P[v,1],5),round(P[v,2],5),int(PART[v]))
        W[v]=key.setdefault(k,len(key))
    nw=len(key);WP=np.zeros((nw,3));WPART=np.zeros(nw,int)
    for v in range(nv):WP[W[v]]=P[v];WPART[W[v]]=PART[v]
    T=W[F];nf=len(T)
    fn=np.cross(WP[T[:,1]]-WP[T[:,0]],WP[T[:,2]]-WP[T[:,0]]);fa=np.linalg.norm(fn,axis=1);fnu=fn/np.maximum(fa,1e-12)[:,None]
    E={}
    for f in range(nf):
        for c in range(3):
            a,b=T[f,c],T[f,(c+1)%3]
            E.setdefault((min(a,b),max(a,b)),[]).append((f,c))
    cdot=np.cos(np.radians(crease_deg));hdot=np.cos(np.radians(hard_deg))
    crease={}
    for e,L in E.items():
        if len(L)!=2:crease[e]=True;continue
        (f0,c0),(f1,c1)=L;d=float(fnu[f0]@fnu[f1])
        # authored normals across the edge
        a0,b0=F[f0,c0],F[f0,(c0+1)%3];a1,b1=F[f1,c1],F[f1,(c1+1)%3]
        if W[a0]==W[b1]:pairs=((a0,b1),(b0,a1))
        else:pairs=((a0,a1),(b0,b1))
        split=any(N[i]@N[j]<.97 for i,j in pairs)
        crease[e]=d<hdot or (split and d<cdot)
    # adjacency
    nb=[[] for _ in range(nw)];cn=[[] for _ in range(nw)]
    for (a,b),L in E.items():
        nb[a].append(b);nb[b].append(a)
        if crease[(a,b)]:cn[a].append(b);cn[b].append(a)
    NP=np.zeros((nw,3))
    for v in range(nw):
        n=len(nb[v]);c=len(cn[v])
        if c>2 or n<3:NP[v]=WP[v]
        elif c==2:NP[v]=.75*WP[v]+.125*(WP[cn[v][0]]+WP[cn[v][1]])
        else:
            bt=3/16 if n==3 else 3/(8*n)
            NP[v]=(1-n*bt)*WP[v]+bt*WP[nb[v]].sum(0)
    eid={};EP=[];EPART=[]
    for (a,b),L in E.items():
        lin=.5*(WP[a]+WP[b])
        if crease[(a,b)]:p=lin
        else:
            (f0,c0),(f1,c1)=L;o0=T[f0,(c0+2)%3];o1=T[f1,(c1+2)%3]
            p=.375*(WP[a]+WP[b])+.125*(WP[o0]+WP[o1])
        eid[(a,b)]=nw+len(EP);EP.append(p);EPART.append(WPART[a] if WPART[a]==WPART[b] else min(WPART[a],WPART[b]))
    lin_orig=WP
    AP=np.vstack([NP,np.array(EP).reshape(-1,3)])
    # partial smoothing for hard-surface pieces: blend toward the flat split
    LP=np.vstack([WP,np.array([.5*(WP[a]+WP[b]) for (a,b) in E]).reshape(-1,3)])
    if smooth_w<1:AP=LP+(AP-LP)*smooth_w
    APART=np.concatenate([WPART,np.array(EPART,int)])
    # new faces, corner uvs, and per-corner crease flags on new edges
    NF=[];NUV=[];NCR=[]
    ek=lambda a,b:(min(a,b),max(a,b))
    for f in range(nf):
        a,b,c=T[f];ua,ub,uc=UV[f*3],UV[f*3+1],UV[f*3+2]
        ab,bc,ca=eid[ek(a,b)],eid[ek(b,c)],eid[ek(c,a)]
        uab,ubc,uca=(ua+ub)/2,(ub+uc)/2,(uc+ua)/2
        cab,cbc,cca=crease[ek(a,b)],crease[ek(b,c)],crease[ek(c,a)]
        NF+= [(a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca)]
        NUV+=[ua,uab,uca, uab,ub,ubc, uca,ubc,uc, uab,ubc,uca]
        NCR+=[(cab,False,cca),(cab,cbc,False),(False,cbc,cca),(False,False,False)]
    if return_linear:return AP,APART,np.array(NF),np.array(NUV),NCR,LP
    return AP,APART,np.array(NF),np.array(NUV),NCR
def normals(P,F,CR):
    """per-corner normals smoothed over faces around a vertex, not across crease edges"""
    nf=len(F);fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])  # area weighted
    par=list(range(nf*3))
    def find(x):
        while par[x]!=x:par[x]=par[par[x]];x=par[x]
        return x
    E={}
    for f in range(nf):
        for c in range(3):
            a,b=F[f,c],F[f,(c+1)%3];E.setdefault((min(a,b),max(a,b)),[]).append((f,c,CR[f][c]))
    for (a,b),L in E.items():
        if len(L)!=2 or L[0][2] or L[1][2]:continue
        (f0,c0,_),(f1,c1,_)=L
        u0=np.linalg.norm(fn[f0]);u1=np.linalg.norm(fn[f1])
        if u0>0 and u1>0 and fn[f0]@fn[f1]/(u0*u1)<np.cos(np.radians(80)):continue
        # corners of vertex a and b in both faces
        for v in(a,b):
            i0=f0*3+list(F[f0]).index(v);i1=f1*3+list(F[f1]).index(v);r0,r1=find(i0),find(i1)
            if r0!=r1:par[r0]=r1
    acc={}
    for i in range(nf*3):
        r=find(i);acc[r]=acc.get(r,0)+fn[i//3]
    CN=np.zeros((nf*3,3));G=np.zeros(nf*3,int)
    for i in range(nf*3):
        r=find(i);n=acc[r];CN[i]=n/max(np.linalg.norm(n),1e-12);G[i]=r
    return CN,G
