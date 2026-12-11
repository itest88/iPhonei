// التقارير المالية مع التصدير إلى Excel و CSV و PDF.
import { S, accCurrency, base } from '../state.js';
import { METHODS, TX_TYPES, catPathText, filterTx, groupByAccount, groupByCategory, groupByMerchant, monthlySeries, sumType } from '../ledger.js';
import { addMonths, fmtDate, fmtMoney, h, monthKey, monthName, monthRange, parseYmd, shortMonth, today, ymd } from '../util.js';
import { $, accountOptions, categoryOptions, merchantOptions, methodOptions } from '../ui.js';
import { columns, donut, hbars } from '../charts.js';
import { exportCSV, exportXLSX, printHTML } from '../export.js';

const R = { preset: 'month', from: '', to: '', type: 'expense', categoryId: '', merchantId: '', accountId: '', method: '' };

const PRESETS = {
  month: 'هذا الشهر',
  lastMonth: 'الشهر السابق',
  '3m': 'آخر 3 أشهر',
  '6m': 'آخر 6 أشهر',
  year: 'هذه السنة',
  lastYear: 'السنة السابقة',
  all: 'كل الفترات',
  custom: 'فترة مخصصة',
};

function periodOf(p) {
  const t = today();
  const ym = monthKey(t);
  const y = +t.slice(0, 4);
  switch (p) {
    case 'month': return { from: `${ym}-01`, to: t };
    case 'lastMonth': return monthRange(addMonths(ym, -1));
    case '3m': return { from: `${addMonths(ym, -2)}-01`, to: t };
    case '6m': return { from: `${addMonths(ym, -5)}-01`, to: t };
    case 'year': return { from: `${y}-01-01`, to: t };
    case 'lastYear': return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    case 'all': return { from: '', to: '' };
    default: return { from: R.from, to: R.to };
  }
}

/** الفترة السابقة المماثلة للمقارنة */
function previousPeriod(p, from, to) {
  if (p === 'month') {
    const prev = addMonths(monthKey(from), -1);
    const day = Math.min(+to.slice(8, 10), +monthRange(prev).to.slice(8, 10));
    return { from: `${prev}-01`, to: `${prev}-${String(day).padStart(2, '0')}`, label: 'نفس الفترة من الشهر السابق' };
  }
  if (p === 'lastMonth') return { ...monthRange(addMonths(monthKey(from), -1)), label: 'الشهر الذي قبله' };
  if (p === 'year') {
    const y = +from.slice(0, 4) - 1;
    return { from: `${y}-01-01`, to: `${y}${to.slice(4)}`, label: 'نفس الفترة من السنة السابقة' };
  }
  if (!from || !to) return null;
  const a = parseYmd(from), b = parseYmd(to);
  const days = Math.round((b - a) / 864e5) + 1;
  const pe = new Date(a); pe.setDate(pe.getDate() - 1);
  const ps = new Date(pe); ps.setDate(ps.getDate() - days + 1);
  return { from: ymd(ps), to: ymd(pe), label: 'الفترة السابقة المماثلة' };
}

