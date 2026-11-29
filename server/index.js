/* ============================================================================
   ASTRO NOVA CODE — server/index.js
   Backend Node (sin dependencias externas): estáticos + rutas limpias + API.
   - Autenticación real: contraseñas con scrypt+sal, sesiones con cookie
     HttpOnly (NUNCA localStorage), verificación del rol del panel CEO
     en el servidor.
   - Pedidos y pagos: la confirmación de pago solo ocurre al verificar el
     saldo (billetera) o al recibir la verificación del proveedor.
   - El inventario base vive en public/data/catalog.js; las ediciones del
     panel CEO se persisten en server/data/overrides.json y se fusionan.
   ============================================================================ */
'use strict';
require('./load-env');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'server', 'data');
if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });

const PORT = process.env.PORT ? +process.env.PORT : 3000;
const SESSION_TTL = 1000 * 60 * 60 * 12; // 12 h

/* ---------------- Base de datos en archivos ---------------- */
function load(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8')); } catch { return fallback; }
}
function save(name, obj) {
  fs.writeFileSync(path.join(DATA, name), JSON.stringify(obj, null, 2));
}
const db = {
  users: load('users.json', []),        // { id, email, passHash, salt, role, wallet, createdAt }
  sessions: load('sessions.json', {}),  // token -> { uid, expires }
  orders: load('orders.json', []),      // pedidos
  topups: load('topups.json', []),      // recargas de billetera
  overrides: load('overrides.json', { products: [], categories: [], banners: [], paymentMethods: [] }),
  notifications: load('notifications.json', []),
  warranty: load('warranty.json', []),  // { orderCode, userId, email, product, status, openedAt }
};
function persist() {
  save('users.json', db.users); save('sessions.json', db.sessions);
  save('orders.json', db.orders); save('topups.json', db.topups);
  save('overrides.json', db.overrides);
  save('notifications.json', db.notifications); save('warranty.json', db.warranty);
}

/* ---------------- Inventario fusionado ---------------- */
function catalogData() {
  // Se carga el inventario base del frontend (formato universal).
  const base = require(path.join(PUB, 'data', 'catalog.js'));
  let categories = base.ANCCatalog.CATEGORIES.map((c) => ({ ...c }));
  let products = base.ANCCatalog.PRODUCTS.map((p) => JSON.parse(JSON.stringify(p)));
  const ov = db.overrides;
  // Publicación/despublicación y ediciones del panel CEO
  if (Array.isArray(ov.products)) {
    for (const e of ov.products) {
      if (e.__deleted) { products = products.filter((p) => p.slug !== e.slug); continue; }
      const i = products.findIndex((p) => p.slug === e.slug);
      if (i >= 0) products[i] = { ...products[i], ...e };
      else products.push(e);
    }
  }
  if (Array.isArray(ov.categories)) {
    for (const c of ov.categories) {
      if (c.__deleted) { categories = categories.filter((x) => x.id !== c.id); continue; }
      const i = categories.findIndex((x) => x.id === c.id);
      if (i >= 0) categories[i] = { ...categories[i], ...c };
      else categories.push(c);
    }
  }
  return { categories, products, banners: Array.isArray(ov.banners) ? ov.banners : [] };
}

/* ---------------- Hash de contraseñas (scrypt) ---------------- */
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}
function registerUser(email, password, role) {
  const emailN = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailN)) return { error: 'Correo no válido' };
  if (String(password || '').length < 8) return { error: 'La contraseña debe tener al menos 8 caracteres' };
  if (db.users.find((u) => u.email === emailN)) return { error: 'Ya existe una cuenta con ese correo' };
  const salt = crypto.randomBytes(16).toString('hex');
  const user = {
    id: crypto.randomBytes(8).toString('hex'),
    email: emailN,
    passHash: hashPassword(password, salt),
    salt,
    role: role || 'customer',
    wallet: 0,
    createdAt: new Date().toISOString()
  };
  db.users.push(user); persist();
  return { user: publicUser(user) };
}
function publicUser(u) {
  return { id: u.id, email: u.email, role: u.role, wallet: u.wallet, createdAt: u.createdAt };
}
function verifyPassword(user, password) {
  const h = hashPassword(password, user.salt);
  const a = Buffer.from(h, 'hex'); const b = Buffer.from(user.passHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------------- Sesiones (cookie HttpOnly) ---------------- */
function makeSession(uid, remember) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = { uid, expires: Date.now() + SESSION_TTL };
  persist();
  return token;
}
function sessionFromCookie(cookieHeader) {
  if (!cookieHeader) return null;
  const m = String(cookieHeader).match(/anc_session=([a-f0-9]+)/);
  if (!m) return null;
  const s = db.sessions[m[1]];
  if (!s || s.expires < Date.now()) { delete db.sessions[m[1]]; persist(); return null; }
  return { token: m[1], user: db.users.find((u) => u.id === s.uid) };
}
function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie', `anc_session=${token}; Path=/; HttpOnly; SameSite=Lax; ${process.env.NODE_ENV === 'production' ? 'Secure;' : ''} Max-Age=${SESSION_TTL / 1000}`);
}

