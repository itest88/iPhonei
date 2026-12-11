// أدوات مساعدة عامة: المبالغ، التواريخ، تطبيع النصوص العربية والإنجليزية.
// جميع المبالغ تُخزَّن كأعداد صحيحة بالهللة (1 ريال = 100 هللة) لتفادي أخطاء الكسور العشرية.

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/** تحويل الأرقام العربية/الفارسية إلى لاتينية وتوحيد الفواصل */
export function toLatinDigits(s) {
  if (s == null) return '';
  return String(s)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

/** "1,234.50" -> 123450 (هللة). يعيد null إن لم يكن رقماً صالحاً */
export function parseMoney(str) {
  if (str == null) return null;
  let s = toLatinDigits(String(str)).trim().replace(/\s/g, '');
  if (!s) return null;
  // صيغة أوروبية محتملة 1.234,50
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  const [i, f = ''] = s.split('.');
  const minor = parseInt(i, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
  // تقريب الخانة الثالثة إن وجدت
  const extra = f.length > 2 && parseInt(f[2], 10) >= 5 ? 1 : 0;
  return (minor + extra) * (neg ? -1 : 1);
}

export const CURRENCIES = {
  SAR: { ar: 'ريال', symbol: 'ر.س' },
  USD: { ar: 'دولار', symbol: '$' },
  EUR: { ar: 'يورو', symbol: '€' },
  AED: { ar: 'درهم', symbol: 'د.إ' },
  KWD: { ar: 'دينار كويتي', symbol: 'د.ك' },
  BHD: { ar: 'دينار بحريني', symbol: 'د.ب' },
  QAR: { ar: 'ريال قطري', symbol: 'ر.ق' },
  OMR: { ar: 'ريال عماني', symbol: 'ر.ع' },
  EGP: { ar: 'جنيه', symbol: 'ج.م' },
  GBP: { ar: 'جنيه إسترليني', symbol: '£' },
};

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 123450 -> "1,234.50 ر.س" */
export function fmtMoney(minor, currency = 'SAR', { sign = false, plain = false } = {}) {
  const v = (minor || 0) / 100;
  const s = nf.format(Math.abs(v));
  const pre = v < 0 ? '-' : sign && v > 0 ? '+' : '';
  if (plain) return pre + s;
  const sym = CURRENCIES[currency]?.symbol || currency || '';
  return `${pre}${s} ${sym}`.trim();
}

export const minorToInput = (minor) => (minor == null ? '' : ((minor || 0) / 100).toFixed(2));

/* ---------- التواريخ (نستخدم نص YYYY-MM-DD بالتوقيت المحلي) ---------- */
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const parseYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const monthKey = (s) => s.slice(0, 7); // YYYY-MM
export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${pad(last)}` };
}
export function weekStart(dateStr, startDay = 0) {
  const d = parseYmd(dateStr);
  const diff = (d.getDay() - startDay + 7) % 7;
  d.setDate(d.getDate() - diff);
  return ymd(d);
}
export function isValidYmd(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = parseYmd(s);
  return ymd(d) === s;
}

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthName = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${AR_MONTHS[m - 1]} ${y}`;
};
export const shortMonth = (ym) => AR_MONTHS[Number(ym.slice(5, 7)) - 1];
export function fmtDate(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}
export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${pad(h12)}:${pad(m)} ${suffix}`;
}
const AR_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const dayName = (s) => AR_DAYS[parseYmd(s).getDay()];

/* ---------- تطبيع النص للمطابقة ---------- */
export function normalize(s) {
  return toLatinDigits(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // علامات لاتينية
    .replace(/[ً-ٰٟـ]/g, '') // تشكيل وتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^a-z0-9ء-ي]+/g, '');
}

/* ---------- متفرقات ---------- */
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
export const h = escapeHtml;

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function debounce(fn, ms = 250) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

export async function download(filename, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  // على الآيفون: قائمة المشاركة (حفظ في الملفات / إرسال) أفضل من التنزيل المباشر
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && navigator.canShare) {
    try {
      const file = new File([blob], filename, { type: blob.type || mime });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // ألغى المستخدم المشاركة
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
