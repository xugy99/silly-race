"""Surfaces, wheels and preview staging shared by the cartoon racers."""
import math
from pathlib import Path
import bpy
from mathutils import Euler,Vector
import kit
from hero_shapes import *

SHOTS=kit.ROOT/'GeneratedInput/previews'
def common():
    """Trim every racer uses. Colours are linear."""
    M=kit.material;return {
        'carbon':M('Carbon','carbon',(.018,.018,.02),.3,weave_mm=3),'under':M('UnderCarbon','carbon',(.018,.018,.02),.6,weave_mm=4),'black':M('Trim','plastic',(.012,.012,.014),.42),'gloss':M('GlossBlack','paint',(.006,.006,.008),.3,flake=0.),
        'void':M('Void','plastic',(.004,.004,.005),.8),'gap':M('PanelGap','plastic',(.003,.003,.003),.7),'rubber':M('Rubber','rubber',(.014,.014,.015),.72),'steel':M('Steel','metal',(.55,.56,.58),.28,1.),
        'dark_steel':M('DarkSteel','metal',(.11,.11,.12),.36,1.),'chrome':M('Chrome','chrome',(.78,.79,.8),.06,1.),'brake':M('BrakeDisc','metal',(.32,.31,.3),.38,1.),
        'leather':M('Leather','leather',(.02,.019,.02),.55),'white':M('White','paint',(.78,.76,.7),.3,flake=.0),'tail':M('TailLamp','lamp',(1.,.02,.01),.2,glow=2.5,role='brake')}

def wheel(name,at,radius,width,mats,side,face,spoke,ring,spokes=6,cover=False,tread=True,twist=.0,rim=.70):
    """Racing wheel. at is the hub, side is LEFT or RIGHT. mats: rubber, steel, brake. ring is the sidewall stripe."""
    top=empty(name,at);R,w=radius,width/2;q=R*rim
    # Tyre: bead, bulged sidewall, shoulder, three grooves. Shoulder blocks come from a small wave in the outline.
    # A tyre: sunken bead, bulged wall with a raised stripe, round shoulder, flat tread with sharp grooves.
    half=[(q*.985,w*.80),(q*1.01,w*.92),(q*1.06,w*.985),(q*1.12,w*1.01),(R*.885,w*1.0),(R*.94,w*.96),(R*.97,w*.90),(R*.987,w*.82)]
    crown=[(R*.996,w*.70),(R*.998,w*.60),(R*.975,w*.59),(R*.975,w*.52),(R*1.0,w*.51),(R*1.0,w*.10),(R*.978,w*.09),(R*.978,-w*.09),(R*1.0,-w*.10),(R*1.0,-w*.51),(R*.975,-w*.52),(R*.975,-w*.59),(R*.998,-w*.60),(R*.996,-w*.70)]
    prof=half+(crown if tread else [(R*.998,w*.6),(R,0),(R*.998,-w*.6)])+[(r,-o) for r,o in reversed(half)];last=len(prof)-1
    cut=lambda i,k:-.0045*(k%5==0) if tread and (6<=i<=8 or last-8<=i<=last-6) else 0
    tyre=lathe(name+'_tyre',prof,[mats['rubber']],top,at,steps=160,wave=cut,sharp=40)
    band=lambda a,b,m,n:lathe(name+n,[(a,side*(w*1.004)),(a+.001,side*(w*1.014+.0012)),((a+b)/2,side*(w*1.012+.002)),(b-.001,side*(w*1.012+.0012)),(b,side*w*1.0)],[m],top,at,steps=96)
    band(q*1.10,q*1.10+R*.030,ring,'_stripe')
    lathe(name+'_barrel',[(q*.99,w*.86),(q*1.0,w*.80),(q*.93,w*.68),(q*.90,w*.2),(q*.90,-w*.5),(q*.95,-w*.78),(q*1.0,-w*.84),(q*.99,-w*.9)],[mats['dark_steel']],top,at,steps=96)
    lathe(name+'_lip',[(q*.90,side*w*.62),(q*.955,side*w*.80),(q*.985,side*w*.93),(q*1.015,side*w*.95),(q*1.02,side*w*.86)],[face],top,at,steps=128)['faces']='set'
    lathe(name+'_disc',[(q*.30,side*w*.05),(q*.30,side*w*.17),(q*.80,side*w*.17),(q*.80,side*w*.05),(q*.30,side*w*.05)],[mats['brake']],top,at,steps=96)
    c=Vector(at);out=side*w
    for k in range(spokes):
        # Each spoke is a tapered blade that dishes in toward the hub.
        a=TAU*k/spokes;rows=[]
        for t in (0,.18,.45,.75,1.):
            r=q*(.14+.83*t);half_w=q*(.13-.045*math.sin(math.pi*t)+.06*max(0,t-.7));dish=out*(.80-.24*(1-t)**1.6+.10*t);deep=.020;aa=a+twist*t;d=Vector((math.cos(aa),0,math.sin(aa)));s=Vector((-math.sin(aa),0,math.cos(aa)));y=Vector((0,1,0))
            rows.append([c+d*r+s*(half_w*u)+y*(dish-side*deep*v) for u,v in ((-1,.75),(-.86,.15),(-.35,.0),(-.12,.32),(.12,.32),(.35,.0),(.86,.15),(1,.75),(.7,1.4),(-.7,1.4))])
        skin(f'{name}_spoke{k}',rows,[spoke],top,levels=2,crease_cols={2:.5,5:.5,0:.4,7:.4})
    lathe(name+'_hub',[(0,out*.80),(q*.10,out*.80),(q*.125,out*.76),(q*.14,out*.66),(q*.19,out*.62),(q*.21,out*.55),(q*.21,out*.3)],[face],top,at,steps=48)
    lathe(name+'_nut',[(0,out*.93),(q*.05,out*.93),(q*.065,out*.90),(q*.07,out*.78)],[ring],top,at,steps=6,sharp=20)
    for k in range(5):
        a=TAU*(k+.5)/5;p=c+Vector((math.cos(a)*q*.165,out*.665,math.sin(a)*q*.165));lathe(f'{name}_bolt{k}',[(0,side*.012),(q*.018,side*.012),(q*.022,side*.008),(q*.022,-side*.01)],[mats['steel']],top,p,steps=12)
    if cover:
        for k in range(cover):
            a=TAU*k/cover;d=Vector((math.cos(a),0,math.sin(a)));s=Vector((-math.sin(a),0,math.cos(a)));y=Vector((0,out,0));rows=[[c+d*r+s*h*q+y*z for h,z in ((-.05,.95),(.03,1.0),(.10,.93),(.02,.88))] for r in (q*.5,q*.75,q*.97)]
            skin(f'{name}_blade{k}',rows,[ring],top,levels=1)
    return top

