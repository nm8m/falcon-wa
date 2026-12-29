// Falcon v2 — لوحة التحكم: سيرفر HTTP صغير بدون اعتماديات + API + بث مباشر (SSE).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ROOT_DIR, VERSION, WEB_TOKEN } from '../src/config.js';
import { runtime } from '../src/runtime.js';
import { commands } from '../src/commands/index.js';
import { BOT_EMOJI, BOT_NAME } from '../src/branding.js';
import { checkRoot } from '../src/root-status.js';
import { commandMeta, getLanguage, localizeText, setLanguage } from '../src/i18n.js';
import { tail, onLog, createLogger } from '../src/core/logger.js';
import { onEvent } from '../src/core/events.js';
import { listJobs, removeJob } from '../src/scheduler.js';
import QRCode from 'qrcode';
import { publish } from '../src/core/events.js';
import { listCountdowns } from '../src/countdown.js';
import { fieldsFor, composeCommandText } from '../src/panel/command-schema.js';
import { getAutoReply, updateAutoReply, stats as autoStats } from '../src/autoreply.js';
import { authCookie, isAuthorized, rateLimited, sameOrigin, securityHeaders, tokenRequired, checkToken } from '../src/panel/auth.js';

const log = createLogger('web');
const PUBLIC_DIR = path.join(ROOT_DIR, 'web', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error(getLanguage() === 'en' ? 'Payload too large' : 'البيانات كبيرة'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error(getLanguage() === 'en' ? 'Invalid JSON' : 'JSON غير صالح'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function publicStatus(manager) {
  const accounts = manager.list().map((a) => ({ ...a, error: a.error ? localizeText(a.error) : a.error }));
  const isEn = getLanguage() === 'en';
  const botName = isEn ? 'Falcon' : BOT_NAME;
  return {
    bot: {
      name: botName,
      emoji: BOT_EMOJI,
      title: `${BOT_EMOJI} ${botName}`,
      version: VERSION,
      uptimeMs: Date.now() - runtime.startedAt,
      startedAt: runtime.startedAt,
      platform: `${os.type()} ${os.arch()}`,
      node: process.version,
      host: os.hostname(),
    },
    accounts,
    stats: {
      total: accounts.length,
      connected: accounts.filter((a) => a.status === 'connected').length,
      pairing: accounts.filter((a) => a.status === 'pairing').length,
      messagesSeen: runtime.messagesSeen,
      commandsRun: runtime.commandsRun,
      reconnectCount: runtime.reconnectCount,
      lastMessageAt: runtime.lastMessageAt,
      lastCommandAt: runtime.lastCommandAt,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      jobs: listJobs().length,
      countdowns: listCountdowns().length,
      autoreply: autoStats(),
    },
    language: getLanguage(),
    authRequired: tokenRequired(),
    now: Date.now(),
  };
}

function commandCatalog() {
  return commands.map((c) => {
    const meta = commandMeta(c);
    return {
      name: meta.name,
      key: c.name,
      aliases: c.aliases || [],
      category: c.category || 'tool',
      description: meta.description,
      usage: c.usage || '',
      allowRawArg: Boolean(c.allowRawArg),
      fields: fieldsFor(c),
    };
  });
}

/** الأوامر المسموح تشغيلها من اللوحة (نفس مسار الشات). */
function findCommand(nameOrAlias) {
  const key = String(nameOrAlias || '').trim();
  if (!key) return null;
  return commands.find((c) => c.name === key || (c.aliases || []).includes(key)) || null;
}

function sseHandler(req, res, manager) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const send = (event, data) => {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      /* client gone */
    }
  };
  send('status', publicStatus(manager));
  for (const entry of tail(80)) send('log', entry);

  const offLog = onLog((entry) => send('log', entry));
  const offEvent = onEvent((event) => {
    send('event', event);
    if (event.kind !== 'log') send('status', publicStatus(manager));
  });
  const tick = setInterval(() => send('status', publicStatus(manager)), 5000);
  if (tick.unref) tick.unref();

  const close = () => {
    clearInterval(tick);
    offLog();
    offEvent();
    try { res.end(); } catch {}
  };
  req.on('close', close);
  req.on('error', close);
}

async function handleApi(req, res, manager, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  const method = req.method || 'GET';

  // تسجيل الدخول بالتوكن (لو WA_WEB_TOKEN متظبط)
  if (method === 'POST' && url.pathname === '/api/login') {
    const body = await readBody(req);
    if (!checkToken(body.token)) return json(res, 401, { error: 'توكن غلط' });
    res.setHeader('Set-Cookie', authCookie());
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && url.pathname === '/api/logout') {
    res.setHeader('Set-Cookie', 'falcon_token=; Path=/; Max-Age=0');
    return json(res, 200, { ok: true });
  }

  if (!isAuthorized(req)) return json(res, 401, { error: 'auth_required' });

  if (method === 'GET' && url.pathname === '/api/status') return json(res, 200, publicStatus(manager));
  if (method === 'GET' && url.pathname === '/api/events') return sseHandler(req, res, manager);
  if (method === 'GET' && url.pathname === '/api/logs') {
    const limit = Number(url.searchParams.get('limit') || 200);
    const level = url.searchParams.get('level') || 'debug';
    return json(res, 200, { logs: tail(limit, level) });
  }
  if (method === 'GET' && url.pathname === '/api/commands') return json(res, 200, { commands: commandCatalog() });
  if (method === 'POST' && url.pathname === '/api/commands/run') {
    const body = await readBody(req);
    const dryRun = Boolean(body.dryRun);
    const chatJid = String(body.chatJid || '').trim() || null;
    let text = '';

    if (body.command) {
      const def = findCommand(body.command);
      if (!def) return json(res, 400, { error: getLanguage() === 'en' ? 'Unknown command' : 'أمر غير معروف' });
      text = composeCommandText(def, body.values || {});
      if (!text) return json(res, 400, { error: getLanguage() === 'en' ? 'Nothing to run' : 'مفيش حاجة تتنفذ' });
      if (body.followUp) text += ' ';
    } else {
      text = String(body.text || '').trim();
      if (!text) return json(res, 400, { error: getLanguage() === 'en' ? 'Nothing to send' : 'مفيش نص يتبعت' });
    }

    try {
      const result = await manager.runPanelMessage({ accountId: body.accountId, chatJid, text, dryRun });
      if (!dryRun) publish('panel', { action: 'ran', command: body.command || 'text' });
      return json(res, 200, { ok: true, ran: text, ...result });
    } catch (err) {
      return json(res, err.statusCode || 500, { ok: false, error: err.message });
    }
  }
  if (method === 'POST' && url.pathname === '/api/commands/text') {
    // إرسال نص حر في نفس الشات (لتكميل خطوات الأوامر التفاعلية زي «ارسال»)
    const body = await readBody(req);
    try {
      const result = await manager.runPanelMessage({
        accountId: body.accountId,
        chatJid: String(body.chatJid || '').trim() || null,
        text: String(body.text || ''),
        dryRun: Boolean(body.dryRun),
      });
      return json(res, 200, { ok: true, ...result });
    } catch (err) {
      return json(res, err.statusCode || 500, { ok: false, error: err.message });
    }
  }
  if (method === 'GET' && url.pathname === '/api/root') {
    const root = await checkRoot({ fresh: url.searchParams.get('fresh') === '1' });
    return json(res, 200, { root });
  }
  if (method === 'GET' && url.pathname === '/api/settings/language') return json(res, 200, { language: getLanguage() });
  if (method === 'POST' && url.pathname === '/api/settings/language') {
    const body = await readBody(req);
    return json(res, 200, { language: setLanguage(body.language) });
  }
  if (method === 'GET' && url.pathname === '/api/accounts') return json(res, 200, { accounts: manager.list() });
  if (method === 'POST' && url.pathname === '/api/accounts') {
    const body = await readBody(req);
    const account = await manager.addAccount({ phone: body.phone, accountMode: body.accountMode, label: body.label });
    publish('accounts', { action: 'added', id: account?.id });
    return json(res, 201, { account });
  }
  if (method === 'DELETE' && url.pathname === '/api/accounts') {
    const count = await manager.removeAll();
    publish('accounts', { action: 'removed-all' });
    return json(res, 200, { removed: count });
  }
  if (method === 'GET' && url.pathname === '/api/jobs') {
    const jobs = listJobs().map((j) => ({
      id: j.id,
      accountId: j.accountId,
      chatJid: j.chatJid,
      text: j.text,
      repeat: j.repeat,
      nextRun: j.nextRun,
      runs: j.runs,
      enabled: j.enabled,
      lastError: j.lastError || null,
    }));
    return json(res, 200, { jobs });
  }
  if (method === 'DELETE' && parts[0] === 'api' && parts[1] === 'jobs' && parts[2]) {
    const removed = removeJob(decodeURIComponent(parts[2]));
    return json(res, removed ? 200 : 404, { removed });
  }
  if (method === 'GET' && url.pathname === '/api/countdowns') {
    return json(res, 200, { countdowns: listCountdowns() });
  }
  if (method === 'GET' && url.pathname === '/api/autoreply') return json(res, 200, { autoreply: getAutoReply(), stats: autoStats() });
  if (method === 'POST' && url.pathname === '/api/autoreply') {
    const body = await readBody(req);
    const patch = {};
    for (const key of ['enabled', 'text', 'cooldownMs', 'maxPerHour', 'groups', 'skip', 'hours']) {
      if (key in body) patch[key] = body[key];
    }
    return json(res, 200, { autoreply: updateAutoReply(patch) });
  }

  if (parts[0] === 'api' && parts[1] === 'accounts' && parts[2]) {
    const id = decodeURIComponent(parts[2]);
    const account = manager.getPublic(id);
    if (!account) return json(res, 404, { error: getLanguage() === 'en' ? 'Account not found' : 'الحساب مش موجود' });
    if (method === 'GET' && parts.length === 3) return json(res, 200, { account });
    if (method === 'DELETE' && parts.length === 3) {
      await manager.removeAccount(id);
      publish('accounts', { action: 'removed', id });
      return json(res, 200, { removed: true });
    }
    if (method === 'GET' && parts[3] === 'qr') {
      const internal = manager.accounts.get(id);
      const value = internal?.lastQr;
      if (!value) return json(res, 404, { error: getLanguage() === 'en' ? 'No QR right now — request a code first.' : 'مفيش QR دلوقتي — اطلب كود الأول.' });
      const svg = await QRCode.toString(value, { type: 'svg', margin: 1, width: 280 });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(svg);
      return;
    }

    if (method === 'POST' && parts[3] === 'code') {
      try {
        const result = await manager.requestCode(id, { manual: true });
        publish('accounts', { action: 'code', id });
        return json(res, 200, { ...result, account: manager.getPublic(id) });
      } catch (err) {
        return json(res, err.statusCode || 500, { error: err.message, account: manager.getPublic(id) });
      }
    }
    if (method === 'POST' && parts[3] === 'mode') {
      try {
        const body = await readBody(req);
        return json(res, 200, { account: await manager.setAccountMode(id, body.accountMode) });
      } catch (err) {
        return json(res, err.statusCode || 500, { error: err.message });
      }
    }
    if (method === 'POST' && parts[3] === 'reconnect') {
      const internal = manager.accounts.get(id);
      if (internal?.status === 'logged_out') {
        return json(res, 409, {
          error: getLanguage() === 'en'
            ? 'Session was removed from WhatsApp — unlink and add the number again.'
            : 'الجلسة اتشالت من واتساب — افك الربط وأضف الرقم من جديد.',
        });
      }
      void manager.startAccount(id);
      publish('accounts', { action: 'reconnect', id });
      return json(res, 200, { account: manager.getPublic(id) });
    }
  }

  return json(res, 404, { error: getLanguage() === 'en' ? 'Not found' : 'المسار غير موجود' });
}

function serveStatic(req, res, url) {
  const rel = decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, ''));
  const filePath = path.resolve(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA fallback: أي مسار مش ملف بيرجع index.html
      if (!path.extname(rel)) {
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
        fs.createReadStream(path.join(PUBLIC_DIR, 'index.html')).pipe(res);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) out.push(item.address);
    }
  }
  return out;
}

