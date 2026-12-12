// إضافة عملية: يدوياً أو بلصق الرسائل البنكية (مع المراجعة قبل الحفظ).
import { S, accCurrency, isDuplicateFingerprint, saveTx, setSetting, similarTx } from '../state.js';
import { UNCAT_EXP, UNCAT_INC } from '../seed.js';
import { accountBalance } from '../ledger.js';
import { KIND_LABELS, buildDraft, fieldReport, parseMessages } from '../parser.js';
import { aiExtract } from '../ai.js';
import { fmtDate, fmtMoney, fmtTime, h } from '../util.js';
import { $, TxForm, confirmBox, toast } from '../ui.js';

const tabs = (active) => `<div class="tabs">
  <a href="#/add" class="${active === 'manual' ? 'on' : ''}">✍️ إدخال يدوي</a>
  <a href="#/add/sms" class="${active === 'sms' ? 'on' : ''}">✉️ لصق رسالة بنكية</a></div>`;

/* ---------------- الإدخال اليدوي والتعديل ---------------- */
export async function renderManual(el, params = {}, editId = null) {
  const editing = editId ? S.transactions.find((t) => t.id === editId) : null;
  if (editId && !editing) {
    el.innerHTML = '<div class="empty">العملية غير موجودة</div>';
    return;
  }
  const draft = editing ? { ...editing } : {};
  if (!editing && params.type) draft.type = params.type;
  if (!editing && params.from) draft.accountId = params.from;
  if (!editing && params.to) draft.toAccountId = params.to;

  el.innerHTML = `
  ${editing ? `<div class="page-head"><a class="back" href="#/tx/${editing.id}">→ رجوع</a><h2>تعديل العملية</h2></div>` : `<div class="page-head"><h2>إضافة عملية</h2></div>${tabs('manual')}`}
  <div class="card"><div id="form"></div>
    <div class="row-end sticky-actions">
      ${editing ? '' : '<button class="btn" id="saveNew">حفظ وإضافة أخرى</button>'}
      <button class="btn primary" id="save">${editing ? 'حفظ التعديلات' : 'حفظ العملية'}</button>
    </div></div>`;
  const form = new TxForm($('#form', el), draft);
  setTimeout(() => !editing && form.form.amount.focus(), 50);

  const doSave = async (again) => {
    try {
      const { tx, learn, receipt } = form.value();
      if (!editing && tx.amount > 0) {
        const sim = similarTx(tx);
        if (sim.length && !(await confirmBox(`توجد عملية مشابهة بنفس المبلغ والتاريخ (${fmtMoney(sim[0].amount, accCurrency(sim[0].accountId))}). هل تريد الحفظ على أي حال؟`, { ok: 'حفظ' }))) return;
      }
      tx.source = editing?.source || 'manual';
      await saveTx(tx, { learn, receipt });
      await setSetting('lastAccountId', tx.accountId);
      toast(editing ? 'تم حفظ التعديلات' : 'تمت إضافة العملية ✓');
      if (again) renderManual(el, { type: tx.type });
      else location.hash = editing ? `#/tx/${tx.id}` : '#/';
    } catch (e) {
      form.showError(e.message);
      toast(e.message, 'error');
    }
  };
  $('#save', el).onclick = () => doSave(false);
  const sn = $('#saveNew', el);
  if (sn) sn.onclick = () => doSave(true);
}

/* ---------------- لصق الرسائل البنكية ---------------- */
let lastText = '';

// علامة صندوق الوارد التي يضيفها اختصار iPhone قبل الرسائل المنسوخة للحافظة
export const INBOX_MARK = '#مصروفاتي';
const hasMark = (t) => (t || '').includes(INBOX_MARK);
const stripMark = (t) => (t || '').split(INBOX_MARK).join('\n').replace(/\n{3,}/g, '\n\n').trim();

/** قراءة الحافظة (يجب أن تُستدعى من ضغطة زر). تُرجع null عند الفشل. */
async function readClipboard() {
  try {
    return await navigator.clipboard.readText();
  } catch {
    toast('اسمح بالوصول للحافظة («لصق») أو الصق يدوياً بالضغط المطوّل', 'warn', 4000);
    return null;
  }
}
async function clearInbox() {
  try { await navigator.clipboard.writeText(''); } catch { /* لا يهم */ }
}

/** زر «استيراد رسائل البنك» في الرئيسية: يقرأ الحافظة ثم يفتح شاشة التحليل */
export async function importFromClipboard() {
  const t = await readClipboard();
  if (t == null) return;
  if (!t.trim()) return toast('الحافظة فارغة — لا توجد رسائل جديدة', 'warn');
  lastText = hasMark(t) ? stripMark(t) : t.trim();
  if (hasMark(t)) clearInbox();
  location.hash = '#/add/sms?auto=1';
}