def caliper(parent,at,radius,mat,side,turn=.6):
    """Sits still on the body, inside the wheel."""
    a=turn;c=Vector(at);r=radius*.5;p=c+Vector((math.cos(a)*r,side*.022,math.sin(a)*r));return box('Caliper',(.052,.05,radius*.42),p,mat,parent,Euler((0,-a,0)),.012)

def hide(objects,off):
    for o in objects:o.hide_render=off
def stage(out,pilot,eye,look,fov=82,views=('front','side','rear','top'),inside=True,extra=(),size=(1200,675),samples=32,length=3.3,tall=None,rig_height=1.77):
    """Outside views without the cockpit parts, then the driver's view without the pilot. pilot: material names."""
    top={n:bpy.data.objects.get(n) for n in('Cockpit','SteeringWheel')};inner=[o for t in top.values() if t for o in [t,*t.children_recursive]];lens=36/(2*math.tan(math.radians(fov/2)))
    hide(inner,True)
    k=max(length/3.3,rig_height/1.9);h=.70*k if tall is None else tall;frame={'front':((5.2*k,3.1*k,1.15*k),(0,0,h),50),'low':((3.6*k,1.5*k,.42*k),(.2*k,0,h*.8),42),'side':((.15,7*k,.95*k),(0,0,h),50),'rear':((-4.9*k,3.3*k,1.55*k),(-.1,0,h),50),'top':((2.6*k,2.4*k,3.9*k),(0,0,h*.7),45),'nose':((3.2*k,.7*k,.8*k),(1.0*k,0,h*.55),50),'close':((1.9,1.35,h+.75),(0,0,h+.25),50),'back':((-5*k,-1.2*k,1.0*k),(0,0,h),50)}
    if views or extra:kit.preview(out,(),size,samples,[(v,*frame[v]) for v in views]+list(extra))
    hide(inner,False)
    if inside:
        gone=[o for o in bpy.data.objects if o.type=='MESH' and o not in inner and o.data.materials and all(m and m.name in pilot for m in o.data.materials)];hide(gone,True)
        kit.preview(out,(),size,samples,[('cockpit',eye,look,lens)]);hide(gone,False)
def one_sided():
    """Hide back faces in the preview, as Unreal does, so an inside-out part shows as a hole here too."""
    for m in bpy.data.materials:
        if not m.use_nodes or '"glass"' in m.get('octane',''):continue
        t=m.node_tree;out=next((n for n in t.nodes if n.type=='OUTPUT_MATERIAL'),None)
        if not out or not out.inputs['Surface'].links:continue
        mix=t.nodes.new('ShaderNodeMixShader');t.links.new(t.nodes.new('ShaderNodeNewGeometry').outputs['Backfacing'],mix.inputs[0]);t.links.new(out.inputs['Surface'].links[0].from_socket,mix.inputs[1]);t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],out.inputs['Surface'])
def run(key,build,rig,pilot,length=None,tall=None):
    """Script entry. Words after --: export, quiet (no pictures), views=front,low,nose,side,rear,back,top,cockpit, out=FOLDER."""
    import sys
    words=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [];get=lambda k,d:next((w[len(k)+1:] for w in words if w.startswith(k+'=')),d)
    build();views=get('views','front,low,side,rear,top,cockpit').split(',')
    print('TURNED',key,face_out(bpy.data.objects))
    if 'export' in words or not words:kit.export(key,rig)
    if 'quiet' in words:return
    one_sided()
    x,y,z=[v/100 for v in rig['eye']];eye=Vector((x,-y,z));a=math.radians(rig['eye_pitch']);look=eye+Vector((math.cos(a),0,math.sin(a)))
    stage(get('out',str(SHOTS/key)),pilot,eye,look,rig['eye_fov'],[v for v in views if v!='cockpit'],'cockpit' in views,length=length or rig['size'][0]/100,tall=tall,rig_height=rig['size'][2]/100)
