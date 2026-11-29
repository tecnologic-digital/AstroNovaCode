import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(300);
await p.locator('#anc-quick-close').click();
await sleep(400);
const probe = await p.evaluate(() => {
  const q = document.querySelector('#anc-q');
  const before = document.activeElement.id || document.activeElement.tagName;
  const r = {};
  r.qExists = !!q;
  r.qDisplay = q ? getComputedStyle(q).display : 'n/a';
  q.focus();
  r.afterManualFocus = document.activeElement.id || document.activeElement.tagName;
  // ¿el keydown llega al handler? Simular exactamente lo que hace app.js
  document.activeElement.blur();
  const btn = document.activeElement; // body ahora
  const ev = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
  btn.dispatchEvent(ev);
  r.afterDispatchFromBody = document.activeElement.id || document.activeElement.tagName;
  r.before = before;
  return r;
});
console.log(JSON.stringify(probe, null, 1));
await b.close();
