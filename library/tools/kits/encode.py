import sys,json,base64,pickle,numpy as np
from PIL import Image
sys.path.insert(0,'/home/user/youpew/library/tools');sys.path.insert(0,'/home/user/imp')
from subdiv import subdivide,normals
from convert_clip import clip_cells
SZ={'buildings':128};OUT=sys.argv[1];uniq=pickle.load(open(OUT+'_raw.pkl','rb'))
# ---------- per object: clip repeats, collect texture keys ----------
objs={};imgs={}
for k,(pack,T) in uniq.items():
    tri=[]
    for P,N,U,key,img,col in T:
        if key[0]=='img':imgs.setdefault(key,(img,pack))
        else:imgs.setdefault(key,(None,pack))
        for i in range(len(P)):
            u=U[i]
            if key[0]=='img' and (np.floor(u.min(0)+1e-6)!=np.ceil(u.max(0)-1e-6)-1).any():
                pieces=clip_cells(P[i],N[i],u)
            else:
                c=np.floor(u.mean(0)) if key[0]=='img' else np.zeros(2);pieces=[(P[i],N[i],u-c)]
            for p,n,uu in pieces:tri.append((p,n,np.clip(uu,0,1),key))
    objs[k]=(pack,tri)
def run(PACK):
    used={t[3] for k,(p,tri) in objs.items() if p==PACK for t in tri}
    # ---------- texture sheet ----------
    def tsize(img,pack):
        if img is None:return (8,8)
        m=SZ.get(pack,128)
        w,h=img.size;sc=min(1,m/max(w,h));return (max(8,int(2**round(np.log2(w*sc)))),max(8,int(2**round(np.log2(h*sc)))))
    items=sorted([kv for kv in imgs.items() if kv[0] in used],key=lambda kv:-tsize(*kv[1])[1])
    W=1024 if len(items)<40 else 2048;x=y=rowh=0;place={}
    for key,(img,pack) in items:
        w,h=tsize(img,pack)
        if x+w>W:x=0;y+=rowh;rowh=0
        place[key]=(x,y,w,h);x+=w;rowh=max(rowh,h)
    H=int(2**np.ceil(np.log2(y+rowh)))
    sheet=Image.new('RGBA',(W,H),(0,0,0,0))
    for key,(img,pack) in items:
        x,y,w,h=place[key]
        if img is None:sheet.paste(Image.new('RGBA',(w,h),tuple(key[1:4])+(255,)),(x,y))
        else:sheet.paste(img.convert('RGBA').resize((w,h),Image.LANCZOS),(x,y))
    sheet.save(OUT+'_'+PACK+'.webp',quality=90,method=6);print('sheet',W,H,len(place),'textures')
    # ---------- meshes ----------
    buf=bytearray();M={};stats={}
    def put(a):
        while len(buf)%4:buf.append(0)
        o=len(buf);buf.extend(a.tobytes());return o
    for k,(pack,tri) in objs.items():
        if pack!=PACK:continue
        P=np.array([t[0] for t in tri]).reshape(-1,3);N=np.array([t[1] for t in tri]).reshape(-1,3);UV=[]
        for p,n,u,key in tri:
            x,y,w,h=place[key]
            for c in u:UV.append(((x+.5+c[0]*(w-1))/W,(y+.5+(1-c[1])*(h-1))/H))
        UV=np.array(UV)
        mn=P.min(0);mx=P.max(0);P-= [ (mn[0]+mx[0])/2, mn[1], (mn[2]+mx[2])/2 ]
        F=np.arange(len(P)).reshape(-1,3);B=np.zeros(len(P),int);tb=len(F)
        VP,VN,VB,IDX,U2=P,N,B,F.reshape(-1),UV;done=False
        if tb*4<=8000:
            AP,APART,NF,NUV,NCR,LP=subdivide(P,N,UV,B,F,crease_deg=62,hard_deg=80,smooth_w=.7,return_linear=True)
            size=np.linalg.norm(P.max(0)-P.min(0));fnn=np.cross(LP[NF[:,1]]-LP[NF[:,0]],LP[NF[:,2]]-LP[NF[:,0]]);vn_=np.zeros_like(LP)
            for c_ in range(3):np.add.at(vn_,NF[:,c_],fnn)
            vn_/=np.maximum(np.linalg.norm(vn_,axis=1),1e-12)[:,None];moved=(np.abs(((AP-LP)*vn_).sum(1))>size*.002).mean()
            if moved>.015:
                CN,G=normals(AP,NF,NCR);gid={};vp=[];vn=[];idx=[]
                for i in range(len(NF)*3):
                    g=G[i]
                    if g not in gid:v=NF[i//3][i%3];gid[g]=len(vp);vp.append(AP[v]);vn.append(CN[i])
                    idx.append(gid[g])
                if len(vp)<65536:VP,VN,VB,IDX,U2=np.array(vp),np.array(vn),np.zeros(len(vp),int),np.array(idx),NUV;done=True
        if not done:
            # flat pieces gain nothing from extra triangles: keep them, sharing corners
            key={};vp=[];vn=[];idx=[];uu=[]
            for i in range(len(P)):
                kk=(tuple(np.round(P[i],4)),tuple(np.round(N[i],2)),tuple(np.round(UV[i],5)))
                if kk not in key:key[kk]=len(vp);vp.append(P[i]);vn.append(N[i])
                idx.append(key[kk])
            VP,VN,VB,IDX,U2=np.array(vp),np.array(vn),np.zeros(len(vp),int),np.array(idx),UV
        if len(VP)>=65536:print('skip',k,len(VP));continue
        s=np.abs(VP).max()/32767;e=VP.max(0)-VP.min(0)
        q=dict(nv=len(VP),nc=len(IDX),s=s,parts=[dict(a=[0,0,0],d=[0,1,0],bind=[0,0,0])],hx=round(float(e[0]/2),3),hy=round(float(e[1]),3),hz=round(float(e[2]/2),3))
        q['p']=put(np.round(VP/s).astype(np.int16));q['n']=put(np.clip(np.round(np.nan_to_num(VN)*127),-127,127).astype(np.int8))
        q['b']=put(VB.astype(np.uint8));q['i']=put(IDX.astype(np.uint16));q['u']=put(np.clip(np.round(U2*65535),0,65535).astype(np.uint16))
        M[k]=q;stats[k]=(pack,tb,len(IDX)//3)
    json.dump({'aw':W,'ah':H,'m':M,'d':base64.b64encode(bytes(buf)).decode()},open(OUT+'_'+PACK+'.json','w'),separators=(',',':'))
    json.dump(stats,open(OUT+'_'+PACK+'_stats.json','w'))
    print('models',len(M),'bytes',len(buf))
    
for PK in ['buildings','trees','interior','abandoned']:run(PK)
