// Build the game's Blood code to WebAssembly and embed it in index.html, so the game stays one file.
//   node blood/build.mjs          build every module and update index.html
//   node blood/build.mjs --check  only check that index.html holds the module BUILD.txt describes
// Needs Blood 0.0.30 (https://github.com/anomalyco/blood, its official installer) on PATH or in ~/.blood/bin.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname} from 'node:path';
import {tmpdir,homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)), root=join(here,'..'), page=join(root,'index.html');
const PIN='0.0.30', MODULES=['damage'];
const check=process.argv.includes('--check');
const blood=()=>{ for(const b of ['blood',join(homedir(),'.blood/bin/blood')]){ try{ const v=execFileSync(b,['--version'],{encoding:'utf8'}); return [b,v.trim()]; }catch(e){} }
  throw new Error('Blood is not installed. Install '+PIN+' with the official installer: https://github.com/anomalyco/blood'); };
let html=readFileSync(page,'utf8');
for(const m of MODULES){
  const mark=new RegExp('(var BLOOD_'+m.toUpperCase()+'_WASM=")([A-Za-z0-9+/=]*)(";)');
  if(!mark.test(html))throw new Error('index.html has no BLOOD_'+m.toUpperCase()+'_WASM line');
  const info=join(here,m,'BUILD.txt');
  if(check){ const want=/sha256 ([0-9a-f]{64})/.exec(readFileSync(info,'utf8'))[1];
    const got=createHash('sha256').update(Buffer.from(mark.exec(html)[2],'base64')).digest('hex');
    if(got!==want)throw new Error(m+': index.html holds '+got+' but BUILD.txt says '+want+'. Run node blood/build.mjs');
    console.log('ok '+m+' '+got.slice(0,12)); continue; }
  const [bin,version]=blood(); if(!version.includes(PIN))throw new Error('Blood '+PIN+' is pinned, found: '+version);
  const out=mkdtempSync(join(tmpdir(),'blood-')), wasm=join(out,m+'.wasm');
  execFileSync(bin,['test'],{cwd:join(here,m),stdio:'inherit'});
  execFileSync(bin,['build','--target','wasm32-unknown-unknown','--emit','cdylib','-o',wasm],{cwd:join(here,m),stdio:'inherit'});
  const bytes=readFileSync(wasm); rmSync(out,{recursive:true,force:true});
  const sha=createHash('sha256').update(bytes).digest('hex');
  html=html.replace(mark,(_,a,b,c)=>a+bytes.toString('base64')+c);
  writeFileSync(info,'Built by blood/build.mjs with '+version+'\nsha256 '+sha+'\nbytes '+bytes.length+'\n');
  console.log('built '+m+': '+bytes.length+' bytes, sha256 '+sha.slice(0,12));
}
if(!check)writeFileSync(page,html);
