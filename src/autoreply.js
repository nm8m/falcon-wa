// Falcon v2 — الرد التلقائي (وضع الغياب): بيرد مرة واحدة لكل شات كل مدة محددة.
import fs from 'node:fs';
import path from 'node:path';
import { AUTOREPLY_FILE } from './config.js';
import { createLogger } from './core/logger.js';
import { publish } from './core/events.js';

const log = createLogger('autoreply');

const DEFAULTS = {
  enabled: false,
  text: 'مشغول دلوقتي، هرد عليك أول ما أقدر 🦅',
  cooldownMs: 30 * 60 * 1000,
  maxPerHour: 20,
  groups: false,
  skip: [],
  hours: { enabled: false, start: '22:00', end: '07:00' },
};

let settings = { ...DEFAULTS };
const lastReplyAt = new Map();
let repliesThisHour = [];
let sendFn = null;

function merge(base, patch) {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') out[k] = merge(base[k], v);
    else out[k] = v;
  }
  return out;
}

export function loadAutoReply() {
  try {
    if (fs.existsSync(AUTOREPLY_FILE)) settings = merge(DEFAULTS, JSON.parse(fs.readFileSync(AUTOREPLY_FILE, 'utf8')));
  } catch (err) {
    log.warn('could not read autoreply settings:', err?.message || err);
  }
  return settings;
}

function save() {
  try {
    fs.mkdirSync(path.dirname(AUTOREPLY_FILE), { recursive: true });
    fs.writeFileSync(AUTOREPLY_FILE, JSON.stringify(settings, null, 2));
  } catch (err) {
    log.error('could not save autoreply settings:', err?.message || err);
  }
}

export function getAutoReply() {
  return { ...settings };
}

export function updateAutoReply(patch) {
  settings = merge(settings, patch);
  save();
  publish('autoreply', getAutoReply());
  return getAutoReply();
}

function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function inQuietHours(now = new Date()) {
  if (!settings.hours?.enabled) return true;
  const start = minutesOf(settings.hours.start);
  const end = minutesOf(settings.hours.end);
  if (start === null || end === null) return true;
  const cur = now.getHours() * 60 + now.getMinutes();
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}

function digits(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

export function shouldReply({ chatJid, isGroup, text, now = Date.now() }) {
  if (!settings.enabled) return false;
  if (isGroup && !settings.groups) return false;
  if (!inQuietHours(new Date(now))) return false;
  if (String(text || '').trim().length === 0) return false;
  const d = digits(chatJid);
  if (d && settings.skip.some((s) => String(s).replace(/\D/g, '') === d)) return false;
  const last = lastReplyAt.get(chatJid) || 0;
  if (now - last < Number(settings.cooldownMs || DEFAULTS.cooldownMs)) return false;
  repliesThisHour = repliesThisHour.filter((t) => now - t < 3600000);
  if (repliesThisHour.length >= Number(settings.maxPerHour || DEFAULTS.maxPerHour)) return false;
  return true;
}

export function buildReply({ name } = {}) {
  return String(settings.text || DEFAULTS.text)
    .replace(/\{name\}/g, name || '')
    .replace(/\{time\}/g, new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
}

/**
 * بيندا من مسار الرسائل. بيرجع true لو اتبعت رد.
 */
export async function handleIncoming({ chatJid, isGroup, pushName, text, send }) {
  const now = Date.now();
  if (!shouldReply({ chatJid, isGroup, text, now })) return false;
  const doSend = send || sendFn;
  if (!doSend) return false;
  try {
    await doSend({ text: buildReply({ name: pushName }) });
    lastReplyAt.set(chatJid, now);
    repliesThisHour.push(now);
    log.info(`auto-replied in ${chatJid}`);
    publish('autoreply', { action: 'sent', chatJid, at: now });
    return true;
  } catch (err) {
    log.warn('auto-reply failed:', err?.message || err);
    return false;
  }
}

export function setAutoReplySender(fn) {
  sendFn = fn;
}

export function stats() {
  const now = Date.now();
  return {
    enabled: settings.enabled,
    chats: lastReplyAt.size,
    lastHour: repliesThisHour.filter((t) => now - t < 3600000).length,
  };
}
