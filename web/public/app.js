// Falcon v2 — لوحة التحكم (SPA صغيرة بدون أي مكتبات خارجية).
import { applyStatic, getLang, onLang, setLang, t } from './i18n.js';
import { hydrateIcons, icon } from './icons.js';

const state = {
  status: null,
  jobs: [],
  logs: [],
  autoreply: null,
  commands: [],
  root: null,
  view: 'dashboard',
  level: 'debug',
};

const view = document.getElementById('view');
const pageTitle = document.getElementById('pageTitle');
const pageSub = document.getElementById('pageSub');
const gate = document.getElementById('gate');

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(text, bad = false) {
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : '');
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (res.status === 401) {
    showGate();
    throw new Error('auth');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function human(ms) {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

function when(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function chatLabel(jid) {
  const raw = String(jid || '');
  if (raw.endsWith('@g.us')) return 'group:' + raw.split('@')[0].slice(0, 12) + '…';
  const digits = raw.split('@')[0].replace(/\D/g, '');
  return digits ? '+' + digits : raw;
}

function statusBadge(status) {
  const map = {
    connected: ['ok', t('common.connected')],
    pairing: ['wait', t('common.pairing')],
    starting: ['wait', '…'],
    connecting: ['wait', '…'],
    disconnected: ['bad', t('common.disconnected')],
    logged_out: ['bad', 'logged out'],
    error: ['bad', t('common.error')],
  };
  const [cls, label] = map[status] || ['', status || '—'];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

/* ── الحالة والاتصال ─────────────────────────────────────────── */

function paintConn() {
  const s = state.status?.stats;
  const dot = document.getElementById('connDot');
  const text = document.getElementById('connText');
  if (!s) return;
  const ok = s.connected > 0;
  dot.className = 'dot ' + (ok ? 'on' : 'off');
  text.textContent = `${s.connected}/${s.total}`;
}

function pushLog(entry) {
  state.logs.push(entry);
  if (state.logs.length > 600) state.logs.splice(0, state.logs.length - 600);
  if (state.view === 'logs') appendLogLine(entry);
  else if (state.view === 'dashboard') renderActivity();
}

function appendLogLine(entry) {
  const host = document.getElementById('logList');
  if (!host) return;
  if (state.level !== 'debug' && entry.level !== state.level && entry.level !== 'error') return;
  const nearBottom = host.scrollHeight - host.scrollTop - host.clientHeight < 80;
  host.insertAdjacentHTML('beforeend', logLine(entry));
  while (host.children.length > 600) host.removeChild(host.firstChild);
  if (nearBottom) host.scrollTop = host.scrollHeight;
}

function logLine(entry) {
  const time = new Date(entry.ts).toLocaleTimeString('en-GB', { hour12: false });
  return `<div class="log-line"><span class="log-time">${time}</span><span class="log-lvl ${esc(entry.level)}">${esc(
    entry.level.toUpperCase()
  )}</span><span>${esc(entry.text)}</span></div>`;
}

/* ── الصفحات ─────────────────────────────────────────────────── */

function renderDashboard() {
  const s = state.status;
  if (!s) return '<div class="empty">' + t('common.loading') + '</div>';
  const st = s.stats;
  const cards = [
    ['stat.connected', `${st.connected}/${st.total}`, 'users'],
    ['stat.messages', st.messagesSeen, 'message'],
    ['stat.commands', st.commandsRun, 'command'],
    ['stat.jobs', st.jobs, 'calendar'],
  ]
    .map(
      ([label, value, glyph]) => `<div class="card">
        <div class="row"><span class="label">${t(label)}</span><span class="stat-ico">${icon(glyph)}</span></div>
        <div class="value">${esc(value)}</div>
      </div>`
    )
    .join('');

  const rootLine = state.root
    ? state.root.available
      ? `<span class="badge ok">${t('dash.rootOn')}</span>`
      : `<span class="badge bad">${t('dash.rootOff')}</span>`
    : `<span class="badge">—</span>`;

  return `
    <div class="grid">${cards}</div>
    <div class="grid two">
      <div class="card">
        <h2>${icon('spark')} ${t('dash.quick')}</h2>
        <ol class="stack" style="padding-inline-start:18px;margin:0">
          <li>${t('dash.quick1')}</li>
          <li>${t('dash.quick2')}</li>
          <li>${t('dash.quick3')}</li>
        </ol>
        <div class="wrap" style="margin-top:14px">
          <button class="primary" data-action="goto" data-view="numbers">${t('nav.numbers')}</button>
          <span class="muted">${esc(s.bot.platform)} · Node ${esc(s.bot.node)}</span>
        </div>
      </div>
      <div class="card">
        <h2>${icon('cpu')} ${t('stat.uptime')} · ${t('stat.memory')}</h2>
        <div class="row"><span class="muted">${t('stat.uptime')}</span><strong>${human(s.bot.uptimeMs)}</strong></div>
        <div class="row"><span class="muted">${t('stat.memory')}</span><strong>${st.memoryMb} MB</strong></div>
        <div class="row"><span class="muted">${t('dash.root')}</span>${rootLine}</div>
        <div class="wrap" style="margin-top:12px">
          <button class="ghost small" data-action="check-root">${t('dash.checkRoot')}</button>
        </div>
      </div>
    </div>
    <div class="card">
      <h2>${icon('clock')} ${t('dash.activity')}</h2>
      <div class="list" id="activity"></div>
    </div>`;
}

function renderActivity() {
  const host = document.getElementById('activity');
  if (!host) return;
  const recent = state.logs.slice(-12).reverse();
  host.innerHTML = recent.length
    ? recent
        .map(
          (e) =>
            `<div class="list-item"><span class="muted">${when(e.ts)}</span><span style="flex:1">${esc(
              e.text.slice(0, 160)
            )}</span>${statusBadgeLevel(e.level)}</div>`
        )
        .join('')
    : `<div class="empty">${t('common.loading')}</div>`;
}

function statusBadgeLevel(level) {
  const cls = level === 'error' ? 'bad' : level === 'warn' ? 'wait' : '';
  return `<span class="badge ${cls}">${esc(level)}</span>`;
}

function renderNumbers() {
  const accounts = state.status?.accounts || [];
  const list = accounts.length
    ? accounts
        .map(
          (a) => `
      <div class="card">
        <div class="row">
          <div class="wrap">
            <strong>${a.phone ? '+' + esc(a.phone) : esc(a.id)}</strong>
            ${statusBadge(a.status)}
            ${a.label ? `<span class="badge">${esc(a.label)}</span>` : ''}
            <span class="badge">${esc(a.resolvedMode || a.accountMode || 'auto')}</span>
          </div>
          <div class="wrap">
            <button class="small" data-action="reconnect" data-id="${esc(a.id)}">${t('numbers.reconnect')}</button>
            <button class="small danger" data-action="unlink" data-id="${esc(a.id)}">${t('numbers.unlink')}</button>
          </div>
        </div>
        ${a.error ? `<p class="muted" style="margin-top:8px;color:var(--danger)">${esc(a.error)}</p>` : ''}
        <div class="row" style="margin-top:12px">
          <div class="wrap">
            ${a.code ? `<span class="code">${esc(a.code)}</span><button class="small" data-action="copy" data-code="${esc(a.code)}">${t('numbers.copy')}</button>` : ''}
            ${a.code ? '' : `<span class="muted">${t('numbers.codeHint')}</span>`}
          </div>
          <button class="primary small" data-action="code" data-id="${esc(a.id)}">${a.code ? t('numbers.newCode') : t('numbers.code')}</button>
        </div>
      </div>`
        )
        .join('')
    : `<div class="card empty">${t('numbers.empty')}</div>`;

  return `
    <div class="card">
      <h2>${icon('plus')} ${t('numbers.add')}</h2>
      <div class="grid two">
        <label class="field">${t('numbers.phone')}
          <input id="newPhone" inputmode="tel" placeholder="${t('numbers.phoneHint')}" />
        </label>
        <label class="field">${t('numbers.mode')}
          <select id="newMode">
            <option value="auto">${t('numbers.modeAuto')}</option>
            <option value="personal">${t('numbers.modePersonal')}</option>
            <option value="smb">${t('numbers.modeBusiness')}</option>
          </select>
        </label>
        <label class="field">${t('numbers.label')}
          <input id="newLabel" placeholder="—" />
        </label>
      </div>
      <div class="wrap" style="margin-top:14px">
        <button class="primary" data-action="add">${t('numbers.link')}</button>
        ${accounts.length ? `<button class="danger" data-action="unlink-all">${t('numbers.unlinkAll')}</button>` : ''}
      </div>
    </div>
    ${list}`;
}

function renderSchedules() {
  if (!state.jobs.length) return `<div class="card empty">${t('sched.empty')}</div>`;
  const repeatLabel = (job) =>
    job.repeat === 'daily' ? t('sched.daily')
    : job.repeat === 'weekly' ? t('sched.weekly')
    : job.repeat === 'interval' ? t('sched.interval')
    : t('sched.once');
  return `<div class="card">
    <h2>${icon('calendar')} ${t('nav.schedules')} (${state.jobs.length})</h2>
    <div class="list">
      ${state.jobs
        .map(
          (job) => `<div class="list-item">
            <div style="flex:1;min-width:0">
              <div class="wrap">
                <strong>${when(job.nextRun)}</strong>
                <span class="badge">${esc(repeatLabel(job))}</span>
                <span class="badge">${job.chatJid.endsWith('@g.us') ? icon('group') + ' ' : ''}${esc(chatLabel(job.chatJid).replace('group:', ''))}</span>
              </div>
              <div class="muted" style="margin-top:4px">${esc(job.text.slice(0, 140))}</div>
            </div>
            <button class="small danger" data-action="job-delete" data-id="${esc(job.id)}">${t('sched.delete')}</button>
          </div>`
        )
        .join('')}
    </div>
  </div>`;
}

function renderLogs() {
  const levels = ['debug', 'info', 'warn', 'error'];
  return `<div class="card">
    <div class="row">
      <h2>${icon('logs')} ${t('nav.logs')}</h2>
      <div class="wrap">
        <select id="logLevel" style="width:auto">
          ${levels
            .map((l) => `<option value="${l}" ${state.level === l ? 'selected' : ''}>${l === 'debug' ? t('logs.all') : l}</option>`)
            .join('')}
        </select>
        <button class="ghost small" data-action="clear-logs">${t('logs.clear')}</button>
      </div>
    </div>
    <div class="logs" id="logList">${state.logs
      .filter((e) => state.level === 'debug' || e.level === state.level || e.level === 'error')
      .slice(-300)
      .map(logLine)
      .join('')}</div>
  </div>`;
}

function renderSettings() {
  const ar = state.autoreply || { enabled: false, text: '', cooldownMs: 1800000, groups: false, hours: { enabled: false, start: '22:00', end: '07:00' } };
  const sec = state.status?.authRequired;
  const commands = state.commands
    .map(
      (c) => `<div class="list-item">
        <div><strong>${esc(c.name)}</strong> <span class="muted">${esc((c.aliases || []).slice(0, 3).join(' / '))}</span></div>
        <span class="muted" style="max-width:60%">${esc(c.description || '')}</span>
      </div>`
    )
    .join('');
  return `
    <div class="grid two">
      <div class="card">
        <h2>${icon('globe')} ${t('settings.language')}</h2>
        <div class="wrap">
          <button class="${getLang() === 'ar' ? 'primary' : ''}" data-action="lang" data-lang="ar">العربية</button>
          <button class="${getLang() === 'en' ? 'primary' : ''}" data-action="lang" data-lang="en">English</button>
        </div>
      </div>
      <div class="card">
        <h2>${icon('lock')} ${t('settings.security')}</h2>
        <p class="muted">${sec ? t('settings.securityOn') : t('settings.securityOff')}</p>
      </div>
    </div>
    <div class="card">
      <h2>${icon('bot')} ${t('settings.autoreply')}</h2>
      <div class="stack">
        <label class="switch"><input type="checkbox" id="arEnabled" ${ar.enabled ? 'checked' : ''} style="width:auto" /> ${t('settings.arEnabled')}</label>
        <label class="field">${t('settings.arText')}
          <textarea id="arText">${esc(ar.text)}</textarea>
        </label>
        <div class="grid two">
          <label class="field">${t('settings.arCooldown')}
            <input type="number" id="arCooldown" min="1" value="${Math.round((ar.cooldownMs || 1800000) / 60000)}" />
          </label>
          <label class="switch" style="align-self:end"><input type="checkbox" id="arGroups" ${ar.groups ? 'checked' : ''} style="width:auto" /> ${t('settings.arGroups')}</label>
          <label class="switch"><input type="checkbox" id="arHours" ${ar.hours?.enabled ? 'checked' : ''} style="width:auto" /> ${t('settings.arHours')}</label>
          <div class="wrap">
            <label class="field" style="flex:1">${t('settings.arFrom')}<input id="arStart" value="${esc(ar.hours?.start || '22:00')}" /></label>
            <label class="field" style="flex:1">${t('settings.arTo')}<input id="arEnd" value="${esc(ar.hours?.end || '07:00')}" /></label>
          </div>
        </div>
        <div><button class="primary" data-action="save-autoreply">${t('settings.save')}</button></div>
      </div>
    </div>
    <div class="card">
      <h2>${icon('command')} ${t('settings.commands')} (${state.commands.length})</h2>
      <div class="list">${commands}</div>
    </div>`;
}

const VIEWS = {
  dashboard: renderDashboard,
  numbers: renderNumbers,
  schedules: renderSchedules,
  logs: renderLogs,
  settings: renderSettings,
};

function render() {
  const active = document.activeElement;
  const focusId = active && active.id ? active.id : null;
  const selStart = active && 'selectionStart' in active ? active.selectionStart : null;

  pageTitle.textContent = t(`nav.${state.view}`);
  pageSub.textContent = t(`sub.${state.view}`);
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.view === state.view));
  view.innerHTML = VIEWS[state.view]();
  if (state.view === 'dashboard') renderActivity();

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus();
      if (selStart !== null && 'setSelectionRange' in el) {
        try { el.setSelectionRange(selStart, selStart); } catch {}
      }
    }
  }
  paintConn();
  hydrateIcons(view);
}

