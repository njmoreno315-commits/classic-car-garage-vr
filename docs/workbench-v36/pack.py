import struct,json,base64,pathlib
p=pathlib.Path(__file__).parent/'output';rows={};ids={'steel':0,'dark':1,'red':2,'teal':3,'paper':4,'orange':5,'violet':6,'gold':7}
for tool in ['paint','decal','repair']:
 b=(p/(tool+'.glb')).read_bytes();n,t=struct.unpack_from('<II',b,12);g=json.loads(b[20:20+n]);data=28+n
 def read(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];off=data+v.get('byteOffset',0)+a.get('byteOffset',0);count=a['count']*(3 if a['type']=='VEC3' else 1);fmt={5126:'f',5123:'H',5125:'I'}[a['componentType']];return struct.unpack_from('<'+fmt*count,b,off)
 rows[tool]=[]
 for node in g['nodes']:
  assert not any(k in node for k in ('translation','rotation','scale','matrix')),node
  for prim in g['meshes'][node['mesh']]['primitives']:
   pos=read(prim['attributes']['POSITION']);norm=read(prim['attributes']['NORMAL']);idx=read(prim['indices']);verts=len(pos)//3
   assert len(norm)==len(pos) and max(idx)<verts and max(abs(x) for x in norm)<=1.001
   for i in range(0,len(pos),3):
    x,y,z=pos[i:i+3];assert abs(x)<=.20 and -.001<=y<=.34 and abs(z)<=.16,(tool,x,y,z)
   qp=[round(x*10000) for x in pos];qn=[max(-32767,min(32767,round(x*32767))) for x in norm];packed=struct.pack('<'+'h'*len(qp)+'h'*len(qn)+'H'*len(idx),*qp,*qn,*idx)
   rows[tool].append([ids[g['materials'][prim['material']]['name']],verts,len(idx),base64.b64encode(packed).decode()])
 print(tool,'materials',len(rows[tool]),'triangles',sum(r[2]//3 for r in rows[tool]),'encoded bytes',sum(len(r[3]) for r in rows[tool]))
 assert len(rows[tool])<=(2 if tool=='repair' else 4)
(p/'packed.json').write_text(json.dumps(rows,separators=(',',':')))
