"""Google review cards and Google Analytics. The live domain is served from local files; nothing leaves this machine."""
import json,mimetypes,os,shutil,subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;PUB=ROOT/'public'
SHOTS=os.environ.get('SHOTS')
LIVE='https://carrepairwala.co.in/'
checks=0
def check(ok,label):
 global checks
 assert ok,label
 checks+=1;print('✓ '+label,flush=True)
for f in PUB.glob('*.html'):assert 'demo testimonial' not in f.read_text(encoding='utf-8').lower(),f.name
check(True,'No page contains the old demo testimonials text')
node=subprocess.run(['node','-e',"console.log(JSON.stringify([require('./public/assets/js/reviews.js'),require('./public/assets/js/config.js').business.googleAnalyticsId]))"],cwd=ROOT,capture_output=True,text=True,check=True)
real,ga_id=json.loads(node.stdout)
check(len(real['items'])==real['snapshot']['count'] and all(r['source']=='Google' and r['approved'] and r['text'] for r in real['items']),'Every review counted in the rating line is on the site')
check(bool(ga_id)==('Visitor statistics' in (PUB/'privacy.html').read_text(encoding='utf-8')),'The privacy page mentions Google Analytics exactly when it is on')
def item(i,**k):return {'name':f'Test Reviewer {i}','rating':5,'text':f'Local test text {i}, never published.','date':'Dec 2026','source':'Google','isSample':False,'approved':True,'url':'https://www.google.com/maps/reviews/test',**k}
seven=[item(i) for i in range(1,8)]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'))
 errors=[]
 def open_page(path,w=390,origin=LIVE,items=None,ga='',hi=False):
  c=b.new_context(viewport={'width':w,'height':844},reduced_motion='reduce',device_scale_factor=2 if SHOTS else 1)
  ext=[]
  def serve(r):
   u=r.request.url
   if not u.startswith(origin):ext.append(u);return r.abort()
   f=PUB/(urlsplit(u).path.lstrip('/') or 'index.html')
   if not f.is_file():return r.fulfill(status=404,body='')
   body=f.read_bytes()
   if f.name=='reviews.js' and items is not None:body+=('\nwindow.CMI_REVIEWS.items='+json.dumps(items)+';').encode()
   if f.name=='config.js' and ga!='':body+=('\nwindow.CMI_CONFIG.business.googleAnalyticsId='+json.dumps(ga)+';').encode()
   r.fulfill(status=200,content_type=mimetypes.guess_type(f.name)[0] or 'application/octet-stream',body=body)
  c.route('**/*',serve)
  p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.goto(origin+path);p.wait_for_load_state('networkidle')
  if hi:
   p.evaluate("document.querySelector('.lang-toggle').click()");p.wait_for_function("document.documentElement.lang==='hi'")
  return p,ext
 for w in (360,390,768,1366):
  for hi in (False,True):
   for path,n in (('index.html',3),('reviews.html',7)):
    p,_=open_page(path,w,items=seven,hi=hi)
    ok=p.locator('#reviews .review').count()==n and p.locator('#reviews .tag--demo').count()==0 and p.locator('[data-review-summary]').is_visible() and p.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth')
    check(ok,f'{path} {w}px {"Hindi" if hi else "English"}: {n} Google reviews with the rating line, no overflow')
    if SHOTS and w in (390,1366):p.locator('#reviews').screenshot(path=f'{SHOTS}/{path[:-5]}-{w}-{"hi" if hi else "en"}.png')
    p.context.close()
 p,_=open_page('reviews.html',items=seven)
 a=p.locator('.review cite a').first
 check(a.get_attribute('href')=='https://www.google.com/maps/reviews/test' and a.get_attribute('rel')=='noopener' and p.locator('.review blockquote').first.text_content()=='“Local test text 1, never published.”','Card keeps the exact words and links the reviewer to Google')
 p.context.close()
 p,_=open_page('reviews.html',items=[item(1,approved=False),item(2,isSample=True),item(3,source='Customer'),item(4,url='javascript:alert(1)',text='<img src=x onerror=alert(1)>')])
 check(p.locator('.review').count()==1 and p.locator('.review cite a, .review blockquote img').count()==0,'Unapproved, sample and no-permission website reviews stay hidden; unsafe links and HTML are not used')
 p.context.close()
 events="(window.dataLayer||[]).map(a=>Array.from(a)).filter(a=>a[0]==='event')"
 stop="document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()})"
 p,ext=open_page('index.html',ga=None)
 check(not ext and p.evaluate("!window.gtag"),'Without an ID nothing is loaded from Google')
 p.context.close()
 p,ext=open_page('index.html',origin='http://127.0.0.1:9/',ga='G-TEST123')
 check(not ext and p.evaluate("!window.gtag"),'Local previews are not counted')
 p.context.close()
 p,ext=open_page('index.html',ga='G-TEST123')
 check(ext==['https://www.googletagmanager.com/gtag/js?id=G-TEST123'],'With an ID the live domain loads Google Analytics once')
 p.evaluate(stop)
 p.evaluate("document.querySelector('a[data-tel]').click()")
 p.evaluate("const a=document.createElement('a');a.href=CMI_waUrl('Name: Test Person 9876543210');document.body.append(a);a.click()")
 p.evaluate("document.querySelector('a[href=\"services.html\"]').click()")
 got=p.evaluate(events)
 check([e[1] for e in got]==['call_click','whatsapp_click'],'Call and WhatsApp taps are counted, other links are not')
 check('9876543210' not in p.evaluate("JSON.stringify(dataLayer.map(a=>Array.from(a)))"),'No customer details are passed to Analytics')
 p.context.close()
 check(not errors,'No JavaScript errors: '+repr(errors))
 b.close()
print(f'{checks} checks passed')
