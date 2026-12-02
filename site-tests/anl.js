const {chromium}=require('/opt/npm-tools/node_modules/playwright');const fs=require('fs');const html=fs.readFileSync('/home/claude/repo2/index.html','utf8');const ts=Math.floor(Date.now()/1000)+120;
const ev=[{time:{elapsed:42},team:{id:1},player:{name:'B. Thomas-Asante'},assist:{},type:'Goal',detail:'Normal Goal'},{time:{elapsed:57},team:{id:2},player:{name:'A. Issahaku'},assist:{},type:'Card',detail:'Yellow Card'},{time:{elapsed:66},team:{id:2},player:{name:'J. Clarke'},assist:{name:'C. Ogbene'},type:'subst',detail:'Substitution 1'},{time:{elapsed:78},team:{id:2},player:{name:'J. Clarke'},assist:{},type:'Card',detail:'Red Card'},{time:{elapsed:88},team:{id:1},player:{name:'B. Thomas-Asante'},assist:{name:'J. Rudoni'},type:'Goal',detail:'Normal Goal'}];
const fx=(id,st,el)=>({fixture:{id,date:new Date(ts*1000).toISOString(),timestamp:ts,status:{short:st,elapsed:el},venue:{}},league:{id:39,name:'Premier League',country:'England',logo:'',season:2026,round:'Regular Season - 13'},teams:{home:{id:1,name:'Coventry'},away:{id:2,name:'Ipswich'}},goals:{home:2,away:0},score:{halftime:{home:1,away:0}},events:ev});
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const p=await b.newPage({viewport:{width:390,height:844}});await p.addInitScript(()=>{try{localStorage.setItem('sahl1','1')}catch(e){}});const er=[];p.on('pageerror',e=>er.push(e.message));
await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname=='scoreatlas.org')return r.fulfill({body:html,contentType:'text/html'});if(u.pathname=='/hl')return r.fulfill({body:'{}',contentType:'application/json',headers:{'access-control-allow-origin':'*'}});let resp=[];if(u.pathname=='/fixtures/events')resp=ev;else if(u.pathname=='/fixtures')resp=[fx(5,'FT',90),fx(6,'2H',80)];return r.fulfill({body:JSON.stringify({errors:[],response:resp}),contentType:'application/json',headers:{'access-control-allow-origin':'*'}})});
for(const l of ['tr','en']){await p.goto('https://scoreatlas.org/?hl='+l);await p.waitForTimeout(2500);
for(const id of [5,6]){await p.click(`[data-id="${id}"]`);await p.waitForTimeout(1500);
console.log(l,id,'tabs:',await p.evaluate(()=>[...document.querySelectorAll('.tt2')].map(e=>e.textContent).join('|')));
await p.click('[data-tt="anl"]');await p.waitForTimeout(600);
console.log(await p.evaluate(()=>[...document.querySelectorAll('.anl,.anlv')].map(e=>e.textContent).join('\n')));
if(id==5)await p.screenshot({path:`/home/claude/pw/anl-${l}.png`});
for(const t of ['ev','spel','opst','stat','toto','stand']){const bt=await p.$(`[data-tt="${t}"]`);if(bt){await bt.click();await p.waitForTimeout(250)}}
await p.goto('https://scoreatlas.org/?hl='+l);await p.waitForTimeout(2000)}}
console.log('ERR',er);await b.close()})();
