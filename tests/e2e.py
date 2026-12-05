from playwright.sync_api import sync_playwright
import json,urllib.request,time
import os
NM=os.path.join(os.path.dirname(os.path.abspath(__file__)),'node_modules')+'/'
QR=open(NM+'qrcode-generator/qrcode.js').read();GS=open(NM+'gsap/dist/gsap.min.js').read()
BASE='http://localhost:8788';A='88888888';J='4444'
def api(o):return json.loads(urllib.request.urlopen(urllib.request.Request(BASE+'/api',data=json.dumps(o).encode(),method='POST')).read())
def dump():return json.loads(urllib.request.urlopen(BASE+'/dump').read())
def votes(b=None):
    v=json.loads(urllib.request.urlopen(BASE+'/api?a=admin&pin='+A).read())['votes']
    return [x for x in v if b is None or x['b']==b]
res=[];errs=[]
def t(n,c,i=None):
    res.append(c); 
    if not c: print('FALLITO:',n,i)
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(w,h):
        c=b.new_context(viewport={'width':w,'height':h})
        c.route('**/qrcode.min.js',lambda r:r.fulfill(body=QR,content_type='text/javascript'))
        c.route('**/gsap.min.js',lambda r:r.fulfill(body=GS,content_type='text/javascript'))
        c.route('https://fonts.**',lambda r:r.fulfill(body=''))
        pg=c.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));return pg
    # regia
    R=page(1280,900);R.goto(BASE+'/regia');R.fill('#pin',A);R.click('#enter');R.wait_for_selector('#app:not([hidden])');R.wait_for_timeout(800)
    S=page(1920,360);S.goto(BASE+'/schermo');S.wait_for_timeout(2500)
    t('schermo in attesa',S.evaluate("document.getElementById('stage').classList.contains('waiting')"))
    t('QR punta all indirizzo pubblico',S.evaluate("document.querySelector('#qr p').textContent")=='contest-dj.vercel.app/vota')
    phones=[page(390,844) for _ in range(6)]
    for ph in phones: ph.goto(BASE+'/vota')
    phones[0].wait_for_timeout(1200)
    t('telefono prima dell apertura: Attendi','Attendi' in phones[0].inner_text('#view'))
    R.fill('#dur','20');R.click('#bOpen');R.wait_for_timeout(1500)
    t('regia: votazione aperta',R.inner_text('#liveState')=='Votazione aperta',R.inner_text('#liveState'))
    S.wait_for_timeout(2000)
    t('schermo: attesa spenta e QR visibile',not S.evaluate("document.getElementById('stage').classList.contains('waiting')") and S.evaluate("document.getElementById('vOpen').classList.contains('on')"))
    for ph in phones: ph.wait_for_selector('[data-c]',timeout=8000)
    phones[0].wait_for_timeout(500)
    t('telefono: timer visibile','TEMPO PER VOTARE' in phones[0].inner_text('#timer').upper())
    # 6 telefoni votano quasi insieme
    for i,ph in enumerate(phones): ph.click(f'[data-c="{1 if i<4 else 2}"]')
    for ph in phones: ph.click('#send')
    phones[0].wait_for_timeout(1500)
    t('6 telefoni: Grazie',all('Grazie' in ph.inner_text('#view') for ph in phones),[ph.inner_text('#view')[:20] for ph in phones])
    t('6 voti registrati',len(votes())==6,len(votes()))
    # stesso telefono ricarica: resta bloccato
    phones[0].reload();phones[0].wait_for_timeout(1500);t('ricarica: resta Grazie','Grazie' in phones[0].inner_text('#view'))
    # contatore regia + schermo (voti nascosti per impostazione)
    R.wait_for_timeout(3200);t('regia conta 6',R.inner_text('#liveCount')=='6')
    t('schermo: contatore nascosto',S.evaluate("getComputedStyle(document.querySelector('#vOpen .side:last-child')).visibility")=='hidden')
    R.check('#sCount');R.wait_for_timeout(2500);S.wait_for_timeout(2000);t('schermo: contatore acceso',S.evaluate("getComputedStyle(document.querySelector('#vOpen .side:last-child')).visibility")=='visible' and S.inner_text('#count')=='6',S.inner_text('#count'))
    # giuria su due telefoni
    for name,a,bb in [('Luca',[9,8,8,9],[7,7,8,6]),('Sara',[8,8,9,8],[8,7,7,7])]:
        G=page(390,844);G.goto(BASE+'/giuria');G.fill('#name',name);G.fill('#pin',J);G.click('#enter');G.wait_for_selector('[data-s]')
        for i,v in enumerate(a): G.click(f'[data-s="a"][data-i="{i}"][data-v="{v}"]')
        for i,v in enumerate(bb): G.click(f'[data-s="b"][data-i="{i}"][data-v="{v}"]')
        G.click('#save');G.wait_for_timeout(900);t('giuria '+name+' salvata','salvato' in G.inner_text('.hint'),G.inner_text('.hint'))
    Gbad=page(390,844);Gbad.goto(BASE+'/giuria');Gbad.fill('#name','X');Gbad.fill('#pin','3397');Gbad.click('#enter');Gbad.wait_for_timeout(900);t('vecchio PIN giuria rifiutato','errato' in Gbad.inner_text('#gateMsg'))
    # +30 e scadenza
    R.wait_for_timeout(3200);before=R.inner_text('#liveTime');R.click('#bExt');R.wait_for_timeout(200);after=R.inner_text('#liveTime')
    b0=int(before[:-1]) if before.endswith('s') else 0
    t('+30 immediato in regia',after.endswith('s') and int(after[:-1])>=b0+28,[before,after])
    S.wait_for_timeout(2500);t('+30 arrivato sullo schermo',int(S.inner_text('#secs') or 0)>=b0+20,S.inner_text('#secs'))
    late=page(390,844);late.goto(BASE+'/vota');late.wait_for_selector('[data-c]')
    R.click('#bClose');R.wait_for_timeout(1500)
    late.click('[data-c="2"]');late.click('#send');late.wait_for_timeout(1500)
    t('voto dopo chiusura: messaggio chiuso','chiusa' in late.inner_text('#view').lower(),late.inner_text('#view'))
    t('voto tardivo non registrato',len(votes('s1'))==6)
    t('alla chiusura il foglio Voti è aggiornato',len([r for r in dump()['Voti'][1:] if r[1]=='s1'])==6)
    # modalità predefinita: vincitori alla fine
    R.wait_for_timeout(3200);t('in testa Seba','Seba' in R.inner_text('#winNote'),R.inner_text('#winNote'))
    t('pulsante "Decidi"','Decidi' in R.inner_text('#winBtns'))
    R.click('#winBtns button.lead');R.click('#winBtns button.go');R.wait_for_timeout(1500)
    t('regia: vincitore deciso',R.inner_text('#liveState')=='Vincitore deciso')
    S.wait_for_timeout(2500);t('schermo: nessuna proclamazione, verdetto alla fine','fine delle sfide' in S.inner_text('#closedTxt').lower() and S.evaluate("getComputedStyle(document.getElementById('win')).visibility")=='hidden')
    phones[1].wait_for_timeout(5500);t('telefono: annunciati alla fine','fine delle sfide' in phones[1].inner_text('#view'),phones[1].inner_text('#view'))
    # seconda sfida
    R.select_option('#pick','s2');R.wait_for_timeout(1500);R.fill('#dur','20');R.click('#bOpen');R.wait_for_timeout(1500)
    for i,ph in enumerate(phones[:3]):
        ph.wait_for_selector('[data-c]',timeout=9000);ph.click(f'[data-c="{2 if i else 1}"]');ph.click('#send')
    phones[0].wait_for_timeout(1500);R.wait_for_timeout(3200)
    R.click('#winBtns button.lead');R.click('#winBtns button.go');R.wait_for_timeout(1500)
    t('pulsante finale: 2/2 decise','2/2' in R.inner_text('#bFinal'),R.inner_text('#bFinal'))
    R.click('#bFinal');R.click('#bFinal');R.wait_for_timeout(1500)
    N=page(1280,720);N.goto(BASE+'/schermo?w=1920&h=1080')
    S.wait_for_timeout(9000);t('schermo: proclamazione finale con 2 vincitori',S.evaluate("document.getElementById('stage').classList.contains('final')") and S.evaluate("document.querySelectorAll('#final .fcard').length")==2)
    S.screenshot(path='/tmp/final_wide.png');N.wait_for_timeout(2000);N.screenshot(path='/tmp/final_169.png')
    phones[2].wait_for_timeout(5500);t('telefono: elenco vincitori','Vincitori' in phones[2].inner_text('#view'),phones[2].inner_text('#view'))
    R.click('#bFinal');R.wait_for_timeout(1500);S.wait_for_timeout(2500)
    t('togli vincitori: schermo torna normale',not S.evaluate("document.getElementById('stage').classList.contains('final')"))
    # modalità dopo ogni sfida
    R.select_option('#pMode','sfida');R.wait_for_timeout(1500)
    R.select_option('#pick','s1');R.wait_for_timeout(1500)
    R.click('#winBtns button');R.wait_for_timeout(1500)
    R.click('#winBtns button.lead') if R.locator('#winBtns button.lead').count() else R.click('#winBtns button');R.click('#winBtns button.go');R.wait_for_timeout(1500)
    S.wait_for_timeout(9000);t('modalità dopo ogni sfida: proclamazione singola',S.evaluate("getComputedStyle(document.getElementById('win')).visibility")=='visible',S.inner_text('#wname'))
    # azzeramento e rivoto
    R.click('#bReset');R.click('#bReset');R.wait_for_timeout(1500)
    S.wait_for_timeout(2500);t('schermo dopo azzeramento: pulito',S.evaluate("getComputedStyle(document.getElementById('win')).visibility")=='hidden' and not S.evaluate("document.getElementById('c2').classList.contains('lose')"))
    R.fill('#dur','30');R.click('#bOpen');R.wait_for_timeout(1500)
    phones[0].wait_for_selector('[data-c]',timeout=9000);t('dopo azzeramento il telefono può rivotare',True)
    phones[0].click('[data-c="2"]');phones[0].click('#send');phones[0].wait_for_timeout(1500);t('rivoto registrato',len(votes('s1'))==1)
    b.close()
print('Browser: superati',sum(res),'su',len(res),'· errori JavaScript:',errs or 'nessuno')
