/* ============================================================================
   ASTRO NOVA CODE — app.js (FASE 4-6)
   Motor de la tienda: tema, moneda, render del catálogo, filtros/búsqueda,
   ordenamiento, modal de planes (quick view), notificaciones y microinteracciones.
   Vanilla JS clásico (sin dependencias), para servir sin problemas de CORS.
   ============================================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- Moneda ---------- */
  var CURRENCY = localStorage.getItem('anc-currency') || 'PEN';
  var SYMBOL = { PEN: 'S/', USD: '$' };

  function money(pen, usd) {
    var v = CURRENCY === 'PEN' ? pen : usd;
    return SYMBOL[CURRENCY] + ' ' + Number(v).toFixed(2).replace(/\.00$/, '');
  }
  function syncCurrency() {
    $$('#anc-cur-pen, #anc-cur-usd, #anc-cur-pen-2, #anc-cur-usd-2').forEach(function (btn) {
      var c = btn.getAttribute('data-cur');
      btn.setAttribute('aria-pressed', String(c === CURRENCY));
    });
    var curLabel = $('#anc-cur-label');
    if (curLabel) curLabel.textContent = 'Moneda: ' + CURRENCY;
    $$('[data-price]').forEach(function (el) {
      var val = CURRENCY === 'PEN' ? +el.getAttribute('data-pen') : +el.getAttribute('data-usd');
      if (el.classList.contains('anc-v4-amount')) {
        var pp = formatPriceParts(val);
        el.innerHTML = SYMBOL[CURRENCY] + ' ' + pp.whole + '<span>' + pp.dec + '</span>';
      } else {
        el.textContent = money(+el.getAttribute('data-pen'), +el.getAttribute('data-usd'));
      }
    });
  }
  function switchCurrency(cur) {
    if (cur === CURRENCY) return;
    CURRENCY = cur;
    localStorage.setItem('anc-currency', cur);
    syncCurrency();
    renderCatalog(true);
  }

  /* ---------- Tema (Día / Noche) ---------- */
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem('anc-theme', theme); } catch (e) {}
    $$('#anc-theme .anc-sun').forEach(function (s) { s.hidden = theme === 'dark'; });
    $$('#anc-theme .anc-moon').forEach(function (m) { m.hidden = theme === 'light'; });
  }
  function toggleTheme() {
    applyTheme(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  }
  applyTheme(localStorage.getItem('anc-theme') || 'dark');

  /* ---------- Toasts ---------- */
  function toast(msg, kind) {
    var box = $('.anc-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'anc-toasts'; document.body.appendChild(box); }
    var t = document.createElement('div');
    t.className = 'anc-toast' + (kind ? ' anc-toast-' + kind : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.classList.add('anc-toast-out'); setTimeout(function () { t.remove(); }, 320); }, 2600);
  }

  /* ---------- Favoritos (por usuario, sin credenciales) ---------- */
  var FAV_KEY = 'anc-favs';
  function favs() { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } }
  function toggleFav(slug) {
    var f = favs(); var i = f.indexOf(slug);
    if (i >= 0) f.splice(i, 1); else f.push(slug);
    localStorage.setItem(FAV_KEY, JSON.stringify(f));
    $$('.anc-heart[data-slug="' + slug + '"]').forEach(function (h) { h.setAttribute('aria-pressed', String(favs().indexOf(slug) >= 0)); });
  }

  /* ---------- Catálogo: render ---------- */
  var qs = new URLSearchParams(location.search);
  var state = {
    q: qs.get('q') || '',
    cat: qs.get('cat') || 'all',
    stock: qs.get('stock') === '1',
    sort: 'rec', view: 'cards',
    shelf: qs.get('shelf') || ''
  };

  function visibleProducts() {
    var P = ANCCatalog.PRODUCTS.filter(function (p) { return p && p.status !== 'hidden'; });
    if (state.cat !== 'all') P = P.filter(function (p) { return p.category === state.cat; });
    if (state.stock) P = P.filter(function (p) { return p.status !== 'outofstock' && (p.stock == null || p.stock > 0); });
    if (state.shelf === 'best') P = P.sort(function (a, b) { return (b.sold || 0) - (a.sold || 0); }).slice(0, 12);
    if (state.shelf === 'new') P = P.slice().reverse().slice(0, 12);
    if (state.q) {
      var q = state.q.toLowerCase();
      P = P.filter(function (p) {
        var cat = ANCCategoryById(p.category);
        return (p.name || '').toLowerCase().indexOf(q) >= 0 ||
          (p.slug || '').toLowerCase().indexOf(q) >= 0 ||
          (p.description || '').toLowerCase().indexOf(q) >= 0 ||
          (cat && (cat.name || '').toLowerCase().indexOf(q) >= 0);
      });
    }
    if (state.sort === 'low') P.sort(function (a, b) { return priceOf(a, 0) - priceOf(b, 0); });
    else if (state.sort === 'high') P.sort(function (a, b) { return priceOf(b, 0) - priceOf(a, 0); });
    else if (state.sort === 'best') P.sort(function (a, b) { return (b.sold || 0) - (a.sold || 0); });
    return P;
  }
  function priceOf(p, i) {
    var pl = p.plans[i] || p.plans[0];
    return CURRENCY === 'PEN' ? pl.pricePEN : pl.priceUSD;
  }
  function bestPlan(p) {
    var avail = p.plans.filter(function (pl) { return pl.stock > 0; });
    return (avail[0] || p.plans[0]);
  }

  function stockBadge(p) {
    if (p.status === 'outofstock' || p.stock === 0) return '<span class="anc-badge anc-badge-off">' + (p.status === 'onorder' ? 'A PEDIDO' : 'AGOTADO') + '</span>';
    if (p.offers) return '<span class="anc-badge anc-badge-feat">OFERTA</span>';
    if (p.featured) return '<span class="anc-badge anc-badge-ok">PREMIUM</span>';
    return '<span class="anc-badge anc-badge-ok">DISPONIBLE</span>';
  }
  // Versión estática para el modal (sin position:absolute, que volaría a la
  // esquina del diálogo y taparía el botón de cierre).
  function staticBadge(p) {
    if (p.status === 'outofstock' || p.stock === 0) return '<span class="anc-pp-badge" style="background:var(--bad-solid);color:var(--on-bad);border-color:var(--bad-solid)">' + (p.status === 'onorder' ? 'A PEDIDO' : 'AGOTADO') + '</span>';
    if (p.offers) return '<span class="anc-pp-badge" style="background:var(--gold);color:var(--on-gold);border-color:var(--gold-deep)">OFERTA</span>';
    if (p.featured) return '<span class="anc-pp-badge anc-pp-badge-ok">PREMIUM</span>';
    return '<span class="anc-pp-badge anc-pp-badge-ok">DISPONIBLE</span>';
  }
  function stockBar(p) {
    var total = p.plans.length ? Math.max.apply(null, p.plans.map(function (x) { return x.stock; })) : 0;
    if (!total || p.status === 'outofstock') return '';
    var n = Math.min(8, Math.max(1, Math.round(p.stock / Math.max(1, total) * 8)));
    var seg = '';
    for (var i = 0; i < 8; i++) seg += '<i class="' + (i < n ? 'anc-on' : '') + '"></i>';
    return '<div class="anc-stockbar' + (n <= 3 ? ' anc-stockbar-low' : '') + '">' + seg + '</div>';
  }

  function tileVisual(p) {
    if (p && p.image) return '<img class="anc-tile-img" src="' + escHtml(p.image) + '" alt="' + escHtml(p.name || '') + '">';
    return (p && p.icon) || '📦';
  }
  function catIconHtml(c) {
    if (c && c.image) return '<img class="anc-cat-img" src="' + escHtml(c.image) + '" alt="">';
    return (c && c.icon) || '📁';
  }
  function hueCss(h) {
    return Number(h) === 6 ? '#3b82f6' : 'var(--g-' + (h != null ? h : 0) + ')';
  }

  function formatPriceParts(val) {
    var n = Number(val || 0);
    var fixed = n % 1 === 0 ? String(n) : n.toFixed(2);
    var parts = fixed.split('.');
    return { whole: parts[0], dec: parts[1] ? '.' + parts[1] : '.00' };
  }

  function productCard(p, i) {
    var cat = ANCCategoryById(p.category);
    var off = p.status === 'outofstock' || p.stock === 0;
    var plan = bestPlan(p);
    var hue = off ? 'anc-hue-off' : 'anc-hue-' + p.hue;
    var isFav = favs().indexOf(p.slug) >= 0;
    var priceVal = CURRENCY === 'PEN' ? plan.pricePEN : plan.priceUSD;
    var curSym = CURRENCY === 'PEN' ? 'S/ ' : '$ ';
    var pp = formatPriceParts(priceVal);
    var badgeHtml = '';
    if (off) badgeHtml = '<span class="anc-v4-badge anc-v4-badge-off">' + (p.status === 'onorder' ? 'A PEDIDO' : 'AGOTADO') + '</span>';
    else if (p.offers) badgeHtml = '<span class="anc-v4-badge anc-v4-badge-feat">★ OFERTA</span>';
    else if (p.featured) badgeHtml = '<span class="anc-v4-badge"><svg viewBox="0 0 24 24"><path d="M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5 12 2Z"/></svg> PREMIUM</span>';
    else badgeHtml = '<span class="anc-v4-badge anc-v4-badge-ok">DISPONIBLE</span>';

    var stockTxt = off ? (p.status === 'onorder' ? 'A pedido' : 'Agotado') : (p.stock ? p.stock + ' disponibles' : 'Disponible');
    var subText = (p.description || '').split(/\r?\n/).find(function (l) { return l.trim(); }) || (plan.duration + ' · ' + (p.delivery === 'instant' ? 'Entrega inmediata' : 'Entrega manual'));
    if (subText.length > 54) subText = subText.slice(0, 52) + '…';

    var visualContent = p.image
      ? '<img class="anc-pc-bg-img" src="' + escHtml(p.image) + '" alt="" aria-hidden="true"><img class="anc-pc-cover-img" src="' + escHtml(p.image) + '" alt="' + escHtml(p.name) + '">'
      : '<div style="width:100%;height:100%;display:grid;place-items:center;background:' + hueCss(p.hue) + '"><span class="anc-tile-face" style="width:64px;height:64px;font-size:38px;">' + tileVisual(p) + '</span></div>';

    return '<article class="anc-pc anc-pc-v4 ' + hue + (off ? ' anc-pc-off' : '') + '" style="--i:' + i + '" data-card="' + escHtml(p.slug) + '">'
      + '<div class="anc-v4-visual">'
      + '<a class="anc-v4-image" href="/product/' + escHtml(p.slug) + '" data-open="' + escHtml(p.slug) + '" data-open-mode="detail" aria-label="Ver información de ' + escHtml(p.name) + '">' + visualContent + '</a>'
      + badgeHtml
      + '<button type="button" class="anc-v4-fav anc-heart" data-fav="' + escHtml(p.slug) + '" data-slug="' + escHtml(p.slug) + '" aria-label="Guardar en favoritos" aria-pressed="' + isFav + '"><svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg></button>'
      + '</div>'
      + '<div class="anc-v4-body">'
      + '<div class="anc-v4-overline"><span>' + escHtml(cat ? cat.name : 'CATÁLOGO') + '</span><span class="anc-v4-stock' + (off ? ' anc-v4-stock-off' : '') + '"><i></i><span>' + stockTxt + '</span></span></div>'
      + '<a class="anc-v4-title" href="/product/' + escHtml(p.slug) + '">' + escHtml(p.name) + '</a>'
      + '<p class="anc-v4-sub">' + escHtml(subText) + '</p>'
      + '<div class="anc-v4-facts">'
      + '<span><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> ' + escHtml(plan.duration || '1 mes') + '</span>'
      + (p.warranty ? '<span><svg viewBox="0 0 24 24"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg> ' + escHtml(p.warranty) + '</span>' : '')
      + '<span><svg viewBox="0 0 24 24"><path d="m12 3 9 5v9l-9 5-9-5V8l9-5Zm0 19V13m-9-5 9 5 9-5M7.5 5.5l9 5"/></svg> ' + (p.status === 'onorder' ? 'A pedido' : p.delivery === 'instant' ? 'Inmediata' : 'Manual') + '</span>'
      + '</div>'
      + '<div class="anc-v4-bottom"><div><span class="anc-v4-label">PRECIO DEL PLAN</span><strong class="anc-v4-amount" data-price data-pen="' + plan.pricePEN + '" data-usd="' + plan.priceUSD + '">' + curSym + pp.whole + '<span>' + pp.dec + '</span></strong></div><span class="anc-v4-period">/ ' + escHtml(plan.duration || '1 mes') + '</span></div>'
      + '<div class="anc-v4-actions">'
      + '<button type="button" class="anc-v4-btn anc-v4-outline" data-open="' + escHtml(p.slug) + '" data-open-mode="detail"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg> Ver planes</button>'
      + '<button type="button" class="anc-v4-btn anc-v4-primary" data-open="' + escHtml(p.slug) + '" data-open-mode="buy"><svg viewBox="0 0 24 24"><path d="M2 3h3l3 12h11l3-9H6M9 20h.01M19 20h.01"/></svg> Comprar <span class="anc-v4-arrow">→</span></button>'
      + '</div>'
      + '<div class="anc-v4-note"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg> Compra segura · Atención por WhatsApp</div>'
      + '</div></article>';
  }

  function productListRow(p) {
    var off = p.status === 'outofstock' || p.stock === 0;
    var plan = bestPlan(p);
    return '<div class="anc-prow ' + (off ? 'anc-prow-off' : 'anc-prow-ok') + '" data-card="' + p.slug + '">'
      + '<span class="anc-prow-tile">' + tileVisual(p) + '</span>'
      + '<a class="anc-prow-link" href="/product/' + p.slug + '"><b class="anc-prow-name">' + p.name + '</b>'
      + '<span class="anc-prow-chips"><span>⏱ ' + plan.duration + '</span>' + (p.warranty ? '<span>🛡 ' + p.warranty + '</span>' : '') + (off ? '<span class="anc-prow-hot">A PEDIDO</span>' : '') + '</span></a>'
      + '<div class="anc-prow-side"><span class="anc-prow-price">' + money(plan.pricePEN, plan.priceUSD) + '</span>'
      + '<button class="anc-btn anc-btn-small" data-open="' + p.slug + '">' + (off ? 'Notif' : 'Comprar') + '</button></div></div>';
  }

  function cardGrid(list) {
    return '<div class="anc-pgrid anc-stagger">' + list.map(function (p, i) { return productCard(p, i); }).join('') + '</div>';
  }
  // Agrupa por categoría, solo para la vista global ("Todos los productos").
  function groupSections(list) {
    var by = {};
    list.forEach(function (p) { (by[p.category] = by[p.category] || []).push(p); });
    var html = '';
    var idx = 0;
    ANCCatalog.CATEGORIES.forEach(function (c) {
      var items = by[c.id];
      if (!items || !items.length) return;
      html += '<section class="anc-gsec"><div class="anc-gsec-head"><a class="anc-gsec-title" href="/products?cat=' + c.id + '">' + catIconHtml(c) + ' ' + c.name + '</a>'
        + '<span class="anc-gsec-count">' + items.length + ' productos</span>'
        + '<a class="anc-gsec-more" href="/products?cat=' + c.id + '">Ver grupo →</a></div>'
        + cardGrid(items) + '</section>';
      idx += items.length;
    });
    return html;
  }

  function renderGrid(list) {
    if (!list.length) {
      return '<div class="anc-gone"><div class="anc-gone-mark">∅</div><p class="anc-muted">Sin resultados para «' + (state.q || 'este filtro') + '».</p>'
        + '<div class="anc-gone-actions"><button class="anc-btn" data-clear>Limpiar filtros</button></div></div>';
    }
    if (state.view === 'list') {
      return '<div class="anc-prows anc-stagger">' + list.map(productListRow).join('') + '</div>';
    }
    // Vista global: secciones por grupo. En una categoría concreta o con búsqueda: grid simple.
    if (state.cat === 'all' && !state.shelf && !state.q) return groupSections(list);
    return cardGrid(list);
  }

  function renderCatalog(silent) {
    var grid = $('#anc-grid');
    if (!grid) return;
    var list = visibleProducts();
    grid.innerHTML = renderGrid(list);
    if (!silent) {
      // re-marca favoritos
      $$('.anc-heart').forEach(function (h) { h.setAttribute('aria-pressed', String(favs().indexOf(h.getAttribute('data-fav')) >= 0)); });
    }
    var title = $('#anc-cat-title');
    if (title) {
      if (state.cat === 'all') title.textContent = 'Todos los productos';
      else {
        var cObj = ANCCategoryById(state.cat);
        title.textContent = cObj ? cObj.name : state.cat;
      }
    }
    var kicker = $('.anc-cat-head .anc-kicker');
    if (kicker) {
      var curCatObj = state.cat !== 'all' ? ANCCategoryById(state.cat) : null;
      kicker.innerHTML = state.cat === 'all'
        ? 'Categorías · <b id="anc-cat-count">' + ANCCatalog.CATEGORIES.length + '</b>'
        : 'Categoría · <b>' + escHtml(curCatObj ? curCatObj.name : state.cat) + '</b>';
    }
    var info = $('#anc-ginfo');
    if (info) info.textContent = list.length + ' productos listos para comprar';
  }

  /* ---------- Modal flotante V4 (detalles + planes + resumen) ---------- */
  function openProduct(slug, mode) {
    var p = ANCProductBySlug(slug);
    if (!p) return;
    var dlg = $('#anc-v4-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'anc-v4-dialog';
      dlg.id = 'anc-v4-dialog';
      dlg.setAttribute('aria-labelledby', 'v4-modal-title');
      document.body.appendChild(dlg);
      dlg.addEventListener('click', function (e) {
        var r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });
    }
    var cat = ANCCategoryById(p.category);
    var plansList = Array.isArray(p.plans) && p.plans.length ? p.plans : [{ label: 'Estándar', duration: '1 mes', pricePEN: 0, priceUSD: 0, stock: p.stock || 1 }];
    var off = p.status === 'outofstock' || p.stock === 0;
    var stockTxt = off ? (p.status === 'onorder' ? 'A pedido' : 'Agotado') : (p.stock ? p.stock + ' disponibles' : 'Disponible');
    var modeLabel = p.status === 'onorder' ? 'A pedido' : (p.delivery === 'instant' ? 'Entrega inmediata' : 'Entrega manual');
    var heroVisual = p.image
      ? '<img class="anc-pc-bg-img" src="' + escHtml(p.image) + '" alt="" aria-hidden="true"><img class="anc-pc-cover-img" src="' + escHtml(p.image) + '" alt="' + escHtml(p.name) + '">'
        + '<button type="button" class="anc-v4-zoom" id="v4-zoom-btn" aria-label="Ampliar imagen"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>'
      : '<div style="width:100%;height:100%;display:grid;place-items:center;background:' + hueCss(p.hue) + '"><span class="anc-tile-face" style="width:72px;height:72px;font-size:44px;">' + tileVisual(p) + '</span></div>';

    var plansHtml = plansList.map(function (pl, i) {
      var pOff = pl.stock === 0;
      var disc = pl.discount ? ' <em>-' + pl.discount + '%</em>' : '';
      return '<div class="anc-v4-plan' + (i === 0 ? ' is-checked' : '') + (pOff ? ' is-disabled' : '') + '" data-v4-plan="' + i + '" role="radio" aria-checked="' + (i === 0 ? 'true' : 'false') + '" tabindex="0">'
        + '<span class="anc-v4-radio"></span>'
        + '<span><strong>' + escHtml(pl.label || 'Plan') + disc + '</strong><small>' + escHtml(pl.duration || '') + (pOff ? ' · agotado' : ' · ' + pl.stock + ' en stock') + '</small></span>'
        + '<b>' + money(pl.pricePEN, pl.priceUSD) + '</b>'
        + '</div>';
    }).join('');

    var accordions = [
      { open: true, title: 'Descripción del producto', sub: 'Qué incluye el servicio', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>', text: p.description },
      { open: false, title: 'Beneficios Premium', sub: 'Ventajas incluidas', icon: '<path d="M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5 12 2Z"/>', text: p.benefits },
      { open: false, title: 'Especificaciones del servicio', sub: 'Detalles técnicos y acceso', icon: '<path d="m12 3 9 5v9l-9 5-9-5V8l9-5Zm0 19V13m-9-5 9 5 9-5"/>', text: p.specs },
      { open: false, title: 'Condiciones de uso', sub: 'Vigencia y restricciones', icon: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/>', text: p.conditions || ('• Duración según el plan elegido.\n• ' + (p.warranty || 'Garantía verificada') + '.\n• Uso personal conforme a las condiciones del servicio.') },
      { open: false, title: 'Detalle de solicitud', sub: 'Cómo realizar tu pedido', icon: '<path d="M7 3h7l5 5v13H5V3h2Zm7 0v6h5M9 13h6m-6 4h6"/>', text: p.requestDetails || '1. Selecciona tu plan y cantidad.\n2. Confirma en el checkout y elige tu método de pago.\n3. Envía tu pedido directo por WhatsApp para atención inmediata.' }
    ].filter(function (a) { return a.text && String(a.text).trim(); });

    var accHtml = accordions.map(function (a) {
      return '<details' + (a.open ? ' open' : '') + '><summary><span class="anc-v4-detail-icon"><svg viewBox="0 0 24 24">' + a.icon + '</svg></span>'
        + '<span>' + a.title + '<small>' + a.sub + '</small></span>'
        + '<svg class="anc-v4-chevron" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary>'
        + '<div class="anc-v4-acc">' + escHtml(a.text) + '</div></details>';
    }).join('');

    var shortSub = (p.description || '').split(/\r?\n/).find(function (l) { return l.trim(); }) || 'Suscripción digital verificada.';
    dlg.innerHTML =
      '<div class="anc-v4-shell">'
      + '<div class="anc-v4-modal-top"><div class="anc-v4-handle" aria-hidden="true"></div>'
      + '<span class="anc-v4-brand"><svg viewBox="0 0 24 24"><path d="M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5 12 2Z"/></svg> ASTRO NOVA CODE <span> / </span> <span id="v4-step-label">DETALLES</span></span>'
      + '<button type="button" class="anc-v4-close" id="v4-close-btn" aria-label="Cerrar ventana"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>'
      + '<div class="anc-v4-reading"><span id="v4-reading-bar"></span></div>'
      + '<div class="anc-v4-layout">'
      + '<div class="anc-v4-content" id="v4-content-scroll">'
      + '<div id="v4-detail-view">'
      + '<header class="anc-v4-hero"><div class="anc-v4-hero-img">' + heroVisual + '</div><div><span class="anc-v4-kicker">' + escHtml(cat ? cat.name : 'CATÁLOGO') + '</span><h2 id="v4-modal-title">' + escHtml(p.name) + '</h2><p>' + escHtml(shortSub) + '</p><span class="anc-v4-stock' + (off ? ' anc-v4-stock-off' : '') + '"><i></i><span>' + stockTxt + '</span></span></div></header>'
      + '<section class="anc-v4-section"><div class="anc-v4-section-title"><h3>Elige tu plan</h3><span>01 / PLAN</span></div><div class="anc-v4-plans" id="v4-plans-list" role="radiogroup">' + plansHtml + '</div>'
      + '<div class="anc-v4-qty-row"><span style="font-size:12px;font-weight:750;">Cantidad</span><div class="anc-v4-qty-ctrl"><button type="button" id="v4-q-minus" aria-label="Menos">−</button><b id="v4-qty">1</b><button type="button" id="v4-q-plus" aria-label="Más">+</button></div></div></section>'
      + '<section class="anc-v4-section anc-v4-info"><div class="anc-v4-section-title"><h3>Conoce tu suscripción</h3><span>02 / INFORMACIÓN</span></div>' + accHtml + '</section>'
      + '</div>'
      + '<section class="anc-v4-review" id="v4-review-view" hidden>'
      + '<button type="button" class="anc-v4-back" id="v4-back-btn">← Volver a detalles</button>'
      + '<div class="anc-v4-review-icon"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></div>'
      + '<h2>Revisa tu pedido</h2><p>Confirma que el plan y cantidad son correctos antes de pasar al pago.</p>'
      + '<div class="anc-v4-review-product">' + (p.image ? '<img src="' + escHtml(p.image) + '" alt="">' : '') + '<div><strong>' + escHtml(p.name) + '</strong><small id="v4-rev-meta"></small></div><b id="v4-rev-price"></b></div>'
      + '<div class="anc-v4-review-note"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/></svg><span>Al continuar elegirás tu método de pago (Binance Pay, Yape, Plin, USDT) y confirmarás por WhatsApp.</span></div>'
      + '<button type="button" class="anc-v4-btn anc-v4-outline" id="v4-copy-btn" style="padding:0 16px;">Copiar resumen del pedido</button>'
      + '</section>'
      + '</div>'
      + '<aside class="anc-v4-summary" aria-label="Resumen del plan"><div class="anc-v4-summary-inner">'
      + '<span class="anc-v4-summary-kicker">TU SUSCRIPCIÓN</span>'
      + '<div class="anc-v4-summary-title"><svg viewBox="0 0 24 24"><path d="m12 3 9 5v9l-9 5-9-5V8l9-5Zm0 19V13m-9-5 9 5 9-5"/></svg><div><strong>' + escHtml(p.name) + '</strong><small id="v4-sum-dur"></small></div></div>'
      + '<div class="anc-v4-summary-lines"><div><span>Modalidad</span><strong>' + modeLabel + '</strong></div><div><span>Disponibilidad</span><strong style="color:var(--v4-green);">' + stockTxt + '</strong></div><div><span>Garantía</span><strong>' + escHtml(p.warranty || 'Verificada') + '</strong></div><div><span>Moneda</span><strong>' + CURRENCY + '</strong></div></div>'
      + '<div class="anc-v4-total"><div><span>Total del plan</span><strong class="anc-v4-live-price" id="v4-live-price"></strong></div><span class="anc-v4-period" id="v4-sum-period"></span></div>'
      + '<button type="button" class="anc-v4-btn anc-v4-primary anc-v4-main-cta" id="v4-cta-btn"><svg viewBox="0 0 24 24"><path d="M2 3h3l3 12h11l3-9H6M9 20h.01M19 20h.01"/></svg><span id="v4-cta-txt">Continuar compra</span><span class="anc-v4-arrow">→</span></button>'
      + '<span class="anc-v4-safe"><svg viewBox="0 0 24 24"><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg> Pago verificado · Atención por WhatsApp</span>'
      + '</div></aside>'
      + '</div>'
      + (p.image ? '<div class="anc-v4-lightbox" id="v4-lightbox" hidden><button type="button" class="anc-v4-light-close" id="v4-light-close" aria-label="Cerrar imagen"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button><img src="' + escHtml(p.image) + '" alt="' + escHtml(p.name) + '"></div>' : '')
      + '</div>';

    var sel = 0;
    var qty = 1;
    var curView = mode === 'buy' ? 'review' : 'detail';

    function updateSummary() {
      var pl = plansList[sel] || plansList[0];
      var totalTxt = money(pl.pricePEN * qty, pl.priceUSD * qty);
      $('#v4-live-price', dlg).textContent = totalTxt;
      $('#v4-sum-dur', dlg).textContent = (pl.label || '') + (pl.duration ? ' · ' + pl.duration : '');
      $('#v4-sum-period', dlg).textContent = '/ ' + (pl.duration || '1 mes');
      $('#v4-rev-meta', dlg).textContent = (pl.label || '') + ' · Cantidad: ' + qty;
      $('#v4-rev-price', dlg).textContent = totalTxt;
      $('#v4-qty', dlg).textContent = String(qty);
    }

    function setView(next) {
      curView = next;
      $('#v4-detail-view', dlg).hidden = next !== 'detail';
      $('#v4-review-view', dlg).hidden = next !== 'review';
      $('#v4-step-label', dlg).textContent = next === 'detail' ? 'DETALLES' : 'RESUMEN';
      $('#v4-cta-txt', dlg).textContent = next === 'detail' ? 'Continuar compra' : 'Ir a pagar';
      $('#v4-content-scroll', dlg).scrollTop = 0;
      updateProgress();
    }

    function updateProgress() {
      var sc = $('#v4-content-scroll', dlg);
      var bar = $('#v4-reading-bar', dlg);
      if (!sc || !bar) return;
      var max = sc.scrollHeight - sc.clientHeight;
      bar.style.width = (max > 1 ? Math.max(0, Math.min(100, (sc.scrollTop / max) * 100)) : 100) + '%';
    }

    dlg.querySelectorAll('[data-v4-plan]').forEach(function (el) {
      el.addEventListener('click', function () {
        if (el.classList.contains('is-disabled')) return;
        sel = +el.getAttribute('data-v4-plan') || 0;
        dlg.querySelectorAll('[data-v4-plan]').forEach(function (x, j) {
          x.classList.toggle('is-checked', j === sel);
          x.setAttribute('aria-checked', String(j === sel));
        });
        updateSummary();
      });
    });

    $('#v4-q-minus', dlg).addEventListener('click', function () {
      qty = Math.max(1, qty - 1);
      updateSummary();
    });
    $('#v4-q-plus', dlg).addEventListener('click', function () {
      var max = Math.max(1, Math.min(10, (plansList[sel] && plansList[sel].stock) || 10));
      qty = Math.min(max, qty + 1);
      updateSummary();
    });
    $('#v4-close-btn', dlg).addEventListener('click', function () { dlg.close(); });
    $('#v4-back-btn', dlg).addEventListener('click', function () { setView('detail'); });
    $('#v4-copy-btn', dlg).addEventListener('click', function () {
      var pl = plansList[sel] || plansList[0];
      var txt = 'Pedido: ' + p.name + ' · ' + (pl.label || '') + ' × ' + qty + ' · ' + money(pl.pricePEN * qty, pl.priceUSD * qty);
      if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {});
      toast('Resumen copiado', 'ok');
    });
    $('#v4-cta-btn', dlg).addEventListener('click', function () {
      if (curView === 'detail') { setView('review'); return; }
      var pl = plansList[sel] || plansList[0];
      var payload = { slug: p.slug, plan: sel, qty: qty, amount: CURRENCY === 'PEN' ? pl.pricePEN * qty : pl.priceUSD * qty, currency: CURRENCY };
      sessionStorage.setItem('anc-checkout', JSON.stringify(payload));
      dlg.close();
      location.href = '/checkout';
    });
    var scEl = $('#v4-content-scroll', dlg);
    if (scEl) scEl.addEventListener('scroll', updateProgress, { passive: true });
    var zoomBtn = $('#v4-zoom-btn', dlg);
    var lb = $('#v4-lightbox', dlg);
    if (zoomBtn && lb) {
      zoomBtn.addEventListener('click', function () { lb.hidden = false; });
      $('#v4-light-close', dlg).addEventListener('click', function () { lb.hidden = true; });
      lb.addEventListener('click', function (e) { if (e.target === lb) lb.hidden = true; });
    }

    updateSummary();
    setView(curView);
    dlg.showModal();
    requestAnimationFrame(updateProgress);
  }

  /* ---------- Delegación global ---------- */
  document.addEventListener('click', function (e) {
    var open = e.target.closest('[data-open]');
    if (open) { e.preventDefault(); openProduct(open.getAttribute('data-open'), open.getAttribute('data-open-mode') || 'detail'); return; }
    var fav = e.target.closest('[data-fav]');
    if (fav) {
      e.preventDefault();
      toggleFav(fav.getAttribute('data-fav'));
      fav.classList.remove('pop');
      void fav.offsetWidth;
      fav.classList.add('pop');
      toast(fav.getAttribute('data-fav') + ' guardado', 'ok');
      return;
    }
    var notify = e.target.closest('[data-notify]');
    if (notify) { e.preventDefault(); toast('Te avisaremos cuando vuelva a estar disponible.', 'ok'); notify.setAttribute('aria-pressed', 'true'); return; }
    var clear = e.target.closest('[data-clear]');
    if (clear) { state.q = ''; state.cat = 'all'; state.stock = false; state.shelf = ''; syncToolbarFromState(); renderCatalog(); return; }
    var nav = e.target.closest('.anc-nav a, .anc-menu a, .anc-tab');
    var menuBtn = e.target.closest('#anc-menu-btn');
    if (menuBtn) { e.preventDefault(); $('.anc-header').classList.toggle('anc-nav-open'); menuBtn.setAttribute('aria-expanded', String($('.anc-header').classList.contains('anc-nav-open'))); return; }
  });

  /* ---------- Toolbar (buscador, filtros, orden, vista) ---------- */
  function syncToolbarFromState() {
    var q = $('#anc-q'); if (q) q.value = state.q;
    var s = $('#anc-sort'); if (s) s.value = state.sort;
    var st = $('#anc-stock'); if (st) st.checked = state.stock;
    var stl = $('#anc-shelf-stock'); if (stl) stl.checked = state.stock;
    $$('.anc-seg button[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === state.view)); });
    $$('.anc-chip').forEach(function (c) { c.setAttribute('aria-current', String(c.getAttribute('data-cat') === state.cat) ? 'page' : false); });
    $$('.anc-side-item').forEach(function (c) { c.setAttribute('aria-current', String(c.getAttribute('data-cat') === state.cat) ? 'page' : false); });
  }
  function bindToolbar() {
    var q = $('#anc-q');
    if (q) q.addEventListener('input', function () { state.q = q.value.trim(); renderCatalog(); });
    var s = $('#anc-sort'); if (s) s.addEventListener('change', function () { state.sort = s.value; renderCatalog(); });
    var st = $('#anc-stock'); if (st) st.addEventListener('change', function () { state.stock = st.checked; renderCatalog(); });
    var stl = $('#anc-shelf-stock'); if (stl) stl.addEventListener('change', function () { state.stock = stl.checked; renderCatalog(); });
    $$('.anc-seg button[data-view]').forEach(function (b) { b.addEventListener('click', function () { state.view = b.getAttribute('data-view'); syncToolbarFromState(); renderCatalog(); }); });
    document.addEventListener('click', function (ev) {
      var c = ev.target.closest('.anc-chip, .anc-side-item');
      if (!c) return;
      ev.preventDefault();
      state.cat = c.getAttribute('data-cat') || 'all';
      state.shelf = '';
      syncToolbarFromState();
      renderCatalog();
      history.replaceState(null, '', state.cat === 'all' ? location.pathname : location.pathname + '?cat=' + state.cat);
    });
    var themeBtn = $('#anc-theme'); if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    // Selector de moneda (header y footer)
    $$('#anc-cur-pen, #anc-cur-usd, #anc-cur-pen-2, #anc-cur-usd-2').forEach(function (b) { b.addEventListener('click', function () { switchCurrency(b.getAttribute('data-cur')); }); });
    // Botón de búsqueda del header: enfoca la toolbar o abre la paleta
    var find = $('#anc-find-btn');
    if (find) find.addEventListener('click', function () {
      var q = $('#anc-q');
      if (q) { q.focus(); q.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      var pal = $('#anc-palette');
      if (pal && pal.showModal) { pal.showModal(); renderPalette(''); var pi = $('#anc-pal-input'); if (pi) setTimeout(function () { pi.focus(); }, 50); }
    });
    // Cierre de diálogos
    $$('#anc-quick-close, .anc-quick-close').forEach(function (b) { b.addEventListener('click', function () { var d = $('#anc-quick'); if (d) d.close(); }); });
  }

  /* Paleta de búsqueda instantánea */
  function renderPalette(term) {
    var list = $('#anc-pal-list');
    if (!list) return;
    var P = ANCCatalog.PRODUCTS.filter(function (p) {
      if (p.status === 'hidden') return false;
      return !term || p.name.toLowerCase().indexOf(term.toLowerCase()) >= 0;
    }).slice(0, 12);
    if (!P.length) { list.innerHTML = '<p class="anc-pal-empty">Sin resultados para «' + (term || '') + '»</p>'; return; }
    list.innerHTML = '<div class="anc-pal-head">Resultados</div>' + P.map(function (p) {
      return '<a class="anc-pal-item" href="/product/' + p.slug + '"><span class="anc-pal-ico"><span class="anc-tile-face" style="width:30px;height:30px;font-size:20px;background:' + hueCss(p.hue) + '">' + tileVisual(p) + '</span></span>'
        + '<span class="anc-pal-text"><b>' + p.name + '</b><span>' + (ANCCategoryById(p.category) ? ANCCategoryById(p.category).name : '') + '</span></span></a>';
    }).join('');
  }
  function bindPalette() {
    var pal = $('#anc-palette');
    if (!pal) return;
    var input = $('#anc-pal-input');
    if (input) input.addEventListener('input', function () { renderPalette(input.value); });
    pal.addEventListener('cancel', function (e) { if (!pal.open) return; e.preventDefault(); pal.close(); });
    pal.addEventListener('click', function (e) { if (e.target === pal) pal.close(); });
    if (input) setTimeout(function () { input.focus(); }, 60);
  }

  /* ---------- Atajo "/" para buscar ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/^(input|textarea|select)$/i.test((e.target.tagName || '')) && !e.target.isContentEditable) {
      var q = $('#anc-q');
      if (q) {
        e.preventDefault(); q.focus();
        // Tras cerrar un <dialog>, Chrome puede dejar el foco atrapado en el
        // elemento que lo abrió: se reintenta una vez en el siguiente frame.
        if (document.activeElement !== q) setTimeout(function () { q.focus(); }, 50);
      }
      else {
        var pal = $('#anc-palette');
        if (pal && pal.showModal) pal.showModal();
      }
    }
    if (e.key === 'Escape') {
      var openDlg = document.querySelector('dialog[open]');
      if (openDlg) {
        var ev = new Event('cancel', { cancelable: true });
        openDlg.dispatchEvent(ev);
        if (!ev.defaultPrevented) openDlg.close();
      }
    }
  });

  /* ---------- Scroll reveal ---------- */
  function initReveal() {
    if (!('IntersectionObserver' in window)) { $$('.anc-reveal').forEach(function (el) { el.classList.add('anc-in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('anc-in'); io.unobserve(en.target); } });
    }, { threshold: 0.08 });
    $$('.anc-reveal').forEach(function (el) { io.observe(el); });
  }

  /* ---------- Hero: contadores, chips, orbita ---------- */
  function initHero() {
    var hero = $('#anc-hero');
    if (!hero) return;
    var P = ANCCatalog.PRODUCTS;
    var stocked = P.filter(function (p) { return p.status === 'available'; }).length;
    $$('[data-count="products"]').forEach(function (el) { el.textContent = P.length; });
    $$('[data-count="stocked"]').forEach(function (el) { el.textContent = stocked; });
    // chips de marcas populares
    var popular = P.slice().sort(function (a, b) { return b.sold - a.sold; }).slice(0, 6);
    var more = P.length - popular.length;
    var brands = $('#anc-hero-brands');
    if (brands) {
      var customPP = Array.isArray(window.__ANC_PREMIUM_PLANS) && window.__ANC_PREMIUM_PLANS.length ? window.__ANC_PREMIUM_PLANS : null;
      if (customPP) {
        brands.innerHTML = customPP.slice(0, 6).map(function (b) {
          var prod = (b.slug && ANCProductBySlug(b.slug)) || P.find(function (x) { return x.name.toLowerCase().indexOf((b.name || '').toLowerCase()) >= 0; });
          var href = prod ? '/product/' + prod.slug : (b.slug ? '/product/' + b.slug : '/products');
          var ico = b.image
            ? '<span class="anc-tile-face" style="width:22px;height:22px;background:' + (b.color || '#201719') + '"><img class="anc-tile-img" src="' + escHtml(b.image) + '" alt=""></span>'
            : (prod ? '<span class="anc-tile-face" style="width:22px;height:22px;font-size:14px;background:' + hueCss(prod.hue) + '">' + tileVisual(prod) + '</span>'
              : '<span class="anc-tile-face" style="width:22px;height:22px;font-size:13px;background:' + (b.color || '#201719') + '">' + (b.svg ? b.svg : '✦') + '</span>');
          return '<a class="anc-brand-chip" href="' + href + '">' + ico + escHtml(b.name || '') + '</a>';
        }).join('') + (more > 0 ? '<span class="anc-brand-more">y ' + more + ' más</span>' : '');
      } else {
        brands.innerHTML = popular.map(function (p) {
          return '<a class="anc-brand-chip" href="/product/' + p.slug + '"><span class="anc-tile-face" style="width:22px;height:22px;font-size:14px;background:' + hueCss(p.hue) + '">' + tileVisual(p) + '</span>' + p.name.replace(/ .*/, '') + '</a>';
        }).join('') + (more > 0 ? '<span class="anc-brand-more">y ' + more + ' más</span>' : '');
      }
    }
    // orbita de servicios
    var orbit = $('#anc-orbit');
    if (orbit) {
      var top = P.slice().sort(function (a, b) { return b.sold - a.sold; }).slice(0, 6);
      orbit.innerHTML = top.map(function (p) {
        return '<a class="anc-orbit-tile" href="/product/' + p.slug + '" title="' + p.name + '"><span class="anc-tile-face" style="background:' + hueCss(p.hue) + '">' + tileVisual(p) + '</span></a>';
      }).join('');
    }
  }

  /* ---------- Sidebar / chips de categorías ---------- */
  function initCats() {
    var cats = (ANCCatalog.CATEGORIES || []).filter(function (c) { return c && c.id && c.name; });
    var visibleProds = (ANCCatalog.PRODUCTS || []).filter(function (p) { return p && p.status !== 'hidden'; });
    var side = $('#anc-side');
    if (side) {
      var counts = {};
      visibleProds.forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
      var total = visibleProds.length;
      var html = '<a class="anc-side-item anc-side-all" data-cat="all" href="/products"><span class="anc-side-ico">▦</span><span class="anc-side-name">Todos los productos</span><span class="anc-side-count">' + total + '</span></a>';
      cats.forEach(function (c) {
        var n = counts[c.id] || 0;
        html += '<a class="anc-side-item" data-cat="' + c.id + '" href="/products?cat=' + c.id + '"><span class="anc-side-ico">' + catIconHtml(c) + '</span><span class="anc-side-name">' + c.name + '</span><span class="anc-side-count">' + n + '</span></a>';
      });
      side.innerHTML = html;
    }
    var sw = $('#anc-switch');
    if (sw) {
      sw.innerHTML = '<a class="anc-chip" data-cat="all" href="/products">▦ Todos</a>' + cats.map(function (c) {
        return '<a class="anc-chip" data-cat="' + c.id + '" href="/products?cat=' + c.id + '">' + catIconHtml(c) + ' ' + c.name + '</a>';
      }).join('');
    }
    var cnt = $('#anc-cat-count');
    if (cnt) cnt.textContent = cats.length;
  }

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function renderRibbon(items) {
    var rib = $('#anc-ribbon');
    if (!rib || !Array.isArray(items) || !items.length) return;
    var clean = items.filter(function (b) { return b && (b.t || b.m); });
    if (!clean.length) return;
    var html = clean.map(function (b) {
      return '<span class="anc-announce-item"><b>' + escHtml(b.t) + '</b><span>' + escHtml(b.m) + '</span></span>';
    }).join('');
    rib.innerHTML = html + html;
  }

  function buildWhatsappUrl(text) {
    var num = String(window.__ANC_WHATSAPP || '').replace(/\D/g, '');
    var q = text ? ('?text=' + encodeURIComponent(text)) : '';
    return num ? ('https://wa.me/' + num + q) : ('https://wa.me/' + q);
  }
  function hydrateWhatsappLinks() {
    var url = buildWhatsappUrl('Hola, quiero información / hacer un pedido en Astro Nova Code.');
    $$('[data-wsp-link]').forEach(function (a) { a.setAttribute('href', url); });
  }

  /* Catálogo remoto: el backend publica las ediciones del CEO; si hay
     una versión sincronizada, reemplaza el inventario base y re-renderiza. */
  async function syncRemoteCatalog() {
    try {
      const r = await fetch('/api/catalog', { cache: 'no-store' });
      if (!r.ok) return false;
      const data = await r.json();
      if (data.whatsapp !== undefined) {
        window.__ANC_WHATSAPP = data.whatsapp || '';
        hydrateWhatsappLinks();
      }
      if (Array.isArray(data.banners) && data.banners.length) {
        renderRibbon(data.banners);
      }
      if (Array.isArray(data.premiumPlans) && data.premiumPlans.length) {
        window.__ANC_PREMIUM_PLANS = data.premiumPlans;
      }
      if (Array.isArray(data.products)) {
        ANCCatalog.PRODUCTS = data.products;
        ANCCatalog.CATEGORIES = data.categories && data.categories.length ? data.categories : ANCCatalog.CATEGORIES;
        return true;
      }
    } catch (e) { /* servidor no disponible: se usa el inventario local */ }
    return false;
  }

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    bindToolbar();
    bindPalette();
    initCats();
    initHero();
    initReveal();
    syncCurrency();
    renderCatalog(true);
    if (window.matchMedia('(max-width:720px)').matches) document.body.classList.add('anc-has-tabbar');
    // Sincroniza el catálogo publicado por el panel CEO (si hay servidor)
    syncRemoteCatalog().then(function (changed) {
      if (changed) { initCats(); initHero(); renderCatalog(true); }
      if (Array.isArray(window.__ANC_PREMIUM_PLANS) && window.__ANC_PREMIUM_PLANS.length) {
        renderNvMatrix(window.__ANC_PREMIUM_PLANS);
      }
    });
    // Botón de "volver arriba"
    var toTop = $('#anc-totop');
    if (toTop) toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

    // 3D tilt y brillo suave para tarjetas V4
    var fine = window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)');
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)');
    if (fine && fine.matches && !(reduced && reduced.matches)) {
      var activeTiltCard = null;
      document.addEventListener('pointermove', function (e) {
        var card = e.target.closest && e.target.closest('.anc-pc-v4');
        if (activeTiltCard && activeTiltCard !== card) {
          activeTiltCard.classList.remove('tracking');
          activeTiltCard.style.setProperty('--rx', '0deg');
          activeTiltCard.style.setProperty('--ry', '0deg');
          activeTiltCard = null;
        }
        if (!card) return;
        activeTiltCard = card;
        var r = card.getBoundingClientRect();
        var x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        var y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
        card.classList.add('tracking');
        card.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
        card.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
    }

    renderNvMatrix(window.__ANC_PREMIUM_PLANS);
  });

  var DEFAULT_NV_BRANDS = [
    { name: 'Netflix', category: 'STREAMING', color: '#E50914', plan: 'Plan Premium', slug: 'netflix-premium', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#E50914" transform="translate(0 1200) scale(1 -1)" d="M506 1200H270L687 20C762 18 842 11 929 0H930L506 1200ZM930 1200H694V719L930 52C929 242 929 525 930 900V1200ZM506 481 270 1148V0C319 6 358 10 387 13C420 16 459 18 506 20V481Z"/></svg>' },
    { name: 'Steam', category: 'GAMING', color: '#83baff', plan: 'Recargas y saldo', slug: 'steam-wallet', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#83baff" transform="translate(0 1200) scale(1 -1)" d="M599 1200C522 1200 447 1186 376 1157C307 1130 246 1091 191 1040C136 989 93 931 61 865C27 796 7 724 1 648L323 515C352 535 383 545 418 545L428 544L571 752V755C571 796 581 833 602 868C622 903 649 930 684 951C719 971 756 981 797 981C838 981 875 971 910 951C945 930 972 903 993 868C1013 833 1023 796 1023 755C1023 714 1013 676 993 641C972 606 945 579 910 559C875 538 838 528 797 528H792L588 383V375C588 344 581 315 566 289C551 263 530 243 504 228C478 213 450 205 419 205C392 205 366 211 343 223C320 234 300 251 284 272C268 293 257 316 252 341L22 437C45 353 85 278 142 212C198 145 265 94 343 57C424 19 509 0 599 0C680 0 758 16 832 47C904 78 968 121 1023 176C1078 231 1121 295 1152 366C1183 441 1199 519 1199 600C1199 681 1183 759 1152 834C1121 905 1078 969 1023 1024C968 1079 904 1122 832 1153C758 1184 680 1200 599 1200ZM377 290 303 320C318 291 340 270 369 257C390 248 412 246 435 249C457 252 477 260 495 274C513 287 527 305 536 326C543 342 546 358 546 375C546 392 543 408 536 424C529 439 520 453 509 465C497 477 483 486 468 493C452 499 436 502 420 503C404 503 388 500 373 494L449 463C473 453 490 436 500 412C510 388 510 364 500 340C490 316 473 299 449 290C425 280 401 280 377 290ZM948 755C948 782 941 808 928 831C914 854 896 872 873 885C850 898 824 905 797 905C770 905 745 898 722 885C699 872 680 854 667 831C653 808 646 782 646 755C646 728 653 702 667 679C680 656 699 637 722 624C745 611 770 604 797 604C824 604 850 611 873 624C896 637 914 656 928 679C941 702 948 728 948 755ZM684 755C684 776 689 795 700 812C710 829 724 843 741 853C758 863 777 868 798 868C818 868 837 863 854 853C871 843 885 829 896 812C906 795 911 776 911 755C911 734 906 715 896 698C885 681 871 667 854 657C837 647 818 642 798 642C777 642 758 647 741 657C724 667 710 681 700 698C689 715 684 734 684 755Z"/></svg>' },
    { name: 'Spotify', category: 'MÚSICA', color: '#1ED760', plan: 'Plan Premium', slug: 'spotify-premium', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#1ED760" transform="translate(0 1200) scale(1 -1)" d="M600 1200C519 1200 441 1184 367 1153C295 1122 231 1079 176 1024C121 969 78 905 47 833C16 759 0 681 0 600C0 519 16 441 47 367C78 295 121 231 176 176C231 121 295 78 367 47C441 16 519 0 600 0C681 0 759 16 833 47C905 78 969 121 1024 176C1079 231 1122 295 1153 367C1184 441 1200 519 1200 600C1200 681 1184 759 1153 833C1123 905 1080 969 1025 1024C970 1079 906 1122 834 1153C760 1184 682 1200 600 1200ZM876 333C870 324 862 318 853 316C843 313 834 315 825 321C685 408 509 427 297 378C287 375 278 377 270 383C261 388 255 396 253 406C250 415 251 424 257 433C262 441 270 447 279 450C394 475 500 483 598 472C696 461 784 432 861 384C871 380 877 373 880 363C882 352 881 342 876 333ZM948 498C940 487 930 480 918 477C906 474 895 476 885 483C832 516 770 541 701 558C632 575 562 584 491 583C418 582 350 572 288 552C276 549 264 550 253 556C241 561 234 570 231 583C228 595 229 607 235 618C240 629 249 636 261 639C333 661 410 672 492 673C572 674 651 664 728 644C805 624 875 595 936 558C945 553 951 545 955 532C958 519 955 508 948 498ZM954 666C893 703 818 730 729 747C648 764 564 771 477 768C393 765 320 754 258 735C243 730 229 732 216 739C203 746 194 757 189 772C184 786 186 800 193 813C200 826 211 835 225 840C298 861 381 873 474 876C571 879 665 872 756 853C855 832 940 801 1011 759C1024 752 1033 740 1037 725C1041 709 1039 694 1032 681C1025 670 1013 663 998 660C982 657 967 659 954 666Z"/></svg>' },
    { name: 'ChatGPT', category: 'INTELIGENCIA ARTIFICIAL', color: '#f5f5ed', plan: 'Plan Plus', slug: 'chatgpt-plus', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#f5f5ed" transform="translate(0 1200) scale(1 -1)" d="M1114 709C1127 750 1132 791 1128 835C1123 878 1110 918 1089 955C1067 992 1039 1024 1004 1049C969 1074 931 1091 889 1100C847 1109 805 1108 763 1099C727 1140 683 1168 632 1185C580 1202 528 1205 475 1194C422 1183 375 1159 335 1123C294 1086 266 1042 249 991C207 982 169 965 134 940C99 915 70 883 49 846C27 809 14 769 10 726C5 683 10 642 23 601C36 560 57 523 86 491C73 450 68 408 73 366C77 323 90 282 112 245C133 208 161 177 196 152C231 127 269 110 311 101C353 92 395 92 438 101C466 68 500 43 539 26C578 9 620 0 663 0C706 0 748 9 787 27C826 44 859 69 889 101C918 132 939 169 952 210C994 219 1032 236 1067 261C1102 286 1130 318 1152 355C1173 392 1186 432 1191 475C1195 518 1190 559 1177 600C1164 641 1143 677 1114 709ZM663 79C637 78 612 83 587 92C562 101 539 114 519 131L765 273C771 276 776 281 780 287C783 293 785 300 785 307V643L886 585C887 584 887 583 888 582V303C888 262 878 225 858 191C837 156 810 129 776 109C741 89 704 79 663 79ZM180 285C167 308 158 332 153 358C148 384 148 410 153 435L399 293C406 290 412 288 419 288C426 288 432 290 439 293L731 462V345C731 344 730 343 729 342L487 202C452 182 414 172 374 173C334 173 297 183 263 203C228 222 201 250 180 285ZM117 806V805C130 828 147 848 168 865C188 882 210 895 235 904V620C235 613 237 607 241 601C244 594 249 589 255 586L545 418L444 360C443 359 442 359 441 360L199 499C164 520 137 547 117 582C97 617 87 654 87 694C87 733 97 771 117 806ZM947 612 655 782 756 840C757 841 759 841 760 840L1001 700C1039 679 1068 649 1088 610C1108 571 1116 530 1113 487C1109 444 1094 405 1068 370C1041 335 1008 310 967 295V579C967 586 965 593 962 599C958 604 953 609 947 612ZM1047 765V764L1040 768L802 907C796 910 789 912 782 912C775 912 768 910 762 907L470 739V855C470 856 471 857 472 858L713 998C751 1019 792 1029 836 1028C879 1026 919 1012 955 988C990 963 1016 930 1033 890C1050 849 1054 808 1047 765ZM416 893 415 557 314 615C313 616 313 617 312 618V896C313 940 325 980 348 1017C371 1054 403 1081 442 1100C481 1118 523 1124 566 1119C609 1114 648 1097 681 1069L435 927C429 924 424 919 421 913C418 907 416 900 416 893ZM470 525V675L600 750L731 675V525L601 450L470 525Z"/></svg>' },
    { name: 'ExpressVPN', category: 'PRIVACIDAD', color: '#ff544d', plan: 'Plan de 12 meses', slug: 'expressvpn', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#ff544d" transform="translate(0 1200) scale(1 -1)" d="M892 1083H585C538 1082 495 1069 456 1044C416 1019 386 985 366 943L302 805H1032C1042 805 1050 802 1057 796C1064 789 1067 781 1067 772C1067 763 1064 755 1057 749C1050 742 1042 739 1032 739H130L0 461H141C122 420 109 387 101 361C94 338 91 317 91 298C91 263 100 232 119 205C137 178 163 156 196 141C229 125 268 117 312 117H724C753 117 780 124 806 138C831 152 852 171 868 194C883 217 891 242 891 269C891 292 885 314 873 333C860 352 843 367 823 378C802 389 778 395 752 395H280C258 395 243 401 234 414C225 427 225 442 234 461H827C892 461 954 477 1012 508C1069 538 1114 578 1148 629C1183 682 1200 740 1200 802C1200 854 1187 902 1160 945C1133 988 1097 1021 1051 1045C1003 1070 950 1083 892 1083Z"/></svg>' },
    { name: 'Canva', category: 'DISEÑO', color: '#38d7dc', plan: 'Plan Pro', slug: 'canva-pro', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#38d7dc" transform="translate(0 1200) scale(1 -1)" d="M600 1200C519 1200 441 1184 366 1153C295 1122 231 1079 176 1024C121 969 78 905 47 834C16 759 0 681 0 600C0 519 16 441 47 366C78 295 121 231 176 176C231 121 295 78 366 47C441 16 519 0 600 0C681 0 759 16 834 47C905 78 969 121 1024 176C1079 231 1122 295 1153 366C1184 441 1200 519 1200 600C1200 681 1184 759 1153 834C1122 905 1079 969 1024 1024C969 1079 905 1122 834 1153C759 1184 681 1200 600 1200ZM348 816C367 816 383 810 396 799C409 787 417 773 418 756C420 741 418 727 411 715C404 703 393 693 377 686C369 681 363 679 359 679C354 678 351 680 350 683C349 686 350 689 353 693C367 704 376 716 380 729C383 738 383 751 381 768C380 777 376 785 371 791C365 796 359 799 352 799C332 799 311 786 288 761C265 736 247 706 234 671C219 633 214 598 218 567C221 545 228 527 239 512C253 494 271 485 293 485C307 485 323 489 341 497C354 504 365 510 373 516C381 522 389 529 396 537C395 552 398 568 406 584C413 600 424 613 438 623C453 634 470 639 489 639C502 639 513 637 522 632C531 627 536 619 537 610C538 599 535 591 528 586C523 583 517 581 511 581C506 581 502 582 498 583C494 584 492 586 492 589C491 591 493 593 497 595C500 596 503 598 504 600C505 602 506 605 506 609C504 618 497 622 484 622C473 622 463 618 454 609C445 600 439 590 435 577C431 564 430 553 432 542C433 534 436 527 440 522C443 517 448 514 454 514C460 514 466 518 473 525C479 532 483 541 485 552C487 559 491 566 497 571C502 576 508 578 514 578C519 578 523 575 525 569V562C520 544 519 533 520 530C520 524 523 521 528 521C531 521 536 523 544 528C551 532 559 537 567 544C576 587 580 609 580 612C581 619 583 625 587 628C592 633 599 636 610 636C616 636 620 633 621 627V621L614 590C625 604 637 616 652 625C667 634 679 639 689 639C694 639 698 638 701 636C704 633 705 630 705 626C705 617 704 609 701 603C692 580 686 555 681 530C681 521 684 516 691 516C697 516 705 519 714 525C726 532 737 541 746 554V564C746 585 748 602 751 614C752 620 757 626 764 631C771 636 777 639 782 639C785 639 787 638 789 637C791 635 792 633 792 630C792 627 791 625 790 624C782 598 778 577 778 561C778 545 780 532 784 521C784 520 784 520 785 519C786 518 787 518 788 518C789 518 795 523 804 532C815 544 824 556 832 569C816 580 808 596 808 617C808 634 812 647 821 657C830 667 839 672 850 672C859 672 867 669 873 663C878 656 881 647 881 636C881 621 877 605 868 588H873C884 587 894 591 902 600C903 603 906 605 909 606C918 617 928 626 940 633C952 640 965 643 978 643C991 643 1003 640 1012 635C1021 630 1026 623 1027 614C1028 603 1025 594 1018 589C1013 585 1007 583 1001 583C996 583 992 584 988 585C984 586 982 588 982 591C982 593 984 595 987 597C990 598 993 600 995 602C996 603 997 606 996 610C995 619 987 624 974 624C963 624 953 620 945 612C936 603 930 593 926 581C922 568 921 556 922 543C923 536 926 529 930 523C933 517 938 514 944 514C950 514 956 518 963 525C969 532 974 541 977 552C979 559 983 565 989 570C994 575 1000 578 1006 578C1011 578 1015 575 1017 569C1017 562 1015 552 1010 537C1003 524 1001 514 1003 506C1004 493 1009 483 1018 477C1019 476 1021 474 1022 471C1022 467 1020 465 1015 465C1012 465 1011 465 1010 466C988 475 975 490 970 511C959 498 947 492 934 492C923 492 912 497 903 506C894 515 888 525 886 538C885 549 887 560 890 571C879 564 869 561 859 561H850C840 545 829 531 817 520C806 509 796 501 787 495C781 492 775 491 768 490C763 490 759 492 758 495C753 502 750 514 748 529C737 516 724 506 709 499C696 492 685 489 676 489C667 489 661 491 656 496C651 501 647 507 646 516V535C649 552 654 570 661 589C664 596 665 600 665 602C665 604 664 605 662 605C658 605 652 601 643 594C634 586 626 577 619 567C611 555 606 545 603 537L598 514C597 507 593 501 587 496C581 491 575 489 570 489C564 489 560 492 559 497V504L561 516C550 508 540 502 530 497C520 492 512 490 507 490C500 490 494 492 490 496C485 499 483 504 482 511C471 497 459 490 444 490C435 490 427 493 419 499C411 504 405 511 401 520C386 503 372 491 358 482C330 463 302 454 274 454C261 454 247 457 234 464C223 469 214 476 206 483C196 492 188 504 182 518C176 531 173 545 172 559C168 586 171 616 180 647C189 678 204 708 224 735C243 762 266 783 292 799C313 810 331 816 348 816ZM837 651C834 651 832 649 831 646C829 643 828 639 828 634C828 627 830 621 833 614C836 607 839 601 843 597C847 606 849 616 849 626C849 634 848 640 845 645C842 649 840 651 837 651Z"/></svg>' }
  ];
  var nvTimer = 0;

  function renderNvMatrix(customBrands) {
    var root = document.querySelector('.nv-matrix');
    if (!root) return;
    var brands = (Array.isArray(customBrands) && customBrands.length) ? customBrands.slice(0, 6) : DEFAULT_NV_BRANDS;
    var stage = root.querySelector('.nv-stage'), feature = root.querySelector('.nv-feature'), plan = root.querySelector('.nv-plan'),
        title = root.querySelector('.nv-feature-label'), category = root.querySelector('.nv-category'), count = root.querySelector('.nv-count'),
        btn = root.querySelector('.nv-control'), cards = [].slice.call(root.querySelectorAll('.nv-logo')), dots = [].slice.call(root.querySelectorAll('.nv-dots i'));
    var index = 0, paused = false, visible = true;
    var reduce = matchMedia('(prefers-reduced-motion: reduce)'), fine = matchMedia('(hover:hover) and (pointer:fine)');

    function visualFor(b) {
      if (b.image) return '<img src="' + escHtml(b.image) + '" alt="' + escHtml(b.name || '') + '">';
      if (b.svg) return b.svg;
      return '<span style="font-size:24px;font-weight:800;color:' + escHtml(b.color || '#fff') + '">' + escHtml((b.name || '?')[0]) + '</span>';
    }

    cards.forEach(function (card, i) {
      var b = brands[i];
      if (!b) { card.hidden = true; return; }
      card.hidden = false;
      card.style.setProperty('--brand', b.color || '#e50914');
      card.setAttribute('aria-label', 'Mostrar ' + (b.name || ''));
      var imgBox = card.querySelector('.nv-img'); if (imgBox) imgBox.innerHTML = visualFor(b);
      var nm = card.querySelector('.nv-name'); if (nm) nm.textContent = b.name || '';
      var pl = card.querySelector('.nv-cardplan'); if (pl) pl.textContent = b.plan || '';
    });

    function show(i) {
      index = i; var b = brands[i] || brands[0];
      root.style.setProperty('--accent', b.color || '#e50914');
      feature.innerHTML = visualFor(b);
      plan.textContent = b.plan || '';
      title.textContent = b.name || '';
      category.textContent = (b.category || '').toUpperCase();
      count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(brands.length).padStart(2, '0');
      cards.forEach(function (x, j) { x.setAttribute('aria-pressed', String(i === j)); });
      dots.forEach(function (x, j) { x.classList.toggle('nv-on', i === j); });
      if (!reduce.matches) { feature.classList.remove('nv-enter'); void feature.offsetWidth; feature.classList.add('nv-enter'); }
    }
    function schedule() {
      clearInterval(nvTimer);
      root.dataset.paused = String(paused || !visible || document.hidden || reduce.matches);
      if (!paused && visible && !document.hidden && !reduce.matches) nvTimer = setInterval(function () { show((index + 1) % brands.length); }, 4200);
    }
    root._nvBrands = brands;
    root._nvShow = show;
    root._nvSchedule = schedule;

    if (!root.dataset.nvBound) {
      root.dataset.nvBound = '1';
      btn.addEventListener('click', function () {
        paused = !paused;
        btn.textContent = paused ? '▶ REANUDAR' : 'Ⅱ PAUSAR';
        btn.setAttribute('aria-label', paused ? 'Reanudar animación' : 'Pausar animación');
        schedule();
      });
      cards.forEach(function (b, i) { b.addEventListener('click', function () { if (root._nvShow) root._nvShow(i); if (root._nvSchedule) root._nvSchedule(); }); });
      root.addEventListener('pointermove', function (e) {
        if (!fine.matches || reduce.matches) return;
        var r = root.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        stage.style.transform = 'rotateY(' + (x * 9) + 'deg) rotateX(' + (-y * 7) + 'deg)';
      });
      root.addEventListener('pointerleave', function () { stage.style.transform = ''; });
      for (var i = 0; i < 14; i++) {
        var p = document.createElement('i');
        p.className = 'nv-spark';
        p.setAttribute('aria-hidden', 'true');
        p.style.cssText = '--x:' + ((i * 41 % 150) - 75) + 'px;--y:' + ((i * 29 % 110) - 55) + 'px;--delay:-' + (i * 0.29) + 's';
        stage.appendChild(p);
      }
      if ('IntersectionObserver' in window) new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; if (root._nvSchedule) root._nvSchedule(); }, { threshold: 0.1 }).observe(root);
      document.addEventListener('visibilitychange', function () { if (root._nvSchedule) root._nvSchedule(); });
      reduce.addEventListener('change', function () { if (root._nvSchedule) root._nvSchedule(); });
    }
    var featIdx = 0;
    brands.forEach(function (b, i) { if (b && b.featured && !featIdx) featIdx = i; });
    show(featIdx);
    schedule();
  }

  /* ---------- API pública para los scripts de página ---------- */
  window.ANC = {
    money: money, switchCurrency: switchCurrency, toast: toast,
    openProduct: openProduct, toggleFav: toggleFav,
    favs: favs, CURRENCY: function () { return CURRENCY; },
    applyTheme: applyTheme, toggleTheme: toggleTheme,
    state: state, renderCatalog: renderCatalog, bestPlan: bestPlan, syncCurrency: syncCurrency,
    remoteCatalog: syncRemoteCatalog, renderPalette: renderPalette, renderRibbon: renderRibbon,
    DEFAULT_NV_BRANDS: DEFAULT_NV_BRANDS, renderNvMatrix: renderNvMatrix,
    buildWhatsappUrl: buildWhatsappUrl, hydrateWhatsappLinks: hydrateWhatsappLinks
  };
})();
