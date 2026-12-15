// مكونات الواجهة المشتركة: النوافذ، التنبيهات، القوائم، ونموذج العملية.
import { S, accCurrency, activeAccounts, base, findMerchantByName, uncat } from './state.js';
import { merchantBadge } from './brands.js';
import { METHODS, TX_TYPES, catById, catPath, childrenOf, descendants, rootOf } from './ledger.js';
import { CURRENCIES, fmtMoney, h, minorToInput, nowTime, parseMoney, today, fmtDate, fmtTime } from './util.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------------- تنبيه سريع ---------------- */
export function toast(msg, kind = 'ok', ms = 2600) {
  const wrap = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/* ---------------- نافذة منبثقة ---------------- */
export function modal(html, { onClose, wide = false } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
    <button class="modal-x" aria-label="إغلاق">✕</button>${html}</div>`;
  document.body.appendChild(back);
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => back.classList.add('show'));
  const close = () => {
    back.classList.remove('show');
    document.body.classList.remove('noscroll');
    setTimeout(() => back.remove(), 200);
    onClose?.();
  };
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('.modal-x') || e.target.closest('[data-close]')) close();
  });
  return { el: back.querySelector('.modal'), close };
}

export function confirmBox(msg, { ok = 'تأكيد', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(
      `<p class="confirm-msg">${h(msg)}</p><div class="row-end">
      <button class="btn ghost" data-close>إلغاء</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${h(ok)}</button></div>`,
      { onClose: () => !done && resolve(false) }
    );
    m.el.querySelector('[data-ok]').onclick = () => {
      done = true;
      resolve(true);
      m.close();
    };
  });
}

/* ---------------- قوائم الاختيار ---------------- */
export function accountOptions(selected, { includeArchived = false, empty = 'اختر الحساب' } = {}) {
  const list = includeArchived ? S.accounts : activeAccounts();
  return (
    `<option value="">${h(empty)}</option>` +
    list.map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${h(a.name)}${a.currency !== base() ? ' (' + a.currency + ')' : ''}</option>`).join('')
  );
}

/** قائمة تصنيفات هرمية في select واحد (للتصفية والميزانيات) */
export function categoryOptions(kind, selected, { empty = 'كل التصنيفات', both = false } = {}) {
  const kinds = both ? ['expense', 'income'] : [kind];
  let out = empty != null ? `<option value="">${h(empty)}</option>` : '';
  for (const k of kinds) {
    if (both) out += `<optgroup label="${k === 'income' ? 'الإيرادات' : 'المصروفات'}">`;
    const walk = (parentId, depth) => {
      for (const c of childrenOf(S, parentId, k)) {
        out += `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${'   '.repeat(depth)}${depth ? '└ ' : ''}${h(c.icon || '')} ${h(c.name)}</option>`;
        walk(c.id, depth + 1);
      }
    };
    walk(null, 0);
    if (both) out += '</optgroup>';
  }
  return out;
}

export function merchantOptions(selected, { empty = 'كل المحلات', kind = null } = {}) {
  const list = S.merchants
    .filter((m) => !kind || catById(S, m.categoryId)?.kind === kind)
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  return `<option value="">${h(empty)}</option>` + list.map((m) => `<option value="${m.id}" ${m.id === selected ? 'selected' : ''}>${h(m.name)}</option>`).join('');
}

