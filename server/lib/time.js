'use strict';

const TZ = 'Asia/Shanghai';
const OFFSET = '+08:00';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function dateKey(input = new Date()) {
  if (typeof input === 'string') {
    const m = input.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  }
  return dateFormatter.format(input);
}

function timeKey(input = new Date()) {
  return timeFormatter.format(input);
}

function parseLocal(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(text) && /(?:Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const d = new Date(text);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = text.match(/^(\d{4})[-/](\d{2})[-/](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}${OFFSET}`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const cn = text.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2})[时点](?:\s*(\d{1,2})分)?)?/);
  if (cn) {
    const pad = (n) => String(n || 0).padStart(2, '0');
    const iso = `${cn[1]}-${pad(cn[2])}-${pad(cn[3])}T${pad(cn[4])}:${pad(cn[5])}:00${OFFSET}`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseDateKey(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = parseLocal(value);
  return d ? dateKey(d) : null;
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00${OFFSET}`);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}

function weekdayCN(dateStr) {
  const d = new Date(`${dateStr}T12:00:00${OFFSET}`);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getUTCDay()];
}

function weekdayShort(dateStr) {
  const wd = weekdayCN(dateStr);
  return wd.replace('周', '');
}

function monthDay(dateStr) {
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

function slashDate(dateStr) {
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}/${Number(d)}`;
}

function dayLabel(dateStr, today = dateKey()) {
  const diff = dayDiff(today, dateStr);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  return weekdayCN(dateStr);
}

function dayDiff(from, to) {
  const a = new Date(`${from}T00:00:00${OFFSET}`).getTime();
  const b = new Date(`${to}T00:00:00${OFFSET}`).getTime();
  return Math.round((b - a) / 86400000);
}

function relativeUpdated(savedAt) {
  const ms = Date.now() - Number(savedAt || 0);
  if (!Number.isFinite(ms) || ms < 0) return '刚刚更新';
  const min = Math.floor(ms / 60000);
  if (min < 1) return '刚刚更新';
  if (min < 60) return `${min} 分钟前更新`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前更新`;
  return `${Math.floor(hours / 24)} 天前更新`;
}

function hhmm(input) {
  const d = input instanceof Date ? input : parseLocal(input);
  return d ? timeFormatter.format(d) : '--:--';
}

function hourOf(input) {
  const d = input instanceof Date ? input : parseLocal(input);
  if (!d) return 0;
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(d));
}

function greetingByHour(hour = hourOf(new Date())) {
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

module.exports = {
  TZ,
  OFFSET,
  dateKey,
  timeKey,
  parseLocal,
  parseDateKey,
  addDays,
  weekdayCN,
  weekdayShort,
  monthDay,
  slashDate,
  dayLabel,
  dayDiff,
  relativeUpdated,
  hhmm,
  hourOf,
  greetingByHour,
};
