"""Original Moreno VR workshop pilot P1. Run with existing native Blender.
blender -b --factory-startup --disable-autoexec --python build_workshop.py -- <output_dir>
The preview stage is deliberately excluded from the exported runtime model.
"""
import bpy, math, sys, json, struct, pathlib
from mathutils import Vector
OUT = pathlib.Path(sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else ".").resolve()
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
parts = {}
def material(name, color, rough, metal):
    m=bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    m.diffuse_color=(*color,1)
    return m
red=material('P1_01_Oxblood_Powdercoat',(0.26,0.035,0.028),.36,.22)
dark=material('P1_02_Charcoal_Steel',(0.048,.056,.061),.49,.33)
steel=material('P1_03_Brushed_Steel',(.42,.45,.48),.30,.82)
cream=material('P1_04_Warm_Enamel',(.65,.52,.34),.55,.05)
mats=[red,dark,steel,cream]
def collect(o,name,mat,group):
    o.name=name; o.data.materials.append(mat); parts.setdefault((group,mat.name),[]).append(o); return o
def box(name,pos,dim,mat,group='bench',bevel=0,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    o=bpy.context.object; o.dimensions=dim; o.rotation_euler[1]=rot
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('single chamfer','BEVEL'); b.width=bevel;b.segments=1;b.affect='EDGES'
        bpy.ops.object.modifier_apply(modifier=b.name)
    return collect(o,name,mat,group)
def cyl(name,pos,r,depth,mat,group='bench',axis='z',verts=10):
    rot={'x':(0,math.pi/2,0),'y':(math.pi/2,0,0),'z':(0,0,0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=depth,location=pos,rotation=rot)
    o=bpy.context.object
    return collect(o,name,mat,group)
# Workbench: 2.4m wide, 0.68m deep, 0.96m tall. Front faces -Y.
# Red cabinet and an open mechanic's bay.
box('left_lower_cabinet',(-.69,0,.47),(.98,.64,.86),red,bevel=.012)
box('toe_kick',(-.69,0,.055),(1,.61,.11),dark)
for i in range(5):
    z=.19+i*.151
    box('drawer_%02d'%i,(-.69,-.335,z),(.89,.055,.140),red)
    box('drawer_pull_%02d'%i,(-.69,-.385,z+.017),(.47,.034,.028),steel)
    for x in [-.89,-.49]:
        box('pull_post',(x,-.365,z+.017),(.025,.043,.035),steel)
for x in [.17,1.12]:
    for y in [-.27,.27]:
        box('bench_leg',(x,y,.47),(.075,.075,.89),dark)
        box('leg_foot',(x,y,.03),(.13,.13,.036),dark)
box('right_lower_shelf',(.68,0,.21),(1.0,.53,.052),dark,bevel=.005)
box('back_stretcher',(.65,.265,.71),(1.02,.06,.085),dark)
box('worktop',(0,0,.945),(2.4,.69,.10),cream,bevel=.014)
box('steel_front_edge',(0,-.353,.945),(2.37,.025,.07),steel)
# Upper hutch: shallow, wall-hugging tool board plus red end stiles.
box('pegboard',(0,.285,1.45),(2.28,.05,.89),dark,bevel=.007)
for x in [-1.13,1.13]:
    box('hutch_upright',(x,.22,1.45),(.08,.18,.98),red)
box('hutch_cap',(0,.195,1.925),(2.4,.23,.09),red,bevel=.009)
box('upper_shelf',(0,.173,1.76),(2.20,.22,.045),steel)
# Pegboard detail: small steel pegs as shallow squares, not a texture/extra material.
for ix in range(9):
    for iz in range(3):
        x=-.96+ix*.24; z=1.10+iz*.18
        box('peg',(x,.249,z),(.018,.018,.018),steel)
# Three shallow storage tins, sockets and original hand-tool silhouettes.
for i,x in enumerate([-.78,-.42,-.06]):
    box('parts_bin',(x,.16,1.80),(.26,.16,.06),red)
for i,x in enumerate([.25,.36,.47,.58,.69]):
    cyl('socket_%d'%i,(x,.15,1.805),.03+i*.002,.065,steel,verts=8)
# Flat tool silhouettes: wrenches and screwdriver, original geometry.
for i,x in enumerate([-.87,-.69,-.51]):
    z=1.44; length=.19+i*.035
    box('wrench_shank',(x,.215,z),(.035,.035,length),steel)
    cyl('wrench_ring',(x,.215,z+length*.48),.047,.038,steel,axis='y',verts=10)
    # Open-ended head silhouette: fork base and two jaws, no detailed holes required at VR distance.
    box('wrench_fork',(x,.215,z-length*.50),(.09,.038,.030),steel)
    for dx in [-.034,.034]:
        box('wrench_jaw',(x+dx,.215,z-length*.50-.026),(.022,.038,.062),steel)
for i,x in enumerate([-.12,.04,.20]):
    box('screwdriver_shaft',(x,.215,1.43),(.018,.027,.18),steel)
    box('screwdriver_handle',(x,.21,1.28),(.057,.054,.12),red)
# Small bench vise at the right back; deliberately sparse.
box('vise_base',(.91,.13,1.025),(.27,.25,.055),dark,bevel=.005)
box('vise_body',(.91,.13,1.10),(.22,.15,.15),red,bevel=.012)
for x in [.84,.98]: box('vise_jaw',(x,.13,1.19),(.052,.17,.065),steel)
cyl('vise_screw',(.91,-.015,1.11),.026,.18,steel,axis='y',verts=8)
box('vise_handle',(.91,-.11,1.11),(.18,.022,.022),steel,rot=.28)
# Independent overhead steel fixture (named group), fits above the hutch.
# This is geometry only: any runtime light is a separate integration decision.
box('fixture_mount_plate',(0,.285,2.11),(1.73,.08,.10),dark,'fixture')
for x in [-.74,.74]:
    box('fixture_arm',(x,.14,2.11),(.045,.31,.05),steel,'fixture')
box('fixture_housing',(0,-.02,2.095),(1.83,.20,.10),steel,'fixture',bevel=.008)
box('fixture_diffuser',(0,-.02,2.038),(1.69,.16,.026),cream,'fixture',bevel=.004)
for x in [-.9,.9]: box('endcap',(x,-.02,2.095),(.045,.20,.102),dark,'fixture')
# Batch static geometry by logical part group and shared material, preserving origin/metres.
asset_objs=[]
for (group,mname),objs in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.join()
    obj=bpy.context.object; obj.name=f'P1_{group}_{mname.split("_",2)[2]}'
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    # Triangulate explicitly for reproducible metrics and GLB export.
    mod=obj.modifiers.new('runtime triangles','TRIANGULATE'); bpy.ops.object.modifier_apply(modifier=mod.name)
    # Keep exactly one material slot on each logical batch.
    m=obj.data.materials[0]
    obj.data.materials.clear(); obj.data.materials.append(m)
    for p in obj.data.polygons: p.material_index=0
    asset_objs.append(obj)
tris=sum(len(obj.data.polygons) for obj in asset_objs)
assert tris<=2000, f'triangle budget exceeded: {tris}'
bpy.ops.object.select_all(action='DESELECT')
for o in asset_objs: o.select_set(True)
bpy.context.view_layer.objects.active=asset_objs[0]
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'workshop-p1.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'workshop-p1.glb'),export_format='GLB',use_selection=True,export_materials='EXPORT',export_yup=True)
# Preview-only studio floor, lights, camera. Not in saved asset source or exported GLB.
stage=material('preview_only_floor',(.12,.13,.14),.72,.08)
box('preview_stage',(0,0,-.035),(200,200,.06),stage,'preview')
world=bpy.data.worlds.new('Preview ambient');world.use_nodes=True
world.node_tree.nodes['Background'].inputs[0].default_value=(.25,.28,.32,1)
world.node_tree.nodes['Background'].inputs[1].default_value=.32
scene.world=world
def area(name,pos,power,color,size,target):
    ld=bpy.data.lights.new(name,'AREA');ld.energy=power;ld.color=color;ld.shape='DISK';ld.size=size
    o=bpy.data.objects.new(name,ld);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Key',(-3,-4,5),1200,(1,.83,.66),4,(0,0,1))
area('Fill',(3,-2,4),800,(.75,.85,1),3,(0,0,1))
area('Rim',(1,3,4),1400,(1,.58,.35),3,(0,0,1))
cam_dat=bpy.data.cameras.new('PreviewCamera');cam=bpy.data.objects.new('PreviewCamera',cam_dat);scene.collection.objects.link(cam)
cam.location=(3.35,-5.3,3.15);cam.rotation_euler=(Vector((0,0,1.06))-cam.location).to_track_quat('-Z','Y').to_euler()
cam_dat.type='ORTHO'; cam_dat.ortho_scale=3.25;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=64;scene.cycles.use_denoising=False
scene.render.resolution_x=1100;scene.render.resolution_y=920;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
scene.render.filepath=str(OUT/'workshop-p1-preview.png')
bpy.ops.render.render(write_still=True)
# Parse actual GLB JSON chunk for exported triangle/material counts, not just source totals.
raw=(OUT/'workshop-p1.glb').read_bytes()
magic,ver,size=struct.unpack_from('<4sII',raw)
assert magic==b'glTF' and ver==2 and size==len(raw)
n,typ=struct.unpack_from('<II',raw,12); assert typ==0x4e4f534a
g=json.loads(raw[20:20+n].decode('utf-8'))
export_tris=0; prims=0
for mesh in g['meshes']:
    for prim in mesh['primitives']:
        assert prim.get('mode',4)==4
        cnt=g['accessors'][prim['indices']]['count'] if 'indices' in prim else g['accessors'][prim['attributes']['POSITION']]['count']
        export_tris+=cnt//3;prims+=1
report={'source_triangles':tris,'export_triangles':export_tris,'glb_bytes':len(raw),'materials':len(g['materials']),'mesh_primitives':prims,'meshes':len(g['meshes']),'textures':len(g.get('textures',[])),'nodes':len(g['nodes']),'fixture_groups':['bench','fixture'],'units':'metres','bounds_expected_m':[2.4,.72,2.16],'blend_bytes':(OUT/'workshop-p1.blend').stat().st_size,'preview_bytes':(OUT/'workshop-p1-preview.png').stat().st_size}
assert export_tris<=2000 and report['materials']<=4 and len(raw)<=1048576
(OUT/'metrics.json').write_text(json.dumps(report,indent=2))
print('P1_METRICS',json.dumps(report))
