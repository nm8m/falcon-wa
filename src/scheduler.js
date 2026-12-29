// Falcon v2 — الرسائل المجدولة: مرة واحدة، يومي، أسبوعي، أو كل مدة.
// كل حاجة بتتحفظ في data/schedules.json وبترجع تشتغل بعد إعادة التشغيل.
import fs from 'node:fs';
import path from 'node:path';
import { SCHEDULES_FILE, MAX_SCHEDULED_JOBS } from './config.js';
import { createLogger } from './core/logger.js';
import { publish } from './core/events.js';
import { normalizeDigits } from './util.js';

const log = createLogger('scheduler');
const GRACE_MS = 10 * 60 * 1000; // لو الجهاز كان مقفول: نلحق الميعاد خلال ١٠ دقايق
const MAX_TIMEOUT = 2 ** 31 - 1;

let jobs = [];
let timer = null;
let sendFn = null;

const DAY_NAMES = {
  sunday: 0, sun: 0, الأحد: 0, الاحد: 0,
  monday: 1, mon: 1, الاتنين: 1, الاثنين: 1, الإثنين: 1,
  tuesday: 2, tue: 2, الثلاثاء: 2, التلات: 2, التلاته: 2,
  wednesday: 3, wed: 3, الأربع: 3, الاربع: 3, الأربعاء: 3, الاربعاء: 3,
  thursday: 4, thu: 4, الخميس: 4,
  friday: 5, fri: 5, الجمعة: 5, الجمعه: 5,
  saturday: 6, sat: 6, السبت: 6,
};

function startOfDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function withClock(dayMs, hour, minute) {
  const d = new Date(dayMs);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

function parseClock(token) {
  // "8", "8:30", "08:30", "8pm", "8 م"
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)?$/.exec(token);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  if (minute > 59) return null;
  const suffix = (m[3] || '').toLowerCase();
  const isPm = suffix === 'pm' || suffix === 'م';
  const isAm = suffix === 'am' || suffix === 'ص';
  if (isPm && hour < 12) hour += 12;
  if (isAm && hour === 12) hour = 0;
  if (hour > 23) return null;
  return { hour, minute };
}

/**
 * يفهم أوقات زي: "10m" · "2h" · "بكرة 8:30" · "18:00" · "كل يوم 7:00" ·
 * "كل اسبوع الاتنين 9" · "2026-12-30 08:00".
 * بيرجع { at, repeat, intervalMs, clock } أو null لو مش مفهوم.
 */
