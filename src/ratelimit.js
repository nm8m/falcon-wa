// Falcon v2 — حد الإرسال: مفيش مسار بيبعت من غير ما يعدّي من هنا.
// الهدف مش «حماية مضمونة» — مفيش حاجة كده — الهدف إن الرقم ما يتعرضش
// لنمط آلي واضح: سقف في الدقيقة والساعة واليوم، فرق بين الرسايل، وjitter.

export const DEFAULTS = {
  perMinute: Number(process.env.WA_RATE_PER_MINUTE || 20),
  perHour: Number(process.env.WA_RATE_PER_HOUR || 300),
  perDay: Number(process.env.WA_RATE_PER_DAY || 800),
  minGapMs: Number(process.env.WA_RATE_MIN_GAP_MS || 1500),
  jitterMs: Number(process.env.WA_RATE_JITTER_MS || 400),
  perChatGapMs: Number(process.env.WA_RATE_CHAT_GAP_MS || 1000),
  typing: String(process.env.WA_TYPING || '') === '1',
};

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export class RateLimitError extends Error {
  constructor(message, { retryAfterMs = 0, limits = null } = {}) {
    super(message);
    this.name = 'RateLimitError';
    this.code = 'RATE_LIMIT';
    this.statusCode = 429;
    this.retryAfterMs = retryAfterMs;
    this.limits = limits;
  }
}

function human(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} ثانية`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} دقيقة`;
  return `${Math.round(m / 60)} ساعة`;
}

export class RateLimiter {
  constructor(options = {}) {
    this.opts = { ...DEFAULTS, ...options };
    this.sent = []; // { ts, jid }
    this.nextAt = 0;
    this.chatNextAt = new Map();
    this.rejected = 0;
    this.lastReject = null;
  }

  prune(now = Date.now()) {
    const cutoff = now - DAY;
    if (this.sent.length > 2000) this.sent = this.sent.filter((e) => e.ts > cutoff);
    else {
      let i = 0;
      while (i < this.sent.length && this.sent[i].ts <= cutoff) i++;
      if (i) this.sent.splice(0, i);
    }
  }

  countSince(ms, now = Date.now()) {
    const from = now - ms;
    let n = 0;
    for (let i = this.sent.length - 1; i >= 0 && this.sent[i].ts > from; i--) n++;
    return n;
  }

  /** هل ممكن نبعت n رسايل للشات ده دلوقتي؟ */
  check(n = 1, jid = null, now = Date.now()) {
    this.prune(now);
    const { perMinute, perHour, perDay } = this.opts;
    const minute = this.countSince(MINUTE, now);
    const hour = this.countSince(HOUR, now);
    const day = this.countSince(DAY, now);

    const block = (reason, retryAfterMs) => ({
      ok: false,
      reason,
      retryAfterMs,
      limits: { perMinute, perHour, perDay, minute, hour, day },
    });

    if (day + n > perDay) return block(`وصلنا الحد اليومي (${perDay} رسالة). جرب بكرة أو ارفع WA_RATE_PER_DAY.`, DAY);
    if (hour + n > perHour) return block(`وصلنا حد الساعة (${perHour} رسالة). استنى شوية.`, HOUR);
    if (minute + n > perMinute) {
      const oldest = this.sent.find((e) => e.ts > now - MINUTE);
      const retry = oldest ? Math.max(1000, oldest.ts + MINUTE - now) : MINUTE;
      return block(`وصلنا حد الدقيقة (${perMinute} رسالة). استنى ${human(retry)}.`, retry);
    }
    const gapWait = Math.max(0, this.nextAt - now);
    if (gapWait > 0) return { ok: false, reason: 'بين الرسايل لازم فاصل زمني', retryAfterMs: gapWait, gapOnly: true, limits: { perMinute, perHour, perDay, minute, hour, day } };
    if (jid) {
      const chatWait = Math.max(0, (this.chatNextAt.get(jid) || 0) - now);
      if (chatWait > 0) return { ok: false, reason: 'الشات ده بيتبعت فيه بسرعة', retryAfterMs: chatWait, gapOnly: true, limits: null };
    }
    return { ok: true, limits: { perMinute, perHour, perDay, minute, hour, day } };
  }

  /** يسجل إرسال فعلي ويحدد الميعاد المسموح اللي بعده. */
  note(n = 1, jid = null, now = Date.now()) {
    for (let i = 0; i < n; i++) this.sent.push({ ts: now, jid });
    const jitter = Math.round((Math.random() * 2 - 1) * this.opts.jitterMs);
    this.nextAt = now + Math.max(0, this.opts.minGapMs + jitter);
    if (jid) this.chatNextAt.set(jid, now + this.opts.perChatGapMs + jitter);
    if (this.chatNextAt.size > 500) {
      for (const [key, at] of this.chatNextAt) if (at < now) this.chatNextAt.delete(key);
    }
  }

  /** بيرمي RateLimitError لو الطلب مش مسموح (للاستخدام قبل الإرسال). */
  assert(n = 1, jid = null, now = Date.now()) {
    const res = this.check(n, jid, now);
    if (res.ok) return res;
    this.rejected += 1;
    this.lastReject = { at: now, reason: res.reason, retryAfterMs: res.retryAfterMs };
    throw new RateLimitError(res.reason, { retryAfterMs: res.retryAfterMs, limits: res.limits });
  }

  /** بيستنى الفاصل الزمني البسيط (مش السقف) وبعدها يسمح. */
  async waitTurn(jid = null) {
    for (let i = 0; i < 40; i++) {
      const res = this.check(1, jid);
      if (res.ok) return res;
      if (!res.gapOnly) this.assert(1, jid); // هيرمي بالسبب الحقيقي
      await new Promise((r) => setTimeout(r, Math.min(2000, res.retryAfterMs)));
    }
    this.assert(1, jid);
    return null;
  }

  stats(now = Date.now()) {
    this.prune(now);
    return {
      perMinute: this.opts.perMinute,
      perHour: this.opts.perHour,
      perDay: this.opts.perDay,
      minGapMs: this.opts.minGapMs,
      minute: this.countSince(MINUTE, now),
      hour: this.countSince(HOUR, now),
      day: this.countSince(DAY, now),
      rejected: this.rejected,
      lastReject: this.lastReject,
    };
  }
}

export const limiter = new RateLimiter();

// التعديلات (العدّاد) بتحسب في سقف تاني: مش رسايل جديدة، لكنها بروتوكول برضو.
export const editLimiter = new RateLimiter({
  perMinute: Number(process.env.WA_EDIT_PER_MINUTE || 30),
  perHour: Number(process.env.WA_EDIT_PER_HOUR || 900),
  perDay: Number(process.env.WA_EDIT_PER_DAY || 3000),
  minGapMs: Number(process.env.WA_EDIT_MIN_GAP_MS || 800),
  jitterMs: 250,
  perChatGapMs: 600,
});
