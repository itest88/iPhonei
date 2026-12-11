// سجل العمليات: بحث، تصفية، تجميع حسب اليوم/الشهر/السنة، عرض وتعديل وحذف.
import { S, accCurrency, base, deleteTx } from '../state.js';
import { TX_TYPES, filterTx, sumType } from '../ledger.js';
import { db } from '../db.js';
import { dayName, debounce, fmtDate, fmtMoney, h, monthName, parseMoney } from '../util.js';
import { $, accountOptions, categoryOptions, confirmBox, merchantOptions, methodOptions, modal, toast, txDetailsHTML, txRow } from '../ui.js';

const F = { q: '', type: '', from: '', to: '', categoryId: '', merchantId: '', accountId: '', method: '', min: '', max: '', group: 'day' };

export function render(el, params = {}) {
  // تطبيق مرشحات قادمة من الرابط (مثل الضغط على حساب)
  if (params.account !== undefined) Object.assign(F, { accountId: params.account });
  if (params.cat !== undefined) Object.assign(F, { categoryId: params.cat });
  if (params.merchant !== undefined) Object.assign(F, { merchantId: params.merchant });

  const advCount = ['from', 'to', 'categoryId', 'merchantId', 'accountId', 'method', 'min', 'max'].filter((k) => F[k]).length;
  el.innerHTML = `
  <div class="page-head"><h2>العمليات</h2><a class="btn primary sm" href="#/add">+ إضافة</a></div>
  <div class="searchbar">
    <input type="search" id="q" placeholder="ابحث باسم المحل أو المبلغ أو الملاحظة…" value="${h(F.q)}">
    <button class="btn ${advCount ? 'primary' : ''} sm" id="advBtn">تصفية${advCount ? ` (${advCount})` : ''}</button>
  </div>
  <div class="chips">
    ${[['', 'الكل'], ...Object.entries(TX_TYPES).map(([k, v]) => [k, v.label])]
      .map(([k, v]) => `<button class="chip ${F.type === k ? 'on' : ''}" data-type="${k}">${v}</button>`).join('')}
    <span class="spacer"></span>
    <select id="group" class="mini" aria-label="التجميع">
      <option value="day" ${F.group === 'day' ? 'selected' : ''}>حسب اليوم</option>
      <option value="month" ${F.group === 'month' ? 'selected' : ''}>حسب الشهر</option>
      <option value="year" ${F.group === 'year' ? 'selected' : ''}>حسب السنة</option>
    </select>
  </div>
  <div class="adv card" id="adv" hidden>
    <div class="grid2">
      <label>من تاريخ<input type="date" name="from" value="${F.from}"></label>
      <label>إلى تاريخ<input type="date" name="to" value="${F.to}"></label>
      <label>التصنيف<select name="categoryId">${categoryOptions(null, F.categoryId, { both: true })}</select></label>
      <label>المحل<select name="merchantId">${merchantOptions(F.merchantId)}</select></label>
      <label>الحساب<select name="accountId">${accountOptions(F.accountId, { includeArchived: true, empty: 'كل الحسابات' })}</select></label>
      <label>وسيلة الدفع<select name="method">${methodOptions(F.method, 'كل الوسائل')}</select></label>
      <label>المبلغ من<input name="min" inputmode="decimal" value="${F.min}"></label>
      <label>المبلغ إلى<input name="max" inputmode="decimal" value="${F.max}"></label>
    </div>
    <div class="row-end"><button class="btn ghost sm" id="clear">مسح المرشحات</button><button class="btn primary sm" id="apply">تطبيق</button></div>
  </div>
  <div id="summary" class="sum-line"></div>
  <div id="list"></div>`;

  const adv = $('#adv', el);
  $('#advBtn', el).onclick = () => (adv.hidden = !adv.hidden);
  $('#q', el).addEventListener('input', debounce((e) => { F.q = e.target.value; draw(); }, 200));
  el.querySelectorAll('[data-type]').forEach((b) => (b.onclick = () => { F.type = b.dataset.type; render(el); }));
  $('#group', el).onchange = (e) => { F.group = e.target.value; draw(); };
  $('#apply', el).onclick = () => {
    adv.querySelectorAll('[name]').forEach((i) => (F[i.name] = i.value));
    render(el);
  };
  $('#clear', el).onclick = () => {
    Object.assign(F, { from: '', to: '', categoryId: '', merchantId: '', accountId: '', method: '', min: '', max: '' });
    location.hash = '#/tx';
    render(el);
  };

  function draw() {
    const list = filterTx(S, {
      ...F,
      min: F.min ? parseMoney(F.min) : null,
      max: F.max ? parseMoney(F.max) : null,
    });
    const cur = base();
    const exp = sumType(list, 'expense'), inc = sumType(list, 'income');
    $('#summary', el).innerHTML = `<span>${list.length} عملية</span><span class="neg">مصروفات ${fmtMoney(exp, cur)}</span><span class="pos">إيرادات ${fmtMoney(inc, cur)}</span>`;
    if (!list.length) {
      $('#list', el).innerHTML = `<div class="empty">لا توجد عمليات مطابقة.</div>`;
      return;
    }
    const keyOf = (t) => (F.group === 'year' ? t.date.slice(0, 4) : F.group === 'month' ? t.date.slice(0, 7) : t.date);
    const label = (k) => (F.group === 'year' ? `سنة ${k}` : F.group === 'month' ? monthName(k) : `${dayName(k)} ${fmtDate(k)}`);
    const groups = new Map();
    list.forEach((t) => {
      const k = keyOf(t);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    });
    const LIMIT = 400;
    let shown = 0;
    let html = '';
    for (const [k, items] of groups) {
      if (shown >= LIMIT) break;
      const e = sumType(items, 'expense'), i = sumType(items, 'income');
      html += `<div class="group-h"><b>${label(k)}</b><span>${e ? `<i class="neg">-${fmtMoney(e, cur, { plain: true })}</i>` : ''} ${i ? `<i class="pos">+${fmtMoney(i, cur, { plain: true })}</i>` : ''}</span></div>
        <div class="tx-list">${items.slice(0, LIMIT - shown).map(txRow).join('')}</div>`;
      shown += items.length;
    }
    if (list.length > LIMIT) html += `<p class="hint center">يُعرض أول ${LIMIT} عملية — استخدم البحث أو التصفية لتضييق النتائج.</p>`;
    $('#list', el).innerHTML = html;
  }
  draw();
}

