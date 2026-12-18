// إدارة التصنيفات الهرمية والمحلات: إضافة، تعديل، حذف، ونقل، وتصنيف "غير المصنف".
import { S, load } from '../state.js';
import { db } from '../db.js';
import { UNCAT_EXP, UNCAT_INC } from '../seed.js';
import { catById, catPath, childrenOf, descendants } from '../ledger.js';
import { h, normalize, uid } from '../util.js';
import { $, categoryOptions, compressImage, confirmBox, modal, toast } from '../ui.js';
import { brandDomain, categoryBadge, cleanDomain, merchantBadge } from '../brands.js';

let kind = 'expense';
const open = new Set();
const COLORS = ['#e8875b', '#d4a72c', '#6aa36f', '#3f8f7f', '#7fb24a', '#5b7fd4', '#c06fb0', '#d45b6a', '#8a8f99', '#a3825b', '#8f6fd4', '#4aa3c0', '#5bb0a3', '#b05b5b', '#2e9e6a'];

export function render(el) {
  const uncatId = kind === 'income' ? UNCAT_INC : UNCAT_EXP;
  const unclassified = S.merchants.filter((m) => m.categoryId === uncatId || !S.catMap.has(m.categoryId));
  const count = new Map();
  S.transactions.forEach((t) => t.categoryId && count.set(t.categoryId, (count.get(t.categoryId) || 0) + 1));
  const merchCount = new Map();
  S.transactions.forEach((t) => t.merchantId && merchCount.set(t.merchantId, (merchCount.get(t.merchantId) || 0) + 1));

  const merchList = (catId) => {
    const ms = S.merchants.filter((m) => m.categoryId === catId).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    return ms.length
      ? `<div class="merch-list">${ms.map((m) => `<button class="merch" data-merch="${m.id}">${merchantBadge(m, { cls: 'mini-ic' })}${h(m.name)}${m.aliases?.length ? `<small>${h(m.aliases.slice(0, 3).join('، '))}${m.aliases.length > 3 ? '…' : ''}</small>` : ''}${merchCount.get(m.id) ? `<i>${merchCount.get(m.id)}</i>` : ''}</button>`).join('')}</div>`
      : '';
  };
  const node = (c, depth = 0) => {
    const subs = childrenOf(S, c.id);
    const isOpen = open.has(c.id);
    const nMerch = S.merchants.filter((m) => descendants(S, c.id).has(m.categoryId)).length;
    return `<div class="cat-node d${depth}">
      <div class="cat-row" data-toggle="${c.id}">
        ${categoryBadge(c)}
        <span class="cat-name"><b>${h(c.name)}</b><small>${subs.length ? subs.length + ' فرعي · ' : ''}${nMerch} محل${count.get(c.id) ? ' · ' + count.get(c.id) + ' عملية' : ''}</small></span>
        <span class="chev">${isOpen ? '▾' : '◂'}</span>
      </div>
      ${isOpen ? `<div class="cat-body">
        ${merchList(c.id)}
        ${subs.map((s) => node(s, depth + 1)).join('')}
        <div class="row wrap cat-actions">
          <button class="btn sm" data-addm="${c.id}">+ محل</button>
          ${depth === 0 && !c.system ? `<button class="btn sm ghost" data-addsub="${c.id}">+ تصنيف فرعي</button>` : ''}
          ${!c.system ? `<button class="btn sm ghost" data-editc="${c.id}">تعديل</button>` : ''}
        </div></div>` : ''}
    </div>`;
  };

  const roots = childrenOf(S, null, kind).filter((c) => c.id !== uncatId);
  el.innerHTML = `
  <div class="page-head"><h2>التصنيفات والمحلات</h2></div>
  <div class="tabs">
    <a href="javascript:void 0" data-kind="expense" class="${kind === 'expense' ? 'on' : ''}">المصروفات</a>
    <a href="javascript:void 0" data-kind="income" class="${kind === 'income' ? 'on' : ''}">الإيرادات</a>
  </div>
  <p class="hint">الهيكل: ${kind === 'income' ? 'إيرادات' : 'مصروفات'} ← التصنيف الرئيسي ← التصنيف الفرعي ← المحل. اضغط على التصنيف لعرض محلاته.</p>
  ${unclassified.length ? `<div class="card uncat"><h3>❔ محلات غير مصنفة (${unclassified.length})</h3>
    <p class="hint">صنّفها مرة واحدة وسيتذكر التطبيق تصنيفها في العمليات القادمة.</p>
    ${unclassified.map((m) => `<div class="uncat-row"><span class="uncat-name">${merchantBadge(m, { cls: 'mini-ic' })}${h(m.name)}</span>
      <select data-classify="${m.id}">${categoryOptions(kind, '', { empty: 'اختر التصنيف…' })}</select></div>`).join('')}</div>` : ''}
  <div class="row"><button class="btn primary" id="addRoot">+ تصنيف رئيسي</button><input id="mq" type="search" class="grow" placeholder="ابحث عن محل…"></div>
  <div id="mres"></div>
  <div class="cat-tree card">${roots.map((c) => node(c)).join('')}</div>`;

  el.querySelectorAll('[data-kind]').forEach((a) => (a.onclick = () => { kind = a.dataset.kind; render(el); }));
  el.querySelectorAll('[data-toggle]').forEach((r) =>
    (r.onclick = () => {
      const id = r.dataset.toggle;
      open.has(id) ? open.delete(id) : open.add(id);
      render(el);
    })
  );
  el.querySelectorAll('[data-addm]').forEach((b) => (b.onclick = () => merchantForm(null, b.dataset.addm)));
  el.querySelectorAll('[data-merch]').forEach((b) => (b.onclick = () => merchantForm(S.merchMap.get(b.dataset.merch))));
  el.querySelectorAll('[data-addsub]').forEach((b) => (b.onclick = () => categoryForm(null, b.dataset.addsub)));
  el.querySelectorAll('[data-editc]').forEach((b) => (b.onclick = () => categoryForm(catById(S, b.dataset.editc))));
  $('#addRoot', el).onclick = () => categoryForm(null, null);
  el.querySelectorAll('[data-classify]').forEach((s) =>
    (s.onchange = () => s.value && reassignMerchant(S.merchMap.get(s.dataset.classify), s.value, true))
  );
  $('#mq', el).oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $('#mres', el).innerHTML = q
      ? `<div class="merch-list card">${S.merchants.filter((m) => [m.name, ...(m.aliases || [])].some((n) => n.toLowerCase().includes(q))).slice(0, 30)
          .map((m) => `<button class="merch" data-merch2="${m.id}">${merchantBadge(m, { cls: 'mini-ic' })}${h(m.name)}<small>${h(catPath(S, m.categoryId).map((c) => c.name).join(' ← '))}</small></button>`).join('') || '<p class="hint">لا نتائج</p>'}</div>`
      : '';
    el.querySelectorAll('[data-merch2]').forEach((b) => (b.onclick = () => merchantForm(S.merchMap.get(b.dataset.merch2))));
  };

  async function refresh() {
    await load();
    render(el);
  }

  async function reassignMerchant(m, newCat, askPast) {
    const old = m.categoryId;
    const past = S.transactions.filter((t) => t.merchantId === m.id && t.categoryId === old);
    const ops = [{ store: 'merchants', value: { ...m, categoryId: newCat, updatedAt: Date.now() } }];
    if (past.length && askPast && (await confirmBox(`تحديث ${past.length} عملية سابقة لـ "${m.name}" إلى التصنيف الجديد أيضاً؟`, { ok: 'نعم، حدّثها' }))) {
      past.forEach((t) => ops.push({ store: 'transactions', value: { ...t, categoryId: newCat, updatedAt: Date.now() } }));
    }
    await db.batch(ops);
    toast(`تم تصنيف ${m.name}`);
    refresh();
  }

  function categoryForm(c, parentId) {
    const isNew = !c;
    const parent = parentId ? catById(S, parentId) : c?.parentId ? catById(S, c.parentId) : null;
    c = c || { kind, parentId: parentId || null, icon: parent?.icon || '📁', color: parent?.color || COLORS[S.categories.length % COLORS.length] };
    const m = modal(`
      <h3>${isNew ? (parent ? `تصنيف فرعي تحت "${h(parent.name)}"` : 'تصنيف رئيسي جديد') : 'تعديل التصنيف'}</h3>
      <form class="form">
        <div class="grid2"><label>الاسم<input name="name" required value="${h(c.name || '')}"></label>
          <label>الأيقونة (رمز تعبيري)<input name="icon" maxlength="4" value="${h(c.icon || '')}"></label></div>
        ${!isNew ? `<label>التصنيف الأب<select name="parentId"><option value="">— تصنيف رئيسي —</option>${childrenOf(S, null, c.kind).filter((x) => x.id !== c.id && !x.system).map((x) => `<option value="${x.id}" ${x.id === c.parentId ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>` : ''}
        <label>اللون<div class="colors">${COLORS.map((col) => `<label class="color"><input type="radio" name="color" value="${col}" ${col === c.color ? 'checked' : ''}><i style="background:${col}"></i></label>`).join('')}</div></label>
        ${!isNew && c.parentId && !childrenOf(S, c.id).length ? `<div class="convert-box">
          <p class="hint">هل هذا اسم مكان تشتري منه (مثل بقالة أو مطعم معيّن)؟ حوّله إلى محل تحت "${h(parent?.name || '')}" مع نقل كل عملياته.</p>
          <button type="button" class="btn" data-convert>🏪 تحويل إلى محل</button></div>` : ''}
        <div class="row-end">${isNew ? '' : '<button type="button" class="btn danger ghost" data-del>حذف</button>'}<button class="btn primary">حفظ</button></div>
      </form>`);
    const f = m.el.querySelector('form');
    const conv = m.el.querySelector('[data-convert]');
    if (conv) conv.onclick = () => convertToMerchant(c, m);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!f.name.value.trim()) return;
      let newParent = f.parentId ? f.parentId.value || null : c.parentId;
      if (newParent && childrenOf(S, c.id).length) {
        toast('لا يمكن جعل تصنيف له تصنيفات فرعية تابعاً لتصنيف آخر', 'warn');
        newParent = c.parentId;
      }
      await db.put('categories', {
        ...c,
        id: c.id || uid(),
        name: f.name.value.trim(),
        icon: f.icon.value.trim() || '📁',
        color: f.color.value || c.color,
        parentId: newParent,
        order: c.order ?? 500,
        system: false,
      });
      if (parentId) open.add(parentId);
      m.close();
      toast('تم الحفظ');
      refresh();
    };
    if (!isNew)
      m.el.querySelector('[data-del]').onclick = async () => {
        const ids = descendants(S, c.id);
        const txs = S.transactions.filter((t) => ids.has(t.categoryId));
        const ms = S.merchants.filter((x) => ids.has(x.categoryId));
        const bs = S.budgets.filter((b) => ids.has(b.categoryId));
        const target = c.parentId || (c.kind === 'income' ? UNCAT_INC : UNCAT_EXP);
        const tName = catById(S, target)?.name;
        const msg = `حذف "${c.name}"${ids.size > 1 ? ' وتصنيفاته الفرعية' : ''}؟` +
          (txs.length || ms.length ? ` سيتم نقل ${txs.length} عملية و${ms.length} محل إلى "${tName}".` : '');
        if (!(await confirmBox(msg, { ok: 'حذف', danger: true }))) return;
        const ops = [
          ...[...ids].map((id) => ({ store: 'categories', op: 'del', id })),
          ...txs.map((t) => ({ store: 'transactions', value: { ...t, categoryId: target } })),
          ...ms.map((x) => ({ store: 'merchants', value: { ...x, categoryId: target } })),
          ...bs.map((b) => ({ store: 'budgets', op: 'del', id: b.id })),
        ];
        await db.batch(ops);
        m.close();
        toast('تم الحذف');
        refresh();
      };
  }

  /** تحويل تصنيف فرعي إلى محل تحت التصنيف الأب، مع نقل العمليات والمحلات بدون فقدان أي بيانات */
  async function convertToMerchant(c, m) {
    const parentId = c.parentId;
    const parent = catById(S, parentId);
    const inside = S.merchants.filter((x) => x.categoryId === c.id);
    const txs = S.transactions.filter((t) => t.categoryId === c.id);
    const now = Date.now();
    const ops = [];
    let msg;

    if (inside.length <= 1) {
      // يصبح التصنيف الفرعي محلاً واحداً باسمه، ويُدمج فيه المحل الموجود بداخله (إن وجد)
      const existing = inside[0] || null;
      const sameName = S.merchants.find((x) => x.id !== existing?.id && normalize(x.name) === normalize(c.name) && x.categoryId === parentId);
      const base = sameName || existing || { id: uid(), name: c.name, aliases: [], createdAt: now };
      const aliases = new Set([...(base.aliases || [])]);
      for (const src of [existing, sameName].filter(Boolean)) {
        if (normalize(src.name) !== normalize(c.name)) aliases.add(src.name);
        (src.aliases || []).forEach((a) => aliases.add(a));
      }
      aliases.delete(c.name);
      const merged = { ...base, name: c.name, aliases: [...aliases].filter((a) => normalize(a) !== normalize(c.name)), categoryId: parentId, updatedAt: now };
      ops.push({ store: 'merchants', value: merged });
      if (existing && sameName && existing.id !== merged.id) {
        ops.push({ store: 'merchants', op: 'del', id: existing.id });
        S.transactions.filter((t) => t.merchantId === existing.id && t.categoryId !== c.id)
          .forEach((t) => ops.push({ store: 'transactions', value: { ...t, merchantId: merged.id, updatedAt: now } }));
      }
      txs.forEach((t) => ops.push({ store: 'transactions', value: { ...t, categoryId: parentId, merchantId: merged.id, updatedAt: now } }));
      msg = `سيصبح "${c.name}" محلاً تحت "${parent?.name}"${existing && normalize(existing.name) !== normalize(c.name) ? ` (ويُدمج معه "${existing.name}" كاسم بديل)` : ''}، وتنتقل ${txs.length} عملية إليه.`;
    } else {
      // أكثر من محل بالداخل: تُنقل كمحلات مستقلة إلى التصنيف الأب
      inside.forEach((x) => ops.push({ store: 'merchants', value: { ...x, categoryId: parentId, updatedAt: now } }));
      txs.forEach((t) => ops.push({ store: 'transactions', value: { ...t, categoryId: parentId, updatedAt: now } }));
      msg = `يحتوي "${c.name}" على ${inside.length} محلات مختلفة، لذلك ستنتقل كمحلات مستقلة إلى "${parent?.name}" مع ${txs.length} عملية، ويُحذف التصنيف الفرعي.`;
    }

    // الميزانية: تنتقل للتصنيف الأب إن لم تكن له ميزانية
    S.budgets.filter((b) => b.categoryId === c.id).forEach((b) => {
      if (S.budgets.some((x) => x.categoryId === parentId)) ops.push({ store: 'budgets', op: 'del', id: b.id });
      else ops.push({ store: 'budgets', value: { ...b, categoryId: parentId } });
    });
    ops.push({ store: 'categories', op: 'del', id: c.id });

    if (!(await confirmBox(msg + ' لن تُحذف أي عملية.', { ok: 'تحويل' }))) return;
    await db.batch(ops);
    open.add(parentId);
    m.close();
    toast(inside.length <= 1 ? `تم تحويل "${c.name}" إلى محل ✓` : 'تم نقل المحلات ✓');
    refresh();
  }

  function merchantForm(mer, catId) {
    const isNew = !mer;
    mer = mer || { categoryId: catId, aliases: [] };
    const k = catById(S, mer.categoryId)?.kind || kind;
    const m = modal(`
      <h3>${isNew ? 'إضافة محل' : 'تعديل المحل'}</h3>
      <form class="form">
        <label>اسم المحل<input name="name" required value="${h(mer.name || '')}" placeholder="مثال: لولو"></label>
        <label>التصنيف<select name="categoryId">${categoryOptions(k, mer.categoryId, { empty: null })}</select></label>
        <label>أسماء بديلة كما تظهر في رسائل البنك (افصل بفاصلة)
          <textarea name="aliases" rows="2" placeholder="LULU, Lulu Hypermarket">${h((mer.aliases || []).join(', '))}</textarea></label>
        <p class="hint">يتعلم التطبيق الأسماء البديلة تلقائياً عند تصنيفك لرسائل البنك.</p>
        <fieldset class="logo-box"><legend>الشعار</legend>
          <div class="logo-row"><span data-prev></span>
            <div class="logo-btns">
              <label class="btn sm">📷 رفع صورة الشعار<input type="file" name="logoFile" accept="image/*" hidden></label>
              <button type="button" class="btn sm ghost" data-rmlogo ${mer.logo ? '' : 'hidden'}>إزالة الصورة</button>
            </div>
          </div>
          <div class="row2">
            <label>إيموجي<input name="icon" maxlength="4" value="${h(mer.icon || '')}" placeholder="⛽"></label>
            <label>موقع المحل (للشعار التلقائي)<input name="domain" dir="ltr" value="${h(mer.domain || '')}" placeholder="${h(brandDomain({ ...mer, domain: '' }) || 'example.com')}"></label>
          </div>
          ${S.settings.autoLogos === false ? '<p class="hint">الشعارات المعروفة متوقفة، وسيظهر شعار مصمم من اسم المحل. يمكنك تفعيل الشعارات المعروفة من الإعدادات ← المظهر.</p>' : '<p class="hint">إن لم يتوفر شعار معروف، يصمم التطبيق شعاراً من اسم المحل تلقائياً.</p>'}
        </fieldset>
        ${!isNew ? `<p class="hint">${S.transactions.filter((t) => t.merchantId === mer.id).length} عملية مرتبطة · <a href="#/tx?merchant=${mer.id}" data-close>عرض العمليات</a></p>` : ''}
        <div class="row-end">${isNew ? '' : '<button type="button" class="btn danger ghost" data-del>حذف</button>'}<button class="btn primary">حفظ</button></div>
      </form>`);
    const f = m.el.querySelector('form');
    let logo = mer.logo || '';
    const visual = () => ({ ...mer, name: f.name.value.trim() || mer.name, aliases: f.aliases.value.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean),
      icon: f.icon.value.trim(), domain: cleanDomain(f.domain.value), logo, categoryId: f.categoryId.value });
    const prev = () => (m.el.querySelector('[data-prev]').innerHTML = merchantBadge(visual(), { cls: 'big-ic' }));
    ['name', 'aliases', 'icon', 'domain', 'categoryId'].forEach((n) => f[n].addEventListener('change', prev));
    f.icon.addEventListener('input', prev);
    f.logoFile.onchange = async () => {
      const file = f.logoFile.files[0];
      if (!file) return;
      try {
        logo = await compressImage(file, 128, 0.85);
        m.el.querySelector('[data-rmlogo]').hidden = false;
        prev();
      } catch (err) { toast(err.message, 'error'); }
    };
    m.el.querySelector('[data-rmlogo]').onclick = (e) => { logo = ''; e.target.hidden = true; prev(); };
    prev();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const name = f.name.value.trim();
      if (!name) return;
      const look = { icon: f.icon.value.trim(), domain: cleanDomain(f.domain.value), logo };
      Object.assign(mer, look);
      const aliases = f.aliases.value.split(/[,،\n]/).map((s) => s.trim()).filter(Boolean);
      const newCat = f.categoryId.value;
      if (!isNew && newCat !== mer.categoryId) {
        await db.put('merchants', { ...mer, name, aliases });
        m.close();
        await load();
        return reassignMerchant({ ...mer, name, aliases }, newCat, true);
      }
      await db.put('merchants', { ...mer, id: mer.id || uid(), name, aliases, categoryId: newCat, createdAt: mer.createdAt || Date.now() });
      m.close();
      toast('تم حفظ المحل');
      refresh();
    };
    if (!isNew)
      m.el.querySelector('[data-del]').onclick = async () => {
        const n = S.transactions.filter((t) => t.merchantId === mer.id);
        if (!(await confirmBox(`حذف "${mer.name}"؟${n.length ? ` العمليات (${n.length}) ستبقى بتصنيفها الحالي مع اسم المحل كنص.` : ''}`, { ok: 'حذف', danger: true }))) return;
        await db.batch([
          { store: 'merchants', op: 'del', id: mer.id },
          ...n.map((t) => ({ store: 'transactions', value: { ...t, merchantId: null, merchantRaw: t.merchantRaw || mer.name } })),
        ]);
        m.close();
        refresh();
      };
  }
}
