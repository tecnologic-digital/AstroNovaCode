# REFERENCE AUDIT — Lumistores.shop/shop

Documento de auditoría de la página de referencia, generado en la FASE 1 de la reconstrucción
de **Astro Nova Code**. Contiene únicamente mediciones y observaciones (valores numéricos, layout,
comportamiento). Todo el código implementado en este proyecto es original: se usa la auditoría solo
como referencia de medidas, y se sustituye la identidad comercial (LumiStore) por Astro Nova Code.

Herramientas: Playwright + Chrome local (headless), captura de screenshots por scroll y full page,
extracción de estilos computados, y lectura del HTML/CSS estático servido por el sitio
(`static/shop/*.css`, `static/shop/*.js`).

## 1. Arquitectura técnica de la referencia

- **Frontend**: HTML plano + CSS estático (`shop.css`, 1879 líneas) + JS vanilla modularizado
  (`site.js`, `gateway.js`, `shop.js`), cargado con `defer`. No usa framework.
- **Backend**: API REST bajo `/shop/api/*` (`/catalog`, `/me`, `/news`, `/emoji`, `/saved`).
  La autenticación usa sesiones; `/shop/api/me` devuelve 401 sin sesión.
- **Emojis/íconos de producto**: se sirven por endpoint (`/api/emoji/:id`) con fallback a un glifo.
- **Temas**: dos mundos, `data-theme="dark"` (Noche, defecto) y `light` (Día), conmutable.
- **CSP estricta** para fuentes (woff2 embebido en base64 dentro del CSS para el primer pintado).

### Fuentes
| Rol | Familia | Uso |
|---|---|---|
| `--font-pixel` | Pixelify Sans (400–700) | Títulos de banner, secciones, página y nombres de grupo (≥20 px, peso ≤600) |
| `--font-sign` | Silkscreen (400/700) | Etiquetas cortas en mayúscula a 16 px nativo (eyebrow, kickers) |
| `--font-label` | Inter | Pequeñas etiquetas (cabe de pixeles se borroniza bajo 16 px) |
| base | Inter 100–900 | Cuerpo de lectura, botones, precios, nombres de producto |

Nota: Pixelify no dibuja bien cifras ni "$"; por eso cifras/precios usan Inter.

## 2. Tokens de color (tema Noche, defecto) — medidas exactas

Paleta "Noche": suelo negro, tinta crema, rojo para actuar, crema para elegir; el verde solo
significa "en stock" o "pagado".

| Token | Valor |
|---|---|
| `--canvas` | `#0e0b0b` |
| `--canvas-up` | `#181212` |
| `--ink-c` | `#f7f1e6` |
| `--surface` / `--surface-muted` / `--surface-hover` | `#181212` / `#221a1a` / `#2c2121` |
| `--ink-s-muted` | `#c2b4a3` |
| `--tile-hero` (or) / `--tile-good` (emerald) / `--tile-urgent` | `#efd9b6` / `#5cc98c` / `#f07a72` |
| `--good-ink` / `--hero-ink` / `--urgent-ink` | `#6fd69a` / `#ecd3ad` / `#ff9a92` |
| `--primary` (rojo de acción) / `--on-primary` | `#c62f27` / `#fffaf2` |
| `--brand` / `--brand-deep` | `#a8231c` / `#5c0f0f` |
| `--gold` / `--gold-deep` / `--on-gold` | `#efd9b6` / `#b8956a` / `#2a0f0f` |
| `--monolith` (banda oscura de stats/purse) / `--monolith-ink` | `#2a0d0d` / `#f7f1e6` |
| `--red-ink` | `#f2867d` |
| `--telegram` | `#1c86c4` |
| `--foot` / `--foot-surface` / `--foot-ink` / `--foot-muted` / `--foot-line` | `#130d0d` / `#0b0707` / `#f3ebdf` / `#bfb09e` / `#2e2222` |
| `--block-edge` | `#050303` |
| `--drop` | `rgb(0 0 0 / .55)` |
| `--grid` (rejilla de bloques) | `rgb(255 240 220 / .03)` |
| `--sky` / `--orb` | `#1c0909` / `#f7f1e6` |
| `--glow` | `rgb(198 47 39 / .4)` |

### Facetas voxel (paleta de "gemas" para tiles de producto)
`--v-gt/#2b6a4b --v-gl/#4a3426 --v-gr/#37261b --v-dl/#4a3426 --v-dr/#37261b --v-st/#565e72
--v-sl/#434a5b --v-sr/#323846 --v-wl/#5a3f27 --v-wr/#45301d --v-lt/#22603f --v-ll/#1b4d33
--v-lr/#143a27 --v-at/#ffd768 --v-al/#e2b03c --v-ar/#b98620 --v-et/#63f2a9 --v-el/#31cf80
--v-er/#1f9b5d --v-it/#95f1ff --v-il/#52d3e6 --v-ir/#2ba5b9 --tint-amethyst/#c9b2ff
--tint-copper/#ffb08a --tint-rose/#ff9e9e`

