"""Regressions for the 5 Dec 2026 audit (bugs 2–20). Local pages and intercepted HTTP only."""
import json,os,re,shutil,subprocess
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;PUB=ROOT/'public'
server=subprocess.Popen(['node','tools/serve.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True)
checks=0
def check(ok,label):
 global checks
 assert ok,label
 checks+=1;print('✓ '+label,flush=True)
try:
 # Files and markup
 h404=(PUB/'404.html').read_text(encoding='utf-8');head=h404.split('</head>')[0]
 check(0<head.index('<base')<head.index('stylesheet'),'404 page: base tag comes before the stylesheets (nested wrong links stay styled)')
 for f in ['favicon.ico','apple-touch-icon.png','site.webmanifest','assets/img/logo-192.webp','assets/img/icon-192.png','assets/img/icon-512.png']:check((PUB/f).exists(),'present: '+f)
 check((PUB/'assets/img/logo-192.webp').stat().st_size<20000,'header logo is under 20 KB')
 check(not (PUB/'address-update-20261103.txt').exists() and not (PUB/'_headers').exists(),'leftover public files removed')
 man=json.loads((PUB/'site.webmanifest').read_text());check(len(man['icons'])==2,'web manifest lists app icons')
 idx=(PUB/'index.html').read_text(encoding='utf-8')
 check('hi.js' not in idx and 'logo-192.webp' in idx and 'apple-touch-icon.png' in idx and 'site.webmanifest' in idx,'pages: small logo, icons, manifest; no hi.js for English visitors')
 adm=(PUB/'admin/index.html').read_text(encoding='utf-8');check(adm.index('frame-guard.js')<adm.index('admin.js'),'admin loads the frame guard first')
 base='http://127.0.0.1:'+re.search(r':(\d+)',server.stdout.readline())[1]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'))
  PHONE=dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
  errors=[]
  def ctx_(**kw):
   c=b.new_context(**{**PHONE,**kw});c.route('https://**/*',lambda r:r.abort())
   c.route('**/assets/js/backend-config.js*',lambda r:r.fulfill(content_type='text/javascript',body='window.GW_BACKEND={url:"https://test.supabase.co",publishableKey:"sb_publishable_fixture",bookingEnabled:true};'))
   return c
  def page(c,name):
   p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.goto(base+'/'+name);return p
  reqs=[]
  def api(route):
   hd={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'}
   if route.request.method=='OPTIONS':return route.fulfill(status=204,headers=hd)
   reqs.append(route.request.post_data_json);route.fulfill(status=200,headers=hd,content_type='application/json',body=json.dumps({'received':True,'requestId':route.request.headers.get('x-idempotency-key')}))
  def step2(p,brand='maruti',model='Swift'):
   p.select_option('#b-brand',brand);p.select_option('#b-model',model);p.locator('label:has(input[name="b-need"])').first.click();p.locator('[data-b-next]').click()
  # Hindi on demand + PIN messages in Hindi
  c=ctx_();hi_req=[];c.on('request',lambda r:hi_req.append(r.url) if '/hi.js' in r.url else None)
  p=page(c,'pickup-drop.html');p.wait_for_timeout(300);check(not hi_req,'English page does not download hi.js')
  p.locator('header .lang-toggle').click();p.wait_for_function("document.documentElement.lang==='hi'");check(hi_req,'hi.js loads when Hindi is chosen')
  p.fill('#pd-area','452001');p.locator('form[data-area-check] button[type=submit]').click();p.wait_for_timeout(200)
  out=p.locator('[data-area-result]').first.inner_text();check('बढ़िया' in out and 'Great news' not in out,'PIN result is in Hindi')
  p.fill('#pd-area','Palasia');p.locator('form[data-area-check] button[type=submit]').click();p.wait_for_timeout(200)
  check('इंदौर में है' in p.locator('[data-area-result]').first.inner_text(),'area name asks for PIN, in Hindi')
  p.locator('header .lang-toggle').click();p.wait_for_timeout(200)
  p.fill('#pd-area','Choithram');p.locator('form[data-area-check] button[type=submit]').click();p.wait_for_timeout(200)
  check('452012' in p.locator('[data-area-result]').first.inner_text(),'Choithram resolves to PIN 452012')
  # Hindi search + breakdown
  p=page(c,'estimate.html');est=p.locator('[data-estimator]').first
  est.locator('[data-all-services] summary').click();est.locator('#e-search').fill('ब्रेक');p.wait_for_timeout(800)
  check(est.locator('.svc-opt:visible').count()>0,'Hindi search finds brake jobs')
  est.locator('#e-search').fill('')
  p.locator('header .lang-toggle').click();p.wait_for_function("document.documentElement.lang==='hi'")
  est.locator('label.est-tile:has(input[data-tile="GS-01"])').click();est.locator('#e-brand').select_option('maruti');est.locator('#e-model').select_option(label='Swift')
  est.locator('[data-est-detail]').click();p.wait_for_timeout(300)
  bd=est.locator('[data-res-body]').inner_text();check('Labour' not in bd and 'Typical time' not in bd and 'Engine oil' not in bd,'calculator breakdown is in Hindi')
  p.locator('header .lang-toggle').click();p.wait_for_timeout(200)
  # Quantity: invalid count shows no price
  p=page(c,'estimate.html');est=p.locator('[data-estimator]').first
  est.locator('label.est-tile:has(input[data-tile="BD-01"])').click();est.locator('#e-brand').select_option('maruti');est.locator('#e-model').select_option(label='Swift')
  q=est.locator('[data-qty-for]').first
  for v in ['999','2.5','0']:
   q.fill(v);p.wait_for_timeout(100);check('₹' not in est.locator('[data-run-v]').inner_text(),f'qty {v}: no price shown until fixed')
  q.fill('2');p.wait_for_timeout(100);check('₹' in est.locator('[data-run-v]').inner_text(),'qty 2: price shown')
  # Services page wording
  p=page(c,'services.html');p.wait_for_timeout(300)
  ranges=p.eval_on_selector_all('[data-service-range]','e=>e.map(x=>x.textContent)')
  check(not any(re.search(r'₹0\b',t) for t in ranges),'no ₹0 price on the services page')
  check('Free' in ranges and any(t.startswith('Up to ₹') for t in ranges),'zero prices read Free / Up to')
  # Menu lock + tap targets
  p=page(c,'index.html');p.locator('.menu-btn').click();check(p.evaluate("document.documentElement.classList.contains('menu-open')"),'menu open locks page scroll')
  p.keyboard.press('Escape');check(not p.evaluate("document.documentElement.classList.contains('menu-open')"),'menu closed releases scroll')
  hs=p.eval_on_selector_all('.card h3 a, .footer-directions','e=>e.filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect().height)')
  check(hs and min(hs)>=40,f'small links have 40px tap areas (min {min(hs):.0f}px)')
  # Booking: name message, fuel, date limit, year
  c.route('https://test.supabase.co/functions/v1/submit-booking',api)
  p=page(c,'booking.html');step2(p);p.fill('#b-name','A');p.locator('[data-b-next]').click()
  check(p.locator('#b-name-error').inner_text()=='Enter your full name (at least 2 letters).','one-letter name: clear message')
  p.locator('label:has(input[name="b-day"][value="pick"])').click();p.fill('#b-date','2031-12-31');p.locator('[data-b-next]').click()
  check('within the next 60 days' in p.locator('#b-date-error').inner_text(),'date years ahead is refused')
  check(p.get_attribute('#b-date','max') is not None,'date picker has a maximum')
  p.fill('#b-name','Fictional Test');p.fill('#b-mobile','9000000003');p.check('input[name="b-pickup"][value="no"]')
  p.locator('label:has(input[name="b-day"][value="tomorrow"])').click();p.locator('[data-b-next]').click();p.wait_for_timeout(600)
  check(reqs and reqs[-1]['fuel']=='petrol','direct booking sends fuel (petrol by default)')
  p=page(c,'booking.html');p.select_option('#b-brand','tata')
  ev=[o for o in p.eval_on_selector_all('#b-model option','e=>e.map(o=>o.value)') if 'EV' in o][0];p.select_option('#b-model',ev)
  check(p.evaluate("document.querySelector('input[name=b-fuel]:checked').value")=='electric','EV model sets fuel to electric')
  p.select_option('#b-brand','maruti');p.select_option('#b-model','Swift');p.check('input[name="b-fuel"][value="diesel"]')
  p.locator('label:has(input[name="b-need"])').first.click();p.locator('[data-b-next]').click()
  p.fill('#b-name','Fictional Test');p.fill('#b-mobile','9000000003');p.check('input[name="b-pickup"][value="no"]');p.locator('[data-b-next]').click();p.wait_for_timeout(600)
  check(reqs[-1]['fuel']=='diesel','chosen fuel (diesel) is sent')
  # Calculator on a small phone
  c2=ctx_(viewport={'width':360,'height':640})
  p=page(c2,'estimate.html');est=p.locator('[data-estimator]').first
  est.locator('label.est-tile:has(input[data-tile="GS-01"])').click();est.locator('#e-brand').select_option('maruti');est.locator('#e-model').select_option(label='Swift')
  est.locator('#e-brand').scroll_into_view_if_needed();p.mouse.wheel(0,150);p.wait_for_timeout(600)
  m=p.evaluate("""()=>{const f=document.querySelector('.est-foot').getBoundingClientRect();const b=document.querySelector('.mbar').getBoundingClientRect();const vb=Math.max(0,Math.min(innerHeight,b.bottom)-Math.max(0,b.top));return {fh:f.height,cover:(f.height+vb)/innerHeight,on:document.body.classList.contains('est-on-screen')}}""")
  check(m['on'] and m['cover']<0.2,f"360×640: price bar + bottom bar cover {m['cover']:.0%} (was 36%)")
  c2.close()
  # Time slots: cutoff and midnight rollover
  c3=ctx_();p=c3.new_page();p.clock.install(time='2026-12-05T21:00:00+05:30');p.on('pageerror',lambda e:errors.append(str(e)));p.goto(base+'/booking.html');step2(p)
  p.locator('label:has(input[name="b-day"][value="today"])').click();p.locator('label:has(input[name="b-time"][value="Night (8–11:30)"])').click()
  p.clock.run_for(2*3600*1000+5*60*1000);p.wait_for_timeout(300)   # 23:05
  check(p.evaluate("document.querySelector('input[name=b-day][value=today]').disabled"),'23:05: Today is closed (slots stop 30 min before closing)')
  check(not p.is_checked('input[name="b-day"][value="today"]') and 'choose another day' in p.locator('#b-day-error').inner_text(),'Today unselected with a message')
  check('another time' in p.locator('#b-time-error').inner_text() or not p.is_checked('input[name="b-time"][value="Night (8–11:30)"]'),'passed Night slot is dropped')
  p.clock.run_for(3600*1000);p.wait_for_timeout(300)   # 00:05 next day
  subs=p.eval_on_selector_all('[data-b-day-sub]','e=>e.map(x=>x.textContent)');check(subs[0].startswith('Sun 6'),'after midnight the day labels move on: '+subs[0])
  c3.close()
  # Admin
  c4=ctx_();p=page(c4,'admin/index.html');p.wait_for_timeout(500)
  fs=p.eval_on_selector_all('input','e=>e.filter(x=>x.offsetParent).map(x=>parseFloat(getComputedStyle(x).fontSize))')
  check(fs and min(fs)>=16,f'admin inputs are 16px on phones (min {min(fs) if fs else 0})')
  c4.close();c.close()
  check(not errors,'No script errors: '+repr(errors[:3]));b.close()
finally:
 server.terminate();server.wait(timeout=10)
print(f'{checks} Dec-audit browser checks passed',flush=True)
