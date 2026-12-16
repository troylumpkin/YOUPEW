import json,re,sys
C=json.load(open(sys.argv[1]))  # library/catalog.json
C['assets']=[a for a in C['assets'] if a.get('group')!='level' or a['kind']!='kit']
ES={'silla':'Chair','sillon':'Armchair','mesa_trabajo':'Workbench','mesa':'Table','librero':'Bookcase','lampara1':'Ceiling lamp','lampara2':'Floor lamp','lampara3':'Table lamp','lampara':'Lamp',
 'ventilador':'Fan','tele':'TV','estanteria':'Shelving','estante':'Shelf','cuadro':'Picture','caja_fusiles':'Rifle crate','caja':'Box','basura':'Rubbish','barril':'Barrel','almohada':'Cushion',
 'lavadora':'Washing machine','refrigerador':'Fridge','estufa':'Cooker','colchon':'Mattress','papel':'Toilet roll','palanca':'Lever','lavadero':'Laundry sink','lavabo':'Washbasin',
 'fusil':'Rifle (prop)','escaleras_pisina':'Pool ladder','escalera':'Ladder','cesta':'Basket','cables':'Cables','cofre':'Chest','anaquel':'Wall shelf','closet':'Wardrobe','cama':'Bed',
 'barandal':'Railing','columnas':'Columns','bigas':'Roof beams','alfonbra':'Rug','tasa_bano':'Toilet','cortinas':'Curtains','cortina':'Curtain','espejo':'Mirror','banera':'Bathtub',
 'bote_basura':'Bin','tapa':'Lid','tabla':'Plank','secadora':'Tumble dryer','foco':'Light bulb','puerta_r':'Fridge door','van':'Van','antenna':'TV aerial','al':'Shelf unit','casa':'House part'}
def nice(k):
    if k=='abandoned_house':return 'Abandoned house (whole, with windows and doors)'
    if k=='village_house':return 'Village house shell'
    if k.startswith('bld_'):n=re.sub(r'\D','',k);return 'City building '+(str(int(n)+1) if n else '1')
    if k.startswith('tree_'):n=re.sub(r'\D','',k);return 'Tree '+(str(int(n)+1) if n else '1')
    b=k[3:] if k.startswith('ab_') else k[4:]
    m=re.match(r'(.+?)(?:_(\d+))?$',b);base,num=m.group(1),m.group(2)
    if k.startswith('ab_'):name=ES.get(base,None)
    else:name=re.sub(r'(_\d+)+$','',b).replace('_',' ').capitalize()
    if not name:name='House piece '+base.upper()
    return name+(' '+str(int(num)+1) if num else '')
SRC={'buildings':('Buildings by Elbolilloduro (itch.io)','https://elbolilloduro.itch.io/buildings'),
 'trees':('Trees PSX by Elbolilloduro (itch.io)','https://elbolilloduro.itch.io/trees-psx'),
 'interior':('Objects Interior (Village) by Elbolilloduro (itch.io)','https://elbolilloduro.itch.io/objects-interiorvillage-alpha'),
 'abandoned':('Abandoned House by Elbolilloduro (itch.io)','https://elbolilloduro.itch.io/abandoned-house')}
TAG={'buildings':['building','exterior','city'],'trees':['tree','nature','exterior'],'interior':['interior','furniture'],'abandoned':['interior','abandoned']}
for p in ['buildings','trees','interior','abandoned']:
    st=json.load(open(f'/home/user/imp/lvl_{p}_stats.json'));J=json.load(open(f'/home/user/youpew/library/level/{p}.json'))
    for k,(pack,tb,ta) in st.items():
        m=J['m'][k];tags=list(TAG[p])
        if k in('abandoned_house','village_house'):tags=['building','house','exterior','interior']
        if k=='ab_van':tags=['vehicle','exterior']
        C['assets'].append(dict(id=k,name=nice(k),group='level',kind='kit',kit=p,file=f'level/{p}.json',sheet=f'level/{p}.webp',tris_before=tb,tris=ta,
            size_m=[round(m['hx']*2,2),round(m['hy'],2),round(m['hz']*2,2)],tags=tags,
            source=dict(pack=SRC[p][0],url=SRC[p][1],licence='CC0 (models); textures came with the pack, use them inside games only')))
for a in C['assets']:
    if a.get('kind')!='kit':a.setdefault('file','ps2_models.json');a.setdefault('sheet','../models.png')
import collections
cnt=collections.Counter();tot=collections.Counter(re.sub(r' \d+$','',a['name']) for a in C['assets'] if a.get('kind')=='kit')
for a in C['assets']:
    if a.get('kind')!='kit' or a['id'].startswith(('bld_','tree_')):continue
    b=re.sub(r' \d+$','',a['name']);cnt[b]+=1;a['name']=b+(f' {cnt[b]}' if tot[b]>1 else '')
C['groups']=[g for g in C['groups'] if g['id']!='level']+[dict(id='level',title='Street props and cars')]
C['groups']+= [dict(id='kit_'+p,title=t) for p,t in [('buildings','City buildings'),('trees','Trees'),('interior','Village house and furniture'),('abandoned','Abandoned house and contents')]]
for a in C['assets']:
    if a.get('kind')=='kit':a['group']='kit_'+a['kit']
json.dump(C,open(sys.argv[1],'w'),indent=1)
print(len(C['assets']))
