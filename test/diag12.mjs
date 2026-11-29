import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(400);
await p.locator('#anc-quick-close').click();
await sleep(1000);
const info = await p.evaluate(() => {
  const a = document.activeElement;
  return { tag: a.tagName, id: a.id, cls: (a.className||'').toString().slice(0,40), text: (a.textContent||'').trim().slice(0,20),
           disabled: a.disabled, inDialog: !!a.closest('dialog') };
});
console.log('activeElement:', JSON.stringify(info, null, 1));
// ¿focus() en el input se sostiene si lo probamos 3 veces a lo largo del tiempo?
const seq = await p.evaluate(async () => {
  const q = document.querySelector('#anc-q');
  const out = [];
  for (let i = 0; i < 3; i++) {
    q.focus();
    await new Promise(r => setTimeout(r, 150));
    out.push(document.activeElement.id || document.activeElement.tagName);
  }
  return out;
});
console.log('seq focus():', JSON.stringify(seq));
// y el input: ¿está visible?
const vis = await p.evaluate(() => { const q = document.querySelector('#anc-q'); const r = q.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, disp: getComputedStyle(q).display, vis: getComputedStyle(q).visibility, pe: getComputedStyle(q).pointerEvents }; });
console.log('search input box:', JSON.stringify(vis));
await b.close();
