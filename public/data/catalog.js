/* ============================================================================
   ASTRO Nova Code — Inventario del catálogo (datos propios, editables).
   Fuente única de verdad para el catálogo, el modal de planes, el checkout y
   el panel CEO. El panel CEO puede persistir ediciones (server/data/
   overrides.json) que el backend fusiona sobre este inventario base.

   Campos por producto:
     slug / name / category / hue / icon / description / warranty / delivery
     stock / status ("available"|"onorder"|"outofstock"|"hidden")
     featured / offers / sold
     plans: [{ id, label, duration, pricePEN, priceUSD, discount, stock }]

   Universal: se sirve al navegador y se carga desde el backend (Node).
   ============================================================================ */
(function (global) {
  'use strict';

  var CATEGORIES = [
    { id: 'ia', name: 'Inteligencia artificial', icon: '🧠' },
    { id: 'streaming', name: 'Streaming', icon: '📺' },
    { id: 'productividad', name: 'Productividad', icon: '⚡' },
    { id: 'software', name: 'Software', icon: '🖥' },
    { id: 'diseno', name: 'Diseño gráfico', icon: '🎨' },
    { id: 'programacion', name: 'Programación', icon: '💻' },
    { id: 'educacion', name: 'Educación', icon: '🎓' },
    { id: 'vpn', name: 'VPN y seguridad', icon: '🛡' },
    { id: 'gaming', name: 'Gaming', icon: '🎮' },
    { id: 'recargas', name: 'Recargas digitales', icon: '🔋' },
    { id: 'licencias', name: 'Licencias premium', icon: '📦' }
  ];

  var PRODUCTS = [
    {
      slug: 'chatgpt-plus', name: 'ChatGPT Plus', category: 'ia', hue: 5, icon: '🧠',
      description: 'Suscripción oficial a ChatGPT Plus: GPT-4o y GPT-4 Turbo, más tokens, herramientas de visión, búsqueda en tiempo real y acceso prioritario. Activación en tu correo, sin tarjeta.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 4, status: 'available',
      featured: true, offers: false, sold: 1284,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 89, priceUSD: 19, discount: 0, stock: 4 },
        { id: 'p3', label: '3 meses', duration: '3 meses', pricePEN: 245, priceUSD: 53, discount: 8, stock: 4 },
        { id: 'p6', label: '6 meses', duration: '6 meses', pricePEN: 470, priceUSD: 102, discount: 12, stock: 4 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 880, priceUSD: 190, discount: 16, stock: 4 }
      ]
    },
    {
      slug: 'claude-pro', name: 'Claude Pro', category: 'ia', hue: 0, icon: '✨',
      description: 'Claude Pro: acceso a Claude con contexto extendido, herramientas de archivos y proyectos, y límites de uso ampliados. Ideal para trabajo, estudio y código.',
      warranty: 'Garantía 7 días', delivery: 'instant', stock: 2, status: 'available',
      featured: true, offers: true, sold: 731,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 69, priceUSD: 15, discount: 0, stock: 2 },
        { id: 'p3', label: '3 meses', duration: '3 meses', pricePEN: 195, priceUSD: 42, discount: 9, stock: 2 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 720, priceUSD: 156, discount: 16, stock: 2 }
      ]
    },
    {
      slug: 'claude-max', name: 'Claude Max', category: 'ia', hue: 0, icon: '⚡',
      description: 'Claude Max: el nivel más alto de uso de Claude, pensado para quienes lo usan durante todo el día. Límites amplios y prioridad de servicio.',
      warranty: 'Garantía 7 días', delivery: 'instant', stock: 1, status: 'available',
      featured: false, offers: false, sold: 402,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 420, priceUSD: 100, discount: 0, stock: 1 } ]
    },
    {
      slug: 'gemini-advanced', name: 'Gemini Advanced', category: 'ia', hue: 6, icon: '💠',
      description: 'Gemini Advanced con Workspace: el modelo de Google integrado en Documentos, Chat y Drive, con el modelo de mayor capacidad y mayor contexto.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 6, status: 'available',
      featured: false, offers: false, sold: 512,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 75, priceUSD: 16, discount: 0, stock: 6 },
        { id: 'p6', label: '6 meses', duration: '6 meses', pricePEN: 420, priceUSD: 92, discount: 12, stock: 6 }
      ]
    },
    {
      slug: 'grok-supersub', name: 'Grok SuperGrok', category: 'ia', hue: 6, icon: '🤖',
      description: 'SuperGrok: acceso prioritario a Grok con los modelos de mayor capacidad, generación de imágenes y razonamiento de largo horizonte.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 210,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 99, priceUSD: 30, discount: 0, stock: 0 } ]
    },
    {
      slug: 'netflix-premium', name: 'Netflix Premium', category: 'streaming', hue: 2, icon: '📺',
      description: 'Plan Premium de Netflix: 4K + HDR, 4 pantallas simultáneas y contenido exclusivo. Cuenta según la región, activación por correo.',
      warranty: 'Garantía 24 horas', delivery: 'instant', stock: 5, status: 'available',
      featured: true, offers: true, sold: 2043,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 68, priceUSD: 15, discount: 6, stock: 5 },
        { id: 'p3', label: '3 meses', duration: '3 meses', pricePEN: 189, priceUSD: 41, discount: 9, stock: 5 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 700, priceUSD: 152, discount: 14, stock: 5 }
      ]
    },
    {
      slug: 'spotify-premium', name: 'Spotify Premium', category: 'streaming', hue: 0, icon: '🎧',
      description: 'Spotify Premium: sin anuncios, salto ilimitado, calidad de audio y escucha offline. Cuenta individual, entrega inmediata.',
      warranty: 'Garantía 24 horas', delivery: 'instant', stock: 8, status: 'available',
      featured: false, offers: false, sold: 1490,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 35, priceUSD: 7, discount: 0, stock: 8 },
        { id: 'p6', label: '6 meses', duration: '6 meses', pricePEN: 195, priceUSD: 42, discount: 10, stock: 8 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 372, priceUSD: 80, discount: 15, stock: 8 }
      ]
    },
    {
      slug: 'disney-plus', name: 'Disney+ (Premium 4K)', category: 'streaming', hue: 1, icon: '🎬',
      description: 'Disney+ con el paquete Premium (4K, HDR y Dolby): Marvel, Star Wars, Pixar, ESPN+ y contenido regional.',
      warranty: 'Garantía 24 horas', delivery: 'instant', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 366,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 52, priceUSD: 11, discount: 0, stock: 0 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 560, priceUSD: 121, discount: 14, stock: 0 }
      ]
    },
    {
      slug: 'notion-plus', name: 'Notion Plus', category: 'productividad', hue: 1, icon: '📝',
      description: 'Notion Plus: archivos ilimitados, más almacenamiento, subpáginas y plantillas de la comunidad. Activación por correo.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 7, status: 'available',
      featured: false, offers: false, sold: 322,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 29, priceUSD: 6, discount: 0, stock: 7 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 315, priceUSD: 68, discount: 14, stock: 7 }
      ]
    },
    {
      slug: 'figma-professional', name: 'Figma Professional', category: 'diseno', hue: 4, icon: '🎨',
      description: 'Figma Professional: componentes avanzados, modo presentación, prototipado sin límite y archivos ilimitados para diseñadores.',
      warranty: 'Garantía 3 días', delivery: 'manual', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 158,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 45, priceUSD: 10, discount: 0, stock: 0 } ]
    },
    {
      slug: 'canva-pro', name: 'Canva Pro', category: 'diseno', hue: 4, icon: '🖌',
      description: 'Canva Pro: miles de plantillas premium, remoción de fondo, tamaño de marca y contenido agendado. Activación inmediata.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 12, status: 'available',
      featured: true, offers: true, sold: 968,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 33, priceUSD: 7, discount: 5, stock: 12 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 330, priceUSD: 72, discount: 14, stock: 12 }
      ]
    },
    {
      slug: 'adobe-creative-cloud', name: 'Adobe Creative Cloud (All Apps)', category: 'licencias', hue: 2, icon: '🎞',
      description: 'Licencia de Adobe Creative Cloud All Apps: Photoshop, Illustrator, Premiere, After Effects y más, con 100 GB de nube. Licencia individual.',
      warranty: 'Garantía 7 días', delivery: 'manual', stock: 3, status: 'available',
      featured: false, offers: false, sold: 244,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 190, priceUSD: 41, discount: 0, stock: 3 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 2000, priceUSD: 433, discount: 16, stock: 3 }
      ]
    },
    {
      slug: 'microsoft-365', name: 'Microsoft 365 Personal', category: 'licencias', hue: 1, icon: '🪟',
      description: 'Microsoft 365 Personal: Word, Excel, PowerPoint, OneDrive 1 TB y equipos en varias plataformas. Licencia oficial.',
      warranty: 'Garantía 7 días', delivery: 'instant', stock: 4, status: 'available',
      featured: false, offers: false, sold: 410,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 39, priceUSD: 8, discount: 0, stock: 4 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 399, priceUSD: 86, discount: 15, stock: 4 }
      ]
    },
    {
      slug: 'replit-core', name: 'Replit Core', category: 'programacion', hue: 5, icon: '🧩',
      description: 'Replit Core: entorno de desarrollo en la nube, despliegue instantáneo, agentes y más cómputa para programadores.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 96,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 79, priceUSD: 20, discount: 0, stock: 0 } ]
    },
    {
      slug: 'github-student', name: 'GitHub Student Developer Pack', category: 'educacion', hue: 5, icon: '🎓',
      description: 'GitHub Student Pack: GitHub Pro, créditos de servicios, dominios y herramientas de código para estudiantes. Verificación educativa.',
      warranty: 'Sin garantía (producto del proveedor)', delivery: 'manual', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 58,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 0, priceUSD: 0, discount: 0, stock: 0 } ]
    },
    {
      slug: 'expressvpn', name: 'ExpressVPN', category: 'vpn', hue: 3, icon: '🛡',
      description: 'ExpressVPN: red global, ciframiento fuerte, hasta 8 dispositivos y servidores en 100+ países. Claves de activación, multiplataforma.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 9, status: 'available',
      featured: true, offers: true, sold: 1120,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 55, priceUSD: 12, discount: 0, stock: 9 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 380, priceUSD: 82, discount: 30, stock: 9 }
      ]
    },
    {
      slug: 'nordvpn', name: 'NordVPN', category: 'vpn', hue: 3, icon: '🔐',
      description: 'NordVPN: servidores rápidos, ciframiento de doble VPN y hasta 6 dispositivos. Claves por correo, activación inmediata.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 6, status: 'available',
      featured: false, offers: false, sold: 878,
      plans: [
        { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 49, priceUSD: 11, discount: 0, stock: 6 },
        { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 340, priceUSD: 73, discount: 28, stock: 6 }
      ]
    },
    {
      slug: 'steam-gift', name: 'Steam (Tarjeta de regalo)', category: 'gaming', hue: 2, icon: '🎮',
      description: 'Tarjetas de regalo de Steam para cargar saldo en tu biblioteca de juegos. Códigos válidos para la región indicada.',
      warranty: 'Garantía 24 horas', delivery: 'instant', stock: 20, status: 'available',
      featured: false, offers: true, sold: 1530,
      plans: [
        { id: 'p5', label: 'USD 5', duration: 'USD 5', pricePEN: 22, priceUSD: 5, discount: 0, stock: 20 },
        { id: 'p10', label: 'USD 10', duration: 'USD 10', pricePEN: 43, priceUSD: 10, discount: 2, stock: 20 },
        { id: 'p50', label: 'USD 50', duration: 'USD 50', pricePEN: 208, priceUSD: 50, discount: 4, stock: 20 }
      ]
    },
    {
      slug: 'xbox-gc', name: 'Xbox Game Pass (Tarjeta)', category: 'gaming', hue: 0, icon: '🕹',
      description: 'Tarjetas de saldo y Game Pass Ultimate para Xbox y PC. Código digital enviado a tu correo tras el pago.',
      warranty: 'Garantía 24 horas', delivery: 'instant', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 122,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 79, priceUSD: 17, discount: 0, stock: 0 } ]
    },
    {
      slug: 'google-one', name: 'Google One (100 GB)', category: 'productividad', hue: 1, icon: '☁',
      description: 'Google One 100 GB: espacio en Drive, Gmail y Fotos, con descuentos en compras de Google Workspace.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 5, status: 'available',
      featured: false, offers: false, sold: 188,
      plans: [ { id: 'p12', label: '12 meses', duration: '12 meses', pricePEN: 300, priceUSD: 65, discount: 0, stock: 5 } ]
    },
    {
      slug: 'youtube-premium', name: 'YouTube Premium', category: 'streaming', hue: 0, icon: '▶',
      description: 'YouTube Premium: videos sin anuncios, reproducción en segundo plano, descargas y YouTube Music incluido. Cuenta individual.',
      warranty: 'Garantía 3 días', delivery: 'instant', stock: 0, status: 'onorder',
      featured: false, offers: false, sold: 140,
      plans: [ { id: 'p1', label: '1 mes', duration: '1 mes', pricePEN: 42, priceUSD: 11, discount: 0, stock: 0 } ]
    }
  ];

  global.ANCCatalog = { CATEGORIES: CATEGORIES, PRODUCTS: PRODUCTS };
  global.ANCCategoryById = function (id) {
    return global.ANCCatalog.CATEGORIES.find(function (c) { return c.id === id; });
  };
  global.ANCProductBySlug = function (slug) {
    return global.ANCCatalog.PRODUCTS.find(function (p) { return p.slug === slug; });
  };
})(typeof window !== 'undefined' ? window : (typeof module !== 'undefined' ? module.exports : globalThis));
