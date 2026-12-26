// قواعد صندوق الوارد التلقائي (دوال نقية قابلة للاختبار بدون متصفح أو شبكة).

/** رسائل رموز التحقق: ليست عملية، ولا تُسجَّل ولا تُعرض */
const OTP_RE = /رمز\s*(?:التحقق|التفعيل|التأكيد|السري|الدخول|المؤقت)|كود\s*(?:التحقق|التفعيل)|كلمة\s*(?:المرور|السر)|لا\s*تشارك\s*(?:هذا\s*)?(?:ال)?(?:رمز|كود)|(?<![a-z])(?:otp|passcode|verification\s*code|one[-\s]?time\s*(?:password|code))(?![a-z])/i;
/** عمليات لم تتم */
const FAILED_RE = /مرفوض|رفض|لم\s*(?:تتم|يتم|تكتمل|تنجح)|تعذر|تعذّر|فشل|غير\s*(?:ناجح|كاف)|رصيد\S*\s*غير\s*كاف|declin|reject|unsuccessful|failed|insufficient/i;

export const isOtp = (text) => OTP_RE.test(text || '');

/** رسالة واحدة = نص متصل: الأسطر الفارغة تفصل الرسائل في المحلل، فنزيلها من داخل الرسالة */
export const cleanBody = (body) =>
  (body || '').replace(/\r/g, '').split('#مصروفاتي').join('\n').split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()).join('\n');

/**
 * سبب إرسال العملية للمراجعة، أو null إذا كانت واضحة وتُحفظ تلقائياً.
 * r: نتيجة parseMessages لرسالة واحدة — المبدأ: عند أي شك تُراجَع ولا تُحفظ.
 */
export function reviewReason(r, { accounts = [], similar = false } = {}) {
  const { fields: f, draft: d } = r;
  if (FAILED_RE.test(r.raw)) return 'قد تكون عملية مرفوضة';
  if (f.amount == null || !(f.amount > 0)) return 'المبلغ غير واضح';
  if (!f.kind || !d.type) return 'نوع العملية غير واضح';
  if (!d.date || f.dateAmbiguous) return 'التاريخ غير واضح';
  const acc = accounts.find((a) => a.id === d.accountId && !a.archived);
  if (!acc) return 'الحساب غير معرّف';
  if (f.currency && f.currency !== (acc.currency || 'SAR')) return 'العملية بعملة مختلفة عن الحساب';
  if (d.type === 'transfer') {
    const to = accounts.find((a) => a.id === d.toAccountId && !a.archived);
    if (!to || to.id === acc.id) return 'الحساب المستلم غير معرّف';
  }
  // تحويل لجهة لم تُسجَّل من قبل: قد يكون لحسابك في بنك آخر. بعد أول مراجعة يتعرف عليها التطبيق.
  if (f.kind === 'transfer_out' && d.type === 'expense' && !d.merchantId) return 'تحويل لجهة جديدة';
  if (d.type === 'expense' && !d.merchantId && !d.merchantRaw) return 'اسم المحل غير واضح';
  if (d.notes?.some((n) => n.startsWith('تعرّف تقريبي'))) return 'اسم المحل تقريبي';
  if (similar) return 'توجد عملية مشابهة';
  return null;
}

/** "https://github.com/me/bank-inbox/" أو "me/bank-inbox" ← "me/bank-inbox" */
export function parseRepo(s) {
  const m = (s || '').trim().replace(/^https?:\/\/(?:www\.)?github\.com\//i, '').replace(/(?:\.git)?\/*$/, '').match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
}
