// الحسابات والمحافظ والبطاقات ووسائل الدفع.
import { S, base, load } from '../state.js';
import { db } from '../db.js';
import { ACCOUNT_TYPES, CARD_TYPES, allBalances } from '../ledger.js';
import { CURRENCIES, fmtMoney, h, minorToInput, parseMoney, uid } from '../util.js';
import { $, accountOptions, confirmBox, modal, toast } from '../ui.js';

const TYPE_ICON = { bank: '🏦', cash: '💵', ewallet: '📱', credit: '💳', savings: '🐷', other: '📁' };

export function render(el) {
  const bal = allBalances(S);
  const cur = base();
  const active = S.accounts.filter((a) => !a.archived);
  const archived = S.accounts.filter((a) => a.archived);
  const total = active.filter((a) => a.currency === cur).reduce((s, a) => s + (bal[a.id] || 0), 0);
  const credit = active.filter((a) => a.type === 'credit');

  const accCard = (a) => {
    const b = bal[a.id] || 0;
    const owed = a.type === 'credit' ? Math.max(-b, 0) : 0;
    const cards = S.cards.filter((c) => c.accountId === a.id && !c.archived);
    return `<div class="acc card">
      <div class="acc-head">
        <span class="acc-ic">${TYPE_ICON[a.type] || '📁'}</span>
        <div class="acc-name"><b>${h(a.name)}</b><small>${h(ACCOUNT_TYPES[a.type] || '')}${a.institution ? ' · ' + h(a.institution) : ''}${a.number ? ' · ' + h(a.number) : ''}</small></div>
        <div class="acc-bal ${b < 0 ? 'neg' : ''}">${fmtMoney(b, a.currency)}</div>
      </div>
      ${a.type === 'credit' ? `<div class="credit-info"><span>المستحق: <b class="neg">${fmtMoney(owed, a.currency)}</b></span>${a.creditLimit ? `<span>المتاح: <b>${fmtMoney(a.creditLimit + b, a.currency)}</b> من ${fmtMoney(a.creditLimit, a.currency)}</span>` : ''}</div>` : ''}
      ${cards.length ? `<div class="card-chips">${cards.map((c) => `<button class="card-chip" data-card="${c.id}">💳 ${h(c.name)} ${c.last4 ? '•' + h(c.last4) : ''} <small>${h(CARD_TYPES[c.type] || '')} ✎</small></button>`).join('')}</div>` : ''}
      <div class="row wrap acc-actions">
        <a class="btn sm ghost" href="#/tx?account=${a.id}">العمليات</a>
        ${a.type === 'credit'
          ? `<a class="btn sm" href="#/add?type=transfer&to=${a.id}">سداد البطاقة</a>`
          : `<a class="btn sm ghost" href="#/add?type=transfer&from=${a.id}">تحويل</a>`}
        <button class="btn sm ghost" data-edit="${a.id}">تعديل</button>
      </div>
    </div>`;
  };

  el.innerHTML = `
  <div class="page-head"><h2>الحسابات والبطاقات</h2></div>
  <div class="card hero sm"><span>إجمالي الأرصدة (${h(CURRENCIES[cur]?.ar || cur)})</span><div class="hero-amt ${total < 0 ? 'neg' : ''}">${fmtMoney(total, cur)}</div>
    ${credit.length ? `<small>يشمل مديونية البطاقات الائتمانية كرصيد سالب</small>` : ''}</div>
  <div class="row wrap"><button class="btn primary" id="addAcc">+ حساب / محفظة</button><button class="btn" id="addCard">+ بطاقة / وسيلة دفع</button>
    <a class="btn ghost" href="#/add?type=transfer">⇄ تحويل بين الحسابات</a></div>
  <div class="acc-list">${active.map(accCard).join('') || '<div class="empty">أضف حسابك الأول</div>'}</div>
  <div class="page-head sub"><h3>💳 البطاقات ووسائل الدفع (${S.cards.length})</h3><button class="btn sm" data-addcard2>+ بطاقة</button></div>
  <div class="card">${S.cards.length ? `<div class="cards-list">${S.cards.map((c) => {
    const acc = S.accounts.find((a) => a.id === c.accountId);
    return `<div class="card-row">
      <span class="acc-ic sm">💳</span>
      <div class="acc-name"><b>${h(c.name)}${c.last4 ? ' •' + h(c.last4) : ''}</b>
        <small>${h(CARD_TYPES[c.type] || '')}${c.applePay ? ' ·  Apple Pay' : ''} · ${acc ? 'مرتبطة بـ ' + h(acc.name) : '<span class="neg">غير مرتبطة بحساب</span>'}</small></div>
      <button class="btn sm" data-card="${c.id}">✎ تعديل</button></div>`;
  }).join('')}</div>` : '<p class="hint">لم تضف أي بطاقة بعد. أضف بطاقاتك بآخر 4 أرقام لتُربط رسائل البنك بها تلقائياً.</p>'}</div>
  ${archived.length ? `<details class="more"><summary>حسابات مؤرشفة (${archived.length})</summary><div class="acc-list">${archived.map(accCard).join('')}</div></details>` : ''}
  <div class="card"><h3>كيف تُحسب الأرصدة؟</h3>
    <ul class="help">
      <li>الرصيد = الرصيد الافتتاحي + الإيرادات − المصروفات + التحويلات الواردة − التحويلات الصادرة.</li>
      <li>التحويل بين حساباتك لا يُحتسب مصروفاً ولا إيراداً.</li>
      <li>البطاقة الائتمانية حساب التزام: المشتريات بها مصروفات تزيد المستحق، وسدادها <b>تحويل</b> من حسابك البنكي إليها فلا يُحتسب مصروفاً مرة ثانية.</li>
      <li>السحب من الصراف تحويل من الحساب البنكي إلى محفظة الكاش.</li>
    </ul></div>`;

  $('#addAcc', el).onclick = () => accountForm();
  $('#addCard', el).onclick = () => cardForm();
  el.querySelector('[data-addcard2]').onclick = () => cardForm();
  el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => accountForm(S.accounts.find((a) => a.id === b.dataset.edit))));
  el.querySelectorAll('[data-card]').forEach((b) => (b.onclick = () => cardForm(S.cards.find((c) => c.id === b.dataset.card))));

  async function refresh() {
    await load();
    render(el);
  }

  function accountForm(a = null) {
    const isNew = !a;
    a = a || { type: 'bank', currency: base(), openingBalance: 0 };
    const m = modal(`
      <h3>${isNew ? 'إضافة حساب' : 'تعديل الحساب'}</h3>
      <form class="form">
        <label>اسم الحساب<input name="name" required value="${h(a.name || '')}" placeholder="مثال: الراجحي - الحساب الجاري"></label>
        <div class="grid2">
          <label>نوع الحساب<select name="type">${Object.entries(ACCOUNT_TYPES).map(([k, v]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label>البنك أو الجهة<input name="institution" value="${h(a.institution || '')}"></label>
          <label>العملة<select name="currency">${Object.entries(CURRENCIES).map(([k, v]) => `<option value="${k}" ${a.currency === k ? 'selected' : ''}>${k} — ${v.ar}</option>`).join('')}</select></label>
          <label><span data-ob>${a.type === 'credit' ? 'المستحق الحالي على البطاقة (افتتاحي)' : 'الرصيد الافتتاحي'}</span><input name="openingBalance" inputmode="decimal" value="${minorToInput(a.type === 'credit' ? -(a.openingBalance || 0) : a.openingBalance || 0)}"></label>
          <label data-limit ${a.type === 'credit' ? '' : 'hidden'}>الحد الائتماني<input name="creditLimit" inputmode="decimal" value="${a.creditLimit ? minorToInput(a.creditLimit) : ''}"></label>
          <label>رقم أو وصف (اختياري)<input name="number" value="${h(a.number || '')}" placeholder="آخر أرقام الحساب لربط الرسائل"></label>
        </div>
        <label>ملاحظة<input name="note" value="${h(a.note || '')}"></label>
        <p class="hint">💡 اكتب آخر 4 أرقام من رقم الحساب ليتم ربط الرسائل البنكية بهذا الحساب تلقائياً.</p>
        <p class="form-err" data-err></p>
        <div class="row-end">
          ${isNew ? '' : `<button type="button" class="btn danger ghost" data-del>حذف</button><button type="button" class="btn ghost" data-arch>${a.archived ? 'إلغاء الأرشفة' : 'أرشفة'}</button>`}
          <button class="btn primary">حفظ</button>
        </div>
      </form>`);
    const f = m.el.querySelector('form');
    f.type.onchange = () => {
      const c = f.type.value === 'credit';
      m.el.querySelector('[data-limit]').hidden = !c;
      m.el.querySelector('[data-ob]').textContent = c ? 'المستحق الحالي على البطاقة (افتتاحي)' : 'الرصيد الافتتاحي';
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const name = f.name.value.trim();
      if (!name) return (m.el.querySelector('[data-err]').textContent = 'اسم الحساب مطلوب');
      const ob = parseMoney(f.openingBalance.value || '0');
      if (ob == null) return (m.el.querySelector('[data-err]').textContent = 'الرصيد الافتتاحي غير صحيح');
      const hasTx = !isNew && S.transactions.some((t) => t.accountId === a.id || t.toAccountId === a.id);
      if (hasTx && f.currency.value !== a.currency && !(await confirmBox('تغيير عملة حساب له عمليات قد يجعل المبالغ غير متسقة. متابعة؟'))) return;
      const obj = {
        ...a,
        id: a.id || uid(),
        name,
        type: f.type.value,
        institution: f.institution.value.trim(),
        currency: f.currency.value,
        openingBalance: f.type.value === 'credit' ? -ob : ob,
        creditLimit: f.type.value === 'credit' ? parseMoney(f.creditLimit.value || '0') || 0 : 0,
        number: f.number.value.trim(),
        note: f.note.value.trim(),
        order: a.order ?? S.accounts.length,
        createdAt: a.createdAt || Date.now(),
        archived: !!a.archived,
      };
      await db.put('accounts', obj);
      m.close();
      toast('تم حفظ الحساب');
      refresh();
    };
    if (!isNew) {
      m.el.querySelector('[data-arch]').onclick = async () => {
        await db.put('accounts', { ...a, archived: !a.archived });
        m.close();
        refresh();
      };
      m.el.querySelector('[data-del]').onclick = async () => {
        const used = S.transactions.filter((t) => t.accountId === a.id || t.toAccountId === a.id).length;
        if (used) return toast(`لا يمكن حذف حساب عليه ${used} عملية. يمكنك أرشفته بدلاً من ذلك.`, 'warn', 4000);
        if (!(await confirmBox(`حذف الحساب "${a.name}"؟`, { ok: 'حذف', danger: true }))) return;
        const ops = [{ store: 'accounts', op: 'del', id: a.id }, ...S.cards.filter((c) => c.accountId === a.id).map((c) => ({ store: 'cards', op: 'del', id: c.id }))];
        await db.batch(ops);
        m.close();
        refresh();
      };
    }
  }

  function cardForm(c = null) {
    const isNew = !c;
    c = c || { type: 'mada' };
    const m = modal(`
      <h3>${isNew ? 'إضافة بطاقة أو وسيلة دفع' : 'تعديل البطاقة'}</h3>
      <form class="form">
        <label>اسم البطاقة<input name="name" required value="${h(c.name || '')}" placeholder="مثال: مدى الراجحي"></label>
        <div class="grid2">
          <label>النوع<select name="type">${Object.entries(CARD_TYPES).map(([k, v]) => `<option value="${k}" ${c.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label>آخر 4 أرقام<input name="last4" inputmode="numeric" maxlength="4" value="${h(c.last4 || '')}" placeholder="1234"></label>
        </div>
        <label>الحساب المرتبط<select name="accountId" required>${accountOptions(c.accountId)}</select></label>
        <label class="check"><input type="checkbox" name="applePay" ${c.applePay ? 'checked' : ''}> مضافة إلى Apple Pay</label>
        <p class="hint">💳 البطاقة الائتمانية تُربط بحساب من نوع "بطاقة ائتمانية" حتى تُحسب المشتريات كمستحقات ويُعامل سدادها كتحويل.</p>
        <p class="form-err" data-err></p>
        <div class="row-end">${isNew ? '' : '<button type="button" class="btn danger ghost" data-del>حذف</button>'}<button class="btn primary">حفظ</button></div>
      </form>`);
    const f = m.el.querySelector('form');
    const err = m.el.querySelector('[data-err]');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const last4 = f.last4.value.replace(/\D/g, '');
      if (!f.name.value.trim()) return (err.textContent = 'اسم البطاقة مطلوب');
      if (!f.accountId.value) return (err.textContent = 'اختر الحساب المرتبط');
      if (last4 && last4.length !== 4) return (err.textContent = 'أدخل 4 أرقام');
      if (last4 && S.cards.some((x) => x.last4 === last4 && x.id !== c.id)) return (err.textContent = 'توجد بطاقة أخرى بنفس الأرقام');
      const acc = S.accounts.find((a) => a.id === f.accountId.value);
      if (f.type.value === 'credit' && acc?.type !== 'credit') {
        if (!(await confirmBox('البطاقة الائتمانية يُفضّل ربطها بحساب من نوع "بطاقة ائتمانية". هل تريد إنشاء هذا الحساب تلقائياً وربطها به؟', { ok: 'إنشاء وربط' }))) {
          // متابعة الربط كما اختار المستخدم
        } else {
          const ccAcc = { id: uid(), name: f.name.value.trim(), type: 'credit', institution: acc?.institution || '', currency: acc?.currency || base(), openingBalance: 0, creditLimit: 0, number: '', note: '', order: S.accounts.length, archived: false, createdAt: Date.now() };
          await db.put('accounts', ccAcc);
          f.accountId.innerHTML += `<option value="${ccAcc.id}" selected></option>`;
          f.accountId.value = ccAcc.id;
        }
      }
      await db.put('cards', {
        ...c,
        id: c.id || uid(),
        name: f.name.value.trim(),
        type: f.type.value,
        last4,
        accountId: f.accountId.value,
        applePay: f.applePay.checked,
        createdAt: c.createdAt || Date.now(),
      });
      m.close();
      toast('تم حفظ البطاقة');
      refresh();
    };
    if (!isNew)
      m.el.querySelector('[data-del]').onclick = async () => {
        if (!(await confirmBox(`حذف البطاقة "${c.name}"؟ العمليات السابقة لن تُحذف.`, { ok: 'حذف', danger: true }))) return;
        await db.del('cards', c.id);
        m.close();
        refresh();
      };
  }
}
