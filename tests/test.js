const make=require('./harness');
let pass=0,fail=0;const t=(name,cond,info)=>{if(cond)pass++;else{fail++;console.log('FALLITO:',name,info!==undefined?JSON.stringify(info):'')}};
const A='88888888',J='4444',adm=(op,x={})=>S.post({a:'admin',pin:A,op,...x});
let S=make();
const vote=(tok,choice,id='s1')=>S.post({a:'vote',battleId:id,token:tok,choice});
const st=()=>{S.tick(2100);return S.get({a:'state'})};

// --- Pubblico
t('voto prima dell apertura rifiutato',vote('tok-aaaaaaaa',1).error==='chiusa');
t('apertura ok',adm('open',{id:'s1',duration:30}).ok);
t('apertura spegne la schermata di attesa',st().screen.wait===0);
t('voto valido',vote('tok-aaaaaaaa',1).ok);
t('doppio voto stesso telefono rifiutato',vote('tok-aaaaaaaa',2).error==='gia_votato');
t('scelta 0 rifiutata',vote('tok-bbbbbbbb',0).error==='voto');
t('scelta 3 rifiutata',vote('tok-bbbbbbbb',3).error==='voto');
t('scelta testo rifiutata',vote('tok-bbbbbbbb','x').error==='voto');
t('scelta "2" come stringa accettata',vote('tok-strstrst','2').ok);
t('token corto rifiutato',vote('abc',1).error==='token');
t('token assente rifiutato',S.post({a:'vote',battleId:'s1',choice:1}).error==='token');
t('sfida inesistente rifiutata',vote('tok-cccccccc',1,'nope').error==='chiusa');
t('sfida non aperta rifiutata',vote('tok-cccccccc',1,'s2').error==='chiusa');
t('JSON rotto',S.post('{rotto').error==='json');
t('corpo null',S.post('null').error==='json');
t('azione sconosciuta senza PIN',S.post({a:'boh'}).error==='pin');
for(let i=0;i<100;i++)vote('massa-'+i+'-xxxx',i%3===0?2:1);
let s=st();t('102 voti contati',s.count===102,s.count);
const ad=()=>S.get({a:'admin',pin:A});
let d=ad();t('ripartizione voti',d.votes.filter(v=>v.c===1).length===67&&d.votes.filter(v=>v.c===2).length===35,[d.votes.filter(v=>v.c===1).length,d.votes.filter(v=>v.c===2).length]);
t('stato aperta prima della scadenza',st().battle.status==='aperta');
S.tick(30000-6300+1000); // oltre la scadenza ma dentro il margine
t('voto nel margine di tolleranza accettato',vote('tok-grace001',1).ok);
S.tick(3000);
t('voto dopo il margine rifiutato',vote('tok-late0001',1).error==='chiusa');
t('stato chiusa dopo la scadenza',st().battle.status==='chiusa');
t('+30 dopo la scadenza riapre',adm('extend',{id:'s1',seconds:30}).ok&&st().battle.status==='aperta');
t('dopo +30 si vota di nuovo',vote('tok-ext00001',2).ok);
t('chiusura',adm('close',{id:'s1'}).ok&&st().battle.status==='chiusa');
t('voto dopo chiusura rifiutato',vote('tok-closed01',1).error==='chiusa');
t('riapertura mantiene i voti',adm('open',{id:'s1',duration:0}).ok&&st().count===104,st().count);
t('riapertura: stesso telefono ancora bloccato',vote('tok-aaaaaaaa',1).error==='gia_votato');
t('senza timer: closesAt vuoto',st().battle.closesAt===0);
t('+30 su votazione senza timer non mette un timer',adm('extend',{id:'s1'}).ok&&st().battle.closesAt===0);
S.tick(120000);t('senza timer resta aperta',st().battle.status==='aperta');
// apertura di un'altra sfida chiude la prima
t('apertura seconda sfida',adm('open',{id:'s2',duration:60}).ok);
s=st();t('sfida corrente = s2',s.battle.id==='s2');
d=ad();t('la prima sfida è stata chiusa',d.battles.find(b=>b.id==='s1').status==='chiusa');
t('voti seconda sfida separati',vote('tok-aaaaaaaa',1,'s2').ok&&st().count===1);
// azzeramento
const round0=st().battle.round;
t('azzeramento seconda sfida',adm('reset',{id:'s2'}).ok);
s=st();t('azzeramento: zero voti e attesa',s.count===0&&s.battle.status==='attesa',s);
t('azzeramento: nuovo giro',s.battle.round!==round0);
d=ad();t('azzeramento non tocca i voti della prima sfida',d.votes.filter(v=>v.b==='s1').length===104,d.votes.length);
adm('open',{id:'s2',duration:60});
t('dopo azzeramento lo stesso telefono può rivotare',vote('tok-aaaaaaaa',2,'s2').ok);
t('+30 su sfida in attesa rifiutato',(adm('reset',{id:'s2'}),adm('extend',{id:'s2'}).error==='attesa'));