export function parseWhen(input, now = Date.now()) {
  let text = normalizeDigits(input).trim().toLowerCase().replace(/[,،]/g, ' ');
  if (!text) return null;
  text = text.replace(/\s+/g, ' ');

  // مدة نسبية: 10m / 2h / 3d / 45 ثانية
  const rel = /^(\d+)\s*(s|sec|secs|second|seconds|ث|ثانية|ثواني|m|min|mins|minute|minutes|د|دقيقة|دقايق|دقائق|h|hr|hrs|hour|hours|س|ساعة|ساعات|d|day|days|يوم|أيام|ايام)$/.exec(text);
  if (rel) {
    const n = Number(rel[1]);
    const unit = rel[2];
    const mult = /^(s|sec|ث)/.test(unit) ? 1000
      : /^(m|min|د)/.test(unit) ? 60000
      : /^(h|hr|س)/.test(unit) ? 3600000
      : 86400000;
    if (!n) return null;
    return { at: now + n * mult, repeat: null, clock: null };
  }

  // كل مدة: "every 30m"
  const every = /^(?:every|كل)\s+(\d+)\s*(m|min|minutes|دقيقة|دقايق|h|hour|hours|ساعة|ساعات|d|day|days|يوم|أيام|ايام)$/.exec(text);
  if (every) {
    const n = Number(every[1]);
    const unit = every[2];
    const mult = /^(m|min|د)/.test(unit) ? 60000 : /^(h|hour|س)/.test(unit) ? 3600000 : 86400000;
    if (!n) return null;
    return { at: now + n * mult, repeat: 'interval', intervalMs: n * mult, clock: null };
  }

  // تاريخ كامل
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t](\d{1,2}):(\d{2}))?$/.exec(text);
  if (iso) {
    const at = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), iso[4] ? Number(iso[4]) : 9, iso[5] ? Number(iso[5]) : 0, 0, 0).getTime();
    if (Number.isNaN(at)) return null;
    return { at, repeat: null, clock: { hour: iso[4] ? Number(iso[4]) : 9, minute: iso[5] ? Number(iso[5]) : 0 } };
  }

  const words = text.split(' ');
  let repeat = null;
  let dayOffset = null;
  let weekday = null;

  // تكرار
  if (/\b(daily|يوميا|يومياً)\b/.test(text) || /كل يوم/.test(text)) repeat = 'daily';
  if (/\b(weekly|اسبوعيا|أسبوعيا)\b/.test(text) || /كل (اسبوع|أسبوع)/.test(text)) repeat = 'weekly';

  // يوم
  for (const w of words) {
    if (['today', 'النهاردة', 'النهارده', 'اليوم'].includes(w)) dayOffset = 0;
    else if (['tomorrow', 'بكرة', 'بكره', 'غدا', 'غداً'].includes(w)) dayOffset = 1;
    else if (w in DAY_NAMES) weekday = DAY_NAMES[w];
  }

  // ساعة — بنلزق علامة ص/م بـ الرقم اللي قبلها ("8 م" تبقى "8م")
  const merged = [];
  for (const w of words) {
    if (['am', 'pm', 'ص', 'م'].includes(w) && merged.length && /^\d/.test(merged[merged.length - 1])) {
      merged[merged.length - 1] += w;
    } else {
      merged.push(w);
    }
  }
  let clock = null;
  for (const w of merged) {
    const c = parseClock(w);
    if (c) {
      clock = c;
      break;
    }
  }
  if (!clock && (repeat === 'daily' || repeat === 'weekly')) clock = { hour: 9, minute: 0 };
  if (!clock) return null;

  let at;
  if (repeat === 'weekly' && weekday !== null) {
    at = withClock(startOfDay(now), clock.hour, clock.minute);
    const diff = (weekday - new Date(at).getDay() + 7) % 7;
    at += diff * 86400000;
    if (at <= now) at += 7 * 86400000;
  } else if (dayOffset !== null) {
    at = withClock(startOfDay(now) + dayOffset * 86400000, clock.hour, clock.minute);
    if (at <= now && dayOffset === 0 && !repeat) at += 86400000;
  } else {
    at = withClock(startOfDay(now), clock.hour, clock.minute);
    if (at <= now) at += 86400000;
  }

  return { at, repeat, intervalMs: null, clock };
}

function nextRunAfter(job, from) {
  if (job.repeat === 'daily') {
    const at = withClock(startOfDay(from), job.clock.hour, job.clock.minute);
    return at > from ? at : at + 86400000;
  }
  if (job.repeat === 'weekly') {
    let at = withClock(startOfDay(from), job.clock.hour, job.clock.minute);
    const diff = (job.weekday - new Date(at).getDay() + 7) % 7;
    at += diff * 86400000;
    return at > from ? at : at + 7 * 86400000;
  }
  if (job.repeat === 'interval') return from + job.intervalMs;
  return null;
}

function load() {
  try {
    if (!fs.existsSync(SCHEDULES_FILE)) return [];
    const data = JSON.parse(fs.readFileSync(SCHEDULES_FILE, 'utf8'));
    return Array.isArray(data?.jobs) ? data.jobs : [];
  } catch (err) {
    log.warn('could not read schedules file:', err?.message || err);
    return [];
  }
}

