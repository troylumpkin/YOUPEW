import sys,json,numpy as np
sys.path.insert(0,__import__('os').path.dirname(__file__));from dec import load
_,O=load(sys.argv[1]);_,L=load(sys.argv[2])
def kind(k):
    if k.startswith(('sol','zom')):return 'character'
    if k in('rifle','shotgun','pistol','smg'):return 'weapon_fp'
    if k.endswith('_l'):return 'weapon_tp'
    if k=='arms':return 'arms'
    if k.startswith('car'):return 'vehicle'
    return 'prop'
stats={k:(kind(k),len(O[k]['i']),len(L[k]['i'])) for k in L}
SRC={'character':('Characters PSX by Elbolilloduro (itch.io)','Free for any project, no credit needed; the pack itself may not be re-uploaded'),
 'weapon':('PSX-Weapons Assets [Free Pack] by Kuptchi (itch.io)','Free to use for anything without credit; not to be resold'),
 'arms':('PSX First Person Arms by drillimpact (itch.io)','CC0'),
 'vehicle':('PSX Style Cars by GGBot (itch.io)','CC0 1.0'),
 'prop':('PSX style urban stacked pack by valsekamerplant (itch.io)','CC0')}
NAMES={'sol0':'Soldier A','sol1':'Soldier B','sol2':'Soldier C','sol3':'Soldier D','sol4':'Soldier E (heavy)','sol5':'Soldier F',
 'zom0':'Zombie A','zom1':'Zombie B','zom2':'Zombie C','zom3':'Zombie D (hunched)','zom4':'Zombie E (big)','zom5':'Zombie F',
 'rifle':'Assault rifle (first person)','shotgun':'Pump shotgun (first person)','pistol':'Pistol (first person)','smg':'SMG (first person)',
 'rifle_l':'Assault rifle (held by enemies)','shotgun_l':'Pump shotgun (held by enemies)','pistol_l':'Pistol (held by enemies)','smg_l':'SMG (held by enemies)',
 'arms':'First-person gloved arms','car0':'Car: sedan','car1':'Car: hatchback','car2':'Car: estate','car3':'Car: small coupe','car4':'Car: van',
 'jersey':'Concrete jersey barrier','jersey2':'Jersey barrier (detailed)','cone':'Traffic cone','barrel':'Traffic drum','dumpster':'Dumpster',
 'trashcan':'Bin','trashbag':'Bin bags','barrier':'Road barrier','aframe':'A-frame sign','bollard':'Bollard'}
GRP={'character':'enemies','weapon_fp':'weapons','weapon_tp':'weapons','arms':'player','vehicle':'level','prop':'level'}
RIG=['pelvis','spine','head','hip_l','knee_l','foot_l','hip_r','knee_r','foot_r','shoulder_l','elbow_l','hand_l','shoulder_r','elbow_r','hand_r']
assets=[]
for k,(c,tb,ta) in stats.items():
    m=L[k];P=m['p']+np.array([pt['bind'] for pt in m['meta']['parts']])[m['b']];mn,mx=P.min(0),P.max(0)
    s=SRC['weapon' if c.startswith('weapon') else c]
    a=dict(id=k,name=NAMES[k],group=GRP[c],kind=c,tris_before=tb,tris=ta,size_m=[round(float(x),3) for x in mx-mn],
           source=dict(pack=s[0],licence=s[1]))
    if c=='character':a['tags']=['zombie' if k.startswith('zom') else 'soldier','enemy','rigged'];a['rig']=RIG
    elif c=='weapon_fp':a['tags']=['weapon','first-person','3 parts: body, slide or pump, magazine']
    elif c=='weapon_tp':a['tags']=['weapon','third-person','goes in an enemy right hand']
    elif c=='arms':a['tags']=['player','rig: hand_r, forearm_r, hand_l, forearm_l']
    elif c=='vehicle':a['tags']=['vehicle','cover','level']
    else:a['tags']=['prop','cover' if k in('jersey','jersey2','barrier','dumpster','barrel') else 'decor','level']
    if ta==tb:a['note']='Already above the PS2 budget, kept as it is'
    assets.append(a)
cat=dict(version=1,title='YouPew mesh library',style='PS2',
  groups=[dict(id='enemies',title='Enemies'),dict(id='weapons',title='Weapons'),dict(id='player',title='Player'),dict(id='level',title='Level pieces')],
  texture='models.png (the game\'s model sheet, at the repo root)',meshes='ps2_models.json',assets=assets)
json.dump(cat,open(sys.argv[3],'w'),indent=1)
