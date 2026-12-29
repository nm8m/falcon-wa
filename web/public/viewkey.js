// Falcon v2 — بصمة بسيطة لكل صفحة. لو البصمة ما اتغيرتش، مفيش داعي نعيد رسم الصفحة.
export function viewKey(view, { status, jobs, autoreply, commands, lang } = {}) {
  const accounts = status?.accounts || [];
  switch (view) {
    case 'numbers':
      return `n:${lang}:` + accounts.map((a) => [a.id, a.status, a.code, a.error, a.accountMode, a.label].join('~')).join('|');
    case 'schedules':
      return `j:${lang}:` + (jobs || []).map((j) => [j.id, j.nextRun, j.runs, j.repeat].join('~')).join('|');
    case 'settings':
      return `s:${lang}:` + JSON.stringify([autoreply, (commands || []).length, status?.authRequired]);
    case 'logs':
      return `l:${lang}:`;
    case 'dashboard':
    default:
      return `d:${lang}:` + JSON.stringify([status?.stats, status?.bot?.uptimeMs ? Math.floor(status.bot.uptimeMs / 60000) : 0]);
  }
}
