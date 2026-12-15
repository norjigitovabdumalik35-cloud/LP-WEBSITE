// Node.js 22.12+ | node tests/pdf.mjs | LP_DIR overrides the location of index.html.
// In-memory fixtures only. No network, database, browser or npm dependencies.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {inflateSync} from 'node:zlib';

const parent = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = [process.env.LP_DIR, process.cwd(), parent, resolve(parent, 'LP'), resolve(process.cwd(), 'LP')];
const root = candidates.find(p => p && existsSync(join(p, 'js', 'billing.js')));
assert(root, 'Set LP_DIR to the folder containing LP index.html');
const load = name => import(pathToFileURL(join(root, 'js', name)).href);
const {makeReceiptPDF} = await load('receipt.js');
const {totals, validateCosts, costSummary} = await load('billing.js');

const costs = validateCosts({
  price:2500, extra:12000, estimated:false,
  work:'Sun’iy charm qirqimlari qabul qilindi va omborga olib ketildi.',
  note:'', items:[{name:'Qadoqlash materiallari', qty:4, unit:'dona', price:1500}],
});
const row = {actual:425.123, costs};
assert.equal(totals(row).total, 1080808);
assert.equal(totals({...row, costs:null}).total, null);
assert.equal(totals({...row, costs:{...costs, extra:null}}).total, null);
assert.equal(totals({...row, costs:{...costs, items:[], price:0, extra:0}}).total, 0);
assert.throws(() => validateCosts({...costs, price:-1}));
assert.throws(() => validateCosts({...costs, items:[{name:'Qop', qty:1.5, unit:'qop', price:1}]}));
assert.throws(() => totals({actual:99999999, costs:{...costs, price:1000000000}}));
console.log('PASS: explicit zero, missing prices, rounding, limits and invalid values');

const kind = 'Sun’iy charm qirqimlari';
const data = {
  id:9001, number:'LP-9001/2026', demo:true, company:'Termiz poyabzal korxonasi (namuna)',
  person:'Murod G‘ofurov', phone:'+998 00 000 00 00', address:'Termiz shahri, Bog‘ishamol mahallasi',
  point:'37.215823, 67.234880', operator:'Salim To‘rayev', work:costs.work, note:'Izoh namunasi',
  date:'15-dekabr 2026, 12:30', type:kind, estimate:'400 kg', actual:'425,123 kg',
  fee:'0 so‘m', ...costSummary(row,kind),
};
const many = validateCosts({...costs, estimated:true, items:Array.from({length:30}, (_,i) => ({
  name:'Material '+(i+1)+' '+'Qadoqlash va saqlash '.repeat(3),
  unit:'kg', qty:999999.999, price:999999,
}))});

// Check the app's own PDF writer: byte offsets, A4 page tree and embedded text.
async function inspect(doc) {
  const blob = await makeReceiptPDF(doc);
  assert.equal(blob.type,'application/pdf');
  const src = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert(src.startsWith('%PDF-'));
  const xref = Number(src.match(/startxref\n(\d+)\n%%EOF\s*$/)[1]);
  const [keyword, size, ...table] = src.slice(xref).split('\n');
  assert.equal(keyword, 'xref');
  const count = Number(size.split(' ')[1]);
  const obj = id => src.slice(parseInt(table[id],10)).split('\nendobj')[0];
  for (let id=1;id<count;id++) assert(obj(id).startsWith(id+' 0 obj\n'), 'xref '+id);
  const n = Number(obj(2).match(/\/Count (\d+)/)[1]);
  assert.equal((src.match(/\/MediaBox \[0 0 595.28 841.89\]/g)||[]).length,n);
  const maps = [8,13].map(id => {
    const bytes = obj(id).split('\nstream\n')[1].split('\nendstream')[0];
    const cmap = inflateSync(Buffer.from(bytes,'latin1')).toString();
    return new Map([...cmap.matchAll(/<([\da-f]{4})> <([\da-f]{4})>/gi)]
      .map(([,cid,code])=>[cid.toLowerCase(),String.fromCharCode(parseInt(code,16))]));
  });
  const pages = [];
  for (let i=0;i<n;i++) {
    const commands = obj(15+2*i);
    const chunks = [...commands.matchAll(/BT \/F([01]) .*? <([\da-f]+)> Tj ET/g)];
    const text = chunks.map(([,font,hex])=>hex.match(/.{4}/g).map(cid=>maps[font].get(cid)).join('')).join(' ');
    assert(text.includes('Sahifa '+(i+1)+' / '+n));
    assert(text.includes('DEMO'));
    pages.push(text);
  }
  return pages;
}
const one = await inspect(data);
assert.equal(one.length,1);
for(const word of ['G‘ofurov','To‘rayev','Sun’iy','1 080 808 so‘m',data.point]) assert(one[0].includes(word),word);
const unknown = await inspect({...data,...costSummary({...row,costs:null},kind)});
assert(unknown[0].includes('ma’lumot yetarli emas'));
const large = await inspect({...data, note:'Sinov. '.repeat(185), work:'Uzun matn. '.repeat(45),
  ...costSummary({...row,costs:many},kind)});
assert(large.length>1);
assert(large.join(' ').includes('Material 30'));
assert(large.join(' ').includes('Taxminiy jami'));
assert(large.at(-1).includes('F.I.Sh. va imzo'));
console.log('PASS: A4, searchable Uzbek text, demo marks, estimated and unknown values, '+large.length+' pages');
