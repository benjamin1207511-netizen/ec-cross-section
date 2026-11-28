'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const config = require('./config');
const { getSection } = require('./sources/section');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const ABOUT = {
  name: 'EC Cross Section',
  club: '宝安中学气象社（BAMC）',
  site: 'https://www.bamc.top/',
  description: 'ECMWF IFS / AIFS 气压层时间-高度剖面工作台。',
  attribution: 'ECMWF open-data via Open-Meteo',
};

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

async function serveStatic(res, pathname) {
  let relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (relative.includes('..')) {
    json(res, 400, { error: 'Bad path' });
    return;
  }
  let file = path.join(config.publicDir, relative);
  const normalized = path.normalize(file);
  if (!normalized.startsWith(config.publicDir)) {
    json(res, 403, { error: 'Forbidden' });
    return;
  }
  try {
    const stat = await fsp.stat(normalized);
    file = stat.isDirectory() ? path.join(normalized, 'index.html') : normalized;
  } catch {
    if (!path.extname(relative)) {
      json(res, 404, { error: 'Not found' });
    } else {
      json(res, 404, { error: 'Not found' });
    }
    return;
  }

  try {
    const stat = await fsp.stat(file);
    const ext = path.extname(file).toLowerCase();
    const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=300, must-revalidate';
    if (ext === '.html') {
      let html = await fsp.readFile(file, 'utf8');
      html = html.replace('__BASE_PATH__', config.basePath);
      res.writeHead(200, {
        'content-type': MIME[ext],
        'content-length': Buffer.byteLength(html),
        'cache-control': cacheControl,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin',
      });
      res.end(html);
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    });
    fs.createReadStream(file).pipe(res);
  } catch {
    json(res, 500, { error: 'Static file read failed' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname = url.pathname;

  if (config.basePath !== '/') {
    const baseNoSlash = config.basePath.slice(0, -1);
    if (pathname === '/' || pathname === baseNoSlash) {
      res.writeHead(302, { location: config.basePath });
      res.end();
      return;
    }
    if (pathname.startsWith(config.basePath)) {
      pathname = `/${pathname.slice(config.basePath.length)}`;
    }
  }

  try {
    if (pathname === '/api/health') {
      json(res, 200, { ok: true, service: 'ec-cross-section', uptime: Math.round(process.uptime()) });
      return;
    }
    if (pathname === '/api/about') {
      json(res, 200, ABOUT);
      return;
    }
    if (pathname === '/api/section') {
      const section = await getSection({
        station: url.searchParams.get('station') || 'shenzhen',
        model: url.searchParams.get('model') || 'ecmwf_aifs025_single',
        hours: 240,
      });
      json(res, section.ok ? 200 : 502, { section, serverTime: new Date().toISOString() });
      return;
    }
    if (pathname.startsWith('/api/')) {
      json(res, 404, { error: 'Unknown API' });
      return;
    }
    await serveStatic(res, decodeURIComponent(pathname));
  } catch (error) {
    console.error('[server]', req.method, req.url, error);
    if (!res.headersSent) json(res, 500, { error: error.message });
  }
});

server.requestTimeout = 30 * 1000;
server.headersTimeout = 35 * 1000;

if (require.main === module) {
  server.listen(config.port, config.host, () => {
    console.log(`\n  EC Cross Section · BAMC`);
    console.log(`  http://127.0.0.1:${config.port}`);
    console.log(`  data: ECMWF IFS / AIFS pressure levels via Open-Meteo\n`);
  });
}

module.exports = { server, ABOUT };
