// محلّل الرسائل البنكية الذكي (يعمل محلياً بدون إنترنت).
// المبدأ: يستخرج فقط ما هو مكتوب في الرسالة. أي حقل غير موجود يبقى فارغاً (null) ولا يُخمَّن.
// ثم يقترح التصنيف والمحل والحساب بناءً على ما تعلّمه التطبيق من اختياراتك السابقة.

import { normalize, parseMoney, pad, toLatinDigits, ymd } from './util.js';

/* ------------------------------------------------------------------ */
/* 1) تقسيم النص الملصوق إلى رسائل مستقلة                               */
/* ------------------------------------------------------------------ */
const HEADER_RE =
  /^(?:\s*)(شراء|عملية شراء|مشتريات|شراء عبر|شراء إنترنت|شراء انترنت|نقاط البيع|إيداع|ايداع|سحب|حوالة|حواله|تحويل|استرداد|سداد|دفع|خصم|purchase|pos |online purchase|deposit|withdrawal|atm|transfer|refund|payment|debit|credit alert|salary|راتب)/i;
const AMOUNT_HINT = /(\d[\d,٬]*(?:[.٫]\d+)?)\s*(SAR|ر\.?\s?س|ريال|USD|EUR|AED|SR)|(SAR|ر\.?\s?س|USD|EUR|AED|SR)\s*\d|مبلغ|amount/i;

export function splitMessages(text) {
  const lines = toLatinDigits(text || '').replace(/\r/g, '').split('\n');
  const msgs = [];
  let cur = [];
  const flush = () => {
    const m = cur.join('\n').trim();
    if (m) msgs.push(m);
    cur = [];
  };
  for (const line of lines) {
    if (!line.trim()) {
      // سطر فارغ يفصل الرسائل فقط إذا كانت الرسالة الحالية تحتوي مبلغاً
      if (cur.length && AMOUNT_HINT.test(cur.join('\n'))) flush();
      continue;
    }
    if (cur.length && HEADER_RE.test(line) && AMOUNT_HINT.test(cur.join('\n'))) flush();
    cur.push(line);
  }
  flush();
  // جزء بلا مبلغ بعد رسالة (مثل "تم الشراء من ALNEBRAS") يُعتبر تكملة لها وليس رسالة مستقلة
  const merged = [];
  for (const m of msgs) {
    if (merged.length && !AMOUNT_HINT.test(m)) merged[merged.length - 1] += '\n' + m;
    else merged.push(m);
  }
  return merged;
}

/* ------------------------------------------------------------------ */
/* 2) استخراج الحقول                                                   */
/* ------------------------------------------------------------------ */
const CUR_TOKENS = [
  [/^(SAR|SR|ر\.?\s?س\.?|ريال(?: سعودي)?|رس)$/i, 'SAR'],
  [/^(USD|\$|دولار)$/i, 'USD'],
  [/^(EUR|€|يورو)$/i, 'EUR'],
  [/^(AED|درهم)$/i, 'AED'],
  [/^(KWD|د\.ك)$/i, 'KWD'],
  [/^(BHD)$/i, 'BHD'],
  [/^(QAR)$/i, 'QAR'],
  [/^(OMR)$/i, 'OMR'],
  [/^(EGP|جنيه)$/i, 'EGP'],
  [/^(GBP|£)$/i, 'GBP'],
];
const CUR_RX = String.raw`(SAR|SR|ر\.?\s?س\.?|ريال(?: سعودي)?|USD|\$|دولار|EUR|€|يورو|AED|درهم|KWD|BHD|QAR|OMR|EGP|GBP|£)`;
const NUM_RX = String.raw`(\d{1,3}(?:[,]\d{3})+(?:\.\d{1,3})?|\d+(?:\.\d{1,3})?)`;
const mapCur = (tok) => {
  if (!tok) return null;
  const t = tok.trim();
  for (const [re, c] of CUR_TOKENS) if (re.test(t)) return c;
  return null;
};

const BAL_LABEL = String.raw`(?:الرصيد(?:\s*(?:المتاح|الحالي|المتبقي|الجديد))?|رصيدك|رصيد|available\s*bal(?:ance)?|avail\.?\s*bal\.?|bal(?:ance)?)`;

