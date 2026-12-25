import {tr} from './i18n.mjs';
import {check,cli,keys,local,read,run,source,verify,write,rate} from './lib.mjs';
function intervals(log,type,duration){
  const events=[...log.matchAll(new RegExp(type+'_(start|end)\\s*[:=]\\s*(-?[\\d.]+)','g'))];
  const out=[];let start=null;
  for(const [,kind,time] of events){
    if(kind==='start')start=Number(time);
    else if(start!==null){out.push({type,start,end:Math.min(duration,+time)});start=null}
  }
  if(start!==null)out.push({type,start,end:duration});
  return out;
}
export function qc(file,profile={}){
  keys(profile,'width height fps frames audio minLUFS maxLUFS maxPeak allow','QC');
  const path=local(file),meta=verify(path),{video:v,audio:a,duration}=meta;
  const errors=[],review=[],accepted=[];
  const log=run('ffmpeg',['-hide_banner','-nostats','-nostdin',...source,'-i',path,'-map','0:V:0','-map','0:a:0?',
    '-vf','blackdetect=d=0.2:pix_th=0.1,freezedetect=n=-50dB:d=0.5,scdet=threshold=10,scale=64:36,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YAVG',
    ...(a?['-af','silencedetect=n=-45dB:d='+Math.min(.5,duration*.8).toFixed(6)+',ebur128=peak=true:framelog=verbose']:[]),'-f','null','-'],true);
  const number=pattern=>{const s=log.match(pattern)?.[1];return s&&Number.isFinite(+s)?+s:null};
  const loudness=number(/\bI:\s+(-?[\d.]+) LUFS/),peak=number(/Peak:\s+(-?[\d.]+) dBFS/);
  const events=['black','freeze','silence'].flatMap(t=>intervals(log,t,duration));
  const luma=Array.from(log.matchAll(/pts_time:([0-9.e+-]+)[^\n]*\n[^\n]*lavfi\.signalstats\.YAVG=([\d.]+)/g),m=>[+m[1],+m[2]]);
  let flicker;
  for(let i=2;i<luma.length;i++){
    const [a,b,c]=[luma[i-2][1],luma[i-1][1],luma[i][1]];
    if(Math.abs(b-a)>12&&Math.abs(c-b)>12&&(b-a)*(c-b)<0){
      if(!flicker||luma[i-2][0]-flicker.end>.08){
        flicker={type:'flicker',start:luma[i-2][0]};events.push(flicker);
      }
      flicker.end=luma[i][0];
    }
  }
  const cuts=Array.from(log.matchAll(/lavfi\.scd\.score:\s*([\d.]+),\s*lavfi\.scd\.time:\s*([\d.]+)/g),m=>({time:+m[2],score:+m[1]}));
  for(let i=1;i<cuts.length;i++) if(cuts[i].time-cuts[i-1].time<.15)events.push({type:'flash-or-cut',start:cuts[i-1].time,end:cuts[i].time});
  for(const e of events.sort((a,b)=>a.start-b.start)){
    const allow=profile.allow?.find(x=>x.type===e.type&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.start<=e.start&&x.end>=e.end&&x.reason?.trim());
    if(allow)accepted.push({...e,reason:allow.reason});else review.push(e);
  }
  if(profile.audio===true&&!a)errors.push(tr('Нет обязательной аудиодорожки'));
  if(profile.audio===false&&a)errors.push(tr('Обнаружена запрещённая аудиодорожка'));
  if(profile.audio===true&&review.some(x=>x.type==='silence'&&x.end-x.start>=duration-.03))errors.push(tr('Вся обязательная дорожка беззвучна'));
  for(const [k,val] of Object.entries({width:v.width,height:v.height,frames:Number(v.nb_frames)}))
    if(profile[k]!==undefined&&val!==profile[k])errors.push(k+tr(' — получено ')+val+tr(', ожидалось ')+profile[k]);
  if(profile.fps!==undefined&&Math.abs(rate(profile.fps)-rate(v.avg_frame_rate))>1e-5)errors.push(tr('Частота кадров'));
  for(const [name,value,dir] of [['minLUFS',loudness,1],['maxLUFS',loudness,-1],['maxPeak',peak,-1]])
    if(profile[name]!==undefined&&(value===null||!Number.isFinite(profile[name])||dir*value<dir*profile[name]))errors.push(name+' — '+(value??tr('нет измерения')));
  return {status:errors.length?'fail':review.length||meta.warnings.length?'review':'measured',errors,review,accepted,cuts,loudness,peak,meta,
    manual:[tr('Физика и идентичность'),tr('Синхронность губ и речь'),tr('Титры и стыки'),tr('Прослушивание микса')]};
}
if(import.meta.main)cli((file,profile,out)=>{
  const report=qc(file,profile&&profile!=='-'?read(local(profile)):{});
  if(out)write(out,report);
  if(report.errors.length)process.exitCode=2;
  return report;
});
