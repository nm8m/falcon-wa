// Falcon v2 — أمر «جدولة»: رسالة تتبعت بعدين (مرة واحدة / كل يوم / كل أسبوع / كل مدة).
import { addJob, listJobs, removeJob, parseWhen, describeJob } from '../scheduler.js';
import { tr } from '../i18n.js';

function splitWhen(raw) {
  const tokens = String(raw || '').trim().split(/\s+/).filter(Boolean);
  for (let n = Math.min(4, tokens.length); n >= 1; n--) {
    const head = tokens.slice(0, n).join(' ');
    const parsed = parseWhen(head);
    if (parsed) return { parsed, text: tokens.slice(n).join(' ') };
  }
  return null;
}

export default {
  name: 'schedule',
  aliases: ['جدولة', 'تذكير', 'موعد', 'schedule', 'sched', 'remind'],
  category: 'messages',
  allowRawArg: true,
  description: 'جدول رسالة تتبعت بعدين: مرة واحدة، كل يوم، أو كل أسبوع.',
  usage: 'جدولة 10m نص الرسالة · جدولة بكرة 8:00 ... · جدولة كل يوم 7:00 ... · جدولة قائمة · جدولة حذف 1',
  async run(ctx) {
    const { send, msg, arg, chatJid, accountId } = ctx;
    const raw = String(arg || '').trim();
    const isEn = (await import('../i18n.js')).getLanguage() === 'en';

    if (!raw || /^(list|قائمة|الليستة|مواعيدي)$/i.test(raw)) {
      const jobs = listJobs({ accountId, chatJid });
      if (!jobs.length) {
        await send({ text: tr('مفيش رسائل مجدولة في الشات ده.\nمثال: .جدولة 10m جرب كده', 'No scheduled messages in this chat.\nExample: .schedule 10m test') }, { quoted: msg });
        return;
      }
      const lines = jobs.map((job, i) => `${i + 1}) ${describeJob(job)} — ${job.text.slice(0, 60)}${job.text.length > 60 ? '…' : ''}`);
      await send({ text: `${tr('📅 رسائل مجدولة', '📅 Scheduled messages')} (${jobs.length})\n${lines.join('\n')}\n\n${tr('للحذف: .جدولة حذف 1', 'To delete: .schedule delete 1')}` }, { quoted: msg });
      return;
    }

    const del = /^(delete|remove|حذف|الغاء|إلغاء)\s+(.+)$/i.exec(raw);
    if (del) {
      const jobs = listJobs({ accountId, chatJid });
      const key = del[2].trim();
      const target = jobs[Number(key) - 1] || jobs.find((j) => j.id === key);
      if (!target) {
        await send({ text: tr('مفيش رسالة مجدولة بالرقم ده.', 'No scheduled message with that number.') }, { quoted: msg });
        return;
      }
      removeJob(target.id);
      await send({ text: tr(`✅ اتشالت: ${target.text.slice(0, 50)}`, `✅ Removed: ${target.text.slice(0, 50)}`) }, { quoted: msg });
      return;
    }

    const parsed = splitWhen(raw);
    if (!parsed || !parsed.text) {
      await send({
        text: tr(
          '❓ اكتب الميعاد وبعده الرسالة.\nأمثلة:\n• .جدولة 10m تمام\n• .جدولة بكرة 8:30 صباح الخير\n• .جدولة كل يوم 7:00 يومك سعيد\n• .جدولة 2026-12-30 09:00 اجتماع',
          '❓ Write the time, then the message.\nExamples:\n• .schedule 10m ok\n• .schedule tomorrow 8:30 good morning\n• .schedule daily 7:00 have a good day\n• .schedule 2026-12-30 09:00 meeting'
        ),
      }, { quoted: msg });
      return;
    }

    if (parsed.parsed.at <= Date.now() - 60000) {
      await send({ text: tr('⏪ الميعاد ده فات. جرب ميعاد جاي.', '⏪ That time already passed. Try a future one.') }, { quoted: msg });
      return;
    }

    try {
      const job = addJob({ accountId, chatJid, text: parsed.text, when: parsed.parsed });
      const repeatLabel = job.repeat === 'daily' ? tr(' (كل يوم)', ' (daily)')
        : job.repeat === 'weekly' ? tr(' (كل أسبوع)', ' (weekly)')
        : job.repeat === 'interval' ? tr(` (كل ${Math.round(job.intervalMs / 60000)} دقيقة)`, ` (every ${Math.round(job.intervalMs / 60000)}m)`)
        : '';
      await send({ text: tr(`✅ اتجدولت${repeatLabel}\n⏰ ${describeJob(job)}\n📝 ${job.text}`, `✅ Scheduled${repeatLabel}\n⏰ ${describeJob(job)}\n📝 ${job.text}`) }, { quoted: msg });
    } catch (err) {
      const msgText = err?.code === 'TOO_MANY'
        ? tr('الحد الأقصى للرسائل المجدولة اتوصل.', 'The scheduled-message limit was reached.')
        : tr('مش عارف أجدول الرسالة دي.', 'Could not schedule that message.');
      await send({ text: `⚠️ ${msgText}` }, { quoted: msg });
      if (isEn) return;
    }
  },
};
