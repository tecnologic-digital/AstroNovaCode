# Astro Nova Code

Astro Nova Code es una tienda web de suscripciones y productos digitales con precios en soles peruanos (PEN) y dólares estadounidenses (USD). El catálogo permite comparar productos y planes. Desde su cuenta, el cliente puede consultar pedidos, pagos, saldo y garantías. El proyecto fue construido con ayuda de Claude.

![Catálogo de Astro Nova Code con precios en dólares](test/shots/desktop_catalog_usd.png)

## Ejecutar en local

Necesitas Node.js, npm y Git. Desde una terminal, ejecuta:

```sh
git clone https://github.com/tecnologic-digital/AstroNovaCode.git
cd AstroNovaCode
npm run build
npm start
```

Abre [la tienda local](http://localhost:3000) y entra en **Productos** para explorar el catálogo. El servidor Node.js y el generador de páginas utilizan módulos nativos. Para configurar el puerto, los datos de contacto o las referencias de pago, copia `.env.example` como `.env`, ajusta los valores y reinicia el servidor.

## Dónde hacer cambios

| Si quieres cambiar… | Edita… |
| --- | --- |
| Los productos y planes del catálogo base | `public/data/catalog.js` |
| El contenido de una página | Su archivo en `src/pages/` |
| El encabezado o el pie compartido | `public/templates/` |
| Los estilos y la interacción del navegador | `public/css/` y `public/js/` |
| La API y la lógica del servidor local | `server/index.js` |
| La versión para Cloudflare Workers | `worker.js` y `wrangler.jsonc` |

Después de editar una plantilla o una página, vuelve a ejecutar `npm run build`. El comando genera el HTML dentro de `public/pages/`.

## Comprobar un cambio

Para revisar un cambio en el catálogo, abre el mismo producto en PEN y en USD y comprueba su ficha en móvil y escritorio. En `test/visual.mjs` hay comprobaciones de interfaz con Playwright, y en `test/shots/` hay capturas de referencia.

## Contribuciones

Para comunicar un problema, indica la página afectada, los pasos para reproducirlo y el resultado esperado. Si propones un cambio visual, incluye una captura y el ancho de pantalla con el que lo probaste.

## Licencia

El archivo [package.json](package.json) declara la licencia ISC.
