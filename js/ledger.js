// محرك الحسابات: الأرصدة والمجاميع تُحسب دائماً من سجل العمليات (مصدر الحقيقة الوحيد)
// ولا تُخزَّن، فلا يمكن أن تختلف الأرصدة عن العمليات.
//
// القواعد:
//  مصروف  (expense):  الحساب -= المبلغ            ← يُحتسب في المصروفات
//  إيراد  (income):   الحساب += المبلغ            ← يُحتسب في الإيرادات
//  تحويل  (transfer): المصدر -= المبلغ، الوجهة += المبلغ ← لا يُحتسب مصروفاً ولا إيراداً
//  سداد البطاقة الائتمانية = تحويل من الحساب البنكي إلى حساب البطاقة الائتمانية،
//  فلا يُحتسب مصروفاً مرة ثانية لأن المشتريات سُجّلت مصروفاتٍ وقت الشراء.

import { addMonths, monthKey, monthRange, today, weekStart } from './util.js';

export const TX_TYPES = {
  expense: { label: 'مصروف', icon: '↗', cls: 'neg' },
  income: { label: 'إيراد', icon: '↙', cls: 'pos' },
  transfer: { label: 'تحويل بين الحسابات', icon: '⇄', cls: 'neu' },
};

export const ACCOUNT_TYPES = {
  bank: 'حساب بنكي',
  cash: 'محفظة نقدية (كاش)',
  ewallet: 'محفظة إلكترونية',
  credit: 'بطاقة ائتمانية (حساب التزام)',
  savings: 'حساب ادخار',
  other: 'حساب آخر',
};

export const CARD_TYPES = {
  mada: 'مدى',
  credit: 'بطاقة ائتمانية',
  prepaid: 'بطاقة مسبقة الدفع',
  debit: 'بطاقة خصم (فيزا/ماستر)',
};

export const METHODS = {
  card: 'بطاقة',
  applepay: 'Apple Pay',
  cash: 'نقدي',
  bank_transfer: 'تحويل بنكي',
  other: 'أخرى',
};

/** أثر العملية على رصيد حساب معيّن (بالهللة) */
export function effectOn(tx, accountId) {
  const a = tx.amount || 0;
  if (tx.type === 'expense') return tx.accountId === accountId ? -a : 0;
  if (tx.type === 'income') return tx.accountId === accountId ? a : 0;
  if (tx.type === 'transfer') {
    let e = 0;
    if (tx.accountId === accountId) e -= a;
    if (tx.toAccountId === accountId) e += a;
    return e;
  }
  return 0;
}

export function accountBalance(S, accountId, upTo = null) {
  const acc = S.accounts.find((a) => a.id === accountId);
  let bal = acc ? acc.openingBalance || 0 : 0;
  for (const t of S.transactions) {
    if (upTo && t.date > upTo) continue;
    bal += effectOn(t, accountId);
  }
  return bal;
}

export function allBalances(S, upTo = null) {
  const m = {};
  S.accounts.forEach((a) => (m[a.id] = a.openingBalance || 0));
  for (const t of S.transactions) {
    if (upTo && t.date > upTo) continue;
    if (t.type === 'expense' && t.accountId in m) m[t.accountId] -= t.amount;
    else if (t.type === 'income' && t.accountId in m) m[t.accountId] += t.amount;
    else if (t.type === 'transfer') {
      if (t.accountId in m) m[t.accountId] -= t.amount;
      if (t.toAccountId in m) m[t.toAccountId] += t.amount;
    }
  }
  return m;
}

/** صافي الأصول بعملة الأساس: مجموع الأرصدة (البطاقات الائتمانية رصيدها سالب = مديونية) */
export function netWorth(S, base = 'SAR', upTo = null) {
  const b = allBalances(S, upTo);
  let assets = 0, liabilities = 0;
  for (const a of S.accounts) {
    if (a.archived || (a.currency || 'SAR') !== base) continue;
    const v = b[a.id] || 0;
    if (v >= 0) assets += v;
    else liabilities += -v;
  }
  return { assets, liabilities, net: assets - liabilities, balances: b };
}

/* ---------------- التصنيفات ---------------- */
export function catById(S, id) {
  return S.catMap?.get(id) || S.categories.find((c) => c.id === id);
}
export function childrenOf(S, parentId, kind) {
  return S.categories
    .filter((c) => (c.parentId || null) === (parentId || null) && (!kind || c.kind === kind))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'ar'));
}
export function descendants(S, id) {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of S.categories) if (c.parentId && out.has(c.parentId) && !out.has(c.id)) { out.add(c.id); grew = true; }
  }
  return out;
}
export function rootOf(S, id) {
  let c = catById(S, id);
  let guard = 0;
  while (c && c.parentId && guard++ < 10) c = catById(S, c.parentId);
  return c;
}
export function catPath(S, id) {
  const parts = [];
  let c = catById(S, id);
  let guard = 0;
  while (c && guard++ < 10) {
    parts.unshift(c);
    c = c.parentId ? catById(S, c.parentId) : null;
  }
  return parts;
}
export const catPathText = (S, id) => catPath(S, id).map((c) => c.name).join(' ← ');

