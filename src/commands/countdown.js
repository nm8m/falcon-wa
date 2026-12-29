// Falcon v2 — أمر العدّاد التنازلي: رسالة واحدة بتتعدل، وجولة جديدة في رسالة جديدة.
import { startCountdown, stopCountdown, listCountdowns, formatRemaining } from '../countdown.js';
import { parseWhen } from '../scheduler.js';
import { getLanguage, tr } from '../i18n.js';

const MIN_MS = 10 * 1000;
const MAX_MS = 24 * 60 * 60 * 1000;

export default {
  name: 'countdown',
  aliases: ['عد', 'عد تنازلي', 'عدّاد', 'عداد', 'timer', 'countdown'],
  category: 'tool',
  allowRawArg: true,
  description: 'عدّاد تنازلي بيرسل رسالة واحدة ويعدّلها لحد ما الوقت يخلص، وبعدها جولة جديدة.',
  usage: 'عد 10m · عد 2h · عد وقف · عد قائمة',
  async run(ctx) {
    const { send, msg, chatJid, accountId, edit, arg } = ctx;
    const raw = String(arg || '').trim();
    const isEn = getLanguage() === 'en';

    if (!raw) {
      const running = listCountdowns(accountId);
      if (!running.length) {
        await send({ text: tr('⏳ مفيش عدّاد شغال.\nابدأ واحد كده: .عد 10m', '⏳ No countdown running.\nStart one like this: .countdown 10m') }, { quoted: msg });
        return;
      }
      const lines = running.map((t) => `• ${formatRemaining(t.remainingMs)} ${tr('متبقي', 'left')} — ${t.chatJid}${t.cycles ? tr(` (${t.cycles} جولة)`, ` (${t.cycles} cycles)`) : ''}`);
      await send({ text: `${tr('⏳ عدّادات شغالة', '⏳ Running countdowns')} (${running.length})\n${lines.join('\n')}` }, { quoted: msg });
      return;
    }

    if (/^(stop|وقف|ايقاف|إيقاف|الغاء|إلغاء)$/i.test(raw)) {
      const stopped = stopCountdown(chatJid);
      await send({ text: stopped ? tr('🛑 العدّ التنازلي اتوقف.', '🛑 Countdown stopped.') : tr('❕ مفيش عدّاد شغال في الشات ده.', '❕ No countdown running in this chat.') }, { quoted: msg });
      return;
    }

    if (/^(list|قائمة|الليستة|المواعيد)$/i.test(raw)) {
      const running = listCountdowns(accountId);
      if (!running.length) {
        await send({ text: tr('مفيش عدّادات شغالة.', 'No countdowns running.') }, { quoted: msg });
        return;
      }
      const lines = running.map((t) => `• ${formatRemaining(t.remainingMs)} — ${t.chatJid}`);
      await send({ text: `${tr('⏳ عدّادات شغالة', '⏳ Running countdowns')} (${running.length})\n${lines.join('\n')}` }, { quoted: msg });
      return;
    }

    const parsed = parseWhen(raw);
    const durationMs = parsed ? parsed.at - Date.now() : 0;
    if (!durationMs || durationMs < MIN_MS || durationMs > MAX_MS) {
      await send({
        text: tr(
          '❔ المدة مش صحيحة. مثال: .عد 5m أو .عد 2h أو .عد 90s (من ١٠ ثواني لـ ٢٤ ساعة).',
          '❔ Invalid duration. Try .countdown 5m, .countdown 2h or .countdown 90s (10s to 24h).'
        ),
      }, { quoted: msg });
      return;
    }

    try {
      const state = await startCountdown({
        accountId,
        chatJid,
        durationMs,
        send: async (text) => send({ text }, { quoted: msg }),
        edit,
      });
      console.log(`[countdown] started ${formatRemaining(durationMs)} in ${chatJid} (${state.id})`);
      // رسالة البداية اتبعتت جوّه startCountdown، فمش بنبعت تاني هنا
    } catch (err) {
      await send({ text: `⚠️ ${err?.message || err}` }, { quoted: msg });
      if (isEn) return;
    }
  },
};