/* ── الأفعال ─────────────────────────────────────────────────── */

async function refreshJobs() {
  try {
    const data = await api('/api/jobs');
    state.jobs = data.jobs || [];
    if (state.view === 'schedules') render();
  } catch {}
}

async function refreshAutoreply() {
  try {
    const data = await api('/api/autoreply');
    state.autoreply = data.autoreply;
    if (state.view === 'settings') render();
  } catch {}
}

async function act(action, el) {
  const id = el?.dataset?.id;
  try {
    if (action === 'goto') {
      location.hash = `#/${el.dataset.view}`;
      return;
    }
    if (action === 'copy') {
      await navigator.clipboard.writeText(el.dataset.code || '');
      toast(t('numbers.copied'));
      return;
    }
    if (action === 'add') {
      const phone = document.getElementById('newPhone').value.trim();
      if (!phone) return;
      await api('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          accountMode: document.getElementById('newMode').value,
          label: document.getElementById('newLabel').value.trim() || undefined,
        }),
      });
      document.getElementById('newPhone').value = '';
      toast(t('toast.added'));
      return;
    }
    if (action === 'code') {
      el.disabled = true;
      await api(`/api/accounts/${encodeURIComponent(id)}/code`, { method: 'POST' });
      return;
    }
    if (action === 'reconnect') {
      await api(`/api/accounts/${encodeURIComponent(id)}/reconnect`, { method: 'POST' });
      return;
    }
    if (action === 'unlink') {
      await api(`/api/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast(t('toast.removed'));
      return;
    }
    if (action === 'unlink-all') {
      await api('/api/accounts', { method: 'DELETE' });
      toast(t('toast.removed'));
      return;
    }
    if (action === 'job-delete') {
      await api(`/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast(t('toast.jobRemoved'));
      await refreshJobs();
      return;
    }
    if (action === 'clear-logs') {
      state.logs = [];
      render();
      return;
    }
    if (action === 'lang') {
      setLang(el.dataset.lang);
      render();
      return;
    }
    if (action === 'check-root') {
      el.disabled = true;
      const data = await api('/api/root?fresh=1');
      state.root = data.root;
      toast(t('toast.root'));
      render();
      return;
    }
    if (action === 'save-autoreply') {
      await api('/api/autoreply', {
        method: 'POST',
        body: JSON.stringify({
          enabled: document.getElementById('arEnabled').checked,
          text: document.getElementById('arText').value,
          cooldownMs: Number(document.getElementById('arCooldown').value || 30) * 60000,
          groups: document.getElementById('arGroups').checked,
          hours: {
            enabled: document.getElementById('arHours').checked,
            start: document.getElementById('arStart').value || '22:00',
            end: document.getElementById('arEnd').value || '07:00',
          },
        }),
      });
      toast(t('settings.saved'));
      return;
    }
  } catch (err) {
    if (err.message !== 'auth') toast(`${t('common.failed')}: ${err.message}`, true);
  }
}

