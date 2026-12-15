// Run from the project root with Node.js, Playwright and Chrome installed:
//   node tests/qa.cjs           full guest, account, dispatch, financial and PDF lifecycle
//   node tests/qa.cjs --mobile  same with mobile metrics, touch and mobile navigation
//   node tests/qa.cjs --store   store validation, state transitions, password change
//   node tests/qa.cjs --cloud-mock  REST adapter contract using synthetic responses only
//   node tests/qa.cjs --qr      decode QR raster and check destination
//   node tests/qa.cjs --smoke   guest pages and navigation only
//   node tests/qa.cjs --legacy  requires original v2 folder LP-MED-AKSON-v2 beside this file
// Set LP_DIR to the app directory when running outside the project root.
// Loads project files directly into a fresh isolated Chrome profile. All outbound requests
// are blocked, including map tiles. The checks exercise only browser-local storage.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
const root = path.resolve(process.env.LP_DIR || (fs.existsSync('LP/index.html') ? 'LP' : '.'));
const base = 'http://localhost:5380';
const mobile = argv.includes('--mobile');
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml',
  json: 'application/json', png: 'image/png', woff: 'font/woff', webmanifest: 'application/manifest+json', webp: 'image/webp' };
const sample = {
  name: 'Namuna MChJ', person: 'O‘g‘iloy Jo‘rayeva', address: 'Termiz shahri, Istiqlol ko‘chasi, 19',
  phone: '+998 90 000 00 01', email: 'lp-test@example.invalid', password: require('node:crypto').randomBytes(16).toString('hex')
};
const today = (n=0) => new Date(Date.now()+5*3600000+n*86400000).toISOString().slice(0,10);
const ok = (...a) => console.log('PASS', ...a);
const errors = [];
let chrome, page;
const $ = sel => page.locator(sel).first();
const click = s => $(s).click();
const wait = s => $(s).waitFor({state:'visible'});
const fill = (parent, name, val) => $(parent+' [name="'+name+'"]').fill(val);
const input = (parent, name) => $(parent+' [name="'+name+'"]').inputValue();
const submit = parent => click(parent+' [type=submit]');
const close = async () => { await click('#closeModal'); await $('#dialog').waitFor({state:'hidden'}); };
const text = async s => (await $(s).innerText()).replace(/[\s\u202f\u00a0]+/g,' ');
const stored = async () => page.evaluate(async() => (await import('./js/store.js')).request('/pickups').then(x=>x.rows));
const row = async id => (await stored()).find(r=>r.id === id);
const user = async () => page.evaluate(async() => (await import('./js/store.js')).request('/auth/session').then(x=>x.user));
const menu = async sel=>{
  if(!await $(sel+':visible').isVisible())await click('[data-menu]:visible');
  await click(sel+':visible');
};
async function layout(name) {
  const gaps=await page.evaluate(()=>[document.documentElement,document.querySelector('#dialog[open]')].filter(Boolean)
    .map(el=>el.scrollWidth-el.clientWidth));
  assert.ok(gaps.every(x=>x<=1), name+' horizontal overflow: '+gaps);
}
const accountButton = async()=>{
  if(await $('#logout').isVisible())await click('#logout');
  else await menu('[data-end]');
};
const go = async name => {
  await menu('[data-view="'+name+'"]');
  await wait('#content[data-page="'+name+'"]');
  await layout(name);
};
const role = async name => {
  await click('[data-role="'+name+'"]:visible');
  await wait('[data-role="'+name+'"][aria-pressed=true]:visible');
  assert.equal((await user()).role,name);
};
const open = async id => {await click('[data-pk=detail][data-id="'+id+'"]');await wait('#pk-detail');};
const action = s => click('#pk-detail [data-pk="'+s+'"]');
const finishAction = async () => {await submit('#pk-editor');await wait('#pk-detail');};
async function boot(legacy=false) {
  const ctx=await chrome.newContext({acceptDownloads:true,serviceWorkers:'block',
    viewport:mobile ? {width:390,height:844} : {width:1440,height:960},isMobile:mobile,hasTouch:mobile,
    locale:'uz-UZ', timezoneId:'Asia/Tashkent'});
  let folder = legacy ? path.join(__dirname,'LP-MED-AKSON-v2') : root;
  await ctx.route('**/*', async route=>{
    const u=new URL(route.request().url());
    if (u.origin!==base) return route.abort('internetdisconnected');
    const file=path.resolve(folder,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
    if (!file.startsWith(folder+path.sep) || !fs.existsSync(file)) {
      errors.push('Missing local file '+u.pathname);return route.fulfill({status:404});
    }
    return route.fulfill({path:file,contentType:mime[file.split('.').pop()]||'application/octet-stream'});
  });
  page=await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>{errors.push(e.stack||e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error' && !(m.location().url||'').startsWith('https://'))errors.push(m.text());});
  await page.goto(base+'/?source=qr');
  await wait('#content[data-page=list]');
  assert.equal(await $('#loginForm').count(),0);
  return ()=>{folder=root;};
}
async function smoke(){
  const list=await stored();
  assert.ok(list.length>0);
  assert.equal(await $('#mobileNav').isVisible(),mobile);
  assert.equal(await $('.sidebar').isVisible(),!mobile);
  await layout('initial dashboard');
  await go('docs');
  await wait('[data-pk=pdf]');
  await go('stats');
  await wait('#pk-rate');
  await go('messages');
  await wait('#pk-search');
  await go('list');
  await menu('[data-sample]');
  await wait('.pk-empty');
  await menu('[data-sample]');
  await wait('[data-pk=detail]');
  assert.equal((await stored()).length,list.length);
  ok('QR destination, guest dashboard, documents, stats and messages');
}
// Read the actual canvas, without using the app's encoder. A short localhost URL fits
// a single Reed-Solomon block (QR v2-M or v3-M). This tests clean digital output only.
async function qr(){
  await menu('[data-qr]');await wait('#qrCanvas');
  await layout('QR');
  const matrix=await $('#qrCanvas').evaluate(c=>{
    const g=c.getContext('2d'),n=c.width/8-8;
    return Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>
      +(g.getImageData(x*8+36,y*8+36,1,1).data[0]<128)));
  });
  const n=matrix.length;
  assert.ok(n===25 || n===29);
  let fmt=0;
  for(let i=0;i<15;i++)fmt|=matrix[i<6?i:i<8?i+1:n-15+i][8]<<i;
  fmt^=0x5412;
  const mask=fmt>>>10;
  assert.ok(mask<8,'Expected level M');
  for(let i=14;i>=10;i--)if((fmt>>>i)&1)fmt^=0x537<<(i-10);
  assert.equal(fmt,0,'QR format BCH error');
  const bits=[];
  let upwards=true;
  for(let right=n-1;right>0;right-=2){
    if(right===6)right--;
    for(let i=0;i<n;i++){
      const y=upwards?n-1-i:i;
      for(const x of [right,right-1]){
        if(y===6||x===6||(x<9&&y<9)||(x>=n-8&&y<9)||(y>=n-8&&x<9)||
          (Math.abs(x-n+7)<=2&&Math.abs(y-n+7)<=2))continue;
        const m=x*y;
        const z=[(x+y)%2,y%2,x%3,(x+y)%3,(Math.floor(y/2)+Math.floor(x/3))%2,
          m%2+m%3,(m%2+m%3)%2,((x+y)%2+m%3)%2][mask];
        bits.push(matrix[y][x]^Number(z===0));
      }
    }
    upwards=!upwards;
  }
  const byte=(i,len=8)=>parseInt(bits.slice(i,i+len).join(''),2);
  const code=Array.from({length:Math.floor(bits.length/8)},(_,i)=>byte(i*8));
  function times(a,b){
    let result=0;
    while(b){if(b&1)result^=a;a=(a<<1)^((a&128)?0x11d:0);b>>=1;}
    return result;
  }
  for(let j=0,root=1;j<(n===25?16:26);j++,root=times(root,2))
    assert.equal(code.reduce((r,c)=>times(r,root)^c,0),0,'QR parity');
  assert.equal(byte(0,4),4,'Byte mode');
  const link=Buffer.from(Array.from({length:byte(4)},(_,i)=>byte(12+i*8))).toString('utf8');
  assert.equal(link,base+'/?qr=1');
  const png=await download('#qrSave');
  assert.equal(png.toString('ascii',1,4),'PNG');
  await $('#qrUrl').fill('not a URL');
  assert.ok(await $('#qrSave').isDisabled());
  await page.goto(link);await wait('#content[data-page=list]');
  assert.ok((await user()).guest);
  ok('Decoded QR pixels, verified format and parity, PNG export, invalid URL, and direct guest entry');
}
async function legacyTest(){
  const upgrade=await boot(true);
  const legacy=await page.evaluate(async profile=>{
    const {request}=await import('./js/store.js');
    await request('/auth/register',{method:'POST',body:profile});
    const d=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
    const {row}=await request('/pickups',{method:'POST',body:{type:2,unit:'kg',q:12.3,pu:true,slot:'09:00–12:00',
      d,address:profile.address,xy:[1234,567],note:'v2 → v3'}});
    return row;
  },sample);
  upgrade();
  await page.reload();
  await wait('#content[data-page=list]');
  assert.equal((await user()).email,sample.email);
  const result=await row(legacy.id);
  for(const k of ['company','id','profile','q','note','status','log'])assert.deepEqual(result[k],legacy[k],k);
  ok('v2 authenticated session and non-demo pickup preserved');
  await page.context().close();
}
async function storeTest(){
  const results=await page.evaluate(async profile=>{
    const {request}=await import('./js/store.js');
    const send=(url,body,method='POST')=>request(url,{method,body});
    const role=role=>send('/auth/switch-role',{role});
    const negatives=[];
    async function reject(name,request){
      try{await request();}catch(e){if(e.status>=400 && e.status<500) {negatives.push(name);return;}throw e;}
      throw Error('Should reject '+name);
    }
    const {user}=await send('/auth/register',profile);
    const d=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
    const body={type:2,unit:'kg',q:17.52,pu:true,d,slot:'09:00–12:00',address:profile.address,xy:[1700,500],note:'a'};
    await reject('duplicate email',()=>send('/auth/register',profile));
    for (const [label,fields] of Object.entries({
      'invalid date':{d:'2020-02-30'},'bad coordinates':{xy:[100,-1]},'unknown material':{type:6},
      'negative mass':{q:-1},'fractional sacks':{unit:'qop',q:1.1},'empty address':{address:'  '},
      'invalid time window':{slot:'bad'},'too many decimals':{q:0.1234},'missing units':{unit:''}
    }))await reject(label,()=>send('/pickups',{...body,...fields}));
    await reject('company dispatch planning',()=>send('/trips/plan',{d,capacity:1000}));
    const {row}=await send('/pickups',{...body,unit:'qop',q:2,pu:false});
    const act=(action,fields={})=>send('/pickups/'+row.id+'/action',{action,...fields});
    await reject('premature agreement',()=>act('agree'));
    await reject('company proposal',()=>act('propose',{d,from:'09:00',to:'11:00',text:''}));
    await reject('stale revision',()=>act('message',{revision:'stale',text:'test'}));
    await role('operator');
    await reject('operator pickup creation',()=>send('/pickups',body));
    await reject('unknown PU',()=>act('propose',{d,from:'09:00',to:'11:00',text:''}));
    await act('clarify',{text:'PU?'});
    const again=await role('company');
    if (again.user.id!==user.id)throw Error('company account lost');
    await act('reply',{verified:true,text:'Ha.'});
    await role('operator');
    await act('weigh',{weight:55});
    await reject('reversed time',()=>act('propose',{d,from:'12:00',to:'10:00',text:''}));
    await act('propose',{d,from:'10:00',to:'12:00',text:''});
    await role('company');
    await act('reschedule',{slot:'14:00–17:00',d});
    const {row:cancelled}=await act('cancel',{text:'Sinov tugadi.'});
    await reject('modify closed pickup',()=>act('message',{text:'no'}));
    await send('/auth/password',{current:profile.password,password:profile.password+'x'},'PATCH');
    await send('/auth/logout',{});
    await reject('old password',()=>send('/auth/login',profile));
    await send('/auth/login',{...profile,password:profile.password+'x'});
    return {negatives,cancelled};
  },sample);
  assert.equal(results.cancelled.status,'cancelled');assert.equal(results.cancelled.weight,55);
  assert.equal(results.cancelled.pu,true);
  ok(results.negatives.length+' invalid operations rejected, clarification, sacks, reschedule, cancellation and password change');
}
async function mockCloud(){
  // Isolated browser context. This does not test PostgreSQL, RLS or real server connectivity.
  const result=await page.evaluate(async data=>{
    const {CONFIG}=await import('./js/config.js');
    const {request}=await import('./js/store.js');
    const {password,...profile}=data;
    const company={...profile,id:77,role:'company'};
    const endpoint='https://example.invalid';
    Object.assign(CONFIG,{SUPABASE_URL:endpoint,SUPABASE_ANON_KEY:'test-public'});
    const send=(url,body)=>request(url,{method:'POST',body});
    const record=[];
    let pending, token;
    window.fetch=async(url,options)=>{
      const {pathname,search,origin}=new URL(url);
      if(origin!==endpoint || options.headers.apikey!=='test-public')throw Error('Unexpected request');
      const body=options.body?JSON.parse(options.body):{};
      const reply=object=>new Response(JSON.stringify(object),{status:200});
      record.push(pathname+search);
      if(pathname==='/auth/v1/signup'){
        if(body.data.lp.address!==data.address||body.email!==data.email||body.password!==password)throw Error('Bad signup payload');
        token='sample-new';
        return reply({access_token:token,refresh_token:'sample-refresh',expires_in:15});
      }
      if(pathname==='/auth/v1/token' && search==='?grant_type=refresh_token' && body.refresh_token==='sample-refresh'){
        token='sample-updated';
        return reply({access_token:token,refresh_token:'sample-refreshed',expires_in:3600});
      }
      if(options.headers.Authorization!=='Bearer '+token)throw Error('Missing signed-in session');
      if(pathname==='/rest/v1/rpc/lp_profile')return reply(company);
      if(pathname==='/rest/v1/users')return reply([company]);
      if(pathname==='/rest/v1/rpc/lp_commit' && body.kind==='create'){
        const p=body.payload;
        pending={...p,id:44,company_name:p.name,contact_name:p.person,user_id:company.id,
          created_at:new Date().toISOString(),status:'waiting'};
        return reply(pending.id);
      }
      if(pathname==='/rest/v1/pickups')return reply(pending?[pending]:[]);
      if(['/rest/v1/pickup_messages','/rest/v1/receipts'].includes(pathname))return reply([]);
      if(pathname==='/auth/v1/logout')return new Response(null,{status:204});
      throw Error('Unexpected mock route: '+pathname);
    };
    const first=await request('/auth/session');
    if(!first.user.guest||record.length)throw Error('Guest startup made a remote request');
    await send('/auth/register',data);
    const {user}=await request('/auth/session');
    const denied=await send('/auth/switch-role',{role:'operator'}).then(()=>0,e=>e.status);
    const d=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
    const {row}=await send('/pickups',{type:0,q:1.25,unit:'kg',pu:true,d,slot:'09:00–12:00',
      address:data.address,xy:[800,500],note:''});
    const {rows}=await request('/pickups');
    const saved=rows.find(item=>item.id===row.id);
    if(!saved || saved.q!==row.q || saved.unit!==row.unit)throw Error('Saved values do not match the create receipt');
    await send('/auth/logout',{});
    const last=await request('/auth/session');
    return {user,row:saved,denied,record,guest:last.user.guest};
  },sample);
  assert.ok(result.user.cloud && result.guest);
  assert.equal(result.denied,403);
  assert.ok(result.record.includes('/auth/v1/token?grant_type=refresh_token'));
  assert.ok(result.record.includes('/auth/v1/logout?scope=local'));
  assert.equal(result.row.q,1.25);assert.deepEqual(result.row.profile.xy,[800,500]);
  ok('Mock-only REST adapter: isolated guest, cloud signup, refresh, role restriction, create/read, logout');
}
async function wizard() {
  const w='#lp-wizard', next=()=>submit(w);
  const first=await stored();
  assert.ok((await user()).guest);
  await click('[data-pk=new]:visible');await wait(w);
  await layout('wizard');
  if(mobile)assert.ok((await $('#dialog').boundingBox()).height>=page.viewportSize().height*.98);
  await next();
  assert.ok(await $(w+' [name=q]').isVisible(),'Empty wizard cannot advance');
  await $(w+' [name=type]').selectOption('0');
  await $(w+' [name=pu]').selectOption('yes');
  await fill(w,'q','125,5');
  await $(w+' [name=unit]').selectOption('kg');
  await $(w+' [name=image]').setInputFiles(path.join(root,'assets/images/logo.png'));
  if(await $(w+' [name=note]').isVisible())await fill(w,'note','2-darvoza');
  await next();
  await wait(w+' [name=address]');
  await fill(w,'d',today(2));
  await fill(w,'address',sample.address);
  await page.context().setOffline(true);
  await click('.locator summary');
  await wait('.locator .geo-offline');
  await click('.locator [data-geo=in]');
  await click('.locator [data-geo=out]');
  await $('.locator .geo-query').fill('Istiqlol');
  await click('.locator [data-geo=search]');
  await click('.locator .geo-results button');
  assert.ok(await input(w,'point'));
  await $('.locator .geo-query').fill('37.23, 67.27');
  await click('.locator [data-geo=search]');
  await layout('map picker');
  assert.match(await text('.locator .coords'),/37\.23.*67\.27/);
  await wait('.locator .pick');
  const bounds=await $('.locator .pick').boundingBox();
  await $('.locator .pick').click({position:{x:bounds.width*.47,y:bounds.height*.44}});
  await click('.locator [data-geo=confirm]');
  const point=(await input(w,'point')).split(',').map(Number);
  assert.ok(point.length===2 && point[0]>0 && point[0]<2000 && point[1]>0 && point[1]<1050);
  const address=await input(w,'address');assert.ok(address.length>2);
  await click('[data-save-draft]');
  await $('#dialog').waitFor({state:'hidden'});
  assert.equal((await stored()).length,first.length);
  await page.context().setOffline(false);
  await page.reload(); await click('[data-pk=new]:visible');
  await wait(w+' [name=address]');
  assert.equal(await input(w,'address'),address);
  assert.deepEqual((await input(w,'point')).split(',').map(Number),point);
  await next();
  for(const n of ['name','person','phone'])await fill(w,n,sample[n]);
  await next();
  const summary=await text(w);
  await layout('review');
  assert.ok(summary.includes(sample.name)&&summary.includes(address)&&summary.includes('125'));
  await next();
  await click('.wz-success [data-finish]');
  const list=await stored();assert.equal(list.length,first.length+1);
  const created=list.find(r=>!first.some(x=>x.id===r.id));
  assert.equal(created.status,'waiting');assert.ok(!created.demo);
  assert.equal(created.profile.address,address);
  assert.deepEqual(created.profile.xy,point);
  assert.equal(created.q,125.5);assert.equal(created.d,today(2));
  assert.equal(created.profile.person,sample.person);
  assert.ok(created.hasPhoto);
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.includes('pickup:draft')).length),0);
  await page.reload();await wait('[data-pk=detail][data-id="'+created.id+'"]');
  assert.deepEqual((await row(created.id)).profile.xy,point);
  ok('Guest wizard validation, image, offline map zoom & pin, save draft, reload, review, submission and persistence');
  return created.id;
}
async function auth(id) {
  await go('profile');
  await click('[data-auth-open=signup]:visible');
  const f='#loginForm';
  for(const k of Object.keys(sample))await fill(f,k,sample[k]);
  await fill(f,'repeat',sample.password+'x');
  await submit(f);
  await wait(f+' .validation');
  await fill(f,'repeat',sample.password);
  await submit(f);
  await wait('#content[data-page=list]');
  assert.equal((await user()).email,sample.email);
  assert.ok(await row(id),'Guest pickup must follow the new account');
  assert.ok((await stored()).every(r=>!r.demo));
  await page.reload();await wait('#content[data-page=list]');
  assert.equal((await user()).person,sample.person);
  await accountButton();
  await page.waitForFunction(async()=>!!(await (await import('./js/store.js')).request('/auth/session')).user?.guest);
  assert.ok(!(await row(id)),'Logout must remove account pickups from the guest view');
  await accountButton();
  await wait(f);
  await fill(f,'email',sample.email);
  await fill(f,'password','not-the-right-value');
  await submit(f);await wait(f+' .validation');
  await fill(f,'password',sample.password);
  await submit(f);await wait('#content[data-page=list]');
  assert.equal((await user()).email,sample.email);assert.ok(await row(id));
  ok('Signup mismatch, guest data migration, reload, logout, bad and valid logins');
}
async function schedule(id){
  await role('operator');
  await go('messages');
  await click('[data-pk=filter][data-id=new]');
  await $('#pk-search').fill('LP-'+id);
  await open(id);
  assert.equal((await row(id)).oNew,false);
  await action('message');
  await fill('#pk-editor','text','Namuna xabari 9012');
  await finishAction();
  await action('propose');
  await fill('#pk-editor','from','09:00');
  await fill('#pk-editor','to','09:00');
  await submit('#pk-editor');
  await wait('#pk-editor .pk-error');
  assert.equal((await row(id)).status,'waiting');
  await fill('#pk-editor','to','11:00');
  await finishAction();await close();
  assert.equal((await row(id)).status,'proposed');
  await role('company');
  assert.equal((await user()).email,sample.email);
  assert.equal((await row(id)).cNew,true);
  await go('messages');
  await click('[data-pk=filter][data-id=new]');
  await $('#pk-search').fill('Namuna xabari 9012');
  await open(id);
  assert.equal((await row(id)).cNew,false);
  await action('agree');
  await wait('#pk-detail .agreed');await close();
  assert.equal((await row(id)).status,'agreed');
  ok('Operator, unread filter, read state, message text search, invalid/valid proposal and approval');
}
async function dispatch(id) {
  await role('operator');await go('map');
  await wait('[data-stop="'+id+'"]');
  await go('trips');await wait('#saveTrip');
  await fill('#planForm','d',today(2));await submit('#planForm');
  await wait('[data-stop="'+id+'"]');
  await click('#saveTrip');await click('#routes [data-history]');
  await click('.tripLog summary');assert.ok((await text('.tripLog')).includes('LP-'+id));
  await close();await go('list');
  ok('Georeferenced active pickup, trip calculation, save and history');
}
async function complete(id){
  await open(id);await action('complete');
  const f='#pk-editor';
  await fill(f,'actual','125,25');
  await fill(f,'price','2000');await fill(f,'extra','1000');
  await click('[data-add-item]');
  await fill(f,'itemName','Qadoq');await fill(f,'itemQty','2');
  await $(f+' [name=itemUnit]').selectOption('dona');
  await fill(f,'itemPrice','3500');
  await $(f+' [name=estimated]').check();
  assert.match(await text('.lp-costs output'),/Taxminiy.*258 500/);
  await $(f+' [name=estimated]').uncheck();
  assert.match(await text('.lp-costs output'),/258 500/);
  await $(f+' [name=delivered]').check();
  await finishAction();await close();
  const done=await row(id);
  assert.equal(done.actual,125.25);assert.equal(done.status,'done');assert.equal(done.costs.items.length,1);
  assert.ok(done.receiptNumber);
  await role('company');
  assert.deepEqual((await row(id)).costs,done.costs);
  ok('Completion, actual kg, additional materials, extra costs, estimated switch and exact total');
}
async function stats(){
  await go('stats');await wait('#pk-rate');
  assert.match(await text('#content'),/258 500/);
  await $('#pk-rate').fill('1000000');
  assert.match(await text('#content'),/125 250/);
  await $('#fromDay').fill(today(-4));
  await $('#toDay').fill(today(-2));
  await click('#setRange');
  assert.doesNotMatch(await text('#content'),/258 500/);
  await $('#fromDay').fill(today());
  await $('#toDay').fill(today());
  await click('#setRange');
  assert.match(await text('#content'),/258 500/);
  ok('Financial totals, savings calculation and date range');
}
async function download(sel){
  const [download]=await Promise.all([page.waitForEvent('download'),click(sel)]);
  return fs.readFileSync(await download.path());
}
async function docs(id){
  await go('docs');
  await $('#pk-search').fill('LP-'+id);
  const csv=(await download('[data-pk=csv]')).toString('utf8');
  assert.ok(csv.includes(sample.name) && csv.includes('258500'));
  await click('[data-pk=receipt][data-id="'+id+'"]');
  assert.match(await text('#modalBody'),/258 500/);
  await layout('receipt');
  const pdf=await download('#modalBody [data-pk=pdf]');
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  const content=pdf.toString('latin1');
  assert.match(content,/\/ToUnicode/);assert.match(content,/%%EOF/);
  const [preview]=await Promise.all([page.context().waitForEvent('page'),click('#modalBody [data-pk=print]')]);
  await preview.waitForURL(/^(blob:|chrome-extension:)/,{waitUntil:'commit',timeout:5000});
  await preview.close();await close();
  ok('CSV, itemized receipt, PDF with Unicode character map ('+pdf.length+' bytes), print preview window');
}
async function run(){
  chrome=await chromium.launch({channel:process.env.LP_CHROME||'chrome',headless:true});
  if(argv.includes('--legacy'))await legacyTest();
  else{
    await boot();
    if(argv.includes('--store'))await storeTest();
    else if(argv.includes('--cloud-mock'))await mockCloud();
    else if(argv.includes('--qr'))await qr();
    else if(argv.includes('--smoke'))await smoke();
    else {
      await smoke();await qr();
      const id=await wizard();
      await auth(id);await schedule(id);await dispatch(id);await complete(id);await stats();await docs(id);
    }
  }
  assert.deepEqual(errors,[]);
  ok('No local asset, console or uncaught JS errors ('+(mobile?'mobile':'desktop')+')');
}
run().catch(async err=>{
  process.exitCode=1;
  console.error(err.stack,errors);
  if(page&&!page.isClosed()) console.error(await page.evaluate(()=>(document.querySelector('dialog[open]')||document.body).innerText.slice(-1400)).catch(()=>null));
}).finally(()=>chrome?.close());
