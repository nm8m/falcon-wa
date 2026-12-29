// Falcon v2 — عدّاد تنازلي: رسالة واحدة بتتعدل لحد ما الوقت يخلص،
// وبعدها رسالة واحدة جديدة بيبدأ فيها العدّ من جديد، وهكذا دواليك.
//
// الحقائق اللي بنى عليها (مصادر موثقة):
// - واتساب بيسمح بتعديل الرسالة ١٥ دقيقة بس بعد إرسالها.
// - التعديل مش بيبعت إشعار جديد، بس بيحط لافتة "edited".
// - مفيش حد منشور لعدد التعديلات، فالإيقاع متدرّج ومتجمّع مش منتظم.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { createLogger } from './core/logger.js';
import { publish } from './core/events.js';

const log = createLogger('countdown');
const FILE = path.join(DATA_DIR, 'countdowns.json');

export const EDIT_WINDOW_MS = 15 * 60 * 1000; // حد واتساب الرسمي
const CUTOVER_AT_MS = 13.5 * 60 * 1000; // بننقل قبل ما النافذة تقفل بـ ٩٠ ثانية
const MAX_FAILURES = 3;

const timers = new Map(); // chatJid -> state

function pad(n) {
  return String(n).padStart(2, '0');
}

/** 04:32 أو 1:02:03 — بنفس عدد الخانات عشان الرسالة ما تتحركش. */
export function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** إيقاع التعديل: متدرّج، ومعاه jitter بسيط عشان ما يبقاش منتظم بالظبط. */
export function cadenceMs(remainingMs) {
  const base = remainingMs > 5 * 60 * 1000 ? 30000
    : remainingMs > 60 * 1000 ? 10000
    : remainingMs > 15000 ? 3000
    : 1000;
  const jitter = Math.round((Math.random() * 2 - 1) * Math.min(300, base * 0.2));
  return Math.max(800, base + jitter);
}

export function runningText(remainingMs) {
  return `⏳ الوقت المتبقي: ${formatRemaining(remainingMs)}`;
}

function save() {
  try {
    const data = [...timers.values()].map((t) => ({
      id: t.id,
      accountId: t.accountId,
      chatJid: t.chatJid,
      cycleMs: t.cycleMs,
      cycleEndMs: t.cycleEndMs,
      messageKey: t.messageKey,
      messageSentAt: t.messageSentAt,
      cycles: t.cycles,
    }));
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ timers: data }, null, 2));
    fs.renameSync(tmp, FILE);
  } catch (err) {
    log.warn('could not save countdowns:', err?.message || err);
  }
}

function schedule(state, delay) {
  if (state.timer) clearTimeout(state.timer);
  state.timer = setTimeout(() => {
    void tick(state);
  }, Math.max(50, delay));
  if (state.timer.unref) state.timer.unref();
}

async function tick(state) {
  if (state.stopped || state.inFlight) return;
  const now = Date.now();
  const remaining = state.cycleEndMs - now;

  if (remaining <= 0) {
    await rolloverCycle(state);
    return;
  }

  // نافذة التعديل بتقفل: ننقل لرسالة جديدة قبلها عشان مفيش فراغ
  if (now - state.messageSentAt >= CUTOVER_AT_MS && remaining > 5000) {
    await cutover(state, remaining);
    return;
  }

  const text = runningText(remaining);
  if (text !== state.lastText) {
    state.inFlight = true;
    try {
      await state.edit(state.messageKey, text);
      state.lastText = text;
      state.failures = 0;
    } catch (err) {
      state.failures += 1;
      log.warn(`edit failed (${state.failures}/${MAX_FAILURES}):`, err?.message || err);
      if (state.failures >= MAX_FAILURES && now - state.messageSentAt > 45000) {
        // التعديلات فشلت كفاية: رسالة جديدة بالوقت الحقيقي بدل ما نفضل نحاول
        state.inFlight = false;
        await cutover(state, state.cycleEndMs - Date.now());
        return;
      }
    } finally {
      state.inFlight = false;
    }
  }
  // بننام أقل من الإيقاع لو الوقت الباقي أقرب من كده، عشان الصفر ييجي في ميعاده
  const nextIn = Math.min(cadenceMs(remaining), Math.max(60, remaining + 20));
  schedule(state, nextIn);
}

