// Falcon v2 — أمر «احصائيات»: صورة سريعة عن الأداة والحسابات والرسائل.
import os from 'node:os';
import { runtime } from '../runtime.js';
import { listJobs } from '../scheduler.js';
import { stats as autoStats } from '../autoreply.js';
import { tr } from '../i18n.js';

function human(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

export default {
  name: 'stats',
  aliases: ['احصائيات', 'إحصائيات', 'stats', 'stat'],
  category: 'tool',
  description: 'إحصائيات سريعة: مدة التشغيل، الحسابات، الرسائل، الأوامر، والجدولة.',
  usage: 'احصائيات',
  async run(ctx) {
    const { send, msg, accountId } = ctx;
    const jobs = listJobs({ accountId });
    const mem = process.memoryUsage();
    const lines = [
      `🦅 ${tr('إحصائيات فالكون', 'Falcon stats')}`,
      `⏱ ${tr('شغال من', 'Uptime')}: ${human(Date.now() - runtime.startedAt)}`,
      `👤 ${tr('الحسابات', 'Accounts')}: ${runtime.accountsConnected}/${runtime.accountsTotal} ${tr('متصل', 'connected')}`,
      `💬 ${tr('رسائل', 'Messages')}: ${runtime.messagesSeen} · ${tr('أوامر', 'commands')}: ${runtime.commandsRun}`,
      `🔁 ${tr('إعادة اتصال', 'Reconnects')}: ${runtime.reconnectCount}`,
      `📅 ${tr('رسائل مجدولة', 'Scheduled')}: ${jobs.length}`,
      `🤖 ${tr('رد تلقائي', 'Auto-reply')}: ${autoStats().enabled ? tr('شغال', 'on') : tr('مقفول', 'off')}`,
      `🧠 ${tr('ذاكرة', 'Memory')}: ${Math.round(mem.rss / 1048576)} MB · ${tr('تحميل', 'load')}: ${os.loadavg()[0].toFixed(2)}`,
      `⚙️ Node ${process.version}`,
    ];
    await send({ text: lines.join('\n') }, { quoted: msg });
  },
};
