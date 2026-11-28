'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

class HttpError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

async function request(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeout || config.fetchTimeout);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': UA,
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.6',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new HttpError(`HTTP ${res.status} for ${url}`, res.status);
    return res;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchText(url, options = {}) {
  const res = await request(url, options);
  return res.text();
}

async function fetchJson(url, options = {}) {
  const res = await request(url, { ...options, headers: { accept: 'application/json', ...(options.headers || {}) } });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from ${url}: ${text.slice(0, 120)}`);
  }
}

function hashKey(key) {
  return crypto.createHash('sha1').update(key).digest('hex').slice(0, 20);
}

const memory = new Map();

async function readDisk(key) {
  try {
    const raw = await fsp.readFile(path.join(config.cacheDir, `${hashKey(key)}.json`), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.savedAt === 'number') return parsed;
  } catch {
    // no cache yet
  }
  return null;
}

async function writeDisk(key, payload) {
  try {
    await fsp.mkdir(config.cacheDir, { recursive: true });
    const file = path.join(config.cacheDir, `${hashKey(key)}.json`);
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(payload));
    await fsp.rename(tmp, file);
  } catch (err) {
    // Caching must never break a live request.
    console.warn('[cache] write failed:', err.message);
  }
}

/**
 * Cache a producer with memory + disk layers.
 * On upstream failure, stale disk data (up to maxStaleMs) is served.
 */
async function cached(key, ttlMs, producer, options = {}) {
  const maxStaleMs = options.maxStaleMs || 36 * 60 * 60 * 1000;
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && now - hit.savedAt < ttlMs) {
    return { data: hit.data, savedAt: hit.savedAt, stale: false, from: 'memory' };
  }

  try {
    const data = await producer();
    const savedAt = Date.now();
    memory.set(key, { data, savedAt });
    await writeDisk(key, { savedAt, data });
    return { data, savedAt, stale: false, from: 'live' };
  } catch (error) {
    const disk = await readDisk(key);
    if (disk && now - disk.savedAt < maxStaleMs) {
      memory.set(key, disk);
      return {
        data: disk.data,
        savedAt: disk.savedAt,
        stale: true,
        from: 'disk',
        error: error.message,
      };
    }
    if (hit) {
      return { data: hit.data, savedAt: hit.savedAt, stale: true, from: 'memory', error: error.message };
    }
    throw error;
  }
}

/**
 * Extract `var NAME = {...};` or `var NAME = [...]` from a JS data file.
 * Used by the Shenzhen weather feeds, which ship data as JS assignments.
 */
function extractVar(source, varName) {
  const marker = new RegExp(`var\\s+${varName}\\s*=\\s*`);
  const match = marker.exec(source);
  if (!match) return null;
  const start = source.indexOf(match[0]) + match[0].length;
  const open = source[start];
  if (open !== '{' && open !== '[') return null;

  let depth = 0;
  let inString = false;
  let quote = '';
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      continue;
    }
    if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') {
      depth -= 1;
      if (depth === 0) {
        const body = source.slice(start, i + 1).replace(/,\s*([}\]])/g, '$1');
        try {
          return JSON.parse(body);
        } catch (error) {
          throw new Error(`Failed to parse ${varName}: ${error.message}`);
        }
      }
    }
  }
  return null;
}

module.exports = {
  UA,
  HttpError,
  request,
  fetchText,
  fetchJson,
  cached,
  extractVar,
};
