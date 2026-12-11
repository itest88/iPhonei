// الميزانيات الشهرية لكل تصنيف مع نسب الاستهلاك والتنبيهات.
import { S, base, load } from '../state.js';
import { db } from '../db.js';
import { budgetUsage, catPath } from '../ledger.js';
import { addMonths, fmtMoney, h, minorToInput, monthKey, monthName, parseMoney, today, uid } from '../util.js';
import { $, categoryOptions, confirmBox, modal, toast } from '../ui.js';

let ym = null;

export function render(el) {
  const nowYm = monthKey(today());
  if (!ym) ym = nowYm;
  const cur = base();
  const usage = budgetUsage(S, ym);
  const totalB = usage.reduce((s, b) => s + b.amount, 0);
  const totalS = usage.reduce((s, b) => s + b.spent, 0);
  const notif = 'Notification' in window ? Notification.permission : 'unsupported';

  el.innerHTML = `
  <div class="page-head"><h2>الميزانيات</h2><button class="btn primary sm" id="add">+ ميزانية</button></div>
  <div class="month-nav">
    <button class="icon-btn" data-m="-1" aria-label="الشهر السابق">›</button><b>${monthName(ym)}</b>
    <button class="icon-btn" data-m="1" aria-label="الشهر التالي" ${ym >= nowYm ? 'disabled' : ''}>‹</button></div>
  ${usage.length ? `<div class="card"><div class="bud-top"><span>إجمالي الميزانيات</span><b>${fmtMoney(totalS, cur)} / ${fmtMoney(totalB, cur)}</b></div>
    <div class="bar big"><i class="${totalS >= totalB ? 'over' : totalS >= totalB * 0.8 ? 'warn' : 'ok'}" style="width:${Math.min(totalB ? (totalS / totalB) * 100 : 0, 100)}%"></i></div></div>` : ''}
  <div class="bud-list">${usage.map((b) => `
    <div class="card bud" data-id="${b.id}">
      <div class="bud-top"><span>${h(b.cat?.icon || '')} ${h(catPath(S, b.categoryId).map((c) => c.name).join(' ← ') || 'تصنيف محذوف')}</span><b class="${b.level === 'ok' ? '' : b.level === 'warn' ? 'warn-t' : 'neg'}">${Math.round(b.pct)}%</b></div>
      <div class="bar"><i class="${b.level}" style="width:${Math.min(b.pct, 100)}%"></i><span class="mark80"></span></div>
      <div class="bud-foot"><span>صُرف ${fmtMoney(b.spent, cur)} من ${fmtMoney(b.amount, cur)}</span>
        <span class="${b.remaining < 0 ? 'neg' : ''}">${b.remaining >= 0 ? 'المتبقي ' + fmtMoney(b.remaining, cur) : 'تجاوز بـ ' + fmtMoney(-b.remaining, cur)}</span></div>
      ${b.level === 'over' ? '<p class="hint neg">🔴 تجاوزت الميزانية</p>' : b.level === 'warn' ? '<p class="hint warn">🟠 وصلت 80% من الميزانية</p>' : ''}
    </div>`).join('') || '<div class="empty">لم تحدد أي ميزانية. حدد ميزانية شهرية لكل تصنيف (مثل المطاعم 1,000 ريال) وسننبهك عند 80% و100%.</div>'}</div>
  <div class="card"><h3>التنبيهات</h3>
    <p class="hint">يظهر تنبيه داخل التطبيق عند الوصول إلى 80% و100% من أي ميزانية.
    ${notif === 'granted' ? '✓ إشعارات الجهاز مفعّلة.' : notif === 'unsupported' ? 'لتفعيل إشعارات الجهاز على الآيفون أضف التطبيق إلى الشاشة الرئيسية أولاً.' : ''}</p>
    ${notif === 'default' ? '<button class="btn sm" id="notif">تفعيل إشعارات الجهاز</button>' : ''}</div>`;

  el.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { ym = addMonths(ym, +b.dataset.m); render(el); }));
  $('#add', el).onclick = () => form();
  el.querySelectorAll('.bud[data-id]').forEach((c) => (c.onclick = () => form(S.budgets.find((b) => b.id === c.dataset.id))));
  const nb = $('#notif', el);
  if (nb) nb.onclick = async () => { await Notification.requestPermission(); render(el); };

  function form(b = null) {
    const isNew = !b;
    const m = modal(`<h3>${isNew ? 'ميزانية جديدة' : 'تعديل الميزانية'}</h3>
      <form class="form">
        <label>التصنيف<select name="categoryId" required>${categoryOptions('expense', b?.categoryId, { empty: 'اختر التصنيف' })}</select></label>
        <label>المبلغ الشهري<input name="amount" inputmode="decimal" required value="${b ? minorToInput(b.amount) : ''}" placeholder="1000"></label>
        <p class="hint">ميزانية التصنيف الرئيسي تشمل كل تصنيفاته الفرعية.</p>
        <p class="form-err" data-err></p>
        <div class="row-end">${isNew ? '' : '<button type="button" class="btn danger ghost" data-del>حذف</button>'}<button class="btn primary">حفظ</button></div>
      </form>`);
    const f = m.el.querySelector('form');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      const err = m.el.querySelector('[data-err]');
      if (!f.categoryId.value) return (err.textContent = 'اختر التصنيف');
      if (!amount || amount <= 0) return (err.textContent = 'أدخل مبلغاً صحيحاً');
      if (S.budgets.some((x) => x.categoryId === f.categoryId.value && x.id !== b?.id)) return (err.textContent = 'توجد ميزانية لهذا التصنيف');
      await db.put('budgets', { id: b?.id || uid(), categoryId: f.categoryId.value, amount, createdAt: b?.createdAt || Date.now() });
      m.close();
      toast('تم حفظ الميزانية');
      await load();
      render(el);
    };
    if (!isNew)
      m.el.querySelector('[data-del]').onclick = async () => {
        if (!(await confirmBox('حذف هذه الميزانية؟', { ok: 'حذف', danger: true }))) return;
        await db.del('budgets', b.id);
        m.close();
        await load();
        render(el);
      };
  }
}