export async function startWebServer({ manager, host, port } = {}) {
  const wantedHost = host || process.env.WA_WEB_HOST || '127.0.0.1';
  let wantedPort = Number(port || process.env.WA_WEB_PORT || 3000);
  if (!Number.isFinite(wantedPort) || wantedPort < 1) wantedPort = 3000;

  if (wantedHost === '0.0.0.0' && !WEB_TOKEN) {
    log.warn('the panel is open to the network without WA_WEB_TOKEN — anyone on this network can control the accounts');
  }

  const server = http.createServer((req, res) => {
    securityHeaders(res);
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const writes = req.method !== 'GET' && req.method !== 'HEAD';
      if (writes && !sameOrigin(req)) return json(res, 403, { error: 'cross-origin request blocked' });
      if (writes && rateLimited(req)) return json(res, 429, { error: 'too many requests' });
      handleApi(req, res, manager, url).catch((err) => {
        log.error('api error:', err?.message || err);
        if (!res.headersSent) json(res, err.statusCode || 500, { error: err?.message || String(err) });
        else res.end();
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method not allowed');
      return;
    }
    serveStatic(req, res, url);
  });

  let actualPort = wantedPort;
  for (let attempt = 0; attempt < 15; attempt++) {
    try {
      await new Promise((resolve, reject) => {
        const onError = (err) => {
          server.removeListener('listening', onListening);
          reject(err);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(actualPort, wantedHost);
      });
      break;
    } catch (err) {
      if (err.code === 'EADDRINUSE') {
        actualPort += 1;
        continue;
      }
      throw err;
    }
  }

  log.info(`Dashboard: http://localhost:${actualPort}`);
  if (wantedHost === '0.0.0.0') {
    for (const ip of lanAddresses()) log.info(`Network: http://${ip}:${actualPort}`);
  } else {
    log.info('To open from another device: WA_WEB_HOST=0.0.0.0');
  }
  return { server, port: actualPort, host: wantedHost };
}
