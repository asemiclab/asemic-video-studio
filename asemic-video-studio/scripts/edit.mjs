import {tr} from './i18n.mjs';
import {dirname} from 'node:path';
import {check,cli,info,keys,local,quiet,rate,read,run,source,target,verify} from './lib.mjs';

export function prepare(plan,base){
  keys(plan,'width height fps clips narration',tr('План'));
  const {width:w,height:h,fps,clips}=plan,hz=rate(fps);
  check([w,h].every(n=>Number.isInteger(n)&&n>=64&&n<=8192&&n%2===0),tr('Проверь размер'));
  check(Array.isArray(clips)&&clips.length,tr('Нет клипов'));
  const args=[],filters=[],streams=[],timeline=[];
  let frames=0,seconds=0;
  clips.forEach((clip,i)=>{
    const label=tr('Клип ')+(i+1);
    keys(clip,'file start end mute duration frames mode startFrame endFrame role',label);
    const path=local(clip.file,base);
    const {mute=false,mode='time',role='clip'}=clip;
    check(typeof mute==='boolean'&&['time','frames','still'].includes(mode)&&['clip','voice','master','mask'].includes(role),label+tr(' — проверь mute, mode и role'));
    const before=frames;
    let inputFrames,warnings=[],sound,video;
    if(mode==='still'){
      check(/\.(jpe?g|png|webp)$/i.test(path)&&Number.isFinite(clip.duration)&&clip.duration>0,label+tr(' — нужны JPG, PNG или WebP и duration'));
      keys(clip,'file mode duration',label);
      args.push('-protocol_whitelist','file','-f','image2','-pattern_type','none','-loop','1','-framerate',String(fps),'-i',path);
      seconds+=clip.duration;
      video='setpts=PTS-STARTPTS';
    }else{
      const meta=info(path,fps);
      inputFrames=Number(meta.video.nb_frames)||undefined;
      warnings=meta.warnings;
      check(!warnings.includes('HDR'),label+tr(' — HDR требует отдельно согласованной конвертации'));
      check(!['voice','master'].includes(role)||meta.audio&&!mute,label+tr(' — нужна звуковая дорожка'));
      check(!warnings.includes(tr('Смещение начала дорожек'))||mute,label+tr(' — сначала выровняй дорожки'));
      if(mode==='frames'){
        keys(clip,'file mute mode startFrame endFrame role',label);
        const {startFrame=0,endFrame=inputFrames}=clip;
        check([startFrame,endFrame].every(Number.isSafeInteger)&&startFrame>=0&&endFrame>startFrame&&endFrame<=inputFrames,label+tr(' — границы в кадрах [startFrame,endFrame)'));
        check(!meta.audio||mute,label+tr(' — покадровый режим требует mute и отдельного звука'));
        args.push(...source,'-i',path);
        seconds+=(endFrame-startFrame)/hz;
        video='trim=start_frame='+startFrame+':end_frame='+endFrame+',settb=expr=1/('+fps+'),setpts=N';
      }else{
        keys(clip,'file start end mute mode role',label);
        const {start=0,end=meta.duration}=clip;
        check(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>start&&end<=meta.duration+0.001,label+tr(' — границы клипа'));
        check(role!=='mask'||inputFrames===meta.expectedFrames,label+tr(' — для маски используй mode=frames'));
        seconds+=end-start;
        args.push(...source,'-ss',String(start),'-t',String(end-start),'-i',path);
        video='setpts=PTS-STARTPTS,fps='+fps+',tpad=stop_mode=clone:stop_duration='+Math.max(.15,2/hz);
        if(meta.audio&&!mute) sound='['+i+':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad';
      }
    }
    frames=Math.round(seconds*hz);
    const count=frames-before;
    check(count>0,label+tr(' — отрезок короче одного кадра'));
    timeline.push({clip:i+1,mode,startFrame:before,endFrame:frames,count,inputFrames,warnings});
    filters.push('['+i+':V:0]'+video+',trim=end_frame='+count+',scale='+w+':'+h+':force_original_aspect_ratio=decrease:force_divisible_by=2,pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,settb=expr=1/('+fps+'),setpts=N[v'+i+']');
    const samples=Math.round(frames*48000/hz)-Math.round(before*48000/hz);
    filters.push((sound||'anullsrc=r=48000:cl=stereo')+',atrim=end_sample='+samples+',asetpts=PTS-STARTPTS[a'+i+']');
    streams.push('[v'+i+'][a'+i+']');
  });
  filters.push(streams.join('')+'concat=n='+clips.length+':v=1:a=1[mix][sound];[mix]settb=expr=1/('+fps+'),setpts=N[v]');
  if(plan.narration!==undefined){
    const path=local(plan.narration,base);
    const voice=['-protocol_whitelist','file','-format_whitelist','wav,mp3,flac,mov,mp4,m4a,3gp,3g2,mj2,ogg'];
    const length=Number(run('ffprobe',['-v','error',...voice,'-show_entries','format=duration','-of','csv=p=0',path]));
    check(length>0&&length<=frames/hz+0.02,tr('Проверь длину речи — возможен обрыв'));
    args.push(...voice,'-i',path);
    filters.push('['+clips.length+':a:0]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS[voice];[sound][voice]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:latency=1[a]');
  }else filters.push('[sound]anull[a]');
  return {args,filters,report:{w,h,fps,frames,requested:seconds,seconds:frames/hz,timeline}};
}
export function render(plan,base,output){
  const {args,filters,report}=prepare(plan,base);
  if(!output)return report;
  const {w,h,fps,frames,seconds}=report;
  const dest=target(output);
  run('ffmpeg',[...quiet,...args,'-filter_complex',filters.join(';'),'-map','[v]','-map','[a]','-r',String(fps),'-fps_mode','cfr','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',dest]);
  const result=verify(dest);
  const [n,d]=result.video.avg_frame_rate.split('/').map(Number);
  check(Math.abs(result.duration-seconds)<0.001&&Math.abs(n/d-rate(fps))<1e-6&&result.video.width===w&&result.video.height===h&&Number(result.video.nb_frames)===frames&&result.audio?.channels===2&&Math.abs(Number(result.audio.duration)-seconds)<0.06,tr('Проверь длину, число кадров или звук результата'));
  return {output:dest,...result,plan:report};
}
if(import.meta.main)cli((action,file,out,...rest)=>{
  check(!rest.length,tr('Лишние аргументы'));
  if(action==='doctor'&&!file)return ['ffmpeg','ffprobe'].map(tool=>run(tool,['-version']).split(/\r?\n/)[0]);
  if(action==='probe'&&file&&!out)return info(local(file));
  if(action==='verify'&&file&&!out)return verify(local(file));
  if(action==='preflight'&&file&&!out||action==='render'&&file&&out){
    const manifest=local(file);
    return render(read(manifest),dirname(manifest),out);
  }
  throw Error('doctor | probe FILE | verify FILE | preflight PLAN.json | render PLAN.json NEW.mp4');
});