// --- Giuria
adm('open',{id:'s1',duration:60});
const jury=(juror,a1,b1,pin=J,id)=>S.post({a:'jury',pin,juror,a1,b1,id});
t('giuria PIN errato',jury('Luca',[8,8,8,8],[7,7,7,7],'0000').error==='pin');
t('giuria valida',jury('Luca',[8,8,8,8],[7,7,7,7]).ok);
t('giuria con PIN regia accettata',jury('Marco',[9,9,9,9],[6,6,6,6],A).ok);
t('stesso nome con maiuscole diverse sovrascrive',jury('LUCA',[10,10,10,10],[5,5,5,5]).ok&&ad().jury.filter(j=>j.b==='s1').length===2);
t('voto 0 rifiutato',jury('Sara',[0,8,8,8],[7,7,7,7]).error==='dati');
t('voto 11 rifiutato',jury('Sara',[11,8,8,8],[7,7,7,7]).error==='dati');
t('3 criteri rifiutati',jury('Sara',[8,8,8],[7,7,7,7]).error==='dati');
t('nome vuoto rifiutato',jury('  ',[8,8,8,8],[7,7,7,7]).error==='dati');
t('voti testuali rifiutati',jury('Sara',['a',8,8,8],[7,7,7,7]).error==='dati');
t('mezzo punto accettato',jury('Sara',[7.5,8,8,8],[7,7,7,6.5]).ok);
t('voto per sfida non corrente (s2) accettato',jury('Luca',[6,6,6,6],[8,8,8,8],J,'s2').ok);
t('voto per sfida inesistente rifiutato',jury('Luca',[6,6,6,6],[8,8,8,8],J,'zzz').error==='sfida');
let js=S.get({a:'jstate',pin:J,juror:'luca'});t('jstate: voti del giurato per sfida',js.mine.s1&&js.mine.s1.a[0]===10&&js.mine.s2&&js.mine.s2.a[0]===6,js.mine);
t('jstate PIN errato',S.get({a:'jstate',pin:'1',juror:'x'}).error==='pin');
// proclamazione
t('proclamazione',adm('winner',{id:'s1',side:1,result:{f1:8,f2:6}}).ok);
s=st();t('stato proclamata con vincitore',s.battle.status==='proclamata'&&s.battle.winner===1);
t('voto pubblico dopo proclamazione rifiutato',vote('tok-afterwin',1).error==='chiusa');
t('voto giuria dopo proclamazione rifiutato',jury('Luca',[5,5,5,5],[5,5,5,5]).error==='proclamata');
t('riapertura di sfida proclamata rifiutata',adm('open',{id:'s1'}).error==='proclamata');
t('+30 su sfida proclamata rifiutato',adm('extend',{id:'s1'}).error==='proclamata');
t('lato sbagliato rifiutato',adm('winner',{id:'s1',side:3}).error==='dati');
t('annulla proclamazione',adm('unwinner',{id:'s1'}).ok&&st().battle.status==='chiusa'&&st().battle.winner===0);
t('dopo annullamento la giuria può correggere',jury('Luca',[5,5,5,5],[5,5,5,5]).ok);
t('eliminazione voto giurato',adm('delJury',{id:'s1',juror:'Sara'}).ok&&ad().jury.filter(j=>j.b==='s1').length===2);
t('azzeramento cancella anche il verdetto',(adm('winner',{id:'s1',side:2}),adm('reset',{id:'s1'}).ok)&&st().battle.winner===0&&st().battle.status==='attesa');

