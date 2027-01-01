import struct,json,base64,pathlib,sys
p=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve();b=(p/'pickup-c3-detail.glb').read_bytes()
n,t=struct.unpack_from('<II',b,12);g=json.loads(b[20:20+n]);data=28+n
def read(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];off=data+v.get('byteOffset',0)+a.get('byteOffset',0);count=a['count']*(3 if a['type']=='VEC3' else 1)
 fmt={5126:'f',5123:'H',5125:'I'}[a['componentType']];return struct.unpack_from('<'+fmt*count,b,off)
rows=[];maxerr=0
for node in g['nodes']:
 assert 'matrix' not in node and not any(k in node for k in ('translation','rotation','scale')),node
 for prim in g['meshes'][node['mesh']]['primitives']:
  pos=read(prim['attributes']['POSITION']);norm=read(prim['attributes']['NORMAL']);idx=read(prim['indices'])
  n=len(pos)//3;m=len(idx);assert max(idx)<n
  qp=[round(x*1000) for x in pos];qn=[round(x*32767) for x in norm]
  maxerr=max(maxerr,max(abs(x-q/1000) for x,q in zip(pos,qp)))
  packed=struct.pack('<'+'h'*len(qp)+'h'*len(qn)+'H'*m,*qp,*qn,*idx)
  name=g['materials'][prim['material']]['name'];mat={'C3_Satin_Chrome':0,'C3_Rubber_Pad':1,'C3_Rubber_Ribs':2}[name]
  rows.append([mat,n,m,base64.b64encode(packed).decode()])
  print(name,n,m//3,g['accessors'][prim['attributes']['POSITION']]['min'],g['accessors'][prim['attributes']['POSITION']]['max'])
(p/'packed.json').write_text(json.dumps(rows,separators=(',',':')))
print('maxerr',maxerr,'base64',sum(len(r[3]) for r in rows))