### Tema Día (resumen)
Suelo crema `#f7f1e6`, tinta `#1a1212`, acento `#8b1a1a`; el verde solo "en stock/pago".
El footer y la banda de producto se mantienen oscuros en ambos temas.

## 3. Tokens de forma y sombra (estilo "bloque/voxel")

- Esquinas: por defecto cuadradas; un recorte tipo escalón cuando el navegador soporta
  `corner-shape: notch` (`--radius-control: 3px`, `--radius-tile: 6px`; en caso contrario `0px`).
- Una sola luz desde arriba-izquierda: arista iluminada (`--hi: rgb(255 255 255 / .07)`),
  banda inferior oscura y sombra dura sin difuminado.
- `--lit: rgb(255 255 255 / .28)`, `--dim: rgb(0 0 0 / .26)`
- `--edge-light: inset 2px 2px 0 var(--hi)`
- `--raise: edge-light, inset 0 -4px 0 var(--block-edge), 0 4px 0 var(--drop)` (bloques)
- `--carve`, `--inset`, `--pop` (variantes)
- Pasada "glass/glow" (versión final): los bloques repetidos quedan translúcidos
  (`--glass: color-mix(in srgb, var(--surface) 78%, transparent)`) con arista iluminada y un
  resplandor rojo suave (`--glow-c: rgb(198 47 39 / .42)`). El blur (`blur(14px) saturate(1.35)`)
  solo se aplica a superficies fijas (header, tab bar, diálogos, drawer), nunca a tarjetas en scroll,
  para no re-difuminar al desplazarse.
- Bandas "band": `linear-gradient(120deg, brand 0%, brand-deep 60%, band-black 100%)`.

## 4. Densidad de controles y tipografía base

- `--control-h: 34px` con ratón; `44px` con `pointer: coarse` (dactilar).
- `body`: `font: 14px/1.5 Inter`, `background: var(--canvas)`, `color: var(--ink)`.
- `h2` base: 18 px / peso 800. `:focus-visible` con outline 3 px `var(--focus)` (dorado) offset 2 px.
- `mark`: fondo `--tile-hero`, tinta `--tile-ink`.

## 5. Layout de la página de tienda (`/shop`)

Contenedor principal `.lm-shop`: `max-width: 1320px` centrado, padding `10px 16px 28px`,
gutter vertical 10 px.

### Ribbon de anuncios (cinta superior)
- Altura fija 32 px, `background: var(--band)`, texto crema. Contenido: marquee horizontal
  (`animation: lm-marquee`, durada ~40 s, `translateX(-50%)`), pausa al `:hover`.
- Se reservan 32 px desde el primer pintado (elemento fantasma `::before`) para no desplazar
  el layout al llegar. En checkout la cinta no existe.

### Header (navbar)
- `.lm-header`: `position: sticky; top: 0; z-index: 20` (solo `≥720px`). `min-height: 54px`
  (≥721 px), padding `4px 16px`. En móvil 52 px, una sola fila.
- Fondo: `color-mix(in srgb, var(--canvas) 96%, transparent)`, borde inferior 1 px, sombra con
  resplandor rojo. (Sin blur en scroll por rendimiento.)
- Marca: logotipo `42×42` (header) con `--radius-control`, nombre en `--font-pixel 20 px/600`,
  subtítulo 11 px `--muted`.
- Nav principal: 5 enlaces (Home, Products, Best sellers, How it works, My account), 13 px/700,
  separados por 2 px. Estado activo: `box-shadow: inset 0 -3px 0 var(--accent)`.
- Herramientas a la derecha: buscador, tema Día/Noche (sol/luna pixel), chip de billetera
  (visible solo con sesión), "My account" y "Get started" (botón primario rojo). En <1024 px la
  nav se pliega en el menú hamburguesa. En <560 px se ocultan etiquetas secundarias.
- Altura medida del header en 1920×1080: **55 px** (sticky, top 32).

### Hero / banner
- Cuadrícula `minmax(0,1.1fr) minmax(0,1fr)`, `gap: 28px` (≥721 px: 18 px), padding `18px 22px 20px`.
- Columna izquierda: wordmark pixel, eyebrow (Silkscreen 16 px sobre dorado translúcido),
  `h1` clamp(28px, 3.2vw, 42px) (≥721; en escritorio grande hasta 58 px) con gradiente rojo
  en el primer bloque, subtítulo 15 px `--muted` con contadores en vivo (productos, en stock),
  fila de chips de marcas (Claude/VPN/ChatGPT/Muse AI/Notion/Adobe + "& N more"),
  CTA rojo "Shop now" + sticker, nota de confianza.
