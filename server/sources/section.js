'use strict';

const { fetchJson, cached } = require('../lib/http');
const { parseLocal, dateKey, hhmm } = require('../lib/time');

const STATIONS = [
  { id: 'shenzhen', name: '深圳', station: '59493', latitude: 22.5417, longitude: 114.0033 },
  { id: 'guangzhou', name: '广州', station: '59287', latitude: 23.2100, longitude: 113.4822 },
  { id: 'qingyuan', name: '清远', station: '59280', latitude: 23.7106, longitude: 113.0861 },
  { id: 'zhanjiang', name: '湛江', station: '59658', latitude: 21.1547, longitude: 110.3033 },
  { id: 'zhuhai', name: '珠海', station: '59488', latitude: 22.2750, longitude: 113.5669 },
];

const MODELS = {
  ecmwf_ifs025: { id: 'ecmwf_ifs025', label: 'ECMWF IFS 0.25°', short: 'IFS' },
  ecmwf_aifs025_single: { id: 'ecmwf_aifs025_single', label: 'ECMWF AIFS 0.25°', short: 'AIFS' },
};

const LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100];
const FIELDS = ['relative_humidity', 'wind_speed', 'wind_direction', 'vertical_velocity'];

function stationById(id) {
  return STATIONS.find((s) => s.id === id || s.station === id) || STATIONS[0];
}

function buildVariables() {
  const vars = [];
  for (const level of LEVELS) {
    for (const field of FIELDS) vars.push(`${field}_${level}hPa`);
  }
  return vars;
}

function buildUrl(station, model, days) {
  const params = new URLSearchParams({
    latitude: String(station.latitude),
    longitude: String(station.longitude),
    hourly: buildVariables().join(','),
    models: model.id,
    forecast_days: String(days),
    timezone: 'Asia/Shanghai',
    wind_speed_unit: 'ms',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function parseSection(raw, station, model, hours, now = new Date()) {
  const hourly = raw?.hourly;
  if (!hourly?.time?.length) throw new Error('剖面数据为空');
  const all = hourly.time.map((time, index) => {
    const date = parseLocal(time);
    return { index, date, key: dateKey(date), label: hhmm(date) };
  });
  const start = new Date(now.getTime() - 60 * 60 * 1000);
  const chosen = all.filter((item) => item.date >= start && item.date <= new Date(start.getTime() + hours * 3600 * 1000));
  const sampled = chosen;
  if (!sampled.length) throw new Error('没有匹配的预报时次');

  const values = (field) => LEVELS.map((level) => sampled.map((item) => {
    const value = hourly[`${field}_${level}hPa`]?.[item.index];
    return value === null || value === undefined || value === '' ? null : Number(value);
  }));

  const rh = values('relative_humidity');
  const windSpeed = values('wind_speed');
  const windDir = values('wind_direction');
  const omega = values('vertical_velocity').map((row) => row.map((w) => (
    w === null || !Number.isFinite(w) ? null : Math.round(-w * 98.1 * 10) / 10
  )));

  const publicStation = { id: station.id, name: station.name, station: station.station };
  return {
    ok: true,
    station: publicStation,
    model: model.id,
    modelLabel: model.label,
    runAt: new Date().toISOString(),
    runLabel: 'Open-Meteo 最新起报',
    hours,
    levels: LEVELS,
    times: sampled.map((item) => ({
      time: item.date.toISOString(),
      label: `${String(item.date.getMonth() + 1).padStart(2, '0')}/${String(item.date.getDate()).padStart(2, '0')} ${item.label}`,
      date: item.key,
      hour: item.label,
    })),
    fields: { rh, omega, windSpeed, windDir },
    units: { rh: '%', omega: '10⁻¹ Pa/s', wind: 'm/s' },
    attribution: 'ECMWF IFS / AIFS pressure-level fields via Open-Meteo',
  };
}

async function getSection({ station: stationId = 'shenzhen', model: modelId = 'ecmwf_aifs025_single', hours = 240, fresh = false } = {}) {
  const station = stationById(stationId);
  const model = MODELS[modelId] || MODELS.ecmwf_aifs025_single;
  const span = [120, 168, 240].includes(Number(hours)) ? Number(hours) : 240;
  const days = Math.ceil(span / 24) + 2;
  const key = `section:${station.id}:${model.id}:${span}:v4`;
  try {
    const result = await cached(key, 30 * 60 * 1000, async () => {
      const raw = await fetchJson(buildUrl(station, model, days), { timeout: 25000 });
      return parseSection(raw, station, model, span, new Date());
    }, { maxStaleMs: 6 * 60 * 60 * 1000 });
    return { ...result.data, stale: Boolean(result.stale), updatedAt: result.savedAt || null };
  } catch (error) {
    return { ok: false, error: error.message, station: { id: station.id, name: station.name, station: station.station }, model: model.id, hours: span };
  }
}

module.exports = {
  STATIONS,
  MODELS,
  LEVELS,
  getSection,
};