export function render(el) {
  el.innerHTML = `
  <div class="page-head"><h2>التقارير</h2></div>
  <div class="chips quick">
    <button class="chip" data-q="merch6">🏪 كم صرفت في محل خلال آخر 6 أشهر؟</button>
    <button class="chip" data-q="catYear">🗂️ مجموع تصنيف خلال السنة</button>
    <button class="chip" data-q="incYear">💼 الإيرادات خلال السنة</button>
    <button class="chip" data-q="vsLast">📊 هذا الشهر مقابل السابق</button>
  </div>
  <div class="card filters">
    <div class="grid3">
      <label>الفترة<select name="preset">${Object.entries(PRESETS).map(([k, v]) => `<option value="${k}" ${R.preset === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label data-custom>من<input type="date" name="from" value="${R.from}"></label>
      <label data-custom>إلى<input type="date" name="to" value="${R.to}"></label>
      <label>النوع<select name="type">${Object.entries(TX_TYPES).filter(([k]) => k !== 'transfer').map(([k, v]) => `<option value="${k}" ${R.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label>التصنيف<select name="categoryId">${categoryOptions(R.type, R.categoryId)}</select></label>
      <label>المحل / الجهة<select name="merchantId">${merchantOptions(R.merchantId, { kind: R.type })}</select></label>
      <label>الحساب<select name="accountId">${accountOptions(R.accountId, { includeArchived: true, empty: 'كل الحسابات' })}</select></label>
      <label>وسيلة الدفع<select name="method">${methodOptions(R.method, 'كل الوسائل')}</select></label>
    </div>
  </div>
  <div id="out"></div>`;

  const fl = $('.filters', el);
  const syncCustom = () => fl.querySelectorAll('[data-custom]').forEach((x) => (x.hidden = R.preset !== 'custom'));
  syncCustom();
  fl.addEventListener('change', (e) => {
    const n = e.target.name;
    R[n] = e.target.value;
    if (n === 'type') {
      R.categoryId = '';
      R.merchantId = '';
      return render(el);
    }
    syncCustom();
    draw();
  });
  el.querySelectorAll('[data-q]').forEach((b) =>
    (b.onclick = () => {
      const q = b.dataset.q;
      Object.assign(R, { categoryId: '', merchantId: '', accountId: '', method: '' });
      if (q === 'merch6') Object.assign(R, { preset: '6m', type: 'expense' });
      if (q === 'catYear') Object.assign(R, { preset: 'year', type: 'expense' });
      if (q === 'incYear') Object.assign(R, { preset: 'year', type: 'income' });
      if (q === 'vsLast') Object.assign(R, { preset: 'month', type: 'expense' });
      render(el);
      const focus = q === 'merch6' ? '[name=merchantId]' : q === 'catYear' ? '[name=categoryId]' : null;
      if (focus) { const s = $(focus, el); s.classList.add('pulse'); s.focus(); }
      if (q === 'vsLast') $('#cmp', el)?.scrollIntoView({ behavior: 'smooth' });
    })
  );

  function draw() {
    const cur = base();
    const f = (v) => fmtMoney(v, cur);
    const { from, to } = periodOf(R.preset);
    const filt = { from, to, categoryId: R.categoryId, merchantId: R.merchantId, accountId: R.accountId, method: R.method };
    const all = filterTx(S, filt);
    const list = all.filter((t) => t.type === R.type);
    const total = sumType(list, R.type);
    const inc = sumType(all, 'income'), exp = sumType(all, 'expense');
    const firstDate = from || list.map((t) => t.date).sort()[0] || today();
    const lastDate = to || today();
    const days = Math.max(1, Math.round((parseYmd(lastDate) - parseYmd(firstDate)) / 864e5) + 1);
    const nMonths = Math.max(1, days / 30.44);
    const byCat = groupByCategory(S, list, R.type, R.categoryId ? 'leaf' : 'root');
    const byMer = groupByMerchant(S, list, R.type);
    const byAcc = groupByAccount(S, list, R.type);
    const monthsN = R.preset === 'all' ? 12 : Math.min(24, Math.max(1, Math.ceil(nMonths)));
    const series = monthlySeries(S, monthsN, monthKey(lastDate), { categoryId: R.categoryId, merchantId: R.merchantId, accountId: R.accountId, method: R.method });

    const subject = R.merchantId ? `في ${S.merchMap.get(R.merchantId)?.name}` : R.categoryId ? `على ${catPathText(S, R.categoryId)}` : R.type === 'income' ? 'من جميع المصادر' : 'على جميع التصنيفات';
    const periodLabel = R.preset === 'custom' ? `من ${fmtDate(from)} إلى ${fmtDate(to)}` : PRESETS[R.preset];
    const verb = R.type === 'income' ? 'إجمالي إيراداتك' : 'صرفت';
    const answer = `${verb} ${R.type === 'income' ? 'خلال ' + periodLabel + ' ' + subject + ': ' : subject + ' خلال ' + periodLabel + ': '}<b>${f(total)}</b> في ${list.length} عملية${list.length ? ` · متوسط ${f(Math.round(total / nMonths))} شهرياً` : ''}.`;

    // المقارنة بالفترة السابقة
    const prev = R.preset !== 'all' ? previousPeriod(R.preset, from, to) : null;
    let cmpHtml = '';
    if (prev) {
      const pl = filterTx(S, { ...filt, from: prev.from, to: prev.to }).filter((t) => t.type === R.type);
      const ptotal = sumType(pl, R.type);
      const diff = total - ptotal;
      const pct = ptotal ? Math.round((diff / ptotal) * 100) : null;
      const pc = new Map(groupByCategory(S, pl, R.type, R.categoryId ? 'leaf' : 'root').map((c) => [c.id, c]));
      const ids = new Set([...byCat.map((c) => c.id), ...pc.keys()]);
      const rows = [...ids].map((id) => {
        const a = byCat.find((c) => c.id === id)?.total || 0;
        const b = pc.get(id)?.total || 0;
        const c = byCat.find((x) => x.id === id) || pc.get(id);
        return { name: `${c.icon} ${c.name}`, a, b, d: a - b };
      }).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
      const good = R.type === 'income' ? diff >= 0 : diff <= 0;
      cmpHtml = `<section class="card" id="cmp"><h3>المقارنة مع ${prev.label}</h3>
        <p class="answer">${fmtDate(prev.from)} – ${fmtDate(prev.to)}: ${f(ptotal)} ← الآن ${f(total)}
        <b class="${good ? 'pos' : 'neg'}">(${diff >= 0 ? '+' : ''}${f(diff)}${pct != null ? ` · ${pct >= 0 ? '+' : ''}${pct}%` : ''})</b></p>
        ${rows.length ? `<table class="tbl"><thead><tr><th>التصنيف</th><th>السابقة</th><th>الحالية</th><th>الفرق</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${h(r.name)}</td><td class="num">${f(r.b)}</td><td class="num">${f(r.a)}</td><td class="num ${r.d > 0 === (R.type === 'income') ? 'pos' : r.d ? 'neg' : ''}">${r.d >= 0 ? '+' : ''}${f(r.d)}</td></tr>`).join('')}</tbody></table>` : ''}
      </section>`;
    }

    const table = (rows, cols) => `<table class="tbl"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
    $('#out', el).innerHTML = `
      <section class="card answer-card"><p class="answer">${answer}</p>
        <div class="kpis"><div class="kpi sm"><small>الإيرادات</small><b class="pos">${f(inc)}</b></div>
        <div class="kpi sm"><small>المصروفات</small><b class="neg">${f(exp)}</b></div>
        <div class="kpi sm"><small>الصافي</small><b class="${inc - exp < 0 ? 'neg' : 'pos'}">${f(inc - exp)}</b></div>
        <div class="kpi sm"><small>المتوسط اليومي</small><b>${f(Math.round(total / days))}</b></div></div>
        <div class="row wrap export">
          <button class="btn sm" data-x="xlsx">⬇️ Excel</button><button class="btn sm" data-x="csv">⬇️ CSV</button><button class="btn sm" data-x="pdf">🖨️ PDF</button>
        </div></section>
      ${cmpHtml}
      <div class="dash-grid">
        <section class="card"><h3>حسب التصنيف</h3>${donut(byCat.map((c) => ({ label: `${c.icon} ${c.name}`, value: c.total, color: c.color })), { center: fmtMoney(total, cur, { plain: true }), sub: TX_TYPES[R.type].label, fmt: f })}</section>
        <section class="card"><h3>${R.type === 'income' ? 'حسب المصدر' : 'حسب المحل'}</h3>${hbars(byMer.map((m) => ({ label: `${m.name} (${m.count})`, value: m.total })), { fmt: f, max: 10 })}</section>
        <section class="card"><h3>شهرياً</h3>${columns(series.map((s) => ({ label: shortMonth(s.ym), v: R.type === 'income' ? s.income : s.expense })), [{ key: 'v', label: TX_TYPES[R.type].label, color: R.type === 'income' ? 'var(--pos)' : 'var(--neg)' }])}</section>
        <section class="card"><h3>حسب الحساب</h3>${hbars(byAcc.map((a) => ({ label: a.name, value: a.total })), { fmt: f })}</section>
      </div>
      <section class="card"><h3>تفصيل حسب التصنيف</h3>${byCat.length ? table(byCat.map((c) => `<tr><td>${h(c.icon)} ${h(c.name)}</td><td>${c.count}</td><td class="num">${f(c.total)}</td><td>${total ? Math.round((c.total / total) * 100) : 0}%</td></tr>`), ['التصنيف', 'العدد', 'المبلغ', 'النسبة']) : '<p class="hint">لا بيانات</p>'}</section>
      <section class="card"><h3>العمليات (${list.length})</h3>${list.length ? table(list.slice(0, 300).map((t) => `<tr data-go="${t.id}"><td>${fmtDate(t.date)}</td><td>${h(S.merchMap.get(t.merchantId)?.name || t.payee || t.merchantRaw || '')}</td><td>${h(catPathText(S, t.categoryId))}</td><td class="num">${fmtMoney(t.amount, accCurrency(t.accountId))}</td></tr>`), ['التاريخ', 'الجهة', 'التصنيف', 'المبلغ']) + (list.length > 300 ? '<p class="hint">تُعرض أول 300 — التصدير يشمل الكل.</p>' : '') : '<p class="hint">لا توجد عمليات.</p>'}</section>`;

    el.querySelectorAll('[data-go]').forEach((r) => (r.onclick = () => (location.hash = '#/tx/' + r.dataset.go)));
    const title = `تقرير ${TX_TYPES[R.type].label} — ${periodLabel}`;
    const txRows = () => [
      ['التاريخ', 'الوقت', 'النوع', 'المبلغ', 'العملة', 'التصنيف الرئيسي', 'التصنيف الفرعي', 'المحل/الجهة', 'الحساب', 'الحساب المستلم', 'وسيلة الدفع', 'البطاقة', 'الموقع', 'ملاحظات', 'المصدر'],
      ...all.map((t) => {
        const path = t.categoryId ? catPathText(S, t.categoryId).split(' ← ') : [];
        const card = S.cards.find((c) => c.id === t.cardId);
        return [t.date, t.time || '', TX_TYPES[t.type].label, (t.type === 'expense' ? -1 : 1) * t.amount / 100, accCurrency(t.accountId), path[0] || '', path.slice(1).join(' ← '),
          S.merchMap.get(t.merchantId)?.name || t.payee || t.merchantRaw || '', S.accounts.find((a) => a.id === t.accountId)?.name || '',
          S.accounts.find((a) => a.id === t.toAccountId)?.name || '', METHODS[t.method] || '', card ? `${card.name} ${card.last4 || ''}` : '', t.location || '', t.note || '',
          t.source === 'manual' ? 'يدوي' : 'رسالة بنكية'];
      }),
    ];
    el.querySelector('[data-x="csv"]').onclick = () => exportCSV(`masrofati-${from || 'all'}-${to || today()}.csv`, txRows());
    el.querySelector('[data-x="xlsx"]').onclick = () =>
      exportXLSX(`masrofati-${from || 'all'}-${to || today()}.xlsx`, [
        { name: 'ملخص', rows: [['البند', 'القيمة'], ['التقرير', title], ['الإيرادات', inc / 100], ['المصروفات', exp / 100], ['الصافي', (inc - exp) / 100], [`إجمالي ${TX_TYPES[R.type].label}`, total / 100], ['عدد العمليات', list.length]] },
        { name: 'حسب التصنيف', rows: [['التصنيف', 'العدد', 'المبلغ'], ...byCat.map((c) => [c.name, c.count, c.total / 100])] },
        { name: 'حسب المحل', rows: [['المحل/الجهة', 'العدد', 'المبلغ'], ...byMer.map((m) => [m.name, m.count, m.total / 100])] },
        { name: 'شهري', rows: [['الشهر', 'الإيرادات', 'المصروفات', 'الصافي'], ...series.map((s) => [monthName(s.ym), s.income / 100, s.expense / 100, (s.income - s.expense) / 100])] },
        { name: 'العمليات', rows: txRows() },
      ]);
    el.querySelector('[data-x="pdf"]').onclick = () =>
      printHTML(title, `<h1>مصروفاتي — ${h(title)}</h1><p class="muted">${h(subject)} · أُنشئ ${fmtDate(today())}</p>
        <div class="kpis"><div class="kpi">الإيرادات<b>${f(inc)}</b></div><div class="kpi">المصروفات<b>${f(exp)}</b></div><div class="kpi">الصافي<b>${f(inc - exp)}</b></div><div class="kpi">${TX_TYPES[R.type].label}<b>${f(total)}</b></div></div>
        <h2>حسب التصنيف</h2><table><tr><th>التصنيف</th><th>العدد</th><th>المبلغ</th></tr>${byCat.map((c) => `<tr><td>${h(c.name)}</td><td>${c.count}</td><td class="num">${f(c.total)}</td></tr>`).join('')}</table>
        <h2>حسب المحل</h2><table><tr><th>المحل</th><th>العدد</th><th>المبلغ</th></tr>${byMer.slice(0, 30).map((m) => `<tr><td>${h(m.name)}</td><td>${m.count}</td><td class="num">${f(m.total)}</td></tr>`).join('')}</table>
        <h2>العمليات</h2><table><tr><th>التاريخ</th><th>الجهة</th><th>التصنيف</th><th>المبلغ</th></tr>${list.map((t) => `<tr><td>${fmtDate(t.date)}</td><td>${h(S.merchMap.get(t.merchantId)?.name || t.payee || t.merchantRaw || '')}</td><td>${h(catPathText(S, t.categoryId))}</td><td class="num">${fmtMoney(t.amount, accCurrency(t.accountId))}</td></tr>`).join('')}</table>`);
  }
  draw();
}