async function cutover(state, remaining) {
  try {
    const sent = await state.send(`⏳ مكمل في الرسالة دي: ${formatRemaining(remaining)}`);
    state.messageKey = sent?.key || null;
    state.messageSentAt = Date.now();
    state.lastText = null;
    if (state.oldKey) {
      try {
        await state.edit(state.oldKey, '⬆️ العدّ مكمل في الرسالة اللي تحت');
      } catch {
        /* لو فشل التعديل الأخير مش مشكلة */
      }
    }
  } catch (err) {
    log.warn('cutover failed:', err?.message || err);
    state.failures += 1;
  }
  schedule(state, cadenceMs(remaining));
}

async function rolloverCycle(state) {
  state.cycles += 1;
  try {
    const sent = await state.send(`✅ خلصت الجولة ${state.cycles} — جولة جديدة بتبدأ دلوقتي`);
    state.oldKey = state.messageKey;
    state.messageKey = sent?.key || null;
    state.messageSentAt = Date.now();
    state.cycleEndMs = Date.now() + state.cycleMs;
    state.lastText = null;
    state.failures = 0;
    publish('countdown', { id: state.id, chatJid: state.chatJid, cycle: state.cycles });
    save();
  } catch (err) {
    log.warn('rollover failed:', err?.message || err);
    state.failures += 1;
    if (state.failures >= MAX_FAILURES) {
      stopCountdown(state.chatJid, { silent: true });
      return;
    }
  }
  schedule(state, 500);
}

/**
 * يبدأ عدّاد في شات. send(text) بتبعت رسالة جديدة وترجع {key},
 * و edit(key, text) بتعدل رسالة موجودة.
 */
export async function startCountdown({ accountId, chatJid, durationMs, send, edit, label = '' }) {
  if (timers.has(chatJid)) stopCountdown(chatJid, { silent: true });
  const first = await send(`⏳ الوقت المتبقي: ${formatRemaining(durationMs)}`);
  const now = Date.now();
  const state = {
    id: `cd_${now.toString(36)}`,
    accountId: accountId || null,
    chatJid,
    cycleMs: durationMs,
    cycleEndMs: now + durationMs,
    messageKey: first?.key || null,
    messageSentAt: now,
    oldKey: null,
    lastText: runningText(durationMs),
    cycles: 0,
    failures: 0,
    inFlight: false,
    stopped: false,
    timer: null,
    send,
    edit,
    label,
  };
  timers.set(chatJid, state);
  save();
  publish('countdown', { id: state.id, chatJid, cycle: 0, started: true });
  schedule(state, cadenceMs(durationMs));
  return state;
}

export function stopCountdown(chatJid, { silent = false } = {}) {
  const state = timers.get(chatJid);
  if (!state) return false;
  state.stopped = true;
  if (state.timer) clearTimeout(state.timer);
  timers.delete(chatJid);
  save();
  if (!silent) publish('countdown', { id: state.id, chatJid, stopped: true });
  return true;
}

export function stopAllFor(accountId) {
  let n = 0;
  for (const [chatJid, state] of [...timers.entries()]) {
    if (!accountId || state.accountId === accountId) {
      stopCountdown(chatJid, { silent: true });
      n += 1;
    }
  }
  return n;
}

export function listCountdowns(accountId) {
  return [...timers.values()]
    .filter((t) => (accountId ? t.accountId === accountId : true))
    .map((t) => ({
      id: t.id,
      chatJid: t.chatJid,
      cycleMs: t.cycleMs,
      remainingMs: Math.max(0, t.cycleEndMs - Date.now()),
      cycles: t.cycles,
      messageAt: t.messageSentAt,
    }));
}

export function initCountdowns() {
  // المؤقتات مش بتكمل بعد إعادة التشغيل: التعديل مربوط بعملية شغالة،
  // وأي رسالة قديمة أكتر من نافذة التعديل مش هتتقبل تعديل أصلاً.
  try {
    if (fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({ timers: [] }, null, 2));
  } catch {
    /* مش مشكلة */
  }
  return 0;
}
