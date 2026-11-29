import crypto from 'node:crypto';
import catalogMod from './public/data/catalog.js';

const PAGES = {
  '/': 'index', '/shop': 'index', '/products': 'products', '/best-sellers': 'best-sellers',
  '/checkout': 'checkout', '/login': 'login', '/register': 'register',
  '/account': 'account', '/account/orders': 'account-orders', '/account/wallet': 'account-wallet',
  '/account/payments': 'account-payments', '/account/warranty': 'account-warranty',
  '/account/settings': 'account-settings', '/support': 'support', '/about': 'about',
  '/terms': 'terms', '/privacy': 'privacy', '/refund': 'refund',
  '/panel-privado-ceo': 'panel-ceo'
};

function json(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders }
  });
}

async function readJson(request) {
  try {
    const text = await request.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return null;
  }
}

async function getKV(env, key, fallback) {
  if (!env.ANC_DATA) return fallback;
  const val = await env.ANC_DATA.get(key, 'json');
  return val == null ? fallback : val;
}

async function putKV(env, key, val) {
  if (!env.ANC_DATA) return;
  await env.ANC_DATA.put(key, JSON.stringify(val));
}

function getSecret(env) {
  return env.SESSION_SECRET || env.CEO_PASSWORD || 'anc-cf-worker-secret';
}

function signToken(payload, env) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret(env)).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token, env) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret(env)).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sessionUser(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(/anc_session=([^;]+)/);
  if (!m) return null;
  return verifyToken(decodeURIComponent(m[1]), env);
}

function setSessionCookieHeader(token) {
  return `anc_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${60 * 60 * 12}`;
}

function getBaseCatalog() {
  if (globalThis.ANCCatalog && globalThis.ANCCatalog.PRODUCTS) return globalThis.ANCCatalog;
  if (catalogMod && catalogMod.ANCCatalog) return catalogMod.ANCCatalog;
  return { CATEGORIES: [], PRODUCTS: [] };
}

function mergeCatalog(overrides) {
  const base = getBaseCatalog();
  let products = base.PRODUCTS.map((p) => ({ ...p }));
  const ovP = Array.isArray(overrides.products) ? overrides.products : [];
  for (const edit of ovP) {
    if (edit.__deleted) { products = products.filter((p) => p.slug !== edit.slug); continue; }
    const i = products.findIndex((p) => p.slug === edit.slug);
    if (i >= 0) products[i] = { ...products[i], ...edit };
    else products.push(edit);
  }
  let categories = base.CATEGORIES.map((c) => ({ ...c }));
  const ovC = Array.isArray(overrides.categories) ? overrides.categories : [];
  for (const c of ovC) {
    if (c.__deleted) { categories = categories.filter((x) => x.id !== c.id); continue; }
    const i = categories.findIndex((x) => x.id === c.id);
    if (i >= 0) categories[i] = { ...categories[i], ...c };
    else categories.push(c);
  }
  const banners = Array.isArray(overrides.banners) ? overrides.banners : [];
  return { categories, products, banners };
}

function mergeItem(list, keyName, keyVal, patch) {
  const clean = (list || []).filter((x) => !(x[keyName] === keyVal && x.__deleted));
  const i = clean.findIndex((x) => x[keyName] === keyVal);
  if (i >= 0) clean[i] = { ...clean[i], ...patch, __deleted: false };
  else clean.push({ [keyName]: keyVal, ...patch });
  return clean;
}

