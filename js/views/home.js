// الشاشة الرئيسية: ملخص الوضع المالي والرسوم البيانية.
import { S, base } from '../state.js';
import {
  balanceSeries, budgetUsage, filterTx, groupByCategory, groupByMerchant, monthlySeries, netWorth, periodTotals, sumType, ACCOUNT_TYPES,
} from '../ledger.js';
import { addMonths, fmtMoney, h, monthKey, monthName, monthRange, shortMonth, today } from '../util.js';
import { columns, donut, hbars, line } from '../charts.js';
import { txRow } from '../ui.js';
import { importFromClipboard, reviewPending } from './add.js';
import { inboxReady, pendingMessages } from '../inbox.js';

let viewMonth = null;

export function render(el) {
  const cur = base();
  const nowYm = monthKey(today());
  if (!viewMonth) viewMonth = nowYm;
  const { from, to } = monthRange(viewMonth);
  const list = filterTx(S, { from, to });
  const inc = sumType(list, 'income');
  const exp = sumType(list, 'expense');
  const nw = netWorth(S, cur);
  const per = periodTotals(S, S.settings.weekStart ?? 0);
  const byCat = groupByCategory(S, list, 'expense');
  const byMer = groupByMerchant(S, list, 'expense');
  const byInc = groupByCategory(S, list, 'income', 'leaf');
  const months = monthlySeries(S, 6, viewMonth);
  const bal = balanceSeries(S, 12, cur);
  const budgets = budgetUsage(S, viewMonth).slice(0, 4);
  const recent = filterTx(S, {}).slice(0, 6);
  const f = (v) => fmtMoney(v, cur);
  const first = !S.transactions.length;
  const pending = pendingMessages();
  const auto = inboxReady();

  el.innerHTML = `
  ${first ? `<div class="card welcome"><h2>أهلاً بك في مصروفاتي 👋</h2>
    <p>ابدأ بخطوتين: <b>١)</b> أضف حساباتك وبطاقاتك وأرصدتها الافتتاحية. <b>٢)</b> الصق رسالة بنكية أو أضف عملية.</p>
    <div class="row"><a class="btn primary" href="#/accounts">إعداد الحسابات</a><a class="btn" href="#/add/sms">لصق رسالة بنكية</a></div></div>` : ''}

  <section class="hero card">
    <div class="hero-top"><span>صافي الرصيد في جميع الحسابات</span></div>
    <div class="hero-amt ${nw.net < 0 ? 'neg' : ''}">${f(nw.net)}</div>
    <div class="hero-sub"><span>الأصول ${f(nw.assets)}</span>${nw.liabilities ? `<span>الالتزامات ${f(nw.liabilities)}</span>` : ''}</div>
    <div class="acc-strip">${S.accounts.filter((a) => !a.archived).map((a) => `<a href="#/tx?account=${a.id}" class="acc-chip">
      <small>${h(a.name)}</small><b class="${(nw.balances[a.id] || 0) < 0 ? 'neg' : ''}">${fmtMoney(nw.balances[a.id] || 0, a.currency)}</b></a>`).join('')}</div>
  </section>

  ${pending.length ? `<button class="btn primary inbox-btn" id="review">📝 ${pending.length === 1 ? 'رسالة بنكية تحتاج' : `${pending.length} رسائل بنكية تحتاج`} مراجعتك<small>${h([...new Set(pending.map((p) => p.reason).filter(Boolean))].slice(0, 2).join('، '))}</small></button>` : ''}
  ${auto ? `<button class="btn ghost inbox-btn" id="sync">🔄 تحديث رسائل البنك${S.settings.inboxLast ? `<small>آخر تحديث ${h(S.settings.inboxLast)}</small>` : ''}</button>`
    : '<button class="btn inbox-btn" id="inbox">📥 استيراد رسائل البنك من الحافظة</button>'}

  <div class="month-nav">
    <button class="icon-btn" data-m="-1" aria-label="الشهر السابق">›</button>
    <b>${monthName(viewMonth)}</b>
    <button class="icon-btn" data-m="1" aria-label="الشهر التالي" ${viewMonth >= nowYm ? 'disabled' : ''}>‹</button>
  </div>

  <section class="kpis">
    <div class="kpi"><small>الإيرادات</small><b class="pos">${f(inc)}</b></div>
    <div class="kpi"><small>المصروفات</small><b class="neg">${f(exp)}</b></div>
    <div class="kpi"><small>صافي الدخل</small><b class="${inc - exp < 0 ? 'neg' : 'pos'}">${f(inc - exp)}</b></div>
  </section>

  <section class="kpis four">
    <div class="kpi sm"><small>اليوم</small><b>${f(per.day)}</b></div>
    <div class="kpi sm"><small>هذا الأسبوع</small><b>${f(per.week)}</b></div>
    <div class="kpi sm"><small>هذا الشهر</small><b>${f(per.month)}</b></div>
    <div class="kpi sm"><small>هذه السنة</small><b>${f(per.year)}</b></div>
  </section>
  <p class="hint center">المصروفات حسب الفترة (لا تشمل التحويلات بين الحسابات)</p>

  <div class="dash-grid">
    <section class="card"><h3>المصروفات حسب التصنيف</h3>
      ${donut(byCat.map((c) => ({ label: `${c.icon} ${c.name}`, value: c.total, color: c.color })), { center: fmtMoney(exp, cur, { plain: true }), sub: 'مصروفات', fmt: f })}</section>

    <section class="card"><h3>المصروفات حسب المحلات</h3>
      ${hbars(byMer.map((m) => ({ label: `${m.name} (${m.count})`, value: m.total })), { fmt: f })}</section>

    <section class="card"><h3>الإيرادات حسب المصدر</h3>
      ${hbars(byInc.map((c) => ({ label: `${c.icon} ${c.name}`, value: c.total, color: c.color })), { fmt: f, color: 'var(--pos)' })}</section>

    <section class="card"><h3>مقارنة الأشهر</h3>
      ${columns(months.map((m) => ({ label: shortMonth(m.ym), expense: m.expense, income: m.income })), [
        { key: 'income', label: 'الإيرادات', color: 'var(--pos)' },
        { key: 'expense', label: 'المصروفات', color: 'var(--neg)' },
      ])}</section>

    <section class="card"><h3>تطور صافي الرصيد (12 شهراً)</h3>
      ${line(bal.map((b) => ({ label: shortMonth(b.ym), value: b.value })))}</section>

    <section class="card"><h3>الميزانيات <a class="link" href="#/budgets">الكل</a></h3>
      ${budgets.length ? budgets.map((b) => `<div class="bud sm"><div class="bud-top"><span>${h(b.cat?.icon || '')} ${h(b.cat?.name || '')}</span>
        <b>${Math.round(b.pct)}%</b></div><div class="bar"><i class="${b.level}" style="width:${Math.min(b.pct, 100)}%"></i></div></div>`).join('')
        : '<p class="hint">لم تحدد ميزانيات بعد. <a href="#/budgets">أضف ميزانية</a></p>'}</section>
  </div>

  <section class="card"><h3>آخر العمليات <a class="link" href="#/tx">عرض الكل</a></h3>
    ${recent.length ? `<div class="tx-list">${recent.map(txRow).join('')}</div>` : '<p class="hint">لا توجد عمليات بعد.</p>'}</section>`;

  const on = (sel, fn) => { const b = el.querySelector(sel); if (b) b.onclick = fn; };
  on('#inbox', () => importFromClipboard());
  on('#review', () => reviewPending());
  on('#sync', () => window.dispatchEvent(new Event('inbox-sync')));
  el.querySelectorAll('[data-m]').forEach((b) =>
    b.addEventListener('click', () => {
      viewMonth = addMonths(viewMonth, +b.dataset.m);
      render(el);
    })
  );
}