export const methodOptions = (sel, empty = 'وسيلة الدفع') =>
  `<option value="">${h(empty)}</option>` + Object.entries(METHODS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');

export function cardOptions(selected, accountId) {
  const list = S.cards.filter((c) => !c.archived);
  return (
    `<option value="">بدون بطاقة</option>` +
    list
      .map((c) => `<option value="${c.id}" data-acc="${c.accountId}" ${c.id === selected ? 'selected' : ''}>${h(c.name)}${c.last4 ? ' •' + h(c.last4) : ''}${accountId && c.accountId !== accountId ? ' — ' + h(S.accounts.find((a) => a.id === c.accountId)?.name || '') : ''}</option>`)
      .join('')
  );
}

/* ---------------- عنصر عملية في القوائم ---------------- */
export function txTitle(t) {
  if (t.type === 'transfer') {
    const from = S.accounts.find((a) => a.id === t.accountId)?.name || '—';
    const to = S.accounts.find((a) => a.id === t.toAccountId)?.name || '—';
    return `${from} ← ${to}`;
  }
  const m = t.merchantId ? S.merchMap.get(t.merchantId) : null;
  return m?.name || t.payee || t.merchantRaw || catById(S, t.categoryId)?.name || TX_TYPES[t.type].label;
}

export function txRow(t) {
  const cat = t.type === 'transfer' ? null : catById(S, t.categoryId);
  const icon = t.type === 'transfer' ? '⇄' : cat?.icon || '•';
  const color = t.type === 'transfer' ? 'var(--muted)' : cat?.color || 'var(--muted)';
  const path = t.type === 'transfer' ? 'تحويل بين الحسابات' : catPath(S, t.categoryId).map((c) => c.name).join(' ← ');
  const acc = t.type === 'transfer' ? '' : ' · ' + (S.accounts.find((a) => a.id === t.accountId)?.name || '');
  const sign = t.type === 'expense' ? -1 : t.type === 'income' ? 1 : 0;
  const cur = accCurrency(t.accountId);
  return `<a class="tx" href="#/tx/${t.id}">
    ${t.type !== 'transfer' && t.merchantId && S.merchMap.get(t.merchantId)
      ? merchantBadge(S.merchMap.get(t.merchantId), { fallback: icon, color })
      : `<span class="tx-ic" style="--c:${color}">${h(icon)}</span>`}
    <span class="tx-main"><b>${h(txTitle(t))}</b><small>${h(path)}${h(acc)}${t.time ? ' · ' + fmtTime(t.time) : ''}</small></span>
    <span class="tx-amt ${TX_TYPES[t.type].cls}">${sign ? fmtMoney(t.amount * sign, cur, { sign: true }) : fmtMoney(t.amount, cur)}
    ${t.source === 'sms' || t.source === 'ai' ? '<i class="tag-sms" title="من رسالة بنكية">✉︎</i>' : ''}${t.hasReceipt ? '<i title="فاتورة مرفقة">📎</i>' : ''}</span></a>`;
}

/* ---------------- ضغط صورة الفاتورة ---------------- */
export function compressImage(file, maxSide = 1400, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    img.src = url;
  });
}

/* ================================================================== */
/* نموذج العملية (إضافة يدوية / تعديل / مراجعة رسالة بنكية)              */
/* ================================================================== */
let formSeq = 0;

export class TxForm {
  /**
   * draft: قيم أولية. opts: { sms: true لعرض خيارات التعلّم, hint: معلومات إضافية }
   */
  constructor(container, draft = {}, opts = {}) {
    this.root = container;
    this.opts = opts;
    this.p = 'f' + ++formSeq;
    this.receipt = undefined; // undefined = بدون تغيير
    const d = {
      type: 'expense',
      date: today(),
      time: opts.sms ? '' : nowTime(),
      method: '',
      ...draft,
    };
    if (!d.accountId && !opts.sms) d.accountId = S.settings.lastAccountId || activeAccounts()[0]?.id || '';
    this.d = d;
    this.render();
  }

  get merchant() {
    return this.d.merchantId ? S.merchMap.get(this.d.merchantId) : null;
  }

