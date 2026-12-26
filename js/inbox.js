// صندوق الوارد التلقائي: اختصار الآيفون يضع كل رسالة بنكية في Issue داخل مستودع GitHub خاص،
// والتطبيق يسحبها عند فتحه: الواضحة تُحفظ، وغير الواضحة تنتظر المراجعة، ثم تُغلق الرسالة في الصندوق.
import { S, isDuplicateFingerprint, saveTx, setSetting, similarTx } from './state.js';
import { UNCAT_EXP, UNCAT_INC } from './seed.js';
import { messageFingerprint, parseMessages } from './parser.js';
import { nowTime, pad, ymd } from './util.js';
import { TxForm } from './ui.js';
import { cleanBody, isOtp, reviewReason } from './inbox-rules.js';

const API = 'https://api.github.com';
export const inboxReady = () => !!(S.settings.inboxRepo && S.settings.inboxToken);

async function gh(path, { token = S.settings.inboxToken, method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('لا يوجد اتصال بالصندوق'), { offline: true });
  }
  if (res.status === 401) throw new Error('مفتاح الصندوق غير صحيح أو انتهت صلاحيته');
  if (res.status === 403 || res.status === 404) throw new Error('المفتاح لا يملك صلاحية على مستودع الصندوق (Issues: Read and write)');
  if (!res.ok) throw new Error('خطأ من GitHub: ' + res.status);
  return res.json();
}

/** التحقق قبل حفظ الإعداد: المستودع موجود وخاص، والمفتاح يقرأ ويكتب الرسائل */
export async function verifyInbox(repo, token) {
  const info = await gh(`/repos/${repo}`, { token });
  if (info.private !== true) throw new Error('هذا المستودع عام ويراه الجميع! اجعله خاصاً (Private) أولاً');
  if (info.has_issues === false) throw new Error('ميزة Issues موقفة في المستودع. فعّلها من إعداداته');
  const t = await gh(`/repos/${repo}/issues`, { token, method: 'POST', body: { title: 'اختبار الاتصال', body: '' } });
  await gh(`/repos/${repo}/issues/${t.number}`, { token, method: 'PATCH', body: { state: 'closed' } });
}

/** سياق المحلل من بيانات المستخدم */
export function parserContext() {
  const ctx = {
    merchants: S.merchants, cards: S.cards, accounts: S.accounts.filter((a) => !a.archived),
    uncatExp: UNCAT_EXP, uncatInc: UNCAT_INC,
    catIds: { salary: 'salary', refund: 'refund', incoming: 'incoming' },
  };
  for (const k of Object.keys(ctx.catIds)) if (!S.catMap.has(ctx.catIds[k])) ctx.catIds[k] = UNCAT_INC;
  return ctx;
}

/** القيم الأولية لنموذج العملية من نتيجة تحليل رسالة */
export function draftFromResult(r) {
  const d = r.draft;
  return {
    type: d.type || 'expense',
    amount: d.amount,
    date: d.date || '',
    time: d.time || '',
    categoryId: d.categoryId,
    merchantId: d.merchantId,
    merchantRaw: d.merchantRaw,
    payee: d.payee,
    accountId: d.accountId || '',
    toAccountId: d.toAccountId || '',
    cardId: d.cardId,
    method: d.method || '',
    location: d.location || '',
    balanceAfter: d.balanceAfter,
    origCurrency: r.fields.currency,
    smsText: r.raw,
    smsHash: r.fingerprint,
  };
}

/* ---------------- الرسائل المنتظرة للمراجعة ---------------- */
export const pendingMessages = () => (S.settings.inboxPending || []).filter((p) => !isDuplicateFingerprint(messageFingerprint(p.raw)));
export async function removePending(fingerprint) {
  const cur = S.settings.inboxPending || [];
  const next = cur.filter((p) => messageFingerprint(p.raw) !== fingerprint);
  if (next.length !== cur.length) await setSetting('inboxPending', next);
}
async function addPending(raw, reason) {
  const fp = messageFingerprint(raw);
  const cur = pendingMessages();
  if (cur.some((p) => messageFingerprint(p.raw) === fp)) return;
  await setSetting('inboxPending', [...cur, { raw, reason }]);
}

/** معالجة رسالة واحدة. تُرجع: saved | review | ignored */
async function handle(body, arrived) {
  const raw = cleanBody(body);
  if (!raw || isOtp(raw)) return 'ignored';
  if (isDuplicateFingerprint(messageFingerprint(raw))) return 'ignored';
  const results = parseMessages(raw, parserContext(), arrived);
  if (results.length !== 1) {
    await addPending(raw, 'أكثر من عملية في الرسالة');
    return 'review';
  }
  const r = results[0];
  if (!r.draft.date) {
    // الرسالة بلا تاريخ: نستخدم وقت وصولها الفعلي للصندوق
    r.draft.date = ymd(arrived);
    r.draft.time = r.draft.time || `${pad(arrived.getHours())}:${pad(arrived.getMinutes())}`;
  }
  const draft = draftFromResult(r);
  const reason = reviewReason(r, { accounts: S.accounts, similar: similarTx(draft).length > 0 });
  if (reason) {
    await addPending(raw, reason);
    return 'review';
  }
  try {
    // نفس نموذج الإضافة اليدوية، حتى تُطبَّق نفس القواعد تماماً
    const { tx, learn } = new TxForm(document.createElement('div'), draft, { sms: true }).value();
    if (learn) learn.remember = false;
    tx.source = 'sms';
    tx.auto = true;
    await saveTx(tx, { learn });
    return 'saved';
  } catch (e) {
    await addPending(raw, e.message);
    return 'review';
  }
}

let running = null;
let lastRun = 0;
/** سحب الرسائل الجديدة. force: يتجاهل مهلة 20 ثانية بين كل سحب وآخر */
export function syncInbox({ force = false } = {}) {
  if (!inboxReady()) return Promise.resolve(null);
  if (running) return running;
  if (!force && Date.now() - lastRun < 20_000) return Promise.resolve(null);
  lastRun = Date.now();
  running = run().finally(() => (running = null));
  return running;
}

async function run() {
  const repo = S.settings.inboxRepo;
  const n = { saved: 0, review: 0, ignored: 0 };
  // كل رسالة تُغلق بعد معالجتها، فالصفحة الأولى تتجدد حتى يفرغ الصندوق
  for (let page = 0; page < 10; page++) {
    const list = await gh(`/repos/${repo}/issues?state=open&sort=created&direction=asc&per_page=50`);
    const items = list.filter((i) => !i.pull_request);
    for (const it of items) {
      // الحفظ على الجهاز أولاً ثم الإغلاق: إن انقطع الاتصال بينهما تُكشف كمكررة في المرة القادمة
      n[await handle(it.body, new Date(it.created_at))]++;
      await gh(`/repos/${repo}/issues/${it.number}`, { method: 'PATCH', body: { state: 'closed', title: 'تمت المعالجة', body: '' } });
    }
    if (list.length < 50 || !items.length) break;
  }
  await setSetting('inboxLast', `${ymd(new Date())} ${nowTime()}`);
  return n;
}
