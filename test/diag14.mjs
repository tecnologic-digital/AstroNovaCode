import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ locale: 'es-PE', viewport: { width: 1920, height: 1080 } })).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1500);

function probe(label) {
  return p.evaluate((label) => {
    const all = [...document.querySelectorAll('#anc-q')];
    const info = all.map(el => ({
      tag: el.tagName,
      root: el.getRootNode().nodeType, // 1=Document, 11=ShadowRoot
      offsetParent: el.offsetParent ? (el.offsetParent.id || el.offsetParent.className || el.offsetParent.tagName) : 'NONE',
      rect: el.getBoundingClientRect().width + 'x' + el.getBoundingClientRect().height
    }));
    const catalog = document.querySelector('.anc-catalog');
    const grid = document.querySelector('#anc-grid');
    return { label, count: all.length, info, catalogGone: !catalog, gridChildren: grid ? grid.children.length : 'no-grid' };
  }, label);
}
console.log(JSON.stringify(await probe('antes'), null, 1));
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(500);
console.log(JSON.stringify(await probe('con modal'), null, 1));
await p.locator('#anc-quick-close').click();
await sleep(500);
console.log(JSON.stringify(await probe('tras cerrar'), null, 1));
await b.close();
