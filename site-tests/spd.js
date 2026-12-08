const {chromium}=require('/opt/npm-tools/node_modules/playwright');const fs=require('fs');const html=fs.readFileSync(process.argv[2],'utf8');const ts=Math.floor(Date.now()/1000)-4*3600;
const ev=[{time:{elapsed:12},team:{id:1},player:{name:'Goal Man'},assist:{},type:'Goal',detail:'Normal Goal'}];
const fx=(id,h,a)=>({fixture:{id,date:new Date(ts*1000).toISOString(),timestamp:ts,status:{short:'FT',elapsed:90},venue:{name:'V',city:'C'},referee:'R'},league:{id:206,name:'Türkiye Kupası',country:'Turkey',logo:'',season:2026,round:'R'},teams:{home:{id:h,name:'T'+h},away:{id:a,name:'T'+a}},goals:{home:1,away:0},score:{halftime:{home:1,away:0}},events:ev,lineups:[],statistics:[],players:[]});
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const p=await b.newPage({viewport:{width:390,height:844}});await p.addInitScript(()=>{try{localStorage.setItem('sahl1','1');localStorage.setItem('sawel1','1')}catch(e){}});const er=[];p.on('pageerror',e=>er.push(e.message));
const list=[];for(let i=1;i<=8;i++)list.push(fx(i,i*10,i*10+1));
await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname=='scoreatlas.org')return r.fulfill({body:html,contentType:'text/html'});if(u.hostname!='api.scoreatlas.org')return r.fulfill({body:''});let resp=[];
if(u.pathname=='/fixtures'&&u.searchParams.get('date'))resp=list;else{await new Promise(z=>setTimeout(z,1200));if(u.pathname=='/fixtures'&&u.searchParams.get('id'))resp=[list[+u.searchParams.get('id')-1]];}
return r.fulfill({body:JSON.stringify({errors:[],response:resp}),contentType:'application/json',headers:{'access-control-allow-origin':'*'}})});
await p.goto('https://scoreatlas.org/?hl=tr');await p.waitForTimeout(3000);
for(const id of [1,2,3]){await p.click(`[data-id="${id}"]`);await p.waitForTimeout(400);await p.click('.navb').catch(()=>{});await p.waitForTimeout(200)}
const t0=Date.now();await p.click('[data-id="5"]');
await p.waitForFunction(()=>document.getElementById('sh').textContent.includes('Goal Man'),null,{timeout:30000}).catch(()=>{});
console.log('ms tot tijdlijn:',Date.now()-t0,'ERR',er);await b.close()})();
