"""Exercise a real choice under the project prefix at phone and desktop widths."""
import functools,threading,shutil,os,tempfile,json
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
slug=json.loads((root/'tool.json').read_text())['id']
cfg=json.loads((root/'collection.json').read_text())
out=root/'browser-checks'
out.mkdir(exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
    shutil.copytree(root/'dist',Path(t)/slug)
    http=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=t))
    threading.Thread(target=http.serve_forever,daemon=True).start()
    b=p.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None,args=['--disable-gpu'])
    for w in (320,390,1280):
        errors=[]
        tab=b.new_page(viewport={'width':w,'height':880}, reduced_motion='reduce' if w==320 else 'no-preference')
        tab.on('pageerror',lambda e:errors.append(str(e)))
        tab.route('**/assets/tool-metrics.js',lambda route:route.fulfill(content_type='application/javascript',body=''))
        tab.goto(f'http://127.0.0.1:{http.server_port}/{slug}/')
        assert not errors,errors
        assert tab.locator('h1').is_visible()
        assert tab.locator('#waitName').inner_text().startswith('T6')
        assert tab.locator('#beforeWait span').count()==15
        assert tab.locator('#afterWait span').count()==0
        tab.locator('#dayGuesses button').nth(1).press('Enter')
        answer='#form=T6&from=2023-07&to=2026-04&view=answer'
        assert tab.url.endswith(answer)
        assert tab.locator('#waitTitle').inner_text()=='277.96 days shorter'
        assert tab.locator('#waitNotice').inner_text().startswith('You picked')
        assert tab.locator('#afterWait span').count()==6
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert '2023-07-01' in tab.locator('#waitSourceA').get_attribute('href')
        assert '2026-04-01' in tab.locator('#waitSourceB').get_attribute('href')
        tab.reload()
        assert tab.locator('#endValue').inner_text()=='171.7 days'
        assert tab.locator('#waitNotice').inner_text()==''
        tab.locator('#nextWait').click()
        assert tab.locator('#waitName').inner_text().startswith('L1')
        tab.locator('#waitCustomize').click()
        tab.select_option('#waitForm','L5')
        assert tab.locator('#waitFrom option[value="2024-01"]').count()==0
        tab.select_option('#waitFrom','2023-10')
        tab.select_option('#waitTo','2026-04')
        tab.locator('#showWait').click()
        assert tab.locator('#waitTitle').inner_text()=='586.81 days shorter'
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        tab.locator('#openWaitPlot').click()
        assert tab.locator('#pick').input_value()=='L5'
        assert tab.locator('#when').input_value()=='2026-04'
        assert '306.2' in tab.locator('#result').inner_text()
        tab.select_option('#unit','within_standard_pct')
        assert 'standard' in tab.locator('#plotTitle').inner_text()
        tab.locator('#prev').click()
        assert 'No share reported' in tab.locator('#result').inner_text()
        tab.select_option('#code','T2')
        assert 'T2 alone' in tab.locator('#summary').inner_text()
        tab.select_option('#op','pct')
        assert '%' in tab.locator('#orders').inner_text()
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        tab.select_option('#unit','mean_days')
        control=tab.locator('#'+cfg['selector'])
        result=tab.locator('#result')
        assert control.is_visible() and result.is_visible(),slug
        initial=result.inner_text().strip()
        assert initial and control.locator('option').count()>1,slug
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(slug,w,'initial')
        control.focus()
        before=control.evaluate('s=>s.selectedIndex')
        control.select_option(index=1 if before==0 else 0)
        tab.wait_for_function('s=>document.querySelector("#result").innerText.trim()!==s',arg=initial,timeout=3500)
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(slug,w,'selection')
        assert not errors,errors
        assert result.inner_text().strip() and 'NaN' not in result.inner_text()
        tab.screenshot(path=out/f'{slug}-{w}.png')
        tab.close()
    b.close()
    http.shutdown()
print(slug,'browser checks passed')