function basePaymentMethods(env) {
  return [
    { id: 'binance', label: 'Binance Pay', ic: '◆', cls: 'anc-mi-binance', active: true, accountName: env.BINANCE_PAY_NAME || '', detail: env.BINANCE_PAY_ID || '', bonus: '', note: 'Solo se acreditarán pagos confirmados enviados a este Binance Pay ID.' },
    { id: 'yape', label: 'Yape', ic: 'Y', cls: 'anc-mi-yape', active: true, accountName: '', detail: env.YAPE_REFERENCE || '', bonus: '', note: 'Paga con Yape; verificamos tu operación por WhatsApp.' },
    { id: 'plin', label: 'Plin', ic: 'P', cls: 'anc-mi-plin', active: true, accountName: '', detail: env.PLIN_REFERENCE || '', bonus: '', note: 'Paga con Plin; verificamos tu operación por WhatsApp.' },
    { id: 'transfer', label: 'Transferencia', ic: '⇄', cls: 'anc-mi-wallet', active: true, accountName: '', detail: env.TRANSFER_ACCOUNT || '', bonus: '', note: 'Transferencia bancaria; envía tu comprobante por WhatsApp.' },
    { id: 'usdt', label: 'USDT', ic: '₮', cls: 'anc-mi-usdt', active: true, accountName: '', detail: env.USDT_TRC20_ADDRESS || env.USDT_BEP20_ADDRESS || '', trc20: env.USDT_TRC20_ADDRESS || '', bep20: env.USDT_BEP20_ADDRESS || '', bonus: '', note: 'Red TRC-20 o BEP-20; confirmación on-chain.' },
    { id: 'paypal', label: 'PayPal', ic: 'Pp', cls: 'anc-mi-plin', active: true, accountName: '', detail: env.PAYPAL_CLIENT_ID || '', bonus: '', note: 'Pago internacional por PayPal; coordinamos por WhatsApp.' }
  ];
}

function getPaymentMethods(overrides, env) {
  let list = basePaymentMethods(env);
  const ov = Array.isArray(overrides.paymentMethods) ? overrides.paymentMethods : [];
  for (const m of ov) {
    if (m.__deleted) { list = list.filter((x) => x.id !== m.id); continue; }
    const i = list.findIndex((x) => x.id === m.id);
    if (i >= 0) list[i] = { ...list[i], ...m, __deleted: false };
    else list.push({ ic: '💳', cls: 'anc-mi-wallet', accountName: '', detail: '', bonus: '', note: '', ...m, __deleted: false });
  }
  return list;
}

function getWhatsappNumber(overrides, env) {
  const raw = (overrides && overrides.whatsapp != null ? overrides.whatsapp : env.WHATSAPP_NUMBER) || '';
  return String(raw).replace(/\D/g, '');
}

