// FASE 1 — Inspección de https://lumistores.shop/shop
// Captura screenshots (viewport y full page), estructura DOM, tokens CSS,
// fuentes, animaciones y comportamiento responsive.
import { chromium } from 'playwright';
import fs from 'node:fs';

const URL = process.argv[2] || 'https://lumistores.shop/shop';
const OUT = './audit';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function safeJson(o) {
  return JSON.stringify(o, (k, v) => (typeof v === 'bigint' ? v.toString() : v));
}

const browser = await chromium.launch({
  channel: 'chrome', // Chrome local
  headless: true,
  args: ['--no-sandbox', '--disable-blink-features=AutomationControllerDetection'],
});

const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  locale: 'es-PE',
});
const page = await context.newPage();
page.setDefaultTimeout(60000);

// Captura de red (para identificar framework, endpoints, imágenes)
const network = [];
page.on('response', async (res) => {
  const url = res.url();
  if (/\.(png|jpe?g|webp|avif|svg|gif|ico|css|js)(\?|$)/.test(url) || url.startsWith('http') && (res.request().resourceType() === 'document' || res.request().resourceType() === 'xhr' || res.request().resourceType() === 'fetch')) {
    network.push({
      url,
      type: res.request().resourceType(),
      status: res.status(),
      mime: res.headers()['content-type'] || '',
    });
  }
});

console.log('Navegando a', URL);
let loadError = null;
try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
} catch (e) {
  loadError = String(e);
  console.log('ERROR de carga:', loadError);
}

await sleep(3000);

// --- Screenshots de viewport (secciones por scroll) ---
const viewportShots = [];
const fullHeight = await page.evaluate(() => document.body.scrollHeight);
console.log('Altura total de página:', fullHeight);

let shotIdx = 0;
for (let y = 0; y < fullHeight; y += 1000) {
  await page.evaluate((yy) => window.scrollTo(0, yy), y);
  await sleep(900);
  const name = `${OUT}/section_${String(shotIdx++).padStart(2, '0')}_y${y}.png`;
  await page.screenshot({ path: name });
  viewportShots.push(name);
}
await page.evaluate(() => window.scrollTo(0, 0));
await sleep(500);

// Screenshot full page (puede fallar en SPAs con iframes grandes)
try {
  await page.screenshot({ path: `${OUT}/full_page.png`, fullPage: true });
  console.log('full_page.png OK');
} catch (e) {
  console.log('full_page fallback: fullPage no disponible ->', e.message);
}

// --- Extraer estructura y tokens ---
const site = await page.evaluate(() => {
  const vis = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const style = (prop) => s.getPropertyValue(prop);
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || undefined,
      classes: (el.className && typeof el.className === 'string' ? el.className : '').slice(0, 300) || undefined,
      text: el.children.length === 0 ? (el.textContent || '').trim().slice(0, 200) || undefined : undefined,
      box: { top: Math.round(r.top + window.scrollY), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) },
      styles: {
        color: style('color'),
        backgroundColor: style('background-color'),
        backgroundImage: style('background-image').slice(0, 300) || undefined,
        fontFamily: style('font-family'),
        fontSize: style('font-size'),
        fontWeight: style('font-weight'),
        borderRadius: style('border-radius'),
        boxShadow: style('box-shadow') || undefined,
        padding: style('padding'),
        margin: style('margin'),
        gap: style('gap') || undefined,
        display: style('display'),
      },
    };
  };

  const sections = [...document.querySelectorAll('section, [class*="section"], header, footer, nav, main, aside')]
    .filter((el) => el.getBoundingClientRect().height > 40)
    .slice(0, 120)
    .map((el) => ({ selector: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ' ' + (typeof el.className === 'string' ? '.' + el.className.split(/\s+/).filter(Boolean).join('.') : ''), computed: vis(el) }));

  // tokens en :root
  const rootStyle = getComputedStyle(document.documentElement);
  const rootProps = {};
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule.selectorText === ':root' || rule.selectorText?.includes(':root')) {
          for (const decl of rule.style) {
            if (decl.startsWith('--')) rootProps[decl] = rule.style.getPropertyValue(decl).trim();
          }
        }
      }
    } catch {}
  }
  const rootVarsFromComputed = {};
  const varNames = Object.keys(rootProps);
  for (const n of varNames) rootVarsFromComputed[n] = rootStyle.getPropertyValue(n).trim();

  const nav = document.querySelector('nav, header');
  const navComputed = vis(nav);

  const buttons = [...document.querySelectorAll('button, a[class*="btn"], a[class*="button"]')].slice(0, 40).map((el) => vis(el));

  const cards = [...document.querySelectorAll('[class*="card"], [class*="Card"], [class*="product"], [class*="item"]')].slice(0, 30).map((el) => vis(el));

  const bodyFont = getComputedStyle(document.body).fontFamily;
  const title = document.title;
  const metaDesc = document.querySelector('meta[name="description"]')?.content;

  return {
    title,
    metaDesc,
    bodyFont,
    rootVars: rootProps,
    rootVarsComputed: rootVarsFromComputed,
    navComputed,
    buttons,
    cards,
    sections,
    textBody: document.body.innerText.slice(0, 12000),
  };
});
fs.writeFileSync(`${OUT}/site_data.json`, safeJson({ loadError, site, viewportShots }));
console.log('site_data.json OK');

