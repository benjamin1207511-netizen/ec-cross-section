'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Load .env without adding a dependency. Existing process env wins.
function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  try {
    const text = fs.readFileSync(file, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match) continue;
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    }
  } catch {
    // .env is optional.
  }
}

loadDotEnv();

const rawBase = String(process.env.BASE_PATH || '/').trim();
const basePath = rawBase === '' || rawBase === '/'
  ? '/'
  : `/${rawBase.replace(/^\/+|\/+$/g, '')}/`;

module.exports = {
  root: ROOT,
  basePath,
  publicDir: path.join(ROOT, 'public'),
  cacheDir: process.env.CACHE_DIR || path.join(ROOT, 'data', 'cache'),
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '0.0.0.0',
  siteName: '宝安中学气象社',
  fetchTimeout: 25000,
};
