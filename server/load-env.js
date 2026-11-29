/* Carga .env a process.env sin dependencias externas. */
'use strict';
const fs = require('fs');
const path = require('path');

function loadEnv(file) {
  const p = path.isAbsolute(file) ? file : path.join(__dirname, '..', file);
  let raw;
  try { raw = fs.readFileSync(p, 'utf8'); } catch { return; }
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

loadEnv('.env');
loadEnv(path.join(__dirname, '..', '.env'));
module.exports = loadEnv;
