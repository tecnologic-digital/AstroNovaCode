import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(300);
await p.locator('#anc-quick-close').click();
await sleep(500);
const probe = await p.evaluate(() => {
  const out = {};
  const q = document.querySelector('#anc-q');
  out.activeNow = document.activeElement.id || document.activeElement.tagName;
  q.focus();
  out.afterFocus = document.activeElement.id || document.activeElement.tagName;
  out.activeInDialog = document.querySelector('#anc-quick') ? document.querySelector('#anc-quick').contains(document.activeElement) : false;
  // ¿el diálogo sigue "abierto" en el árbol?
  out.dialogOpenAttr = document.querySelector('#anc-quick').open;
  // intentar scroll/focus en otro elemento
  document.title = 'x';
  const any = document.querySelector('.anc-pc a');
  any.focus();
  out.afterOtherFocus = document.activeElement.tagName + '.' + (document.activeElement.className||'').slice(0,20);
  return out;
});
console.log(JSON.stringify(probe, null, 1));
await b.close();