/** صفحة تفاصيل العملية */
export async function renderDetails(el, id) {
  const t = S.transactions.find((x) => x.id === id);
  if (!t) {
    el.innerHTML = `<div class="empty">العملية غير موجودة. <a href="#/tx">العودة للسجل</a></div>`;
    return;
  }
  const cls = TX_TYPES[t.type].cls;
  el.innerHTML = `
  <div class="page-head"><a class="back" href="#/tx">→ العمليات</a></div>
  <div class="card">
    <div class="det-amt ${cls}">${fmtMoney(t.amount, accCurrency(t.accountId))}</div>
    ${txDetailsHTML(t)}
    <div id="rc"></div>
    <div class="row-end">
      <button class="btn danger ghost" id="del">حذف</button>
      <a class="btn primary" href="#/edit/${t.id}">تعديل</a>
    </div>
  </div>`;
  if (t.hasReceipt) {
    const r = await db.get('receipts', t.id);
    if (r) {
      $('#rc', el).innerHTML = `<h3>الفاتورة</h3><img class="receipt" src="${r.data}" alt="الفاتورة">`;
      $('#rc img', el).onclick = () => modal(`<img class="receipt full" src="${r.data}" alt="">`, { wide: true });
    }
  }
  $('#del', el).onclick = async () => {
    if (await confirmBox('حذف هذه العملية نهائياً؟ سيتم تعديل الأرصدة تلقائياً.', { ok: 'حذف', danger: true })) {
      await deleteTx(t.id);
      toast('تم حذف العملية');
      location.hash = '#/tx';
    }
  };
}