// --- Regia e impostazioni
t('regia PIN errato',S.get({a:'admin',pin:'664719'}).error==='pin');
t('azione regia PIN errato',S.post({a:'admin',pin:'1',op:'close',id:'s1'}).error==='pin');
t('peso -5 → 0',(adm('config',{juryWeight:-5}),ad().config.juryWeight===0));
t('peso 150 → 100',(adm('config',{juryWeight:150}),ad().config.juryWeight===100));
t('peso testo rifiutato',adm('config',{juryWeight:'abc'}).error==='dati'||ad().config.juryWeight===100);
S.data.Config.find(r=>r[0]==='peso_giuria')[1]='';t('peso vuoto nel foglio → 70',ad().config.juryWeight===70,ad().config.juryWeight);
S.data.Config.find(r=>r[0]==='durata_voto')[1]='';t('durata vuota nel foglio → 60',ad().config.duration===60);
t('durata 9999 → 600',(adm('config',{duration:9999}),ad().config.duration===600));
t('interruttori voti/statistiche/attesa',(adm('config',{showCount:1,showStats:1,wait:1}),(s=st()).screen.count===1&&s.screen.stats===1&&s.screen.wait===1));
t('testi attesa',(adm('config',{waitL1:'Ciao',waitL2:'Sabato'}),(s=st()).screen.l1==='Ciao'&&s.screen.l2==='Sabato'));
t('formato schermo',(adm('config',{screenW:3840,screenH:1080}),st().screen.w===3840));
t('nuova sfida',(r=adm('battle',{name:'Terzo',dj1:'A',dj2:'B',img1:'a',img2:'b'})).ok&&st().list.length===3);
t('modifica sfida',adm('battle',{id:'s2',name:'Secondo bis',dj1:'Alexis',dj2:'Morell',img1:'alexis',img2:'morell'}).ok&&st().list.find(x=>x.id==='s2').name==='Secondo bis');
adm('select',{id:'s2'});t('eliminando la sfida corrente se ne seleziona un altra',adm('delBattle',{id:'s2'}).ok&&st().battle&&st().battle.id==='s1',st().battle);

t('operazione sconosciuta',adm('boh').error==='op');


// --- Modalità di proclamazione
t('modalità predefinita: fine',st().screen.mode==='fine');
adm('config',{wait:1});
t('decisione vincitore s1',adm('winner',{id:'s1',side:2,result:{f1:5,f2:7}}).ok);
s=st();t('in modalità fine la rivelazione è spenta',s.screen.reveal===0&&s.list.find(x=>x.id==='s1').winner===2);
t('mostra i vincitori',adm('config',{reveal:1}).ok&&(s=st()).screen.reveal===1&&s.screen.wait===0);
t('lista con esito per la proclamazione finale',st().list.find(x=>x.id==='s1').result.f2===7);
t('aprire una votazione spegne la rivelazione',(adm('battle',{id:'s3',name:'X',dj1:'a',dj2:'b'}),adm('open',{id:st().list[1].id}).ok)&&st().screen.reveal===0);
t('azzeramento spegne la rivelazione',(adm('config',{reveal:1}),adm('reset',{id:'s1'}).ok)&&st().screen.reveal===0);
t('modalità dopo ogni sfida',adm('config',{mode:'sfida'}).ok&&st().screen.mode==='sfida');
t('modalità non valida ignorata',adm('config',{mode:'boh'}).ok&&st().screen.mode==='sfida');


// --- Registro nel foglio
S.post({a:'admin',pin:A,op:'select',id:'s1'});adm('open',{id:'s1',duration:60});
for(let i=0;i<5;i++)vote('reg-'+i+'-xxxxx',1);
t('voti non ancora nel foglio prima della chiusura',S.data.Voti.filter(r=>r[1]==='s1').length===0);
adm('close',{id:'s1'});t('alla chiusura il foglio Voti è aggiornato',S.data.Voti.filter(r=>r[1]==='s1').length===5,S.data.Voti.length);
t('il foglio riporta il nome del DJ votato',S.data.Voti.find(r=>r[1]==='s1')[4]==='Seba');
adm('reset',{id:'s1'});t('azzeramento svuota foglio e memoria',S.data.Voti.filter(r=>r[1]==='s1').length===0&&Object.keys(S.props).filter(k=>k.startsWith('V|s1|')).length===0);

