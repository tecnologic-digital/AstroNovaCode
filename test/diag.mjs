import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ locale: 'es-PE' });
const p = await ctx.newPage();
const fails = [];
p.on('response', r => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url()); });
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(800);
console.log('Fails home:', JSON.stringify(fails, null, 1));
fails.length = 0;
// "/" shortcut
await p.keyboard.press('/');
await sleep(300);
console.log('Active after /:', await p.evaluate(() => document.activeElement ? document.activeElement.id || document.activeElement.tagName : 'none'));
// login page
await p.goto('http://localhost:3000/login', { waitUntil: 'networkidle' });
await sleep(500);
console.log('Fails login:', JSON.stringify(fails));
// product
await p.goto('http://localhost:3000/product/chatgpt-plus', { waitUntil: 'networkidle' });
await sleep(800);
console.log('Fails product:', JSON.stringify(fails));
fails.length = 0;
// checkout sin payload (redirect)
await p.goto('http://localhost:3000/checkout', { waitUntil: 'networkidle' });
await sleep(600);
console.log('URL after checkout(no payload):', p.url());
console.log('Fails checkout:', JSON.stringify(fails));
await b.close();
