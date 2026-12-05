const http=require('http'),fs=require('fs'),path=require('path');const S=require('./harness')(true);
const pub=require('path').join(__dirname,'..','public'),types={'.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.html':'text/html'};
http.createServer((q,s)=>{const u=new URL(q.url,'http://x');
 if(u.pathname==='/api'){s.setHeader('Access-Control-Allow-Origin','*');s.setHeader('Content-Type','application/json');
   if(q.method==='POST'){let b='';q.on('data',c=>b+=c);q.on('end',()=>setTimeout(()=>s.end(JSON.stringify(S.post(b))),300))}else setTimeout(()=>s.end(JSON.stringify(S.get(Object.fromEntries(u.searchParams)))),150);return}
 if(u.pathname==='/dump'){s.end(JSON.stringify(S.data));return}
 let p=u.pathname==='/'?'/index.html':u.pathname;if(!path.extname(p))p+='.html';
 if(p==='/config.js'){s.end("window.CDJ_API='http://localhost:8788/api';window.CDJ_VOTE_URL='https://contest-dj.vercel.app/vota';");return}
 fs.readFile(pub+p,(e,b)=>{if(e){s.statusCode=404;s.end();return}s.setHeader('Content-Type',types[path.extname(p)]||'text/html');s.end(b)})
}).listen(8788);
