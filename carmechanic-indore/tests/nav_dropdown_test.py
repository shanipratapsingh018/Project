"""Menu bar dropdowns: hover, click, touch, keyboard, Hindi. Local pages and intercepted HTTP only."""
import os,re,shutil,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;PUB=ROOT/'public'
SHOTS=os.environ.get('SHOTS')
server=subprocess.Popen(['node','tools/serve.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True)
checks=0
def check(ok,label):
 global checks
 assert ok,label
 checks+=1;print('✓ '+label,flush=True)
OVERFLOW='document.documentElement.scrollWidth<=document.documentElement.clientWidth'
try:
 pages=[f for f in PUB.glob('*.html') if 'id="site-nav"' in f.read_text(encoding='utf-8')]
 footer=lambda s:set(re.findall(r'href="([^"]+)"',re.search(r'footer-title">Services</h2><ul>(.*?)</ul>',s,re.S)[1]))
 for f in pages:
  s=f.read_text(encoding='utf-8');drop=re.search(r'id="nav-drop-services">(.*?)</div></div></div></div>',s,re.S)[1]
  links=set(re.findall(r'href="([^"]+)"',drop))
  assert links==footer(s)|{'services.html'},f.name
  for h in re.findall(r'class="nav-sub(?: nav-all)?" href="([^"#]+)',s):assert (PUB/h).exists(),h
 check(len(pages)>=28,f'{len(pages)} pages: Services dropdown lists every service page and all links exist')
 base='http://127.0.0.1:'+re.search(r':(\d+)',server.stdout.readline())[1]
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'))
  errors=[]
  def page(w,h,name='index.html',touch=False,js=True):
   c=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce',has_touch=touch,is_mobile=touch,java_script_enabled=js,device_scale_factor=2 if SHOTS else 1)
   c.route(lambda u:not u.startswith(base),lambda r:r.abort())
   p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.goto(base+'/'+name);return p
  def shot(p,n):
   if SHOTS:p.wait_for_timeout(250);p.screenshot(path=f'{SHOTS}/{n}.png')
  def inside(p,sel):return p.locator(sel).evaluate('e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}')
  for w,h in [(1024,768),(1366,768)]:
   for lang in ['en','hi']:
    t=f'{w}px {lang}: ';p=page(w,h)
    if lang=='hi':p.locator('.header-actions .lang-toggle').click();p.wait_for_function("document.querySelector('.nav-all').textContent==='सभी सेवाएँ और कीमतें'")
    height=p.locator('.site-header').evaluate('e=>e.offsetHeight')
    for d,n in [('services',16),('about',5),('contact',3)]:
     top=p.locator(f'[data-nav-toggle="nav-drop-{d}"]');panel=f'#nav-drop-{d} .nav-panel'
     check(not p.locator(panel).is_visible(),f'{t}{d} dropdown starts closed')
     top.hover();check(p.locator(panel).is_visible() and p.locator(panel+' a').count()==n and p.locator('.nav-panel:visible').count()==1,f'{t}hover opens {d} with {n} links, others closed')
     check(p.locator(panel+' a').evaluate_all('a=>a.every(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})'),f'{t}every {d} link is really on screen, not cut off or covered')
     check(inside(p,panel) and p.evaluate(OVERFLOW) and p.locator('.site-header').evaluate('e=>e.offsetHeight')==height,f'{t}{d} fits the screen and does not move the page')
     shot(p,f'{w}-{lang}-{d}')
     top.click();check(p.locator(panel).is_visible() and p.url.endswith('index.html'),f'{t}click keeps {d} open')
     p.locator(panel+' a').last.hover();p.wait_for_timeout(300);check(p.locator(panel).is_visible(),f'{t}{d} stays open while the mouse is on it')
     p.mouse.move(5,h-5);p.wait_for_timeout(300);check(not p.locator(panel).is_visible(),f'{t}{d} closes when the mouse leaves')
    if lang=='hi':check(not [x for x in p.locator('.nav-panel a,.nav-group-title').all_text_contents() if not re.search('[\u0900-\u097f]',x)],t+'all dropdown text is in Hindi')
    else:
     s=p.locator('[data-nav-toggle="nav-drop-services"]');s.focus();p.keyboard.press('Enter');check(s.get_attribute('aria-expanded')=='true',t+'Enter opens it')
     p.keyboard.press('Tab');check(p.evaluate("document.activeElement.classList.contains('nav-all')"),t+'Tab moves into the list')
     p.keyboard.press('Escape');check(s.get_attribute('aria-expanded')=='false' and p.evaluate("document.activeElement.dataset.navToggle==='nav-drop-services'"),t+'Escape closes it and returns focus')
     p.keyboard.press('Space');check(s.get_attribute('aria-expanded')=='true',t+'Space opens it');p.keyboard.press('Shift+Tab');check(s.get_attribute('aria-expanded')=='false',t+'it closes when focus moves away')
     s.hover();p.locator('#nav-drop-services a[href="car-ac-repair-indore.html"]').click();p.wait_for_url('**/car-ac-repair-indore.html');check(True,t+'a service link opens its page')
    p.context.close()
  p=page(1180,820,touch=True);s=p.locator('[data-nav-toggle="nav-drop-services"]');s.tap();check(p.locator('#nav-drop-services .nav-panel').is_visible() and p.url.endswith('index.html'),'large tablet: tap opens');s.tap();check(not p.locator('#nav-drop-services .nav-panel').is_visible(),'large tablet: second tap closes');p.context.close()
  for w,h in [(360,640),(390,844),(768,1024)]:
   for lang in ['en','hi']:
    t=f'{w}px {lang}: ';p=page(w,h,touch=True)
    if lang=='hi':p.locator('.header-actions .lang-toggle').tap();p.wait_for_function("document.querySelector('.nav-all').textContent==='सभी सेवाएँ और कीमतें'")
    p.locator('.menu-btn').tap();check(p.locator('.nav-panel:visible').count()==0,t+'phone menu opens with dropdowns closed');shot(p,f'{w}-{lang}-menu')
    for d in ['services','about','contact']:
     p.locator(f'[data-nav-toggle="nav-drop-{d}"]').tap()
     check(p.locator('.nav-panel:visible').count()==1 and p.locator(f'#nav-drop-{d} .nav-panel').is_visible() and p.locator('.nav.open').count()==1,f'{t}tap opens only {d}')
     check(p.evaluate(OVERFLOW) and p.locator('.nav').evaluate('e=>e.scrollWidth<=e.clientWidth') and p.locator(f'#nav-drop-{d} a').evaluate_all('a=>a.every(e=>e.getBoundingClientRect().height>=44&&e.scrollWidth<=e.clientWidth)'),f'{t}{d} fits and links are at least 44px tall')
     shot(p,f'{w}-{lang}-{d}')
    p.locator('[data-nav-toggle="nav-drop-contact"]').tap();check(p.locator('.nav-panel:visible').count()==0,t+'second tap closes it')
    p.locator('[data-nav-toggle="nav-drop-services"]').tap();p.locator('#nav-drop-services a[href="car-wash-indore.html"]').tap();p.wait_for_url('**/car-wash-indore.html');check(True,t+'a service link opens its page');p.context.close()
  p=page(1366,768,js=False);p.locator('[data-nav-toggle="nav-drop-services"]').click();p.wait_for_url('**/services.html');check(True,'without JavaScript the menu link opens the services page')
  check(not errors,f'no page errors {errors}');b.close()
 print(f'\n{checks} checks passed')
finally:server.terminate()