// --- Sfide attive stasera (max 4)
S=make();
const jury2=id=>S.post({a:'jury',pin:J,juror:'Marco',a1:[7,7,7,7],b1:[6,6,6,6],id});
t('righe senza colonna attiva sono attive',st().list.length===2&&S.get({a:'admin',pin:A}).battles.every(b=>b.active===true));
for(const n of ['3','4'])adm('battle',{name:'S'+n,dj1:'x',dj2:'y'});
t('nuove sfide attive fino a 4',st().list.length===4);
let r5=adm('battle',{name:'S5',dj1:'x',dj2:'y'});
t('id univoci anche se create nello stesso istante',new Set(S.data.Sfide.slice(1).map(r=>r[0])).size===S.data.Sfide.length-1);
t('la quinta nasce non attiva',r5.ok&&st().list.length===4&&S.get({a:'admin',pin:A}).battles.find(b=>b.id===r5.id).active===false);
t('intestazione attiva scritta nel foglio',S.data.Sfide[0][11]==='attiva');
t('attivarne una quinta è rifiutato',adm('active',{id:r5.id,on:1}).error==='max_attive');
t('sfida non attiva non si seleziona',adm('select',{id:r5.id}).error==='non_attiva');
t('sfida non attiva non si apre',adm('open',{id:r5.id}).ok===false);
t('giuria non vota una sfida non attiva',jury2(r5.id).ok===false);
t('jstate mostra solo le attive',S.get({a:'jstate',pin:J}).battles.length===4);
adm('open',{id:'s1',duration:60});
t('non si disattiva una sfida in votazione',adm('active',{id:'s1',on:0}).error==='aperta');
adm('close',{id:'s1'});
t('disattivare la corrente sposta la corrente',adm('active',{id:'s1',on:0}).ok&&st().battle&&st().battle.id==='s2'&&st().list.every(x=>x.id!=='s1'));
t('i voti della sfida disattivata restano',S.get({a:'admin',pin:A}).battles.some(b=>b.id==='s1'));
t('ora la quinta si attiva',adm('active',{id:r5.id,on:1}).ok&&st().list.length===4);
t('riattivare con 4 attive è rifiutato',adm('active',{id:'s1',on:1}).error==='max_attive');
for(const b of S.get({a:'admin',pin:A}).battles){const rr=adm('active',{id:b.id,on:0});if(!rr.ok)console.log('disatt',b.id,b.status,JSON.stringify(rr))}
t('nessuna attiva: schermo senza sfida',st().battle===null&&st().list.length===0);
t('attivarne una la rende corrente',adm('active',{id:'s2',on:1}).ok&&st().battle.id==='s2');
t('sfida inesistente',adm('active',{id:'zzz',on:1}).error==='sfida');

