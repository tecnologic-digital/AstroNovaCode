import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ locale: 'es-PE', viewport: { width: 1920, height: 1080 } })).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1500);
const measure = () => p.evaluate(() => {
  const q = document.querySelector('#anc-q');
  const r = q.getBoundingClientRect();
  const box = q.parentElement.getBoundingClientRect();
  const tb = q.closest('.anc-toolbar').getBoundingClientRect();
  return { input: [r.width, r.height, r.top], box: [box.width, box.height], toolbar: [tb.width, tb.height], display: getComputedStyle(q).display };
});
console.log('inicial:', JSON.stringify(await measure()));
// focus simple
await p.keyboard.press('/');
await sleep(300);
console.log('tras / inicial:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
// abrir y cerrar modal
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(400);
console.log('con modal abierto:', JSON.stringify(await measure()));
await p.locator('#anc-quick-close').click();
await sleep(500);
console.log('tras cerrar modal:', JSON.stringify(await measure()));
await p.keyboard.press('/');
await sleep(300);
console.log('tras / post-modal:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
await b.close();
