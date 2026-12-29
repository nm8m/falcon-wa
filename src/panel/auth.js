// Falcon v2 — حماية اللوحة: توكن اختياري + فحص المصدر (CSRF) + حد للطلبات.
import crypto from 'node:crypto';
import { WEB_TOKEN } from '../config.js';

const COOKIE = 'falcon_token';
const WINDOW_MS = 60 * 1000;
const MAX_WRITES_PER_WINDOW = 60;
const buckets = new Map();

export function tokenRequired() {
  return Boolean(WEB_TOKEN);
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function checkToken(value) {
  if (!WEB_TOKEN) return true;
  return Boolean(value) && safeEqual(value, WEB_TOKEN);
}

export function isAuthorized(req) {
  if (!WEB_TOKEN) return true;
  if (checkToken(readCookie(req, COOKIE))) return true;
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ') && checkToken(header.slice(7).trim())) return true;
  return false;
}

export function authCookie() {
  return `${COOKIE}=${encodeURIComponent(WEB_TOKEN)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800`;
}

/** الطلبات اللي بتغيّر حاجة لازم تيجي من نفس الصفحة (منع CSRF). */
export function sameOrigin(req) {
  const origin = req.headers.origin || req.headers.referer;
  if (!origin) return true; // curl و التطبيقات المحلية مش بتبعت Origin
  try {
    const host = req.headers.host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function rateLimited(req) {
  const key = req.socket?.remoteAddress || 'local';
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  buckets.set(key, hits);
  return hits.length > MAX_WRITES_PER_WINDOW;
}

export function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'");
}
