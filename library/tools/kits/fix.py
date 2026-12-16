# rewrite external image paths in an assimp glb to files in a textures folder, write a .gltf next to them
import sys,os,pygltflib,ntpath
src,texdir,out=sys.argv[1:4]
g=pygltflib.GLTF2().load(src)
have={f.lower():f for f in os.listdir(texdir)}
for im in g.images:
    if im.uri:
        b=ntpath.basename(im.uri);f=have.get(b.lower())
        if not f:
            stem=os.path.splitext(b)[0].lower();f=next((v for k,v in have.items() if os.path.splitext(k)[0]==stem),None)
        print(b,'->',f) if not f else None
        if f:
            import base64,mimetypes
            data=open(os.path.join(texdir,f),'rb').read();mt='image/png' if f.lower().endswith('png') else 'image/jpeg'
            im.uri='data:'+mt+';base64,'+base64.b64encode(data).decode();im.mimeType=mt
        else:im.uri=None
g.convert_buffers(pygltflib.BufferFormat.DATAURI);g.save(out)
