// حالة التطبيق في الذاكرة + عمليات الحفظ التي تحافظ على سلامة البيانات.
import { db } from './db.js';
import { UNCAT_EXP, UNCAT_INC } from './seed.js';
import { budgetUsage, catById, findSimilar, validateTx } from './ledger.js';
import { monthKey, normalize, uid, fmtMoney } from './util.js';

export const S = {
  accounts: [],
  cards: [],
  categories: [],
  merchants: [],
  transactions: [],
  budgets: [],
  settings: {},
  catMap: new Map(),
  merchMap: new Map(),
};

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);

export async function load() {
  const [accounts, cards, categories, merchants, transactions, budgets, settings] = await Promise.all(
    ['accounts', 'cards', 'categories', 'merchants', 'transactions', 'budgets', 'settings'].map((s) => db.all(s))
  );
  Object.assign(S, { accounts, cards, categories, merchants, transactions, budgets });
  S.accounts.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || 0) - (b.createdAt || 0));
  S.settings = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  S.catMap = new Map(categories.map((c) => [c.id, c]));
  S.merchMap = new Map(merchants.map((m) => [m.id, m]));
  listeners.forEach((fn) => fn());
}

export const base = () => S.settings.baseCurrency || 'SAR';
export const activeAccounts = () => S.accounts.filter((a) => !a.archived);
export const accName = (id) => S.accounts.find((a) => a.id === id)?.name || '—';
export const accCurrency = (id) => S.accounts.find((a) => a.id === id)?.currency || base();
export const uncat = (kind) => (kind === 'income' ? UNCAT_INC : UNCAT_EXP);

export async function setSetting(key, value) {
  await db.setSetting(key, value);
  S.settings[key] = value;
}

/** البحث عن محل بالاسم أو الأسماء البديلة (مطابقة تامة بعد التطبيع) */
export function findMerchantByName(name) {
  const n = normalize(name);
  if (!n) return null;
  return S.merchants.find((m) => normalize(m.name) === n || (m.aliases || []).some((a) => normalize(a) === n)) || null;
}

/**
 * حفظ عملية (جديدة أو معدّلة) مع التعلّم من اختيار المستخدم.
 * learn = { merchantName, raw, remember }
 *  - merchantName: اسم المحل كما كتبه/اختاره المستخدم
 *  - raw: الاسم كما ورد في رسالة البنك (يُضاف كاسم بديل ليتعرف عليه مستقبلاً)
 *  - remember: تحديث التصنيف الافتراضي للمحل باختيار المستخدم
 */
export async function saveTx(input, { learn = null, receipt = undefined } = {}) {
  const now = Date.now();
  const tx = { ...input };
  const ops = [];

  if (tx.type === 'transfer') {
    tx.categoryId = null;
    tx.merchantId = null;
  } else {
    tx.toAccountId = null;
    if (!tx.categoryId) tx.categoryId = uncat(tx.type);
  }

  // ---- التعلّم: ربط المحل وتذكّر التصنيف ----
  if (tx.type !== 'transfer' && learn) {
    const name = (learn.merchantName || '').trim();
    let m = tx.merchantId ? S.merchMap.get(tx.merchantId) : null;
    if (!m && name) m = findMerchantByName(name);
    if (!m && name) {
      m = { id: uid(), name, aliases: [], categoryId: tx.categoryId, createdAt: now };
    }
    if (m) {
      m = { ...m, aliases: [...(m.aliases || [])] };
      const cat = catById(S, tx.categoryId);
      const mCat = catById(S, m.categoryId);
      // تذكّر التصنيف إذا اختار المستخدم تصنيفاً مختلفاً (من نفس النوع)
      if (learn.remember !== false && cat && tx.categoryId !== m.categoryId && (!mCat || mCat.kind === cat.kind || mCat.system)) {
        m.categoryId = tx.categoryId;
      }
      const raw = (learn.raw || '').trim();
      if (raw && normalize(raw) !== normalize(m.name) && !m.aliases.some((a) => normalize(a) === normalize(raw))) {
        m.aliases.push(raw);
      }
      m.updatedAt = now;
      ops.push({ store: 'merchants', value: m });
      tx.merchantId = m.id;
    }
  }

  const errs = validateTx(S, tx);
  if (errs.length) throw new Error(errs.join('، '));

  if (!tx.id) {
    tx.id = uid();
    tx.createdAt = now;
  }
  tx.updatedAt = now;

  if (receipt !== undefined) {
    if (receipt) {
      ops.push({ store: 'receipts', value: { id: tx.id, data: receipt } });
      tx.hasReceipt = true;
    } else {
      ops.push({ store: 'receipts', op: 'del', id: tx.id });
      tx.hasReceipt = false;
    }
  }
  ops.push({ store: 'transactions', value: tx });
  const prevUsage = tx.type === 'expense' ? budgetUsage(S) : null;
  await db.batch(ops);
  await load();
  if (prevUsage) checkBudgetAlerts(prevUsage, tx);
  return tx;
}

export async function deleteTx(id) {
  await db.batch([
    { store: 'transactions', op: 'del', id },
    { store: 'receipts', op: 'del', id },
  ]);
  await load();
}

export function isDuplicateFingerprint(fp) {
  return S.transactions.find((t) => t.smsHash && t.smsHash === fp) || null;
}
export const similarTx = (t) => findSimilar(S, t);

/* ---------------- تنبيهات الميزانية ---------------- */
let notifyHook = null;
export const setNotifyHook = (fn) => (notifyHook = fn);

async function checkBudgetAlerts(prev, tx) {
  if (monthKey(tx.date) !== monthKey(new Date().toISOString().slice(0, 10))) return;
  const now = budgetUsage(S);
  const sent = S.settings.budgetAlerts || {};
  const ym = monthKey(tx.date);
  let changed = false;
  for (const b of now) {
    const p = prev.find((x) => x.id === b.id);
    for (const th of [100, 80]) {
      const key = `${b.id}:${ym}:${th}`;
      if (b.pct >= th && (!p || p.pct < th || !sent[key]) && !sent[key]) {
        sent[key] = true;
        changed = true;
        const title = th >= 100 ? `تجاوزت ميزانية ${b.cat?.name}` : `وصلت 80% من ميزانية ${b.cat?.name}`;
        const body = `صرفت ${fmtMoney(b.spent, base())} من ${fmtMoney(b.amount, base())} (${Math.round(b.pct)}%)`;
        notifyHook?.(title, body, th >= 100 ? 'error' : 'warn');
        break;
      }
    }
  }
  if (changed) await setSetting('budgetAlerts', sent);
}