export function renderSms(el, params = {}) {
  let autoRun = false;
  if (params.text) {
    // فُتح من اختصار iPhone برابط يحمل نص الرسالة
    lastText = stripMark(params.text);
    autoRun = true;
    history.replaceState(null, '', location.pathname + location.search + '#/add/sms');
  } else if (params.auto) {
    autoRun = !!lastText.trim();
    history.replaceState(null, '', location.pathname + location.search + '#/add/sms');
  }
  const hasAI = !!S.settings.aiKey;
  el.innerHTML = `
  <div class="page-head"><h2>إضافة عملية</h2></div>${tabs('sms')}
  <div class="card">
    <label class="big-label" for="sms">الصق الرسالة البنكية هنا</label>
    <textarea id="sms" class="sms-in" rows="7" placeholder="انسخ رسالة البنك من تطبيق الرسائل والصقها هنا.
يمكنك لصق عدة رسائل دفعة واحدة (افصل بينها بسطر فارغ).">${h(lastText)}</textarea>
    <div class="row wrap">
      <button class="btn primary" id="parse">🔍 تحليل الرسالة</button>
      ${hasAI ? '<button class="btn" id="ai">✨ تحليل بالذكاء الاصطناعي</button>' : ''}
      <button class="btn ghost" id="paste">📋 لصق من الحافظة</button>
      <button class="btn ghost" id="clr">مسح</button>
    </div>
    <p class="hint">التحليل يتم على جهازك. لن تُحفظ أي عملية قبل مراجعتك وموافقتك.${hasAI ? '' : ' (يمكنك تفعيل التحليل بالذكاء الاصطناعي من الإعدادات للرسائل غير المعتادة.)'}</p>
  </div>
  <div id="bulk"></div>
  <div id="results"></div>`;

  const ta = $('#sms', el);
  ta.addEventListener('input', () => (lastText = ta.value));
  $('#clr', el).onclick = () => {
    ta.value = lastText = '';
    $('#results', el).innerHTML = '';
    $('#bulk', el).innerHTML = '';
  };
  $('#paste', el).onclick = async () => {
    const t = await readClipboard();
    if (t == null) return;
    if (!t.trim()) return toast('الحافظة فارغة', 'warn');
    if (hasMark(t)) {
      // رسائل جمعها الاختصار تلقائياً: نستبدل النص ونحلل مباشرة ثم نفرّغ الصندوق
      ta.value = lastText = stripMark(t);
      clearInbox();
      analyze(false);
    } else {
      ta.value = lastText = (ta.value ? ta.value + '\n\n' : '') + t;
    }
  };
  $('#parse', el).onclick = () => analyze(false);
  if (hasAI) $('#ai', el).onclick = () => analyze(true);
  if (autoRun) setTimeout(() => analyze(false), 0);

  async function analyze(useAI) {
    const text = ta.value.trim();
    if (!text) return toast('الصق رسالة أولاً', 'warn');
    const ctx = {
      merchants: S.merchants, cards: S.cards, accounts: S.accounts.filter((a) => !a.archived),
      uncatExp: UNCAT_EXP, uncatInc: UNCAT_INC,
      catIds: { salary: 'salary', refund: 'refund', incoming: 'incoming' },
    };
    // التأكد أن معرفات التصنيفات الافتراضية ما زالت موجودة
    for (const k of Object.keys(ctx.catIds)) if (!S.catMap.has(ctx.catIds[k])) ctx.catIds[k] = UNCAT_INC;
    let results = parseMessages(text, ctx);
    if (useAI) {
      const btn = $('#ai', el);
      btn.disabled = true;
      btn.textContent = '⏳ جاري التحليل…';
      try {
        const aiFields = await aiExtract(S.settings.aiKey, results.map((r) => r.raw));
        results = results.map((r, i) => {
          const f = aiFields[i];
          if (!f) return r;
          return { ...r, fields: f, draft: buildDraft(f, ctx), report: fieldReport(f), understood: f.amount != null, ai: true };
        });
        toast('تم التحليل بالذكاء الاصطناعي');
      } catch (e) {
        toast('تعذر التحليل بالذكاء الاصطناعي: ' + e.message + ' — تم استخدام المحلل المحلي', 'error', 5000);
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ تحليل بالذكاء الاصطناعي';
      }
    }
    showResults(results);
  }

  function showResults(results) {
    const box = $('#results', el);
    box.innerHTML = '';
    const seen = new Set();
    const items = [];
    results.forEach((r, i) => {
      const dupSaved = isDuplicateFingerprint(r.fingerprint);
      const dupBatch = seen.has(r.fingerprint);
      seen.add(r.fingerprint);
      const card = document.createElement('div');
      card.className = 'card sms-card';
      const f = r.fields;
      const status = dupSaved
        ? `<span class="badge warn">⚠ مكررة — سُجّلت سابقاً</span>`
        : dupBatch
          ? `<span class="badge warn">⚠ مكررة في نفس اللصق</span>`
          : r.understood
            ? `<span class="badge ok">✓ تم التعرف${f.kind ? ': ' + KIND_LABELS[f.kind] : ''}</span>`
            : `<span class="badge err">لم يتم التعرف على المبلغ</span>`;
      card.innerHTML = `
        <div class="sms-head"><b>رسالة ${i + 1}</b>${status}${r.ai ? '<span class="badge">✨ AI</span>' : ''}</div>
        <details class="more"><summary>نص الرسالة</summary><pre class="sms-raw">${h(r.raw)}</pre></details>
        <div class="extracted">
          ${f.amount != null ? `<span>💰 ${fmtMoney(f.amount, f.currency || 'SAR')}${f.currency ? '' : ' <i>(العملة غير مذكورة)</i>'}</span>` : ''}
          ${f.date ? `<span>📅 ${fmtDate(f.date)}${f.dateAmbiguous ? ' ⚠' : ''}</span>` : ''}
          ${f.time ? `<span>🕒 ${fmtTime(f.time)}</span>` : ''}
          ${f.merchantRaw ? `<span>🏪 ${h(f.merchantRaw)}</span>` : ''}
          ${f.counterparty ? `<span>👤 ${h(f.counterparty)}</span>` : ''}
          ${f.cardLast4 ? `<span>💳 •${h(f.cardLast4)}</span>` : ''}
          ${f.cardType ? `<span>${{ mada: 'مدى', credit: 'ائتمانية', prepaid: 'مسبقة الدفع' }[f.cardType]}</span>` : ''}
          ${f.applePay ? `<span> Apple Pay</span>` : ''}
          ${f.location ? `<span>📍 ${h(f.location)}</span>` : ''}
          ${f.balanceAfter != null ? `<span>🏦 الرصيد ${fmtMoney(f.balanceAfter, f.balanceCurrency || f.currency || 'SAR')}</span>` : ''}
          ${f.availableAfter != null ? `<span>💳 المتاح للصرف ${fmtMoney(f.availableAfter, f.currency || 'SAR')}</span>` : ''}
        </div>
        ${r.report.missing.length ? `<p class="hint">غير مذكور في الرسالة: ${r.report.missing.join('، ')}</p>` : ''}
        ${r.draft.notes.map((n) => `<p class="hint warn">ℹ️ ${h(n)}</p>`).join('')}
        <div class="sms-form" ${dupSaved || dupBatch ? 'hidden' : ''}></div>
        <div class="bal-check"></div>
        <div class="row-end">
          ${dupSaved ? `<a class="btn ghost sm" href="#/tx/${dupSaved.id}">عرض العملية المسجلة</a><button class="btn ghost sm" data-force>تسجيل رغم التكرار</button>` : ''}
          <button class="btn ghost" data-skip>تجاهل</button>
          <button class="btn primary" data-save ${dupSaved || dupBatch ? 'hidden' : ''}>حفظ العملية</button>
        </div>`;
      box.appendChild(card);
      const d = r.draft;
      const draft = {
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
        origCurrency: f.currency,
        smsText: r.raw,
        smsHash: r.fingerprint,
      };
      const form = new TxForm(card.querySelector('.sms-form'), draft, { sms: true });
      const item = { card, form, r, saved: false, dup: !!(dupSaved || dupBatch) };
      items.push(item);

      // مطابقة الرصيد مع رصيد البنك
      const balBox = card.querySelector('.bal-check');
      const checkBal = () => {
        if (d.balanceAfter == null && d.availableAfter == null) return;
        const accId = form.form.accountId.value;
        if (!accId) return (balBox.innerHTML = '');
        const { tx } = form.value();
        const sign = tx.type === 'expense' ? -1 : tx.type === 'income' ? 1 : -1;
        const projected = accountBalance(S, accId) + sign * (tx.amount || 0);
        if (d.balanceAfter == null) {
          // رسالة بطاقة ائتمانية: «الصرف المتبقي» = الحد الائتماني + الرصيد (السالب)
          const acc = S.accounts.find((a) => a.id === accId);
          const cur = accCurrency(accId);
          if (!acc || acc.type !== 'credit') return (balBox.innerHTML = '');
          if (!acc.creditLimit) {
            balBox.innerHTML = `<p class="hint">المتاح للصرف حسب البنك ${fmtMoney(d.availableAfter, cur)}. أضف «الحد الائتماني» في إعدادات الحساب ليقارنه التطبيق تلقائياً.</p>`;
            return;
          }
          const avail = acc.creditLimit + projected;
          const diff = d.availableAfter - avail;
          balBox.innerHTML = diff === 0
            ? `<p class="hint ok">✓ المتاح للصرف بعد الحفظ سيطابق رسالة البنك.</p>`
            : `<p class="hint warn">المتاح للصرف في الرسالة ${fmtMoney(d.availableAfter, cur)} وفي التطبيق بعد الحفظ ${fmtMoney(avail, cur)} (فرق ${fmtMoney(diff, cur)}). قد توجد عمليات غير مسجلة على البطاقة.</p>`;
          return;
        }
        const diff = d.balanceAfter - projected;
        balBox.innerHTML = diff === 0
          ? `<p class="hint ok">✓ الرصيد بعد الحفظ سيطابق رصيد البنك في الرسالة.</p>`
          : `<p class="hint warn">رصيد البنك في الرسالة ${fmtMoney(d.balanceAfter, accCurrency(accId))} ورصيد التطبيق بعد الحفظ سيكون ${fmtMoney(projected, accCurrency(accId))} (فرق ${fmtMoney(diff, accCurrency(accId))}). قد توجد عمليات غير مسجلة أو رصيد افتتاحي غير دقيق.</p>`;
      };
      form.form.addEventListener('change', checkBal);
      form.form.amount.addEventListener('input', checkBal);
      checkBal();

      card.querySelector('[data-skip]').onclick = () => {
        card.remove();
        item.saved = true;
        updateBulk();
      };
      const force = card.querySelector('[data-force]');
      if (force) force.onclick = () => {
        card.querySelector('.sms-form').hidden = false;
        card.querySelector('[data-save]').hidden = false;
        item.dup = false;
        item.forceDup = true;
        force.remove();
        updateBulk();
      };
      card.querySelector('[data-save]').onclick = () => saveItem(item);
    });
    const updateBulk = () => {
      const pending = items.filter((x) => !x.saved && !x.dup);
      $('#bulk', el).innerHTML = pending.length > 1
        ? `<div class="card bulk-bar"><span>${pending.length} عمليات جاهزة للمراجعة</span><button class="btn primary" id="saveAll">حفظ الكل بعد المراجعة</button></div>`
        : '';
      const b = $('#saveAll', el);
      if (b) b.onclick = async () => {
        if (!(await confirmBox(`هل راجعت بيانات ${pending.length} عمليات وتريد حفظها؟`, { ok: 'حفظ الكل' }))) return;
        for (const it of pending) await saveItem(it, true);
        updateBulk();
      };
    };
    showResults.updateBulk = updateBulk;
    updateBulk();
    if (!results.length) box.innerHTML = '<div class="empty">لم يتم العثور على رسائل.</div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function saveItem(item, quiet = false) {
    if (item.saved) return;
    try {
      const { tx, learn, receipt } = item.form.value();
      if (!item.forceDup && isDuplicateFingerprint(tx.smsHash)) throw new Error('هذه الرسالة مسجلة مسبقاً');
      if (!item.forceDup) {
        const sim = similarTx(tx);
        if (sim.length && !quiet && !(await confirmBox('توجد عملية مشابهة (نفس المبلغ والتاريخ والوقت). حفظ على أي حال؟', { ok: 'حفظ' }))) return;
      }
      tx.source = item.r.ai ? 'ai' : 'sms';
      if (item.forceDup) tx.smsHash = tx.smsHash + '#' + Date.now();
      await saveTx(tx, { learn, receipt });
      item.saved = true;
      item.card.classList.add('done');
      item.card.innerHTML = `<div class="sms-head"><b>✓ تم الحفظ</b><a class="link" href="#/tx/${tx.id}">عرض</a></div>`;
      if (!quiet) toast('تم حفظ العملية ✓');
      // إعادة اقتراح المحلات للرسائل المتبقية بعد التعلّم
      showResults.updateBulk?.();
      const rest = el.querySelectorAll('.sms-card:not(.done)');
      if (!rest.length) {
        lastText = '';
        $('#sms', el).value = '';
      }
    } catch (e) {
      item.form.showError(e.message);
      if (!quiet) toast(e.message, 'error');
      else toast(`لم تُحفظ إحدى العمليات: ${e.message}`, 'error', 4000);
    }
  }
}

