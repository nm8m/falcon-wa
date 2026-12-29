# معمارية فالكون v2

## نظرة عامة

```
index.js                  نقطة التشغيل: قفل PID → مدير الحسابات → الجدولة → سيرفر اللوحة
├─ src/accounts.js        مدير الحسابات: جلسات Baileys، ربط بالكود، إعادة اتصال، توجيه الأوامر
├─ src/commands/*.js      أمر لكل ملف، وكلهم متسجلين في src/commands/index.js
├─ src/scheduler.js       رسائل مجدولة محفوظة في data/schedules.json
├─ src/autoreply.js       رد تلقائي محفوظ في data/autoreply.json
├─ src/store.js           كاش رسائل المشاهدة-مرة + أسماء جهات الاتصال
├─ src/history.js         سجل الرسائل (محذوف/معدل) + تنزيل الميديا
├─ src/root-history.js    استرجاع المحذوف من SQLite بتاع واتساب (روت)
├─ src/root-fallback.js   استرجاع المشاهدة-مرة من بيانات واتساب (روت)
├─ src/whatsapp-apps.js   اكتشاف نسخ واتساب ونوع الحساب (شخصي/أعمال)
├─ src/i18n.js            نصوص البوت عربي/إنجليزي
├─ src/core/logger.js     لوجر + حلقة ذاكرة للوحة
├─ src/core/events.js     ناقل أحداث صغير
├─ src/panel/auth.js      توكن + CSRF + rate limit
└─ web/                   سيرفر HTTP + اللوحة (SPA بدون مكتبات)
```

## مسار الرسالة

```
Baileys messages.upsert
  └─ accounts.handleSingleMessage
       ├─ store.rememberMessage / rememberViewOnce   (كاش + تنزيل)
       ├─ autoreply.handleIncoming                   (لو مش رسالتي)
       └─ util.parseCommand → command.run(ctx)       (لو رسالة من رقم مسموح)
```

`ctx` بيوصل لكل أمر: `{ sock, msg, chatJid, phone, arg, reply, send, flowKey, commands, accountId }`.
`send` هو المسار الوحيد اللي بيبعت منه الأمر، وبيتسجل في `sentIds` عشان الرسائل اللي بعتها الأداة متشغّلش أوامر تانية (حماية من الحلقة).

## التخزين

كل الملفات في `data/` (أو `WA_DATA_DIR`)، ومش بتتحط في git:

| الملف | إيه فيه |
|---|---|
| `accounts.json` | قائمة الأرقام المربوطة وإعداداتها |
| `accounts/<id>/` | جلسة واتساب لكل رقم |
| `schedules.json` | الرسائل المجدولة |
| `autoreply.json` | إعدادات الرد التلقائي |
| `preferences.json` | لغة البوت |
| `viewonce/` · `history_media/` | ميديا الكاش |
| `falcon.pid` | قفل النسخة الواحدة |
| `falcon.log` | لوج اختياري (`WA_LOG_FILE`) |

## اللوحة

سيرفر HTTP بـ `node:http` بدون أي اعتماديات. الصفحات SPA واحدة (`web/public/index.html` + `app.js`) وبتستخدم hash routing.

- `GET /api/events` — بث SSE: `status` كل ٥ ثواني + كل سطر لوج + أحداث الجدولة/الرد التلقائي.
- `POST` لازم يكون من نفس المصدر (فحص `Origin`/`Referer`) وبحد ٦٠ طلب في الدقيقة.
- لو `WA_WEB_TOKEN` متظبط، كل مسارات `/api` بتحتاج توكن (كوكي HttpOnly أو `Authorization: Bearer`).
- الردود اللي فيها أخطاء بترجع JSON فيه `error`، واللوج بياخد نسخة.

## الجدولة

`parseWhen` بتفهم: مدة نسبية (`10m`, `2h`, `٣٠ دقيقة`)، ساعة (`18:30`, `8 م`)، يوم (`بكرة`, `tomorrow`)، تكرار (`كل يوم`, `daily`, `كل اسبوع الجمعة 9:00`)، وتاريخ كامل (`2026-12-30 08:00`).

كل شغلة ليها `nextRun`؛ مؤقت واحد بيتظبط على أقرب ميعاد، وبعد كل تنفيذ بيتحسب الميعاد الجاي. لو الجهاز كان مقفول، المتكرر بيتحسب له الميعاد الجاي، والمرة الواحدة بتتلغي لو فاتت أكتر من ١٠ دقايق.

## الرد التلقائي

بيتحقق بالترتيب: مفعّل؟ → جروب مسموح؟ → في ساعات العمل؟ → مش في قائمة التجاهل؟ → عدّى الـ cooldown؟ → تحت الحد في الساعة؟ وبعدها بيبعت مرة واحدة لكل شات.

## الاختبارات

`npm test` بيشغّل `node --test test/*.test.js`. الاختبارات بتستخدم `WA_DATA_DIR` مؤقت، فمش بتلمس بيانات حقيقية. مفيش اختبار بيفتح اتصال واتساب — الأوامر والجدولة والرد التلقائي بيتاخدوا كوحدات منفصلة.
