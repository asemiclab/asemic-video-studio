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
    print(page.locator("button").all_text_contents(),errors)
    def until(expr):
        for _ in range(80):
            if page.evaluate(expr):return
            page.wait_for_timeout(50)
        raise AssertionError((expr,errors))
    def click(t):page.get_by_role('button',name=t,exact=True).click()
    page.screenshot(path=str(out/'review.png'),full_page=True)
    page.locator('#rail button').nth(1).click()
    click('Сравнение')
    until("[...document.querySelectorAll('video')].length===2 && [...document.querySelectorAll('video')].every(v=>v.readyState>=2)")
    page.locator('#next').click()
    assert page.locator('#bar').input_value()=='1'
    click('Пуск');until("document.getElementById('bar').value>4")
    page.locator('#back').click()
    times=page.locator('video').evaluate_all('(vs)=>vs.map(v=>v.currentTime)')
    assert abs(times[0]-times[1])<.06, times
    click('Выбрать A')
    page.locator('#note').fill('Сравнить стык')
    click('Добавить')
    click('Фильм')
    until("document.querySelector('video').readyState>=2")
    page.locator('#bar').evaluate("e=>{e.value=69;e.dispatchEvent(new Event('input'))}")
    page.locator('#note').fill('Проверить титры')
    click('Добавить')
    page.reload(wait_until='networkidle')
    with page.expect_download() as download:click('Экспорт решений')
    download.value.save_as(out/'decisions.json')
    data=json.loads((out/'decisions.json').read_text(encoding='utf8'))
    assert data['notes'][-1]['shot']=='03' and data['notes'][-1]['frame']==69
    assert data['picks']==[dict(shot='02',take='A')]
    page.set_viewport_size(dict(width=390,height=844))
    click('Сравнение')
    page.screenshot(path=str(out/'mobile.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    print('PASS: review, synced video, frame step, notes, selection, reload, export, mobile layout')
    browser.close()
