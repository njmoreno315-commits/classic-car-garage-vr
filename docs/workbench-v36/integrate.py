"""Apply only to verified v36 main with v35 workbench placeholders; keeps benchTool interaction contract."""
from pathlib import Path
import json,sys
p=Path(__file__).parent;s=(p/'base.html').read_text()
a=s.index('function benchPart(');b=s.index('/* the menu that floats over the bench',a)
data=json.loads((p/'output/packed.json').read_text())
new='''/* v37 original Blender workbench art, packed offline; one mesh per material.
   The existing benchTool pad, invisible target, tag, action and menu stay unchanged. */
var BENCH_ART_PACKED='''+json.dumps(data,separators=(',',':'))+''';
function addBenchArt(parent,tool){
  var materials=[mat(0xc9ced6,.3,1),mat(0x2b2f3a,.7),mat(0xc8283a,.5),mat(0x1f7a8c,.4,1),mat(0xf3efe4,.9),mat(0xff7b2e,.6),mat(0x5b4bc4,.6),mat(0xffc53d,.6)];
  BENCH_ART_PACKED[tool].forEach(function(row){
    var raw=atob(row[3]), buf=new ArrayBuffer(raw.length), bytes=new Uint8Array(buf);
    for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    var v=new DataView(buf), n=row[1], count=row[2], pos=new Float32Array(n*3), norm=new Float32Array(n*3), ix=new Uint16Array(count);
    for(var i=0;i<n*3;i++){ pos[i]=v.getInt16(i*2,true)/10000; norm[i]=v.getInt16(n*6+i*2,true)/32767; }
    for(var i=0;i<count;i++)ix[i]=v.getUint16(n*12+i*2,true);
    var geo=new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.BufferAttribute(pos,3));geo.setAttribute("normal",new THREE.BufferAttribute(norm,3));geo.setIndex(new THREE.BufferAttribute(ix,1));geo.computeBoundingBox();geo.computeBoundingSphere();
    var mesh=new THREE.Mesh(geo,materials[row[0]]); parent.add(mesh);
  });
}
benchTool("paint","🎨 PAINT",0x25a7ad,3.95,function(a){addBenchArt(a,"paint");});
benchTool("decal","🏷️ DECALS",0xff8a2e,4.62,function(a){addBenchArt(a,"decal");});
benchTool("repair","🔧 REPAIR",0xe63b4e,5.22,function(a){addBenchArt(a,"repair");});
'''
s=s[:a]+new+s[b:]
assert s.count('VR BEST v36')==1
s=s.replace('VR BEST v36','VR BEST v37')
# Existing footer on branch still displays version 34; align with the runtime.
s=s.replace('Version 34</p>','Version 37</p>')
(p/'index.html').write_text(s)
