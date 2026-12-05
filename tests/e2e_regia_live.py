# Browser: tasto "Sfida sullo schermo", annulla votazione, blocchi durante il voto, tasti 3D
from playwright.sync_api import sync_playwright
import json,os,urllib.request
NM=os.path.join(os.path.dirname(os.path.abspath(__file__)),'node_modules')+'/'
QR=open(NM+'qrcode-generator/qrcode.js').read();GS=open(NM+'gsap/dist/gsap.min.js').read()
BASE='http://localhost:8788';A='88888888'
def adm():return json.loads(urllib.request.urlopen(BASE+'/api?a=admin&pin='+A).read())
def api(o):return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+'/api',data=json.dumps(o).encode(),method='POST')).read())
res=[];errs=[]
def t(n,c,i=None):
    res.append(c)
    if not c:print('FALLITO:',n,i)
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(w,h):
        c=b.new_context(viewport={'width':w,'height':h})
        c.route('**/qrcode.min.js',lambda r:r.fulfill(body=QR,content_type='text/javascript'))
        c.route('**/gsap.min.js',lambda r:r.fulfill(body=GS,content_type='text/javascript'))
        c.route('https://fonts.**',lambda r:r.fulfill(body=''))
        pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));return pg
    api({'a':'admin','pin':A,'op':'live','on':0})
    R=page(1280,900);R.goto(BASE+'/regia');R.fill('#pin',A);R.click('#enter');R.wait_for_selector('#app:not([hidden])');R.wait_for_timeout(1000)
    S=page(1920,360);S.goto(BASE+'/schermo');S.wait_for_timeout(2500)
    stage=lambda:S.evaluate("document.getElementById('stage').className")
    view=lambda:S.evaluate("[...document.querySelectorAll('#mid .view.on')].map(v=>v.id).join()")
    t('partenza: tasto spento',R.get_attribute('#bLive','aria-pressed')=='false')
    t('partenza: schermo sulla schermata d\'attesa','waiting' in stage())
    t('regia dice cosa c\'è sullo schermo','attesa' in R.inner_text('#onAir'),R.inner_text('#onAir'))
    t('niente interruttore separato per l\'attesa',R.locator('#sWait').count()==0)
    R.locator('.lhead').screenshot(path='/tmp/live_off.png')
    R.click('#bLive');R.wait_for_timeout(300)
    t('tasto acceso subito (ottimistico)',R.get_attribute('#bLive','aria-pressed')=='true')
    try:
        S.wait_for_function("parseFloat(getComputedStyle(document.getElementById('flash')).opacity)>0.2",timeout=6000)
        S.wait_for_function("Math.abs(new DOMMatrix(getComputedStyle(document.getElementById('c1')).transform).m41)>20",timeout=2000);anim=True
    except Exception as e: anim=False
    t('ingresso animato: lampo e DJ che entrano dai lati',anim)
    R.wait_for_timeout(1500);S.wait_for_timeout(2500)
    t('a fine animazione i DJ sono al loro posto',S.evaluate("getComputedStyle(document.getElementById('c1')).transform") in ('none','matrix(1, 0, 0, 1, 0, 0)'))
    t('schermo: sfida presentata (VS), non più attesa','waiting' not in stage() and view()=='vVs',(stage(),view()))
    t('regia: sullo schermo la sfida','Primo' in R.inner_text('#onAir') or 'vs' in R.inner_text('#onAir'),R.inner_text('#onAir'))
    R.locator('.lhead').screenshot(path='/tmp/live_on.png');S.screenshot(path='/tmp/live_vs.png')
    R.click('#bLive');R.wait_for_timeout(1500);S.wait_for_timeout(2500)
    t('spento: torna alla schermata d\'attesa','waiting' in stage())
    # apri votazione da schermata d'attesa
    R.fill('#dur','60');R.click('#bOpen');R.wait_for_timeout(1500);S.wait_for_timeout(2500)
    t('apri votazione: tasto acceso da solo',R.get_attribute('#bLive','aria-pressed')=='true')
    t('apri votazione: schermo sul QR','waiting' not in stage() and view()=='vOpen',view())
    t('durante il voto il menu sfida è bloccato',R.is_disabled('#pick'))
    t('annulla votazione disponibile',not R.is_disabled('#bCancel'))
    R.click('#bLive');R.wait_for_timeout(600)
    t('spegnere durante il voto: avviso','chiudila o annullala' in R.inner_text('#toast'),R.inner_text('#toast'))
    t('…e il tasto resta acceso',R.get_attribute('#bLive','aria-pressed')=='true')
    S.wait_for_timeout(2000);t('…e lo schermo resta sul QR',view()=='vOpen')
    api({'a':'vote','battleId':'s1','token':'live-tok-0001','choice':1});api({'a':'vote','battleId':'s1','token':'live-tok-0002','choice':2})
    R.wait_for_timeout(3500);t('regia: 2 voti',R.inner_text('#liveCount')=='2')
    R.click('#bCancel');R.wait_for_timeout(400)
    t('annulla chiede conferma','Conferma' in R.inner_text('#bCancel'))
    R.wait_for_timeout(3500);t('la conferma resta col refresh','Conferma' in R.inner_text('#bCancel'))
    R.click('#bCancel');R.wait_for_timeout(2000)
    t('annullata: messaggio','annullata' in R.inner_text('#toast').lower(),R.inner_text('#toast'))
    t('annullata: 0 voti',R.inner_text('#liveCount')=='0' and len([v for v in adm()['votes'] if v['b']=='s1'])==0)
    t('annullata: menu sfida di nuovo libero',not R.is_disabled('#pick'))
    S.wait_for_timeout(2500);t('annullata: schermo torna alla sfida (VS)',view()=='vVs' and 'waiting' not in stage(),view())
    t('annullata: si può riaprire',not R.is_disabled('#bOpen') and R.inner_text('#bOpen')=='Apri votazione')
    # cambio sfida mentre il tasto è acceso
    R.select_option('#pick','s2');R.wait_for_timeout(2000);S.wait_for_timeout(2500)
    t('cambio sfida: schermo mostra la nuova',S.inner_text('#n1')!='' and adm()['config']['current']=='s2')
    # tasti 3D: premuto = abbassato
    R.hover('#bOpen');R.mouse.down();R.wait_for_timeout(120)
    tr=R.evaluate("getComputedStyle(document.getElementById('bOpen')).transform");R.mouse.up()
    t('tasto premuto si abbassa',tr!='none' and float(tr.rstrip(')').split(',')[-1])>=2,tr)
    t('tasto acceso resta abbassato',R.evaluate("getComputedStyle(document.getElementById('bLive')).transform").endswith('3)'))
    R.screenshot(path='/tmp/live_regia.png')
    print('Browser: superati',sum(res),'su',len(res),'· errori JavaScript:',errs or 'nessuno')
