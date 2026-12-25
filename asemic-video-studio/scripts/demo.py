"""Scripted, local-only browser capture with visible cursor, focus and assertions."""
from avs_i18n import tr
import os, time, json, math, sys, subprocess as sp, tempfile
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import url2pathname
import numpy as np
import cv2 as cv
from playwright.sync_api import sync_playwright

def demo(c,base,out,ff):
    width,height=c.get('size',[1280,720]);fps=c.get('fps',24)
    if not all(type(v)==int and 240<=v<=4096 and v%2==0 for v in (width,height)) or not isinstance(fps,int) or not 1<=fps<=60:
        raise ValueError(tr('Проверь размер и FPS'))
    if 'url' in c:
        u=urlparse(c['url'])
        if u.scheme!='http' or u.hostname not in ['localhost','127.0.0.1','::1'] or u.username:
            raise ValueError(tr('Разрешён только локальный тестовый стенд'))
        url=u.geturl(); folder=None
    else:
        html=(base/c['html']).resolve(strict=True)
        if html.suffix.lower() not in ('.html','.htm'):raise ValueError(tr('Нужен HTML'))
        folder=html.parent;url=html.as_uri()
    def route(req):
        v=urlparse(req.request.url)
        if folder:
            ok=v.scheme=='file' and not v.netloc and Path(url2pathname(v.path)).resolve().is_relative_to(folder)
        else:
            ok=v.scheme=='http' and v.netloc==u.netloc and req.request.method in ('GET','HEAD')
        if ok:req.continue_()
        else:req.abort()
    if not c.get('steps'):raise ValueError(tr('Нужны шаги'))
    frames=0;events=[]
    with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,chromium_sandbox=True,channel=c.get('channel','msedge' if sys.platform=='win32' else 'chromium'))
        context=browser.new_context(viewport={'width':width,'height':height},service_workers='block',accept_downloads=False)
        context.route('**/*',route)
        context.route_web_socket('**/*',lambda ws:ws.close())
        page=context.new_page();page.set_default_timeout(5000)
        page.goto(url,wait_until='networkidle')
        raw=str(Path(temp)/'recording.mp4')
        writer=sp.Popen([ff,'-nostdin','-v','error','-n','-f','rawvideo','-pix_fmt','bgr24','-s',f'{width}x{height}','-r',str(fps),'-i','-','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',raw],stdin=sp.PIPE)
        x,y=width*.8,height*.7
        def grab():
            return cv.imdecode(np.frombuffer(page.screenshot(type='png'),np.uint8),cv.IMREAD_COLOR)
        def paint(image,xx,yy,z,click=False,cursor=True):
            nonlocal frames
            cw=round(width/z);ch=round(height/z)
            left=int(np.clip(xx-cw*.5,0,width-cw));top=int(np.clip(yy-ch*.5,0,height-ch))
            buf=cv.resize(image[top:top+ch,left:left+cw],(width,height))
            pt=round((xx-left)*width/cw),round((yy-top)*height/ch)
            if cursor:
                cv.circle(buf,pt,16 if click else 8,(40,45,46),-1,cv.LINE_AA)
                cv.circle(buf,pt,13 if click else 6,(120,248,203),-1,cv.LINE_AA)
                if click:cv.circle(buf,pt,23,(120,248,203),2,cv.LINE_AA)
            writer.stdin.write(buf.tobytes());frames+=1
        try:
            for i,step in enumerate(c['steps']):
                begin=frames;z=float(step.get('zoom',1));hold=float(step.get('hold',1))
                if not 1<=z<=4 or not .1<=hold<=60:raise ValueError(tr('Проверь zoom и hold'))
                action=step.get('action','show')
                if action not in ['click','fill','show']:raise ValueError(tr('Поддерживаются show, click, fill'))
                target=page.locator(step['selector'])
                target.wait_for(state='visible');target.scroll_into_view_if_needed()
                rect=target.bounding_box()
                dx=rect['x']+rect['width']/2;dy=rect['y']+rect['height']/2
                page.evaluate("document.getElementById('__avs_caption__')?.remove()")
                image=grab();count=max(2,round(fps*.42))
                for j in range(count):
                    f=(1-math.cos(math.pi*(j+1)/count))/2
                    paint(image,x+(dx-x)*f,y+(dy-y)*f,1+(z-1)*f)
                x,y=dx,dy;page.mouse.move(x,y)
                if action=='click':
                    for _ in range(max(1,round(.12*fps))):paint(grab(),x,y,z,True)
                    target.click()
                elif action=='fill':
                    if target.get_attribute('type')=='password':raise ValueError(tr('Нельзя записывать пароль'))
                    target.fill(step['value'])
                expected=page.locator(step['expect'])
                expected.wait_for(state='visible')
                if 'text' in step and step['text'] not in expected.inner_text():
                    raise ValueError(tr('Шаг ')+str(i+1)+tr(' — ожидаемый текст отсутствует'))
                if step.get('caption'):
                    page.evaluate("""([text,z,x,y])=>{
                      const e=document.createElement('span');e.id='__avs_caption__';e.textContent=text;
                      const w=innerWidth/z,h=innerHeight/z;
                      Object.assign(e.style,{position:'fixed',left:Math.max(w/2,Math.min(x,innerWidth-w/2))+'px',top:Math.max(h/2,Math.min(y,innerHeight-h/2))+.4*h+'px',transform:'translate(-50%,-50%)',font:'600 '+Math.round(innerHeight/31/z)+'px system-ui',maxWidth:(w*.88)+'px',color:'white',background:'#111c',padding:(8/z)+'px',borderRadius:'5px',pointerEvents:'none',zIndex:'2147483647'});document.body.append(e)
                    }""",[step['caption'],z,x,y])
                start=time.monotonic();done=0;total=round(fps*hold)
                while done<total:
                    image=grab()
                    upto=min(total,max(done+1,round((time.monotonic()-start)*fps)))
                    for _ in range(done,upto):paint(image,x,y,z,cursor=step.get("holdCursor",True))
                    done=upto
                    time.sleep(max(0,start+done/fps-time.monotonic()))
                events.append(dict(step=i+1,start=begin,end=frames,action=action,verified=True))
            writer.stdin.close()
            if writer.wait():raise ValueError(tr('Не собрана запись'))
        finally:
            if writer.poll() is None:writer.kill();writer.wait()
            browser.close()
        args=[ff,'-nostdin','-v','error','-n','-i',raw]
        if 'narration' in c:
            sound=(base/c['narration']).resolve(strict=True)
            args+=['-protocol_whitelist','file','-format_whitelist','wav,mp3,flac,ogg,mov,mp4,m4a,3gp,3g2,mj2','-i',str(sound),'-map','0:v','-map','1:a','-c:a','aac']
        sp.run(args+['-c:v','copy','-movflags','+faststart',str(out)],check=True)
    report=dict(frames=frames,fps=fps,steps=events)
    with out.with_suffix('.json').open('x') as f:json.dump(report,f,indent=2)
    return report
