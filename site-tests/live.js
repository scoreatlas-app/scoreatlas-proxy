const {chromium}=require('/opt/npm-tools/node_modules/playwright');const fs=require('fs');const html=fs.readFileSync('/home/claude/repo2/index.html','utf8');const SC=process.argv[2]||require('os').tmpdir();
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY}:undefined});const p=await b.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
await p.addInitScript(()=>{try{localStorage.setItem('sahl1','1');localStorage.setItem('sawel1','1');localStorage.setItem('lsck','1')}catch(e){}});const er=[],bad=[];p.on('pageerror',e=>er.push(e.message));
const slow=[];
await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname=='scoreatlas.org'&&(u.pathname=='/'))return r.fulfill({body:html,contentType:'text/html'});
 if(u.hostname=='api.scoreatlas.org'){const t=Date.now();try{const q=await r.fetch({headers:{...r.request().headers(),origin:'https://scoreatlas.org'},timeout:30000});const ms=Date.now()-t;if(ms>1000)slow.push(ms+' '+u.pathname+u.search.slice(0,70));if(q.status()>=400)bad.push(q.status()+' '+u.pathname+u.search.slice(0,70));return r.fulfill({response:q})}catch(e){bad.push('X '+u.pathname+u.search.slice(0,60));return r.abort().catch(()=>{})}}
 return r.abort()});
const until=async(fn,arg,max=12000)=>{const t=Date.now();while(Date.now()-t<max){if(await p.evaluate(fn,arg))return Date.now()-t;await p.waitForTimeout(40)}return -1};
let t0=Date.now();await p.goto('https://scoreatlas.org/?hl=tr',{waitUntil:'domcontentloaded'});const st=await until(()=>typeof M!='undefined'&&M.length>0&&document.querySelector('main,#main').innerText.length>300);console.log('start',Date.now()-t0,st);await p.waitForTimeout(4000);

for(const d of [1,3,5,8,-1,2]){await p.evaluate(d=>{window.__e=[];const mn=document.getElementById('main');clearInterval(window.__i);window.__i=setInterval(()=>{if(/maç yok|Geen wedstrijden/i.test(mn.innerText))__e.push(LD)},30);window.__p=setDay(d);0},d);
 const ms=await until(d=>day==d&&M.length>0&&document.getElementById('main').innerText.length>200,d);console.log('day',d,ms,'ms n=',await p.evaluate(()=>[M.length,'leegmelding',__e.length]));await p.waitForTimeout(700)}
await p.screenshot({path:SC+'/day.png'});
await p.evaluate(()=>setDay(0));await p.waitForTimeout(1500);
const id0=await p.evaluate(()=>[...document.querySelectorAll('button,a,[data-view]')].filter(e=>/Analiz/.test(e.innerText)).map(e=>e.outerHTML.slice(0,150)));console.log('knop',id0.slice(0,3));
for(const id of [1636398,1584507]){await p.evaluate(id=>{openMatch(id)},id);console.log('macönü',id,await until(()=>{const s=document.getElementById('sh').innerText;return /SON 10 MAÇ KARŞILAŞTIRMASI/i.test(s)&&/\d+G\s+\d+B\s+\d+M/.test(s)&&/YARI BAŞINA GOLLER/i.test(s)&&!/Laden…/.test(s)}));await p.waitForTimeout(400)
 if(id==1584507)await p.screenshot({path:SC+'/mo.png'});
 await p.evaluate(()=>document.querySelector('.navb').click());await p.waitForTimeout(400)}
await p.goto('https://scoreatlas.org/?hl=tr',{waitUntil:'domcontentloaded'});await p.waitForTimeout(2500);console.log('knoppen',await p.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>/Analiz/.test(e.textContent)&&e.children.length<3&&!/SCRIPT|STYLE/.test(e.tagName)).map(e=>e.outerHTML.slice(0,160)).slice(0,4)));await p.evaluate(()=>{view='anl';render()});console.log('anl',await until(()=>!!document.querySelector('[data-anm]')));
for(const t of ['tah','gol','ser']){await p.click(`[data-ant=${t}]`);console.log('tab',t,await until(t=>document.querySelector(`[data-ant=${t}]`).classList.contains('on')&&document.querySelectorAll('[data-anm],[data-anx]').length>0,t),await p.evaluate(()=>[document.querySelectorAll('[data-anm]').length,/NaN|undefined/.test(document.getElementById('main').innerText)]));await p.screenshot({path:SC+'/a'+t+'.png'})}
await p.click('[data-anm]');console.log('open wedstrijd',await until(()=>!document.getElementById('ov').hidden&&document.getElementById('sh').innerText.length>200));await p.waitForTimeout(500);
await p.evaluate(()=>document.querySelector('.navb').click());await p.waitForTimeout(800);console.log('terug',await p.evaluate(()=>[view,document.getElementById('ov').hidden,!!document.querySelector('[data-anm]')]));
await p.evaluate(()=>{view='wed';render()});console.log('weg uit anl',await p.evaluate(()=>location.href));await p.evaluate(()=>{openTeam(611)});console.log('team',await until(()=>document.getElementById('sh').innerText.length>400&&!/Laden…|Yükleniyor/.test(document.getElementById('sh').innerText)));await p.waitForTimeout(500);
console.log('ERR',er,'BAD',bad,'SLOW',slow);await b.close()})();
