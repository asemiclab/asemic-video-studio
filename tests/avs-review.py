from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,tempfile
base=Path(sys.argv[1]).resolve();out=Path(sys.argv[2]).resolve()
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge' if sys.platform=='win32' else 'chromium',headless=True,chromium_sandbox=True)
    page=browser.new_page(viewport=dict(width=1366,height=850))
    page.set_default_timeout(5000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda x: errors.append(x.text) if x.type=='error' else None)
    page.goto(base.as_uri(),wait_until='networkidle')
    en=page.locator("html").get_attribute("lang")=="en"
    translations={'Сравнение':'Compare','Пуск':'Play','Выбрать A':'Choose A','Добавить':'Add','Фильм':'Film','Экспорт решений':'Export decisions'}
    if en:
        assert not any('А'<=c<='я' for c in page.locator('body').inner_text()),page.locator('body').inner_text()
        assert page.locator('#note').get_attribute('placeholder')=='On this frame'
        assert page.locator('#next').get_attribute('aria-label')=='Next frame'
    def until(expr):
        for _ in range(80):
            if page.evaluate(expr):return
            page.wait_for_timeout(50)
        raise AssertionError((expr,errors))
    def click(t):page.get_by_role('button',name=translations[t] if en else t,exact=True).click()
    page.screenshot(path=str(out/'review.png'),full_page=True)
    page.locator('#rail button').nth(1).click()
    click('Сравнение')
    until("[...document.querySelectorAll('video')].length===2 && [...document.querySelectorAll('video')].every(v=>v.readyState>=2)")
    page.locator('#next').click()
    assert page.locator('#bar').input_value()=='1'
    page.locator("#note").fill("Take 2 · Тест")
    before=page.evaluate("window.originalPlayers=[...document.querySelectorAll('video')]; window.originalPlayers.length")
    page.locator('#language').click()
    assert page.locator("#note").input_value()=="Take 2 · Тест"
    assert page.locator('#bar').input_value()=='1'
    assert page.locator('#tabs .on').inner_text()==('Сравнение' if en else 'Compare')
    assert before==2 and page.evaluate("window.originalPlayers.every(v=>v.isConnected)")
    page.locator('#language').click()
    click('Пуск');until("document.getElementById('bar').value>4")
    page.locator('#back').click()
    times=page.locator('video').evaluate_all('(vs)=>vs.map(v=>v.currentTime)')
    assert abs(times[0]-times[1])<.06, times
    click('Выбрать A')
    page.locator('#note').fill('Check the cut' if en else 'Сравнить стык')
    click('Добавить')
    click('Фильм')
    until("document.querySelector('video').readyState>=2")
    page.locator('#bar').evaluate("e=>{e.value=69;e.dispatchEvent(new Event('input'))}")
    page.locator('#note').fill('Check the titles' if en else 'Проверить титры')
    click('Добавить')
    page.locator('#language').click()
    page.reload(wait_until='networkidle')
    assert page.locator('html').get_attribute('lang')==('ru' if en else 'en')
    page.locator('#language').click()
    with page.expect_download() as download:click('Экспорт решений')
    download.value.save_as(out/'decisions.json')
    data=json.loads((out/'decisions.json').read_text(encoding='utf8'))
    assert data['notes'][-1]['shot']=='03' and data['notes'][-1]['frame']==69
    assert data['picks']==[dict(shot='02',take='A')]
    page.set_viewport_size(dict(width=390,height=844))
    click('Сравнение')
    page.screenshot(path=str(out/'mobile.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    for w in [320,360,600,601,930,931,1024,1366]:
        page.set_viewport_size(dict(width=w,height=760))
        for _ in range(2):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),w
            assert page.evaluate("document.getElementById('save').getBoundingClientRect().right<=innerWidth"),w
            assert page.evaluate("[...document.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1)"),w
            page.locator('#language').click()
    assert not errors,errors
    print('PASS: review, synced video, frame step, notes, selection, reload, export, mobile layout')
    browser.close()