function extractBalance(t) {
  const re = new RegExp(String.raw`(?<![\p{L}])` + BAL_LABEL + String.raw`(?![\p{L}])\s*[:：]?\s*(?:` + CUR_RX + String.raw`\s*)?` + NUM_RX + String.raw`\s*(?:` + CUR_RX + ')?', 'iu');
  const m = t.match(re);
  if (!m) return null;
  return { value: parseMoney(m[2]), currency: mapCur(m[1] || m[3]), span: m[0] };
}

const AVAIL_LABEL = String.raw`(?:الصرف\s*المتبقي|المتبقي\s*للصرف|المبلغ\s*المتاح|الحد\s*المتاح|المتاح\s*للصرف|الرصيد\s*المتاح\s*للصرف|available\s*(?:limit|credit|to\s*spend))`;

function extractAvailable(t) {
  const re = new RegExp(String.raw`(?<![\p{L}])` + AVAIL_LABEL + String.raw`\s*[:：]?\s*(?:` + CUR_RX + String.raw`\s*)?` + NUM_RX + String.raw`\s*(?:` + CUR_RX + ')?', 'iu');
  const m = t.match(re);
  if (!m) return null;
  return { value: parseMoney(m[2]), currency: mapCur(m[1] || m[3]), span: m[0] };
}

function extractAmount(t, ...spans) {
  let text = t;
  for (const sp of spans) if (sp) text = text.replace(sp, ' ');
  // أ) بعد كلمة "مبلغ" وما يشابهها
  const labeled = new RegExp(
    String.raw`(?<![\p{L}])(?:بمبلغ|المبلغ|مبلغ|بقيمة|قيمة|بـ|amount|amt|for|of)(?![\p{L}])\s*[:：]?\s*(?:` + CUR_RX + String.raw`\s*)?` + NUM_RX + String.raw`\s*(?:` + CUR_RX + ')?',
    'iu'
  );
  let m = text.match(labeled);
  if (m && (m[1] || m[3] || /مبلغ|amount|amt|بقيمة/i.test(m[0]))) {
    return { value: parseMoney(m[2]), currency: mapCur(m[1] || m[3]) };
  }
  // ب) رقم ملاصق لعملة
  const a = text.match(new RegExp(CUR_RX + String.raw`\s*` + NUM_RX, 'i'));
  const b = text.match(new RegExp(NUM_RX + String.raw`\s*` + CUR_RX + String.raw`(?![a-z])`, 'i'));
  const pick = [a && { idx: a.index, value: parseMoney(a[2]), currency: mapCur(a[1]) }, b && { idx: b.index, value: parseMoney(b[1]), currency: mapCur(b[2]) }]
    .filter(Boolean)
    .sort((x, y) => x.idx - y.idx)[0];
  return pick ? { value: pick.value, currency: pick.currency } : null;
}

const MONTHS_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

function validDate(y, m, d) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getMonth() !== m - 1) return null;
  return ymd(dt);
}

