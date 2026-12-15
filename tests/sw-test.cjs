// Run from app root: node tests/sw-test.cjs
// Isolated Chromium profile, real service-worker and CacheStorage APIs, static files
// delivered through Playwright's local HTTP request interception. No external calls.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const app = path.resolve(process.env.LP_DIR || (fs.existsSync('LP/index.html') ? 'LP' : '.'));
const base = 'http://localhost:5380/lp/';
const types = {js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',
  json:'application/json',webmanifest:'application/manifest+json',png:'image/png',webp:'image/webp',woff:'font/woff'};
const errors = [];
let browser;
async function run(){
  browser=await chromium.launch({channel:process.env.LP_CHROME||'chrome',headless:true});
  const context=await browser.newContext({serviceWorkers:'allow',locale:'uz-UZ',timezoneId:'Asia/Tashkent'});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  const assets=[];
  let offline=false;
  await context.route('**/*',async route=>{
    const req=route.request();
    const url=new URL(req.url());
    if(offline||!url.href.startsWith(base))return route.abort('internetdisconnected');
    if(url.pathname==='/lp/check.html')return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><title>Install</title>'});
    if(url.search==='?test=server-error')return route.fulfill({status:503,body:'Service unavailable'});
    if(url.search==='?test=private')return route.fulfill({contentType:'text/plain',body:'uncached private test'});
    const relative=decodeURIComponent(url.pathname.slice(4)) || 'index.html';
    const file=path.resolve(app,relative);
    if(!file.startsWith(app+path.sep)||!fs.existsSync(file)){
      errors.push('Missing '+url.pathname);
      return route.fulfill({status:404,body:'Missing'});
    }
    if(req.serviceWorker())assets.push(relative);
    return route.fulfill({path:file,contentType:types[file.split('.').pop()]||'application/octet-stream'});
  });
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.goto(base+'check.html');
  await page.evaluate(async base=>{
    await caches.open('lp-med-akson:'+base+':old');
    await caches.open('lp-med-akson:'+base+'sibling/:keep');
    await caches.open('unrelated-test');
  },base);
  await page.goto(base+'?qr=1');
  await page.waitForSelector('#content[data-page=list]');
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
  const details=await page.evaluate(async base=>{
    const reg=await navigator.serviceWorker.ready;
    const cachesHere=await caches.keys();
    const id=cachesHere.find(n=>n.startsWith('lp-med-akson:'+base+':'));
    const cache=await caches.open(id);
    const files=(await cache.keys()).map(r=>r.url);
    const original=await (await cache.match(base+'index.html')).text();
    const privateBody=await (await fetch(base+'?test=private')).text();
    const notOverwritten=(await (await cache.match(base+'index.html')).text())===original;
    const fallback=await (await fetch(base+'?test=server-error')).text();
    return {scope:reg.scope,cachesHere,files,privateBody,notOverwritten,serverFallback:fallback===original};
  },base);
  assert.equal(details.scope,base);
  assert.ok(!details.cachesHere.includes('lp-med-akson:'+base+':old'));
  assert.ok(details.cachesHere.includes('lp-med-akson:'+base+'sibling/:keep'));
  assert.ok(details.cachesHere.includes('unrelated-test'));
  assert.equal(details.privateBody,'uncached private test');
  assert.ok(details.notOverwritten && details.serverFallback);
  assert.ok(details.files.every(f=>f.startsWith(base)&&!f.includes('?')&&!f.includes('/database/')));
  const required=['index.html','app.webmanifest','assets/maps/termez.svg','assets/maps/roads.json',
    ...fs.readdirSync(path.join(app,'js')).filter(f=>f.endsWith('.js')).map(f=>'js/'+f),
    ...fs.readdirSync(path.join(app,'css')).filter(f=>f.endsWith('.css')).map(f=>'css/'+f)];
  for(const file of required)assert.ok(details.files.includes(base+file),'Offline cache missing '+file);
  console.log('PASS real worker installed under subpath, '+details.files.length+' cached assets, scoped cleanup, uncached query and 503 fallback');
  offline=true;
  await context.setOffline(true);
  await page.reload({waitUntil:'load'});
  await page.waitForSelector('#content[data-page=list]');
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  await page.waitForSelector('#connection:visible');
  const click=async sel=>page.locator(sel+':visible').first().click();
  await click('[data-qr]');
  await page.waitForSelector('#qrCanvas');
  await click('#closeModal');
  await click('[data-view=map]');
  await page.waitForSelector('.geo-offline:visible');
  await page.waitForFunction(()=>document.querySelector('.geo-local')?.naturalWidth>0);
  await click('[data-role=operator]');
  await click('[data-view=trips]');
  await page.waitForSelector('#saveTrip');
  await click('[data-view=docs]');
  const [pdf]=await Promise.all([page.waitForEvent('download'),click('[data-pk=pdf]')]);
  assert.equal(fs.readFileSync(await pdf.path()).subarray(0,5).toString(),'%PDF-');
  await page.goto(base+'?app=1');
  await page.waitForSelector('#content[data-page=list]');
  assert.deepEqual(errors,[]);
  console.log('PASS offline QR reload and app launch, QR canvas, local map, route calculation, PDF download, no JS or console errors');
}
run().catch(err=>{
  console.error(err.stack,errors);
  process.exitCode=1;
}).finally(()=>browser?.close());