  render() {
    const d = this.d, p = this.p;
    const m = this.merchant;
    const merchantText = m?.name || (d.type === 'income' ? d.payee : d.merchantRaw || d.payee) || '';
    const segs = Object.entries(TX_TYPES)
      .map(([k, v]) => `<button type="button" class="seg ${d.type === k ? 'on ' + v.cls : ''}" data-type="${k}">${v.label}</button>`)
      .join('');
    this.root.innerHTML = `
    <form class="txform" novalidate>
      <div class="segs">${segs}</div>
      <div class="amount-row">
        <input class="amount-in" name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${d.amount != null ? minorToInput(d.amount) : ''}" aria-label="المبلغ">
        <span class="amount-cur" data-cur>${h(CURRENCIES[accCurrency(d.accountId)]?.symbol || accCurrency(d.accountId))}</span>
      </div>
      ${d.origCurrency && d.origCurrency !== accCurrency(d.accountId) ? `<p class="hint warn">العملية الأصلية بعملة ${h(d.origCurrency)}. أدخل المبلغ المخصوم بعملة الحساب.</p>` : ''}
      <div class="grid2">
        <label>التاريخ<input type="date" name="date" value="${h(d.date || '')}" required></label>
        <label>الوقت<input type="time" name="time" value="${h(d.time || '')}"></label>
      </div>

      <div data-sec="cat">
        <label><span data-merch-label>${d.type === 'income' ? 'مصدر الإيراد / الجهة' : 'اسم المحل أو الجهة'}</span>
          <input name="merchant" list="${p}-ml" autocomplete="off" placeholder="${d.type === 'income' ? 'مثال: جهة العمل' : 'ابحث: لولو، ماكدونالدز، الدريس…'}" value="${h(merchantText)}">
          <datalist id="${p}-ml"></datalist>
        </label>
        <p class="hint" data-merch-hint></p>
        <div class="grid2">
          <label>التصنيف الرئيسي<select name="cat1"></select></label>
          <label>التصنيف الفرعي<select name="cat2"></select></label>
        </div>
        <div class="crumb" data-crumb></div>
        ${this.opts.sms ? `<label class="check"><input type="checkbox" name="remember" checked> تذكّر هذا التصنيف لهذا المحل في العمليات القادمة</label>` : ''}
      </div>

      <div class="grid2">
        <label><span data-acc-label>${d.type === 'transfer' ? 'من حساب' : d.type === 'income' ? 'الحساب المستلم' : 'الحساب'}</span>
          <select name="accountId">${accountOptions(d.accountId)}</select></label>
        <label data-sec="to">إلى حساب<select name="toAccountId">${accountOptions(d.toAccountId, { empty: 'اختر الحساب المستلم' })}</select></label>
        <label data-sec="method">وسيلة الدفع<select name="method">${methodOptions(d.method)}</select></label>
      </div>
      <label data-sec="card">البطاقة<select name="cardId">${cardOptions(d.cardId, d.accountId)}</select></label>

      <details class="more" ${d.note || d.location || d.hasReceipt ? 'open' : ''}>
        <summary>تفاصيل إضافية (ملاحظات، موقع، فاتورة)</summary>
        <label>ملاحظات<textarea name="note" rows="2">${h(d.note || '')}</textarea></label>
        <label>الموقع<input name="location" value="${h(d.location || '')}"></label>
        <label>صورة الفاتورة (اختياري)<input type="file" name="receipt" accept="image/*"></label>
        <div data-receipt-prev>${d.hasReceipt ? '<p class="hint">📎 توجد فاتورة مرفقة — اختر صورة جديدة لاستبدالها.</p>' : ''}</div>
      </details>
      <p class="form-err" data-err></p>
    </form>`;
    this.form = this.root.querySelector('form');
    this.bind();
    this.fillCats();
    this.refreshSections();
    this.fillDatalist();
  }

  fillDatalist() {
    const kind = this.d.type === 'income' ? 'income' : 'expense';
    const list = S.merchants.filter((m) => catById(S, m.categoryId)?.kind === kind || catById(S, m.categoryId)?.system);
    this.root.querySelector('datalist').innerHTML = list.map((m) => `<option value="${h(m.name)}"></option>`).join('');
  }

  fillCats() {
    const f = this.form;
    const kind = this.d.type === 'income' ? 'income' : 'expense';
    const cur = this.d.categoryId ? catById(S, this.d.categoryId) : null;
    const root = cur ? rootOf(S, cur.id) : null;
    const roots = childrenOf(S, null, kind);
    f.cat1.innerHTML = `<option value="">اختر التصنيف</option>` + roots.map((c) => `<option value="${c.id}" ${root?.id === c.id ? 'selected' : ''}>${h(c.icon)} ${h(c.name)}</option>`).join('');
    this.fillSub(cur && cur.parentId ? cur.id : '');
  }