/* ---------------- CEO: credenciales por entorno (NUNCA hardcodeadas) ---------------- */
function ceoCredentials() {
  const user = db.users.find((u) => u.role === 'ceo');
  if (user && user.email && !user.email.endsWith('@astro-nova-code.local')) return { email: user.email, password: process.env.CEO_PASSWORD };
  if (user) return { email: user.email, password: process.env.CEO_PASSWORD };
  // Creador del primer CEO desde entorno
  if (process.env.CEO_EMAIL && process.env.CEO_PASSWORD) {
    const r = registerUser(process.env.CEO_EMAIL, process.env.CEO_PASSWORD, 'ceo');
    if (!r.error) return { email: process.env.CEO_EMAIL, password: process.env.CEO_PASSWORD };
  }
  return null;
}

/* ---------------- Utilidades HTTP ---------------- */
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 5e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('JSON inválido')); } });
    req.on('error', reject);
  });
}

/* ---------------- Rutas estáticas + páginas limpias ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};
const PAGES = {
  '/': 'index', '/shop': 'index', '/products': 'products', '/best-sellers': 'best-sellers',
  '/checkout': 'checkout', '/login': 'login', '/register': 'register',
  '/account': 'account', '/account/orders': 'account-orders', '/account/wallet': 'account-wallet',
  '/account/payments': 'account-payments', '/account/warranty': 'account-warranty',
  '/account/settings': 'account-settings', '/support': 'support', '/about': 'about',
  '/terms': 'terms', '/privacy': 'privacy', '/refund': 'refund',
  '/panel-privado-ceo': 'panel-ceo'
};
function servePage(res, pageKey) {
  const f = path.join(PUB, 'pages', pageKey + '.html');
  fs.readFile(f, (err, html) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404 — ' + pageKey); return; }
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
    res.end(html);
  });
}
function serveStatic(req, res, urlPath) {
  let p = urlPath;
  if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404'); return; }
    const ext = path.extname(f).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache, no-store, must-revalidate' });
    res.end(buf);
  });
}

/* ---------------- API ---------------- */
function getWhatsappNumber() {
  const raw = (db.overrides && db.overrides.whatsapp != null ? db.overrides.whatsapp : process.env.WHATSAPP_NUMBER) || '';
  return String(raw).replace(/\D/g, '');
}

