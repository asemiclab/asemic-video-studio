import {tr} from './i18n.mjs';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {resolve,dirname,join,extname} from 'node:path';
export function check(v,msg){if(!v) throw Error(msg)}
export const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
export function write(file,data){
  fs.mkdirSync(dirname(resolve(file)),{recursive:true});
  fs.writeFileSync(file,typeof data==='string'?data:JSON.stringify(data,null,2)+'\n',{flag:'wx'});
}
export function local(file,base=process.cwd()){
  check(typeof file==='string' && file && !/^(?:[a-z][a-z0-9+.-]+:|[\\/]{2})/i.test(file),tr('Нужен локальный файл'));
  const path=fs.realpathSync(resolve(base,file));
  check(fs.statSync(path).isFile()&&!/^[\\/]{2}/.test(path),tr('Нужен локальный файл'));
  return path;
}
export function target(file,ext='.mp4'){
  const dest=resolve(file);
  check(extname(dest).toLowerCase()===ext&&!fs.existsSync(dest)&&!/^[\\/]{2}/.test(dest),tr('Нужен новый локальный файл ')+ext);
  fs.mkdirSync(dirname(dest),{recursive:true}); return dest;
}
export function keys(obj,fields,who){
  check(obj&&typeof obj==='object'&&!Array.isArray(obj),who+tr(' — ожидается объект'));
  const bad=Object.keys(obj).filter(k=>!fields.split(' ').includes(k));
  check(!bad.length,who+tr(' — неизвестные поля ')+bad.join(', '));
}
import {binary} from './runtime.mjs';
export const bin=binary;
export function run(name,args,stderr=false,opts={}){
  const p=spawnSync(bin(name),args,{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe'],maxBuffer:48*1024*1024,...opts});
  if(p.error) throw p.error;
  check(p.status===0,p.stderr || name+' failed');
  return stderr?p.stderr:p.stdout;
}
export const source=['-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpegts,mpeg,flv'];
export const quiet=['-nostdin','-v','error','-xerror','-n'];
export function rate(value){
  const s=String(value);
  check(/^[1-9]\d{0,6}(\/[1-9]\d{0,5})?$/.test(s),tr('FPS — целое или дробь 24000/1001'));
  const [n,d=1]=s.split('/').map(Number);
  check(n/d>=1&&n/d<=120,tr('Недопустимый FPS'));return n/d;
}
export function info(path,fps){
  const data=JSON.parse(run('ffprobe',['-v','error',...source,'-show_entries','format=duration:stream=codec_name,codec_type,width,height,r_frame_rate,avg_frame_rate,duration,sample_rate,channels,nb_frames,start_time,pix_fmt,color_transfer,sample_aspect_ratio:stream_disposition=attached_pic','-of','json',path]));
  const video=data.streams.find(v=>v.codec_type==='video'&&!v.disposition?.attached_pic);
  check(video,tr('Нет видеопотока'));
  const audio=data.streams.find(v=>v.codec_type==='audio')??null;
  const duration=Number(video.duration??data.format.duration);
  const warnings=[];
  const [n,d]=video.r_frame_rate.split('/').map(Number);
  const hz=fps?rate(fps):n/d||24;
  if(!audio) warnings.push(tr('Без звука'));
  if(audio&&Math.abs(Number(audio.duration)-duration)>1/hz) warnings.push(tr('Разница длины дорожек больше кадра'));
  if(audio&&Math.abs(Number(audio.start_time)-Number(video.start_time))>1/hz) warnings.push(tr('Смещение начала дорожек'));
  if(video.avg_frame_rate!==video.r_frame_rate) warnings.push(tr('Проверь временные метки и частоту'));
  if(['smpte2084','arib-std-b67'].includes(video.color_transfer)) warnings.push('HDR');
  const expectedFrames=Math.round(duration*hz);
  if(Number(video.nb_frames)!==expectedFrames&&Number(video.nb_frames)>0) warnings.push(tr('По времени ')+video.nb_frames+' → '+expectedFrames+tr(' кадров при ')+hz+' fps');
  return {duration,video,audio,expectedFrames,warnings};
}
export function verify(path){
  const report=info(path);
  run('ffmpeg',[...quiet,...source,'-i',path,'-map','0:V:0','-map','0:a:0?','-f','null','-']);
  return {...report,decoded:true};
}
export function cli(fn){
  try{const r=fn(...process.argv.slice(2));console.log(JSON.stringify(r,null,2))}
  catch(e){console.error('STOP:',e.message);process.exitCode=1}
}