/** يعيد {date, ambiguous} أو null. refDate = تاريخ اليوم (تاريخ اللصق) لحل الالتباس فقط */
export function extractDate(t, refDate = new Date()) {
  const ref = ymd(refDate);
  // 2026-12-10 أو 2026/12/10
  let m = t.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) {
    const d = validDate(+m[1], +m[2], +m[3]);
    if (d) return { date: d, ambiguous: false };
  }
  // 10/12/2026
  m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
  if (m) {
    const d = validDate(+m[3], +m[2], +m[1]);
    if (d) return { date: d, ambiguous: false };
  }
  // 10 Dec 2026 / Dec 10, 2026 / 10-Dec-26
  m = t.match(/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*[\s,-]*(\d{2,4})\b/i);
  if (m) {
    const d = validDate(+m[3], MONTHS_EN[m[2].toLowerCase()], +m[1]);
    if (d) return { date: d, ambiguous: false };
  }
  m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{4})\b/i);
  if (m) {
    const d = validDate(+m[3], MONTHS_EN[m[1].toLowerCase()], +m[2]);
    if (d) return { date: d, ambiguous: false };
  }
  // سنة من رقمين: 10/12/26 (يوم/شهر/سنة) أو 26/12/10 (سنة/شهر/يوم) — نختار التفسير الأقرب لتاريخ اليوم دون أن يكون في المستقبل
  m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})\b/);
  if (m) {
    const a = +m[1], b = +m[2], c = +m[3];
    const cands = [validDate(c, b, a), validDate(a, b, c)].filter(Boolean);
    const minRef = new Date(refDate);
    minRef.setDate(minRef.getDate() - 400);
    let uniq = [...new Set(cands)];
    // تجاهل القراءات الأقدم من 13 شهراً تقريباً (مثل 2001) إذا وُجدت قراءة معقولة
    const recent = uniq.filter((d) => d >= ymd(minRef));
    if (recent.length) uniq = recent;
    if (uniq.length === 1) return { date: uniq[0], ambiguous: false };
    if (uniq.length === 2) {
      const notFuture = uniq.filter((d) => d <= ref);
      if (notFuture.length === 1) return { date: notFuture[0], ambiguous: false };
      const pool = notFuture.length ? notFuture : uniq;
      pool.sort((x, y) => Math.abs(new Date(ref) - new Date(x)) - Math.abs(new Date(ref) - new Date(y)));
      return { date: pool[0], ambiguous: true, alternatives: uniq };
    }
  }
  // تاريخ بدون سنة بجوار الوقت أو بعد كلمة تاريخ، مثل "12-15 14:38" (SIB يكتب شهر-يوم) أو "15-12" (يوم-شهر).
  // نجرب القراءتين؛ السنة = سنة تاريخ الاستلام (أو السابقة إن صار التاريخ في المستقبل)، ونختار الأقرب لتاريخ اليوم.
  m = t.match(/(?<![\d/.:-])(\d{1,2})[-/](\d{1,2})(?![\d/.:-])(?=\s+\d{1,2}:\d{2}|\s*$|\s*\n)/m)
    || t.match(/\d{1,2}:\d{2}(?::\d{2})?\s+(\d{1,2})[-/](\d{1,2})(?![\d/.:-])/)
    || t.match(/(?:بتاريخ|تاريخ|في|on|date)\s*[:：]?\s*(\d{1,2})[-/](\d{1,2})(?![\d/.:-])/i);
  if (m) {
    const a = +m[1], b = +m[2];
    const tomorrow = new Date(refDate);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const resolve = (mm, dd) => {
      const y = refDate.getFullYear();
      let d = validDate(y, mm, dd);
      if (d && d > ymd(tomorrow)) d = validDate(y - 1, mm, dd);
      return d;
    };
    const cands = [...new Set([resolve(b, a), resolve(a, b)].filter(Boolean))];
    if (cands.length) {
      const age = (d) => Math.abs(new Date(ref) - new Date(d)) / 864e5;
      cands.sort((x, y) => age(x) - age(y));
      const ambiguous = cands.length === 2 && age(cands[1]) <= 45;
      return { date: cands[0], ambiguous, alternatives: ambiguous ? cands : undefined, noYear: true };
    }
  }
  return null;
}

export function extractTime(t) {
  const m = t.match(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?:\s*(am|pm|a\.m\.|p\.m\.|صباحاً|صباحا|مساءً|مساء|ص|م)(?![\p{L}]))?/iu);
  if (!m) return null;
  let h = +m[1];
  const mi = +m[2];
  const suf = (m[3] || '').toLowerCase();
  if (/^(pm|p\.m\.|م|مساء|مساءً)$/.test(suf) && h < 12) h += 12;
  if (/^(am|a\.m\.|ص|صباحا|صباحاً)$/.test(suf) && h === 12) h = 0;
  return `${pad(h)}:${pad(mi)}`;
}

const STOP_WORDS =
  'بطاقة|بطاقه|البطاقة|بتاريخ|تاريخ|التاريخ|الساعة|الوقت|يوم|مبلغ|بمبلغ|المبلغ|بقيمة|الرصيد|رصيد|عبر|من حساب|حساب|الحساب|using|with card|card|date|amount|balance|via|on';
const STOP =
  String.raw`(?=\s+(?:(?:` + STOP_WORDS + String.raw`)(?![\p{L}\p{N}])|في\s*[:：]?\s*\d|at\s+\d)|\s*[;؛|\n]|\s*$)`;

