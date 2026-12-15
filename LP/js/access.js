import QRCode from './qr-lib.js';
import { $, modal, icon, toast, esc } from './ui.js';

// Never encode a session, auth callback, private URL parameter or the current page's hash.
export function openQr() {
  const base = new URL('./',location.href);
  modal('QR orqali kirish',`<div class="stack access">
    <p>Telefon kamerasini kodga qarating. Bosh sahifa ro‘yxatdan o‘tmasdan ochiladi.</p>
    <canvas id="qrCanvas" aria-label="Bosh sahifaga kirish QR kodi"></canvas>
    <label>Sayt manzili<input id="qrUrl" type="url" autocomplete="off" maxlength="500" value="${esc(base.href)}"></label>
    <div id="qrHint" role="status" class="muted"></div>
    <button type="button" class="btn" id="qrSave">${icon('Download')} QR kodni saqlash</button></div>`);
  const canvas=$('#qrCanvas'),save=$('#qrSave'),field=$('#qrUrl'),hint=$('#qrHint');
  const paint=()=>{
    try{
      const url=new URL(field.value);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error();
      url.search='?qr=1';
      url.hash='';
      const qr=new QRCode(-1,0);
      qr.addData(url.href);
      qr.make();
      const n=qr.getModuleCount();
      canvas.width=canvas.height=(n+8)*8;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#000';
      for(let y=0;y<n;y++) for(let x=0;x<n;x++)
        if(qr.isDark(y,x))ctx.fillRect((x+4)*8,(y+4)*8,8,8);
      canvas.hidden=save.disabled=false;
      const local=/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url.hostname);
      hint.textContent=local?'Bu manzil faqat shu kompyuterda ochiladi. Telefon uchun kompyuterning Wi-Fi tarmog‘idagi IP manzilini porti bilan yoki joylangan sayt manzilini kiriting.':'Koddagi havola — '+url.href;
      hint.className=local?'validation':'muted';
    }catch{
      canvas.hidden=save.disabled=true;
      hint.textContent='To‘liq http yoki https manzilini kiriting.';
      hint.className='validation';
    }
  };
  field.oninput=paint;
  save.onclick=()=>{
    const a=document.createElement('a');
    a.download='LP_QR.png';
    a.href=canvas.toDataURL();
    a.click();
  };
  paint();
}

export async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{toast('Brauzer to‘liq ekranga o‘tishga ruxsat bermadi.','error')}
}
