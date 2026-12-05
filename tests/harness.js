// Esegue Code.gs in una sandbox che simula Fogli, Cache, Properties e Lock di Google
const fs=require('fs'),vm=require('vm');
module.exports=function make(real){
  const data={Config:[["chiave","valore","note"],["pin","88888888",""],["peso_giuria",70,""],["pin_giuria","4444",""],["sfida_corrente","s1",""],["durata_voto",60,""],["schermo_w",5760,""],["schermo_h",1080,""],["mostra_voti",0,""],["mostra_esito",0,""],["attesa",1,""],["attesa_riga1","Riga 1",""],["attesa_riga2","Riga 2",""]],
    Sfide:[["id","nome","dj1","dj2","stato","ordine","chiude_alle","vincitore","esito","foto_dj1","foto_dj2"],["s1","Primo","Seba","Diana","attesa",1,"","","","seba","diana"],["s2","Secondo","Alexis","Morell","attesa",2,"","","","alexis","morell"]],
    Voti:[["data_ora","sfida","dispositivo","scelta","dj",""]],
    Giuria:[["data_ora","sfida","giurato","dj1_presenza","dj1_tecnica","dj1_metrica","dj1_scelta","dj2_presenza","dj2_tecnica","dj2_metrica","dj2_scelta"]]};
  let clock=Date.now();if(real)Object.defineProperty(globalThis,"__c",{get:()=>Date.now()});const now=()=>real?Date.now():clock;
  const cache={},props={};
  const width=n=>Math.max(...data[n].map(r=>r.length));
  function sheet(n){const d=data[n];return{
    getDataRange:()=>({getValues:()=>{const w=width(n);return d.map(r=>{const x=r.slice();while(x.length<w)x.push('');return x})}}),
    appendRow:r=>d.push(r.slice()),getLastRow:()=>d.length,deleteRow:i=>d.splice(i-1,1),
    getRange:(r,c,nr=1,nc=1)=>({getValue:()=>(d[r-1]&&d[r-1][c-1]!==undefined)?d[r-1][c-1]:'',setValue:v=>{while(d.length<r)d.push([]);while(d[r-1].length<c)d[r-1].push('');d[r-1][c-1]=v},
      setValues:vs=>{vs.forEach((row,i)=>{while(d.length<r+i)d.push([]);row.forEach((v,j)=>{while(d[r-1+i].length<c+j)d[r-1+i].push('');d[r-1+i][c-1+j]=v})})},
      clearContent:()=>{for(let i=0;i<nr;i++)for(let j=0;j<nc;j++)if(d[r-1+i])d[r-1+i][c-1+j]=''}})}}
  function trim(n){const d=data[n];while(d.length>1&&d[d.length-1].join('')==='')d.pop()}
  class FakeDate extends Date{constructor(...a){a.length?super(...a):super(real?Date.now():clock)}static now(){return real?Date.now():clock}}
  const ctx={Date:FakeDate,JSON,Math,String,Number,isNaN,Object,Array,
    SpreadsheetApp:{flush(){},getActive:()=>({getSheetByName:n=>{if(!data[n])return null;trim(n);return sheet(n)},insertSheet:n=>{data[n]=[[]];return sheet(n)}})},
    CacheService:{getScriptCache:()=>({get:k=>{const e=cache[k];return e&&e.exp>now()?e.v:null},put:(k,v,t)=>{cache[k]={v,exp:now()+t*1000}},remove:k=>{delete cache[k]},getAll:ks=>{const o={};ks.forEach(k=>{const e=cache[k];if(e&&e.exp>now())o[k]=e.v});return o},putAll:(o,t)=>{for(const k in o)cache[k]={v:o[k],exp:now()+t*1000}},removeAll:ks=>ks.forEach(k=>delete cache[k])})},
    PropertiesService:{getScriptProperties:()=>({getProperties:()=>({...props}),getProperty:k=>k in props?props[k]:null,setProperty:(k,v)=>{props[k]=String(v)},deleteProperty:k=>{delete props[k]}})},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    ContentService:{MimeType:{JSON:1},createTextOutput:t=>({setMimeType:()=>t})}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'..')+'/apps-script/Code.gs','utf8'),ctx);
  const post=o=>JSON.parse(ctx.doPost({postData:{contents:typeof o==='string'?o:JSON.stringify(o)}}));
  const get=p=>JSON.parse(ctx.doGet({parameter:p}));
  return {data,post,get,tick:ms=>{clock+=ms},now,cache,props};
};
