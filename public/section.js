'use strict';

const STATIONS = [
  { id: 'shenzhen', name: '深圳', station: '59493', latitude: 22.5431, longitude: 114.0579 },
  { id: 'guangzhou', name: '广州', station: '59287', latitude: 23.1291, longitude: 113.2644 },
  { id: 'qingyuan', name: '清远', station: '59280', latitude: 23.6810, longitude: 113.0560 },
  { id: 'zhanjiang', name: '湛江', station: '59658', latitude: 21.2707, longitude: 110.3594 },
  { id: 'hongkong', name: '香港', station: '45007', latitude: 22.3020, longitude: 114.1740 },
];
const MODELS = [
  { id: 'ecmwf_ifs025', label: 'ECMWF IFS', short: 'IFS' },
  { id: 'ecmwf_aifs025_single', label: 'ECMWF AIFS', short: 'AIFS' },
];
const state = {
  station: 'shenzhen',
  model: 'ecmwf_aifs025_single',
  hours: 240,
  layers: { rh: true, wind: true, omega: true },
  data: null,
};

const params = new URLSearchParams(window.location.search);
if (STATIONS.some((item) => item.id === params.get('station'))) state.station = params.get('station');
if (MODELS.some((item) => item.id === params.get('model'))) state.model = params.get('model');
if ([120, 168, 240].includes(Number(params.get('hours')))) state.hours = Number(params.get('hours'));

const $ = (selector) => document.querySelector(selector);
const el = {
  stations: $('#station-grid'),
  models: $('#model-segment'),
  stationMeta: $('#station-meta'),
  chart: $('#chart'),
  loading: $('#loading'),
  empty: $('#empty'),
  title: $('#chart-title'),
  badge: $('#model-badge'),
  refresh: $('#refresh'),
  download: $('#download'),
};

function station() {
  return STATIONS.find((s) => s.id === state.station) || STATIONS[0];
}
function model() {
  return MODELS.find((m) => m.id === state.model) || MODELS[0];
}
function sectionPath(path) {
  return new URL(path, document.baseURI).toString();
}

function buildControls() {
  el.stations.innerHTML = STATIONS.map((item) => `
    <button class="station-btn${item.id === state.station ? ' active' : ''}" type="button" data-station="${item.id}">
      ${item.name}<small>${item.station}</small>
    </button>`).join('');
  el.stations.querySelectorAll('[data-station]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.station === button.dataset.station) return;
      state.station = button.dataset.station;
      buildControls();
      fetchSection();
    });
  });

  el.models.innerHTML = MODELS.map((item) => `
    <button class="${item.id === state.model ? 'active' : ''}" type="button" data-model="${item.id}">${item.short}</button>`).join('');
  el.models.querySelectorAll('[data-model]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.model === button.dataset.model) return;
      state.model = button.dataset.model;
      buildControls();
      fetchSection();
    });
  });

  const current = station();
  el.stationMeta.textContent = `${current.latitude.toFixed(2)}°N ${current.longitude.toFixed(2)}°E · 站点 ${current.station}`;
  el.title.textContent = '剖面工作台';
  el.badge.textContent = model().label;
}

async function fetchSection() {
  el.refresh.disabled = true;
  el.download.disabled = true;
  el.loading.classList.remove('hidden');
  el.empty.hidden = true;
  try {
    const url = new URL('api/section', document.baseURI);
    url.searchParams.set('station', state.station);
    url.searchParams.set('model', state.model);
    url.searchParams.set('hours', String(state.hours));
    const response = await fetch(url, { headers: { 'accept': 'application/json' } });
    const payload = await response.json();
    if (!response.ok || !payload.section?.ok) throw new Error(payload.section?.error || `HTTP ${response.status}`);
    state.data = payload.section;
    el.loading.classList.add('hidden');
    el.empty.hidden = true;
    el.download.disabled = false;
    render();
  } catch (error) {
    state.data = null;
    el.loading.classList.add('hidden');
    el.empty.hidden = false;
    el.empty.textContent = `剖面数据加载失败：${error.message}`;
    el.download.disabled = true;
  } finally {
    el.refresh.disabled = false;
  }
}

