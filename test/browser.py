from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 b=pw.firefox.launch() if os.getenv('FIREFOX') else pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':950})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(os.getenv('PRISM_TEST_URL','http://127.0.0.1:3000/'))
 p.set_default_timeout(30000)
 def check(want):
  assert p.inner_text('#state')==want,(want,p.inner_text('#state'),errors)
 def click(id):p.click('#'+id)
 def page(name):
  item=p.locator('.sidebar [aria-label="'+name+'"]')
  item.click()
  assert item.get_attribute('aria-current')=='page'
  assert p.is_visible('#boardTitle')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
 click('collapse')
 assert p.locator('#collapse').get_attribute('aria-expanded')=='false'
 click('theme')
 p.reload()
 assert p.locator('html').get_attribute('data-theme')=='dark'
 assert p.locator('#collapse').get_attribute('aria-expanded')=='false'
 click('collapse')
 page('Reviews')
 check('Blocked')
 for width in [375,510,760,900]:
  p.set_viewport_size({'width':width,'height':950})
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth && Array.from(document.querySelectorAll(".stageBtn")).every(b=>b.scrollWidth<=b.clientWidth)'),width
 p.set_viewport_size({'width':1280,'height':950})
 for name in ["Power","PCB","History","BOM","Reviews","Overview"]:
  page(name)
  if name in ["History","BOM"]:
   assert p.locator('#history' if name=="History" else "#parts").get_attribute("aria-pressed")=="true"
 assert '800 / 1,000 mA' in p.inner_text('#deep') and '800 / 700 mA' in p.inner_text('#deep')
 assert p.locator('.power').bounding_box()['y']<540
 p.locator('#loads button').last.click()
 assert p.is_visible('#demand') and 'D1' in p.inner_text('#target')
 p.go_back()
 assert p.is_visible('#overviewReviews')
 page('Engineering evidence')
 assert 'Calculation basis' in p.inner_text('#methods')
 assert p.is_visible('#proof') and not p.is_visible('.power')
 page('Project settings')
 assert p.is_visible('#appearance')
 click('appearance')
 assert p.locator('html').get_attribute('data-theme')=='light'
 page('Reviews')
 p.locator('.stageBtn').first.click()
 assert p.is_visible('#releaseDialog')
 click('releaseClose')
 click('gate');assert '800 / 700 mA' in p.inner_text('#releaseBody');click('releaseClose')
 click('compare');assert 'Current margin' in p.inner_text('#releaseBody');click('releaseClose')
 click('eco');assert p.locator('.taskLabel').count()==3
 with p.expect_download() as tasks:p.locator('#releaseBody .primary').click()
 assert 'Verify electrical' in Path(tasks.value.path()).read_text()
 click('releaseClose')
 page('PCB')
 assert p.evaluate('getComputedStyle(document.querySelector(".grid")).display')=='grid'
 assert 'Placement coverage' in p.inner_text('#deep')
 click('olda');click('newb');click('zoom');click('zoom')
 page('BOM')
 assert 'Part changes' in p.inner_text('#deep')
 p.fill('#library input','REG-700')
 assert p.locator('#table tr:visible').count()==2
 p.fill('#library input','')
 click('changed');assert p.locator('#table tr').count()==2
 click('changed')
 with p.expect_download() as d:click('offline')
 d.value.save_as('../Prism.html')
 tab=b.new_page()
 tab.set_content(Path('../Prism.html').read_text())
 assert tab.inner_text('#state')=='Blocked'
 tab.close()
 page('Overview')
 p.screenshot(path='../screen.png')
 page('Power')
 assert 'Reduce all loads 12.5%' in p.inner_text('#deep')
 p.select_option('[aria-label="Simulation target"]','U3')
 assert '-170 mA' in p.inner_text('#deep')
 assert p.inner_text('#balance')=='100 mA over'
 assert p.locator('#fit').is_disabled()
 p.locator('#loads button').first.click()
 click('fit');assert p.inner_text('#balance')=='0 mA spare'
 check('Blocked')
 p.locator('#loads button').last.click()
 click('disableLoad');assert p.inner_text('#balance')=='60 mA spare'
 click('restore');click('treeA');assert p.inner_text('#balance')=='200 mA spare'
 click('treeB');page('Overview');click('action')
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
 page('Engineering evidence')
 with p.expect_download() as pdf:click('pdf')
 pdf.value.save_as('../review.pdf')
 assert Path('../review.pdf').read_bytes().startswith(b'%PDF-')
 page('History')
 assert 'Final approval' in p.inner_text('.audit-current')
 assert p.inner_text('.auditBadge.is-current')=='Active'
 with p.expect_download() as audit:p.locator('.auditBanner button').click()
 log=Path(audit.value.path()).read_text()
 assert 'Final approval (current)' in log
 for domain in ['power','thermal','mechanical']:assert 'Checked '+domain in log
 p.set_viewport_size({'width':375,'height':800})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 p.set_viewport_size({'width':1280,'height':950})
 page('BOM');click('import')
 p.fill('#csv','bad');click('submit');assert p.inner_text('#error')
 p.fill('#csv','Reference,MPN,Load_mA,Limit_mA\nU1,X,,1000\nU2,Y,560,');click('submit');check('Data needed')
 page('BOM');click('reset');click('submit');check('Blocked')
 p.set_viewport_size({'width':375,'height':800})
 p.screenshot(path='../mobile.png')
 assert p.evaluate('document.documentElement.scrollWidth<=375')
 page('Project settings');click('battery');click('submit');check('Blocked')
 p.locator('#railList button').last.click()
 assert p.is_visible('#railInfo')
 page('PCB')
 assert p.locator('#layout .stageMap button').count()==7
 p.locator('.stageMap button').filter(has_text='VR1').click()
 assert 'BOOST' in p.inner_text('#layout')
 page('Power')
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
 page('PCB')
 assert '0.4 / 100' in p.inner_text('#checks')
 click('import');p.fill('#csv','Locations;Stock;Count\nR3;X;1')
 click('mapColumns')
 for i,v in enumerate(['ref','mpn','qty']):p.locator('#mapper select').nth(i).select_option(v)
 p.locator('#mapper button').click()
 click('submit');check('Data needed')
 page('BOM')
 assert 'R3' in p.inner_text('#table')
 page('Power');click('editor');p.locator('#limits input').first.fill('40');click('submit')
 page('Power');click('editor');assert p.locator('#limits input').first.input_value()=='40'
 click('close');click('newBoard');assert p.locator('#linksPreview button').count()==3
 p.locator('.wiring button').last.drag_to(p.locator('.wiring button').first)
 assert p.locator('#editGrid details').last.locator('[data-field=rail]').input_value()=='BAT'
 p.locator('.partsBar button').nth(1).drag_to(p.locator('.wiring button').nth(1))
 assert p.locator('#editGrid details').last.locator('[data-field=input]').input_value()=='VCC'
 p.locator('.wiring button').nth(1).drag_to(p.locator('.wiring button').last)
 assert 'rejected' in p.inner_text('.draftStatus')
 click('close')
 check('Data needed')
 click('dual');click('submit');check('Blocked')
 assert '3,648.8 / 3,000' in p.inner_text('#releaseFacts')
 assert '236.3 / 250' in p.inner_text('#releaseFacts')
 click('dual');p.select_option('#pdbCandidate','c');click('submit');check('Review required')
 assert '1.7 g margin' in p.inner_text('#releaseFacts')
 # The flow is live on Power and never changes the saved decision.
 page('Power')
 assert p.locator('#energy .flowNode').count()>=6
 p.locator('#energy .flowNode').filter(has_text='J3').click()
 assert p.input_value('#consumer')=='J3'
 click('coincident')
 assert 'Coincident peak' in p.inner_text('#energy')
 before=p.inner_text('#energy')
 p.locator('#loadSlider').press('End')
 assert p.inner_text('#energy')!=before
 click('clearSim')
 check('Review required')
 page('BOM');click('import')
 def upload(name,content):
  p.set_input_files('#file',{'name':name,'mimeType':'image/png' if name.endswith('png') else 'text/plain','buffer':content})
 upload('board.kicad_pcb',b'(kicad_pcb (footprint "R:0603" (layer "B.Cu")(at 5 -2 90)(fp_text reference R1)(property "Mass_g" "0.1")))')
 p.wait_for_selector('#extraction:not(:empty)')
 assert 'PCB positions attached' in p.inner_text('#extraction')
 click('submit');check('Data needed');page('PCB')
 assert 'bottom' in p.inner_text('#deep') and 'R1' in p.inner_text('#deep')
 click('import')
 upload('board.png',p.screenshot())
 p.locator('.photoFrame img').click()
 p.locator('.photoFields input').nth(0).fill('C3')
 p.locator('.photoFields input').nth(1).fill('10uF')
 p.get_by_role('button',name='Add part',exact=True).click()
 p.get_by_role('button',name='Finish tagging').click()
 assert 'C3,10uF' in p.input_value('#csv')
 click('submit');page('BOM')
 assert 'C3' in p.inner_text('#table')
 p.set_viewport_size({'width':1920,'height':1000})
 if p.locator('#collapse').get_attribute('aria-expanded')=='true':click('collapse')
 assert p.locator('main').bounding_box()['width']>1800
 assert not errors,errors
 print('Browser checks passed')
 b.close()
