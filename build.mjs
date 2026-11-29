// build.mjs — ensambla public/pages/*.html a partir de plantillas + cuerpos.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const PUB = path.join(ROOT, 'public');
const read = (f) => fs.readFileSync(f, 'utf8');
const head = read(path.join(PUB, 'templates/_head.html'));
const header = read(path.join(PUB, 'templates/_header.html'));
const footer = read(path.join(PUB, 'templates/_footer.html'));

// [nombre, título, descripción, canónica]
const PAGES = [
  ['index', 'Inicio', 'Suscripciones premium al alcance de todos', '/', []],
  ['products', 'Productos', 'Catálogo de suscripciones digitales', '/products', []],
  ['best-sellers', 'Más vendidos', 'Los productos más comprados', '/best-sellers', []],
  ['product', 'Producto', 'Detalle de producto y planes', '/product/', []],
  ['checkout', 'Pago', 'Resumen y método de pago', '/checkout', []],
  ['login', 'Iniciar sesión', 'Accede a tu cuenta', '/login', []],
  ['register', 'Crear cuenta', 'Regístrate en Astro Nova Code', '/register', []],
  ['account', 'Mi cuenta', 'Resumen de tu cuenta', '/account', []],
  ['account-orders', 'Mis pedidos', 'Historial de pedidos', '/account/orders', []],
  ['account-wallet', 'Billetera', 'Saldo y recargas', '/account/wallet', []],
  ['account-payments', 'Pagos', 'Historial de pagos', '/account/payments', []],
  ['account-warranty', 'Garantías', 'Solicitudes de garantía', '/account/warranty', []],
  ['account-settings', 'Ajustes', 'Preferencias de cuenta', '/account/settings', []],
  ['support', 'Soporte', 'Contacto y soporte', '/support', []],
  ['about', 'Sobre nosotros', 'Astro Nova Code', '/about', []],
  ['terms', 'Términos', 'Términos del servicio', '/terms', []],
  ['privacy', 'Privacidad', 'Política de privacidad', '/privacy', []],
  ['refund', 'Reembolsos', 'Reembolso y garantía', '/refund', []],
  ['panel-ceo', 'Panel CEO', 'Administración del inventario', '/panel-privado-ceo', []]
];

fs.mkdirSync(path.join(PUB, 'pages'), { recursive: true });
for (const [name, title, desc, canon, extra] of PAGES) {
  const bodyFile = path.join(ROOT, 'src/pages', name + '.body.html');
  if (!fs.existsSync(bodyFile)) {
    console.log('  - omite ' + name + ' (sin cuerpo)');
    continue;
  }
  const body = read(bodyFile);
  let h = head
    .replace('{{TITLE}}', title)
    .replace('{{DESC}}', desc)
    .replace('{{CANONICAL}}', canon);
  const scripts = ['<script src="/data/catalog.js?v=v3" defer></script>', '<script src="/js/app.js?v=v3" defer></script>', '<script src="/js/page.js?v=v3" defer></script>'];
  h = '<!doctype html>\n<html lang="es" data-theme="dark">\n<head>\n' + h + '</head>\n<body data-page="' + name + '" class="anc-has-tabbar-marker">\n'
    + header + '\n<main>\n' + body + '\n</main>\n' + footer + '\n' + scripts.join('\n') + '\n</body>\n</html>';
  fs.writeFileSync(path.join(PUB, 'pages', name + '.html'), h);
  console.log('  + ' + name + '.html');
}
console.log('Listo: ' + PAGES.length + ' páginas en public/pages/');