function colorForRh(value) {
  if (value === null || value === undefined) return '#ffffff';
  const v = Math.max(0, Math.min(100, Number(value)));
  const stops = [
    [0, [255, 255, 255]],
    [45, [245, 252, 255]],
    [60, [228, 246, 255]],
    [70, [201, 237, 255]],
    [80, [155, 214, 250]],
    [90, [82, 172, 231]],
    [97, [39, 123, 195]],
    [100, [17, 83, 154]],
  ];
  for (let i = 0; i < stops.length - 1; i += 1) {
    const [a, ca] = stops[i];
    const [b, cb] = stops[i + 1];
    if (v >= a && v <= b) {
      const t = (v - a) / (b - a);
      const rgb = ca.map((channel, index) => Math.round(channel + (cb[index] - channel) * t));
      return `rgb(${rgb.join(',')})`;
    }
  }
  return '#11539a';
}

function windBarb(x, y, speed, direction) {
  const s = Number(speed);
  const d = Number(direction);
  if (!Number.isFinite(s) || !Number.isFinite(d)) return '';
  const kt = s * 1.94384;
  if (kt < 2.5) {
    return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><circle r="1.8" fill="none" stroke="#234b82" stroke-width=".9"/></g>`;
  }
  let remaining = Math.round(kt / 5) * 5;
  let pos = -13;
  const parts = [];
  while (remaining >= 50) {
    parts.push(`<path d="M0 ${pos}l6 ${-1.5}l-6 ${-4}z" fill="#234b82"/>`);
    remaining -= 50;
    pos += 4;
  }
  while (remaining >= 10) {
    parts.push(`<line x1="0" y1="${pos}" x2="6.5" y2="${pos - 2}" />`);
    remaining -= 10;
    pos += 3.2;
  }
  if (remaining >= 5) {
    parts.push(`<line x1="0" y1="${pos}" x2="3.6" y2="${pos - 1.5}" />`);
  }
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${d})" stroke="#234b82" stroke-width=".85" stroke-linecap="round" opacity=".92">`
    + `<line x1="0" y1="0" x2="0" y2="-12"/>${parts.join('')}</g>`;
}

function smoothField(rows) {
  const timeSmoothed = rows.map((row) => row.map((value, index) => {
    if (value === null || value === undefined) return null;
    const values = [];
    for (let offset = -2; offset <= 2; offset += 1) {
      const next = row[index + offset];
      if (next !== null && next !== undefined && Number.isFinite(Number(next))) values.push(Number(next));
    }
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  }));
  return timeSmoothed.map((row, levelIndex) => row.map((value, timeIndex) => {
    const values = [];
    for (let offset = -1; offset <= 1; offset += 1) {
      const next = timeSmoothed[levelIndex + offset]?.[timeIndex];
      if (next !== null && next !== undefined && Number.isFinite(Number(next))) values.push(Number(next));
    }
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : value;
  }));
}

function omegaArrow(x, y, value) {
  if (value === null || value === undefined) return '';
  const magnitude = Math.min(10, 4 + Math.abs(Number(value)) * 3);
  const up = Number(value) < 0;
  const color = up ? '#2f6bff' : '#d48635';
  const tip = up ? -magnitude : magnitude;
  const wing = up ? 3 : -3;
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})" stroke="${color}" stroke-width="1.15" stroke-linecap="round" opacity=".9">`
    + `<line x1="0" y1="0" x2="0" y2="${tip}"/>`
    + `<path d="M-3 ${tip - wing}L0 ${tip}L3 ${tip - wing}" fill="none"/></g>`;
}

