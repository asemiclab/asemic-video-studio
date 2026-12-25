"""Local image processing and speech conform. All paths relative to the input JSON."""
from avs_i18n import tr
import sys, os, json, re, subprocess as sp, difflib, math, shutil, tempfile
from pathlib import Path
from fractions import Fraction
from importlib.util import find_spec

FF=os.environ.get('AVS_FFMPEG','ffmpeg')
FP=os.environ.get('AVS_FFPROBE','ffprobe')
LOCAL=['-protocol_whitelist','file']
VIDEO=LOCAL+['-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpegts,mpeg,flv']
def require(ok,msg):
    if not ok: raise ValueError(msg)
def src(f):
    require(isinstance(f,str) and not f.startswith(('//','\\\\')),tr('Нужен локальный путь'))
    path=(base/f).resolve(strict=True)
    require(path.is_file() and not str(path).startswith(('//','\\\\')),tr('Нужен локальный файл'))
    return str(path)
def load(f):
    return json.loads(Path(f).read_text(encoding='utf-8-sig'))
def save(file,data):
    with open(file,'x',encoding='utf8') as fp: json.dump(data,fp,ensure_ascii=False,indent=2)
def probe(file):
    streams=json.loads(sp.check_output([FP,'-v','error',*VIDEO,'-show_streams','-of','json',file]))['streams']
    return next(s for s in streams if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic'))
def transcribe(c):
    import numpy as np
    import sherpa_onnx as sh
    folder=(base/c['model']).resolve(strict=True)
    paths=[str(folder/name) for name in ['encoder.int8.onnx','decoder.onnx','joiner.onnx','tokens.txt']]
    require(all(Path(x).is_file() for x in paths),tr('Проверь комплект GigaAM v3'))
    r=sh.OfflineRecognizer.from_transducer(*paths,num_threads=3,model_type='nemo_transducer')
    args=[FF,'-v','error','-nostdin',*LOCAL,'-format_whitelist','wav,mp3,flac,ogg,mov,mp4,m4a,3gp,3g2,mj2,matroska,webm','-i',src(c['file']),'-ar','16000','-ac','1','-f','f32le','-']
    audio=np.frombuffer(sp.check_output(args),np.float32)
    words=[];pos=0
    while pos<len(audio):
        end=min(len(audio),pos+25*16000)
        if end<len(audio):
            window=audio[end-4*16000:end].reshape(-1,1600)
            end=end-4*16000+int(np.argmin(np.mean(window**2,axis=1)))*1600+800
        st=r.create_stream();st.accept_waveform(16000,audio[pos:end]);r.decode_stream(st)
        group=[];boundary=True
        for token,t in zip(st.result.tokens,st.result.timestamps):
            if not token.strip():boundary=True;continue
            at=round(min(end/16000-.001,pos/16000+t),3)
            if not group or ((boundary or token.startswith(' ')) and at>group[-1]['start']):
                group.append(dict(word=token.strip(),start=at))
            else:group[-1]['word']+=token.strip()
            group[-1]['end']=at+.18
            boundary=False
        for j,g in enumerate(group):
            limit=group[j+1]['start'] if j+1<len(group) else end/16000
            g['end']=round(min(limit,g['end']),3)
        words.extend(group);pos=end
    return words
def speech(c,out):
    expected=c['script']
    if 'words' in c:
        words=load(src(c['words'])) if isinstance(c['words'],str) else c['words']
    elif c.get('engine')=='gigaam':
        words=transcribe(c)
    elif c.get('engine')=='whisper':
        from faster_whisper import WhisperModel
        model=(base/c['model']).resolve(strict=True)
        require(model.is_dir(),tr('Требуется локальная ASR-модель'))
        recognizer=WhisperModel(str(model),device='cpu',compute_type='int8',local_files_only=True)
        segments,_=recognizer.transcribe(src(c['file']),language=c.get('language','ru'),word_timestamps=True)
        words=[dict(word=w.word.strip(),start=w.start,end=w.end) for s in segments for w in s.words]
    else: raise ValueError(tr('Укажи words или engine gigaam / whisper'))
    require(isinstance(words,list) and words and expected.strip(),tr('Нужны текст и слова'))
    def tokens(text):
        return re.findall(r'[\w]+(?:[.,]\d+)?',text.lower().replace('ё','е'))
    missing=[];timed=[];previous=-1
    for i,w in enumerate(words):
        a,b=w.get('start'),w.get('end')
        require(isinstance(w.get('word'),str) and '\n' not in w['word'] and '-->' not in w['word'],tr('Недопустимый текст субтитров'))
        if a is None or b is None: missing.append(i);continue
        require(0<=a<b and a>=previous and math.isfinite(b),tr('Некорректный таймкод слова ')+str(i))
        previous=b;timed.append(w)
    target=tokens(expected)
    actual=[(s,i) for i,w in enumerate(words) for s in tokens(w['word'])]
    changes=[]
    for op,a,b,x,y in difflib.SequenceMatcher(None,target,[s for s,i in actual],autojunk=False).get_opcodes():
        if op=='equal':continue
        hit=words[actual[x][1]] if x<len(actual) else {}
        changes.append(dict(type=op,expected=target[a:b],heard=[s for s,i in actual[x:y]],near=hit.get('start')))
    def stamp(t):
        ms=round(t*1000);return '%02d:%02d:%02d,%03d'%(ms//3600000,ms//60000%60,ms//1000%60,ms%1000)
    cues=[]
    for w in timed:
        if not cues or w['start']-cues[-1]['end']>.65 or w['end']-cues[-1]['start']>3.5 or len(cues[-1]['word']+w['word'])>39:
            cues.append(dict(w))
        else:
            cues[-1]['word']+=' '+w['word'];cues[-1]['end']=w['end']
    subtitle=out.with_suffix('.srt')
    with subtitle.open('x',encoding='utf-8-sig') as f:
        for i,w in enumerate(cues):f.write(f"{i+1}\n{stamp(w['start'])} --> {stamp(w['end'])}\n{w['word']}\n\n")
    flags=[dict(text=w['word'],at=w.get('start')) for w in words if re.search(r'\d',w['word']) or any(term.casefold() in w['word'].casefold() for term in c.get('terms',[]))]
    anchors=[]
    for item in c.get('sync',[]):
        actual_start=words[item['index']].get('start')
        delta=None if actual_start is None else round((actual_start-item['visual'])*1000)
        anchors.append(dict(index=item['index'],deltaMs=delta,review=delta is None or abs(delta)>c.get('toleranceMs',80)))
    report=dict(changes=changes,manual=flags,untimed=missing,sync=anchors,subtitle=str(subtitle),words=words,listen=tr('Сверь ударения, артикуляцию, имена и числа с записью'))
    save(out,report)
    return dict(changes=len(changes),manual=len(flags),untimed=len(missing),subtitle=str(subtitle))
def process(c,out,mode):
    import cv2 as cv
    import numpy as np
    cv.setNumThreads(3)
    path=src(c['file']);meta=probe(path)
    require(meta.get('color_transfer') not in ('smpte2084','arib-std-b67'),tr('HDR требует цветокоррекции'))
    fps=Fraction(meta['avg_frame_rate']);w,h=meta['width'],meta['height']
    require(1<=fps<=120 and meta.get('sample_aspect_ratio','1:1') in ('1:1','N/A'),tr('Нужен CFR SDR с квадратным пикселем'))
    require(abs(float(fps-Fraction(meta['r_frame_rate'])))<.001,tr('Сначала согласуй преобразование частоты'))
    def image(p):
        a=cv.imdecode(np.fromfile(src(p),np.uint8),cv.IMREAD_UNCHANGED)
        require(a is not None,tr('Не прочитан файл графики'))
        return a
    def box(points):
        q=np.float32(points)
        if q.shape==(4,):
            x,y,r,b=q
            q=np.float32([[x,y],[x+r,y],[x+r,y+b],[x,y+b]])
        require(q.shape==(4,2) and cv.isContourConvex(q) and cv.contourArea(q)>8,tr('Нужен прямоугольник или выпуклая четвёрка точек'))
        return q
    def projection(q,shape):
        a,b=shape[:2]
        return cv.getPerspectiveTransform(np.float32([[0,0],[b-1,0],[b-1,a-1],[0,a-1]]),q)
    issues=[];track=[];overlay=None;alpha=None;mask=None;anchors={};regions={}
    W,H=w,h
    if mode=='track':
        anchors={int(k):box(v) for k,v in c['anchors'].items()}
        require(0 in anchors,tr('Нужна привязка на кадре 0'))
        if c.get('overlay'):
            overlay=image(c['overlay'])
            require(overlay.ndim==3 and overlay.shape[2] in (3,4) and overlay.dtype==np.uint8,tr('Нужен 8-bit RGB или RGBA'))
            if overlay.shape[2]==3:overlay=cv.cvtColor(overlay,cv.COLOR_BGR2BGRA)
        if c.get('mask'):
            mask=cv.imdecode(np.fromfile(src(c['mask']),np.uint8),cv.IMREAD_GRAYSCALE)
            require(mask is not None and mask.shape==(h,w),tr('Маска в размере видео'))
    else:
        W,H=c['size']
        require(all(type(n)==int and 64<=n<=8192 and n%2==0 for n in (W,H)),tr('Проверь размер выхода'))
        if 'track' in c:
            track_data=load(src(c['track']))
            require(track_data['sourceSize']==[w,h] and track_data['fps']==str(fps),tr('Трек другого формата'))
            require(len(track_data['points'])==int(meta['nb_frames']),tr('Проверь длину трека'))
            regions={i:np.float32(q) if q else None for i,q in enumerate(track_data['points'])}
        for k,r in c.get('regions',{}).items():regions[int(k)]=box(r)
        require(regions or 'focus' in c,tr('Задай focus, regions или track'))
        current=box(c['focus']) if 'focus' in c else None
        center=None
    def getframes(p):
        return sp.Popen([FF,'-v','error','-nostdin',*VIDEO,'-noautorotate','-i',p,'-map','0:V:0','-an','-fps_mode','passthrough','-pix_fmt','bgr24','-f','rawvideo','-'],stdout=sp.PIPE)
    matte=None
    if 'maskVideo' in c:
        mp=src(c['maskVideo']);m=probe(mp)
        require((m['width'],m['height'],Fraction(m['avg_frame_rate']))==(w,h,fps),tr('Проверь размер и FPS маски'))
        matte=getframes(mp)
    dec=getframes(path)
    enc=sp.Popen([FF,'-v','error','-nostdin','-n','-f','rawvideo','-pixel_format','bgr24','-video_size',f'{W}x{H}','-framerate',str(fps),'-i','-',*VIDEO,'-i',path,'-map','0:v','-map','1:a:0?','-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',str(out)],stdin=sp.PIPE)
    i=0;q=None;prev=None;last=None
    def nextframe(pipe):
        data=pipe.stdout.read(w*h*3)
        return np.frombuffer(data,np.uint8).reshape((h,w,3)) if data else None
    try:
        while True:
            frame=nextframe(dec)
            if frame is None:break
            if matte:
                m=nextframe(matte);require(m is not None,tr('Маска короче плана'))
                mask=m[:,:,0]
            if mode=='track':
                gray=cv.cvtColor(frame,cv.COLOR_BGR2GRAY)
                if i in anchors:q=anchors[i]
                elif q is not None:
                    roi=cv.fillConvexPoly(np.zeros_like(gray),np.int32(q),255)
                    p=cv.goodFeaturesToTrack(prev,120,.01,4,mask=roi)
                    new=None
                    if p is not None and len(p)>=6:
                        n,ok,_=cv.calcOpticalFlowPyrLK(prev,gray,p,None)
                        good=ok.flatten()>0
                        if good.sum()>=6:
                            mat,inliers=cv.findHomography(p[good],n[good],cv.RANSAC,2.0)
                            if mat is not None and inliers.sum()>=max(6,good.sum()*.55):
                                test=cv.perspectiveTransform(q[None],mat)[0]
                                if cv.isContourConvex(test) and .65<cv.contourArea(test)/cv.contourArea(q)<1.55 and np.max(np.linalg.norm(test-q,axis=1))<.2*max(w,h):new=test
                    q=new
                    if q is None:issues.append([i,tr('Потерян трек. Графика скрыта до следующей привязки')])
                prev=gray
                track.append(q.tolist() if q is not None else None)
                if q is not None:
                    if (q<0).any() or (q[:,0]>=w).any() or (q[:,1]>=h).any():issues.append([i,tr('Выход за край')])
                    if overlay is not None:
                        warped=cv.warpPerspective(overlay,projection(q,overlay.shape),(w,h))
                        alpha=warped[:,:,3:4].astype(np.float32)/255
                        if mask is not None:alpha*=1-mask[:,:,None].astype(np.float32)/255
                        frame=(frame*(1-alpha)+warped[:,:,:3]*alpha).astype(np.uint8)
                    elif c.get('outline'):frame=cv.polylines(frame.copy(),[np.int32(q)],True,(80,240,180),2)
            else:
                if i in regions:current=regions[i]
                cw,ch=min(w,int(h*W/H)),min(h,int(w*H/W))
                pad=c.get('margin',.04)
                require(0<=pad<.45,tr('margin от 0 до 0.45'))
                safe=current is not None
                if safe:
                    half=np.array([cw,ch])*.5
                    low=np.maximum(half,current.max(0)-half*(1-2*pad))
                    high=np.minimum(np.array([w,h])-half,current.min(0)+half*(1-2*pad))
                    safe=np.all(low<=high)
                if safe:
                    goal=current.mean(0)
                    center=np.clip(goal if center is None else center*.8+goal*.2,low,high)
                    x,y=np.int32(np.rint(center-half))
                    frame=cv.resize(frame[y:y+ch,x:x+cw],(W,H))
                else:
                    if last!='fit':issues.append([i,tr('Вписан весь план. Проверь композицию')])
                    ratio=min(W/w,H/h);a,b=round(w*ratio),round(h*ratio)
                    result=np.zeros((H,W,3),np.uint8);x,y=(W-a)//2,(H-b)//2
                    result[y:y+b,x:x+a]=cv.resize(frame,(a,b))
                    frame=result
                last='crop' if safe else 'fit'
            enc.stdin.write(frame.tobytes());i+=1
        enc.stdin.close()
        require(dec.wait()==0 and enc.wait()==0 and i>0,tr('Ошибка обработки видео'))
        if matte:require(nextframe(matte) is None and matte.wait()==0,tr('Проверь длительность маски'))
    finally:
        for proc in (enc,dec,matte):
            if proc and proc.poll() is None:proc.kill();proc.wait()
    report=dict(frames=i,sourceSize=[w,h],size=[W,H],fps=str(fps),issues=issues)
    require(int(probe(str(out))['nb_frames'])==i,tr('Изменилось число кадров'))
    save(out.with_suffix('.json'),dict(report,points=track))
    return report

if __name__=='__main__':
    try:
        op=sys.argv[1]
        if op=='doctor':
            print(json.dumps({x:bool(find_spec(x)) for x in ('cv2','numpy','playwright','sherpa_onnx','faster_whisper','yaml')}))
        else:
            manifest=Path(sys.argv[2]).resolve(strict=True)
            base=manifest.parent
            config=load(manifest)
            out=Path(sys.argv[3]).resolve()
            require(out.suffix.lower()==('.json' if op=='speech' else '.mp4'),tr('Проверь расширение результата'))
            require(not out.exists() and not out.with_suffix('.json').exists(),tr('Нужны новые имена для результата и отчёта'))
            out.parent.mkdir(parents=True,exist_ok=True)
            if op=='speech':result=speech(config,out)
            elif op=='demo' and config.get('driver')=='webdriver':
                from native import capture
                result=capture(config,base,out,FF)
            elif op=='demo':
                from demo import demo
                result=demo(config,base,out,FF)
            else:result=process(config,out,op)
            print(json.dumps(result,ensure_ascii=False))
    except Exception as e:
        print('STOP:',e,file=sys.stderr);sys.exit(1)
