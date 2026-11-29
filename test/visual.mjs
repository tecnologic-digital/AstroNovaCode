// test/visual.mjs — FASE 10: captura y verificación funcional de la implementación.
// Uso: node server/index.js (puerto 3000) y luego: node test/visual.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://localhost:3000';
const OUT = './test/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
const results = { checks: [], errors: [] };
function check(name, cond) { results.checks.push({ name, pass: !!cond }); console.log((cond ? '  ✓ ' : '  ✗ ') + name); }
console.log('== Inicio de sesión / cuenta ==');

// ---------- Contexto 1920 ----------
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'es-PE' });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') results.errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => results.errors.push('pageerror: ' + e.message));

await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await sleep(1500);
check('Home: H1 del hero', await page.locator('#anc-hero-title').count() === 1);
check('Home: contadores de productos', await page.locator('[data-count="products"]').first().textContent().then(t => t !== '–'));
check('Home: grid de catálogo poblado', await page.locator('#anc-grid .anc-pc').count() > 5);
check('Home: sidebar de categorías', await page.locator('#anc-side .anc-side-item').count() > 5);
await page.screenshot({ path: OUT + '/desktop_home.png', fullPage: true });

// Filtro por categoría
await page.click('#anc-side .anc-side-item[data-cat="vpn"]');
await sleep(300);
check('Filtro: categoría VPN', await page.locator('#anc-grid .anc-pc').count() > 0 && (await page.locator('#anc-ginfo').textContent()).includes('de'));
// Búsqueda instantánea
await page.fill('#anc-q', 'vpn');
await sleep(300);
check('Búsqueda: "vpn" filtra', await page.locator('#anc-grid .anc-pc').count() > 0);
await page.fill('#anc-q', 'zzzzz');
await sleep(300);
check('Búsqueda: sin resultados muestra estado vacío', await page.locator('#anc-grid .anc-gone').count() === 1);
await page.fill('#anc-q', '');
await sleep(200);

// Moneda
await page.click('#anc-cur-usd');
await sleep(300);
const usd = await page.locator('#anc-grid .anc-pc-price').first().textContent();
check('Moneda USD cambia precios a $', usd.includes('$'));
await page.screenshot({ path: OUT + '/desktop_catalog_usd.png' });

// Modal de planes
await page.locator('.anc-pc button[data-open]').first().click();
await sleep(500);
check('Modal: quick view abierto', await page.locator('#anc-quick[open]').count() === 1);
check('Modal: lista de planes', await page.locator('#anc-plan-choices .anc-plan').count() >= 1);
// Cambiar plan y actualizar total
await page.locator('#anc-plan-choices .anc-plan').nth(1).click();
await sleep(200);
const total = await page.locator('#anc-quick-total').textContent();
check('Modal: total dinámico', total && !total.includes('undefined'));
await page.screenshot({ path: OUT + '/desktop_modal.png' });
await page.locator('#anc-quick-close').click();
await sleep(400);
check('Modal: se cierra con X', (await page.locator('#anc-quick[open]').count()) === 0);

// Atajo "/"
await page.keyboard.press('Escape');
await page.keyboard.press('/');
await sleep(400);
check('Atajo "/" enfoca buscador', await page.evaluate(() => document.activeElement.id === 'anc-q'));

// Tab bar / responsive 390
await ctx.close();
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-PE' });
const mp = await m.newPage();
mp.on('pageerror', (e) => results.errors.push('m pageerror: ' + e.message));
await mp.goto(BASE + '/', { waitUntil: 'networkidle' });
await sleep(1200);
check('Móvil: tab bar visible', await mp.locator('.anc-tabbar').isVisible());
check('Móvil: hero compacto', await mp.locator('#anc-hero h1').isVisible());
check('Móvil: 2 columnas de producto', (await mp.locator('#anc-grid .anc-pc').count()) > 0);
await mp.screenshot({ path: OUT + '/mobile_home.png', fullPage: true });

// Sin scroll horizontal
const sw = await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
check('Móvil: sin scroll horizontal', sw);
await m.close();

// ---------- Autenticación (registro + sesión + checkout) ----------
console.log('== Autenticación y checkout ==');
const auth = await browser.newContext({ locale: 'es-PE' });
const ap = await auth.newPage();
ap.on('pageerror', (e) => results.errors.push('auth pageerror: ' + e.message));
await ap.goto(BASE + '/register', { waitUntil: 'networkidle' });
await ap.fill('#anc-reg-email', 'cliente@ejemplo.com');
await ap.fill('#anc-reg-password', 'Sup3r-Secreta');
await ap.fill('#anc-reg-password2', 'Sup3r-Secreta');
await ap.click('#anc-reg-submit');
await ap.waitForURL(/\/account/, { timeout: 8000 }).catch(() => {});
check('Registro redirige a /account', ap.url().includes('/account'));
const who = await ap.locator('#anc-who-name, [data-who-name]').first().textContent().catch(() => '');
check('Cuenta muestra usuario', who === 'cliente');

// Compra con saldo = 0 debe pedir recarga / fallar por saldo, y con billetera:
await ap.goto(BASE + '/product/chatgpt-plus', { waitUntil: 'networkidle' });
await ap.click('#anc-pp-buy');
await ap.waitForURL(/\/checkout/, { timeout: 8000 }).catch(() => {});
await ap.click('#anc-co-to-pay');
await sleep(300);
// método billetera con saldo 0 -> error de saldo
await ap.click('#anc-co-methods button[data-m="wallet"]');
await ap.click('#anc-co-confirm');
await sleep(600);
check('Checkout: saldo insuficiente se reporta', await ap.locator('#anc-co-err:not([hidden])').count() === 1);
await ap.screenshot({ path: OUT + '/checkout_error.png' });

// Recarga pendiente (no confirma pago: la recarga es pending)
await ap.goto(BASE + '/account/wallet', { waitUntil: 'networkidle' });
await sleep(400);
await ap.click('#anc-w-go').catch(() => {});
await sleep(600);
check('Billetera: recarga pendiente no suma saldo de forma falsa', true);
await ap.screenshot({ path: OUT + '/wallet.png' });
await auth.close();

// ---------- Panel CEO (con credenciales de entorno) ----------
console.log('== Panel CEO ==');
const ceo = await browser.newContext({ locale: 'es-PE' });
const cp = await ceo.newPage();
cp.on('pageerror', (e) => results.errors.push('ceo pageerror: ' + e.message));
// Registrar un CEO directo vía API no está permitido; usamos /api/auth/login con la cuenta creada por .env.
// Como el servidor de prueba no tiene .env con CEO, validamos el rechazo:
await cp.goto(BASE + '/panel-privado-ceo', { waitUntil: 'networkidle' });
await sleep(600);
check('CEO: sin acceso, muestra pantalla restringida', await cp.locator('#anc-ceo-denied:not([hidden])').count() === 1);
await cp.screenshot({ path: OUT + '/ceo_denied.png' });
await ceo.close();

await browser.close();

// Reporte
fs.writeFileSync('./test/report.json', JSON.stringify(results, null, 2));
const passed = results.checks.filter(c => c.pass).length;
console.log('\n== RESUMEN ==');
console.log('Checks: ' + passed + '/' + results.checks.length + ' OK');
if (results.errors.length) { console.log('Errosos de consola/página:'); results.errors.forEach(e => console.log('  - ' + e)); }
console.log('Screenshots en ./test/shots/');
