/* ============================================================================
   ASTRO NOVA CODE — page.js
   Lógica por página (dispatch sobre <body data-page>). Se apoya en window.ANC
   (app.js) y en la API del backend. Sin dependencias.
   ============================================================================ */
(function () {
  'use strict';
  var page = document.body.getAttribute('data-page');
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var API = window.ANC || {};

  async function j(url, opts) {
    var r = await fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
    var d = await r.json().catch(function () { return {}; });
    return { ok: r.ok, code: r.status, data: d };
  }
  function me() { return j('/api/auth/me').then(function (r) { return r.data.user; }); }

  function renderPaymentMethodBox(m, inputId, fakeQrFn) {
    if (!m) return '';
    if (m.id === 'binance') {
      var payId = m.detail || 'Sin configurar';
      var binName = m.accountName || '—';
      var bonus = m.bonus || '—';
      var warn = m.note || 'Solo se acreditarán pagos confirmados enviados a este Binance Pay ID.';
      return '<div class="anc-binance-box">' +
        '<b>💰 Depósito Binance Pay</b>' +
        '<div class="anc-binance-kv">' +
        '<div>Pay ID: <span class="anc-binance-val">' + esc(payId) + '</span> ' +
        (m.detail ? '<button type="button" class="anc-chipbtn" data-copy-val="' + esc(m.detail) + '">Copiar</button>' : '') + '</div>' +
        '<div>Nombre Binance: <span class="anc-binance-val">' + esc(binName) + '</span></div>' +
        '</div>' +
        '<ol class="anc-binance-steps">' +
        '<li>1️⃣ Envía el monto exacto en USDT al Pay ID de arriba.</li>' +
        '<li>2️⃣ Copia tu Binance Order ID.</li>' +
        '<li>3️⃣ Pega tu Binance Order ID aquí.</li>' +
        '</ol>' +
        '<p class="anc-binance-warn">⚠️ ' + esc(warn) + '</p>' +
        '<div class="anc-binance-kv"><b>🎁 Bonus:</b><span>' + esc(bonus) + '</span></div>' +
        '<label class="anc-label" style="gap:6px;"><b>Envía tu Binance Order ID abajo:</b>' +
        '<input type="text" id="' + esc(inputId) + '" class="anc-binance-input" placeholder="TU ID ORDEN" autocomplete="off">' +
        '</label></div>';
    }
    if (m.id === 'wallet') {
      return '<p class="anc-muted anc-small">' + esc(m.note || 'Pago inmediato con tu billetera.') + '</p>';
    }
    var extra = '';
    if (m.detail) extra += '<div><b>Referencia / Cuenta:</b> <span class="anc-mono">' + esc(m.detail) + '</span> <button type="button" class="anc-chipbtn" data-copy-val="' + esc(m.detail) + '">Copiar</button></div>';
    if (m.accountName) extra += '<div><b>Titular:</b> ' + esc(m.accountName) + '</div>';
    if (m.trc20) extra += '<div><b>TRC-20:</b> <span class="anc-mono anc-small">' + esc(m.trc20) + '</span></div>';
    if (m.bep20) extra += '<div><b>BEP-20:</b> <span class="anc-mono anc-small">' + esc(m.bep20) + '</span></div>';
    if (m.bonus) extra += '<div><b>🎁 Bonus:</b> ' + esc(m.bonus) + '</div>';
    if (!extra) extra = '<div class="anc-muted anc-small">Solicita el número o cuenta de <b>' + esc(m.label || m.name) + '</b> directamente al confirmar por WhatsApp.</div>';
    var qr = (m.id === 'usdt' && (m.trc20 || m.bep20) && fakeQrFn) ? '<figure class="anc-qr"><div class="anc-qr-art">' + fakeQrFn() + '</div><figcaption>Escanea con USDT TRC-20 / BEP-20. Adjunta la tx abajo o en soporte.</figcaption></figure>' : '';
    return '<div class="anc-binance-box">' +
      (m.note ? '<p class="anc-muted anc-small" style="margin:0;">' + esc(m.note) + '</p>' : '') +
      (extra ? '<div class="anc-binance-kv">' + extra + '</div>' : '') +
      qr +
      '<label class="anc-label" style="gap:6px;"><span>Código de operación / referencia (opcional)</span>' +
      '<input type="text" id="' + esc(inputId) + '" class="anc-ceo-input" placeholder="Ej. N° operación o hash">' +
      '</label></div>';
  }

  /* ============ CATÁLOGO (index / products / best-sellers) ============ */
  function catalog() {
    if (page === 'best-sellers') { API.state.sort = 'best'; var s = $('#anc-sort'); if (s) s.value = 'best'; }
    if (page === 'index' && location.search.indexOf('shelf=') >= 0) API.state.shelf = new URLSearchParams(location.search).get('shelf');
    var grid = $('#anc-grid');
    // Skeleton de carga
    if (grid) grid.innerHTML = Array(10).fill('<div class="anc-skel anc-skel-card"></div>').join('');
    API.remoteCatalog().then(function () { API.renderCatalog(false); });
  }

  /* ============ PRODUCTO ============ */
  function productPage() {
    var slug = location.pathname.split('/')[2] || '';
    API.remoteCatalog().then(function () {
      var p = ANCProductBySlug(slug);
      if (!p) { showGone(); return; }
      var cat = ANCCategoryById(p.category);
      var off = p.status === 'outofstock' || p.stock === 0;
      var hue = off ? 'var(--ruby)' : (Number(p.hue) === 6 ? '#3b82f6' : 'var(--g-' + p.hue + ')');
      var icoEl = $('#anc-pp-icon');
      if (p.image) icoEl.innerHTML = '<img class="anc-tile-img" src="' + esc(p.image) + '" alt="' + esc(p.name) + '">';
      else icoEl.textContent = p.icon;
      icoEl.style.background = hue;
      $('#anc-pp-title').textContent = p.name;
      $('#anc-pp-desc').textContent = p.description || '';
      var extraEl = $('#anc-pp-extra');
      if (extraEl) {
        var blocks = [
          { k: 'benefits', t: 'Beneficios Premium' },
          { k: 'specs', t: 'Especificaciones del servicio' },
          { k: 'conditions', t: 'Condiciones de uso' },
          { k: 'requestDetails', t: 'Detalle de solicitud' }
        ].filter(function (b) { return p[b.k] && String(p[b.k]).trim(); });
        extraEl.innerHTML = blocks.map(function (b) {
          return '<div style="padding-top:10px;border-top:1px solid var(--line);"><h3 style="margin:0 0 4px;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink);">' + b.t + '</h3><p class="anc-pp-desc">' + esc(p[b.k]) + '</p></div>';
        }).join('');
      }
      var g = $('#anc-pp-group'); g.textContent = cat ? cat.name : 'Categoría'; g.href = '/products?cat=' + p.category;
      var crumb = $('#anc-crumb'); crumb.textContent = p.name; crumb.href = '/product/' + p.slug;
      $('#anc-pp-badges').innerHTML =
        '<span class="anc-pp-badge anc-pp-badge-' + (off ? '' : 'ok') + '">' +
        (p.status === 'onorder' ? 'A PEDIDO' : p.status === 'outofstock' ? 'AGOTADO' : 'DISPONIBLE') + '</span>' +
        (p.featured ? '<span class="anc-pp-badge">PREMIUM</span>' : '') +
        (p.offers ? '<span class="anc-pp-badge">OFERTA</span>' : '') +
        '<span class="anc-pp-badge">' + p.warranty + '</span>' +
        '<span class="anc-pp-badge">' + (p.delivery === 'instant' ? 'Entrega inmediata' : 'Entrega manual') + '</span>';
      $('#anc-pp-points').innerHTML =
        '<li><svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg> ' + p.warranty + '</li>' +
        '<li><svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg> ' +
        (p.delivery === 'instant' ? 'Llega en minutos tras verificar el pago' : 'Entregado por nuestro equipo') + '</li>';
      $('#anc-pp-receive').innerHTML =
        '<li><b>Elige tu plan</b><span>Elige duración y cantidad; el total se actualiza solo.</span></li>' +
        '<li><b>Abona</b><span>Con tu saldo o por Yape, Plin, transferencia, Binance Pay, USDT o PayPal.</span></li>' +
        '<li><b>Recibe</b><span>Tu login aparece en tu cuenta y llega a tu correo.</span></li>';

      // Buybox con planes
      var buybox = $('#anc-pp-buybox');
      var sel = 0;
      var heart = $('#anc-pp-heart');
      heart.setAttribute('data-fav', p.slug);
      heart.setAttribute('aria-pressed', String(API.favs().indexOf(p.slug) >= 0));
      buybox.innerHTML =
        '<div class="anc-pp-price"><span data-price data-pen="' + p.plans[0].pricePEN + '" data-usd="' + p.plans[0].priceUSD + '" id="anc-pp-price"></span><small>USD 0</small></div>' +
        '<div class="anc-plans" id="anc-plans" role="radiogroup"></div>' +
        '<div class="anc-qty-row"><span class="anc-label" style="display:inline">Cantidad</span>' +
        '<div class="anc-qty"><button type="button" data-q="-1" aria-label="Menos">−</button><span class="anc-qty-n" id="anc-pp-q">1</span><button type="button" data-q="1" aria-label="Más">+</button></div></div>' +
        '<button class="anc-btn anc-btn-primary anc-btn-wide" id="anc-pp-buy">' + (off ? 'Notificarme' : 'Continuar al pago') + '</button>' +
        '<a class="anc-btn-link" href="/product/' + p.slug + '">Ver detalles</a>';
      var plansEl = $('#anc-plans');
      plansEl.innerHTML = p.plans.map(function (pl, i) {
        var isOff = pl.stock === 0;
        return '<button class="anc-plan' + (i === 0 ? '' : ' anc-plan-off') + (isOff ? ' anc-plan-off' : '') + '" role="radio" aria-checked="' + (i === 0 ? 'true' : 'false') + '" data-i="' + i + '" ' + (isOff ? 'disabled' : '') + '>'
          + '<span class="anc-plan-dot"></span><span class="anc-plan-text"><b>' + pl.label + '</b><span>' + pl.duration + (isOff ? ' · agotado' : ' · ' + pl.stock + ' en stock') + '</span></span>' +
          '<span class="anc-plan-price" data-pen2="' + pl.pricePEN + '" data-usd2="' + pl.priceUSD + '">' + money2(pl.pricePEN, pl.priceUSD) + (pl.discount ? ' <small>-' + pl.discount + '%</small>' : '') + '</span></button>';
      }).join('');
      function money2(pen, usd) { return API.CURRENCY() === 'PEN' ? 'S/ ' + pen : '$ ' + usd; }
      function pick(i) {
        sel = i;
        $$('#anc-plans .anc-plan').forEach(function (b, j) { b.setAttribute('aria-checked', String(j === i)); });
        var pl = p.plans[i];
        var priceEl = $('#anc-pp-price');
        priceEl.setAttribute('data-pen', pl.pricePEN); priceEl.setAttribute('data-usd', pl.priceUSD);
        priceEl.textContent = money2(pl.pricePEN, pl.priceUSD);
      }
      plansEl.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b && !b.disabled) pick(+b.getAttribute('data-i')); });
      buybox.addEventListener('click', function (e) {
        var q = e.target.closest('[data-q]');
        if (q) { var n = +$('#anc-pp-q').textContent + (+q.getAttribute('data-q')); $('#anc-pp-q').textContent = Math.min(10, Math.max(1, n)); return; }
        if (e.target.closest('#anc-pp-buy')) {
          if (off) { API.toast('Te avisaremos cuando vuelva a estar disponible.', 'ok'); return; }
          var pl = p.plans[sel];
          sessionStorage.setItem('anc-checkout', JSON.stringify({
            slug: p.slug, plan: sel, qty: +$('#anc-pp-q').textContent,
            amount: API.CURRENCY() === 'PEN' ? pl.pricePEN * +$('#anc-pp-q').textContent : pl.priceUSD * +$('#anc-pp-q').textContent,
            currency: API.CURRENCY()
          }));
          location.href = '/checkout';
        }
      });
      // Similar en la misma categoría
      var similar = ANCCatalog.PRODUCTS.filter(function (x) { return x.category === p.category && x.slug !== p.slug && x.status !== 'hidden'; }).slice(0, 4);
      $('#anc-pp-similar').innerHTML = similar.map(function (x, i) {
        return '<a class="anc-pc anc-hue-' + x.hue + '" style="--i:' + i + '" href="/product/' + x.slug + '"><span class="anc-pc-media" style="height:72px"><span class="anc-tile-face" style="width:44px;height:44px;font-size:30px;background:var(--g-' + x.hue + ')">' + x.icon + '</span></span><span class="anc-pc-body" style="display:block;padding:8px 10px"><span class="anc-pc-name" style="min-height:0;-webkit-line-clamp:2">' + x.name + '</span></span></a>';
      }).join('') || '<p class="anc-empty">No hay otros productos en esta categoría.</p>';
      pick(0);
      // Barra de compra en móvil
      if (window.matchMedia('(max-width:899px)').matches) {
        var bb = $('#anc-pp-buybar'); bb.hidden = false;
        $('#anc-pp-bb-name').textContent = p.name;
        $('#anc-pp-bb-meta').textContent = p.plans[0].label + ' · ' + money2(p.plans[0].pricePEN, p.plans[0].priceUSD);
        $('#anc-pp-bb-buy').addEventListener('click', function () { $('#anc-pp-buy').click(); });
      }
    });
    function showGone() {
      $('#anc-pp-main').innerHTML = '<div class="anc-gone"><div class="anc-gone-mark">∅</div><h1>Producto no disponible</h1><p class="anc-muted">Este producto fue despublicado o no existe.</p><div class="anc-gone-actions"><a class="anc-btn anc-btn-primary" href="/products">Ver el catálogo</a></div></div>';
    }
  }

  /* ============ CHECKOUT ============ */
  async function checkout() {
    var payload;
    try { payload = JSON.parse(sessionStorage.getItem('anc-checkout') || 'null'); } catch (e) { payload = null; }
    if (!payload) { location.href = '/products'; return; }
    await API.remoteCatalog();
    var p = ANCProductBySlug(payload.slug);
    if (!p) { location.href = '/products'; return; }
    var plans = Array.isArray(p.plans) && p.plans.length ? p.plans : [{ label: 'Estándar', duration: '1 mes', pricePEN: 0, priceUSD: 0, stock: p.stock || 1 }];
    var planIdx = (payload.plan >= 0 && plans[payload.plan]) ? payload.plan : 0;
    var plan = plans[planIdx];
    var qty = Math.max(1, Math.min(10, +payload.qty || 1));
    var cur = payload.currency || API.CURRENCY();
    var money3 = function (pen, usd) { return cur === 'USD' ? '$ ' + usd : 'S/ ' + pen; };

    var icoEl = $('#anc-co-ico');
    if (p.image) icoEl.innerHTML = '<img class="anc-tile-img" src="' + esc(p.image) + '" alt="' + esc(p.name) + '">';
    else icoEl.textContent = p.icon || '📦';
    icoEl.style.background = Number(p.hue) === 6 ? '#3b82f6' : 'var(--g-' + (p.hue != null ? p.hue : 0) + ')';
    function renderPlanMeta() {
      $('#anc-co-name').textContent = p.name + ' · ' + plan.label;
      $('#anc-co-plan').textContent = (plan.duration || '') + (p.warranty ? ' · ' + p.warranty : '');
    }
    renderPlanMeta();
    if (plans.length > 1) {
      var planSel = document.createElement('select');
      planSel.id = 'anc-co-plan-sel';
      planSel.className = 'anc-ceo-input';
      planSel.style.marginTop = '6px';
      planSel.setAttribute('aria-label', 'Cambiar plan');
      planSel.innerHTML = plans.map(function (pl, i) {
        return '<option value="' + i + '"' + (i === planIdx ? ' selected' : '') + '>' + esc(pl.label) + ' — ' + money3(pl.pricePEN, pl.priceUSD) + '</option>';
      }).join('');
      $('#anc-co-plan').insertAdjacentElement('afterend', planSel);
      planSel.addEventListener('change', function () {
        planIdx = +planSel.value || 0;
        plan = plans[planIdx] || plans[0];
        payload.plan = planIdx;
        sessionStorage.setItem('anc-checkout', JSON.stringify(payload));
        renderPlanMeta();
        updateFigures();
      });
    }
    $('#anc-co-qty .anc-qty-n').textContent = qty;

    var FALLBACK_METHODS = [
      { id: 'binance', label: 'Binance Pay', cls: 'anc-mi-binance', ic: '◆', note: 'Solo se acreditarán pagos confirmados enviados a este Binance Pay ID.' },
      { id: 'whatsapp', label: 'Acordar por WhatsApp', cls: 'anc-mi-wallet', ic: '💬', note: 'Envía tu pedido por WhatsApp y coordina el pago directamente con nosotros.' }
    ];
    var pmRes = await j('/api/payment-methods');
    var rawMethods = (pmRes.ok && Array.isArray(pmRes.data.methods) && pmRes.data.methods.length) ? pmRes.data.methods : FALLBACK_METHODS;
    var METHODS = rawMethods.filter(function (m) { return m.id !== 'wallet'; });
    if (!METHODS.length) METHODS = FALLBACK_METHODS;

    function totalOf(q) { return { pen: plan.pricePEN * q, usd: plan.priceUSD * q }; }
    function updateFigures() {
      var t = totalOf(qty);
      $('#anc-co-subtotal').textContent = money3(t.pen, t.usd);
      var disc = plan.discount ? Math.round(t.pen * plan.discount / 100) : 0;
      $('#anc-co-disc').textContent = plan.discount ? '−' + (cur === 'USD' ? '$' : 'S/ ') + (cur === 'USD' ? Math.round(t.usd * plan.discount / 100) : disc) + ' (' + plan.discount + '%)' : '0';
      var tot = cur === 'USD' ? t.usd - Math.round(t.usd * plan.discount / 100) : t.pen - disc;
      $('#anc-co-total').textContent = money3(tot, tot);
      $('#anc-co-amount').textContent = money3(tot, tot);
    }
    // Chips de método
    var methodsEl = $('#anc-co-methods');
    methodsEl.innerHTML = METHODS.map(function (m, i) {
      return '<button data-m="' + esc(m.id) + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '"><span class="anc-mi ' + esc(m.cls || 'anc-mi-wallet') + '">' + esc(m.ic || '💳') + '</span>' + esc(m.label || m.name) + '</button>';
    }).join('');
    var curMethod = METHODS[0].id;
    function showMethod() {
      var m = METHODS.filter(function (x) { return x.id === curMethod; })[0];
      var d = $('#anc-co-method-detail');
      d.innerHTML = renderPaymentMethodBox(m, 'anc-co-pay-ref', fakeQr);
    }
    $('#anc-co-method-detail').addEventListener('click', function (e) {
      var cp = e.target.closest('[data-copy-val]');
      if (!cp) return;
      var val = cp.getAttribute('data-copy-val');
      if (navigator.clipboard) navigator.clipboard.writeText(val).catch(function () {});
      API.toast('Copiado: ' + val, 'ok');
    });
    methodsEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]'); if (!b) return;
      curMethod = b.getAttribute('data-m');
      $$('#anc-co-methods button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      showMethod();
    });

    // Navegación entre pasos
    function show(step) {
      $('#anc-co-summary').hidden = step !== 1;
      $('#anc-co-pay').hidden = step !== 2;
      $('#anc-co-done').hidden = step !== 3;
      $$('#anc-steps li').forEach(function (li, i) {
        var n = i + 1;
        li.className = n < step ? 'anc-step-done' : (n === step ? 'anc-step-now' : '');
      });
    }
    show(1);
    updateFigures();
    $('#anc-co-to-pay').addEventListener('click', function () { updateFigures(); showMethod(); show(2); });
    $('#anc-co-back').addEventListener('click', function () { show(1); });
    $$('#anc-co-qty [data-q]').forEach(function (b) {
      b.addEventListener('click', function () {
        var n = qty + (+b.getAttribute('data-q')); qty = Math.min(10, Math.max(1, n));
        $('#anc-co-qty .anc-qty-n').textContent = qty; updateFigures();
      });
    });
    $$('#anc-co-summary [data-cur]').forEach(function (b) {
      b.addEventListener('click', function () {
        cur = b.getAttribute('data-cur');
        var ps = $('#anc-co-plan-sel');
        if (ps) {
          Array.prototype.forEach.call(ps.options, function (opt, i) {
            var pl = plans[i];
            if (pl) opt.textContent = pl.label + ' — ' + money3(pl.pricePEN, pl.priceUSD);
          });
        }
        updateFigures(); showMethod();
      });
    });

    $('#anc-co-confirm').addEventListener('click', async function () {
      var err = $('#anc-co-err'); err.hidden = true;
      var refEl = $('#anc-co-pay-ref');
      var paymentRef = refEl ? refEl.value.trim() : '';
      if (curMethod === 'binance' && !paymentRef) {
        err.textContent = 'Pega tu Binance Order ID antes de confirmar.';
        err.hidden = false;
        if (refEl) refEl.focus();
        return;
      }
      var btn = $('#anc-co-confirm'); btn.disabled = true; btn.textContent = 'Enviando…';
      $('#anc-co-timebar').hidden = false;
      var contact = ($('#anc-co-contact') ? $('#anc-co-contact').value.trim() : '');
      var r = await j('/api/orders', { method: 'POST', body: JSON.stringify({ slug: p.slug, plan: payload.plan, qty: qty, currency: cur, method: curMethod, paymentRef: paymentRef, customerName: contact }) });
      if (!r.ok) {
        err.hidden = false;
        err.textContent = r.data.error || 'No se pudo registrar el pedido.';
        btn.disabled = false; btn.textContent = '💬 Confirmar y enviar por WhatsApp';
        return;
      }
      var o = r.data.order;
      if (r.data.whatsapp !== undefined) window.__ANC_WHATSAPP = r.data.whatsapp;
      var mObj = METHODS.filter(function (m) { return m.id === o.method; })[0];
      var mLabel = mObj ? (mObj.label || mObj.name) : o.method;
      var wspMsg = '¡Hola! Quiero confirmar mi pedido *' + o.code + '* en Astro Nova Code:\n' +
        '• Producto: *' + o.productName + '*\n' +
        '• Plan: ' + o.planLabel + ' (' + (o.duration || '') + ')\n' +
        '• Cantidad: ' + o.qty + '\n' +
        '• Total: *' + money3(o.amount, o.amount) + '*\n' +
        '• Método de pago: ' + mLabel +
        (o.paymentRef ? '\n• Order ID / Ref: ' + o.paymentRef : '') +
        (contact ? '\n• Cliente: ' + contact : '');
      var wspNum = String(window.__ANC_WHATSAPP || '').replace(/\D/g, '');
      var wspUrl = (API.buildWhatsappUrl ? API.buildWhatsappUrl(wspMsg) : ('https://wa.me/' + wspNum + '?text=' + encodeURIComponent(wspMsg)));
      var wspBtn = $('#anc-co-wsp-btn');
      if (wspBtn) wspBtn.setAttribute('href', wspUrl);

      $('#anc-co-done-title').textContent = 'Pedido ' + o.code + ' listo';
      $('#anc-co-done-sub').textContent = 'Tu pedido fue registrado sin necesidad de cuenta. Envía el mensaje por WhatsApp para coordinar la entrega.';
      $('#anc-co-receipt').innerHTML =
        '<div><dt>Código</dt><dd class="anc-mono">' + esc(o.code) + '</dd></div>' +
        '<div><dt>Producto</dt><dd>' + esc(o.productName) + ' · ' + esc(o.planLabel) + '</dd></div>' +
        '<div><dt>Cantidad</dt><dd>' + o.qty + '</dd></div>' +
        '<div><dt>Método</dt><dd>' + esc(mLabel) + '</dd></div>' +
        (o.paymentRef ? '<div><dt>Order ID / Ref</dt><dd class="anc-mono">' + esc(o.paymentRef) + '</dd></div>' : '') +
        '<div class="anc-cart-total"><dt>Total</dt><dd>' + money3(o.amount, o.amount) + '</dd></div>';
      show(3);
      API.toast('Pedido ' + o.code + ' registrado. Abriendo WhatsApp…', 'ok');
      try { window.open(wspUrl, '_blank', 'noopener'); } catch (e) {}
    });
    function fakeQr() {
      // Patrón decorativo (no es un QR real ni un dato del proveedor).
      var s = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#fff"/>';
      for (var i = 0; i < 10; i++) for (var k = 0; k < 10; k++) if ((i * 7 + k * 3 + (i ^ k)) % 3 === 0) s += '<rect x="' + (5 + i * 9) + '" y="' + (5 + k * 9) + '" width="8" height="8" fill="#111"/>';
      return s + '</svg>';
    }
    updateFigures(); show(1);
  }

  /* ============ LOGIN / REGISTER ============ */
  function auth() {
    $$('[data-pwd]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = document.getElementById(b.getAttribute('data-pwd'));
        if (!i) return;
        i.type = i.type === 'password' ? 'text' : 'password';
        b.textContent = i.type === 'password' ? 'Mostrar' : 'Ocultar';
      });
    });
    var login = $('#anc-login-form');
    if (login) {
      login.addEventListener('submit', async function (e) {
        e.preventDefault();
        var err = $('#anc-login-err'); err.hidden = true;
        var btn = $('#anc-login-submit'); btn.disabled = true; btn.textContent = 'Iniciando…';
        var r = await j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: login.email.value, password: login.password.value, remember: login.remember.checked }) });
        btn.disabled = false; btn.textContent = 'Iniciar sesión';
        if (!r.ok) { err.textContent = r.data.error || 'No se pudo iniciar sesión'; err.hidden = false; return; }
        API.toast('Hola de nuevo.', 'ok');
        var next = new URLSearchParams(location.search).get('next') || '/account';
        setTimeout(function () { location.href = next; }, 350);
      });
    }
    var reg = $('#anc-reg-form');
    if (reg) {
      var meter = $('#anc-reg-meter');
      var pw = $('#anc-reg-password');
      pw.addEventListener('input', function () {
        var v = pw.value; var ok = v.length >= 8 && /[A-Z]/.test(v) && /[0-9]/.test(v) && /[^A-Za-z0-9]/.test(v);
        meter.style.color = ok ? 'var(--go)' : 'var(--muted)';
      });
      reg.addEventListener('submit', async function (e) {
        e.preventDefault();
        var err = $('#anc-reg-err'); err.hidden = true;
        var btn = $('#anc-reg-submit'); btn.disabled = true; btn.textContent = 'Creando…';
        if (reg.password.value !== reg.password2.value) { err.textContent = 'Las contraseñas no coinciden'; err.hidden = false; btn.disabled = false; btn.textContent = 'Crear cuenta'; return; }
        var r = await j('/api/auth/register', { method: 'POST', body: JSON.stringify({ email: reg.email.value, password: reg.password.value }) });
        btn.disabled = false; btn.textContent = 'Crear cuenta';
        if (!r.ok) { err.textContent = r.data.error || 'No se pudo crear la cuenta'; err.hidden = false; return; }
        var ok = $('#anc-reg-ok'); ok.textContent = 'Cuenta creada. Redirigiendo…'; ok.hidden = false;
        var next = new URLSearchParams(location.search).get('next') || '/account';
        setTimeout(function () { location.href = next; }, 500);
      });
    }
    // Recuperar contraseña
    if (new URLSearchParams(location.search).get('forgot') === '1' && login) {
      login.querySelector('.anc-btn-link').remove();
      var f = document.createElement('button');
      f.className = 'anc-btn-link'; f.textContent = 'Enviarme enlace de recuperación';
      f.addEventListener('click', async function () {
        var r = await j('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: login.email.value }) });
        API.toast(r.ok ? 'Si existe la cuenta, recibirás un enlace.' : 'Error', r.ok ? 'ok' : 'bad');
      });
      login.querySelector('.anc-authform-row').appendChild(f);
    }
  }

  /* ============ CUENTA ============ */
  async function account(section) {
    var user = await me();
    $$('.anc-aside [data-who-name], #anc-who-name').forEach(function (e) { e.textContent = user ? user.email.split('@')[0] : 'Invitado'; });
    $$('.anc-aside [data-who-email], #anc-who-email').forEach(function (e) { e.textContent = user ? user.email : 'Inicia sesión'; });
    $$('.anc-signout, #anc-signout, #anc-settings-signout').forEach(function (b) { b.hidden = !user; });
    var purse = $('.anc-aside [data-purse]'); if (purse) purse.hidden = !user;

    if (!user) {
      var nl = $('#anc-notlogged'); if (nl) nl.hidden = section !== 'home';
      return;
    }
    // Datos del panel
    var orders = (await j('/api/orders')).data.orders || [];
    var wallet = (await j('/api/wallet')).data || {};
    var warr = (await j('/api/warranty')).data.claims || [];
    var bal = wallet.wallet || 0;
    $$('.anc-purse-value, [data-purse-value]').forEach(function (e) { e.textContent = (API.CURRENCY() === 'USD' ? '$ ' : 'S/ ') + bal.toFixed(0); });
    var active = orders.filter(function (o) { return o.status === 'pending' || o.status === 'paid'; }).length;
    var subs = orders.filter(function (o) { return o.status === 'delivered' || o.status === 'done'; }).length;
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.textContent = v; };
    set('anc-acct-balance', (API.CURRENCY() === 'USD' ? '$ ' : 'S/ ') + bal.toFixed(0));
    set('anc-acct-active', active); set('anc-acct-subs', subs); set('anc-acct-warranty', warr.filter(function (w) { return w.status === 'abierta'; }).length);
    set('anc-hello', user.email.split('@')[0]);
    $$('.anc-signout, #anc-signout, #anc-settings-signout').forEach(function (b) { b.hidden = false; b.addEventListener('click', function () { j('/api/auth/logout', { method: 'POST' }).then(function () { location.href = '/login'; }); }); });

    // Secciones específicas
    if (section === 'orders' || section === 'home') renderOrders(orders, section === 'orders');
    if (section === 'payments') renderPayments(orders);
    if (section === 'warranty') renderWarranty(warr);
    if (section === 'wallet') renderWallet(user, bal);
  }
  function orderTrack(o) {
    var steps = ['Pagado', 'Verificado', 'Entregado', 'Completado'];
    var idx = o.status === 'pending' ? 0 : o.status === 'paid' ? 1 : o.status === 'delivered' ? 2 : 3;
    return '<ol class="anc-track">' + steps.map(function (s, i) {
      var cls = i < idx ? 'anc-track-done' : (i === idx ? 'anc-track-now' : '');
      return '<li class="' + cls + '"><span class="anc-track-dot">' + (i < idx ? '✓' : i + 1) + '</span>' + s + '</li>';
    }).join('') + '</ol>' + (o.login ? '<p class="anc-mono anc-small" style="color:var(--go)">Login: ' + o.login + '</p>' : '');
  }
  function statusPill(o) {
    var map = { pending: '<span class="anc-pill anc-pill-wait">Pendiente</span>', paid: '<span class="anc-pill anc-pill-wait">Pagado</span>', delivered: '<span class="anc-pill anc-pill-ok">Entregado</span>', done: '<span class="anc-pill anc-pill-ok">Completado</span>', failed: '<span class="anc-pill anc-pill-off">Fallido</span>' };
    return map[o.status] || '<span class="anc-pill anc-pill-off">' + o.status + '</span>';
  }
  function renderOrders(orders, full) {
    var body = full ? $('#anc-orders-body') : $('#anc-acct-stats');
    var wrap = full ? $('#anc-orders-body') : null;
    if (!wrap) return;
    if (!orders.length) { wrap.innerHTML = '<p class="anc-empty">Aún no tienes pedidos. <a href="/products">Compra el primero</a>.</p>'; return; }
    wrap.innerHTML = '<table class="anc-otable"><thead><tr><th>Producto</th><th>Código</th><th class="anc-o-qty">Cant.</th><th>Monto</th><th>Estado</th><th></th></tr></thead><tbody>' +
      orders.map(function (o) {
        return '<tr class="anc-orow">' +
          '<td class="anc-o-prod"><span class="anc-ico">🛍</span>' + o.productName + '</td>' +
          '<td class="anc-o-code"><span class="anc-mono">' + o.code + '</span></td>' +
          '<td class="anc-o-qty">' + o.qty + '</td>' +
          '<td class="anc-o-total">' + (o.currency === 'USD' ? '$' : 'S/') + ' ' + o.amount.toFixed(2) + '</td>' +
          '<td class="anc-o-status">' + statusPill(o) + '</td>' +
          '<td class="anc-o-actions"><button class="anc-chipbtn anc-o-open" data-code="' + o.code + '">Ver</button></td></tr>' +
          '<tr class="anc-odetail" data-detail="' + o.code + '" hidden><td colspan="6">' + orderTrack(o) + '</td></tr>';
      }).join('') + '</tbody></table>';
    wrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-code]'); if (!b) return;
      var d = wrap.querySelector('[data-detail="' + b.getAttribute('data-code') + '"]');
      if (d) d.hidden = !d.hidden;
    });
  }
  function renderPayments(orders) {
    var body = $('#anc-payments-body');
    if (!body) return;
    if (!orders.length) { body.innerHTML = '<p class="anc-empty">Sin pagos registrados.</p>'; return; }
    body.innerHTML = '<table class="anc-otable"><thead><tr><th>Referencia</th><th>Producto</th><th>Método</th><th>Monto</th><th>Estado</th></tr></thead><tbody>' +
      orders.map(function (o) {
        return '<tr><td class="anc-mono">' + o.code + '</td><td>' + o.productName + '</td><td>' + o.method + '</td><td class="anc-amount">' + (o.currency === 'USD' ? '$' : 'S/') + ' ' + o.amount.toFixed(2) + '</td><td>' + statusPill(o) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  function renderWarranty(claims) {
    var body = $('#anc-warranty-body');
    if (!body) return;
    if (!claims.length) { body.innerHTML = '<p class="anc-empty">Sin solicitudes. Si algo falla dentro de su garantía, ábrela arriba.</p>'; return; }
    body.innerHTML = '<table class="anc-otable"><thead><tr><th>Pedido</th><th>Producto</th><th>Motivo</th><th>Abierta</th><th>Estado</th></tr></thead><tbody>' +
      claims.map(function (w) {
        return '<tr><td class="anc-mono">' + w.orderCode + '</td><td>' + w.product + '</td><td>' + (w.reason || '—') + '</td><td>' + new Date(w.openedAt).toLocaleDateString('es-PE') + '</td><td>' + statusPill({ status: w.status === 'abierta' ? 'pending' : 'done' }) + '</td></tr>';
      }).join('') + '</tbody></table>';
    var openBtn = $('#anc-warranty-open');
    if (openBtn) openBtn.addEventListener('click', async function () {
      var code = $('#anc-warranty-code').value.trim();
      if (!code) { API.toast('Ingresa el código del pedido', 'bad'); return; }
      var r = await j('/api/warranty', { method: 'POST', body: JSON.stringify({ orderCode: code, reason: $('#anc-warranty-reason').value }) });
      if (r.ok) { API.toast('Solicitud de garantía abierta.', 'ok'); location.reload(); }
      else API.toast(r.data.error || 'No se pudo abrir la garantía', 'bad');
    });
  }
  async function renderWallet(user, bal) {
    var body = $('#anc-wallet-body');
    if (!body) return;
    var pmRes = await j('/api/payment-methods');
    var methods = (pmRes.ok && Array.isArray(pmRes.data.methods) ? pmRes.data.methods : []).filter(function (m) { return m.id !== 'wallet'; });
    if (!methods.length) {
      methods = [{ id: 'binance', label: 'Binance Pay', detail: '1145266571', accountName: 'Verox Dolinsky God', bonus: '', note: 'Solo se acreditarán pagos confirmados enviados a este Binance Pay ID.' }];
    }
    body.innerHTML =
      '<div class="anc-purse" style="width:100%"><div><span class="anc-purse-label">Saldo disponible</span><span class="anc-purse-value">' + (API.CURRENCY() === 'USD' ? '$ ' : 'S/ ') + bal.toFixed(0) + '</span></div></div>' +
      '<div class="anc-topup" style="display:grid;grid-template-columns:minmax(160px,220px) minmax(0,1fr);gap:16px;">' +
      '<div class="anc-topup-now"><b>Recarga rápida</b><span class="anc-muted anc-small">Elige un monto y método.</span>' +
      '<div class="anc-topup-chips anc-chips" id="anc-w-chips">' + [10, 25, 50, 100].map(function (a, idx) { return '<button data-a="' + a + '" aria-pressed="' + (idx === 0 ? 'true' : 'false') + '">' + (API.CURRENCY() === 'USD' ? '$' : 'S/') + ' ' + a + '</button>'; }).join('') + '</div></div>' +
      '<div class="anc-topup-pick"><label class="anc-label" style="display:flex">Método<select id="anc-w-method">' +
      methods.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.label) + '</option>'; }).join('') +
      '</select></label>' +
      '<div id="anc-w-detail"></div>' +
      '<button class="anc-btn anc-btn-primary" id="anc-w-go" style="margin-top:8px;">Recargar</button></div></div>';
    var amt = 10;
    function showWalletMethod() {
      var selId = $('#anc-w-method').value;
      var m = methods.filter(function (x) { return x.id === selId; })[0];
      $('#anc-w-detail').innerHTML = renderPaymentMethodBox(m, 'anc-w-ref');
    }
    showWalletMethod();
    $('#anc-w-method').addEventListener('change', showWalletMethod);
    $('#anc-w-detail').addEventListener('click', function (e) {
      var cp = e.target.closest('[data-copy-val]');
      if (!cp) return;
      var val = cp.getAttribute('data-copy-val');
      if (navigator.clipboard) navigator.clipboard.writeText(val).catch(function () {});
      API.toast('Copiado: ' + val, 'ok');
    });
    $('#anc-w-chips').addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b) return; amt = +b.getAttribute('data-a'); $$('#anc-w-chips button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); });
    $('#anc-w-go').addEventListener('click', async function () {
      var method = $('#anc-w-method').value;
      var refEl = $('#anc-w-ref');
      var paymentRef = refEl ? refEl.value.trim() : '';
      if (method === 'binance' && !paymentRef) {
        API.toast('Ingresa tu Binance Order ID', 'bad');
        if (refEl) refEl.focus();
        return;
      }
      var r = await j('/api/wallet/topup', { method: 'POST', body: JSON.stringify({ amount: amt, currency: API.CURRENCY(), method: method, paymentRef: paymentRef }) });
      if (r.ok) { API.toast('Recarga ' + r.data.ref + ' creada. Queda pendiente de verificación.', 'ok'); if (refEl) refEl.value = ''; }
      else API.toast(r.data.error || 'No se pudo crear la recarga', 'bad');
    });
  }

  /* ============ SOPORTE ============ */
  function support() {
    var form = $('#anc-support-form');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var err = $('#anc-support-err'); err.hidden = true;
      var btn = $('#anc-support-send'); btn.disabled = true;
      var r = await j('/api/support', { method: 'POST', body: JSON.stringify({ email: $('#anc-support-email').value, subject: $('#anc-support-subject').value, code: $('#anc-support-code').value, message: $('#anc-support-msg').value }) });
      btn.disabled = false;
      if (r.ok) { form.reset(); API.toast('Solicitud ' + r.data.ref + ' enviada. Te responderemos por correo.', 'ok'); }
      else { err.textContent = r.data.error || 'No se pudo enviar'; err.hidden = false; }
    });
  }

  /* ============ PANEL CEO ============ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var ceoState = {
    products: [],
    categories: [],
    counts: {},
    orders: [],
    payments: [],
    topups: [],
    paymentMethods: [],
    customers: [],
    warranty: [],
    banners: []
  };

  async function panelCEO() {
    var user = await me();
    if (!user || user.role !== 'ceo') {
      $('#anc-ceo-denied').hidden = false;
      if (user) $('#anc-ceo-denied-msg').textContent = 'Tu cuenta no tiene rol de CEO. Solicita acceso al administrador.';
      $('#anc-ceo-status').textContent = user ? 'Acceso restringido' : 'Sin sesión';
      return;
    }
    $('#anc-ceo-denied').hidden = true;
    $('#anc-ceo-app').hidden = false;
    $('#anc-ceo-status').textContent = 'Sesión de ' + user.email;
    bindCEOTabs();
    bindCEOProducts();
    bindCEOEditor();
    bindCEOPlans();
    bindCEOCategories();
    bindCEOOrders();
    bindCEOPayments();
    bindCEOCustomers();
    bindCEOWarranty();
    bindCEOBanners();
    bindCEOPremiumPlans();

    await Promise.all([
      loadOverview(),
      loadProducts(),
      loadCategories(),
      loadOrders(),
      loadPayments(),
      loadCustomers(),
      loadWarranty(),
      loadBanners(),
      loadPremiumPlans()
    ]);

    var initialTab = (location.hash || '#productos').replace(/^#/, '');
    if (!$('#anc-ceo-nav a[data-tab="' + initialTab + '"]')) initialTab = 'productos';
    activateCEOTab(initialTab, false);
  }

  function loadOverview() {
    return j('/api/admin/overview').then(function (r) {
      if (!r.ok) return;
      $$('[data-stat]').forEach(function (e) {
        var k = e.getAttribute('data-stat');
        e.textContent = k === 'sales' ? 'S/ ' + (r.data.sales || 0).toFixed(0) : (r.data[k] != null ? r.data[k] : '–');
      });
    });
  }

  function showPane(name) {
    $$('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== name; });
  }

  function activateCEOTab(tab, pushHash) {
    var link = $('#anc-ceo-nav a[data-tab="' + tab + '"]');
    if (!link) { tab = 'productos'; link = $('#anc-ceo-nav a[data-tab="productos"]'); }
    $$('#anc-ceo-nav a').forEach(function (x) { x.removeAttribute('aria-current'); });
    if (link) link.setAttribute('aria-current', 'page');
    showPane(tab);
    if (pushHash !== false && location.hash !== '#' + tab) {
      history.replaceState(null, '', '#' + tab);
    }
    if (tab === 'productos') loadProducts();
    else if (tab === 'planes') loadProducts().then(renderPlansManager);
    else if (tab === 'categorias') loadCategories();
    else if (tab === 'pedidos') loadOrders();
    else if (tab === 'pagos') loadPayments();
    else if (tab === 'clientes') loadCustomers();
    else if (tab === 'garantias') loadWarranty();
    else if (tab === 'banners') loadBanners();
    else if (tab === 'premium-plans') loadPremiumPlans();
  }

  function bindCEOTabs() {
    $$('#anc-ceo-nav a').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        activateCEOTab(a.getAttribute('data-tab'), true);
      });
    });
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '#productos').replace(/^#/, '');
      activateCEOTab(h, false);
    });
  }

  /* ---------- 1. PRODUCTOS + EDITOR ---------- */
  function catName(id) {
    var c = ceoState.categories.find(function (x) { return x.id === id; }) || ANCCategoryById(id);
    return c ? c.name : id;
  }

  var selectedProdSlugs = {};

  function getFilteredProducts() {
    var q = ($('#anc-ceo-prod-q') ? $('#anc-ceo-prod-q').value : '').trim().toLowerCase();
    return ceoState.products.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) >= 0 || p.slug.toLowerCase().indexOf(q) >= 0 || catName(p.category).toLowerCase().indexOf(q) >= 0;
    });
  }

  function syncProdSelectionUI(list) {
    var visible = list || getFilteredProducts();
    var allBtn = $('#anc-ceo-prod-select-all');
    var delBtn = $('#anc-ceo-delete-products');
    var selectedCount = Object.keys(selectedProdSlugs).filter(function (s) { return selectedProdSlugs[s]; }).length;
    if (allBtn) {
      allBtn.checked = visible.length > 0 && visible.every(function (p) { return !!selectedProdSlugs[p.slug]; });
    }
    if (delBtn) {
      if (!selectedCount) delBtn.textContent = '🗑 Eliminar';
      else if (ceoState.products.length > 0 && selectedCount >= ceoState.products.length) delBtn.textContent = '🗑 Eliminar todos (' + selectedCount + ')';
      else delBtn.textContent = '🗑 Eliminar (' + selectedCount + ')';
    }
  }

  function renderProductsTable() {
    var tb = $('#anc-ceo-product-table tbody');
    if (!tb) return;
    var list = getFilteredProducts();
    if (!list.length) {
      tb.innerHTML = '<tr><td colspan="7" class="anc-empty">Sin productos que coincidan.</td></tr>';
      syncProdSelectionUI(list);
      return;
    }
    tb.innerHTML = list.map(function (p) {
      var base = (p.plans && p.plans[0]) || { pricePEN: 0 };
      var pillCls = p.status === 'available' ? 'ok' : p.status === 'hidden' ? 'off' : 'wait';
      var pillTxt = p.status === 'available' ? 'Publicado' : p.status === 'hidden' ? 'Despublicado' : p.status === 'outofstock' ? 'Agotado' : 'A pedido';
      var isOn = p.status !== 'hidden';
      var checked = selectedProdSlugs[p.slug] ? ' checked' : '';
      var thumb = p.image
        ? '<img src="' + esc(p.image) + '" alt="" style="width:28px;height:28px;object-fit:cover;border-radius:4px;flex:none;">'
        : '<span style="font-size:18px;width:28px;text-align:center;flex:none;">' + esc(p.icon || '📦') + '</span>';
      return '<tr><td style="text-align:center;"><input type="checkbox" class="anc-ceo-prod-chk" data-slug="' + esc(p.slug) + '"' + checked + ' aria-label="Seleccionar ' + esc(p.name) + '"></td>' +
        '<td><div style="display:flex;align-items:center;gap:8px;">' + thumb + '<div><b>' + esc(p.name) + '</b><div class="anc-muted anc-small">' + esc(p.slug) + '</div></div></div></td>' +
        '<td>' + esc(catName(p.category)) + '</td>' +
        '<td><span class="anc-pill anc-pill-' + pillCls + '">' + pillTxt + '</span></td>' +
        '<td>' + (p.stock != null ? p.stock : 0) + '</td><td>S/ ' + base.pricePEN + '</td>' +
        '<td style="text-align:right;white-space:nowrap"><button type="button" class="anc-chipbtn" data-edit="' + esc(p.slug) + '">Editar</button> ' +
        '<button type="button" class="anc-chipbtn" data-pub="' + esc(p.slug) + '" data-on="' + isOn + '">' + (isOn ? 'Despublicar' : 'Publicar') + '</button></td></tr>';
    }).join('');
    syncProdSelectionUI(list);
  }

  function loadProducts() {
    return j('/api/admin/products').then(function (r) {
      if (!r.ok) return;
      ceoState.products = r.data.products || [];
      if (Array.isArray(r.data.categories) && r.data.categories.length) {
        ceoState.categories = r.data.categories;
        ANCCatalog.CATEGORIES = r.data.categories;
      }
      renderProductsTable();
      renderPlansManager();
    });
  }

  function bindCEOProducts() {
    var q = $('#anc-ceo-prod-q');
    if (q) q.addEventListener('input', renderProductsTable);
    var allChk = $('#anc-ceo-prod-select-all');
    if (allChk) {
      allChk.addEventListener('change', function () {
        var visible = getFilteredProducts();
        for (var i = 0; i < visible.length; i++) {
          if (allChk.checked) selectedProdSlugs[visible[i].slug] = true;
          else delete selectedProdSlugs[visible[i].slug];
        }
        renderProductsTable();
      });
    }
    var delProdsBtn = $('#anc-ceo-delete-products');
    if (delProdsBtn) {
      delProdsBtn.addEventListener('click', function () {
        var slugs = Object.keys(selectedProdSlugs).filter(function (s) { return selectedProdSlugs[s]; });
        if (!slugs.length) {
          API.toast('Marca uno o más productos (o la casilla superior para seleccionar todos).', 'bad');
          return;
        }
        var isAll = ceoState.products.length > 0 && slugs.length >= ceoState.products.length;
        var msg = isAll
          ? '¿Eliminar TODOS los productos del catálogo (' + slugs.length + ')? Esta acción no se puede deshacer.'
          : '¿Eliminar los ' + slugs.length + ' producto(s) seleccionado(s) del catálogo?';
        if (!confirm(msg)) return;
        j('/api/admin/products/delete-bulk', { method: 'POST', body: JSON.stringify(isAll ? { all: true } : { slugs: slugs }) }).then(function (r) {
          if (!r.ok) { API.toast(r.data.error || 'Error al eliminar', 'bad'); return; }
          selectedProdSlugs = {};
          API.toast('Se eliminaron ' + (r.data.removed || slugs.length) + ' producto(s).', 'ok');
          loadProducts(); loadOverview();
        });
      });
    }
    var tb = $('#anc-ceo-product-table tbody');
    if (tb) {
      tb.addEventListener('change', function (e) {
        var chk = e.target.closest('.anc-ceo-prod-chk');
        if (!chk) return;
        var slug = chk.getAttribute('data-slug');
        if (chk.checked) selectedProdSlugs[slug] = true;
        else delete selectedProdSlugs[slug];
        syncProdSelectionUI();
      });
      tb.addEventListener('click', function (e) {
        var ed = e.target.closest('[data-edit]');
        if (ed) { openEditor(ed.getAttribute('data-edit')); return; }
        var pub = e.target.closest('[data-pub]');
        if (pub) {
          var slug = pub.getAttribute('data-pub');
          var on = pub.getAttribute('data-on') === 'true';
          j('/api/admin/products', { method: 'POST', body: JSON.stringify({ product: { slug: slug, status: on ? 'hidden' : 'available', published: !on } }) })
            .then(function (r) {
              if (!r.ok) { API.toast(r.data.error || 'Error al actualizar', 'bad'); return; }
              API.toast(on ? 'Producto despublicado del catálogo.' : 'Producto publicado en el catálogo.', 'ok');
              loadProducts(); loadOverview();
            });
        }
      });
    }
    var expBtn = $('#anc-ceo-export-json');
    if (expBtn) {
      expBtn.addEventListener('click', function () {
        j('/api/admin/export-json').then(function (r) {
          if (!r.ok) { API.toast(r.data.error || 'Error al exportar', 'bad'); return; }
          var blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'astro-nova-code-' + new Date().toISOString().slice(0, 10) + '.json';
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 200);
          API.toast('JSON exportado correctamente.', 'ok');
        });
      });
    }
    var impIn = $('#anc-ceo-import-json');
    if (impIn) {
      impIn.addEventListener('change', function () {
        var f = impIn.files && impIn.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          var parsed;
          try { parsed = JSON.parse(ev.target.result); } catch (e) { API.toast('El archivo no es un JSON válido.', 'bad'); return; }
          if (!confirm('¿Importar "' + f.name + '"?\n\nNo se borrará ningún producto existente; solo se agregarán los nuevos y se actualizarán los que coincidan.')) return;
          j('/api/admin/import-json', { method: 'POST', body: JSON.stringify(parsed) }).then(function (r) {
            if (!r.ok) { API.toast(r.data.error || 'Error al importar', 'bad'); return; }
            var msg = 'JSON importado sin borrar existentes';
            if (r.data.added !== undefined) msg += ': ' + r.data.added + ' nuevos, ' + (r.data.updated || 0) + ' actualizados';
            msg += ' (Total: ' + (r.data.products || 0) + ' productos).';
            API.toast(msg, 'ok');
            loadOverview(); loadProducts(); loadCategories(); loadPayments(); loadBanners(); loadPremiumPlans();
          });
        };
        reader.readAsText(f);
        impIn.value = '';
      });
    }
  }

  async function openEditor(slug) {
    showPane('editor');
    var p = null;
    var r = await j('/api/admin/products');
    if (r.ok) {
      ceoState.products = r.data.products || [];
      if (Array.isArray(r.data.categories) && r.data.categories.length) ceoState.categories = r.data.categories;
      if (slug) p = ceoState.products.find(function (x) { return x.slug === slug; }) || null;
    } else if (slug) {
      p = ANCProductBySlug(slug) || null;
    }
    $('#anc-ceo-editor-title').textContent = p ? 'Editar: ' + p.name : 'Nuevo producto';
    $('#anc-ceo-p-slug').value = p ? p.slug : '';
    $('#anc-ceo-p-slug').readOnly = Boolean(p);
    $('#anc-ceo-p-name').value = p ? p.name : '';
    var catSel = $('#anc-ceo-p-cat');
    var cats = ceoState.categories.length ? ceoState.categories : (ANCCatalog.CATEGORIES || []);
    catSel.innerHTML = cats.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
    if (p) catSel.value = p.category;
    $('#anc-ceo-p-hue').value = String(p && p.hue != null ? p.hue : 6);
    $('#anc-ceo-p-icon').value = p ? p.icon : '🧠';
    if ($('#anc-ceo-p-image')) $('#anc-ceo-p-image').value = (p && p.image) ? p.image : '';
    $('#anc-ceo-p-status').value = p ? p.status : 'available';
    $('#anc-ceo-p-delivery').value = p ? p.delivery : 'instant';
    $('#anc-ceo-p-warranty').value = p ? p.warranty : 'Garantía 3 días';
    $('#anc-ceo-p-desc').value = p ? (p.description || '') : '';
    if ($('#anc-ceo-p-benefits')) $('#anc-ceo-p-benefits').value = (p && p.benefits) ? p.benefits : '';
    if ($('#anc-ceo-p-specs')) $('#anc-ceo-p-specs').value = (p && p.specs) ? p.specs : '';
    if ($('#anc-ceo-p-conditions')) $('#anc-ceo-p-conditions').value = (p && p.conditions) ? p.conditions : '';
    if ($('#anc-ceo-p-request')) $('#anc-ceo-p-request').value = (p && p.requestDetails) ? p.requestDetails : '';
    updateEditorPreview();
    renderPlanEditor(p);
    $('#anc-ceo-p-delete').hidden = !p;
  }

  function updateEditorPreview() {
    var prev = $('#anc-ceo-p-preview');
    if (!prev) return;
    var hueVal = +($('#anc-ceo-p-hue') ? $('#anc-ceo-p-hue').value : 5);
    var imgUrl = ($('#anc-ceo-p-image') ? $('#anc-ceo-p-image').value.trim() : '');
    var iconTxt = ($('#anc-ceo-p-icon') ? $('#anc-ceo-p-icon').value.trim() : '') || '🧠';
    prev.style.background = hueVal === 6 ? '#3b82f6' : 'var(--g-' + hueVal + ')';
    if (imgUrl) prev.innerHTML = '<img class="anc-tile-img" src="' + esc(imgUrl) + '" alt="">';
    else prev.textContent = iconTxt;
  }

  function readImageAsDataUrl(file, cb) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var res = ev.target.result;
      if (file.type === 'image/svg+xml' || res.length < 40000) { cb(res); return; }
      var img = new Image();
      img.onload = function () {
        var max = 960;
        var w = img.width, h = img.height;
        if (w > max || h > max) {
          var ratio = Math.min(max / w, max / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var webp = canvas.toDataURL('image/webp', 0.86);
        cb(webp && webp.indexOf('data:image/webp') === 0 ? webp : canvas.toDataURL('image/png'));
      };
      img.onerror = function () { cb(res); };
      img.src = res;
    };
    reader.readAsDataURL(file);
  }

  function planRow(pl) {
    var r = document.createElement('div');
    r.className = 'anc-plan-row';
    r.innerHTML =
      '<input type="text" class="pl-l" value="' + esc(pl.label || '') + '" placeholder="Nombre (ej. 1 mes)" aria-label="Nombre del plan">' +
      '<input type="text" class="pl-d" value="' + esc(pl.duration || pl.label || '') + '" placeholder="Duración" aria-label="Duración">' +
      '<input type="number" class="pl-pen" value="' + (pl.pricePEN != null ? pl.pricePEN : 0) + '" min="0" step="1" placeholder="S/" aria-label="Precio PEN">' +
      '<input type="number" class="pl-usd" value="' + (pl.priceUSD != null ? pl.priceUSD : 0) + '" min="0" step="1" placeholder="US$" aria-label="Precio USD">' +
      '<input type="number" class="pl-disc" value="' + (pl.discount != null ? pl.discount : 0) + '" min="0" max="95" step="1" placeholder="%" aria-label="Descuento %">' +
      '<input type="number" class="pl-st" value="' + (pl.stock != null ? pl.stock : 5) + '" min="0" step="1" placeholder="Stock" aria-label="Stock">' +
      '<button type="button" class="anc-chipbtn pl-x">Quitar</button>';
    return r;
  }

  function renderPlanEditor(p) {
    var box = $('#anc-ceo-plan-rows');
    box.innerHTML = '';
    var list = (p && Array.isArray(p.plans) && p.plans.length)
      ? p.plans
      : [{ label: '1 mes', duration: '1 mes', pricePEN: 10, priceUSD: 2, discount: 0, stock: 5 }];
    list.forEach(function (pl) { box.appendChild(planRow(pl)); });
  }

  function bindCEOEditor() {
    var box = $('#anc-ceo-plan-rows');
    if (box) {
      box.addEventListener('click', function (e) {
        var rm = e.target.closest('.pl-x');
        if (rm) rm.closest('.anc-plan-row').remove();
      });
    }
    var add = $('#anc-ceo-plan-add');
    if (add) add.addEventListener('click', function () {
      box.appendChild(planRow({ label: '', duration: '', pricePEN: 0, priceUSD: 0, discount: 0, stock: 5 }));
    });
    $('#anc-ceo-new').addEventListener('click', function () { openEditor(null); });
    $('#anc-ceo-refresh').addEventListener('click', function () { loadProducts(); loadOrders(); loadOverview(); });
    $('#anc-ceo-editor-close').addEventListener('click', function () { activateCEOTab('productos', true); });
    $('#anc-ceo-p-cancel').addEventListener('click', function () { activateCEOTab('productos', true); });
    ['#anc-ceo-p-hue', '#anc-ceo-p-icon', '#anc-ceo-p-image'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.addEventListener('input', updateEditorPreview);
      if (el) el.addEventListener('change', updateEditorPreview);
    });
    var imgFile = $('#anc-ceo-p-image-file');
    if (imgFile) imgFile.addEventListener('change', function () {
      var f = imgFile.files && imgFile.files[0];
      if (!f) return;
      readImageAsDataUrl(f, function (url) {
        if ($('#anc-ceo-p-image')) $('#anc-ceo-p-image').value = url;
        updateEditorPreview();
        API.toast('Logotipo cargado. Pulsa Guardar y publicar.', 'ok');
      });
      imgFile.value = '';
    });
    var imgClear = $('#anc-ceo-p-image-clear');
    if (imgClear) imgClear.addEventListener('click', function () {
      if ($('#anc-ceo-p-image')) $('#anc-ceo-p-image').value = '';
      updateEditorPreview();
    });
    $('#anc-ceo-p-delete').addEventListener('click', function () {
      var slug = $('#anc-ceo-p-slug').value;
      if (!slug || !confirm('¿Eliminar ' + slug + ' y retirarlo del catálogo?')) return;
      j('/api/admin/products/' + encodeURIComponent(slug), { method: 'DELETE' }).then(function (r) {
        if (r.ok) { API.toast('Producto eliminado del catálogo.', 'ok'); activateCEOTab('productos', true); loadOverview(); }
        else API.toast(r.data.error || 'Error', 'bad');
      });
    });
    $('#anc-ceo-p-save').addEventListener('click', function () {
      var rows = $$('#anc-ceo-plan-rows .anc-plan-row');
      var plans = rows.map(function (r, i) {
        var lbl = r.querySelector('.pl-l').value.trim() || '1 mes';
        var dur = r.querySelector('.pl-d').value.trim() || lbl;
        return {
          id: 'p' + (i + 1),
          label: lbl,
          duration: dur,
          pricePEN: +r.querySelector('.pl-pen').value || 0,
          priceUSD: +r.querySelector('.pl-usd').value || 0,
          discount: +r.querySelector('.pl-disc').value || 0,
          stock: Math.max(0, +r.querySelector('.pl-st').value || 0)
        };
      });
      if (!plans.length) plans.push({ id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 10, priceUSD: 2, discount: 0, stock: 5 });
      var maxStock = plans.reduce(function (m, pl) { return Math.max(m, pl.stock); }, 0);
      var product = {
        slug: $('#anc-ceo-p-slug').value.trim(),
        name: $('#anc-ceo-p-name').value.trim(),
        category: $('#anc-ceo-p-cat').value,
        hue: +$('#anc-ceo-p-hue').value || 0,
        icon: $('#anc-ceo-p-icon').value.trim() || '📦',
        image: $('#anc-ceo-p-image') ? $('#anc-ceo-p-image').value.trim() : '',
        status: $('#anc-ceo-p-status').value,
        delivery: $('#anc-ceo-p-delivery').value,
        warranty: $('#anc-ceo-p-warranty').value.trim(),
        description: $('#anc-ceo-p-desc').value.trim(),
        benefits: $('#anc-ceo-p-benefits') ? $('#anc-ceo-p-benefits').value.trim() : '',
        specs: $('#anc-ceo-p-specs') ? $('#anc-ceo-p-specs').value.trim() : '',
        conditions: $('#anc-ceo-p-conditions') ? $('#anc-ceo-p-conditions').value.trim() : '',
        requestDetails: $('#anc-ceo-p-request') ? $('#anc-ceo-p-request').value.trim() : '',
        plans: plans,
        stock: maxStock
      };
      if (!product.slug || !product.name) { API.toast('Slug y nombre son obligatorios', 'bad'); return; }
      j('/api/admin/products', { method: 'POST', body: JSON.stringify({ product: product }) }).then(function (r) {
        if (r.ok) { API.toast('Producto guardado y publicado en el catálogo.', 'ok'); activateCEOTab('productos', true); loadOverview(); }
        else API.toast(r.data.error || 'Error al guardar', 'bad');
      });
    });
  }

  /* ---------- 2. PLANES Y PRECIOS ---------- */
  function renderPlansManager() {
    var box = $('#anc-ceo-plans-list');
    if (!box) return;
    var q = ($('#anc-ceo-plans-q') ? $('#anc-ceo-plans-q').value : '').trim().toLowerCase();
    var list = ceoState.products.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) >= 0 || p.slug.toLowerCase().indexOf(q) >= 0;
    });
    if (!list.length) {
      box.innerHTML = '<p class="anc-empty">Sin productos que coincidan.</p>';
      return;
    }
    box.innerHTML = list.map(function (p) {
      var rows = (p.plans || []).map(function (pl, idx) {
        return '<div class="anc-plan-row" data-plan-idx="' + idx + '">' +
          '<input type="text" class="pl-l" value="' + esc(pl.label) + '" placeholder="Nombre" title="Nombre">' +
          '<input type="text" class="pl-d" value="' + esc(pl.duration) + '" placeholder="Duración" title="Duración">' +
          '<input type="number" class="pl-pen" value="' + (pl.pricePEN || 0) + '" min="0" placeholder="S/" title="Precio PEN">' +
          '<input type="number" class="pl-usd" value="' + (pl.priceUSD || 0) + '" min="0" placeholder="US$" title="Precio USD">' +
          '<input type="number" class="pl-disc" value="' + (pl.discount || 0) + '" min="0" max="95" placeholder="%" title="Descuento %">' +
          '<input type="number" class="pl-st" value="' + (pl.stock != null ? pl.stock : 0) + '" min="0" placeholder="Stock" title="Stock">' +
          '<button type="button" class="anc-chipbtn" data-pl-rm>Quitar</button>' +
          '</div>';
      }).join('');
      return '<div class="anc-ceo-plan-card" data-prod-slug="' + esc(p.slug) + '">' +
        '<div class="anc-ceo-plan-card-head">' +
        '<div><b>' + esc(p.icon + ' ' + p.name) + '</b> <span class="anc-muted anc-small">(' + esc(p.slug) + ')</span></div>' +
        '<div class="anc-filterbar" style="gap:6px;">' +
        '<button type="button" class="anc-chipbtn" data-pl-add>+ Plan</button>' +
        '<button type="button" class="anc-btn anc-btn-primary anc-btn-small" data-pl-save>Guardar planes</button>' +
        '</div></div>' +
        '<div class="anc-muted anc-small" style="display:grid;grid-template-columns:1.2fr 1fr 84px 84px 72px 72px auto;gap:8px;"><span>Plan</span><span>Duración</span><span>S/</span><span>US$</span><span>Desc %</span><span>Stock</span><span></span></div>' +
        '<div class="anc-ceo-plan-rows" style="display:flex;flex-direction:column;gap:6px;">' + rows + '</div>' +
        '</div>';
    }).join('');
  }

  function bindCEOPlans() {
    var q = $('#anc-ceo-plans-q');
    if (q) q.addEventListener('input', renderPlansManager);
    var rel = $('#anc-ceo-plans-reload');
    if (rel) rel.addEventListener('click', function () { loadProducts().then(renderPlansManager); });
    var box = $('#anc-ceo-plans-list');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var card = e.target.closest('[data-prod-slug]');
      if (!card) return;
      var slug = card.getAttribute('data-prod-slug');
      if (e.target.closest('[data-pl-rm]')) {
        var row = e.target.closest('.anc-plan-row');
        if (card.querySelectorAll('.anc-plan-row').length <= 1) { API.toast('Un producto debe tener al menos un plan.', 'bad'); return; }
        row.remove();
        return;
      }
      if (e.target.closest('[data-pl-add]')) {
        var rowsBox = card.querySelector('.anc-ceo-plan-rows');
        var div = planRow({ label: 'Nuevo plan', duration: '1 mes', pricePEN: 20, priceUSD: 5, discount: 0, stock: 5 });
        div.querySelector('.pl-x').setAttribute('data-pl-rm', '');
        rowsBox.appendChild(div);
        return;
      }
      if (e.target.closest('[data-pl-save]')) {
        var rows = Array.prototype.slice.call(card.querySelectorAll('.anc-plan-row'));
        var plans = rows.map(function (r, idx) {
          var lbl = r.querySelector('.pl-l').value.trim() || '1 mes';
          return {
            id: 'p' + (idx + 1),
            label: lbl,
            duration: r.querySelector('.pl-d').value.trim() || lbl,
            pricePEN: Math.max(0, +r.querySelector('.pl-pen').value || 0),
            priceUSD: Math.max(0, +r.querySelector('.pl-usd').value || 0),
            discount: Math.max(0, Math.min(95, +r.querySelector('.pl-disc').value || 0)),
            stock: Math.max(0, +r.querySelector('.pl-st').value || 0)
          };
        });
        var maxStock = plans.reduce(function (m, pl) { return Math.max(m, pl.stock); }, 0);
        j('/api/admin/products', { method: 'POST', body: JSON.stringify({ product: { slug: slug, plans: plans, stock: maxStock } }) })
          .then(function (r) {
            if (!r.ok) { API.toast(r.data.error || 'Error al guardar planes', 'bad'); return; }
            API.toast('Planes y precios actualizados.', 'ok');
            loadProducts(); loadOverview();
          });
      }
    });
  }

  /* ---------- 3. CATEGORÍAS ---------- */
  function renderCategories() {
    var tb = $('#anc-ceo-cat-table tbody');
    if (!tb) return;
    var cats = ceoState.categories;
    tb.innerHTML = cats.length ? cats.map(function (c) {
      var n = ceoState.counts[c.id] || 0;
      var vis = c.image
        ? '<img src="' + esc(c.image) + '" alt="" style="width:22px;height:22px;object-fit:cover;border-radius:4px;vertical-align:middle;">'
        : esc(c.icon);
      return '<tr><td style="font-size:18px">' + vis + '</td>' +
        '<td><b>' + esc(c.name) + '</b></td>' +
        '<td class="anc-mono">' + esc(c.id) + '</td>' +
        '<td>' + n + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' +
        '<button type="button" class="anc-chipbtn" data-cat-edit="' + esc(c.id) + '">Editar</button> ' +
        '<button type="button" class="anc-chipbtn anc-danger" data-cat-del="' + esc(c.id) + '">Eliminar</button></td></tr>';
    }).join('') : '<tr><td colspan="5" class="anc-empty">Sin categorías.</td></tr>';
  }

  function loadCategories() {
    return j('/api/admin/categories').then(function (r) {
      if (!r.ok) return;
      ceoState.categories = r.data.categories || [];
      ceoState.counts = r.data.counts || {};
      ANCCatalog.CATEGORIES = ceoState.categories;
      renderCategories();
    });
  }

  function bindCEOCategories() {
    var reset = $('#anc-ceo-cat-reset');
    if (reset) reset.addEventListener('click', function () {
      $('#anc-ceo-cat-id').value = '';
      $('#anc-ceo-cat-id').readOnly = false;
      $('#anc-ceo-cat-name').value = '';
      $('#anc-ceo-cat-icon').value = '📁';
      if ($('#anc-ceo-cat-image')) $('#anc-ceo-cat-image').value = '';
      $('#anc-ceo-cat-id').focus();
    });
    var catFile = $('#anc-ceo-cat-image-file');
    if (catFile) catFile.addEventListener('change', function () {
      var f = catFile.files && catFile.files[0];
      if (!f) return;
      readImageAsDataUrl(f, function (url) {
        if ($('#anc-ceo-cat-image')) $('#anc-ceo-cat-image').value = url;
        API.toast('Logo de categoría cargado. Pulsa Guardar categoría.', 'ok');
      });
      catFile.value = '';
    });
    var save = $('#anc-ceo-cat-save');
    if (save) save.addEventListener('click', function () {
      var id = $('#anc-ceo-cat-id').value.trim().toLowerCase();
      var name = $('#anc-ceo-cat-name').value.trim();
      var icon = $('#anc-ceo-cat-icon').value.trim() || '📁';
      var image = $('#anc-ceo-cat-image') ? $('#anc-ceo-cat-image').value.trim() : '';
      if (!id || !name) { API.toast('ID y nombre son obligatorios', 'bad'); return; }
      j('/api/admin/categories', { method: 'POST', body: JSON.stringify({ category: { id: id, name: name, icon: icon, image: image } }) })
        .then(function (r) {
          if (!r.ok) { API.toast(r.data.error || 'Error', 'bad'); return; }
          API.toast('Categoría guardada.', 'ok');
          $('#anc-ceo-cat-id').readOnly = false;
          $('#anc-ceo-cat-id').value = '';
          $('#anc-ceo-cat-name').value = '';
          if ($('#anc-ceo-cat-image')) $('#anc-ceo-cat-image').value = '';
          loadCategories(); loadProducts();
        });
    });
    var tb = $('#anc-ceo-cat-table tbody');
    if (tb) tb.addEventListener('click', function (e) {
      var ed = e.target.closest('[data-cat-edit]');
      if (ed) {
        var c = ceoState.categories.find(function (x) { return x.id === ed.getAttribute('data-cat-edit'); });
        if (!c) return;
        $('#anc-ceo-cat-id').value = c.id;
        $('#anc-ceo-cat-id').readOnly = true;
        $('#anc-ceo-cat-name').value = c.name;
        $('#anc-ceo-cat-icon').value = c.icon;
        if ($('#anc-ceo-cat-image')) $('#anc-ceo-cat-image').value = c.image || '';
        return;
      }
      var del = e.target.closest('[data-cat-del]');
      if (del) {
        var id = del.getAttribute('data-cat-del');
        if (!confirm('¿Eliminar la categoría "' + id + '"?')) return;
        j('/api/admin/categories/' + encodeURIComponent(id), { method: 'DELETE' }).then(function (r) {
          if (r.ok) { API.toast('Categoría eliminada.', 'ok'); loadCategories(); }
          else API.toast(r.data.error || 'Error', 'bad');
        });
      }
    });
  }

  /* ---------- 4. PEDIDOS ---------- */
  function orderStatusPill(st) {
    var map = {
      pending: '<span class="anc-pill anc-pill-wait">Pendiente</span>',
      paid: '<span class="anc-pill anc-pill-wait">Pagado</span>',
      delivered: '<span class="anc-pill anc-pill-ok">Entregado</span>',
      done: '<span class="anc-pill anc-pill-ok">Completado</span>',
      failed: '<span class="anc-pill anc-pill-off">Fallido</span>'
    };
    return map[st] || '<span class="anc-pill anc-pill-off">' + esc(st) + '</span>';
  }

  function renderOrdersTable() {
    var tb = $('#anc-ceo-orders-table tbody');
    if (!tb) return;
    var f = $('#anc-ceo-orders-filter') ? $('#anc-ceo-orders-filter').value : 'all';
    var list = ceoState.orders.filter(function (o) { return f === 'all' || o.status === f; });
    $('#anc-ceo-orders-count').textContent = list.length + ' de ' + ceoState.orders.length + ' pedidos';
    tb.innerHTML = list.length ? list.map(function (o) {
      var curSym = o.currency === 'USD' ? '$' : 'S/';
      var btns = '';
      if (o.status === 'pending') btns += '<button type="button" class="anc-chipbtn" data-ord-verify="' + esc(o.code) + '">Verificar</button> ';
      if (o.status === 'pending' || o.status === 'paid') btns += '<button type="button" class="anc-chipbtn" data-ord-deliver="' + esc(o.code) + '">Entregar</button> ';
      if (o.status === 'delivered') btns += '<button type="button" class="anc-chipbtn" data-ord-done="' + esc(o.code) + '">Completar</button> ';
      if (o.status !== 'failed' && o.status !== 'done') btns += '<button type="button" class="anc-chipbtn anc-danger" data-ord-fail="' + esc(o.code) + '">Fallido</button>';
      return '<tr><td class="anc-mono">' + esc(o.code) + '</td>' +
        '<td>' + esc(o.customer) + '</td>' +
        '<td><b>' + esc(o.productName) + '</b><div class="anc-muted anc-small">' + esc(o.planLabel || '') + ' × ' + (o.qty || 1) + '</div></td>' +
        '<td class="anc-amount">' + curSym + ' ' + Number(o.amount || 0).toFixed(2) + '</td>' +
        '<td>' + esc(o.method) + '</td>' +
        '<td class="anc-mono anc-small">' + (o.paymentRef ? esc(o.paymentRef) : '—') + '</td>' +
        '<td>' + orderStatusPill(o.status) + '</td>' +
        '<td class="anc-mono anc-small">' + (o.login ? esc(o.login) : '—') + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' + btns + '</td></tr>';
    }).join('') : '<tr><td colspan="9" class="anc-empty">Sin pedidos.</td></tr>';
  }

  function loadOrders() {
    j('/api/admin/whatsapp').then(function (rw) {
      if (rw.ok && $('#anc-ceo-wsp-num')) $('#anc-ceo-wsp-num').value = rw.data.whatsapp || '';
    });
    return j('/api/admin/orders').then(function (r) {
      if (!r.ok) return;
      ceoState.orders = r.data.orders || [];
      renderOrdersTable();
    });
  }

  function bindCEOOrders() {
    var wspSave = $('#anc-ceo-wsp-save');
    if (wspSave) wspSave.addEventListener('click', function () {
      var num = ($('#anc-ceo-wsp-num') ? $('#anc-ceo-wsp-num').value : '').replace(/\D/g, '');
      j('/api/admin/whatsapp', { method: 'POST', body: JSON.stringify({ whatsapp: num }) }).then(function (r) {
        if (!r.ok) { API.toast(r.data.error || 'Error', 'bad'); return; }
        window.__ANC_WHATSAPP = r.data.whatsapp || '';
        if (API.hydrateWhatsappLinks) API.hydrateWhatsappLinks();
        API.toast(num ? 'WhatsApp guardado: +' + num : 'WhatsApp limpiado.', 'ok');
      });
    });
    var flt = $('#anc-ceo-orders-filter');
    if (flt) flt.addEventListener('change', renderOrdersTable);
    var tb = $('#anc-ceo-orders-table tbody');
    if (!tb) return;
    tb.addEventListener('click', function (e) {
      var v = e.target.closest('[data-ord-verify]');
      if (v) {
        j('/api/admin/verify-payment', { method: 'POST', body: JSON.stringify({ code: v.getAttribute('data-ord-verify') }) })
          .then(function (r) {
            API.toast(r.ok ? 'Pago verificado y pedido actualizado.' : (r.data.error || 'Error'), r.ok ? 'ok' : 'bad');
            loadOrders(); loadPayments(); loadOverview();
          });
        return;
      }
      var del = e.target.closest('[data-ord-deliver]');
      if (del) {
        var code = del.getAttribute('data-ord-deliver');
        var ord = ceoState.orders.find(function (x) { return x.code === code; });
        var login = prompt('Credenciales / código de entrega (deja vacío para generar automático):', (ord && ord.login) || '');
        if (login === null) return;
        j('/api/admin/orders/update', { method: 'POST', body: JSON.stringify({ code: code, status: 'delivered', login: login }) })
          .then(function (r) {
            API.toast(r.ok ? 'Pedido marcado como entregado.' : (r.data.error || 'Error'), r.ok ? 'ok' : 'bad');
            loadOrders(); loadPayments(); loadOverview();
          });
        return;
      }
      var dn = e.target.closest('[data-ord-done]');
      if (dn) {
        j('/api/admin/orders/update', { method: 'POST', body: JSON.stringify({ code: dn.getAttribute('data-ord-done'), status: 'done' }) })
          .then(function (r) {
            API.toast(r.ok ? 'Pedido completado.' : (r.data.error || 'Error'), r.ok ? 'ok' : 'bad');
            loadOrders(); loadOverview();
          });
        return;
      }
      var fl = e.target.closest('[data-ord-fail]');
      if (fl) {
        var fcode = fl.getAttribute('data-ord-fail');
        if (!confirm('¿Marcar el pedido ' + fcode + ' como fallido?')) return;
        j('/api/admin/orders/update', { method: 'POST', body: JSON.stringify({ code: fcode, status: 'failed' }) })
          .then(function (r) {
            API.toast(r.ok ? 'Pedido marcado como fallido.' : (r.data.error || 'Error'), r.ok ? 'ok' : 'bad');
            loadOrders(); loadPayments(); loadOverview();
          });
      }
    });
  }

  /* ---------- 5. PAGOS ---------- */
  function paymentMethodCardHtml(m, isNew) {
    var isBinance = m.id === 'binance';
    var isYapePlin = m.id === 'yape' || m.id === 'plin';
    var isTransfer = m.id === 'transfer';
    var isUsdt = m.id === 'usdt';
    var isWallet = m.id === 'wallet';

    var detailLabel = isBinance ? 'Pay ID'
      : (isYapePlin ? 'Número de celular / QR'
      : (isTransfer ? 'N° Cuenta / CCI'
      : (isUsdt ? 'Detalle / Info'
      : (isWallet ? 'Detalle de saldo'
      : 'Pay ID / Cuenta / Referencia'))));

    var detailPh = isBinance ? '1145266571'
      : (isYapePlin ? '987654321'
      : (isTransfer ? '191-0000000-0-00'
      : (isWallet ? 'Siempre activo'
      : 'Cuenta, Pay ID o número')));

    var accLabel = isBinance ? 'Nombre Binance'
      : (isTransfer ? 'Banco y Titular'
      : (isYapePlin ? 'Nombre del titular'
      : (isWallet ? 'Administrador'
      : 'Nombre Binance / Titular')));

    var accPh = isBinance ? 'Verox Dolinsky God'
      : (isTransfer ? 'BCP - Juan Pérez'
      : (isYapePlin ? 'Nombre titular'
      : (isWallet ? 'Interno'
      : 'Nombre del titular')));

    var notePh = isBinance ? 'Solo se acreditarán pagos confirmados enviados a este Binance Pay ID.'
      : (isYapePlin ? 'Paga por referencia; verificamos y confirmamos.'
      : (isTransfer ? 'A nuestra cuenta; adjunta el comprobante.'
      : (isWallet ? 'Pago inmediato con tu billetera.'
      : 'Instrucciones visibles para el cliente al pagar.')));

    return '<div class="anc-ceo-method-chip" data-pm-card="' + esc(m.id || '') + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
      '<b>' + esc((m.ic || '💳') + ' ' + (m.label || 'Nuevo método')) + '</b>' +
      '<span class="anc-pill anc-pill-' + (m.active ? 'ok' : 'off') + '">' + (m.active ? 'Activo' : 'Inactivo') + '</span>' +
      '</div>' +
      '<div class="anc-ceo-method-fields">' +
      '<label class="anc-label">ID<input type="text" class="anc-ceo-input pm-id" value="' + esc(m.id || '') + '" ' + (isNew ? '' : 'readonly') + ' placeholder="binance"></label>' +
      '<label class="anc-label">Nombre<input type="text" class="anc-ceo-input pm-label" value="' + esc(m.label || '') + '" placeholder="Binance Pay"></label>' +
      '<label class="anc-label">Icono<input type="text" class="anc-ceo-input pm-ic" value="' + esc(m.ic || '💳') + '" placeholder="◆"></label>' +
      '<label class="anc-label">Estado<select class="anc-ceo-input pm-active"><option value="true"' + (m.active ? ' selected' : '') + '>Activo</option><option value="false"' + (!m.active ? ' selected' : '') + '>Inactivo</option></select></label>' +
      '<label class="anc-label anc-full">' + esc(detailLabel) + '<input type="text" class="anc-ceo-input pm-detail" value="' + esc(m.detail || '') + '" placeholder="' + esc(detailPh) + '"></label>' +
      '<label class="anc-label anc-full">' + esc(accLabel) + '<input type="text" class="anc-ceo-input pm-acc" value="' + esc(m.accountName || '') + '" placeholder="' + esc(accPh) + '"></label>' +
      '<label class="anc-label anc-full">Bonus (opcional)<input type="text" class="anc-ceo-input pm-bonus" value="' + esc(m.bonus || '') + '" placeholder="ej. +10% saldo"></label>' +
      (isUsdt ? '<label class="anc-label anc-full">Dirección TRC-20<input type="text" class="anc-ceo-input pm-trc20" value="' + esc(m.trc20 || '') + '"></label><label class="anc-label anc-full">Dirección BEP-20<input type="text" class="anc-ceo-input pm-bep20" value="' + esc(m.bep20 || '') + '"></label>' : '') +
      '<label class="anc-label anc-full">Nota / Instrucciones<input type="text" class="anc-ceo-input pm-note" value="' + esc(m.note || '') + '" placeholder="' + esc(notePh) + '"></label>' +
      '</div>' +
      '<div class="anc-filterbar" style="justify-content:flex-end;gap:8px;margin-top:auto;padding-top:6px;">' +
      '<button type="button" class="anc-chipbtn anc-danger" data-pm-del>Eliminar</button>' +
      '<button type="button" class="anc-btn anc-btn-primary anc-btn-small" data-pm-save>Guardar</button>' +
      '</div></div>';
  }

  function renderPaymentsTables() {
    var tb = $('#anc-ceo-pay-table tbody');
    if (tb) {
      var f = $('#anc-ceo-pay-filter') ? $('#anc-ceo-pay-filter').value : 'all';
      var list = ceoState.payments.filter(function (p) {
        return f === 'all' || (f === 'verified' ? p.verified : !p.verified);
      });
      tb.innerHTML = list.length ? list.map(function (p) {
        return '<tr><td class="anc-mono">' + esc(p.code) + '</td><td>' + esc(p.customer || '—') + '</td>' +
          '<td class="anc-amount">' + (p.currency === 'USD' ? '$' : 'S/') + ' ' + Number(p.amount || 0).toFixed(2) + '</td>' +
          '<td>' + esc(p.method) + '</td>' +
          '<td class="anc-mono anc-small">' + (p.paymentRef ? esc(p.paymentRef) : '—') + '</td>' +
          '<td>' + orderStatusPill(p.status) + '</td>' +
          '<td>' + (p.verified ? '<span class="anc-pill anc-pill-ok">✓ Verificado</span>' : '<span class="anc-pill anc-pill-wait">No</span>') + '</td>' +
          '<td style="text-align:right">' + (p.verified ? '<span class="anc-muted anc-small">Confirmado</span>' : '<button type="button" class="anc-chipbtn" data-verify="' + esc(p.code) + '">Marcar verificado</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="anc-empty">Sin pagos.</td></tr>';
    }

    var ttb = $('#anc-ceo-topups-table tbody');
    if (ttb) {
      ttb.innerHTML = ceoState.topups.length ? ceoState.topups.map(function (t) {
        var pill = t.status === 'approved' ? '<span class="anc-pill anc-pill-ok">Aprobada</span>'
          : t.status === 'rejected' ? '<span class="anc-pill anc-pill-off">Rechazada</span>'
          : '<span class="anc-pill anc-pill-wait">Pendiente</span>';
        var acts = t.status === 'pending'
          ? '<button type="button" class="anc-chipbtn" data-topup-ok="' + esc(t.ref) + '">Aprobar (+saldo)</button> <button type="button" class="anc-chipbtn anc-danger" data-topup-no="' + esc(t.ref) + '">Rechazar</button>'
          : '<span class="anc-muted anc-small">Resuelta</span>';
        return '<tr><td class="anc-mono">' + esc(t.ref) + '</td><td>' + esc(t.customer) + '</td>' +
          '<td class="anc-amount">' + (t.currency === 'USD' ? '$' : 'S/') + ' ' + Number(t.amount || 0).toFixed(2) + '</td>' +
          '<td>' + esc(t.method) + '</td>' +
          '<td class="anc-mono anc-small">' + (t.paymentRef ? esc(t.paymentRef) : '—') + '</td>' +
          '<td>' + pill + '</td><td style="text-align:right;white-space:nowrap">' + acts + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="anc-empty">Sin solicitudes de recarga.</td></tr>';
    }

    var mbox = $('#anc-ceo-pay-methods');
    if (mbox) {
      var listM = ceoState.paymentMethods || [];
      mbox.innerHTML = listM.length ? listM.map(function (m) { return paymentMethodCardHtml(m, false); }).join('') : '<p class="anc-empty">Sin métodos configurados. Pulsa "+ Añadir método".</p>';
    }
  }

  function loadPayments() {
    return j('/api/admin/payments').then(function (r) {
      if (!r.ok) return;
      ceoState.payments = r.data.payments || [];
      ceoState.topups = r.data.topups || [];
      ceoState.paymentMethods = r.data.paymentMethods || [];
      renderPaymentsTables();
    });
  }

  function bindCEOPayments() {
    var flt = $('#anc-ceo-pay-filter');
    if (flt) flt.addEventListener('change', renderPaymentsTables);
    var tb = $('#anc-ceo-pay-table tbody');
    if (tb) tb.addEventListener('click', function (e) {
      var b = e.target.closest('[data-verify]'); if (!b) return;
      j('/api/admin/verify-payment', { method: 'POST', body: JSON.stringify({ code: b.getAttribute('data-verify') }) }).then(function (r2) {
        API.toast(r2.ok ? 'Pago verificado.' : (r2.data.error || 'Error'), r2.ok ? 'ok' : 'bad');
        loadPayments(); loadOrders(); loadOverview();
      });
    });
    var ttb = $('#anc-ceo-topups-table tbody');
    if (ttb) ttb.addEventListener('click', function (e) {
      var ok = e.target.closest('[data-topup-ok]');
      var no = e.target.closest('[data-topup-no]');
      if (!ok && !no) return;
      var ref = (ok || no).getAttribute(ok ? 'data-topup-ok' : 'data-topup-no');
      var action = ok ? 'approve' : 'reject';
      j('/api/admin/topups/verify', { method: 'POST', body: JSON.stringify({ ref: ref, action: action }) }).then(function (r2) {
        API.toast(r2.ok ? (ok ? 'Recarga aprobada y acreditada.' : 'Recarga rechazada.') : (r2.data.error || 'Error'), r2.ok ? 'ok' : 'bad');
        loadPayments(); loadCustomers();
      });
    });

    var addPm = $('#anc-ceo-pm-add');
    var mbox = $('#anc-ceo-pay-methods');
    if (addPm && mbox) {
      addPm.addEventListener('click', function () {
        var tmp = document.createElement('div');
        tmp.innerHTML = paymentMethodCardHtml({ id: '', label: '', ic: '💳', active: true, detail: '', accountName: '', bonus: '', note: '' }, true);
        mbox.appendChild(tmp.firstChild);
      });
    }
    if (mbox) {
      mbox.addEventListener('click', function (e) {
        var card = e.target.closest('[data-pm-card]');
        if (!card) return;
        if (e.target.closest('[data-pm-save]')) {
          var id = card.querySelector('.pm-id').value.trim().toLowerCase();
          var label = card.querySelector('.pm-label').value.trim();
          if (!id || !label) { API.toast('ID y nombre son obligatorios', 'bad'); return; }
          var trc = card.querySelector('.pm-trc20');
          var bep = card.querySelector('.pm-bep20');
          var method = {
            id: id,
            label: label,
            ic: card.querySelector('.pm-ic').value.trim() || '💳',
            active: card.querySelector('.pm-active').value === 'true',
            detail: card.querySelector('.pm-detail').value.trim(),
            accountName: card.querySelector('.pm-acc').value.trim(),
            bonus: card.querySelector('.pm-bonus').value.trim(),
            trc20: trc ? trc.value.trim() : '',
            bep20: bep ? bep.value.trim() : '',
            note: card.querySelector('.pm-note').value.trim()
          };
          j('/api/admin/payment-methods', { method: 'POST', body: JSON.stringify({ method: method }) }).then(function (r2) {
            if (!r2.ok) { API.toast(r2.data.error || 'Error al guardar', 'bad'); return; }
            ceoState.paymentMethods = r2.data.methods || [];
            renderPaymentsTables();
            API.toast('Método "' + label + '" guardado.', 'ok');
          });
          return;
        }
        if (e.target.closest('[data-pm-del]')) {
          var delId = card.getAttribute('data-pm-card') || card.querySelector('.pm-id').value.trim();
          if (!delId) { card.remove(); return; }
          if (!confirm('¿Eliminar el método "' + delId + '"?')) return;
          j('/api/admin/payment-methods/' + encodeURIComponent(delId), { method: 'DELETE' }).then(function (r2) {
            if (!r2.ok) { API.toast(r2.data.error || 'Error al eliminar', 'bad'); return; }
            ceoState.paymentMethods = r2.data.methods || [];
            renderPaymentsTables();
            API.toast('Método "' + delId + '" eliminado.', 'ok');
          });
        }
      });
    }
  }

  /* ---------- 6. CLIENTES ---------- */
  function renderCustomersTable() {
    var tb = $('#anc-ceo-customers-table tbody');
    if (!tb) return;
    var q = ($('#anc-ceo-cust-q') ? $('#anc-ceo-cust-q').value : '').trim().toLowerCase();
    var list = ceoState.customers.filter(function (c) { return !q || c.email.toLowerCase().indexOf(q) >= 0; });
    tb.innerHTML = list.length ? list.map(function (c) {
      return '<tr><td><b>' + esc(c.email) + '</b></td>' +
        '<td>' + (c.ordersCount || 0) + '</td>' +
        '<td class="anc-amount">S/ ' + Number(c.wallet || 0).toFixed(2) + '</td>' +
        '<td>' + new Date(c.createdAt).toLocaleDateString('es-PE') + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' +
        '<button type="button" class="anc-chipbtn" data-cust-add="' + esc(c.id) + '">+ Saldo</button> ' +
        '<button type="button" class="anc-chipbtn" data-cust-set="' + esc(c.id) + '">Fijar saldo</button></td></tr>';
    }).join('') : '<tr><td colspan="5" class="anc-empty">Sin clientes.</td></tr>';
  }

  function loadCustomers() {
    return j('/api/admin/customers').then(function (r) {
      if (!r.ok) return;
      ceoState.customers = r.data.customers || [];
      renderCustomersTable();
    });
  }

  function bindCEOCustomers() {
    var q = $('#anc-ceo-cust-q');
    if (q) q.addEventListener('input', renderCustomersTable);
    var tb = $('#anc-ceo-customers-table tbody');
    if (!tb) return;
    tb.addEventListener('click', function (e) {
      var addBtn = e.target.closest('[data-cust-add]');
      var setBtn = e.target.closest('[data-cust-set]');
      if (!addBtn && !setBtn) return;
      var id = (addBtn || setBtn).getAttribute(addBtn ? 'data-cust-add' : 'data-cust-set');
      var mode = addBtn ? 'add' : 'set';
      var val = prompt(mode === 'add' ? 'Monto a sumar (puede ser negativo para descontar):' : 'Nuevo saldo total:', mode === 'add' ? '10' : '0');
      if (val === null) return;
      var num = Number(val);
      if (!Number.isFinite(num)) { API.toast('Ingresa un número válido', 'bad'); return; }
      j('/api/admin/customers/wallet', { method: 'POST', body: JSON.stringify({ id: id, amount: num, mode: mode }) }).then(function (r) {
        API.toast(r.ok ? 'Saldo actualizado.' : (r.data.error || 'Error'), r.ok ? 'ok' : 'bad');
        loadCustomers();
      });
    });
  }

  /* ---------- 7. GARANTÍAS ---------- */
  function renderWarrantyTable() {
    var tb = $('#anc-ceo-warranty-table tbody');
    if (!tb) return;
    var flt = $('#anc-ceo-warranty-filter') ? $('#anc-ceo-warranty-filter').value : 'abierta';
    var list = ceoState.warranty.filter(function (w) { return flt === 'all' || w.status === flt; });
    tb.innerHTML = list.length ? list.map(function (w) {
      var pill = w.status === 'abierta' ? '<span class="anc-pill anc-pill-wait">Abierta</span>'
        : w.status === 'reembolsada' ? '<span class="anc-pill anc-pill-ok">Reembolsada</span>'
        : '<span class="anc-pill anc-pill-ok">Resuelta</span>';
      var acts = w.status === 'abierta'
        ? '<button type="button" class="anc-chipbtn" data-w-res="' + esc(w.orderCode) + '">Resolver</button> <button type="button" class="anc-chipbtn" data-w-ref="' + esc(w.orderCode) + '">Reembolsar</button>'
        : '<span class="anc-muted anc-small">Cerrada</span>';
      return '<tr><td class="anc-mono">' + esc(w.orderCode) + '</td><td>' + esc(w.customer || '—') + '</td><td>' + esc(w.product) + '</td>' +
        '<td>' + esc(w.reason || '—') + '</td><td>' + pill + '</td><td>' + new Date(w.openedAt).toLocaleDateString('es-PE') + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' + acts + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="anc-empty">Sin garantías en este filtro.</td></tr>';
  }

  function loadWarranty() {
    return j('/api/admin/warranty').then(function (r) {
      if (!r.ok) return;
      ceoState.warranty = r.data.claims || [];
      renderWarrantyTable();
    });
  }

  function bindCEOWarranty() {
    var flt = $('#anc-ceo-warranty-filter');
    if (flt) flt.addEventListener('change', renderWarrantyTable);
    var tb = $('#anc-ceo-warranty-table tbody');
    if (!tb) return;
    tb.addEventListener('click', function (e) {
      var res = e.target.closest('[data-w-res]');
      var ref = e.target.closest('[data-w-ref]');
      if (!res && !ref) return;
      var code = (res || ref).getAttribute(res ? 'data-w-res' : 'data-w-ref');
      var mode = ref ? 'reembolso' : 'resuelta';
      j('/api/admin/warranty', { method: 'POST', body: JSON.stringify({ orderCode: code, resolve: mode }) }).then(function (r2) {
        API.toast(r2.ok ? (ref ? 'Garantía reembolsada a la billetera.' : 'Garantía resuelta.') : (r2.data.error || 'Error'), r2.ok ? 'ok' : 'bad');
        loadWarranty(); loadCustomers(); loadOverview();
      });
    });
  }

  /* ---------- 8. BANNERS Y CINTA ---------- */
  var DEFAULT_BANNERS = [
    { t: 'Nuevo', m: 'ChatGPT Plus · Claude Pro · ExpressVPN con entrega inmediata' },
    { t: 'Oferta', m: 'VPN 12 meses con hasta 30% de descuento' },
    { t: 'Garantía', m: 'Cada producto muestra su garantía y su entrega' },
    { t: 'Soporte', m: 'Personas reales en el mismo chat de tus pedidos' }
  ];

  function bannerRowHtml(b) {
    return '<div class="anc-ceo-banner-row">' +
      '<label class="anc-label">Etiqueta<input type="text" data-k="t" value="' + esc(b.t || '') + '" class="anc-ceo-input" placeholder="Nuevo"></label>' +
      '<label class="anc-label">Mensaje<input type="text" data-k="m" value="' + esc(b.m || '') + '" class="anc-ceo-input" placeholder="Texto del anuncio"></label>' +
      '<button type="button" class="anc-chipbtn anc-danger" data-b-rm style="min-height:36px;">Quitar</button></div>';
  }

  function readBannerRows() {
    return $$('#anc-ceo-banners .anc-ceo-banner-row').map(function (row) {
      return {
        t: row.querySelector('[data-k="t"]').value.trim(),
        m: row.querySelector('[data-k="m"]').value.trim()
      };
    }).filter(function (b) { return b.t || b.m; });
  }

  function renderBanners() {
    var box = $('#anc-ceo-banners');
    if (!box) return;
    var items = ceoState.banners.length ? ceoState.banners : DEFAULT_BANNERS;
    box.innerHTML = items.map(bannerRowHtml).join('');
  }

  function loadBanners() {
    return j('/api/admin/banners').then(function (r) {
      if (!r.ok) return;
      ceoState.banners = Array.isArray(r.data.items) && r.data.items.length ? r.data.items : DEFAULT_BANNERS.slice();
      renderBanners();
    });
  }

  function bindCEOBanners() {
    var box = $('#anc-ceo-banners');
    if (box) box.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-b-rm]');
      if (rm) rm.closest('.anc-ceo-banner-row').remove();
    });
    var add = $('#anc-ceo-banner-add');
    if (add) add.addEventListener('click', function () {
      var tmp = document.createElement('div');
      tmp.innerHTML = bannerRowHtml({ t: 'Anuncio', m: '' });
      box.appendChild(tmp.firstChild);
    });
    var save = $('#anc-ceo-banner-save');
    if (save) save.addEventListener('click', function () {
      var items = readBannerRows();
      j('/api/admin/banners', { method: 'POST', body: JSON.stringify({ items: items }) }).then(function (r) {
        if (!r.ok) { API.toast(r.data.error || 'Error al guardar', 'bad'); return; }
        ceoState.banners = items;
        if (API.renderRibbon) API.renderRibbon(items);
        API.toast('Cinta actualizada y publicada en la tienda.', 'ok');
      });
    });
  }

  /* ---------- 9. HERO PREMIUM PLANS ---------- */
  function defaultPPList() {
    return (API.DEFAULT_NV_BRANDS || []).map(function (b) {
      return { name: b.name, category: b.category, color: b.color, plan: b.plan, slug: b.slug || '', svg: b.svg || '', image: b.image || '' };
    });
  }

  function ppCardHtml(b, idx) {
    var prods = ceoState.products.length ? ceoState.products : (ANCCatalog.PRODUCTS || []);
    var prodOpts = '<option value="">(Buscar automático / ninguno)</option>' + prods.map(function (p) {
      return '<option value="' + esc(p.slug) + '"' + (b.slug === p.slug ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join('');
    var prevHtml = b.image
      ? '<img class="anc-tile-img" src="' + esc(b.image) + '" alt="">'
      : (b.svg || '<span style="font-weight:800;color:' + esc(b.color || '#fff') + '">' + esc((b.name || '?')[0]) + '</span>');
    return '<div class="anc-ceo-method-chip" data-pp-idx="' + idx + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
      '<div style="display:flex;align-items:center;gap:10px;">' +
      '<span class="anc-tile-face pp-prev" style="width:38px;height:38px;padding:4px;background:#1a1112;border:1px solid ' + esc(b.color || '#65473c') + ';">' + prevHtml + '</span>' +
      '<b>Slot 0' + (idx + 1) + ' · ' + esc(b.name || 'Marca') + (b.featured ? ' ⭐' : '') + '</b></div>' +
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' +
      '<label class="anc-chipbtn" style="cursor:pointer;margin:0;display:inline-flex;gap:5px;align-items:center;"><input type="radio" name="pp-featured" class="pp-featured"' + (b.featured ? ' checked' : '') + '> ⭐ Destacado</label>' +
      '<button type="button" class="anc-chipbtn pp-fill" title="Rellenar nombre, plan, categoría e imagen desde el producto enlazado">✔ Usar producto</button>' +
      '</div>' +
      '</div>' +
      '<div class="anc-ceo-method-fields">' +
      '<label class="anc-label">Nombre<input type="text" class="anc-ceo-input pp-name" value="' + esc(b.name || '') + '" placeholder="Netflix"></label>' +
      '<label class="anc-label">Plan / Subtítulo<input type="text" class="anc-ceo-input pp-plan" value="' + esc(b.plan || '') + '" placeholder="Plan Premium"></label>' +
      '<label class="anc-label">Categoría<input type="text" class="anc-ceo-input pp-cat" value="' + esc(b.category || '') + '" placeholder="STREAMING"></label>' +
      '<label class="anc-label">Color acento<div style="display:flex;gap:6px;align-items:center;"><input type="color" class="pp-color-pick" value="' + esc(/^#[0-9a-fA-F]{6}$/.test(b.color || '') ? b.color : '#e50914') + '" style="width:40px;height:36px;padding:2px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--field);cursor:pointer;"><input type="text" class="anc-ceo-input pp-color" value="' + esc(b.color || '#e50914') + '" placeholder="#E50914"></div></label>' +
      '<label class="anc-label anc-full">Enlace a producto del catálogo<select class="anc-ceo-input pp-slug">' + prodOpts + '</select></label>' +
      '<label class="anc-label anc-full">Logotipo personalizado (URL o subir archivo; vacío = SVG original)' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
      '<input type="text" class="anc-ceo-input pp-image" value="' + esc(b.image || '') + '" placeholder="https://... o sube imagen" style="flex:1 1 200px;">' +
      '<label class="anc-chipbtn" style="cursor:pointer;margin:0;">Subir logo<input type="file" class="pp-file" accept="image/*" hidden></label>' +
      '<button type="button" class="anc-chipbtn pp-clear-img">Usar SVG</button>' +
      '</div></label>' +
      '</div></div>';
  }

  function renderPremiumPlans() {
    var box = $('#anc-ceo-pp-list');
    if (!box) return;
    var list = (Array.isArray(ceoState.premiumPlans) && ceoState.premiumPlans.length) ? ceoState.premiumPlans : defaultPPList();
    box.innerHTML = list.slice(0, 6).map(ppCardHtml).join('');
  }

  function loadPremiumPlans() {
    return j('/api/admin/premium-plans').then(function (r) {
      if (!r.ok) return;
      ceoState.premiumPlans = (Array.isArray(r.data.items) && r.data.items.length) ? r.data.items : defaultPPList();
      renderPremiumPlans();
    });
  }

  function bindCEOPremiumPlans() {
    var box = $('#anc-ceo-pp-list');
    if (box) {
      box.addEventListener('input', function (e) {
        var card = e.target.closest('[data-pp-idx]');
        if (!card) return;
        if (e.target.classList.contains('pp-color-pick')) {
          card.querySelector('.pp-color').value = e.target.value;
        } else if (e.target.classList.contains('pp-color') && /^#[0-9a-fA-F]{6}$/.test(e.target.value.trim())) {
          card.querySelector('.pp-color-pick').value = e.target.value.trim();
        }
      });
      box.addEventListener('change', function (e) {
        if (!e.target.classList.contains('pp-file')) return;
        var card = e.target.closest('[data-pp-idx]');
        var f = e.target.files && e.target.files[0];
        if (!card || !f) return;
        readImageAsDataUrl(f, function (url) {
          card.querySelector('.pp-image').value = url;
          card.querySelector('.pp-prev').innerHTML = '<img class="anc-tile-img" src="' + esc(url) + '" alt="">';
          API.toast('Logo cargado. Pulsa Guardar y publicar.', 'ok');
        });
        e.target.value = '';
      });
      box.addEventListener('click', function (e) {
        var fill = e.target.closest('.pp-fill');
        if (fill) {
          var fc = fill.closest('[data-pp-idx]');
          var slug = fc.querySelector('.pp-slug').value;
          var prods = ceoState.products.length ? ceoState.products : (ANCCatalog.PRODUCTS || []);
          var pr = prods.find(function (x) { return x.slug === slug; });
          if (!pr) { API.toast('Primero elige un producto del catálogo en "Enlace a producto".', 'bad'); return; }
          var catObj = (ceoState.categories || []).find(function (c) { return c.id === pr.category; }) || ANCCategoryById(pr.category);
          var pl0 = (pr.plans && pr.plans[0]) || {};
          fc.querySelector('.pp-name').value = pr.name || '';
          fc.querySelector('.pp-plan').value = pl0.label ? (pl0.label + (pl0.pricePEN ? ' · S/ ' + pl0.pricePEN : '')) : 'Plan Premium';
          fc.querySelector('.pp-cat').value = (catObj ? catObj.name : pr.category || '').toUpperCase();
          if (pr.image) {
            fc.querySelector('.pp-image').value = pr.image;
            fc.querySelector('.pp-prev').innerHTML = '<img class="anc-tile-img" src="' + esc(pr.image) + '" alt="">';
          }
          API.toast('Datos cargados desde ' + pr.name + '. Pulsa Guardar y publicar.', 'ok');
          return;
        }
        var clr = e.target.closest('.pp-clear-img');
        if (!clr) return;
        var card = clr.closest('[data-pp-idx]');
        var idx = +card.getAttribute('data-pp-idx');
        card.querySelector('.pp-image').value = '';
        var def = defaultPPList()[idx];
        card.querySelector('.pp-prev').innerHTML = (def && def.svg) ? def.svg : '✦';
      });
    }
    var reset = $('#anc-ceo-pp-reset');
    if (reset) reset.addEventListener('click', function () {
      if (!confirm('¿Restaurar las 6 marcas predeterminadas de Premium Plans?')) return;
      var defs = defaultPPList();
      j('/api/admin/premium-plans', { method: 'POST', body: JSON.stringify({ items: [] }) }).then(function (r) {
        if (!r.ok) { API.toast(r.data.error || 'Error', 'bad'); return; }
        ceoState.premiumPlans = defs;
        renderPremiumPlans();
        API.toast('Premium Plans restaurados.', 'ok');
      });
    });
    var save = $('#anc-ceo-pp-save');
    if (save) save.addEventListener('click', function () {
      var defs = defaultPPList();
      var cur = (Array.isArray(ceoState.premiumPlans) && ceoState.premiumPlans.length) ? ceoState.premiumPlans : defs;
      var items = $$('#anc-ceo-pp-list [data-pp-idx]').map(function (card, idx) {
        var orig = cur[idx] || defs[idx] || {};
        return {
          name: card.querySelector('.pp-name').value.trim() || orig.name || 'Marca',
          plan: card.querySelector('.pp-plan').value.trim(),
          category: card.querySelector('.pp-cat').value.trim().toUpperCase(),
          color: card.querySelector('.pp-color').value.trim() || '#e50914',
          slug: card.querySelector('.pp-slug').value,
          image: card.querySelector('.pp-image').value.trim(),
          featured: !!card.querySelector('.pp-featured:checked'),
          svg: orig.svg || (defs[idx] && defs[idx].svg) || ''
        };
      });
      j('/api/admin/premium-plans', { method: 'POST', body: JSON.stringify({ items: items }) }).then(function (r) {
        if (!r.ok) { API.toast(r.data.error || 'Error al guardar', 'bad'); return; }
        ceoState.premiumPlans = items;
        API.toast('Premium Plans guardados y publicados en el Hero.', 'ok');
      });
    });
  }

  /* ============ DISPATCH ============ */
  function run() {
    if (page === 'index' || page === 'products' || page === 'best-sellers') catalog();
    else if (page === 'product') productPage();
    else if (page === 'checkout') checkout();
    else if (page === 'login' || page === 'register') auth();
    else if (page === 'account') account('home');
    else if (page === 'account-orders') account('orders');
    else if (page === 'account-payments') account('payments');
    else if (page === 'account-wallet') account('wallet');
    else if (page === 'account-warranty') account('warranty');
    else if (page === 'account-settings') accountSettings();
    else if (page === 'support') support();
    else if (page === 'panel-ceo') panelCEO();
  }

  function accountSettings() {
    account('home');
    $$('#anc-settings-body [data-cur]').forEach(function (b) { b.addEventListener('click', function () { API.switchCurrency(b.getAttribute('data-cur')); applySettingsUI(); }); });
    $$('#anc-settings-body [data-theme]').forEach(function (b) { b.addEventListener('click', function () { API.applyTheme(b.getAttribute('data-theme')); applySettingsUI(); }); });
    function applySettingsUI() {
      $$('#anc-settings-body [data-cur]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-cur') === API.CURRENCY())); });
      $$('#anc-settings-body [data-theme]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme') === document.documentElement.getAttribute('data-theme'))); });
    }
    applySettingsUI();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
