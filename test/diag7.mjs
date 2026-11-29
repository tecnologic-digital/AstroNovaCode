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
const r = await p.evaluate(() => {
  const btn = document.activeElement;
  const inDoc = btn ? document.contains(btn) : false;
  // ¿el handler de app.js se ejecuta sin error?
  let handlerRan = false, focusAttempted = false;
  document.addEventListener('keydown', () => { handlerRan = true; });
  const ev = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
  document.dispatchEvent(ev);
  return { activeTag: btn ? (btn.id || btn.tagName) : null, inDoc, dialogContainsBtn: !!document.querySelector('#anc-quick').contains(btn) };
});
console.log(JSON.stringify(r));
// Intento: blur explícito y luego /
await p.evaluate(() => { document.activeElement && document.activeElement.blur(); });
await p.keyboard.press('/');
await sleep(300);
console.log('tras blur + /:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
await b.close();