function save() {
  try {
    fs.mkdirSync(path.dirname(SCHEDULES_FILE), { recursive: true });
    const tmp = `${SCHEDULES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ jobs }, null, 2));
    fs.renameSync(tmp, SCHEDULES_FILE);
  } catch (err) {
    log.error('could not save schedules:', err?.message || err);
  }
}

function arm() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const pending = jobs.filter((j) => j.enabled).sort((a, b) => a.nextRun - b.nextRun);
  if (!pending.length) return;
  const wait = Math.max(250, Math.min(MAX_TIMEOUT, pending[0].nextRun - Date.now()));
  timer = setTimeout(() => {
    timer = null;
    void tick();
  }, wait);
  if (timer.unref) timer.unref();
}

async function tick() {
  const now = Date.now();
  const due = jobs.filter((j) => j.enabled && j.nextRun <= now + 500);
  for (const job of due) {
    const late = now - job.nextRun;
    try {
      if (!sendFn) throw new Error('scheduler has no sender');
      if (late <= GRACE_MS || job.repeat) await sendFn(job);
      else log.warn(`job ${job.id} missed by ${Math.round(late / 60000)}m, skipped`);
      job.lastRun = now;
      job.runs = (job.runs || 0) + 1;
      publish('job', { id: job.id, action: 'ran', runs: job.runs });
    } catch (err) {
      job.lastError = err?.message || String(err);
      log.warn(`job ${job.id} failed:`, job.lastError);
      publish('job', { id: job.id, action: 'failed', error: job.lastError });
    }
    const next = nextRunAfter(job, Math.max(now, job.nextRun));
    if (next) job.nextRun = next;
    else job.enabled = false;
  }
  if (due.length) {
    jobs = jobs.filter((j) => j.enabled || j.repeat);
    save();
    publish('jobs', { count: jobs.length });
  }
  arm();
}

export function initScheduler({ send } = {}) {
  sendFn = send || null;
  jobs = load().map((j) => ({ ...j, enabled: j.enabled !== false }));
  // أي شغلة فاتت وهي متكررة بنحسب لها الميعاد الجاي، والمرة الواحدة القديمة بتتشال.
  const now = Date.now();
  jobs = jobs.filter((j) => {
    if (!j.repeat) return j.nextRun > now - GRACE_MS;
    if (j.nextRun <= now) j.nextRun = nextRunAfter(j, now) || j.nextRun;
    return true;
  });
  save();
  arm();
  log.info(`scheduler ready with ${jobs.length} job(s)`);
  return jobs.length;
}

export function addJob({ accountId, chatJid, text, when, label = '' }) {
  const parsed = typeof when === 'object' ? when : parseWhen(when);
  if (!parsed) throw Object.assign(new Error('مش فاهم الميعاد'), { code: 'BAD_TIME' });
  if (!text || !String(text).trim()) throw Object.assign(new Error('مفيش رسالة'), { code: 'NO_TEXT' });
  if (jobs.filter((j) => j.enabled).length >= MAX_SCHEDULED_JOBS) {
    throw Object.assign(new Error('عدد الرسائل المجدولة وصل الحد الأقصى'), { code: 'TOO_MANY' });
  }
  const job = {
    id: `job_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    accountId: accountId || null,
    chatJid,
    text: String(text),
    label,
    repeat: parsed.repeat || null,
    intervalMs: parsed.intervalMs || null,
    clock: parsed.clock || null,
    weekday: parsed.repeat === 'weekly' && parsed.at ? new Date(parsed.at).getDay() : null,
    nextRun: parsed.at,
    createdAt: Date.now(),
    lastRun: null,
    runs: 0,
    enabled: true,
  };
  jobs.push(job);
  save();
  arm();
  publish('job', { id: job.id, action: 'added' });
  return job;
}

export function listJobs({ accountId, chatJid } = {}) {
  return jobs
    .filter((j) => (accountId ? j.accountId === accountId : true))
    .filter((j) => (chatJid ? j.chatJid === chatJid : true))
    .sort((a, b) => a.nextRun - b.nextRun);
}

export function removeJob(id) {
  const before = jobs.length;
  jobs = jobs.filter((j) => j.id !== id);
  if (jobs.length === before) return false;
  save();
  arm();
  publish('job', { id, action: 'removed' });
  return true;
}

export function removeAllFor(accountId, chatJid) {
  const before = jobs.length;
  jobs = jobs.filter((j) => !(j.accountId === accountId && (!chatJid || j.chatJid === chatJid)));
  save();
  arm();
  publish('jobs', { count: jobs.length });
  return before - jobs.length;
}

export function stopScheduler() {
  if (timer) clearTimeout(timer);
  timer = null;
}

export function describeJob(job) {
  const when = new Date(job.nextRun);
  const hh = String(when.getHours()).padStart(2, '0');
  const mm = String(when.getMinutes()).padStart(2, '0');
  const day = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}`;
  const repeat = job.repeat === 'daily' ? ' · كل يوم'
    : job.repeat === 'weekly' ? ' · كل أسبوع'
    : job.repeat === 'interval' ? ` · كل ${Math.round((job.intervalMs || 0) / 60000)} دقيقة`
    : '';
  return `${day} ${hh}:${mm}${repeat}`;
}