async function apiCatalog() {
  const c = catalogData();
  const visible = c.products.filter((p) => p.status !== 'hidden');
  return {
    categories: c.categories,
    products: visible,
    banners: c.banners,
    whatsapp: getWhatsappNumber(),
    premiumPlans: Array.isArray(db.overrides.premiumPlans) && db.overrides.premiumPlans.length ? db.overrides.premiumPlans : null,
    counts: { total: visible.length, inStock: visible.filter((p) => p.status === 'available' && p.stock > 0).length }
  };
}
function apiAuth(req, res) {
  const cookie = req.headers.cookie;
  if (req.method === 'POST' && req.url === '/api/auth/register') {
    readBody(req).then((b) => {
      const r = registerUser(b.email, b.password, 'customer');
      if (r.error) return sendJSON(res, 400, { error: r.error });
      const tok = makeSession(r.user.id);
      setSessionCookie(res, tok);
      sendJSON(res, 200, { user: publicUser(r.user) });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/auth/login') {
    readBody(req).then((b) => {
      const user = db.users.find((u) => u.email === String(b.email || '').trim().toLowerCase());
      if (!user || !verifyPassword(user, String(b.password || ''))) return sendJSON(res, 401, { error: 'Credenciales incorrectas' });
      const tok = makeSession(user.id, b.remember);
      setSessionCookie(res, tok);
      sendJSON(res, 200, { user: publicUser(user) });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/auth/logout') {
    const s = sessionFromCookie(cookie);
    if (s) { delete db.sessions[s.token]; persist(); }
    res.setHeader('Set-Cookie', 'anc_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return sendJSON(res, 200, { ok: true });
  }
  if (req.url === '/api/auth/me') {
    const s = sessionFromCookie(cookie);
    if (!s) return sendJSON(res, 200, { user: null });
    return sendJSON(res, 200, { user: publicUser(s.user) });
  }
  if (req.method === 'POST' && req.url === '/api/auth/forgot') {
    // Pide el correo; nunca revela si existe (prevención de enumeración).
    sendJSON(res, 200, { ok: true, note: 'Si el correo está registrado recibirás un enlace.' });
    return;
  }
  sendJSON(res, 404, { error: 'no existe' });
}
function requireUser(req, res) {
  const s = sessionFromCookie(req.headers.cookie);
  if (!s) { sendJSON(res, 401, { error: 'Autenticación requerida' }); return null; }
  return s.user;
}
function requireCe(req, res) {
  const u = requireUser(req, res);
  if (!u) return null;
  if (u.role !== 'ceo') { sendJSON(res, 403, { error: 'Acceso solo para el panel del CEO' }); return null; }
  return u;
}
function apiOrders(req, res) {
  const s = sessionFromCookie(req.headers.cookie);
  const u = s ? s.user : null;
  if (req.method === 'GET') {
    if (!u) return sendJSON(res, 200, { orders: [], user: null });
    const mine = db.orders.filter((o) => o.userId === u.id);
    return sendJSON(res, 200, { orders: mine, user: publicUser(u) });
  }
  if (req.method === 'POST') {
    readBody(req).then((b) => {
      const prod = catalogData().products.find((p) => p.slug === b.slug);
      if (!prod) return sendJSON(res, 404, { error: 'Producto no existe o fue despublicado' });
      const plan = prod.plans[b.plan];
      if (!plan) return sendJSON(res, 400, { error: 'Plan inválido' });
      const qty = Math.max(1, Math.min(10, +b.qty || 1));
      const currency = b.currency === 'USD' ? 'USD' : 'PEN';
      const amount = currency === 'PEN' ? plan.pricePEN * qty : plan.priceUSD * qty;
      if (plan.stock < qty && plan.stock > 0) return sendJSON(res, 409, { error: 'Stock insuficiente' });
      if (plan.stock <= 0 && prod.status === 'outofstock') return sendJSON(res, 409, { error: 'Agotado' });
      const method = b.method || 'whatsapp';
      const paymentRef = String(b.paymentRef || '').trim();
      const customerName = String(b.customerName || '').trim();
      if (method === 'binance' && !paymentRef) {
        return sendJSON(res, 400, { error: 'Ingresa tu Binance Order ID' });
      }
      if (method === 'wallet' && !u) {
        return sendJSON(res, 400, { error: 'Saldo interno requiere cuenta. Elige otro método para pedir por WhatsApp.' });
      }
      const order = {
        id: crypto.randomBytes(6).toString('hex').toUpperCase(),
        code: 'ANC-' + Date.now().toString(36).toUpperCase() + '-' + orderCounter(),
        userId: u ? u.id : 'guest',
        customerName: u ? u.email : (customerName || 'Cliente WhatsApp'),
        product: prod.slug, productName: prod.name,
        delivery: prod.delivery || 'instant',
        planLabel: plan.label, duration: plan.duration,
        qty, currency, amount,
        method,
        paymentRef,
        status: 'pending', // pending -> paid -> delivered -> done | failed
        createdAt: new Date().toISOString(),
        verified: false
      };
      // Verificación real: billetera (saldo en el backend) confirma de inmediato.
      if (method === 'wallet' && u) {
        if (u.wallet < amount) return sendJSON(res, 400, { error: 'Saldo insuficiente en tu billetera', need: amount - u.wallet, order });
        u.wallet -= amount; persist();
        order.status = 'paid'; order.verified = true;
        if (plan.stock > 0) { plan.stock -= qty; db.overrides.products = mergeProduct(db.overrides, prod.slug, { stock: plan.stock }); persist(); }
        if (prod.delivery === 'instant' && plan.stock + qty >= qty) { order.status = 'delivered'; order.login = deliveryCode(prod, plan); }
        db.orders.push(order); persist();
        return sendJSON(res, 200, { order, user: publicUser(u), whatsapp: getWhatsappNumber() });
      }
      db.orders.push(order); persist();
      sendJSON(res, 200, { order, user: u ? publicUser(u) : null, whatsapp: getWhatsappNumber(), note: 'Pedido enviado para atención y confirmación por WhatsApp.' });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  sendJSON(res, 405, { error: 'Método no permitido' });
}
let __oc = 0;
function orderCounter() { return (++__oc + db.orders.length).toString(36).toUpperCase(); }
function mergeProduct(overrides, slug, patch) {
  const list = (overrides.products || []).filter((e) => !(e.slug === slug && e.__deleted));
  const i = list.findIndex((e) => e.slug === slug);
  if (i >= 0) list[i] = { ...list[i], ...patch, __deleted: false };
  else list.push({ slug, ...patch });
  overrides.products = list;
  return list;
}
function mergeCategory(overrides, id, patch) {
  const list = (overrides.categories || []).filter((c) => !(c.id === id && c.__deleted));
  const i = list.findIndex((c) => c.id === id);
  if (i >= 0) list[i] = { ...list[i], ...patch, __deleted: false };
  else list.push({ id, ...patch });
  overrides.categories = list;
  return list;
}
function basePaymentMethods() {
  return [
    { id: 'binance', label: 'Binance Pay', ic: '◆', cls: 'anc-mi-binance', active: true, accountName: process.env.BINANCE_PAY_NAME || '', detail: process.env.BINANCE_PAY_ID || '', bonus: '', note: 'Solo se acreditarán pagos confirmados enviados a este Binance Pay ID.' },
    { id: 'yape', label: 'Yape', ic: 'Y', cls: 'anc-mi-yape', active: true, accountName: '', detail: process.env.YAPE_REFERENCE || '', bonus: '', note: 'Paga con Yape; verificamos tu operación por WhatsApp.' },
    { id: 'plin', label: 'Plin', ic: 'P', cls: 'anc-mi-plin', active: true, accountName: '', detail: process.env.PLIN_REFERENCE || '', bonus: '', note: 'Paga con Plin; verificamos tu operación por WhatsApp.' },
    { id: 'transfer', label: 'Transferencia', ic: '⇄', cls: 'anc-mi-wallet', active: true, accountName: '', detail: process.env.TRANSFER_ACCOUNT || '', bonus: '', note: 'Transferencia bancaria; envía tu comprobante por WhatsApp.' },
    { id: 'usdt', label: 'USDT', ic: '₮', cls: 'anc-mi-usdt', active: true, accountName: '', detail: process.env.USDT_TRC20_ADDRESS || process.env.USDT_BEP20_ADDRESS || '', trc20: process.env.USDT_TRC20_ADDRESS || '', bep20: process.env.USDT_BEP20_ADDRESS || '', bonus: '', note: 'Red TRC-20 o BEP-20; confirmación on-chain.' },
    { id: 'paypal', label: 'PayPal', ic: 'Pp', cls: 'anc-mi-plin', active: true, accountName: '', detail: process.env.PAYPAL_CLIENT_ID || '', bonus: '', note: 'Pago internacional por PayPal; coordinamos por WhatsApp.' }
  ];
}
function getPaymentMethods() {
  let list = basePaymentMethods();
  const ov = Array.isArray(db.overrides.paymentMethods) ? db.overrides.paymentMethods : [];
  for (const m of ov) {
    if (m.__deleted) { list = list.filter((x) => x.id !== m.id); continue; }
    const i = list.findIndex((x) => x.id === m.id);
    if (i >= 0) list[i] = { ...list[i], ...m, __deleted: false };
    else list.push({ ic: '💳', cls: 'anc-mi-wallet', accountName: '', detail: '', bonus: '', note: '', ...m, __deleted: false });
  }
  return list;
}
function mergePaymentMethod(overrides, id, patch) {
  const list = (overrides.paymentMethods || []).filter((m) => !(m.id === id && m.__deleted));
  const i = list.findIndex((m) => m.id === id);
  if (i >= 0) list[i] = { ...list[i], ...patch, __deleted: false };
  else list.push({ id, ...patch });
  overrides.paymentMethods = list;
  return list;
}
function deliveryCode(prod, plan) {
  return 'ANC·' + prod.slug.toUpperCase().slice(0, 3) + '·' + crypto.randomBytes(5).toString('hex').toUpperCase();
}
function apiWallet(req, res) {
  const u = requireUser(req, res);
  if (!u) return;
  if (req.url === '/api/wallet' && req.method === 'GET') return sendJSON(res, 200, { wallet: u.wallet, user: publicUser(u), topups: db.topups.filter((t) => t.userId === u.id) });
  if (req.url === '/api/wallet/topup' && req.method === 'POST') {
    readBody(req).then((b) => {
      const amt = +b.amount;
      if (!amt || amt < 10 || amt > 5000) return sendJSON(res, 400, { error: 'El monto debe estar entre 10 y 5000' });
      const method = b.method || 'yape';
      const paymentRef = String(b.paymentRef || '').trim();
      if (method === 'binance' && !paymentRef) {
        return sendJSON(res, 400, { error: 'Ingresa tu Binance Order ID' });
      }
      // La recarga solo cuenta al registrar una referencia de pago verificable;
      // aquí se abre la solicitud y queda pendiente de verificación del método.
      const ref = 'TR-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const topup = {
        ref,
        userId: u.id,
        email: u.email,
        amount: amt,
        currency: b.currency === 'USD' ? 'USD' : 'PEN',
        method,
        paymentRef,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      db.topups.push(topup);
      db.notifications.push({ userId: u.id, kind: 'wallet', text: `Recarga ${ref} por ${amt} ${topup.currency} pendiente de verificación.`, at: new Date().toISOString(), read: false });
      persist();
      sendJSON(res, 200, { ref, status: 'pending', topup, user: publicUser(u) });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  sendJSON(res, 404, { error: 'no existe' });
}
function apiNotifications(req, res) {
  const u = requireUser(req, res);
  if (!u) return;
  const mine = db.notifications.filter((n) => n.userId === u.id);
  sendJSON(res, 200, { notifications: mine });
}
function apiWarranty(req, res) {
  const u = requireUser(req, res);
  if (!u) return;
  if (req.method === 'GET') return sendJSON(res, 200, { claims: db.warranty.filter((w) => w.userId === u.id) });
  if (req.method === 'POST') {
    readBody(req).then((b) => {
      const order = db.orders.find((o) => o.code === b.orderCode && o.userId === u.id);
      if (!order) return sendJSON(res, 404, { error: 'Pedido no encontrado' });
      const claim = {
        orderCode: order.code,
        userId: u.id,
        email: u.email,
        product: order.productName,
        status: 'abierta',
        openedAt: new Date().toISOString(),
        reason: b.reason || ''
      };
      db.warranty.push(claim); persist();
      sendJSON(res, 200, { claim });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  sendJSON(res, 405, { error: 'Método no permitido' });
}

/* ---------- Panel CEO (autenticado y autorizado en el servidor) ---------- */
function apiAdmin(req, res) {
  const u = requireCe(req, res);
  if (!u) return;
  if (req.method === 'GET' && req.url === '/api/admin/overview') {
    const c = catalogData();
    const visible = c.products.filter((p) => p.status !== 'hidden');
    const sales = db.orders.reduce((s, o) => s + (o.status === 'pending' || o.status === 'failed' ? 0 : o.amount), 0);
    return sendJSON(res, 200, {
      products: visible.length,
      totalProducts: c.products.length,
      inStock: visible.filter((p) => p.stock > 0 && p.status === 'available').length,
      customers: db.users.filter((x) => x.role === 'customer').length,
      orders: db.orders.length,
      sales,
      warranty: db.warranty.filter((w) => w.status === 'abierta').length
    });
  }
  if (req.method === 'GET' && req.url === '/api/admin/products') {
    const c = catalogData(); return sendJSON(res, 200, { products: c.products, categories: c.categories });
  }
  if (req.method === 'POST' && req.url === '/api/admin/products') {
    readBody(req).then((b) => {
      const p = b.product || {};
      const slug = String(p.slug || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
      if (!slug) return sendJSON(res, 400, { error: 'El slug es obligatorio' });
      const existing = catalogData().products.find((x) => x.slug === slug);
      if (!existing && (!p.name || !Array.isArray(p.plans))) {
        return sendJSON(res, 400, { error: 'slug, name y plans son obligatorios' });
      }
      const patch = { ...p, slug };
      if (Array.isArray(patch.plans) && patch.plans.length) {
        patch.plans = patch.plans.map((pl, idx) => ({
          id: pl.id || 'p' + (idx + 1),
          label: String(pl.label || '1 mes').trim(),
          duration: String(pl.duration || pl.label || '1 mes').trim(),
          pricePEN: Math.max(0, +pl.pricePEN || 0),
          priceUSD: Math.max(0, +pl.priceUSD || 0),
          discount: Math.max(0, Math.min(95, +pl.discount || 0)),
          stock: Math.max(0, +pl.stock || 0)
        }));
        if (patch.stock === undefined) {
          patch.stock = patch.plans.reduce((m, pl) => Math.max(m, pl.stock), 0);
        }
      }
      if (!existing && patch.status === undefined) patch.status = 'available';
      db.overrides.products = mergeProduct(db.overrides, slug, patch);
      persist();
      const updated = catalogData().products.find((x) => x.slug === slug);
      sendJSON(res, 200, { ok: true, product: updated, published: updated ? updated.status !== 'hidden' : true });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/products/delete-bulk') {
    readBody(req).then((b) => {
      const slugs = b && b.all
        ? catalogData().products.map((x) => x.slug)
        : (Array.isArray(b && b.slugs) ? b.slugs.map((s) => String(s || '').trim()).filter(Boolean) : []);
      if (!slugs.length) return sendJSON(res, 400, { error: 'Selecciona al menos un producto para eliminar' });
      const delSet = new Set(slugs);
      db.overrides.products = (db.overrides.products || []).filter((e) => !delSet.has(e.slug));
      for (const s of delSet) db.overrides.products.push({ slug: s, __deleted: true, published: false });
      persist();
      const c = catalogData();
      sendJSON(res, 200, { ok: true, removed: delSet.size, products: c.products.length });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'DELETE') {
    const m = req.url.match(/^\/api\/admin\/products\/([\w-]+)$/);
    if (m) {
      db.overrides.products = (db.overrides.products || []).filter((e) => e.slug !== m[1]);
      db.overrides.products.push({ slug: m[1], __deleted: true, published: false });
      persist();
      return sendJSON(res, 200, { ok: true, slug: m[1], removed: true });
    }
    const mc = req.url.match(/^\/api\/admin\/categories\/([\w-]+)$/);
    if (mc) {
      db.overrides.categories = (db.overrides.categories || []).filter((c) => c.id !== mc[1]);
      db.overrides.categories.push({ id: mc[1], __deleted: true });
      persist();
      return sendJSON(res, 200, { ok: true, id: mc[1], removed: true });
    }
    const mm = req.url.match(/^\/api\/admin\/payment-methods\/([\w-]+)$/);
    if (mm) {
      db.overrides.paymentMethods = (db.overrides.paymentMethods || []).filter((x) => x.id !== mm[1]);
      db.overrides.paymentMethods.push({ id: mm[1], __deleted: true });
      persist();
      return sendJSON(res, 200, { ok: true, id: mm[1], methods: getPaymentMethods() });
    }
  }
  if (req.method === 'GET' && req.url === '/api/admin/categories') {
    const c = catalogData();
    const counts = {};
    for (const p of c.products) counts[p.category] = (counts[p.category] || 0) + 1;
    return sendJSON(res, 200, { categories: c.categories, counts });
  }
  if (req.method === 'POST' && req.url === '/api/admin/categories') {
    readBody(req).then((b) => {
      const cat = b.category || {};
      const id = String(cat.id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
      const name = String(cat.name || '').trim();
      const icon = String(cat.icon || '📁').trim() || '📁';
      const image = String(cat.image || '').trim();
      if (!id || !name) return sendJSON(res, 400, { error: 'ID y nombre son obligatorios' });
      db.overrides.categories = mergeCategory(db.overrides, id, { id, name, icon, image });
      persist();
      const c = catalogData();
      const counts = {};
      for (const p of c.products) counts[p.category] = (counts[p.category] || 0) + 1;
      sendJSON(res, 200, { ok: true, categories: c.categories, counts });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/orders') {
    sendJSON(res, 200, { orders: db.orders.map((o) => ({ ...o, customer: db.users.find((u2) => u2.id === o.userId)?.email || o.customerName || 'Cliente WhatsApp' })) });
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/whatsapp') {
    return sendJSON(res, 200, { whatsapp: getWhatsappNumber() });
  }
  if (req.method === 'POST' && req.url === '/api/admin/whatsapp') {
    readBody(req).then((b) => {
      db.overrides.whatsapp = String(b.whatsapp || '').replace(/\D/g, '');
      persist();
      sendJSON(res, 200, { ok: true, whatsapp: getWhatsappNumber() });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/orders/update') {
    readBody(req).then((b) => {
      const o = db.orders.find((x) => x.code === b.code);
      if (!o) return sendJSON(res, 404, { error: 'Pedido no existe' });
      const valid = ['pending', 'paid', 'delivered', 'done', 'failed'];
      if (b.status && !valid.includes(b.status)) return sendJSON(res, 400, { error: 'Estado inválido' });
      if (b.status) {
        o.status = b.status;
        o.verified = (b.status === 'paid' || b.status === 'delivered' || b.status === 'done');
      }
      if (b.login !== undefined) o.login = String(b.login).trim();
      if ((o.status === 'delivered' || o.status === 'done') && !o.login) {
        const prod = catalogData().products.find((p) => p.slug === o.product) || { slug: o.product || 'ANC' };
        o.login = deliveryCode(prod, {});
      }
      db.notifications.push({
        userId: o.userId,
        kind: 'order',
        text: `Tu pedido ${o.code} pasó a estado "${o.status}"${o.login ? ' · Login: ' + o.login : ''}.`,
        at: new Date().toISOString(),
        read: false
      });
      persist();
      sendJSON(res, 200, { ok: true, order: o });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/customers') {
    const customers = db.users.filter((x) => x.role === 'customer').map((x) => {
      const ords = db.orders.filter((o) => o.userId === x.id);
      return { ...publicUser(x), ordersCount: ords.length };
    });
    sendJSON(res, 200, { customers });
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/customers/wallet') {
    readBody(req).then((b) => {
      const cust = db.users.find((x) => x.id === b.id && x.role === 'customer');
      if (!cust) return sendJSON(res, 404, { error: 'Cliente no encontrado' });
      const amt = Number(b.amount);
      if (!Number.isFinite(amt)) return sendJSON(res, 400, { error: 'Monto inválido' });
      if (b.mode === 'set') cust.wallet = Math.max(0, amt);
      else cust.wallet = Math.max(0, (cust.wallet || 0) + amt);
      db.notifications.push({
        userId: cust.id,
        kind: 'wallet',
        text: `Tu saldo fue actualizado por administración. Saldo actual: ${cust.wallet}.`,
        at: new Date().toISOString(),
        read: false
      });
      persist();
      sendJSON(res, 200, { ok: true, customer: publicUser(cust) });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/payments') {
    const payments = db.orders.map((o) => ({
      code: o.code,
      customer: db.users.find((u2) => u2.id === o.userId)?.email || '?',
      amount: o.amount,
      currency: o.currency,
      method: o.method,
      paymentRef: o.paymentRef || '',
      status: o.status,
      verified: o.verified,
      at: o.createdAt
    }));
    const topups = db.topups.map((t) => ({
      ...t,
      customer: db.users.find((u2) => u2.id === t.userId)?.email || t.email || '?'
    }));
    sendJSON(res, 200, { payments, topups, paymentMethods: getPaymentMethods() });
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/payment-methods') {
    readBody(req).then((b) => {
      const m = b.method || {};
      const id = String(m.id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
      const label = String(m.label || '').trim();
      if (!id || !label) return sendJSON(res, 400, { error: 'ID y nombre son obligatorios' });
      const patch = {
        id,
        label,
        ic: String(m.ic || '💳').trim() || '💳',
        cls: String(m.cls || 'anc-mi-wallet').trim(),
        active: Boolean(m.active),
        accountName: String(m.accountName || '').trim(),
        detail: String(m.detail || '').trim(),
        trc20: String(m.trc20 || '').trim(),
        bep20: String(m.bep20 || '').trim(),
        bonus: String(m.bonus || '').trim(),
        note: String(m.note || '').trim()
      };
      db.overrides.paymentMethods = mergePaymentMethod(db.overrides, id, patch);
      persist();
      sendJSON(res, 200, { ok: true, methods: getPaymentMethods() });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/verify-payment') {
    readBody(req).then((b) => {
      const o = db.orders.find((x) => x.code === b.code);
      if (!o) return sendJSON(res, 404, { error: 'Pedido no existe' });
      // La verificación del proveedor/transferencia se registra aquí; el pedido pasa a "paid".
      o.verified = true; o.status = o.status === 'pending' ? 'paid' : o.status;
      const prod = catalogData().products.find((p) => p.slug === o.product);
      const isInstant = o.delivery === 'instant' || (prod && prod.delivery === 'instant');
      if (o.status === 'paid' && isInstant) {
        o.status = 'delivered';
        if (!o.login) o.login = deliveryCode(prod || { slug: o.product || 'ANC' }, {});
      }
      persist();
      db.notifications.push({ userId: o.userId, kind: 'order', text: `Tu pedido ${o.code} fue verificado y está ${o.status === 'delivered' ? 'entregado' : 'pagado'}.`, at: new Date().toISOString(), read: false });
      persist();
      sendJSON(res, 200, { ok: true, order: o });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/topups/verify') {
    readBody(req).then((b) => {
      const t = db.topups.find((x) => x.ref === b.ref && x.status === 'pending');
      if (!t) return sendJSON(res, 404, { error: 'Recarga pendiente no encontrada' });
      const cust = db.users.find((x) => x.id === t.userId);
      if (b.action === 'reject') {
        t.status = 'rejected';
        t.resolvedAt = new Date().toISOString();
        if (cust) db.notifications.push({ userId: cust.id, kind: 'wallet', text: `Tu recarga ${t.ref} fue rechazada.`, at: new Date().toISOString(), read: false });
        persist();
        return sendJSON(res, 200, { ok: true, topup: t });
      }
      t.status = 'approved';
      t.resolvedAt = new Date().toISOString();
      if (cust) {
        cust.wallet = (cust.wallet || 0) + t.amount;
        db.notifications.push({ userId: cust.id, kind: 'wallet', text: `Tu recarga ${t.ref} por ${t.amount} ${t.currency} fue aprobada y acreditada.`, at: new Date().toISOString(), read: false });
      }
      persist();
      sendJSON(res, 200, { ok: true, topup: t, wallet: cust ? cust.wallet : 0 });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/banners') return sendJSON(res, 200, { items: db.overrides.banners || [] });
  if (req.method === 'POST' && req.url === '/api/admin/banners') {
    readBody(req).then((b) => { db.overrides.banners = Array.isArray(b.items) ? b.items : []; persist(); sendJSON(res, 200, { ok: true, items: db.overrides.banners }); }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/premium-plans') return sendJSON(res, 200, { items: db.overrides.premiumPlans || [] });
  if (req.method === 'POST' && req.url === '/api/admin/premium-plans') {
    readBody(req).then((b) => {
      db.overrides.premiumPlans = Array.isArray(b.items) ? b.items.slice(0, 6) : [];
      persist();
      sendJSON(res, 200, { ok: true, items: db.overrides.premiumPlans });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/export-json') {
    const c = catalogData();
    return sendJSON(res, 200, {
      exportedAt: new Date().toISOString(),
      overrides: db.overrides,
      categories: c.categories,
      products: c.products
    });
  }
  if (req.method === 'POST' && req.url === '/api/admin/import-json') {
    readBody(req).then((b) => {
      let added = 0;
      let updated = 0;
      const beforeSlugs = new Set(catalogData().products.map((x) => x.slug));
      const importProd = (p) => {
        if (!p || typeof p !== 'object') return;
        const slug = String(p.slug || p.name || '').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
        if (!slug) return;
        const clean = { ...p, slug };
        delete clean.__deleted;
        if (beforeSlugs.has(slug)) updated += 1;
        else { added += 1; beforeSlugs.add(slug); }
        db.overrides.products = mergeProduct(db.overrides, slug, clean);
      };
      if (Array.isArray(b)) {
        for (const p of b) importProd(p);
      } else if (b && typeof b === 'object') {
        const src = (b.overrides && typeof b.overrides === 'object') ? b.overrides : b;
        const prodList = Array.isArray(src.products) ? src.products : (Array.isArray(src.items) ? src.items : null);
        if (prodList) {
          for (const p of prodList) importProd(p);
        } else if (src.slug || src.name) {
          importProd(src);
        }
        if (Array.isArray(src.categories)) {
          for (const c of src.categories) {
            if (!c || !c.id) continue;
            const cleanC = { ...c };
            delete cleanC.__deleted;
            db.overrides.categories = mergeCategory(db.overrides, String(c.id).trim().toLowerCase(), cleanC);
          }
        }
        if (Array.isArray(src.paymentMethods)) {
          for (const pm of src.paymentMethods) {
            if (!pm || !pm.id) continue;
            const cleanPm = { ...pm };
            delete cleanPm.__deleted;
            db.overrides.paymentMethods = mergePaymentMethod(db.overrides, String(pm.id).trim().toLowerCase(), cleanPm);
          }
        }
        if (Array.isArray(src.banners) && src.banners.length) db.overrides.banners = src.banners;
        if (Array.isArray(src.premiumPlans) && src.premiumPlans.length) db.overrides.premiumPlans = src.premiumPlans.slice(0, 6);
        if (src.whatsapp !== undefined && String(src.whatsapp).trim()) db.overrides.whatsapp = String(src.whatsapp || '').replace(/\D/g, '');
      } else {
        return sendJSON(res, 400, { error: 'Formato JSON no válido' });
      }
      persist();
      const c = catalogData();
      sendJSON(res, 200, { ok: true, added, updated, products: c.products.length, categories: c.categories.length });
    }).catch(() => sendJSON(res, 400, { error: 'JSON inválido' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/api/admin/warranty') {
    const claims = db.warranty.map((w) => {
      const ord = db.orders.find((o) => o.code === w.orderCode);
      const cust = w.email || (ord && db.users.find((u2) => u2.id === ord.userId)?.email) || '?';
      return { ...w, customer: cust };
    });
    sendJSON(res, 200, { claims });
    return;
  }
  if (req.method === 'POST' && req.url === '/api/admin/warranty') {
    readBody(req).then((b) => {
      const w = db.warranty.find((x) => x.orderCode === b.orderCode && x.status === 'abierta');
      if (!w) return sendJSON(res, 404, { error: 'Solicitud no existe' });
      w.status = b.resolve === 'reembolso' ? 'reembolsada' : 'resuelta';
      w.closedAt = new Date().toISOString();
      const ord = db.orders.find((o) => o.code === w.orderCode);
      const uid = w.userId || (ord && ord.userId);
      if (b.resolve === 'reembolso' && ord && uid) {
        const cust = db.users.find((x) => x.id === uid);
        if (cust) cust.wallet = (cust.wallet || 0) + ord.amount;
      }
      if (uid) {
        db.notifications.push({
          userId: uid,
          kind: 'order',
          text: `Tu garantía del pedido ${w.orderCode} fue ${w.status === 'reembolsada' ? 'reembolsada a tu billetera' : 'resuelta'}.`,
          at: new Date().toISOString(),
          read: false
        });
      }
      persist();
      sendJSON(res, 200, { claim: w });
    }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
    return;
  }
  sendJSON(res, 404, { error: 'no existe' });
}
function apiSupport(req, res) {
  if (req.method !== 'POST') { sendJSON(res, 405, { error: 'Método no permitido' }); return; }
  readBody(req).then((b) => {
    const email = String(b.email || '').trim();
    if (!email || !String(b.message || '').trim()) return sendJSON(res, 400, { error: 'Correo y mensaje son obligatorios' });
    const u = sessionFromCookie(req.headers.cookie);
    const id = crypto.randomBytes(6).toString('hex').toUpperCase();
    db.notifications.push({
      userId: u ? u.user.id : null,
      kind: 'support',
      ref: id,
      text: 'Solicitud de soporte #' + id + ' recibida: ' + (b.subject || 'Otro'),
      at: new Date().toISOString(),
      read: false
    });
    persist();
    sendJSON(res, 200, { ref: id, note: 'Te responderemos por correo.' });
  }).catch(() => sendJSON(res, 400, { error: 'Solicitud inválida' }));
}

/* ---------------- Servidor ---------------- */
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;
  try {
    if (p.startsWith('/api/')) {
      if (p.startsWith('/api/catalog')) return sendJSON(res, 200, await apiCatalog());
      if (p === '/api/payment-methods') return sendJSON(res, 200, { methods: getPaymentMethods().filter((m) => m.active) });
      if (p.startsWith('/api/auth')) return apiAuth(req, res);
      if (p.startsWith('/api/orders')) return apiOrders(req, res);
      if (p.startsWith('/api/wallet')) return apiWallet(req, res);
      if (p.startsWith('/api/notifications')) return apiNotifications(req, res);
      if (p.startsWith('/api/warranty')) return apiWarranty(req, res);
      if (p.startsWith('/api/admin')) return apiAdmin(req, res);
      if (p.startsWith('/api/support')) {
        if (req.method === 'GET') {
          const u = requireUser(req, res);
          if (!u) return sendJSON(res, 200, { requests: [] });
          return sendJSON(res, 200, { requests: db.notifications.filter((n) => n.userId === u.id && (n.kind === 'support' || n.kind === 'order' || n.kind === 'wallet')) });
        }
        return apiSupport(req, res);
      }
      return sendJSON(res, 404, { error: 'no existe' });
    }
    if (p === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://astronovacode.example/</loc></url><url><loc>https://astronovacode.example/products</loc></url></urlset>');
      return;
    }
    if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('User-agent: *\nAllow: /\nDisallow: /panel-privado-ceo\nSitemap: /sitemap.xml\n'); return; }
    // /product/:slug
    if (p.startsWith('/product/') && p.split('/').length === 3) {
      const slug = p.split('/')[2];
      const prod = catalogData().products.find((x) => x.slug === slug && x.status !== 'hidden');
      if (prod) return servePage(res, 'product');
      res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404'); return;
    }
    if (PAGES[p]) return servePage(res, PAGES[p]);
    return serveStatic(req, res, p);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end('500');
  }
});
server.listen(PORT, () => {
  console.log('Astro Nova Code en http://localhost:' + PORT);
  const ceo = ceoCredentials();
  if (!ceo) console.log('AVISO: el CEO no está configurado. Define CEO_EMAIL y CEO_PASSWORD en .env para habilitar /panel-privado-ceo.');
});
module.exports = { server, registerUser, ceoCredentials };
