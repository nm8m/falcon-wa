// Falcon v2 — أمر «غياب»: تشغيل/إيقاف الرد التلقائي، وتعديل نصه وحدوده.
import { getAutoReply, updateAutoReply, stats } from '../autoreply.js';
import { getLanguage, tr } from '../i18n.js';

function humanCooldown(ms) {
  const m = Math.round(Number(ms || 0) / 60000);
  if (m < 60) return `${m} ${tr('دقيقة', 'min')}`;
  const h = Math.round(m / 60);
  return `${h} ${tr('ساعة', 'hour')}`;
}

export default {
  name: 'away',
  aliases: ['غياب', 'اجازة', 'أجازة', 'away', 'autoreply', 'auto'],
  category: 'admin',
  allowRawArg: true,
  description: 'الرد التلقائي: يرد على اللي بيكلمك وانت مشغول (مرة واحدة لكل شات كل مدة).',
  usage: 'غياب on · غياب off · غياب نص <الرسالة> · غياب 10m · غياب ساعات 22:00 07:00 · غياب',
  async run(ctx) {
    const { send, msg, arg } = ctx;
    const raw = String(arg || '').trim();
    const [head, ...rest] = raw.split(/\s+/);
    const tail = rest.join(' ');
    const cfg = getAutoReply();

    if (!raw) {
      const st = stats();
      const lines = [
        `${cfg.enabled ? '🟢' : '⚪'} ${tr('الرد التلقائي', 'Auto-reply')}: ${cfg.enabled ? tr('شغال', 'on') : tr('مقفول', 'off')}`,
        `📝 ${cfg.text}`,
        `⏱ ${tr('مدة الانتظار لكل شات', 'Cooldown per chat')}: ${humanCooldown(cfg.cooldownMs)}`,
        `👥 ${tr('يرد في الجروبات', 'Reply in groups')}: ${cfg.groups ? tr('آه', 'yes') : tr('لأ', 'no')}`,
        `🌙 ${tr('ساعات العمل', 'Quiet hours')}: ${cfg.hours.enabled ? `${cfg.hours.start}–${cfg.hours.end}` : tr('طول اليوم', 'all day')}`,
        `📊 ${tr('ردود آخر ساعة', 'Replies last hour')}: ${st.lastHour}`,
      ];
      await send({ text: lines.join('\n') }, { quoted: msg });
      return;
    }

    const cmd = head.toLowerCase();
    if (['on', 'تشغيل', 'شغل'].includes(cmd)) {
      updateAutoReply({ enabled: true });
      await send({ text: tr('🟢 الرد التلقائي شغال.', '🟢 Auto-reply is on.') }, { quoted: msg });
      return;
    }
    if (['off', 'ايقاف', 'إيقاف', 'قفل'].includes(cmd)) {
      updateAutoReply({ enabled: false });
      await send({ text: tr('⚪ الرد التلقائي مقفول.', '⚪ Auto-reply is off.') }, { quoted: msg });
      return;
    }
    if (['text', 'نص', 'رسالة'].includes(cmd)) {
      if (!tail) {
        await send({ text: tr('اكتب النص بعد الأمر.', 'Write the text after the command.') }, { quoted: msg });
        return;
      }
      updateAutoReply({ text: tail });
      await send({ text: tr(`📝 اتغير النص:\n${tail}`, `📝 Text updated:\n${tail}`) }, { quoted: msg });
      return;
    }
    if (['groups', 'جروبات'].includes(cmd)) {
      const on = ['on', 'تشغيل', 'نعم', 'آه'].includes((rest[0] || '').toLowerCase());
      updateAutoReply({ groups: on });
      await send({ text: on ? tr('👥 هيرد في الجروبات كمان.', '👥 Will reply in groups too.') : tr('👤 هيرد في الخاص بس.', '👤 Private chats only.') }, { quoted: msg });
      return;
    }
    if (['hours', 'ساعات'].includes(cmd)) {
      if (!rest.length) {
        updateAutoReply({ hours: { enabled: false } });
        await send({ text: tr('🌙 الرد شغال طول اليوم.', '🌙 Auto-reply runs all day.') }, { quoted: msg });
        return;
      }
      const [start, end] = rest;
      if (!/^\d{1,2}:\d{2}$/.test(start || '') || !/^\d{1,2}:\d{2}$/.test(end || '')) {
        await send({ text: tr('الصيغة: غياب ساعات 22:00 07:00', 'Format: away hours 22:00 07:00') }, { quoted: msg });
        return;
      }
      updateAutoReply({ hours: { enabled: true, start, end } });
      await send({ text: tr(`🌙 هيرد من ${start} لحد ${end}.`, `🌙 Replies from ${start} to ${end}.`) }, { quoted: msg });
      return;
    }
    if (['skip', 'تجاهل'].includes(cmd)) {
      const num = String(tail).replace(/\D/g, '');
      if (!num) {
        await send({ text: tr('اكتب الرقم بعد الأمر.', 'Write the number after the command.') }, { quoted: msg });
        return;
      }
      const skip = new Set((cfg.skip || []).map(String));
      skip.add(num);
      updateAutoReply({ skip: [...skip] });
      await send({ text: tr(`🙈 مش هيرد على +${num}.`, `🙈 Will not reply to +${num}.`) }, { quoted: msg });
      return;
    }
    if (/^\d+\s*(m|min|دقيقة|دقايق|h|ساعة|ساعات)$/i.test(raw)) {
      const m = /^(\d+)\s*(m|min|دقيقة|دقايق|h|ساعة|ساعات)$/i.exec(raw);
      const mult = /^(h|ساعة|ساعات)$/i.test(m[2]) ? 3600000 : 60000;
      updateAutoReply({ cooldownMs: Number(m[1]) * mult });
      await send({ text: tr(`⏱ مدة الانتظار بقت ${humanCooldown(Number(m[1]) * mult)}.`, `⏱ Cooldown is now ${humanCooldown(Number(m[1]) * mult)}.`) }, { quoted: msg });
      return;
    }

    await send({
      text: getLanguage() === 'en'
        ? 'Usage: away on | off | text <message> | 10m | hours 22:00 07:00 | skip <number>'
        : 'الاستخدام: غياب on | off | نص <الرسالة> | 10m | ساعات 22:00 07:00 | تجاهل <رقم>',
    }, { quoted: msg });
  },
};
