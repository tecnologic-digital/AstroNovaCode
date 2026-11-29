import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
// exact test sequence: open modal, close via X, Escape, then "/"
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(400);
await p.screenshot(); // noop
await p.locator('#anc-quick-close').click();
await sleep(400);
await p.keyboard.press('Escape');
await p.keyboard.press('/');
await sleep(400);
const r1 = await p.evaluate(() => document.activeElement.id || document.activeElement.tagName);
console.log('seq exacta ->', r1);
// Ahora: mismo estado, pero pulsamos "/" varias veces con pausas
await p.keyboard.press('/');
await sleep(200);
const r2 = await p.evaluate(() => document.activeElement.id || document.activeElement.tagName);
console.log('segunda / ->', r2);
await b.close();
