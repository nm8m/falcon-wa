// Falcon v2 — وصف الحقول اللي اللوحة بتعرضها لكل أمر.
// الأمر نفسه بيتنفذ من نفس مسار الشات، الحقول دي بس للعرض.

const phone = { key: 'phone', label: 'الرقم (اختياري — أو رد على رسالة)', type: 'tel', placeholder: '201012345678', en: 'Number (optional)' };
const arg = (label, placeholder, en) => ({ key: 'arg', label, type: 'text', placeholder, en });

export const COMMAND_FIELDS = {
  profile: [phone],
  info: [phone],
  block: [phone],
  viewonce: [phone],
  delete: [arg('رقم الرسالة المحذوفة (اختياري)', '5', 'Deleted message number (optional)')],
  edit: [],
  send: [arg('نص جاهز تبعته في الشات بعد ما تبدأ العملية', 'اكتب أي رسالة…', 'Follow-up text')],
  stop: [],
  schedule: [arg('الميعاد + الرسالة', '10m جرب كده', 'Time + message')],
  away: [arg('on / off / نص … / 10m / ساعات 22:00 07:00', 'on', 'on / off / text …')],
  stats: [],
  countdown: [arg('المدة أو وقف/قائمة', '10m', 'Duration, or stop/list')],
  ping: [],
  help: [],
};

/** لو الأمر مش في الخريطة: rawArg بياخد نص حر، غير كده رقم. */
export function fieldsFor(def) {
  if (COMMAND_FIELDS[def?.name]) return COMMAND_FIELDS[def.name];
  return def?.allowRawArg ? [arg('الوسيط', '', 'Argument')] : [phone];
}

export function composeCommandText(def, values = {}) {
  const parts = [def?.name || ''];
  const phoneValue = String(values.phone || '').replace(/[^\d+]/g, '');
  if (phoneValue) parts.push(phoneValue);
  const argValue = String(values.arg || '').trim();
  if (argValue) parts.push(argValue);
  return parts.join(' ').trim();
}
