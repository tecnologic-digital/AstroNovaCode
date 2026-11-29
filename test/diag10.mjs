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
// Simular el fix: blur explícito + setTimeout focus
const r = await p.evaluate(async () => {
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
  document.body.focus();
  await new Promise(res => setTimeout(res, 50));
  const q = document.querySelector('#anc-q');
  q.focus();
  await new Promise(res => setTimeout(res, 50));
  return document.activeElement.id || document.activeElement.tagName;
});
console.log('tras blur+body+rAF+focus:', r);
await b.close();
