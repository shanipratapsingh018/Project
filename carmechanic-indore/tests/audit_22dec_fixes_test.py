"""Regressions for the 22 Dec 2026 audit (bugs 1, 3, 4, 5). Local pages and intercepted HTTP only."""
import json,os,re,shutil,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;PUB=ROOT/'public'
server=subprocess.Popen(['node','tools/serve.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True)
checks=0
def check(ok,label):
 global checks
 assert ok,label
 checks+=1;print('✓ '+label,flush=True)
# Names that stay in English on purpose.
KEEP=re.compile(r'^(SUV / MUV|Car Repair Wala|Google|WhatsApp|17, AB Rd, .*)$',re.I)
ENGLISH='''()=>{const o=[],w=document.createTreeWalker(document.querySelector('main'),4);let n;while(n=w.nextNode()){const p=n.parentElement;
 if(p.closest('script,style,svg,textarea,noscript,[hidden],.brand,[data-brand-strip],.review,select[id$=brand]'))continue;const t=n.data.replace(/\\s+/g,' ').trim();
 if(/[A-Za-z]{3}/.test(t)&&!/[\\u0900-\\u097f]/.test(t))o.push(t)}return [...new Set(o)]}'''
try:
 gal=(PUB/'gallery.html').read_text(encoding='utf-8');idx=(PUB/'index.html').read_text(encoding='utf-8')
 check(gal.count('class="ba-card"')==19 and gal.count('data-filter=')==4,'gallery cards and filters are in the page itself')
 check(idx.count('class="ba-card"')==4 and 'class="ba-shot ba-solo"' in idx and 'loading="lazy" decoding="async"></div>' in idx,'homepage has its 4 gallery cards, lazy-loaded')
 base='http://127.0.0.1:'+re.search(r':(\d+)',server.stdout.readline())[1]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'))
  errors=[]
  brands=json.loads(subprocess.check_output(['node','-p','JSON.stringify(require("./public/assets/js/config.js").brands.map(b=>b.name))'],cwd=ROOT,text=True))
  for size,extra in [((390,844),dict(is_mobile=True,has_touch=True)),((1366,768),{})]:
   tag=f'{size[0]}px: ';W=dict(viewport={'width':size[0],'height':size[1]},reduced_motion='reduce',**extra)
   def ctx_():
    c=b.new_context(**W);c.route('https://**/*',lambda r:r.abort())
    c.route('**/assets/js/backend-config.js*',lambda r:r.fulfill(content_type='text/javascript',body='window.GW_BACKEND={url:"https://test.supabase.co",publishableKey:"sb_publishable_fixture",bookingEnabled:true};'))
    return c
   def page(c,name,at=None):
    p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
    if at:p.clock.install(time=at)
    p.goto(base+'/'+name);return p
   # Bug 5
   c=ctx_();c.add_init_script("window.__cls=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)window.__cls+=e.value})).observe({type:'layout-shift',buffered:true})")
   p=page(c,'gallery.html');p.wait_for_timeout(1200);cls=p.evaluate('window.__cls');check(cls<=0.1,f'{tag}gallery layout shift is {cls:.3f} (limit 0.1)')
   p.locator('[data-filter="body"]').click();n=p.locator('.ba-card:visible').count();check(0<n<19 and p.locator('[data-filter="body"]').get_attribute('aria-pressed')=='true',tag+'gallery filter works')
   p.close();p=page(c,'gallery.html#ba-suspension-repair');p.wait_for_timeout(300);check(p.locator('#ba-suspension-repair').evaluate('e=>{const r=e.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}'),tag+'links to one gallery card open at that card')
   # Bug 1
   p=page(c,'pickup-drop.html')
   for q,free in [('Indore',0),('Road',0),('Vijay Nagar Bhopal',0),('Mhow Naka',0),('Vijay Nagar',1),('452020',1)]:
    p.fill('#pd-area',q);p.locator('form[data-area-check] button[type=submit]').click();p.wait_for_timeout(100)
    out=p.locator('[data-area-result]').first.inner_text();check(('Great news' in out)==bool(free) and (free or 'PIN' in out),f'{tag}pickup checker "{q}": '+('covered' if free else 'asks for the PIN'))
   c.close()
   # Bug 3
   def step2(at):
    c=ctx_();p=page(c,'booking.html',at);p.select_option('#b-brand','maruti');p.select_option('#b-model','Swift');p.locator('label:has(input[name="b-need"])').first.click();p.locator('[data-b-next]').click()
    p.fill('#b-name','Test Person');p.fill('#b-mobile','9876543210');p.locator('label:has(input[name="b-pickup"][value="no"])').click();return c,p
   def pick(p,d):
    p.locator('label:has(input[name="b-day"][value="pick"])').click();p.fill('#b-date',d);p.dispatch_event('#b-date','change')
   off=lambda p:p.eval_on_selector_all('input[name="b-time"]','e=>e.filter(x=>x.disabled).map(x=>x.value.split(" ")[0])')
   c,p=step2('2026-12-22T21:00:00+05:30')
   p.locator('label:has(input[name="b-day"][value="tomorrow"])').click();p.locator('label:has(input[name="b-time"][value^="Morning"])').click();pick(p,'2026-12-22')
   check(off(p)==['Morning','Afternoon','Evening'] and not p.locator('input[name="b-time"][value^="Morning"]').is_checked(),tag+'9 PM, today picked by date: passed slots are off and the chosen one is cleared')
   pick(p,'2026-12-23');check(off(p)==[],tag+'picking tomorrow by date turns all slots on again');c.close()
   c,p=step2('2026-12-22T23:20:00+05:30');pick(p,'2026-12-22')
   err=lambda:p.evaluate("document.querySelector('#b-date').getAttribute('aria-invalid')")
   check(err()=='true' and "Today's slots are over" in p.locator('form').first.inner_text(),tag+'11:20 PM: today picked by date shows that slots are over')
   steps="[...document.querySelectorAll('[data-bstep]')].findIndex(e=>!e.hidden)"
   p.locator('[data-b-next]:visible, [data-b-send]:visible, form button[type=submit]:visible').first.click();p.wait_for_timeout(200)
   check(err()=='true' and p.evaluate(steps)==1,tag+'11:20 PM: the form does not go on with today');pick(p,'2026-12-23');check(err() is None,tag+'another day clears the message');c.close()
   # Bug 4
   c=ctx_();c.add_init_script("try{localStorage.setItem('cmi-lang','hi')}catch(e){}")
   for f in ['index.html','services.html','gallery.html']:
    p=page(c,f)
    if p.evaluate('document.documentElement.lang')!='hi':p.evaluate("window.CMI_I18N.apply('hi')")
    p.wait_for_function("document.documentElement.lang==='hi'");p.wait_for_timeout(400)
    left=[t for t in p.evaluate(ENGLISH) if t not in brands and not KEEP.match(t)];check(not left,f'{tag}{f} has no English sentences left in Hindi {left[:3]}')
    check(p.evaluate('document.documentElement.scrollWidth<=innerWidth'),f'{tag}{f} fits in Hindi');p.close()
   forms=[f.name for f in sorted(PUB.glob('*.html')) if 'data-quick-book' in f.read_text(encoding='utf-8')];bad=[]
   for f in forms:
    p=page(c,f)
    if p.evaluate('document.documentElement.lang')!='hi':p.evaluate("window.CMI_I18N.apply('hi')")
    p.wait_for_function("document.documentElement.lang==='hi'");p.wait_for_timeout(150)
    bad+=[(f,t) for t in p.locator('form[data-quick-book]').first.locator('xpath=..').evaluate("e=>[...e.querySelectorAll('label,button,p,a')].filter(x=>!x.hidden).map(x=>x.innerText.trim())") if re.search('[A-Za-z]{3}',t) and not re.search('[\u0900-\u097f]',t)];p.close()
   check(len(forms)==14 and not bad,f'{tag}quick form is in Hindi on {len(forms)} pages {bad[:3]}');c.close()
  check(not errors,'No script errors: '+repr(errors[:3]));b.close()
finally:
 server.terminate();server.wait(timeout=10)
print(f'{checks} 22-Dec-audit browser checks passed',flush=True)