function contourPath(values, level, levels, xAt, yAt) {  const segments = [];
  const n = levels.length;
  const m = values[0]?.length || 0;
  const get = (i, j) => values[i]?.[j];
  for (let i = 0; i < n - 1; i += 1) {
    for (let j = 0; j < m - 1; j += 1) {
      const a = get(i, j);
      const b = get(i, j + 1);
      const c = get(i + 1, j + 1);
      const d = get(i + 1, j);
      if ([a, b, c, d].some((v) => v === null || v === undefined)) continue;
      const corners = [
        { v: a, x: xAt(j), y: yAt(levels[i]) },
        { v: b, x: xAt(j + 1), y: yAt(levels[i]) },
        { v: c, x: xAt(j + 1), y: yAt(levels[i + 1]) },
        { v: d, x: xAt(j), y: yAt(levels[i + 1]) },
      ];
      const points = [];
      for (let e = 0; e < 4; e += 1) {
        const p1 = corners[e];
        const p2 = corners[(e + 1) % 4];
        if ((p1.v - level) * (p2.v - level) > 0) continue;
        if (p1.v === p2.v) continue;
        const t = (level - p1.v) / (p2.v - p1.v);
        if (t < 0 || t > 1) continue;
        points.push([p1.x + (p2.x - p1.x) * t, p1.y + (p2.y - p1.y) * t]);
      }
      if (points.length === 2) segments.push(points);
      if (points.length === 4) segments.push([points[0], points[1]], [points[2], points[3]]);
    }
  }
  if (!segments.length) return '';
  return segments.map((pair) => `M${pair[0][0].toFixed(1)} ${pair[0][1].toFixed(1)}L${pair[1][0].toFixed(1)} ${pair[1][1].toFixed(1)}`).join('');
}

function render() {
  if (!state.data) return;
  const data = state.data;
  const width = 1200;
  const height = 760;
  const margin = { l: 78, r: 72, t: 70, b: 62 };
  const plotW = width - margin.l - margin.r;
  const plotH = height - margin.t - margin.b;
  const times = data.times;
  const levels = data.levels;
  const count = times.length;
  const xAt = (index) => margin.l + (plotW * index) / Math.max(1, count - 1);
  const yAt = (pressure) => margin.t + ((pressure - 100) / 900) * plotH;
  const pieces = [];

  pieces.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
  pieces.push(`<rect x="${margin.l}" y="${margin.t}" width="${plotW}" height="${plotH}" fill="#fbfdff"/>`);

  if (state.layers.rh) {
    for (let levelIndex = 0; levelIndex < levels.length - 1; levelIndex += 1) {
      const p1 = levels[levelIndex];
      const p2 = levels[levelIndex + 1];
      const yTop = yAt(p2);
      const yBottom = yAt(p1);
      for (let timeIndex = 0; timeIndex < count - 1; timeIndex += 1) {
        const values = [
          data.fields.rh[levelIndex]?.[timeIndex],
          data.fields.rh[levelIndex]?.[timeIndex + 1],
          data.fields.rh[levelIndex + 1]?.[timeIndex],
          data.fields.rh[levelIndex + 1]?.[timeIndex + 1],
        ].filter((v) => v !== null && v !== undefined);
        if (!values.length) continue;
        const avg = values.reduce((a, b) => a + b, 0) / values.length;
        const x = xAt(timeIndex);
        const w = Math.max(1, xAt(timeIndex + 1) - x);
        pieces.push(`<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${w.toFixed(1)}" height="${(yBottom - yTop).toFixed(1)}" fill="${colorForRh(avg)}"/>`);
      }
    }
  }

  const yTicks = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100];
  for (const pressure of yTicks) {
    const y = yAt(pressure);
    pieces.push(`<line x1="${margin.l}" y1="${y.toFixed(1)}" x2="${margin.l + plotW}" y2="${y.toFixed(1)}" stroke="#315173" stroke-opacity="${pressure === 100 || pressure === 1000 ? '.35' : '.16'}" stroke-width="1"/>`);
    pieces.push(`<text x="${margin.l - 9}" y="${(y + 3).toFixed(1)}" text-anchor="end" class="section-axis">${pressure}</text>`);
  }
  for (let index = 0; index < count; index += 24) {
    const x = xAt(index);
    pieces.push(`<line x1="${x.toFixed(1)}" y1="${margin.t}" x2="${x.toFixed(1)}" y2="${margin.t + plotH}" stroke="#315173" stroke-opacity=".09" stroke-width="1"/>`);
    const label = times[index]?.label || '';
    const [day, hour] = label.split(' ');
    pieces.push(`<text x="${x.toFixed(1)}" y="${height - 34}" text-anchor="middle" class="section-axis">${day}</text>`);
    pieces.push(`<text x="${x.toFixed(1)}" y="${height - 22}" text-anchor="middle" class="section-note">${hour || ''}</text>`);
  }

  if (state.layers.omega) {
    const omegaField = smoothField(data.fields.omega);
    for (const level of [-1, 1]) {
      const path = contourPath(omegaField, level, levels, xAt, yAt);
      if (!path) continue;
      pieces.push(`<path d="${path}" fill="none" stroke="${level < 0 ? '#4b83d4' : '#c48543'}" stroke-width="1" stroke-dasharray="${level < 0 ? '4 4' : 'none'}" opacity=".55"/>`);
    }
    const mid = Math.floor(count * .72);
    pieces.push(`<text x="${xAt(mid).toFixed(1)}" y="${yAt(430).toFixed(1)}" class="section-note">Omega</text>`);
  }

  if (state.layers.wind) {
    const windLevels = [1000, 925, 850, 700, 500, 300];
    for (const level of windLevels) {
      const levelIndex = levels.indexOf(level);
      if (levelIndex < 0) continue;
      for (let timeIndex = 0; timeIndex < count; timeIndex += 6) {
        const x = xAt(timeIndex);
        const y = Math.min(yAt(level), margin.t + plotH - 4);
        pieces.push(windBarb(x, y, data.fields.windSpeed[levelIndex]?.[timeIndex], data.fields.windDir[levelIndex]?.[timeIndex]));
      }
    }
  }

  pieces.push(`<text x="${margin.l}" y="28" class="section-title">${station().name} · 时间-高度剖面</text>`);
  pieces.push(`<text x="${margin.l}" y="45" class="section-sub">${model().label} · RH 填色 / 风矢 / Omega · 站点 ${station().station}</text>`);
  pieces.push(`<text x="${margin.l + plotW}" y="29" text-anchor="end" class="section-note-strong">${data.hours}h · ${count} 时次</text>`);
  pieces.push(`<text x="${margin.l + plotW}" y="45" text-anchor="end" class="section-note">${times[0]?.label || ''} — ${times[count - 1]?.label || ''}</text>`);
  pieces.push(`<text x="${margin.l + plotW / 2}" y="${height - 6}" text-anchor="middle" class="section-axis-title">北京时间 / 预报时效</text>`);
  pieces.push(`<text x="18" y="${margin.t + plotH / 2}" transform="rotate(-90 18 ${margin.t + plotH / 2})" text-anchor="middle" class="section-axis-title">气压 / hPa</text>`);
  pieces.push(`<text x="${margin.l + 6}" y="${margin.t + 17}" class="section-note">RH %</text>`);

  el.chart.innerHTML = pieces.join('');
}

