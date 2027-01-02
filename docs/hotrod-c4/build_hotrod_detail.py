"""Original T-Bucket Rod C4 static cabin detail set. Blender 4.3.2.
Run: blender -b --factory-startup --disable-autoexec --python build_hotrod_detail.py -- <output_directory>
Car-space metres: glTF/Three.js +X right, +Y up, +Z rear. No external assets.
"""
import bpy, math, sys, pathlib, json, struct
from mathutils import Vector
out=pathlib.Path(sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else ".").resolve()
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
def material(name,color,metal,rough):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    return m
chrome=material('C4_Satin_Chrome',(.55,.59,.62),.75,.28)
rubber=material('C4_Rubber_Pad',(.045,.048,.05),0,.84)
ridge=material('C4_Rubber_Ribs',(.11,.115,.12),0,.75)
groups={}
def box(name,pos,dims,mat,bev=0,theta=0):
    x,y,z=pos;w,h,d=dims
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,y));o=bpy.context.object;o.name=name
    o.dimensions=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.x=theta
    if bev:
        mod=o.modifiers.new('Small original pressed edge','BEVEL');mod.width=bev;mod.segments=1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(mat);groups.setdefault(mat.name,[]).append(o)
    return o
# Driver-space details: behind dash and above carpet, below existing wheel.
theta=-.43
for x,w,h in [(-.46,.12,.145),(-.23,.095,.16)]:
    cy,cz=.79,.56
    def local(y,z):return (x,cy+math.cos(theta)*y-math.sin(theta)*z,cz+math.sin(theta)*y+math.cos(theta)*z)
    box('Pedal pressed backing',local(0,0),(w,h,.025),chrome,.007,theta)
    box('Raised rubber face',local(0,.019),(w-.017,h-.016,.017),rubber,.006,theta)
    for yy in [-.045,-.022,0,.022,.045]:
        box('Molded grip rib',local(yy,.031),(w-.031,.008,.009),ridge,.002,theta)
    box('Pedal stem',local(-h*.45,-.035),(.026,.10,.025),chrome,.003,theta)
# Dash brightwork below the dials, and cream upholstery rolls, below seat top.
box('Pressed dash trim',(0,1.115,.458),(1.03,.019,.022),chrome,.004)
for x in [-.48,-.32,-.16,0,.16,.32,.48]:
    box('Pleated seat back seam',(x,1.165,1.628),(.014,.38,.018),ridge,.003,.16)
# Original turned-metal bezel around the speedometer face (glTF +Z toward driver).
bpy.ops.mesh.primitive_torus_add(major_segments=28,minor_segments=6,location=(-.34,-.463,1.28),rotation=(math.pi/2,0,0),major_radius=.09,minor_radius=.009)
o=bpy.context.object; o.name='Turned speedometer bezel';o.data.materials.append(chrome);groups.setdefault(chrome.name,[]).append(o)
meshes=[]
for name,objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();o=bpy.context.object;o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.data.calc_loop_triangles();meshes.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:o.select_set(True)
bpy.context.view_layer.objects.active=meshes[0]
bpy.context.scene.unit_settings.system='METRIC'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'hotrod-c4-detail.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out/'hotrod-c4-detail.glb'),export_format='GLB',use_selection=True,export_materials='EXPORT',export_yup=True)
glb=(out/'hotrod-c4-detail.glb').read_bytes();n,typ=struct.unpack_from('<II',glb,12);g=json.loads(glb[20:20+n]);tri=sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives'])
print('C4_METRICS',json.dumps({'triangles':tri,'materials':len(g['materials']),'primitives':sum(len(m['primitives']) for m in g['meshes']),'size':len(glb)}))
assert tri<=1600 and len(g['materials'])<=3
