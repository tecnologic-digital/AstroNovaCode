import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ locale: 'es-PE' });
const p = await ctx.newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
// 1) modal
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(400);
console.log('modal open:', await p.locator('#anc-quick[open]').count());
await p.locator('#anc-quick-close').click();
await sleep(500);
console.log('modal closed:', (await p.locator('#anc-quick[open]').count()) === 0);
// 2) "/"
await p.keyboard.press('/');
await sleep(300);
console.log('active after /:', await p.evaluate(() => document.activeElement ? document.activeElement.id || document.activeElement.tagName : 'none'));
// 3) account who
const u = await p.request.post('http://localhost:3000/api/auth/register', { data: { email: 'diag@ejemplo.com', password: 'Sup3r-Secreta' } });
console.log('reg status:', u.status());
await p.goto('http://localhost:3000/account', { waitUntil: 'networkidle' });
await sleep(800);
console.log('who-name text:', JSON.stringify(await p.locator('.anc-aside [data-who-name]').allTextContents()));
console.log('id who-name:', JSON.stringify(await p.locator('#anc-who-name').allTextContents()));
await b.close();
