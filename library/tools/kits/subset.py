"""Cut a game kit out of a library kit: python3 subset.py library/level/<kit>.json kit_<kit>.json key1 key2 ...
Keeps the kit's whole texture sheet (copy library/level/<kit>.webp to kit_<kit>.webp next to it). Prints KSZ entries."""
import sys,json,base64
src,dst,*keys=sys.argv[1:];J=json.load(open(src));buf=base64.b64decode(J['d']);out=bytearray();M={}
def take(o,n):
    while len(out)%4:out.append(0)
    p=len(out);out.extend(buf[o:o+n]);return p
for k in keys:
    q=dict(J['m'][k]);nv,nc=q['nv'],q['nc']
    q['p']=take(q['p'],nv*6);q['n']=take(q['n'],nv*3);q['b']=take(q['b'],nv);q['i']=take(q['i'],nc*2);q['u']=take(q['u'],nc*4);M[k]=q
json.dump({'aw':J['aw'],'ah':J['ah'],'m':M,'d':base64.b64encode(bytes(out)).decode()},open(dst,'w'),separators=(',',':'))
print(json.dumps({k:[M[k]['hx'],M[k]['hy'],M[k]['hz']] for k in keys},separators=(',',':')))
