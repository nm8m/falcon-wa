# 🦅 Falcon v2 — أداة واتساب بلوحة تحكم

فالكون أداة بـ Node.js بتشتغل على موبايلك من خلال Termux. بتربط حساب واتساب كجهاز مرافق باستخدام كود، وبعدها تقدر تنفّذ أوامر من رقمك في أي شات، وتدير حساباتك من لوحة تحكم في المتصفح.

دي نسخة v2، فورك من مشروع [abdofayd001-svg/falcon-wa](https://github.com/abdofayd001-svg/falcon-wa) الأصلي بتاع **ABDO DEVELOPER** (برخصة MIT). المشروع الأصلي هو الأساس، والنسخة دي مبنية عليه مع شوية تحسينات وإضافات.

---

## اللي جديد في v2

**أوامر جديدة**

| الأمر | بيعمل إيه |
|---|---|
| `جدولة` / `schedule` | بتحدد رسالة تتبعت في وقت لاحق، سواء بعد `10m`، أو بكرة 8:30، أو بشكل متكرر زي كل يوم 7:00 وكل اسبوع الجمعة 9:00، أو في تاريخ ووقت محددين. المواعيد بتتحفظ وبتكمل بعد إعادة تشغيل الأداة. |
| `غياب` / `away` | رد تلقائي وانت مشغول: مرة واحدة لكل شات كل مدة تحددها، مع ساعات محددة، وتجاهل ناس معينة. |
| `احصائيات` / `stats` | مدة التشغيل، الحسابات، الرسائل، الأوامر، الرسائل المجدولة، والذاكرة. |

**لوحة تحكم جديدة بالكامل**
- تصميم داكن، عربي/إنجليزي، وبيشتغل على الموبايل زي الكمبيوتر.
- تحديثات لحظية باستخدام SSE، من غير ما الصفحة تفضل تطلب تحديثات من السيرفر كل شوية.
- صفحات: الرئيسية، الأرقام، المجدولة، السجل، الإعدادات.
- سجل مباشر لكل اللي بيحصل جوه الأداة من غير ما تفتح الترمنال.

**تحت الغطاء**
- `src/core/logger.js`: لوجر بمستويات وحلقة ذاكرة (آخر ١٠٠٠ سطر) بتظهر في اللوحة، وملف لوج اختياري.
- `src/scheduler.js`: محرك جدولة بيحفظ في `data/schedules.json`، بيلحق المواعيد اللي فاتت خلال ١٠ دقايق لو الجهاز كان مقفول.
- `src/autoreply.js`: رد تلقائي بحفظ، cooldown لكل شات، وحد أقصى في الساعة.
- `src/panel/auth.js`: توكن اختياري (`WA_WEB_TOKEN`)، منع CSRF بفحص المصدر، وحد للطلبات.
- ٢٢ اختبار وحدة بـ `node:test` + GitHub Actions على Node 20 و22.

---

## التنصيب (Termux)

```bash
pkg update && pkg install -y git nodejs-lts
git clone https://github.com/nm8m/falcon-wa.git ~/falcon-wa
cd ~/falcon-wa
bash install.sh
bash start.sh
```

- `install.sh` بيتأكد إن `pnpm` موجود، ولو مش موجود بينصّبه. بعدها بيثبّت dependencies المشروع وبيطبّق باتش Baileys تلقائيًا.
- `start.sh` بيشغّل البوت واللوحة، وبيمسك wake lock، وبيرجع يشغّل لو كراش.
- هتلاقي سطر فيه البورت، غالبًا `http://localhost:3000` — افتحه في متصفح التليفون.
- أول تشغيل: افتح صفحة **الأرقام**، واكتب رقمك، واضغط **اربط الرقم**. خد الكود اللي هيظهر وحطه في واتساب من: الأجهزة المرتبطة ← ربط جهاز ← الربط برقم الهاتف.
- التحديث: `cd ~/falcon-wa && git pull && bash install.sh && bash start.sh`.

> ⚠️ متحطش رقمك الأساسي على أداة مش بتاعتك. الكود ده بيدخل جلسة واتساب كاملة، وأي حد عنده الجلسة يقدر يقرا شاتاتك.
> خُد **رقم مخصص للأداة** (خط تاني) واستخدمه استخدام خفيف — ده أأمن من رقمك الأساسي بفارق كبير، حتى لو الأداة بتاعتك أنت.

---

## المتغيرات (اختياري)

| المتغير | معناه |
|---|---|
| `WA_PHONE` | رقمك من غير ما يتسألك في الترمنال |
| `WA_COUNTRY` | كود الدولة للأرقام المحلية (افتراضي `20` مصر) |
| `WA_EXTRA_OWNERS` | أرقام إضافية مسموح لها بالأوامر، مفصولة بفواصل |
| `WA_WEB_PORT` / `WA_WEB_HOST` | بورت اللوحة (افتراضي `3000`) وهوستها (`127.0.0.1`) |
| `WA_WEB_TOKEN` | توكن للوحة — **لازم** لو هتفتحها على الشبكة |
| `WA_LOG_LEVEL` | `debug` / `info` / `warn` / `error` (افتراضي `info`) |
| `WA_LOG_FILE` | لو اتظبط، السجل بيتكتب في `data/falcon.log` |
| `WA_DATA_DIR` | مكان البيانات (افتراضي `data/`) |
| `WA_SEND_CONCURRENCY` / `WA_SEND_INTERVAL_MS` | سرعة أمر `ارسال` |
| `WA_ACCOUNT` | `smb` أو `personal` لإجبار نوع الحساب |

---

## الأوامر

الأوامر بتتكتب من رقمك أنت، في أي شات (خاص أو جروب)، بنقطة أو من غيرها. كل أمر له اسم عربي وإنجليزي.

| الأمر | الوظيفة |
|---|---|
| `بروفايل` / `profile` | صورة بروفايل + اسم + نبذة لشخص (بالرد أو بالرقم) |
| `معلومات` / `info` | تقرير كامل عن حساب: رقم، يوزرنيم، نوع، بيانات أعمال |
| `عرض` / `viewonce` | استرجاع رسالة مشاهدة-مرة (صورة/فيديو/فويس) |
| `حذف` / `delete` | استرجاع الرسائل المحذوفة |
| `معدل` / `edit` | عرض الرسالة قبل وبعد التعديل |
| `ارسال` / `send` | إرسال رسالة/ميديا عدد مرات (تفاعلي) |
| `ايقاف` / `stop` | إيقاف عملية الإرسال |
| `بلوك` / `block` | حظر رقم |
| `جدولة` / `schedule` | رسالة مجدولة (جديد) |
| `غياب` / `away` | رد تلقائي (جديد) |
| `احصائيات` / `stats` | إحصائيات سريعة (جديد) |
| `بنج` / `ping` | حالة البوت والاتصال |
| `اوامر` / `help` | كل الأوامر مقسمة بأقسام |

أمثلة:

```
.جدولة 10m جرب كده
.جدولة بكرة 8:30 صباح الخير
.جدولة كل يوم 7:00 يومك سعيد
.جدولة قائمة
.غياب on
.غياب نص مشغول دلوقتي، هرد عليك
.غياب 10m
.غياب ساعات 22:00 07:00
```

---

## التطوير

```
src/core/        اللوجر وناقل الأحداث
src/panel/       حماية اللوحة
src/commands/    كل أمر في ملف
src/whatsapp-*   اكتشاف نسخ واتساب ونوع الحساب
web/             السيرفر + اللوحة (بدون مكتبات خارجية)
test/            اختبارات node:test
```

```bash
npm install
npm test          # ٢٢ اختبار
npm run check     # فحص صياغة كل ملفات JS
npm start
```

شرح أعمق للمعمارية في [ARCHITECTURE.md](ARCHITECTURE.md)، وتاريخ التغييرات في [CHANGELOG.md](CHANGELOG.md).

إضافة أمر جديد: ملف في `src/commands/` بيصدّر `{ name, aliases, category, description, usage, run(ctx) }`، وبعدها سطر في `src/commands/index.js`، وترجمة في `COMMAND_EN` داخل `src/i18n.js`.

---

## Falcon v2 (English)

Falcon links your WhatsApp as a companion device (pairing code) and lets you type commands from your own number in any chat, with a browser dashboard for every linked account.

**What v2 adds:** a `schedule` command (once / daily / weekly, persisted across restarts), an `away` auto-reply with per-chat cooldown and quiet hours, a `stats` command, a rebuilt dashboard (dark theme, Arabic/English, live over SSE, mobile-ready, with a live log view), a leveled logger with an in-memory ring buffer, panel auth (`WA_WEB_TOKEN`), CSRF and rate-limit guards, 22 unit tests and CI on Node 20/22.

**Install (Termux):** `pkg install -y git nodejs-lts && git clone https://github.com/nm8m/falcon-wa ~/falcon-wa && cd ~/falcon-wa && bash install.sh && bash start.sh`.

Original project and credit: **ABDO DEVELOPER** — [@abdoyuy](https://t.me/abdoyuy) · [t.me/abdofiles](https://t.me/abdofiles) · upstream repo [abdofayd001-svg/falcon-wa](https://github.com/abdofayd001-svg/falcon-wa).

## License

MIT © ABDO DEVELOPER (original) — see [LICENSE](LICENSE).