// --- Responsive: 390x844 y 768x1024 ---
const small = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'es-PE' });
const sp = await small.newPage();
try {
  await sp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(4000);
  await sp.screenshot({ path: `${OUT}/mobile_390_top.png` });
  await sp.evaluate(() => window.scrollTo(0, 600));
  await sleep(800);
  await sp.screenshot({ path: `${OUT}/mobile_390_mid.png` });
} catch (e) { console.log('mobile shot err', e.message); }

// --- Interacciones: botones/menus/modales ---
const interact = [];
try {
  const navLinks = await page.$$eval('nav a, header a', (as) => as.map((a) => a.textContent.trim()).filter(Boolean).slice(0, 60));
  interact.push({ navLinks });
  // dropdowns: hover sobre items de nav
  const hoverTargets = await page.$$('nav > ul > li, header li');
  for (const li of hoverTargets.slice(0, 15)) {
    const label = await li.textContent().then((t) => t.trim().slice(0, 40));
    if (label) {
      await li.hover().catch(() => {});
      await sleep(500);
      const dropdownVisible = await page.evaluate(() => {
        const els = [...document.querySelectorAll('[class*="dropdown"], [class*="menu"], [class*="submenu"]')];
        return els.filter((e) => {
          const s = getComputedStyle(e);
          return (s.visibility !== 'hidden' && s.display !== 'none' && e.getBoundingClientRect().height > 20);
        }).map((e) => (typeof e.className === 'string' ? e.className : '')).slice(0, 10);
      });
      if (dropdownVisible.length) interact.push({ hoverLabel: label, dropdownVisible });
    }
  }
  // clic en botones de producto para detectar modal
  const productBtns = await page.$$('[class*="card"] a, [class*="card"] button, [class*="product"] a, [class*="product"] button');
  if (productBtns.length) {
    await productBtns[0].click().catch(() => {});
    await sleep(1200);
    const modalInfo = await page.evaluate(() => {
      const m = [...document.querySelectorAll('[class*="modal"], [class*="dialog"], [role="dialog"]')].filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 50);
      return m.map((e) => ({ class: (typeof e.className === 'string' ? e.className : '').slice(0, 200), innerText: e.innerText.slice(0, 800) }));
    });
    interact.push({ modalInfo });
    await page.screenshot({ path: `${OUT}/modal_or_dialog.png` }).catch(() => {});
    await page.keyboard.press('Escape');
    await sleep(500);
  }
} catch (e) { interact.push({ error: String(e) }); }
fs.writeFileSync(`${OUT}/interactions.json`, safeJson(interact));

// --- Animaciones detectables ---
const anims = await page.evaluate(() => {
  const found = [];
  const all = document.querySelectorAll('*');
  all.forEach((el) => {
    const s = getComputedStyle(el);
    if (s.animationName && s.animationName !== 'none') found.push({ selector: el.tagName.toLowerCase() + '.' + (typeof el.className === 'string' ? el.className.split(' ').join('.') : '').slice(0, 80), animationName: s.animationName, duration: s.animationDuration, delay: s.animationDelay });
  });
  // keyframes desde hojas de estilo
  const keyframes = [];
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule.type === CSSRule.KEYFRAMES_RULE) keyframes.push({ name: rule.name, steps: rule.cssText.length });
      }
    } catch {}
  }
  return { found: found.slice(0, 60), keyframesCount: keyframes.length, keyframes: keyframes.slice(0, 40) };
});
fs.writeFileSync(`${OUT}/animations.json`, safeJson(anims));

// --- Fuentes y assets ---
const fonts = await page.evaluate(async () => {
  const set = new Set();
  for (const f of document.fonts) set.add(`${f.family} ${f.weight} ${f.style}`);
  return [...set].slice(0, 60);
});
fs.writeFileSync(`${OUT}/fonts.json`, safeJson(fonts));
fs.writeFileSync(`${OUT}/network.json`, safeJson(network));

await browser.close();
console.log('Audit de ' + URL + ' completado. Archivos en ./audit/');