function downloadPng() {
  if (!state.data) return;
  const clone = el.chart.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '1200');
  clone.setAttribute('height', '760');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `
    text { font-family: "MiSans","HarmonyOS Sans SC","PingFang SC","Microsoft YaHei",sans-serif; }
    .section-axis { font-size: 9px; fill: #536b89; }
    .section-axis-title { font-size: 9px; fill: #7790ac; letter-spacing: .1em; }
    .section-title { font-size: 15px; fill: #1d385b; font-weight: 750; }
    .section-sub { font-size: 8px; fill: #7089a6; letter-spacing: .08em; }
    .section-guide { stroke: #2f6bff; stroke-width: 1.2; stroke-dasharray: 3 3; opacity: .8; }
    .section-note { font-size: 7px; fill: #6e86a2; }
    .section-note-strong { font-size: 8px; fill: #3b587c; font-weight: 700; }
  `;
  clone.insertBefore(style, clone.firstChild);
  const hover = clone.querySelector('[data-hover]');
  if (hover) hover.remove();
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1520;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const link = document.createElement('a');
    link.download = `bamc-section-${state.station}-${state.model}-${state.hours}h.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };
  image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
}

function bind() {
  el.refresh.addEventListener('click', fetchSection);
  el.download.addEventListener('click', downloadPng);
  buildControls();
  fetchSection();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
else bind();
