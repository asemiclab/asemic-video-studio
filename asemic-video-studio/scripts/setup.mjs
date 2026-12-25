import fs from 'node:fs';
import {dirname,resolve,isAbsolute} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {configFile,settings,doctor,binary,version} from './runtime.mjs';

const [action,...args]=process.argv.slice(2);
const tools=['ffmpeg','ffprobe','python'];
function save(profile,replace){
  if(!['ru','en'].includes(profile.language))throw Error('Use --lang ru or --lang en');
  for(const name of tools)if(profile[name]){
    if(!isAbsolute(profile[name]))throw Error('Use an absolute executable path');
    binary(name,{[name]:profile[name]});
  }
  const clean={language:profile.language};
  for(const k of tools)if(profile[k])clean[k]=resolve(profile[k]);
  fs.mkdirSync(dirname(configFile),{recursive:true,mode:0o700});
  if(fs.existsSync(configFile)&&!replace)throw Error('Profile already exists. Use --replace to update.');
  const tmp=configFile+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(clean,null,2)+'\n',{flag:'wx',mode:0o600});
  fs.renameSync(tmp,configFile);
  return doctor(clean);
}
function report(r,ru){
  console.log('Asemic Video Studio '+version+' | '+r.platform+' | Node '+r.node);
  for(const [name,t] of Object.entries(r.tools))
    console.log(name, t.ok?'OK':(ru?'Недоступно':'Unavailable'),t.version||'',t.error||'');
  for(const [feature,ok] of Object.entries(r.ready))console.log('  '+feature+' '+(ok?'✓':'—'));
  if(!r.ready.edit)console.log(ru?'Для монтажа нужны Node, FFmpeg с libx264 и AAC, FFprobe. Сценарий и просмотр готовы.':'Editing needs Node, FFmpeg with libx264 and AAC, and FFprobe. Planning and viewing are available.');
  console.log(ru?'Браузер, модели распознавания речи и доступ к облаку проверяются отдельно.':'Check browser, speech models and cloud access separately.');
}
async function wizard(){
  if(!stdin.isTTY)throw Error('Use configure --lang en or doctor for non-interactive use');
  const rl=createInterface({input:stdin,output:stdout});
  try{
    const profile=settings();
    const lang=profile.language||(Intl.DateTimeFormat().resolvedOptions().locale.startsWith('ru')?'ru':'en');
    profile.language=(await rl.question('English / Русский [en/ru] ('+lang+') ')).trim().toLowerCase()||lang;
    if(!['ru','en'].includes(profile.language))throw Error('en / ru');
    const ru=profile.language==='ru';
    const ask=async (a,b)=>/^(y|yes|д|да)$/i.test((await rl.question((ru?a:b)+' [y/N] ')).trim());
    report(doctor(profile),ru);
    if(await ask('Указать пути вручную?','Set executable paths manually?')){
      for(const k of tools){
        const path=(await rl.question(k+(ru?' (Enter — оставить, - — авто) ':' (Enter to keep, - for auto) '))).trim().replace(/^"|"$/g,'');
        if(path==='-')delete profile[k];
        else if(path)profile[k]=path;
      }
      report(doctor(profile),ru);
    }
    console.log(configFile);
    if(await ask('Сохранить язык и указанные пути в этом профиле?','Save language and paths in this profile?')){
      save(profile,true);
      console.log(ru?'Настройки сохранены.':'Settings saved.');
    }
  }finally{rl.close()}
}
try{
  if(action==='doctor'){
    if(args.some(k=>k!=='--require-edit'))throw Error('doctor [--require-edit]');
    const r=doctor();
    console.log(JSON.stringify(r,null,2));
    if(args.includes('--require-edit')&&!r.ready.edit)process.exitCode=2;
  }else if(action==='configure'){
    const profile=settings();
    let replace=false;
    for(let i=0;i<args.length;i++){
      const arg=args[i];
      if(arg==='--replace'){replace=true;continue}
      const key=arg==='--lang'?'language':arg.slice(2);
      if(!arg.startsWith('--')||!['language',...tools].includes(key)||!args[i+1]||args[i+1].startsWith('--'))throw Error('Invalid option '+arg);
      const value=args[++i];
      if(value==='-'&&tools.includes(key))delete profile[key];else profile[key]=value;
    }
    console.log(JSON.stringify(save(profile,replace),null,2));
  }else if(!action)await wizard();
  else throw Error('doctor [--require-edit] | configure --lang en|ru [--ffmpeg PATH] [--ffprobe PATH] [--python PATH] [--replace]');
}catch(e){console.error('STOP:',e.message);process.exitCode=1}
