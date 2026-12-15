// Desktop, mobile and intermediate width regression checks. Use a fresh browser profile.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(process.env.LP_DIR || (fs.existsSync('LP/index.html')?'LP':'.'));
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
let total=0;
try{
  const page=await browser.newPage({viewport:{width:1280,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7500);
  await page.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.host!=='localhost:5380')return r.abort();
    const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.fulfill({status:404});
    await r.fulfill({path:file});
  });
  await page.goto('http://localhost:5380/');
  await page.waitForSelector('.records');
  await page.evaluate(()=>document.fonts.ready);
  const widths=[320,360,390,430,540,700,768,910,912,1024,1280,1440,1920];
  async function sweep(name){
    for(const w of widths){
      await page.setViewportSize({width:w,height:w<700?740:890});
      const overflow=await page.evaluate(async()=>{
        await new Promise(requestAnimationFrame);
        const d=document.documentElement;
        const excess=Array.from(document.querySelectorAll('button:not(.mark),.metric,.pk-header,.roleSwitch,.sectionTitle,.pk-tools,.sideLabel,.place,.profileCols,.pk-report,.pk-actions')).filter(x=>x.getClientRects().length && x.scrollWidth-x.clientWidth>3).map(x=>[x.className,x.textContent.trim().slice(0,20),x.scrollWidth,x.clientWidth]);
        if(d.scrollWidth>d.clientWidth+1)excess.unshift(['document',d.scrollWidth,d.clientWidth]);
        return excess;
      });
      if(overflow.length) errors.push([name,w,overflow]);
      total++;
    }
  }
  for(const key of ['list','map','stats','docs','messages','profile']){
    await page.evaluate(k=>location.hash=k,key);
    await page.waitForSelector('#content[data-page="'+key+'"]');
    await sweep(key);
  }
  await page.locator('#contactForm [name=name]').fill('Sinov korxonasi');
  await page.locator('#contactForm [name=person]').fill('Sinov xodimi');
  await page.locator('#contactForm [name=phone]').fill('+998 90 000 00 01');
  await page.locator('#contactForm [name=address]').fill('Termiz sh., namuna');
  await page.click('#contactForm button[type=submit]');
  await page.waitForFunction(()=>document.querySelector('#toast')?.textContent==='Profil saqlandi.');
  await page.selectOption('#lead','15');
  await page.waitForFunction(()=>document.querySelector('#toast').textContent==='Eslatma vaqti saqlandi.');
  await page.reload();await page.waitForSelector('#lead');
  assert.equal(await page.inputValue('#lead'),'15');
  assert.equal(await page.inputValue('#contactForm [name=name]'),'Sinov korxonasi');
  await page.click('[data-role=operator]');
  await page.waitForSelector('[data-view=trips]');
  for(const key of ['trips','list']){
    await page.evaluate(k=>location.hash=k,key);
    await page.waitForSelector('#content[data-page="'+key+'"]');
    await sweep(key);
  }
  await page.click('[data-role=company]');
  await page.waitForSelector('[data-pk=new]');
  await page.click('#logout');await page.waitForSelector('#loginForm');await sweep('login');
  await page.click('[data-auth]');await sweep('signup');
  if(errors.length)throw Error(JSON.stringify(errors));
  console.log('PASS '+total+' viewport and navigation checks, profile and reminder persistence.');
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});