- Columna derecha: "ventana" a una isla voxel (SVG isométrico con estrellas/nubes y gemas que
  flotan, `lm-float`/`lm-bob` 3.6 s steps(6)); sobre ella, tiles flotantes de servicios
  (`lm-orbit-tile` 70 px; el principal 104 px) con animación de flotación y pausa en hover.
- Variante "carousel" de banner: `scroll-snap` horizontal + puntos (8 px; 22 px activo).
- En móvil (≤720 px): se ocultan wordmark/eyebrow/arte/nota, `h1` 26 px, `h` 80 px de media.

### Trust (4 bloques "por qué comprar")
- `grid: repeat(4, 1fr)` (≥900), 2 columnas en tablet, 1 en móvil. Cada bloque: tile de gema
  42×42 (34×34 en slim) con icono, título 15 px/800 y texto 12.5 px. Hover: `translateY(-3px)`
  con resplandor.

### Catálogo
- Cabecera: kicker (Silkscreen 16 px dorado), `h2` 26 px (34 px en variante), subtexto 13 px.
- Cuerpo: `grid: 212px minmax(0,1fr)` (≥900) con sidebar sticky de grupos; en <900 la sidebar se
  oculta y aparece una fila de chips horizontal.
- Sidebar `.lm-side`: fondo `--surface`, borde 2 px, max-height `calc(100vh - 90px)`, scroll fino.
  Items 30 px de alto, 12.5 px, icono 20×20, contador. Activo: dorado.
- Toolbar: búsqueda (icono a la izquierda, min 240 px, placeholder "Search products… (press /)"),
  toggle "In stock only", selector de orden, y control segmentado cards/list.
- Grid de producto `.lm-pgrid`: `repeat(auto-fill, minmax(172px, 1fr))` (≥721) / 2 columnas en
  móvil / 1 columnas en <560. Gap 8 px.
- "Ver todos N / N productos / N grupos" por sección; botón "Show N more products from N groups".
- Skeleton de carga: tiles con shimmer 1.2 s.
- Animación de entrada: `lm-pop` escalonado, `animation-delay: min(index,18)*18 ms`, `backwards`.

### Product Card (medidas)
- `.lm-pc`: flex columna, `overflow: hidden`, `--radius-tile`, borde 2 px, `--raise`,
  fondo vidrio translúcido.
- Media: altura 80 px (slim ≥721) / 108 px (móvil) / 138 px (base), rejilla de bloques 16 px en
  color de gema del producto (4 hue + agotado).
- Tile de producto: 58×58 (slim) con emoji a 42 px; hover `translateY(-4px)`.
- Badge: 10 px/800 mayúscula; "OK" arriba-derecha verde, "OFF" rojo, "FEATURED" abajo-izquierda dorado.
- Body: grid 2 columnas (nombre+precio | acciones). Nombre 13 px/800 (clamp 2 líneas), precio
  16.5 px/800 tabular. Barra de stock (8 segmentos).
- Acciones: botón "Ver detalles" (rectángulo) + "carrito/quick view" cuadrado 36×36 + corazón.
- Estado agotado: grayscale en el tile + botón "Notify me" a ancho completo.
- Hover: `translateY(-4px)`, borde rojo, resplandor. Transición `.15s`.

### Cómo funciona / Formas de pago / Preguntas (`.lm-more`)
- `grid: 1fr 1fr` (1 en <720). "How it works": 3 pasos con fichas de gema (cian/dorado/verde)
  30×30. "Ways to pay": 4 tiles 2×2 (Wallet, Binance Pay, USDT TRC-20, USDT BEP-20).
  "Questions": acordeones `<details>` con transición de `block-size` y flecha dorada.

### Footer
- Borde de terreno voxel (patrón SVG 96×48) sobre fondo oscuro degradado. Marca 42×42, texto,
  botones de Telegram. Columnas: Shop / Account / Company / Legal (títulos 11 px/800 dorado
  con `letter-spacing .1em`). Franja "We accept" con tiles de método de pago (color de marca).
  Línea de base + botón "Back to top".

### Tab bar móvil (≤720 px)
Fija abajo: 5 columnas (Home, Products, Search, Wallet, Account), `--radius-control`, icono 22 px,
texto 10.5 px. Activo: color acento con `text-shadow` de resplandor. El body gana
`padding-bottom: 64 px`.