  fillSub(selected = '') {
    const f = this.form;
    const subs = f.cat1.value ? childrenOf(S, f.cat1.value) : [];
    f.cat2.innerHTML = `<option value="">${subs.length ? '— بدون (التصنيف الرئيسي) —' : 'لا توجد تصنيفات فرعية'}</option>` +
      subs.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${h(c.icon || '')} ${h(c.name)}</option>`).join('');
    f.cat2.disabled = !subs.length;
    this.updateCrumb();
  }

  currentCategory() {
    return this.form.cat2.value || this.form.cat1.value || '';
  }

  updateCrumb() {
    const id = this.currentCategory();
    const kindLabel = this.d.type === 'income' ? 'إيرادات' : 'مصروفات';
    const parts = id ? catPath(S, id).map((c) => c.name) : [];
    const mname = this.form.merchant.value.trim();
    this.root.querySelector('[data-crumb]').textContent = [kindLabel, ...parts, mname].filter(Boolean).join(' ← ');
  }

  refreshSections() {
    const t = this.d.type;
    const show = (sec, on) => this.root.querySelectorAll(`[data-sec="${sec}"]`).forEach((e) => (e.hidden = !on));
    show('cat', t !== 'transfer');
    show('to', t === 'transfer');
    show('method', t !== 'transfer');
    show('card', t === 'expense' || (t === 'income' && this.form.cardId.value));
    this.root.querySelector('[data-acc-label]').textContent = t === 'transfer' ? 'من حساب' : t === 'income' ? 'الحساب المستلم' : 'الحساب';
    this.root.querySelector('[data-merch-label]').textContent = t === 'income' ? 'مصدر الإيراد / الجهة' : 'اسم المحل أو الجهة';
  }

  onMerchantInput() {
    const f = this.form;
    const name = f.merchant.value.trim();
    const m = findMerchantByName(name);
    const hint = this.root.querySelector('[data-merch-hint]');
    if (m) {
      this.d.merchantId = m.id;
      const c = catById(S, m.categoryId);
      if (c && !c.system && (c.kind === (this.d.type === 'income' ? 'income' : 'expense'))) {
        this.d.categoryId = m.categoryId;
        this.fillCats();
        hint.textContent = `✓ ${m.name} مسجّل ضمن: ${catPath(S, m.categoryId).map((x) => x.name).join(' ← ')}`;
      } else hint.textContent = `✓ ${m.name} — لم يُصنَّف بعد، اختر تصنيفه وسيتذكره التطبيق.`;
    } else {
      this.d.merchantId = null;
      hint.textContent = name ? 'محل جديد — سيُضاف تحت التصنيف الذي تختاره.' : '';
    }
    this.updateCrumb();
  }

  bind() {
    const f = this.form;
    f.querySelectorAll('[data-type]').forEach((b) =>
      b.addEventListener('click', () => {
        const prevKind = this.d.type === 'income' ? 'income' : 'expense';
        this.d.type = b.dataset.type;
        const kind = this.d.type === 'income' ? 'income' : 'expense';
        if (kind !== prevKind) this.d.categoryId = null;
        f.querySelectorAll('[data-type]').forEach((x) => (x.className = 'seg' + (x.dataset.type === this.d.type ? ' on ' + TX_TYPES[x.dataset.type].cls : '')));
        this.fillCats();
        this.fillDatalist();
        this.refreshSections();
      })
    );
    f.amount.addEventListener('input', () => {
      // السماح بالأرقام العربية
      const v = f.amount.value.replace(/[٠-٩]/g, (x) => x.charCodeAt(0) - 0x660).replace('٫', '.');
      if (v !== f.amount.value) f.amount.value = v;
    });
    f.merchant.addEventListener('input', () => this.onMerchantInput());
    f.merchant.addEventListener('change', () => this.onMerchantInput());
    f.cat1.addEventListener('change', () => {
      this.fillSub('');
    });
    f.cat2.addEventListener('change', () => this.updateCrumb());
    f.accountId.addEventListener('change', () => {
      this.d.accountId = f.accountId.value;
      const cur = accCurrency(f.accountId.value);
      this.root.querySelector('[data-cur]').textContent = CURRENCIES[cur]?.symbol || cur;
      const card = S.cards.find((c) => c.id === f.cardId.value);
      if (card && card.accountId !== f.accountId.value) f.cardId.value = '';
    });
    f.cardId.addEventListener('change', () => {
      const card = S.cards.find((c) => c.id === f.cardId.value);
      if (card) {
        f.accountId.value = card.accountId;
        f.accountId.dispatchEvent(new Event('change'));
        if (!f.method.value || f.method.value === 'cash') f.method.value = 'card';
      }
    });
    f.method.addEventListener('change', () => {
      if (f.method.value === 'cash') {
        f.cardId.value = '';
        const cash = activeAccounts().find((a) => a.type === 'cash');
        if (cash && !this.opts.sms) {
          f.accountId.value = cash.id;
          f.accountId.dispatchEvent(new Event('change'));
        }
      }
    });
    f.receipt.addEventListener('change', async () => {
      const file = f.receipt.files[0];
      if (!file) return;
      try {
        this.receipt = await compressImage(file);
        this.root.querySelector('[data-receipt-prev]').innerHTML = `<img class="receipt-thumb" src="${this.receipt}" alt="الفاتورة">
          <button type="button" class="btn ghost sm" data-rm>إزالة الصورة</button>`;
        this.root.querySelector('[data-rm]').onclick = () => {
          this.receipt = null;
          f.receipt.value = '';
          this.root.querySelector('[data-receipt-prev]').innerHTML = '<p class="hint">ستُزال الفاتورة عند الحفظ.</p>';
        };
      } catch (e) {
        toast(e.message, 'error');
      }
    });
    f.addEventListener('submit', (e) => e.preventDefault());
  }

  /** يقرأ القيم ويعيد {tx, learn, receipt} أو يرمي خطأ */
  value() {
    const f = this.form;
    const t = this.d.type;
    const amount = parseMoney(f.amount.value);
    const tx = {
      ...this.d,
      type: t,
      amount: amount ?? 0,
      date: f.date.value,
      time: f.time.value || '',
      accountId: f.accountId.value,
      note: f.note.value.trim(),
      location: f.location.value.trim(),
    };
    delete tx.notes;
    const merchantName = f.merchant.value.trim();
    if (t === 'transfer') {
      tx.toAccountId = f.toAccountId.value;
      tx.method = 'bank_transfer';
      tx.cardId = null;
      tx.categoryId = null;
      tx.merchantId = null;
    } else {
      tx.categoryId = this.currentCategory() || uncat(t);
      tx.method = f.method.value || (f.cardId.value ? 'card' : '');
      tx.cardId = t === 'expense' || f.cardId.value ? f.cardId.value || null : null;
      if (!merchantName) tx.merchantId = null;
      if (t === 'income' && !findMerchantByName(merchantName)) {
        // مصدر الإيراد يُحفظ كنص ولا يُنشأ له محل إلا إذا كان موجوداً
        tx.payee = merchantName;
        tx.merchantId = null;
      }
    }
    const errEl = this.root.querySelector('[data-err]');
    errEl.textContent = '';
    const learn = t === 'transfer' || (t === 'income' && !findMerchantByName(merchantName))
      ? null
      : { merchantName, raw: this.opts.sms ? this.d.merchantRaw : '', remember: f.remember ? f.remember.checked : true };
    if (learn && !merchantName) learn.merchantName = '';
    if (learn && merchantName && this.d.merchantId && S.merchMap.get(this.d.merchantId)?.name !== merchantName && !findMerchantByName(merchantName)) {
      // غيّر المستخدم الاسم يدوياً إلى اسم جديد
      tx.merchantId = null;
    }
    return { tx, learn, receipt: this.receipt };
  }

  showError(msg) {
    this.root.querySelector('[data-err]').textContent = msg;
  }
}

export function txDetailsHTML(t) {
  const cur = accCurrency(t.accountId);
  const rows = [
    ['النوع', TX_TYPES[t.type].label],
    ['المبلغ', fmtMoney(t.amount, cur)],
    ['التاريخ', `${fmtDate(t.date)}${t.time ? ' — ' + fmtTime(t.time) : ''}`],
    t.type !== 'transfer' && ['التصنيف', catPath(S, t.categoryId).map((c) => c.name).join(' ← ')],
    t.merchantId && ['المحل', S.merchMap.get(t.merchantId)?.name],
    t.payee && ['الجهة', t.payee],
    [t.type === 'transfer' ? 'من حساب' : 'الحساب', S.accounts.find((a) => a.id === t.accountId)?.name],
    t.type === 'transfer' && ['إلى حساب', S.accounts.find((a) => a.id === t.toAccountId)?.name],
    t.method && ['وسيلة الدفع', METHODS[t.method]],
    t.cardId && ['البطاقة', (() => { const c = S.cards.find((x) => x.id === t.cardId); return c ? `${c.name} •${c.last4 || ''}` : ''; })()],
    t.location && ['الموقع', t.location],
    t.balanceAfter != null && ['الرصيد بعد العملية (من الرسالة)', fmtMoney(t.balanceAfter, cur)],
    t.note && ['ملاحظات', t.note],
    ['المصدر', t.source === 'sms' ? 'رسالة بنكية' : t.source === 'ai' ? 'رسالة بنكية (ذكاء اصطناعي)' : 'إدخال يدوي'],
  ].filter(Boolean);
  return `<dl class="details">${rows.map(([k, v]) => `<dt>${h(k)}</dt><dd>${h(v ?? '—')}</dd>`).join('')}</dl>
    ${t.smsText ? `<details class="more"><summary>نص الرسالة الأصلية</summary><pre class="sms-raw">${h(t.smsText)}</pre></details>` : ''}`;
}

export { descendants };
