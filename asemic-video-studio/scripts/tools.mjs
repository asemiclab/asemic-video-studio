import {english} from './i18n.mjs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {binary,doctor} from './runtime.mjs';
const [cmd,...args]=process.argv.slice(2);
try{
  if(cmd==='doctor')console.log(JSON.stringify(doctor(),null,2));
  else{
    if(!['track','reframe','speech','demo'].includes(cmd))throw Error('doctor | track | reframe | speech | demo');
    const env={...process.env,AVS_LANG:english?'en':'ru',PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'};
    for(const name of ['ffmpeg','ffprobe']){
      try{env['AVS_'+name.toUpperCase()]=binary(name)}
      catch(e){if(cmd!=='speech'||env['AVS_'+name.toUpperCase()])throw e}
    }
    const p=spawnSync(binary('python'),[join(import.meta.dirname,'media.py'),cmd,...args],{windowsHide:true,env,stdio:'inherit'});
    if(p.error)throw p.error;
    process.exitCode=p.status??1;
  }
}catch(e){console.error('STOP:',e.message);process.exitCode=1}
