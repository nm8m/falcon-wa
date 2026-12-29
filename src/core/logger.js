// Falcon v2 — leveled logger with an in-memory ring buffer the panel can read.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';
import { toEnglish } from '../i18n.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const MAX_BUFFER = 1000;
const buffer = [];
let emitting = false; // بيمنع إن سطر واحد يتسجل مرتين (المستمع + console)
const listeners = new Set();

const threshold = LEVELS[String(process.env.WA_LOG_LEVEL || 'info').toLowerCase()] || LEVELS.info;
const logFile = process.env.WA_LOG_FILE ? path.join(DATA_DIR, 'falcon.log') : null;

function stamp(ts) {
  return new Date(ts).toISOString().replace('T', ' ').slice(0, 19);
}

function fmt(arg) {
  if (arg instanceof Error) return arg.stack || arg.message;
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function record(entry) {
  buffer.push(entry);
  if (buffer.length > MAX_BUFFER) buffer.splice(0, buffer.length - MAX_BUFFER);
  for (const fn of listeners) {
    try {
      fn(entry);
    } catch {
      /* a broken listener must not break logging */
    }
  }
  if (logFile) {
    try {
      fs.appendFileSync(logFile, `[${stamp(entry.ts)}] ${entry.level.toUpperCase()} ${entry.text}\n`);
    } catch {
      /* the log file is a convenience, never a reason to crash */
    }
  }
}

function write(level, scope, args) {
  const ts = Date.now();
  const text = args.map(fmt).join(' ').replace(/\s+$/, '');
  const entry = { ts, level, scope, text };
  if (LEVELS[level] >= threshold) {
    const line = `[${stamp(ts)}] ${level.toUpperCase().padEnd(5)} ${scope ? scope + ' ' : ''}${text}`;
    emitting = true;
    try {
      if (level === 'error') console.error(line);
      else if (level === 'warn') console.warn(line);
      else console.log(line);
    } finally {
      emitting = false;
    }
  }
  record(entry);
  return entry;
}

export function createLogger(scope = '') {
  return {
    debug: (...args) => write('debug', scope, args),
    info: (...args) => write('info', scope, args),
    warn: (...args) => write('warn', scope, args),
    error: (...args) => write('error', scope, args),
    child: (name) => createLogger(scope ? `${scope}:${name}` : name),
  };
}

export const log = createLogger('falcon');

let attached = false;

/**
 * Route the existing console.* calls (accounts, history, web) into the same ring
 * buffer so the panel shows one timeline. Terminal output stays English.
 */
export function attachConsole() {
  if (attached) return;
  attached = true;
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level].bind(console);
    const mapped = level === 'log' || level === 'debug' ? 'info' : level;
    console[level] = (...args) => {
      if (emitting) {
        original(...args);
        return;
      }
      const text = args
        .map((a) => (typeof a === 'string' ? toEnglish(a) : fmt(a)))
        .join(' ')
        .replace(/\s+$/, '');
      // ضوضاء نود الداخلية مش مفيدة في اللوحة
      if (/^(ExperimentalWarning|DeprecationWarning)|^\(node:\d+\)|^Use `node --trace-warnings/.test(text)) {
        original(...args);
        return;
      }
      record({ ts: Date.now(), level: mapped, scope: 'console', text });
      original(...args.map((a) => (typeof a === 'string' ? toEnglish(a) : a)));
    };
  }
}

/** Newest-last slice of the ring buffer, optionally filtered by level. */
export function tail(limit = 200, minLevel = 'debug') {
  const floor = LEVELS[String(minLevel).toLowerCase()] || 0;
  return buffer.filter((e) => LEVELS[e.level] >= floor).slice(-Math.max(1, Math.min(MAX_BUFFER, limit)));
}

export function onLog(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
