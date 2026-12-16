import json,base64,numpy as np
def load(path):
    J=json.load(open(path));buf=base64.b64decode(J['d']);M={}
    for k,q in J['m'].items():
        nv,nc=q['nv'],q['nc']
        p=np.frombuffer(buf,np.int16,nv*3,q['p']).reshape(-1,3)*q['s']
        n=np.frombuffer(buf,np.int8,nv*3,q['n']).reshape(-1,3)/127
        u=np.frombuffer(buf,np.uint16,nc*2,q['u']).reshape(-1,2)/65535
        b=np.frombuffer(buf,np.uint8,nv,q['b']);i=np.frombuffer(buf,np.uint16,nc,q['i'])
        M[k]=dict(meta={x:y for x,y in q.items() if x not in('nv','nc','s','p','n','u','b','i')},p=p.astype(np.float64),n=n.astype(np.float64),u=u.astype(np.float64),b=b.copy(),i=i.astype(np.int64).reshape(-1,3))
    return J,M