### Botones (variantes)
- Base `.lm-btn`: min `--control-h`, padding `0 14px 2px`, borde 2 px, `--radius-control`,
  `--edge-light` + sombra inferior dura, `transition: transform .08s steps(2), filter .15s`.
- `:active` → `translateY(2px)` y sombra invertida. `--primary` → rojo con bisel superior.
- `--small` (30 px), `--wide`, `--link`. `--cta` → más alto (46 px), 16 px/800.

### Diálogos y capas
- Overlay: `color-mix(in srgb, var(--tile-ink) 55%, transparent)`, z 50; drawer/diálogo z 60.
- Drawer: ancho 100% (max 420 px), slide `lm-slide .26s cubic-bezier(.2,.8,.2,1)`.
- Paleta de búsqueda / quick view: `<dialog>` con `lm-pop-in .22s`; en móvil a pantalla completa.
- Toasts: fijos abajo-centro, `lm-toast-in .25s steps(3)`, variantes ok (verde) / bad (rojo).
- Capas z: ribbon/header 20, float 40, buybar 45, tabbar 46, overlay 50, drawer/dialog 60, toasts 90.

## 6. Keyframes de animación (nombres y uso)

| Keyframe | Uso |
|---|---|
| `lm-marquee` | Cinta de anuncios (translateX -50%) |
| `lm-bob` / `lm-float` | Gemas/tiles flotantes del banner (3.6 s steps(6), delays negados) |
| `lm-rise` | Entrada de secciones (translateY 8px, .3–.35 s) |
| `lm-shimmer` | Skeleton (fondo 1.2 s linear) |
| `lm-pop` | Entrada escalonada de tiles/rows |
| `lm-slide` / `lm-fade` | Drawer / overlay |
| `lm-draw` | Trazado del check al completar pago |
| `lm-pulse-dot` | Punto de estado "en curso" |
| `lm-toast-in` / `lm-heart-pop` / `lm-pop-in` | Toast, favorito, diálogos |

Microinteracciones en `steps()` para el look pixel (1–3 pasos) y `ease` de 150–250 ms en
transiciones de color/borde. `prefers-reduced-motion: reduce` desactiva todo; `prefers-reduced-transparency`
quita el vidrio. `content-visibility: auto` + `contain-intrinsic-size` en secciones lejanas.

## 7. Comportamiento responsive (breakpoints observados)

- `720px`: navbar deja de ser sticky; tab bar aparece; hero a 1 columna.
- `899px` / `900px`: catálogo a 1 columna + chips; grid de producto; hero a 1 columna;
  product page a 1 columna.
- `721px`: variante "slim" (más contenido por página): header 54 px, hero compacto, cards 80 px.
- `1023px` / `1024px`: nav se pliega / se expande con iconos recortados.
- `560px`: 2 columnas de producto, hero 29 px, trust 1 columna, filas de lista a 1 columna.

## 8. Elementos NO inspeccionados (documento honesto)

- **Panel de administración del dueño**: no está expuesto en la web pública (solo la tienda y el
  account). Se construirá como extensión propia (`/panel-privado-ceo`) y se documentará como tal.
- **Dashboard completo del cliente** (billetera, garantías, inbox, ajustes, soporte): la web
  pública expone `/account` con menú de secciones y tabla de pedidos; no se pudo iniciar sesión
  en la referencia, así que el dashboard de cliente se implementa como extensión propia fiel a
  los módulos pedidos, documentando la diferencia.
- **Checkout con métodos reales**: se observa la barra de pasos y el panel de pago en el drawer
  (Wallet, Binance Pay, USDT TRC-20/BEP-20) y la verificación de pago "on the chain / by Binance".
  No se simularán pagos exitosos: la confirmación solo llega por verificación real del backend.
- **Modales de producto y planes por duración**: la referencia usa página de producto + drawer de
  compra con opciones de duración. Se reimplementa como modal/drawer propio con planes 1/3/6/12 meses.

## 9. Decisiones de identidad para Astro Nova Code

- Nombre/logo/textos en **español**; categorías propias del enunciado (IA, Streaming, Productividad,
  Software, Diseño, Programación, Educación, VPN y seguridad, Gaming, Recargas, Licencias premium).
- Monedas **PEN / USD** con selector manual.
- Se conserva el sistema visual de la referencia (bloques/voxel, esquinas, sombras duras, vidrio,
  resplandor, densidad slim, animaciones `steps()` y `ease`) y se renombra la paleta a una
  identidad "nova": acento rojo-nova + crema + dorado, gemas propias por categoría.
- Código 100 % propio: tokens, componentes y keyframes redactados de nuevo usando las medidas
  anteriores; sin copiar CSS/JS del sitio de referencia.
