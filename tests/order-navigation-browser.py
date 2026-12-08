"""Optional Chromium UI test with a real REST server through an injected fetch bridge.
Requires Python requests, playwright and installed Chromium (not runtime dependencies)."""
import os, subprocess, tempfile, time, requests
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:30615'
with tempfile.TemporaryDirectory() as d:
 p=subprocess.Popen(['node','server.js'],env=dict(os.environ,PORT='30615',LOGITRACK_DATA_FILE=d+'/db.json'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  for _ in range(150):
   try:
    if requests.get(BASE+'/api/health',timeout=1).ok:break
   except requests.RequestException:pass
   time.sleep(.1)
  else:raise RuntimeError('server did not start')
  def login(email):
   r=requests.post(BASE+'/api/auth/login',json={'email':email,'password':'123'});r.raise_for_status();return r.json()['token']
  token=login('customer@logistics.com');other=login('customer2@logistics.com')
  def orders(t):return requests.get(BASE+'/api/orders',headers={'Authorization':'Bearer '+t}).json()
  mine=orders(token);theirs=orders(other);assert len(mine)==8 and len(theirs)==8
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server']);page=browser.new_page(viewport={'width':1280,'height':900},reduced_motion='reduce');page.set_default_timeout(7000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   def bridge(source, path, opts):
    r=requests.request(opts.get('method','GET'),BASE+path,headers=opts.get('headers',{}),data=opts.get('body'),timeout=10);return {'status':r.status_code,'body':r.text,'contentType':r.headers.get('content-type','application/json')}
   page.expose_binding('restBridge',bridge)
   page.evaluate("""token=>{const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}};Object.defineProperty(window,'sessionStorage',{value:storage()});Object.defineProperty(window,'localStorage',{value:storage()});sessionStorage.setItem('token',token);localStorage.setItem('logitrack.language','en');window.fetch=async(path,opts={})=>{const r=await window.restBridge(path,opts);return new Response(r.body,{status:r.status,headers:{'content-type':r.contentType}})}}""",token)
   import re
   html=Path('public/index.html').read_text();html=re.sub(r'<link href="/([^"]+)" rel="stylesheet"\s*/>',lambda m:'<style>'+Path('public',m[1]).read_text()+'</style>',html);html=re.sub(r'<script src="/([^"]+)"></script>',lambda m:'<script>'+Path('public',m[1]).read_text()+'</script>',html);page.set_content(html);cards=page.locator('[data-shipment-card]');expect(cards).to_have_count(8);f=page.locator('#shipmentStatusFilter');expect(f).to_have_value('All');assert page.locator('#shipmentFilterCount').inner_text()=='Showing 8 of 8 shipments'
   for status in ['Pending','Approved','Processing','Dispatched','Delivered','Cancelled']:
    f.select_option(status);expect(cards).to_have_count(sum(o['status']==status for o in mine));assert set(cards.evaluate_all('(els)=>els.map(e=>e.dataset.shipmentCard)'))=={o['trackingNumber'] for o in mine if o['status']==status}
   target=next(o for o in mine if o['status']=='Delivered');num=target['trackingNumber'];f.select_option('Pending');page.locator('#trackInput').fill(num.lower());page.locator('#trackInput').press('Enter');card=page.locator('[data-shipment-card="'+num+'"]');expect(card).to_have_class(__import__('re').compile('shipment-highlight'));expect(f).to_have_value('All');expect(cards).to_have_count(8);assert card.evaluate('(e)=>document.activeElement===e');assert card.evaluate('(e)=>e.getBoundingClientRect().top>=0 && e.getBoundingClientRect().top<window.innerHeight');assert page.locator('#publicTrackPanel').count()==0
   page.wait_for_timeout(3300);expect(card).to_have_class(__import__('re').compile('shipment-highlight'));expect(f).to_have_value('All')
   f.select_option('Delivered');page.locator('#trackInput').fill(num);page.locator('#trackButton').click();expect(card).to_have_class(__import__('re').compile('shipment-highlight'));expect(f).to_have_value('Delivered')
   page.locator('#trackInput').fill(theirs[0]['trackingNumber']);page.locator('#trackButton').click();expect(page.locator('#trackFeedback')).to_have_text('Shipment not found in your workspace.');assert page.locator('[data-shipment-card="'+theirs[0]['trackingNumber']+'"]').count()==0;expect(f).to_have_value('Delivered')
   page.locator('[data-lang="zh-HK"]').click();expect(page.locator('#shipmentFilterCount')).to_contain_text('顯示');expect(f).to_have_value('Delivered');assert '已送達' in f.locator('option:checked').inner_text();expect(page.locator('#trackFeedback')).to_have_text('在你的工作區找不到此運單。')
   f.select_option('All');page.locator('#trackInput').fill(num);page.locator('#trackButton').click();expect(card).to_have_class(__import__('re').compile('shipment-highlight'));page.screenshot(path=os.environ.get('LOGITRACK_TEST_SCREENSHOT','tracking-preview.png'));page.set_viewport_size({'width':390,'height':844});f.select_option('Delivered');expect(cards).to_have_count(sum(o['status']=='Delivered' for o in mine));assert f.evaluate('(e)=>e.getBoundingClientRect().right<=window.innerWidth');assert not errors,errors
   print('PASS Chromium + real REST bridge: eight owned orders; All + six status filters; lowercase/Enter tracking; filter reset; actual focus and viewport scroll; poll; matching filter retained; cross-customer denied; bilingual; mobile filter width.',flush=True);browser.close()
 finally:p.terminate();p.wait()
