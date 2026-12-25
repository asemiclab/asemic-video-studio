"""Record an existing loopback WebDriver test session. No server, app or session creation."""
from avs_i18n import tr
import base64, json, time, tempfile, subprocess as sp, http.client, math, re, os
from pathlib import Path
from urllib.parse import quote
import cv2 as cv
import numpy as np

def capture(c,base,out,ff):
    session=c['session']
    if not re.fullmatch('[a-zA-Z0-9._-]{1,160}',session) or session in ('.','..'):
        raise ValueError(tr('Неверный ID тестовой сессии'))
    port=c.get('port',4723)
    if not isinstance(port,int) or not 1<=port<=65535:raise ValueError(tr('Порт'))
    route=c.get('basePath','')
    if route not in ('','/wd/hub'):raise ValueError(tr('Неверный путь WebDriver'))
    prefix=route+'/session/'+session
    def request(path,payload=None):
        conn=http.client.HTTPConnection('127.0.0.1',port,timeout=8)
        try:
            body=None if payload is None else json.dumps(payload).encode('utf-8')
            conn.request('GET' if body is None else 'POST',prefix+path,body,{'Content-Type':'application/json'})
            response=conn.getresponse()
            if response.status!=200:raise ValueError('WebDriver '+str(response.status)+tr(' — проверь сессию и селектор'))
            return json.loads(response.read(32*1024*1024))['value']
        finally:conn.close()
    def find(selector):
        strategy=c.get('using','accessibility id')
        if strategy not in ('accessibility id','id','name'):raise ValueError(tr('Проверь using'))
        for _ in range(12):
            try:
                result=request('/element',{'using':strategy,'value':selector})
                el=result.get('element-6066-11e4-a52e-4f735466cecf') or result['ELEMENT']
                if not el or el in ('.','..'):raise ValueError(tr('Некорректный элемент'))
                return '/element/'+quote(el,safe='')
            except ValueError:time.sleep(.12)
        raise ValueError(tr('Не найден элемент ')+selector)
    def grab():
        raw=base64.b64decode(request('/screenshot'),validate=True)
        im=cv.imdecode(np.frombuffer(raw,np.uint8),cv.IMREAD_COLOR)
        if im is None or im.shape[:2]!=(height,width):raise ValueError(tr('Размер снимка отличается от тестового экрана'))
        return im
    if not c.get('steps') or not c.get('appMarker'):raise ValueError(tr('Нужны steps и уникальный appMarker приложения'))
    width,height=c['size'];fps=c.get('fps',24)
    if not all(type(v)==int and 64<=v<=8192 and v%2==0 for v in (width,height)) or not isinstance(fps,int) or not 1<=fps<=60:raise ValueError(tr('Проверь размер и FPS'))
    frames=0;events=[]
    with tempfile.TemporaryDirectory() as temp:
        raw=str(Path(temp)/'recording.mp4')
        writer=sp.Popen([ff,'-v','error','-n','-f','rawvideo','-pix_fmt','bgr24','-s',f'{width}x{height}','-r',str(fps),'-i','-','-c:v','libx264','-pix_fmt','yuv420p',raw],stdin=sp.PIPE)
        def paint(image,x,y,z,click):
            nonlocal frames
            w,h=round(width/z),round(height/z)
            left=int(np.clip(x-w/2,0,width-w));top=int(np.clip(y-h/2,0,height-h))
            pic=cv.resize(image[top:top+h,left:left+w],(width,height))
            pt=round((x-left)*width/w),round((y-top)*height/h)
            cv.circle(pic,pt,12 if click else 7,(70,240,190),-1,cv.LINE_AA)
            if click:cv.circle(pic,pt,18,(70,240,190),2,cv.LINE_AA)
            writer.stdin.write(pic.tobytes());frames+=1
        x,y=width/2,height/2
        try:
            for index,step in enumerate(c['steps']):
                begin=frames
                if step.get('action','show') not in ('show','click'):raise ValueError(tr('Допустимы только show и click'))
                if not step.get('expect'):raise ValueError(tr('Укажи expect до выполнения действия'))
                hold=step.get('hold',1);zoom=step.get('zoom',1)
                if not (1<=zoom<=4 and .1<=hold<=60):raise ValueError(tr('Проверь hold и zoom'))
                find(c['appMarker'])
                target=find(step['selector'])
                r=request(target+'/rect')
                dx=r['x']+r['width']/2;dy=r['y']+r['height']/2
                if not (0<=dx<width and 0<=dy<height):raise ValueError(tr('Координаты вне окна'))
                frame=grab();count=max(2,round(fps*.45))
                for n in range(1,count+1):
                    t=(1-math.cos(math.pi*n/count))/2
                    paint(frame,x+(dx-x)*t,y+(dy-y)*t,1+(zoom-1)*t,False)
                x,y=dx,dy
                if step.get('action')=='click':
                    for _ in range(max(1,round(.12*fps))):paint(frame,x,y,zoom,True)
                    request(target+'/click',{})
                find(c['appMarker'])
                proof=find(step['expect'])
                if step.get('text') and step['text'] not in request(proof+'/text'):raise ValueError(tr('Не совпал результат шага ')+str(index+1))
                elapsed=0;total=max(1,round(hold*fps));start=time.monotonic()
                while elapsed<total:
                    frame=grab()
                    stop=min(total,max(elapsed+1,round((time.monotonic()-start)*fps)))
                    for _ in range(elapsed,stop):paint(frame,x,y,zoom,False)
                    elapsed=stop;time.sleep(max(0,start+elapsed/fps-time.monotonic()))
                events.append(dict(step=index+1,start=begin,end=frames,verified=True))
            writer.stdin.close()
            if writer.wait():raise ValueError(tr('Ошибка записи видео'))
        finally:
            if writer.poll() is None:writer.kill();writer.wait()
        sp.run([ff,'-v','error','-n','-i',raw,'-c','copy','-movflags','+faststart',str(out)],check=True)
    report=dict(frames=frames,fps=fps,steps=events)
    with out.with_suffix('.json').open('x') as f:json.dump(report,f,indent=2)
    return report
