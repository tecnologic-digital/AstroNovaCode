import { chromium } from 'playwright';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({locale:'es-PE'})).newPage();
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await sleep(1200);
// Enfoque directo en el botón (sin abrir modal)
await p.evaluate(() => document.querySelector('.anc-pc button[data-open]').focus());
await p.keyboard.press('/');
await sleep(300);
console.log('foco en botón -> /:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
// ¿El diálogo abierto captura? Abrir y cerrar, luego "/"
await p.locator('.anc-pc button[data-open]').first().click();
await sleep(300);
console.log('dialog open:', await p.evaluate(() => document.querySelector('dialog[open]')?.id));
await p.keyboard.press('Escape');
await sleep(300);
console.log('after ESC focus:', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
await p.keyboard.press('/');
await sleep(300);
console.log('after / (post-ESC):', await p.evaluate(() => document.activeElement.id || document.activeElement.tagName));
await b.close();
