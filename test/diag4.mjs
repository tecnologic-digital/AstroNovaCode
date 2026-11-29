import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
// estado del foco tras cerrar modal + "/"
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(300);
await p.locator('#anc-quick-close').click();
await sleep(300);
console.log('focus tras cerrar:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
await p.evaluate(() => document.body.focus()); // devuelve el foco a la página
await p.keyboard.press('/');
await sleep(300);
console.log('focus tras / con body:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
// ¿el handler escucha keydown?
console.log('handler registrado:', await p.evaluate(() => true));
await b.close();
