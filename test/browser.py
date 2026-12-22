from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 b=pw.firefox.launch() if os.getenv('FIREFOX') else pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':950})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(os.getenv('PRISM_TEST_URL','http://127.0.0.1:3000/'))
 p.set_default_timeout(10000)
 def check(want):
  assert p.inner_text('#state')==want,(want,p.inner_text('#state'),errors)
 def click(id):p.click('#'+id)
 check('Blocked')
 for width in [375,510,760,900]:
  p.set_viewport_size({'width':width,'height':950})
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth && Array.from(document.querySelectorAll(".stageBtn")).every(b=>b.scrollWidth<=b.clientWidth)'),width
 p.set_viewport_size({'width':1280,'height':950})
 for name in ["Power","PCB","History","BOM","Reviews","Overview"]:
  item=p.locator('.sidebar [aria-label="'+name+'"]')
  item.click()
  assert item.get_attribute('aria-current')=='location'
  if name in ["History","BOM"]:
   assert p.locator('#history' if name=="History" else "#parts").get_attribute("aria-pressed")=="true"
 assert p.locator('.power').bounding_box()['y']<540
 p.locator('.sidebar [aria-label="Engineering evidence"]').click()
 assert p.is_visible('#releaseDialog')
 click('releaseClose')
 p.locator('.stageBtn').first.click()
 assert p.is_visible('#releaseDialog')
 click('releaseClose')
 click('gate');assert '800 / 700 mA' in p.inner_text('#releaseBody');click('releaseClose')
 click('compare');assert 'Current margin' in p.inner_text('#releaseBody');click('releaseClose')
 click('eco');assert p.locator('.taskLabel').count()==3
 with p.expect_download() as tasks:p.locator('#releaseBody .primary').click()
 assert 'Verify electrical' in Path(tasks.value.path()).read_text()
 click('releaseClose')
 assert p.evaluate('getComputedStyle(document.querySelector(".grid")).display')=='grid'
 click('olda');click('newb');click('zoom');click('zoom')
 click('changed');assert p.locator('#table tr').count()==2
 click('changed')
 with p.expect_download() as d:click('offline')
 d.value.save_as('../Prism.html')
 tab=b.new_page()
 tab.set_content(Path('../Prism.html').read_text())
 assert tab.inner_text('#state')=='Blocked'
 tab.close()
 p.screenshot(path='../screen.png')
 assert p.inner_text('#balance')=='100 mA over'
 click('fit');assert p.inner_text('#balance')=='0 mA spare'
 check('Blocked')
 p.locator('#loads button').last.click()
 click('disableLoad');assert p.inner_text('#balance')=='60 mA spare'
 click('restore');click('treeA');assert p.inner_text('#balance')=='200 mA spare'
 click('treeB');click('action')
 assert '100 → 100' in p.inner_text('#previewSwap')
 click('submit');check('Review required')
 assert p.inner_text('#balance')=='100 mA spare'
 for domain in ['power','thermal','mechanical']:
  click('action')
  assert p.locator('#branches [aria-pressed=true]').get_attribute('data-review')==domain
  click('verify');p.fill('#note','Checked '+domain);click('submit')
 click('action');click('submit');check('Approved')
 with p.expect_download() as exp:click('export')
 assert 'Checked power' in Path(exp.value.path()).read_text()
 p.reload();check('Approved')
 click('gate');assert 'Checks passed' in p.inner_text('#releaseBody');click('releaseClose')
 click('history')
 assert 'Final approval' in p.inner_text('.audit-current')
 assert p.inner_text('.auditBadge.is-current')=='Active'
 with p.expect_download() as audit:p.locator('.auditBanner button').click()
 log=Path(audit.value.path()).read_text()
 assert 'Final approval (current)' in log
 for domain in ['power','thermal','mechanical']:assert 'Checked '+domain in log
 p.set_viewport_size({'width':375,'height':800})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 p.set_viewport_size({'width':1280,'height':950})
 click('parts');click('import')
 p.fill('#csv','bad');click('submit');assert p.inner_text('#error')
 p.fill('#csv','Reference,MPN,Load_mA,Limit_mA\nU1,X,,1000\nU2,Y,560,');click('submit');check('Data needed')
 click('reset');click('submit');check('Blocked')
 p.set_viewport_size({'width':375,'height':800})
 p.screenshot(path='../mobile.png')
 assert p.evaluate('document.documentElement.scrollWidth<=375')
 click('battery');click('submit');check('Blocked')
 assert p.locator('#layout .stageMap button').count()==7
 p.locator('.stageMap button').filter(has_text='VR1').click()
 assert 'BOOST' in p.inner_text('#layout')
 old=p.inner_text('#simResult')
 p.locator('#loadSlider').press('Home')
 assert old!=p.inner_text('#simResult')
 click('coincident')
 p.locator('#loadSlider').press('End')
 check('Blocked')
 click('clearSim')
 assert p.locator('#railList button').count()==3
 assert "W loss" in p.inner_text("#railInfo")
 assert '1,444.44' in p.inner_text('#railList')
 p.locator('#volts input').press('End')
 assert '1,031.75' in p.inner_text('#railList')
 check('Blocked')
 assert p.evaluate('document.documentElement.scrollWidth<=375')
 p.set_viewport_size({'width':1280,'height':950})
 p.reload();check('Blocked');p.evaluate('window.scrollTo(0,0)');p.screenshot(path='../rails.png')
 click('import');p.fill('#csv','Reference,Value,Footprint,Qty\n"R1,R2",10k,0603,2');click('submit');check('Data needed')
 assert 'R1' in p.inner_text('#gaps')
 click('import');click('extras')
 p.set_input_files('#anno',{'name':'data.csv','mimeType':'text/csv','buffer':b'Reference,Role,Mass_g\nR1,passive,0.2\nR2,passive,0.2'})
 p.wait_for_function('document.querySelector("#importStatus").textContent.includes("attached")')
 click('submit');check('Data needed')
 assert '0.4 / 100' in p.inner_text('#checks')
 click('import');p.fill('#csv','Locations;Stock;Count\nR3;X;1')
 click('mapColumns')
 for i,v in enumerate(['ref','mpn','qty']):p.locator('#mapper select').nth(i).select_option(v)
 p.locator('#mapper button').click()
 click('submit');check('Data needed')
 assert 'R3' in p.inner_text('#table')
 click('editor');p.locator('#limits input').first.fill('40');click('submit')
 click('editor');assert p.locator('#limits input').first.input_value()=='40'
 click('close');click('newBoard');assert p.locator('#linksPreview button').count()==3
 click('close')
 click('dual');click('submit');check('Blocked')
 assert '3,648.8 / 3,000' in p.inner_text('#releaseFacts')
 assert '236.3 / 250' in p.inner_text('#releaseFacts')
 click('dual');p.select_option('#pdbCandidate','c');click('submit');check('Review required')
 assert '1.7 g margin' in p.inner_text('#releaseFacts')
 assert not errors,errors
 print('Browser checks passed')
 b.close()
