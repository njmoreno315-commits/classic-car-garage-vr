"""Original workbench tool art; local Blender metres, glTF Y up. No external assets."""
import bpy, math, pathlib, sys, json, struct
from mathutils import Vector
out=pathlib.Path(sys.argv[sys.argv.index('--')+1]).resolve();out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials):bpy.data.materials.remove(m)
palette={'steel':((.58,.62,.66),.75,.29),'dark':((.032,.040,.045),0,.76),'red':((.57,.035,.06),.28,.35),'teal':((.055,.32,.39),.3,.43),'paper':((.94,.88,.74),0,.84),'orange':((.93,.27,.04),.03,.68),'violet':((.22,.12,.55),.02,.65),'gold':((.94,.62,.08),.04,.64)}
mats={}
for name,(rgb,metal,rough) in palette.items():
 m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*rgb,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough;mats[name]=m
groups={}
tool='paint'
def xyz(p):x,y,z=p;return (x,-z,y)
def add(o,name,mat):
 o.name=name;o.data.materials.append(mats[mat]);groups.setdefault((tool,mat),[]).append(o);return o
def box(name,p,d,mat,b=.002,rot=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(p));o=bpy.context.object;o.dimensions=(d[0],d[2],d[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.rotation_euler.y=rot
 if b:
  mod=o.modifiers.new('pressed edges','BEVEL');mod.width=b;mod.segments=1;bpy.ops.object.modifier_apply(modifier=mod.name)
 return add(o,name,mat)
def cyl(name,p,r,depth,mat,r2=None,axis='y',n=12):
 bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2 is None else r2,depth=depth,location=xyz(p));o=bpy.context.object
 if axis=='x':o.rotation_euler.y=math.pi/2
 return add(o,name,mat)
def torus(name,p,r,t,mat):
 bpy.ops.mesh.primitive_torus_add(major_segments=18,minor_segments=6,major_radius=r,minor_radius=t,location=xyz(p));return add(bpy.context.object,name,mat)
# Spray gun, clearly separated air cap, gravity feed cup, grip, trigger.
box('Cast red gun body',(0,.142,0),(.15,.057,.054),'red',.007)
cyl('Air cap',(-.095,.142,0),.022,.05,'steel',axis='x')
cyl('Nozzle',(-.131,.142,0),.012,.026,'steel',axis='x')
cyl('Nozzle dark bore',(-.146,.142,0),.007,.006,'dark',axis='x')
cyl('Paint feed',(.015,.184,0),.022,.035,'steel')
cyl('Tapered gravity cup',(.015,.241,0),.036,.09,'teal',.054)
cyl('Cup lid',(.015,.292,0),.057,.012,'steel')
box('Grip',(.045,.075,0),(.052,.13,.048),'dark',.006, -.23)
for y in [.035,.052,.069,.086]:box('Grip ribs',(.057,y,.024),(.026,.006,.008),'red',.001,-.23)
box('Trigger',(-.018,.093,0),(.018,.067,.021),'steel',.003,.35)
cyl('Air fitting',(.061,.01,0),.019,.02,'steel')
# Decal sheet: matte backing with raised original geometric badges.
tool='decal'
box('Backing sheet',(0,.006,0),(.29,.012,.21),'paper',.003)
for x,z,m in [(-.083,-.045,'orange'),(.065,-.045,'violet'),(-.012,.055,'gold')]:
 cyl('Sticker border',(x,.014,z),.045,.004,m,n=18)
 # original three-stripe motif in negative space
 for k in [-1,0,1]:box('Paper stripe',(x+k*.012,.017,z),(.006,.003,.043),'paper',.0005)
tool='repair'
box('Forged wrench shaft',(0,.014,0),(.205,.021,.037),'steel',.004)
box('Inset grip',(0,.027,0),(.122,.006,.019),'dark',.002)
# Open-end forged jaw, beveled segments (open at -X).
box('Jaw bridge',(-.105,.015,0),(.045,.025,.082),'steel',.005)
for z in [-.033,.033]:box('Jaw prong',(-.155,.015,z),(.069,.025,.025),'steel',.004)
torus('Ring end',(.132,.016,0),.031,.009,'steel')
# Bake transforms, one mesh per material per tool; each export separate.
for name in ['paint','decal','repair']:
 meshes=[]
 for (t,mat),objs in groups.items():
  if t!=name:continue
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs:o.select_set(True)
  bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();o=bpy.context.object;o.name=name+'_'+mat
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  if name=="paint":
   o.scale.z=.82; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
  meshes.append(o)
 bpy.ops.object.select_all(action='DESELECT')
 for o in meshes:o.select_set(True)
 bpy.context.view_layer.objects.active=meshes[0]
 bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,export_materials='EXPORT',export_yup=True)
bpy.context.scene.unit_settings.system='METRIC'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'workbench-tools.blend'),compress=True)
