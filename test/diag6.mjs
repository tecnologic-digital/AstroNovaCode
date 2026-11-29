import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
await p.evaluate(() => {
  window.__keys = [];
  document.addEventListener('keydown', (e) => window.__keys.push(e.key + '@' + (e.target.id || e.target.tagName)), true); // capture
});
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(300);
await p.keyboard.press('Escape');
await sleep(300);
await p.keyboard.press('/');
await sleep(200);
const keys = await p.evaluate(() => window.__keys);
console.log('keys capturadas:', JSON.stringify(keys.slice(-6)));
console.log('activeElement:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
// ¿El handler de app.js se ejecuta? Verificar si el foco va a anc-q cuando forzamos
const r = await p.evaluate(() => {
  const ev = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
  document.activeElement.dispatchEvent(ev);
  return document.activeElement.id || document.activeElement.tagName;
});
console.log('tras dispatch manual desde activeElement:', r);
await b.close();