// --- Foto caricate
S=make();
const px='data:image/webp;base64,'+'A'.repeat(120000);
t('foglio Foto creato al primo uso',S.get({a:'admin',pin:A}).photos.length===0&&!!S.data.Foto);
t('caricamento foto',adm('photo',{key:'luca-b',name:'Luca B',data:px}).ok);
t('foto elencata in regia',(()=>{const p=S.get({a:'admin',pin:A}).photos;return p.length===1&&p[0].key==='luca-b'&&p[0].name==='Luca B'})());
t('foto letta intera dal pubblico',S.get({a:'photo',key:'luca-b'}).data===px);
t('foto divisa in più celle sotto il limite di 50000',S.data.Foto[1].slice(3).every(c=>String(c).length<=50000)&&S.data.Foto[1].slice(3).filter(Boolean).length===3);
t('sostituzione foto con la stessa chiave',adm('photo',{key:'luca-b',name:'Luca',data:'data:image/png;base64,QUJD'}).ok&&S.data.Foto.length===2&&S.get({a:'photo',key:'luca-b'}).data==='data:image/png;base64,QUJD');
t('formato non immagine rifiutato',adm('photo',{key:'x',name:'x',data:'data:text/html;base64,QUJD'}).ok===false);
t('script nel dato rifiutato',adm('photo',{key:'x',name:'x',data:'data:image/png;base64,QU"><script>'}).ok===false);
t('foto troppo grande rifiutata',adm('photo',{key:'x',name:'x',data:'data:image/webp;base64,'+'A'.repeat(230000)}).ok===false);
t('chiave di una foto già inclusa rifiutata',adm('photo',{key:'diana',name:'Diana',data:px}).ok===false);
t('chiave non valida rifiutata',adm('photo',{key:'../X',name:'x',data:px}).ok===false);
t('foto inesistente',S.get({a:'photo',key:'nessuno'}).ok===false);
t('foto assegnata a una sfida',adm('battle',{id:'s1',name:'Primo',dj1:'Luca',dj2:'Diana',img1:'luca-b',img2:'diana'}).ok&&st().list[0].img1==='luca-b');
t('eliminazione foto',adm('delPhoto',{key:'luca-b'}).ok&&S.get({a:'admin',pin:A}).photos.length===0&&S.get({a:'photo',key:'luca-b'}).ok===false);
adm('photo',{key:'cache-t',name:'C',data:px});S.get({a:'photo',key:'cache-t'});S.data.Foto[S.data.Foto.length-1][3]='rotta';
t('seconda lettura dalla cache, non dal foglio',S.get({a:'photo',key:'cache-t'}).data===px);
adm('photo',{key:'cache-t',name:'C',data:'data:image/png;base64,TkVX'});t('nuovo caricamento svuota la cache',S.get({a:'photo',key:'cache-t'}).data==='data:image/png;base64,TkVX');
adm('delPhoto',{key:'cache-t'});t('eliminazione svuota la cache',S.get({a:'photo',key:'cache-t'}).ok===false);
t('nome che sembra una formula neutralizzato',adm('battle',{name:'=IMPORTXML("x")',dj1:'+1',dj2:'ok'}).ok&&S.data.Sfide[S.data.Sfide.length-1][1].startsWith("'=")&&S.data.Sfide[S.data.Sfide.length-1][2]==="'+1");
t('foto senza PIN rifiutata',S.post({a:'admin',pin:'1',op:'photo',key:'y',name:'y',data:px}).ok===false);

// --- Tasto "Sfida sullo schermo", annulla votazione, cambi bloccati durante il voto
S=make();
const scr=()=>st().screen;
t('senza impostazione si parte dalla schermata d\'attesa',(()=>{const r=S.data.Config.findIndex(x=>x[0]==='attesa');if(r>=0)S.data.Config.splice(r,1);return scr().wait===1})());
t('sfida sullo schermo: acceso',adm('live',{on:1}).ok&&scr().wait===0);
t('sfida sullo schermo: spento',adm('live',{on:0}).ok&&scr().wait===1);
adm('open',{id:'s1',duration:60});
t('aprire la votazione porta la sfida sullo schermo',scr().wait===0&&st().battle.status==='aperta');
t('con il voto aperto non si torna all\'attesa',adm('live',{on:0}).error==='aperta'&&scr().wait===0);
t('…neanche con la vecchia impostazione wait',adm('config',{wait:1}).error==='aperta'&&scr().wait===0);
t('con il voto aperto non si cambia sfida',adm('select',{id:'s2'}).error==='aperta'&&st().battle.id==='s1');
t('riselezionare la stessa sfida va bene',adm('select',{id:'s1'}).ok);
vote('tok-aaaaaaaa1',1);vote('tok-aaaaaaaa2',2);vote('tok-aaaaaaaa3',1);
S.post({a:'jury',pin:J,juror:'Marco',a1:[7,7,7,7],b1:[6,6,6,6],id:'s1'});
const roundC=st().battle.round;
t('annulla votazione',adm('cancel',{id:'s1'}).ok);
t('annulla: sfida di nuovo in presentazione',(()=>{const s=st();return s.battle.id==='s1'&&s.battle.status==='attesa'&&!s.battle.closesAt&&s.screen.wait===0})());
t('annulla: voti del pubblico cancellati',st().count===0&&S.get({a:'admin',pin:A}).votes.filter(v=>v.b==='s1').length===0);
t('annulla: voti della giuria tenuti',S.get({a:'admin',pin:A}).jury.some(j=>j.b==='s1'));
t('annulla: nuovo giro, i telefoni possono rivotare',st().battle.round!==roundC&&(adm('open',{id:'s1',duration:60}),vote('tok-aaaaaaaa1',2).ok));
adm('close',{id:'s1'});
t('dopo la chiusura si torna all\'attesa',adm('live',{on:0}).ok&&scr().wait===1);
t('annulla anche a votazione chiusa',adm('cancel',{id:'s1'}).ok&&st().battle.status==='attesa'&&st().count===0);
t('e si può cambiare sfida',adm('select',{id:'s2'}).ok&&st().battle.id==='s2');
adm('open',{id:'s2',duration:1});S.tick(4000);
t('timer scaduto: cambiare sfida è permesso',adm('select',{id:'s1'}).ok);
adm('winner',{id:'s2',side:1,result:{manual:1}});
t('annulla rifiutato su sfida proclamata',adm('cancel',{id:'s2'}).error==='proclamata');
t('annulla su sfida inesistente',adm('cancel',{id:'zz'}).error==='sfida');
adm('config',{mode:'sfida'});adm('live',{on:0});
adm('winner',{id:'s1',side:2,result:{manual:1}});
t('proclamazione dopo ogni sfida: la sfida va sullo schermo',scr().wait===0);
adm('config',{mode:'fine'});adm('live',{on:0});adm('reset',{id:'s1'});adm('winner',{id:'s1',side:2,result:{manual:1}});
t('proclamazione alla fine: lo schermo resta sull\'attesa',scr().wait===1);
adm('live',{on:1});
t('disattivare la sfida corrente riporta all\'attesa',adm('active',{id:'s1',on:0}).ok&&scr().wait===1);
adm('active',{id:'s1',on:1});adm('select',{id:'s1'});adm('live',{on:1});
adm('reset',{id:'s1'});adm('open',{id:'s1',duration:60});t('non si elimina una sfida in votazione',adm('delBattle',{id:'s1'}).error==='aperta');adm('close',{id:'s1'});adm('live',{on:1});
t('eliminare la sfida corrente riporta all\'attesa',adm('delBattle',{id:'s1'}).ok&&scr().wait===1);
for(const b of S.get({a:'admin',pin:A}).battles)adm('active',{id:b.id,on:0});
t('senza sfide attive il tasto non si accende',adm('live',{on:1}).error==='non_attiva'&&scr().wait===1);

