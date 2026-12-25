import fs from 'node:fs';
import {join,resolve,dirname,relative,isAbsolute} from 'node:path';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {version} from './asemic-video-studio/scripts/runtime.mjs';

const root=import.meta.dirname;
const name='asemic-video-studio';
const source=join(root,name);
const digest=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function files(base,folder=base){
  return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>{
    const f=join(folder,entry.name);
    if(entry.isDirectory())return files(base,f);
    if(!entry.isFile())throw Error('Unexpected link or device '+f);
    return [relative(base,f).replaceAll('\\','/')];
  }).sort();
}
function verify(base){
  const manifest=JSON.parse(fs.readFileSync(join(root,'skill-files.json'),'utf8'));
  const listed=Object.keys(manifest).sort();
  if(JSON.stringify(files(base))!==JSON.stringify(listed))throw Error('Unexpected or missing skill files');
  for(const f of listed)if(digest(join(base,f))!==manifest[f])throw Error('Checksum mismatch '+f);
}
function main(){
  const args=process.argv.slice(2);
  if(args.includes('--help')){
    console.log('node install.mjs [--skills-dir PATH] [--update] [--setup] [--check]\nDefault ~/.agents/skills. Non-commercial use only. See LICENSE.');return;
  }
  let parent=join(homedir(),'.agents','skills');
  let update=false,setup=false,check=false,custom=false;
  for(let i=0;i<args.length;i++){
    const a=args[i];
    if(a==='--skills-dir'&&args[i+1]&&!args[i+1].startsWith('--')){parent=resolve(args[++i]);custom=true}
    else if(a==='--update')update=true;
    else if(a==='--check')check=true;
    else if(a==='--setup')setup=true;
    else throw Error('Unknown or incomplete option '+a);
  }
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(!(major===22&&minor>=18||major===24&&minor>=2||major>24))throw Error('Use Node 22.18+ (22.x) or 24.2+');
  verify(source);
  if(check){console.log('Verified '+name+' '+version);return}
  if(!custom){
    const legacy=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'skills',name);
    if(fs.existsSync(legacy)&&resolve(legacy)!==resolve(parent,name))
      throw Error('Existing Codex skill. Use --skills-dir "'+dirname(legacy)+'" --update after checking it.');
  }
  fs.mkdirSync(parent,{recursive:true});
  parent=fs.realpathSync(parent);
  const target=join(parent,name);
  const within=(a,b)=>{const r=relative(a,b);return !isAbsolute(r)&&!r.startsWith('..')};
  if(within(source,target)||within(target,source))throw Error('Choose a skills folder outside the source');
  const current=fs.lstatSync(target,{throwIfNoEntry:false});
  if(current){
    if(!current.isDirectory()||current.isSymbolicLink()||!/^name: asemic-video-studio\s*$/m.test(fs.readFileSync(join(target,'SKILL.md'),'utf8')))
      throw Error('Destination is not a regular copy of this skill');
    if(!update)throw Error('Already installed. Inspect first, then use --update.');
  }
  const temp=fs.mkdtempSync(join(parent,'.avs-stage-'));
  const staged=join(temp,name);
  let backup;
  try{
    fs.cpSync(source,staged,{recursive:true,errorOnExist:true,force:false});
    verify(staged);
    if(current){
      const backupRoot=join(dirname(parent),'.avs-backups');
      fs.mkdirSync(backupRoot,{recursive:true});
      backup=join(fs.mkdtempSync(join(backupRoot,'previous-')),name);
      fs.renameSync(target,backup);
    }
    try{fs.renameSync(staged,target)}
    catch(e){if(backup&&!fs.existsSync(target))fs.renameSync(backup,target);throw e}
  }finally{fs.rmSync(temp,{recursive:true,force:true})}
  console.log('Asemic Video Studio '+version+' | '+target);
  if(backup)console.log('Backup | '+backup);
  console.log('Non-commercial use only / Только для некоммерческого использования');
  console.log('Codex → $asemic-video-studio');
  const child=spawnSync(process.execPath,[join(target,'scripts','setup.mjs'),...(setup?[]:['doctor'])],{stdio:'inherit'});
  if(child.error)throw child.error;
  process.exitCode=child.status??1;
}
try{main()}catch(e){console.error('STOP:',e.message);process.exitCode=1}
