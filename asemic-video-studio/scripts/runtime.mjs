import fs from 'node:fs';
import {homedir} from 'node:os';
import {join,delimiter,isAbsolute,resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';

export const version='4.1.1';
export const configFile=join(process.env.AVS_CONFIG_DIR || join(homedir(),'.config','asemic-video-studio'),'settings.json');
const windows=process.platform==='win32';
export function settings(){
  if(!fs.existsSync(configFile))return {};
  const cfg=JSON.parse(fs.readFileSync(configFile,'utf8').replace(/^\uFEFF/,''));
  if(!cfg || typeof cfg!=='object' || Array.isArray(cfg))throw Error('Invalid settings.json');
  return cfg;
}
function usable(file){
  if(!file || !isAbsolute(file) || (windows&&/[\\/]WindowsApps[\\/]python3?\.exe$/i.test(file)))return false;
  try{fs.accessSync(file,fs.constants.X_OK);return fs.statSync(file).isFile()}catch{return false}
}
export function binary(name,profile=settings()){
  if(!['python','ffmpeg','ffprobe'].includes(name))throw Error('Unknown tool');
  const key='AVS_'+name.toUpperCase();
  const provided=process.env[key] || profile[name];
  if(provided){
    if(!usable(provided))throw Error(key+' needs a valid absolute executable path');
    return resolve(provided);
  }
  const names=name==='python'&&!windows?['python3','python']:[name];
  const dirs=(process.env.PATH||'').split(delimiter).map(s=>s.replace(/^"|"$/g,''));
  if(name==='python'&&process.env.VIRTUAL_ENV)dirs.unshift(join(process.env.VIRTUAL_ENV,windows?'Scripts':'bin'));
  if(name==='ffprobe' && (process.env.AVS_FFMPEG||profile.ffmpeg))dirs.unshift(dirname(process.env.AVS_FFMPEG||profile.ffmpeg));
  if(!windows)dirs.push('/opt/homebrew/bin','/usr/local/bin','/usr/bin');
  else if(process.env.LOCALAPPDATA)dirs.push(join(process.env.LOCALAPPDATA,'Microsoft','WinGet','Links'));
  for(const d of dirs){
    if(!isAbsolute(d))continue;
    for(const n of names){
      const file=join(d,n+(windows?'.exe':''));
      if(usable(file))return file;
    }
  }
  throw Error('Missing '+name+' — check PATH or '+key);
}
function probe(file,args){
  const r=spawnSync(file,args,{encoding:'utf8',timeout:15000,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONUTF8:'1'}});
  if(r.status!==0)throw Error(r.error?.message || 'Probe failed '+file);
  return r.stdout.trim();
}
export function doctor(profile=settings()){
  const result={version,platform:process.platform,node:process.versions.node,language:profile.language||'auto',configured:!!profile.language,tools:{}};
  const [major,minor]=process.versions.node.split('.').map(Number);
  result.nodeOK=(major===22&&minor>=18)||(major===24&&minor>=2)||major>24;
  for(const name of ['ffmpeg','ffprobe','python']){
    const t=result.tools[name]={ok:false};
    try {
      t.path=binary(name,profile);
      if(name==='python'){
        const code=[
          'import sys,json,importlib.util',
          'print(json.dumps(dict(version=sys.version.split()[0],ok=sys.version_info>=(3,10),packages={k:bool(importlib.util.find_spec(k)) for k in ("numpy","cv2","playwright","sherpa_onnx")})))'
        ].join('\n');
        Object.assign(t,JSON.parse(probe(t.path,['-c',code])));
      } else {
        t.version=probe(t.path,['-version']).split(/\r?\n/)[0];
        if(!t.version.startsWith(name+' version'))throw Error('Unexpected tool version');
        if(name==='ffmpeg'){
          const enc=probe(t.path,['-hide_banner','-encoders']);
          t.libx264=/\blibx264\b/.test(enc);t.aac=/\baac\b/.test(enc);
          if(!t.libx264||!t.aac)throw Error('Need libx264 and AAC');
        }
        t.ok=true;
      }
    }catch(e){t.error=e.message}
  }
  const {ffmpeg,ffprobe,python}=result.tools;
  const core=result.nodeOK&&ffmpeg.ok&&ffprobe.ok;
  const p=python.packages||{};
  const tracking=Boolean(core&&python.ok&&p.cv2&&p.numpy);
  result.ready={edit:core,tracking,browserPackages:tracking&&!!p.playwright,speechPackages:!!(core&&python.ok&&p.numpy&&p.sherpa_onnx)};
  result.manual=['Browser executable','Speech model files','Cloud account and billing'];
  return result;
}