/* ── التهيئة ─────────────────────────────────────────────────── */

function showGate() {
  gate.hidden = false;
  document.getElementById('app').hidden = true;
  document.getElementById('gateToken').focus();
}

document.getElementById('gateForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const token = document.getElementById('gateToken').value;
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (res.ok) {
    gate.hidden = true;
    document.getElementById('app').hidden = false;
    await boot();
  } else {
    document.getElementById('gateError').textContent = t('gate.wrong');
  }
});

view.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  void act(el.dataset.action, el);
});

view.addEventListener('change', (event) => {
  if (event.target.id === 'logLevel') {
    state.level = event.target.value;
    render();
  }
});

document.getElementById('langToggle').addEventListener('click', () => {
  setLang(getLang() === 'ar' ? 'en' : 'ar');
  applyStatic();
  hydrateIcons(document);
  document.getElementById('langToggle').textContent = getLang() === 'ar' ? 'EN' : 'ع';
  render();
});

function route() {
  const hash = (location.hash || '#/dashboard').replace('#/', '');
  state.view = VIEWS[hash] ? hash : 'dashboard';
  render();
}

function connect() {
  const es = new EventSource('/api/events');
  es.addEventListener('status', (event) => {
    state.status = JSON.parse(event.data);
    if (state.status.authRequired === false && !gate.hidden) {
      gate.hidden = true;
      document.getElementById('app').hidden = false;
    }
    render();
  });
  es.addEventListener('log', (event) => pushLog(JSON.parse(event.data)));
  es.addEventListener('event', (event) => {
    const payload = JSON.parse(event.data);
    if (payload.kind === 'job' || payload.kind === 'jobs') void refreshJobs();
    if (payload.kind === 'autoreply') void refreshAutoreply();
  });
  es.onerror = () => {
    const dot = document.getElementById('connDot');
    if (dot) dot.className = 'dot off';
  };
}

async function boot() {
  document.getElementById('app').hidden = false;
  applyStatic();
  hydrateIcons(document);
  document.getElementById('langToggle').textContent = getLang() === 'ar' ? 'EN' : 'ع';
  document.documentElement.dir = getLang() === 'ar' ? 'rtl' : 'ltr';

  try {
    const data = await api('/api/status');
    state.status = data;
    document.getElementById('brandVersion').textContent = `v${data.bot.version}`;
  } catch (err) {
    if (err.message === 'auth') return;
  }
  const [logs, jobs, autoreply, commands] = await Promise.all([
    api('/api/logs?limit=200').catch(() => ({ logs: [] })),
    api('/api/jobs').catch(() => ({ jobs: [] })),
    api('/api/autoreply').catch(() => ({ autoreply: null })),
    api('/api/commands').catch(() => ({ commands: [] })),
  ]);
  state.logs = logs.logs || [];
  state.jobs = jobs.jobs || [];
  state.autoreply = autoreply.autoreply;
  state.commands = commands.commands || [];

  route();
  connect();
}

window.addEventListener('hashchange', route);
onLang(() => render());
void boot();