/* ---------------- التصفية والتجميع ---------------- */
export function filterTx(S, f = {}) {
  const catSet = f.categoryId ? descendants(S, f.categoryId) : null;
  const q = (f.q || '').trim().toLowerCase();
  const merchName = (t) => (t.merchantId ? S.merchMap?.get(t.merchantId)?.name || '' : '');
  return S.transactions
    .filter((t) => {
      if (f.from && t.date < f.from) return false;
      if (f.to && t.date > f.to) return false;
      if (f.type && t.type !== f.type) return false;
      if (catSet && !catSet.has(t.categoryId)) return false;
      if (f.merchantId && t.merchantId !== f.merchantId) return false;
      if (f.accountId && t.accountId !== f.accountId && t.toAccountId !== f.accountId) return false;
      if (f.method && t.method !== f.method) return false;
      if (f.cardId && t.cardId !== f.cardId) return false;
      if (f.min != null && t.amount < f.min) return false;
      if (f.max != null && t.amount > f.max) return false;
      if (q) {
        const hay = [merchName(t), t.merchantRaw, t.payee, t.note, t.location, (t.amount / 100).toFixed(2)]
          .filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.createdAt || 0) - (a.createdAt || 0));
}

export function sumType(list, type) {
  return list.reduce((s, t) => (t.type === type ? s + t.amount : s), 0);
}

/** تجميع حسب التصنيف الرئيسي (level='root') أو التصنيف المباشر */
export function groupByCategory(S, list, type = 'expense', level = 'root') {
  const m = new Map();
  for (const t of list) {
    if (t.type !== type) continue;
    const c = level === 'root' ? rootOf(S, t.categoryId) : catById(S, t.categoryId);
    const key = c?.id || '?';
    const cur = m.get(key) || { id: key, name: c?.name || 'غير مصنف', color: c?.color || '#999', icon: c?.icon || '❔', total: 0, count: 0 };
    cur.total += t.amount;
    cur.count++;
    m.set(key, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

export function groupByMerchant(S, list, type = 'expense') {
  const m = new Map();
  for (const t of list) {
    if (t.type !== type) continue;
    const mer = t.merchantId ? S.merchMap?.get(t.merchantId) : null;
    const name = mer?.name || t.merchantRaw || t.payee || 'بدون جهة';
    const key = mer?.id || 'raw:' + name;
    const cur = m.get(key) || { id: key, name, total: 0, count: 0 };
    cur.total += t.amount;
    cur.count++;
    m.set(key, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

export function groupByAccount(S, list, type = 'expense') {
  const m = new Map();
  for (const t of list) {
    if (t.type !== type) continue;
    const a = S.accounts.find((x) => x.id === t.accountId);
    const cur = m.get(t.accountId) || { id: t.accountId, name: a?.name || '—', total: 0, count: 0 };
    cur.total += t.amount;
    cur.count++;
    m.set(t.accountId, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** سلسلة شهرية: المصروفات والإيرادات لكل شهر */
export function monthlySeries(S, months = 6, endYm = monthKey(today()), f = {}) {
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const ym = addMonths(endYm, -i);
    const { from, to } = monthRange(ym);
    const list = filterTx(S, { ...f, from, to });
    out.push({ ym, expense: sumType(list, 'expense'), income: sumType(list, 'income') });
  }
  return out;
}

/** تطور صافي الرصيد في نهاية كل شهر */
export function balanceSeries(S, months = 12, base = 'SAR') {
  const end = monthKey(today());
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const ym = addMonths(end, -i);
    const upTo = i === 0 ? today() : monthRange(ym).to;
    out.push({ ym, value: netWorth(S, base, upTo).net });
  }
  return out;
}

export function periodTotals(S, weekStartDay = 0) {
  const d = today();
  const ym = monthKey(d);
  const yr = d.slice(0, 4);
  const exp = (from, to) => sumType(filterTx(S, { from, to, type: 'expense' }), 'expense');
  return {
    day: exp(d, d),
    week: exp(weekStart(d, weekStartDay), d),
    month: exp(`${ym}-01`, d),
    year: exp(`${yr}-01-01`, d),
  };
}

/* ---------------- الميزانيات ---------------- */
export function budgetUsage(S, ym = monthKey(today())) {
  const { from, to } = monthRange(ym);
  const monthTx = filterTx(S, { from, to, type: 'expense' });
  return S.budgets
    .map((b) => {
      const set = descendants(S, b.categoryId);
      const spent = monthTx.reduce((s, t) => (set.has(t.categoryId) ? s + t.amount : s), 0);
      const pct = b.amount > 0 ? (spent / b.amount) * 100 : 0;
      const cat = catById(S, b.categoryId);
      return { ...b, cat, spent, pct, remaining: b.amount - spent, level: pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'ok' };
    })
    .sort((a, b) => b.pct - a.pct);
}

/* ---------------- كشف التكرار ---------------- */
export function findSimilar(S, cand) {
  return S.transactions.filter(
    (t) =>
      t.id !== cand.id &&
      t.amount === cand.amount &&
      t.date === cand.date &&
      t.type === cand.type &&
      (!cand.time || !t.time || t.time === cand.time) &&
      (!cand.merchantRaw || !t.merchantRaw || t.merchantRaw === cand.merchantRaw)
  );
}

/* ---------------- التحقق من صحة العملية ---------------- */
export function validateTx(S, t) {
  const errs = [];
  if (!TX_TYPES[t.type]) errs.push('نوع العملية مطلوب');
  if (!Number.isInteger(t.amount) || t.amount <= 0) errs.push('المبلغ يجب أن يكون أكبر من صفر');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) errs.push('التاريخ مطلوب');
  if (!t.accountId || !S.accounts.some((a) => a.id === t.accountId)) errs.push(t.type === 'transfer' ? 'حساب المصدر مطلوب' : 'الحساب مطلوب');
  if (t.type === 'transfer') {
    if (!t.toAccountId || !S.accounts.some((a) => a.id === t.toAccountId)) errs.push('الحساب المستلم مطلوب');
    if (t.toAccountId === t.accountId) errs.push('لا يمكن التحويل إلى نفس الحساب');
  } else if (!t.categoryId) errs.push('التصنيف مطلوب');
  return errs;
}
