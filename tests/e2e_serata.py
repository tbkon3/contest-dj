from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
# immagine di prova per il caricamento foto
_im=Image.new('RGBA',(900,600),(0,0,0,0));_d=ImageDraw.Draw(_im);_d.ellipse((300,80,600,380),fill=(230,190,160,255));_d.rectangle((260,380,640,600),fill=(30,120,200,255));_im.save('/tmp/dj-test.png')
import json,urllib.request
import os
NM=os.path.join(os.path.dirname(os.path.abspath(__file__)),'node_modules')+'/'
QR=open(NM+'qrcode-generator/qrcode.js').read();GS=open(NM+'gsap/dist/gsap.min.js').read()
BASE='http://localhost:8788';A='88888888';J='4444'
def api(o):return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+'/api',data=json.dumps(o).encode(),method='POST')).read())
def adm():return json.loads(urllib.request.urlopen(BASE+'/api?a=admin&pin='+A).read())
res=[];errs=[]
def t(n,c,i=None):
    res.append(c)
    if not c: print('FALLITO:',n,i)
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(w,h):
        c=b.new_context(viewport={'width':w,'height':h})
        c.route('**/qrcode.min.js',lambda r:r.fulfill(body=QR,content_type='text/javascript'))
        c.route('**/gsap.min.js',lambda r:r.fulfill(body=GS,content_type='text/javascript'))
        c.route('https://fonts.**',lambda r:r.fulfill(body=''))
        pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));return pg
    R=page(1280,900);R.goto(BASE+'/regia');R.fill('#pin',A);R.click('#enter');R.wait_for_selector('#app:not([hidden])');R.wait_for_timeout(800)
    t('QR giuria in regia',R.evaluate("!!document.querySelector('#jQrImg svg')"))
    t('QR giuria con link /giuria',R.get_attribute('#jQr','href')=='/giuria' and R.evaluate("document.querySelector('#jQrImg svg').getAttribute('aria-label')").startswith('QR per aprire'))
    t('PIN giuria mostrato',R.inner_text('#jPin')=='4444')
    R.locator('#jQr').screenshot(path='/tmp/s_jqr.png')
    t('contatore 2/4',R.inner_text('#aCount')=='Sfide attive stasera: 2/4',R.inner_text('#aCount'))
    # aggiungo 3 sfide dalla regia
    for i,(n,a,c) in enumerate([('Terza sfida','Luca','Marta'),('Quarta sfida','Gio','Pietro'),('Quinta','Ugo','Ivo')]):
        R.fill('#nName',n);R.fill('#nA',a);R.fill('#nB',c);R.click('#nAdd');R.wait_for_timeout(1500)
    t('contatore 4/4 dopo 3 nuove',R.inner_text('#aCount')=='Sfide attive stasera: 4/4',R.inner_text('#aCount'))
    boxes=R.locator('#bList .act input')
    t('quinta non attiva e bloccata',boxes.count()==5 and not boxes.nth(4).is_checked() and boxes.nth(4).is_disabled())
    t('menu sfida in corso solo attive',R.locator('#pick option').count()==4)
    # schermo: attesa con 4 sfide
    S=page(1920,360);S.goto(BASE+'/schermo');S.wait_for_timeout(2500)
    t('schermo attesa: 4 card',S.locator('#wait .mcard').count()==4,S.locator('#wait .mcard').count())
    S.screenshot(path='/tmp/s_wait4.png')
    S2=page(1600,900);S2.goto(BASE+'/schermo?w=1920&h=1080');S2.wait_for_timeout(2500);S2.screenshot(path='/tmp/s_wait4_169.png')
    # tolgo la seconda: 3 attive
    boxes.nth(1).click();R.wait_for_timeout(2000)
    t('contatore 3/4',R.inner_text('#aCount')=='Sfide attive stasera: 3/4',R.inner_text('#aCount'))
    t('riga disattivata attenuata','off' in R.locator('#bList .brow').nth(1).get_attribute('class'))
    S.wait_for_timeout(2500)
    t('schermo attesa: 3 card',S.locator('#wait .mcard').count()==3)
    S.screenshot(path='/tmp/s_wait3.png')
    t('quinta ora attivabile',not R.locator('#bList .act input').nth(4).is_disabled())
    # telefono e giuria vedono solo le attive
    G=page(390,844);G.goto(BASE+'/giuria');G.wait_for_timeout(800)
    if G.locator('#name').count():
        G.fill('#name','Marco');G.fill('#jpin',J) if G.locator('#jpin').count() else None
    # foto: caricamento
    R.set_input_files('#phFile','/tmp/dj-test.png');R.wait_for_timeout(800)
    t('anteprima foto pronta','Pronta' in R.inner_text('#phMsg'),R.inner_text('#phMsg'))
    R.fill('#phName','Luca Rossi');R.click('#phSave');R.wait_for_timeout(2500)
    t('foto caricata','caricata' in R.inner_text('#phMsg'),R.inner_text('#phMsg'))
    t('foto in elenco',R.locator('#phList .ph').count()==1 and R.inner_text('#phList .ph b')=='Luca Rossi')
    ph=[x for x in adm()['photos']];t('foto salvata con chiave',ph and ph[0]['key']=='luca-rossi',ph)
    opts=R.evaluate("[...document.querySelectorAll('#bList select')][0].innerHTML")
    t('foto nei menu delle sfide','luca-rossi' in opts)
    t('foto nel menu nuova sfida','luca-rossi' in R.evaluate("document.getElementById('nIa').innerHTML"))
    # assegno la foto alla terza sfida (riga 3)
    row=R.locator('#bList .brow').nth(2);row.locator('select').nth(0).select_option('luca-rossi');row.locator('button',has_text='Salva').click();R.wait_for_timeout(2000)
    t('foto usata: Elimina bloccato',R.locator('#phList .ph button').is_disabled())
    R.locator('#pick').select_option(index=1);R.wait_for_timeout(1800)
    api({'a':'admin','pin':A,'op':'config','wait':0});S.wait_for_timeout(3500)
    srcs=S.evaluate("[document.getElementById('f1').src.slice(0,22),document.getElementById('f2').src.slice(-20)]")
    t('schermo mostra la foto caricata',srcs[0].startswith('data:image/webp'),srcs)
    S.screenshot(path='/tmp/s_vs_upload.png')
    V=page(390,844);V.goto(BASE+'/vota');V.wait_for_timeout(1500)
    # proclamazione finale con 3 e 4 sfide
    bl=[x for x in adm()['battles'] if x['active']]
    for i,x in enumerate(bl):api({'a':'admin','pin':A,'op':'winner','id':x['id'],'side':1+i%2,'result':{'manual':1}})
    api({'a':'admin','pin':A,'op':'config','reveal':1});S.wait_for_timeout(7000)
    t('finale: 3 vincitori',S.locator('#final .fcard').count()==3)
    S.screenshot(path='/tmp/s_final3.png')
    api({'a':'admin','pin':A,'op':'config','reveal':0})
    sid=[x['id'] for x in adm()['battles'] if not x['active']][0]
    api({'a':'admin','pin':A,'op':'active','id':sid,'on':1})
    api({'a':'admin','pin':A,'op':'winner','id':sid,'side':2,'result':{'manual':1}})
    api({'a':'admin','pin':A,'op':'config','reveal':1});S.wait_for_timeout(7000)
    t('finale: 4 vincitori',S.locator('#final .fcard').count()==4)
    S.screenshot(path='/tmp/s_final4.png');S2.wait_for_timeout(5000);S2.screenshot(path='/tmp/s_final4_169.png')
    # una sola sfida
    api({'a':'admin','pin':A,'op':'config','reveal':0,'wait':1})
    for x in adm()['battles'][1:]:api({'a':'admin','pin':A,'op':'active','id':x['id'],'on':0})
    S.wait_for_timeout(3000);t('attesa: 1 sfida divisa sui due lati',S.locator('#wait .mcard').count()==2 and S.locator('#wait .mdj').count()==2);S.screenshot(path='/tmp/s_wait1.png')
    R.wait_for_timeout(3500);R.screenshot(path='/tmp/s_regia.png',full_page=True)
    print('Browser: superati',sum(res),'su',len(res),'· errori JavaScript:',errs or 'nessuno')
