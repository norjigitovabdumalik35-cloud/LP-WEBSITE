const { chromium } = require('playwright'), path = require('path'), assert = require('assert/strict');
(async()=>{
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for(const [width, online] of [[360, false],[1200, true]]) {
    const page = await browser.newPage({viewport:{width,height:850}, isMobile:width < 600, hasTouch:true, geolocation: {latitude:37.226,longitude:67.26}, permissions:['geolocation'], serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tiles=[];
    await page.route('**/*', async route=>{
      const u = new URL(route.request().url());
      if(u.host === 'tile.openstreetmap.org'){
        tiles.push(u.pathname);
        if(!online)return route.abort();
        return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f0f8ff" stroke="#379888"/><text x="60" y="99">'+u.pathname+'</text></svg>'});
      }
      if(u.host === 'photon.komoot.io'){
        if(!online)return route.abort();
        return route.fulfill({json:{features:[{properties:{name:'Alohida joy',city:'Termiz',street:'<script>hi</script>'},geometry:{coordinates:[67.255,37.232]}}]}});
      }
      if(u.host !=='localhost:5950')return route.abort();
      if(u.pathname==='/')return route.fulfill({contentType:'text/html', body:`<!DOCTYPE html><html lang="uz"><head><meta name="viewport" content="width=device-width,initial-scale=1"/><link rel="stylesheet" href="css/style.css"/><link rel="stylesheet" href="css/maps.css"/><link rel="stylesheet" href="css/portal.css"/></head><body>
        <form style="margin:12px auto;max-width:min(95%,620px)"><input name="address"></form>
        <script type="module">
          import {locationField} from './js/geo.js';
          import icons from './js/icons.js';
          document.querySelector('form').insertAdjacentHTML('beforeend',locationField((n,s)=>'<svg fill="none" width="'+s+'" height="'+s+'" stroke="currentColor" viewBox="0 0 24 24">'+icons[n]+'</svg>'));
        </script></body></html>`});
      if(!require('fs').existsSync(path.resolve(process.env.LP_DIR||'LP','.'+u.pathname)))return route.fulfill({status:404}); return route.fulfill({path:path.resolve(process.env.LP_DIR||'LP','.'+u.pathname)});
    });
    page.setDefaultTimeout(3900);
    await page.goto('http://localhost:5950/');
    const el=s=>page.locator(s), click=s=>el(s).click(), wait=ms=>page.waitForTimeout(ms), get=s=>el(s).inputValue();
    await page.context().setOffline(true);
    await wait(180);
    await page.context().setOffline(false);
    await wait(180);
    assert.equal(tiles.length, 0);
    await click('summary');
    await wait(280);
    const point=()=>get('input[name=point]'), address=()=>get('[name=address]');
    assert.ok(tiles.length>0 && tiles.length<30);
    assert.equal(await el('.geo-offline').isVisible(),!online);
    await el('.pick').tap();
    await wait(550);
    const pt=await point();
    console.log({width,online,pt,tiles:tiles.length,address:await address(),note:await el('.geo-note').innerText()});
    assert.ok(pt);
    assert.equal(!!await address(),online);
    const box = await el('.pick').boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width/2+42,box.y+box.height/2+33,{steps:8});
    await page.mouse.up();
    assert.equal(await point(),pt);
    await click('[data-geo=in]');
    await click('[data-geo=out]');
    await el('.geo-query').fill('Istiqlol');
    await el('.geo-query').press('Enter');
    await wait(180);

    await el('.geo-results button').last().click();
    assert.equal(await point(),'961.5,702.2');
    assert.ok((await address()).includes('Istiqlol'));
    await click('[data-geo=clear]');
    assert.equal(await point(),'');
    assert.equal(await address(),'');
    await el('[name=address]').fill('Tahrirlangan manzil');
    await el('.geo-query').fill('37.23, 67.27');
    await click('[data-geo=search]');
    await wait(620);
    assert.equal(await el('.coords').innerText(),'37.230000, 67.270000');
    assert.equal(await address(),'Tahrirlangan manzil');
    if(online){
      await click('[data-geo=apply]');
      assert.ok((await address()).includes('<script>'));
    }
    await click('[data-geo=gps]');
    await wait(160);
    assert.equal(await el('.coords').innerText(),'37.226000, 67.260000');
    await click('[data-geo=confirm]');
    assert.ok(await el('.pick').isHidden());
    assert.ok(await point());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS');
  }
} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