// --- DJ che sta suonando
S=make();
const pl=()=>st().screen.playing;
t('di default nessuno evidenziato',pl()===0);
t('evidenzia DJ 1',adm('playing',{id:'s1',side:1}).ok&&pl()===1);
t('evidenziare porta la sfida sullo schermo',st().screen.wait===0);
t('passa a DJ 2',adm('playing',{id:'s1',side:2}).ok&&pl()===2);
t('nessuno',adm('playing',{id:'s1',side:0}).ok&&pl()===0);
t('lato non valido',adm('playing',{id:'s1',side:3}).error==='dati');
t('solo sulla sfida in corso',adm('playing',{id:'s2',side:1}).error==='sfida');
adm('playing',{id:'s1',side:1});
t('cambiare sfida spegne l\'evidenziazione',adm('select',{id:'s2'}).ok&&pl()===0&&(adm('select',{id:'s1'}),pl()===0));
adm('playing',{id:'s1',side:2});adm('open',{id:'s1',duration:60});
t('aprire la votazione la spegne',pl()===0);
t('durante il voto non si evidenzia',adm('playing',{id:'s1',side:1}).error==='aperta');
t('togliere l\'evidenziazione è sempre permesso',adm('playing',{id:'s1',side:0}).ok);
adm('cancel',{id:'s1'});adm('playing',{id:'s1',side:1});
t('annulla votazione la spegne',(adm('open',{id:'s1',duration:60}),adm('cancel',{id:'s1'}),pl()===0));
adm('playing',{id:'s1',side:1});adm('reset',{id:'s1'});
t('azzera la spegne',pl()===0);
adm('open',{id:'s1',duration:60});adm('close',{id:'s1'});
t('a votazione chiusa non si evidenzia',adm('playing',{id:'s1',side:1}).error==='stato');
adm('winner',{id:'s1',side:1,result:{manual:1}});
t('sfida proclamata: niente evidenziazione',pl()===0&&adm('playing',{id:'s1',side:2}).error==='stato');

console.log('\nTest superati:',pass,' falliti:',fail);