async function servePage(pageKey, request, env) {
  const target = new URL(`/pages/${pageKey}.html`, request.url);
  const res = await env.ASSETS.fetch(new Request(target, { method: 'GET', headers: request.headers }));
  if (!res.ok) return new Response(`404 — ${pageKey}`, { status: 404 });
  return new Response(res.body, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const method = request.method;

    if (p.startsWith('/api/')) {
      const overrides = await getKV(env, 'overrides', { products: [], categories: [], banners: [], paymentMethods: [], premiumPlans: [] });

      if (p === '/api/catalog') {
        const c = mergeCatalog(overrides);
        const visible = c.products.filter((x) => x.status !== 'hidden');
        return json({
          categories: c.categories,
          products: visible,
          banners: c.banners,
          whatsapp: getWhatsappNumber(overrides, env),
          premiumPlans: Array.isArray(overrides.premiumPlans) && overrides.premiumPlans.length ? overrides.premiumPlans : null,
          counts: { total: visible.length, inStock: visible.filter((x) => x.status === 'available' && x.stock > 0).length }
        });
      }

      if (p === '/api/payment-methods') {
        return json({ methods: getPaymentMethods(overrides, env).filter((m) => m.active) });
      }

      if (p === '/api/auth/login' && method === 'POST') {
        const b = await readJson(request);
        if (!b) return json({ error: 'Solicitud inválida' }, 400);
        const email = String(b.email || '').trim().toLowerCase();
        const pass = String(b.password || '');
        if (!env.CEO_EMAIL || !env.CEO_PASSWORD) return json({ error: 'CEO no configurado' }, 500);
        if (email !== env.CEO_EMAIL.toLowerCase() || pass !== env.CEO_PASSWORD) {
          return json({ error: 'Credenciales incorrectas' }, 401);
        }
        const user = { id: 'ceo', email, role: 'ceo', wallet: 0 };
        const tok = signToken({ ...user, exp: Date.now() + 1000 * 60 * 60 * 12 }, env);
        return json({ user }, 200, { 'Set-Cookie': setSessionCookieHeader(tok) });
      }

      if (p === '/api/auth/logout' && method === 'POST') {
        return json({ ok: true }, 200, { 'Set-Cookie': 'anc_session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0' });
      }

      if (p === '/api/auth/me') {
        const u = sessionUser(request, env);
        return json({ user: u ? { id: u.id, email: u.email, role: u.role, wallet: 0 } : null });
      }

      if (p.startsWith('/api/orders')) {
        const orders = await getKV(env, 'orders', []);
        const u = sessionUser(request, env);
        if (method === 'GET') {
          return json({ orders: u ? orders.filter((o) => o.userId === u.id) : [], user: u });
        }
        if (method === 'POST') {
          const b = await readJson(request);
          if (!b) return json({ error: 'Solicitud inválida' }, 400);
          const c = mergeCatalog(overrides);
          const prod = c.products.find((x) => x.slug === b.slug);
          if (!prod) return json({ error: 'Producto no existe o fue despublicado' }, 404);
          const plan = prod.plans[b.plan];
          if (!plan) return json({ error: 'Plan inválido' }, 400);
          const qty = Math.max(1, Math.min(10, +b.qty || 1));
          const currency = b.currency === 'USD' ? 'USD' : 'PEN';
          const amount = currency === 'PEN' ? plan.pricePEN * qty : plan.priceUSD * qty;
          if (plan.stock < qty && plan.stock > 0) return json({ error: 'Stock insuficiente' }, 409);
          if (plan.stock <= 0 && prod.status === 'outofstock') return json({ error: 'Agotado' }, 409);
          const payMethod = b.method || 'whatsapp';
          const paymentRef = String(b.paymentRef || '').trim();
          const customerName = String(b.customerName || '').trim();
          if (payMethod === 'binance' && !paymentRef) return json({ error: 'Ingresa tu Binance Order ID' }, 400);
          if (payMethod === 'wallet') return json({ error: 'Saldo interno requiere cuenta.' }, 400);

          const order = {
            id: crypto.randomBytes(6).toString('hex').toUpperCase(),
            code: 'ANC-' + Date.now().toString(36).toUpperCase() + '-' + (orders.length + 1).toString(36).toUpperCase(),
            userId: u ? u.id : 'guest',
            customerName: u ? u.email : (customerName || 'Cliente WhatsApp'),
            product: prod.slug, productName: prod.name,
            delivery: prod.delivery || 'instant',
            planLabel: plan.label, duration: plan.duration,
            qty, currency, amount,
            method: payMethod,
            paymentRef,
            status: 'pending',
            createdAt: new Date().toISOString(),
            verified: false
          };
          orders.push(order);
          await putKV(env, 'orders', orders);
          return json({ order, user: u, whatsapp: getWhatsappNumber(overrides, env) });
        }
        return json({ error: 'Método no permitido' }, 405);
      }

      if (p.startsWith('/api/admin')) {
        const u = sessionUser(request, env);
        if (!u) return json({ error: 'Inicia sesión' }, 401);
        if (u.role !== 'ceo') return json({ error: 'Solo CEO' }, 403);

        const orders = await getKV(env, 'orders', []);
        const warranty = await getKV(env, 'warranty', []);

        if (p === '/api/admin/overview') {
          const c = mergeCatalog(overrides);
          const vis = c.products.filter((x) => x.status !== 'hidden');
          const paid = orders.filter((o) => o.verified);
          return json({
            sales: paid.reduce((s, o) => s + (o.amount || 0), 0),
            products: vis.length,
            inStock: vis.filter((x) => x.status === 'available' && x.stock > 0).length,
            orders: orders.length,
            pendingOrders: orders.filter((o) => o.status === 'pending' || o.status === 'paid').length,
            openWarranty: warranty.filter((w) => w.status === 'abierta').length,
            customers: 1
          });
        }

        if (p === '/api/admin/products' && method === 'GET') {
          const c = mergeCatalog(overrides);
          return json({ products: c.products, categories: c.categories });
        }
        if (p === '/api/admin/products' && method === 'POST') {
          const b = await readJson(request);
          if (!b) return json({ error: 'Solicitud inválida' }, 400);
          const prod = b.product || {};
          const slug = String(prod.slug || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
          if (!slug) return json({ error: 'El slug es obligatorio' }, 400);
          const existing = mergeCatalog(overrides).products.find((x) => x.slug === slug);
          if (!existing && (!prod.name || !Array.isArray(prod.plans))) return json({ error: 'slug, name y plans son obligatorios' }, 400);
          const patch = { ...prod, slug };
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
            if (patch.stock === undefined) patch.stock = patch.plans.reduce((m, pl) => Math.max(m, pl.stock), 0);
          }
          if (!existing && patch.status === undefined) patch.status = 'available';
          overrides.products = mergeItem(overrides.products, 'slug', slug, patch);
          await putKV(env, 'overrides', overrides);
          const updated = mergeCatalog(overrides).products.find((x) => x.slug === slug);
          return json({ ok: true, product: updated, published: updated ? updated.status !== 'hidden' : true });
        }

        if (p === '/api/admin/products/delete-bulk' && method === 'POST') {
          const b = await readJson(request);
          const slugs = b && b.all
            ? mergeCatalog(overrides).products.map((x) => x.slug)
            : (Array.isArray(b && b.slugs) ? b.slugs.map((s) => String(s || '').trim()).filter(Boolean) : []);
          if (!slugs.length) return json({ error: 'Selecciona al menos un producto para eliminar' }, 400);
          const delSet = new Set(slugs);
          overrides.products = (overrides.products || []).filter((e) => !delSet.has(e.slug));
          for (const s of delSet) overrides.products.push({ slug: s, __deleted: true, published: false });
          await putKV(env, 'overrides', overrides);
          const c = mergeCatalog(overrides);
          return json({ ok: true, removed: delSet.size, products: c.products.length });
        }

        const delProd = p.match(/^\/api\/admin\/products\/([\w-]+)$/);
        if (delProd && method === 'DELETE') {
          overrides.products = (overrides.products || []).filter((e) => e.slug !== delProd[1]);
          overrides.products.push({ slug: delProd[1], __deleted: true, published: false });
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, slug: delProd[1], removed: true });
        }

        if (p === '/api/admin/categories' && method === 'GET') {
          const c = mergeCatalog(overrides);
          const counts = {};
          for (const pr of c.products) counts[pr.category] = (counts[pr.category] || 0) + 1;
          return json({ categories: c.categories, counts });
        }
        if (p === '/api/admin/categories' && method === 'POST') {
          const b = await readJson(request);
          const cat = (b && b.category) || {};
          const id = String(cat.id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
          const name = String(cat.name || '').trim();
          const icon = String(cat.icon || '📁').trim() || '📁';
          const image = String(cat.image || '').trim();
          if (!id || !name) return json({ error: 'ID y nombre son obligatorios' }, 400);
          overrides.categories = mergeItem(overrides.categories, 'id', id, { id, name, icon, image });
          await putKV(env, 'overrides', overrides);
          const c = mergeCatalog(overrides);
          const counts = {};
          for (const pr of c.products) counts[pr.category] = (counts[pr.category] || 0) + 1;
          return json({ ok: true, categories: c.categories, counts });
        }
        const delCat = p.match(/^\/api\/admin\/categories\/([\w-]+)$/);
        if (delCat && method === 'DELETE') {
          overrides.categories = (overrides.categories || []).filter((c) => c.id !== delCat[1]);
          overrides.categories.push({ id: delCat[1], __deleted: true });
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, id: delCat[1], removed: true });
        }

        if (p === '/api/admin/orders' && method === 'GET') {
          return json({ orders: orders.map((o) => ({ ...o, customer: o.customerName || 'Cliente WhatsApp' })) });
        }
        if (p === '/api/admin/orders/update' && method === 'POST') {
          const b = await readJson(request);
          const o = b && orders.find((x) => x.code === b.code);
          if (!o) return json({ error: 'Pedido no existe' }, 404);
          if (b.status) {
            o.status = b.status;
            o.verified = (b.status === 'paid' || b.status === 'delivered' || b.status === 'done');
          }
          if (b.login !== undefined) o.login = String(b.login).trim();
          await putKV(env, 'orders', orders);
          return json({ ok: true, order: o });
        }

        if (p === '/api/admin/whatsapp' && method === 'GET') return json({ whatsapp: getWhatsappNumber(overrides, env) });
        if (p === '/api/admin/whatsapp' && method === 'POST') {
          const b = await readJson(request);
          overrides.whatsapp = String((b && b.whatsapp) || '').replace(/\D/g, '');
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, whatsapp: getWhatsappNumber(overrides, env) });
        }

        if (p === '/api/admin/customers') return json({ customers: [] });
        if (p === '/api/admin/payments') {
          return json({
            payments: orders.map((o) => ({ code: o.code, customer: o.customerName || 'Cliente WhatsApp', amount: o.amount, currency: o.currency, method: o.method, paymentRef: o.paymentRef || '', status: o.status, verified: o.verified, createdAt: o.createdAt })),
            topups: [],
            paymentMethods: getPaymentMethods(overrides, env)
          });
        }
        if (p === '/api/admin/payment-methods' && method === 'GET') return json({ methods: getPaymentMethods(overrides, env) });
        if (p === '/api/admin/payment-methods' && method === 'POST') {
          const b = await readJson(request);
          const pm = (b && b.method) || {};
          const id = String(pm.id || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
          const label = String(pm.label || '').trim();
          if (!id || !label) return json({ error: 'ID y nombre son obligatorios' }, 400);
          overrides.paymentMethods = mergeItem(overrides.paymentMethods, 'id', id, {
            id, label,
            ic: String(pm.ic || '💳').trim() || '💳',
            cls: String(pm.cls || '').trim() || undefined,
            active: pm.active !== false && pm.active !== 'false',
            accountName: String(pm.accountName || '').trim(),
            detail: String(pm.detail || '').trim(),
            trc20: String(pm.trc20 || '').trim(),
            bep20: String(pm.bep20 || '').trim(),
            bonus: String(pm.bonus || '').trim(),
            note: String(pm.note || '').trim()
          });
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, methods: getPaymentMethods(overrides, env) });
        }
        const delPm = p.match(/^\/api\/admin\/payment-methods\/([\w-]+)$/);
        if (delPm && method === 'DELETE') {
          overrides.paymentMethods = (overrides.paymentMethods || []).filter((x) => x.id !== delPm[1]);
          overrides.paymentMethods.push({ id: delPm[1], __deleted: true });
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, id: delPm[1], methods: getPaymentMethods(overrides, env) });
        }

        if (p === '/api/admin/verify-payment' && method === 'POST') {
          const b = await readJson(request);
          const o = b && orders.find((x) => x.code === b.code);
          if (!o) return json({ error: 'Pedido no existe' }, 404);
          o.verified = true;
          o.status = 'paid';
          await putKV(env, 'orders', orders);
          return json({ ok: true, order: o });
        }

        if (p === '/api/admin/banners' && method === 'GET') return json({ items: overrides.banners || [] });
        if (p === '/api/admin/banners' && method === 'POST') {
          const b = await readJson(request);
          overrides.banners = (b && Array.isArray(b.items)) ? b.items : [];
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, items: overrides.banners });
        }

        if (p === '/api/admin/premium-plans' && method === 'GET') return json({ items: overrides.premiumPlans || [] });
        if (p === '/api/admin/premium-plans' && method === 'POST') {
          const b = await readJson(request);
          overrides.premiumPlans = (b && Array.isArray(b.items)) ? b.items.slice(0, 6) : [];
          await putKV(env, 'overrides', overrides);
          return json({ ok: true, items: overrides.premiumPlans });
        }

        if (p === '/api/admin/export-json' && method === 'GET') {
          const c = mergeCatalog(overrides);
          return json({
            exportedAt: new Date().toISOString(),
            overrides,
            categories: c.categories,
            products: c.products
          });
        }

        if (p === '/api/admin/import-json' && method === 'POST') {
          const b = await readJson(request);
          if (!b) return json({ error: 'JSON inválido' }, 400);
          let added = 0;
          let updated = 0;
          const beforeSlugs = new Set(mergeCatalog(overrides).products.map((x) => x.slug));
          const importProd = (pr) => {
            if (!pr || typeof pr !== 'object') return;
            const slug = String(pr.slug || pr.name || '').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
            if (!slug) return;
            const clean = { ...pr, slug };
            delete clean.__deleted;
            if (beforeSlugs.has(slug)) updated += 1;
            else { added += 1; beforeSlugs.add(slug); }
            overrides.products = mergeItem(overrides.products, 'slug', slug, clean);
          };
          if (Array.isArray(b)) {
            for (const pr of b) importProd(pr);
          } else if (typeof b === 'object') {
            const src = (b.overrides && typeof b.overrides === 'object') ? b.overrides : b;
            const prodList = Array.isArray(src.products) ? src.products : (Array.isArray(src.items) ? src.items : null);
            if (prodList) {
              for (const pr of prodList) importProd(pr);
            } else if (src.slug || src.name) {
              importProd(src);
            }
            if (Array.isArray(src.categories)) {
              for (const c of src.categories) {
                if (!c || !c.id) continue;
                const cleanC = { ...c };
                delete cleanC.__deleted;
                overrides.categories = mergeItem(overrides.categories, 'id', String(c.id).trim().toLowerCase(), cleanC);
              }
            }
            if (Array.isArray(src.paymentMethods)) {
              for (const pm of src.paymentMethods) {
                if (!pm || !pm.id) continue;
                const cleanPm = { ...pm };
                delete cleanPm.__deleted;
                overrides.paymentMethods = mergeItem(overrides.paymentMethods, 'id', String(pm.id).trim().toLowerCase(), cleanPm);
              }
            }
            if (Array.isArray(src.banners) && src.banners.length) overrides.banners = src.banners;
            if (Array.isArray(src.premiumPlans) && src.premiumPlans.length) overrides.premiumPlans = src.premiumPlans.slice(0, 6);
            if (src.whatsapp !== undefined && String(src.whatsapp).trim()) overrides.whatsapp = String(src.whatsapp || '').replace(/\D/g, '');
          } else {
            return json({ error: 'Formato JSON no válido' }, 400);
          }
          await putKV(env, 'overrides', overrides);
          const c = mergeCatalog(overrides);
          return json({ ok: true, added, updated, products: c.products.length, categories: c.categories.length });
        }

        if (p === '/api/admin/warranty' && method === 'GET') return json({ claims: warranty });
        return json({ error: 'no existe' }, 404);
      }

      return json({ error: 'no existe' }, 404);
    }

    if (p === '/robots.txt') {
      return new Response('User-agent: *\nAllow: /\nDisallow: /panel-privado-ceo\n', { headers: { 'Content-Type': 'text/plain' } });
    }
    if (p.startsWith('/product/') && p.split('/').length === 3) {
      return servePage('product', request, env);
    }
    if (PAGES[p]) {
      return servePage(PAGES[p], request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