function cleanName(s) {
  if (!s) return null;
  let v = s.replace(/^[\s:：\-–]+|[\s.,؛;:：\-–]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  // استبعاد الأرقام المقنّعة والقيم الرقمية فقط
  if (!v || /^[*xX•\d\s-]+$/.test(v)) return null;
  if (v.length > 60) v = v.slice(0, 60);
  return v;
}

function labeledValue(t, labels) {
  // الكلمة الدالة قد تلتصق باسم مكتوب بلغة أخرى: "منALNEBRAS"
  const re = new RegExp(String.raw`(?:^|[\s\n])(?:` + labels + String.raw`)(?:(?<=[\u0600-\u06FF])(?![\u0600-\u06FF])|(?<=[A-Za-z])(?![A-Za-z])|(?<=[^\p{L}]))\s*[:：]?\s*(.+?)` + STOP, 'imu');
  const m = t.match(re);
  return m ? cleanName(m[1]) : null;
}

// "من: XXX2001" و "الى: XXX2003" في رسائل التحويل بين الحسابات
const MASK = String.raw`(?:\*+|[xX]+|•+|#)`;
function extractFromTo(t) {
  const from = t.match(new RegExp(String.raw`(?<![\p{L}])(?:من|from)\s*(?:حساب|الحساب|account)?\s*[:：]?\s*` + MASK + String.raw`\s*(\d{3,4})(?!\d)`, 'iu'));
  const to = t.match(new RegExp(String.raw`(?<![\p{L}])(?:إلى|الى|الي|to)\s*(?:حساب|الحساب|account)?\s*[:：]?\s*` + MASK + String.raw`\s*(\d{3,4})(?!\d)`, 'iu'));
  return { from: from?.[1] || null, to: to?.[1] || null };
}

function extractCard(t) {
  let last4 = null;
  // رقم مقنّع: نتجاهله إذا سبقته كلمة "حساب" (فهو رقم حساب وليس بطاقة)
  const masked = /(?:\*{1,}|(?<![a-z])x+|•{2,}|#)\s*(\d{4})\b/gi;
  let m;
  while ((m = masked.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 18), m.index);
    if (/(حساب|الحساب|account|a\/c|acc)[^\n]*$/i.test(before) && !/(بطاقة|بطاقه|card)[^\n]*$/i.test(before)) continue;
    // رقم بعد "من:" أو "إلى:" في سطر بلا كلمة بطاقة = رقم حساب
    if (/(?:^|[^\p{L}])(?:من|إلى|الى|الي|from|to)\s*[:：]?\s*$/iu.test(before) && !/(بطاقة|بطاقه|card|مدى|mada)[^\n]*$/i.test(before)) continue;
    last4 = m[1];
    break;
  }
  if (!last4) {
    m = t.match(/(?:بطاقة|بطاقه|البطاقة|card|مدى|mada|visa|فيزا|ماستر|mastercard)[^\d\n]{0,25}?(\d{4})\b(?![\d/.-])/i);
    if (m) last4 = m[1];
  }
  let cardType = null;
  if (/مدى|mada|مدي/i.test(t)) cardType = 'mada';
  else if (/[اإأ]ئتمان|credit\s*card|بطاقة الائتمان/i.test(t)) cardType = 'credit';
  else if (/مسبقة الدفع|prepaid/i.test(t)) cardType = 'prepaid';
  let network = null;
  if (/visa|فيزا/i.test(t)) network = 'Visa';
  else if (/master\s*card|ماستر/i.test(t)) network = 'Mastercard';
  const applePay = /apple\s*pay|[اأآ]بل\s*باي|(?:مدى|مدي|mada|فيزا|visa|ماستر|master\w*|[اإأ]ئتمانية)\s*[-–_/]?\s*(?:[اأآ]بل|apple)(?![\p{L}])/iu.test(t);
  return { last4, cardType, network, applePay };
}

function extractAccountLast4(t) {
  const m = t.match(/(?:حساب|الحساب|account|a\/c|acc)\s*(?:رقم)?\s*[:：]?\s*(?:\*{1,}|x{2,}|•{1,})?\s*(\d{3,4})\b/i);
  return m ? m[1] : null;
}

/** تحديد نوع العملية من الكلمات المفتاحية. يعيد null إذا لم يتضح */
export function detectKind(t) {
  const s = t.toLowerCase();
  if (/استرداد|مسترد|استرجاع|refund|reversal|reversed|عكس عملية/.test(s)) return 'refund';
  if (/سداد\s*(?:مستحقات\s*)?(?:بطاقة|البطاقة)\s*(?:ال)?ائتمان|credit\s*card\s*payment|card\s*payment\s*received|سداد البطاقة/.test(s)) return 'card_payment';
  if (/سحب|صراف|atm|withdraw|cash\s*withdrawal/.test(s)) return 'withdrawal';
  if (/راتب|salary|payroll/.test(s)) return 'salary';
  if (/حوالة\s*واردة|حواله\s*وارده|تحويل\s*وارد|واردة|incoming|received|credited|إيداع|ايداع|deposit/.test(s)) return 'deposit';
  if (/سداد\s*فاتورة|سداد\s*فواتير|sadad|bill\s*payment|فاتورة/.test(s)) return 'bill';
  if (/حوالة|حواله|تحويل|transfer|صادرة|outgoing|sent/.test(s)) return 'transfer_out';
  if (/شراء|مشتريات|نقاط\s*البيع|نقاط\s*بيع|purchase|pos\b|apple\s*pay|ابل\s*باي|أبل\s*باي|مدفوعات|دفع|خصم|debited|spent|online/.test(s)) return 'purchase';
  return null;
}

export const KIND_LABELS = {
  purchase: 'شراء',
  deposit: 'إيداع',
  salary: 'إيداع راتب',
  withdrawal: 'سحب نقدي',
  transfer_out: 'تحويل صادر',
  refund: 'استرداد',
  card_payment: 'سداد بطاقة ائتمانية',
  bill: 'سداد فاتورة',
};

/** استخراج الحقول الخام من رسالة واحدة (بدون أي تخمين) */
export function extractFields(text, refDate = new Date()) {
  const t = toLatinDigits(text).replace(/[‘’`´]/g, "'").replace(/ /g, ' ');
  const avail = extractAvailable(t);
  const bal = extractBalance(avail ? t.replace(avail.span, ' ') : t);
  const amt = extractAmount(t, bal?.span, avail?.span);
  const dt = extractDate(t, refDate);
  const time = extractTime(t);
  const card = extractCard(t);
  const ft = extractFromTo(t);
  let kind = detectKind(t);
  // رسالة فيها حساب مصدر وحساب مستفيد بدون كلمة نوع = تحويل
  if (!kind && ft.from && ft.to) kind = 'transfer_out';

  // الجهة: للمشتريات "لدى/من/عند/at"، للتحويل الصادر "إلى/لـ/to"، للوارد "من/from"
  let merchantRaw = null;
  let counterparty = null;
  if (kind === 'transfer_out' || kind === 'bill' || kind === 'card_payment') {
    counterparty = labeledValue(t, 'إلى|الى|لـ|المستفيد|المستفيد\\s*:|to|beneficiary|biller|المفوتر|الجهة');
  } else if (kind === 'deposit' || kind === 'salary') {
    counterparty = labeledValue(t, 'من|المرسل|المحول|from|sender|by');
  }
  merchantRaw = labeledValue(t, 'لدى|عند|التاجر|المتجر|اسم التاجر|merchant|at|في متجر|من متجر');
  if (!merchantRaw && (kind === 'purchase' || kind === 'refund' || kind === null)) merchantRaw = labeledValue(t, 'من|from');
  if (merchantRaw && /^(?:\*|x+\d|x{2,}|حساب|account)/i.test(merchantRaw)) merchantRaw = null;
  if (counterparty && /^(?:(?:بطاقة|بطاقه|البطاقة|card)\s*)?(?:\*|x+\d|x{2,}|•)/i.test(counterparty)) counterparty = null;

  const location = labeledValue(t, 'الموقع|المدينة|المكان|location|city');
  const accountLast4 = extractAccountLast4(t) || ft.from;

  const f = {
    kind,
    amount: amt?.value ?? null,
    currency: amt?.currency ?? null,
    date: dt?.date ?? null,
    dateAmbiguous: !!dt?.ambiguous,
    dateAlternatives: dt?.alternatives || null,
    time,
    merchantRaw,
    counterparty,
    location,
    cardLast4: card.last4,
    cardType: card.cardType,
    network: card.network,
    applePay: card.applePay,
    accountLast4,
    toAccountLast4: ft.to,
    balanceAfter: bal?.value ?? null,
    balanceCurrency: bal?.currency ?? null,
    availableAfter: avail?.value ?? null,
  };
  return f;
}

/* ------------------------------------------------------------------ */
/* 3) مطابقة المحل والحساب واقتراح التصنيف (من بيانات المستخدم وتعلّمه)  */
/* ------------------------------------------------------------------ */
// هيكل صوتي تقريبي للاسم بحروف لاتينية بدون حروف العلة: "النبراس" و "ALNEBRAS" كلاهما "lnbrs"
const AR2LAT = { ا: '', ب: 'b', ت: 't', ث: 's', ج: 'j', ح: '', خ: 'k', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 's', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: '', غ: 'j', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: '', و: '', ي: '', ء: '' };
export function skeleton(s) {
  const n = normalize(s);
  let out = '';
  for (const ch of n) {
    if (ch in AR2LAT) out += AR2LAT[ch];
    else if (/[a-z]/.test(ch)) out += ({ a: '', e: '', i: '', o: '', u: '', y: '', w: '', h: '', q: 'k', c: 'k', g: 'j', v: 'f', p: 'b', x: 'ks' })[ch] ?? ch;
  }
  return out.replace(/(.)\1+/g, '$1');
}
const hasArabic = (s) => /[\u0600-\u06FF]/.test(s);
const hasLatin = (s) => /[A-Za-z]/.test(s);

export function matchMerchant(merchants, raw) {
  if (!raw) return null;
  const n = normalize(raw);
  if (!n) return null;
  let best = null;
  let bestScore = 0;
  for (const m of merchants) {
    for (const name of [m.name, ...(m.aliases || [])]) {
      const a = normalize(name);
      if (!a || a.length < 2) continue;
      let score = 0;
      if (a === n) score = 1000 + a.length;
      else if (a.length >= 3 && n.includes(a)) score = 500 + a.length; // "MCDONALDS RIYADH 123" يحتوي "mcdonalds"
      else if (n.length >= 4 && a.includes(n)) score = 300 + n.length;
      // عند التعادل يُفضَّل المحل الذي علّمه المستخدم مؤخراً
      if (score > bestScore || (score && score === bestScore && (m.updatedAt || 0) > (best.updatedAt || 0))) {
        bestScore = score;
        best = m;
      }
    }
  }
  if (best) return best;
  // مطابقة تقريبية بين الكتابة العربية والإنجليزية (أضعف من المطابقة المباشرة)
  const rs = skeleton(raw);
  if (rs.length < 4) return null;
  for (const m of merchants) {
    for (const name of [m.name, ...(m.aliases || [])]) {
      if (!((hasArabic(name) && hasLatin(raw)) || (hasLatin(name) && hasArabic(raw)))) continue;
      const ms = skeleton(name);
      if (ms.length < 4) continue;
      let score = 0;
      if (ms === rs) score = 200 + ms.length;
      else if (ms.includes(rs) || rs.includes(ms)) score = 100 + Math.min(ms.length, rs.length);
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
  }
  if (best) best = { ...best, approximate: true };
  return best;
}

export function matchCard(cards, last4) {
  if (!last4) return null;
  return cards.find((c) => c.last4 && String(c.last4).slice(-4) === last4) || null;
}

export function matchAccountByNumber(accounts, last4) {
  if (!last4) return null;
  const byNumber = accounts.find((a) => a.number && String(toLatinDigits(a.number)).replace(/\D/g, '').endsWith(last4));
  if (byNumber) return byNumber;
  // الرقم مكتوب داخل اسم الحساب، مثل "الحساب الجاري 2001"
  const re = new RegExp(String.raw`(?<!\d)\d*` + last4 + String.raw`(?!\d)`);
  const byName = accounts.filter((a) => re.test(toLatinDigits(a.name || '')));
  return byName.length === 1 ? byName[0] : null;
}

/** يبني مسودة عملية من الحقول المستخرجة + سياق المستخدم */
export function buildDraft(f, ctx) {
  const { merchants = [], cards = [], accounts = [], uncatExp, uncatInc, catIds = {} } = ctx;
  const card = matchCard(cards, f.cardLast4);
  let account = card ? accounts.find((a) => a.id === card.accountId) : null;
  if (!account) account = matchAccountByNumber(accounts, f.accountLast4);
  // إيداع/راتب "إلى: XXX2001" بدون حساب مصدر: الحساب المستلم هو حسابك
  if (!account && !f.accountLast4 && f.toAccountLast4 && ['deposit', 'salary', 'refund'].includes(f.kind)) account = matchAccountByNumber(accounts, f.toAccountLast4);
  const notes = [];

  let type = null;
  let categoryId = null;
  let toAccountId = null;
  let method = null;
  let merchant = null;
  let payee = null;

  if (f.applePay) method = 'applepay';
  else if (f.cardLast4 || f.cardType) method = 'card';

  switch (f.kind) {
    case 'purchase':
    case 'bill': {
      type = 'expense';
      const raw = f.merchantRaw || f.counterparty;
      merchant = matchMerchant(merchants, raw);
      categoryId = merchant ? merchant.categoryId : uncatExp;
      if (!merchant && raw) notes.push('لم يتم التعرف على المحل — سيُوضع في "غير مصنف" ما لم تختر تصنيفاً.');
      if (merchant?.approximate) notes.push(`تعرّف تقريبي: "${raw}" ← "${merchant.name}". تأكد أنه نفس المحل؛ عند الحفظ سيُحفظ "${raw}" كاسم بديل.`);
      if (f.kind === 'bill' && !method) method = 'bank_transfer';
      break;
    }
    case 'refund': {
      type = 'income';
      categoryId = catIds.refund || uncatInc;
      merchant = matchMerchant(merchants, f.merchantRaw);
      break;
    }
    case 'salary':
      type = 'income';
      categoryId = catIds.salary || uncatInc;
      payee = f.counterparty;
      break;
    case 'deposit': {
      type = 'income';
      // إن كان المرسل أحد حساباتك فهو تحويل داخلي
      const fromOwn = f.toAccountLast4 ? matchAccountByNumber(accounts, f.accountLast4) : null;
      const own = fromOwn || (f.counterparty && accounts.find((a) => normalize(a.name) === normalize(f.counterparty)));
      if (fromOwn && f.toAccountLast4) account = matchAccountByNumber(accounts, f.toAccountLast4) || account;
      if (own && account && own.id !== account.id) {
        type = 'transfer';
        toAccountId = account.id;
        account = own;
      } else {
        categoryId = /حوالة|حواله|تحويل|transfer/i.test(f.counterparty || '') ? catIds.incoming : uncatInc;
        if (f.counterparty) categoryId = catIds.incoming || uncatInc;
        payee = f.counterparty;
      }
      if (!method) method = 'bank_transfer';
      break;
    }
    case 'withdrawal': {
      type = 'transfer';
      const cash = accounts.find((a) => a.type === 'cash' && !a.archived);
      toAccountId = cash?.id || null;
      notes.push('السحب النقدي يُسجَّل تحويلاً من الحساب إلى محفظة الكاش (ليس مصروفاً).');
      break;
    }
    case 'card_payment': {
      type = 'transfer';
      const credit = card?.type === 'credit' ? accounts.find((a) => a.id === card.accountId) : null;
      if (credit) {
        // الرسالة صادرة بخصوص البطاقة الائتمانية نفسها: الوجهة هي حساب البطاقة
        toAccountId = credit.id;
        // المصدر هو "من حساب *1205" إن وُجد
        const src = matchAccountByNumber(accounts.filter((a) => a.id !== credit.id), f.accountLast4);
        account = src || null;
        if (!src && f.accountLast4) notes.push(`الحساب المنتهي بـ ${f.accountLast4} (الذي تم السداد منه) غير معرّف. اكتب ${f.accountLast4} في خانة «رقم أو وصف» للحساب، أو في اسمه، ليُعرف تلقائياً.`);
      } else {
        const creditAccs = accounts.filter((a) => a.type === 'credit' && !a.archived);
        if (creditAccs.length === 1) toAccountId = creditAccs[0].id;
      }
      notes.push('سداد البطاقة الائتمانية تحويل داخلي ولا يُحتسب مصروفاً جديداً.');
      method = 'bank_transfer';
      break;
    }
    case 'transfer_out': {
      const own = matchAccountByNumber(accounts, f.toAccountLast4)
        || (f.counterparty && accounts.find((a) => normalize(a.name) === normalize(f.counterparty)));
      if (own) {
        type = 'transfer';
        toAccountId = own.id;
        if (own.id === account?.id) account = null;
      } else if (f.toAccountLast4 && !f.counterparty) {
        // تحويل إلى رقم حساب غير معروف: غالباً بين حساباتك — نتركه تحويلاً ليختار المستخدم الحساب
        type = 'transfer';
        notes.push(`الحساب المستلم المنتهي بـ ${f.toAccountLast4} غير معرّف. أضف رقمه في إعدادات الحساب ليُعرف تلقائياً، أو غيّر النوع إلى مصروف إن كان لشخص آخر.`);
      } else {
        type = 'expense';
        merchant = matchMerchant(merchants, f.counterparty);
        categoryId = merchant ? merchant.categoryId : uncatExp;
        payee = merchant ? null : f.counterparty;
        notes.push('تحويل صادر لجهة خارجية: سُجّل كمصروف. إن كان إلى أحد حساباتك غيّر النوع إلى "تحويل بين الحسابات".');
      }
      method = 'bank_transfer';
      break;
    }
    default:
      break;
  }

  if (f.currency && account && account.currency && f.currency !== account.currency) {
    notes.push(`العملية بعملة ${f.currency} والحساب بعملة ${account.currency}. تأكد من المبلغ المخصوم بعملة الحساب.`);
  }
  if (f.dateAmbiguous) notes.push('صيغة التاريخ في الرسالة تحتمل أكثر من قراءة — تأكد من التاريخ.');
  if (f.accountLast4 && !account && !card && type) notes.push(`الحساب المنتهي بـ ${f.accountLast4} غير معرّف. أضف رقم الحساب في "الحسابات" ليُربط تلقائياً.`);
  if (f.cardLast4 && !card) notes.push(`البطاقة المنتهية بـ ${f.cardLast4} غير معرّفة. أضفها في "الحسابات والبطاقات" ليتم ربطها تلقائياً.`);

  return {
    type,
    amount: f.amount,
    currency: f.currency,
    date: f.date,
    time: f.time,
    categoryId,
    merchantId: merchant?.id || null,
    merchantRaw: f.merchantRaw || (type === 'expense' ? f.counterparty : null),
    payee,
    accountId: account?.id || null,
    toAccountId,
    cardId: card?.id || null,
    method,
    location: f.location,
    balanceAfter: f.balanceAfter,
    availableAfter: f.availableAfter ?? null,
    notes,
  };
}

/** الحقول المعروضة للمستخدم: ما تم التعرف عليه وما لم يُذكر */
export function fieldReport(f) {
  const list = [
    ['المبلغ', f.amount != null],
    ['نوع العملية', !!f.kind],
    ['التاريخ', !!f.date],
    ['الوقت', !!f.time],
    ['المحل/الجهة', !!(f.merchantRaw || f.counterparty)],
    ['الموقع', !!f.location],
    ['آخر 4 أرقام', !!f.cardLast4],
    ['وسيلة الدفع', !!(f.cardType || f.applePay || f.network)],
    ['العملة', !!f.currency],
    ['الرصيد بعد العملية', f.balanceAfter != null || f.availableAfter != null],
  ];
  return { found: list.filter((x) => x[1]).map((x) => x[0]), missing: list.filter((x) => !x[1]).map((x) => x[0]) };
}

/** بصمة الرسالة لمنع التكرار: نص مطبّع بدون مسافات */
export function messageFingerprint(text) {
  return toLatinDigits(text).replace(/\s+/g, ' ').trim().toLowerCase();
}

/** التحليل الكامل لنص ملصوق (قد يحوي عدة رسائل) */
export function parseMessages(text, ctx, refDate = new Date()) {
  return splitMessages(text).map((raw) => {
    const fields = extractFields(raw, refDate);
    const draft = buildDraft(fields, ctx);
    return { raw, fingerprint: messageFingerprint(raw), fields, draft, report: fieldReport(fields), understood: fields.amount != null };
  });
}
