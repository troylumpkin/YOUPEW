"""Turn the Elbolilloduro level packs into YouPew library meshes: one rigid part each, metres, Y up, origin at floor centre,
textures packed into one sheet. Usage: python3 convert.py OUT_PREFIX"""
import sys,os,re,json,base64,unicodedata,numpy as np,trimesh
from PIL import Image
sys.path.insert(0,'/home/user/youpew/library/tools');sys.path.insert(0,'/home/user/imp')
from subdiv import subdivide,normals
from objs import load,collect,chain
OUT=sys.argv[1]
PK='/home/user/packs2/'
def slug(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode();return re.sub(r'[^a-z0-9]+','_',s.lower()).strip('_')
# ---------- choose the objects ----------
packs=[]
# Buildings (CC0)
s=load(PK+'Buildings/Buildings/Models/Buildings.glb')
packs.append(('buildings',s,1.0,collect(s,lambda c:'bld_'+slug(c[1]))))
# Trees (CC0 models)
s=load('/home/user/conv/trees.gltf')
packs.append(('trees',s,.01,collect(s,lambda c:'tree_'+slug(c[2]))))
# Village interior objects (CC0), centimetres
s=load('/home/user/conv/interior.gltf')
def rint(c):
    n=c[2]
    if n.startswith('House_Demo'):return 'village_house'
    return 'int_'+slug(n)
packs.append(('interior',s,.01,collect(s,rint)))
# Abandoned house (CC0)
s=load(PK+'Abandoned_House/Abandoned_House/Models/Abandoned_House.glb')
SKIP={'Colision','Telarañas','grass','Vecindario','Cylinder','Cylinder.001','Radio.001','Casa.005'}
HOUSE={'Ventanas','Base','Tuberias','Cajones_Puertas'}
def big(name):
    return name.startswith(('Casa_','Marco_P','Puerta','Piso','Pared','Patio','Pisina','m'))and not name.startswith('Puerta_R')
def rab(c):
    g=c[1]
    if g in SKIP:return None
    if g=='Ban':return None  # the .glb has no van body; the van comes from the .fbx below
    if g in HOUSE:return 'abandoned_house'
    if g=='Casa':return 'abandoned_house' if big(c[2]) else 'ab_'+slug(c[2])
    if g=='Reseptor_Señal':return 'ab_antenna'
    return 'ab_'+slug(c[2] if len(c)>2 else g)
packs.append(('abandoned',s,1.0,collect(s,rab)))
# ---------- gather triangles ----------
def tris_of(s,L,scale):
    out=[]
    for g,T in L:
        G=s.geometry[g];V=trimesh.transform_points(G.vertices,T)*scale;F=G.faces
        R=T[:3,:3];Ni=np.linalg.inv(R).T;N=G.vertex_normals@Ni.T;N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
        vis=G.visual;uv=getattr(vis,'uv',None);mat=getattr(vis,'material',None);img=None;col=(200,200,200)
        if mat is not None:
            img=getattr(mat,'baseColorTexture',None)
            if img is None:img=getattr(mat,'image',None)
            bc=getattr(mat,'baseColorFactor',None)
            if bc is None:bc=getattr(mat,'main_color',None)
            if bc is not None:col=tuple(int(x) for x in np.array(bc)[:3])
        if img is None and getattr(mat,'name','')=='Ban':col=(62,64,68)  # its texture is missing from the pack
        if np.linalg.det(R)<0:F=F[:,::-1]
        if img is None or uv is None:uv=np.zeros((len(V),2));key=('col',)+col;img=None
        else:key=('img',__import__('hashlib').md5(img.tobytes()).hexdigest())
        out.append((V[F],N[F],uv[F],key,img,col))
    return out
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
# the van: only the .fbx export has its body (its Ban.jpg texture is not in the pack, so the body takes its plain material colour)
s=load('/home/user/conv/abandoned_fbx.gltf')
packs.append(('abandoned',s,.01,collect(s,lambda c:'ab_van' if len(c)>2 and c[2]=='Ban' else None)))
objects={}
for pack,s,scale,O in packs:
    if scale is None:
        # trees: make the tallest about 9 m
        P=np.vstack([trimesh.transform_points(s.geometry[g].vertices,T) for L in O.values() for g,T in L]);scale=1.0
    for k,L in O.items():
        objects[k]=(pack,tris_of(s,L,scale))
# fold loose parts (drawers, doors, fan blades, lids) into the object they sit in
import re as _re
def stem(k):
    b=_re.sub(r'^(int|ab|bld|tree)_','',k);b=b.replace('blades','ventilator');return _re.split(r'_\d|_door|_blades',b)[0]
def bbox(T):
    P=np.vstack([t[0].reshape(-1,3) for t in T]);return P.min(0),P.max(0)
keys=[k for k in objects if k not in('abandoned_house','village_house') and not k.startswith(('bld_','tree_'))]
BB={k:bbox(objects[k][1]) for k in keys}
merged=set()
for a in sorted(keys,key=lambda k:np.prod(BB[k][1]-BB[k][0]+1e-3)):
    amn,amx=BB[a];best=None
    for b in keys:
        if b==a or b in merged or objects[b][0]!=objects[a][0] or stem(b)!=stem(a):continue
        bmn,bmx=BB[b];pad=(bmx-bmn)*.1+.02
        if (amn>=bmn-pad).all() and (amx<=bmx+pad).all() and np.prod(bmx-bmn+1e-3)>np.prod(amx-amn+1e-3):
            if best is None or np.prod(bmx-bmn)<np.prod(BB[best][1]-BB[best][0]):best=b
    if best:objects[best][1].extend(objects[a][1]);merged.add(a);BB[best]=bbox(objects[best][1])
for a in merged:del objects[a]
print('merged',len(merged))
# drop scene leftovers that are not useful on their own
DROP=_re.compile(r'^(ab_(casa_\d+|e|e_\d+|espejo|r_\d+|p|t|t_\d+|cables.*|bote_basura|columnas|r|por|bigas|por_\d+|a|palanca|tapa.*|lampara2_003|puerta_r.*|alfonbra)|int_ceiling_fan_blades.*)$')
for k in [k for k in objects if DROP.match(k)]:del objects[k]
# near copies: same kind of object with the same triangle count (rubbish piles, chairs turned another way)
seen2=set()
for k in [k for k in objects if k.startswith(('ab_','int_'))]:
    sig=(stem(k),sum(len(t[0]) for t in objects[k][1]))
    if sig in seen2:del objects[k]
    else:seen2.add(sig)
# drop exact duplicates (same triangle count and size)
seen={};uniq={}
for k,(pack,T) in objects.items():
    P=np.vstack([t[0].reshape(-1,3) for t in T]);e=tuple(np.round(np.sort(P.max(0)-P.min(0)),2));sig=(sum(len(t[0]) for t in T),e)
    if sig in seen:continue
    seen[sig]=k;uniq[k]=(pack,T)
print('objects',len(objects),'unique',len(uniq))
json.dump({k:[v[0],sum(len(t[0]) for t in v[1])] for k,v in uniq.items()},open(OUT+'_list.json','w'),indent=0)
import pickle;pickle.dump(uniq,open(OUT+'_raw.pkl','wb'))
