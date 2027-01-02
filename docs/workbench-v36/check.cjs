const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const base=fs.readFileSync('base.html','utf8'),next=fs.readFileSync('index.html','utf8');
function script(s){const scripts=[...s.matchAll(/<script(?:\s+src="data:application\/javascript;base64,([^"]+)")?>([\s\S]*?)<\/script>/g)];assert.equal(scripts.length,2);for(const [,b64,code] of scripts)new vm.Script(b64?Buffer.from(b64,'base64').toString():code);return scripts;}
function run(html){const scripts=script(html),c=vm.createContext({console,window:{console},atob:s=>Buffer.from(s,'base64').toString('binary')});
vm.runInContext(Buffer.from(scripts[0][1],'base64').toString(),c);
const s=scripts[1][2],cut=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b));
vm.runInContext(cut('var _matCache=','function cylM(')+'\n'+cut('function bakeStatic(root)','/* ---------- procedural surface textures')+'\nvar benchToolsByName={}, THREE=globalThis.THREE; function benchTool(tool,label,col,x,build){var a=new THREE.Group();build(a);bakeStatic(a);benchToolsByName[tool]=a;}\n'+(s.includes('function benchPart(')?cut('function benchPart(', '/* the menu that floats over the bench'):cut('var BENCH_ART_PACKED=', '/* the menu that floats over the bench')),c);
return Object.fromEntries(Object.entries(c.benchToolsByName).map(([t,a])=>{const b=new c.THREE.Box3().setFromObject(a);let tri=0;a.traverse(o=>{if(o.isMesh){const g=o.geometry;tri+=(g.index?g.index.count:g.attributes.position.count)/3;assert(g.attributes.position.array.every(Number.isFinite));}});return [t,{meshes:a.children.length,tri,bounds:[...b.min.toArray(),...b.max.toArray()].map(v=>+v.toFixed(4))}]}));
}
const a=run(base),b=run(next);for(const k of Object.keys(b)){
 console.log(k,a[k],b[k]);assert(b[k].meshes<=a[k].meshes);const [x,y,z,X,Y,Z]=b[k].bounds;assert(x>=-.2&&X<=.2&&y>=-.001&&Y<=.251&&z>=-.16&&Z<=.16);
}
for(const marker of ['function benchTool(tool','var benchMenu=new THREE.Group()','function bindAction(obj,action)']){
 const s=base.slice(base.indexOf(marker),base.indexOf(marker)+250);assert(next.includes(s));
}
console.log('PASS syntax, actual Three.js mesh counts and pad/height bounds; interaction scaffold unchanged');
