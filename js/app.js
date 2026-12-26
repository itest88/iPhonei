// نقطة البداية: التهيئة، الموجّه (Router)، القفل بالرمز، والإشعارات.
import { openDB } from './db.js';
import { ensureSeed } from './seed.js';
import { S, load, setNotifyHook } from './state.js';
import { applyTheme } from './theme.js';
import { sha256 } from './util.js';
import { $, toast } from './ui.js';
import { syncInbox } from './inbox.js';
import * as home from './views/home.js';
import * as txv from './views/tx.js';
import * as add from './views/add.js';
import * as accounts from './views/accounts.js';
import * as categories from './views/categories.js';
import * as budgets from './views/budgets.js';
import * as reports from './views/reports.js';
import * as settings from './views/settings.js';

const NAV = [
  ['', 'الرئيسية', '🏠'],
  ['tx', 'العمليات', '📋'],
  ['add', 'إضافة عملية', '➕'],
  ['accounts', 'الحسابات والبطاقات', '🏦'],
  ['categories', 'التصنيفات', '🗂️'],
  ['budgets', 'الميزانيات', '🎯'],
  ['reports', 'التقارير', '📊'],
  ['settings', 'الإعدادات', '⚙️'],
];
// الشريط السفلي في الجوال: أهم 4 + زر الإضافة في المنتصف
const BOTTOM = ['', 'tx', 'add', 'reports', 'more'];

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  return { parts: path.split('/').filter(Boolean), params };
}

function renderNav(active) {
  $('#side').innerHTML = `<div class="brand"><span class="logo">م</span><div><b>مصروفاتي</b><small>My Expenses</small></div></div>
    <nav>${NAV.map(([k, l, i]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}"><span>${i}</span>${l}</a>`).join('')}</nav>`;
  $('#bottom').innerHTML = BOTTOM.map((k) => {
    if (k === 'add') return `<a href="#/add/sms" class="fab" aria-label="إضافة عملية">＋</a>`;
    if (k === 'more') return `<button class="${['accounts', 'categories', 'budgets', 'settings'].includes(active) ? 'on' : ''}" id="moreBtn"><span>☰</span>المزيد</button>`;
    const n = NAV.find((x) => x[0] === k);
    return `<a href="#/${k}" class="${active === k ? 'on' : ''}"><span>${n[2]}</span>${k === '' ? 'الرئيسية' : n[1]}</a>`;
  }).join('');
  $('#moreBtn').onclick = () => document.body.classList.toggle('more-open');
}

async function route() {
  document.body.classList.remove('more-open');
  const { parts, params } = parseHash();
  const view = $('#view');
  const [a, b] = parts;
  const active = a === 'edit' ? 'tx' : a || '';
  renderNav(active === 'add' ? 'add' : active);
  view.scrollTop = 0;
  window.scrollTo(0, 0);
  try {
    if (!a) home.render(view);
    else if (a === 'tx' && b) await txv.renderDetails(view, b);
    else if (a === 'tx') txv.render(view, params);
    else if (a === 'add' && b === 'sms') add.renderSms(view, params);
    else if (a === 'add') add.renderManual(view, params);
    else if (a === 'edit' && b) add.renderManual(view, {}, b);
    else if (a === 'accounts') accounts.render(view);
    else if (a === 'categories') categories.render(view);
    else if (a === 'budgets') budgets.render(view);
    else if (a === 'reports') reports.render(view);
    else if (a === 'settings') settings.render(view);
    else view.innerHTML = '<div class="empty">الصفحة غير موجودة. <a href="#/">الرئيسية</a></div>';
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty">حدث خطأ: ${e.message}</div>`;
  }
}

/* ---------------- القفل بالرمز ---------------- */
let hiddenAt = 0;
function lockScreen() {
  if (!S.settings.pinHash || document.getElementById('lock')) return Promise.resolve();
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'lock';
    let pin = '';
    el.innerHTML = `<div class="lock-box"><span class="logo big">م</span><h2>مصروفاتي</h2><p>أدخل الرمز السري</p>
      <div class="dots"></div><p class="lock-err"></p>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => `<button ${k === '' ? 'disabled class="blank"' : ''} data-k="${k}">${k}</button>`).join('')}</div></div>`;
    document.body.appendChild(el);
    document.body.classList.add('locked');
    const dots = el.querySelector('.dots');
    const draw = () => (dots.innerHTML = Array.from({ length: S.settings.pinLen || 4 }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''));
    draw();
    const len = S.settings.pinLen || 4;
    const tryPin = async () => {
      if (pin.length < len) return;
      const ok = (await sha256((S.settings.pinSalt || '') + pin)) === S.settings.pinHash;
      if (ok) {
        el.remove();
        document.body.classList.remove('locked');
        resolve();
      } else {
        el.querySelector('.lock-err').textContent = 'رمز غير صحيح';
        el.querySelector('.lock-box').classList.add('shake');
        setTimeout(() => el.querySelector('.lock-box')?.classList.remove('shake'), 400);
        pin = '';
        draw();
      }
    };
    const press = (k) => {
      if (k === '⌫') pin = pin.slice(0, -1);
      else if (pin.length < 8) pin += k;
      if (k !== '⌫') el.querySelector('.lock-err').textContent = '';
      draw();
      tryPin();
    };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (b && b.dataset.k !== '') press(b.dataset.k);
    });
    window.addEventListener('keydown', function kd(e) {
      if (!document.getElementById('lock')) return window.removeEventListener('keydown', kd);
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') press('⌫');
    });
  });
}

document.addEventListener('visibilitychange', async () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  if (S.settings.pinHash && hiddenAt && Date.now() - hiddenAt > 60_000) await lockScreen();
  pullInbox();
});
window.addEventListener('app-lock', () => lockScreen());

/* ---------------- الإشعارات ---------------- */
setNotifyHook(async (title, body, kind) => {
  toast(`${title} — ${body}`, kind === 'error' ? 'error' : 'warn', 6000);
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', lang: 'ar', dir: 'rtl' });
      else new Notification(title, { body });
    }
  } catch {}
});

/* ---------------- صندوق رسائل البنك ---------------- */
async function pullInbox(force = false) {
  if (document.getElementById('lock')) return;
  try {
    const n = await syncInbox({ force });
    if (!n) return;
    if (n.saved || n.review) {
      toast([n.saved && `سُجّلت ${n.saved === 1 ? 'عملية جديدة' : n.saved + ' عمليات جديدة'} ✓`, n.review && `${n.review} تحتاج مراجعتك`].filter(Boolean).join(' — '), n.review ? 'warn' : 'ok', 5000);
    } else if (force) toast('لا توجد رسائل جديدة');
    // تحديث الشاشات التي تعرض البيانات فقط، دون مقاطعة نموذج مفتوح
    const [a, b] = parseHash().parts;
    if (!a || (a === 'tx' && !b && (n.saved || n.review))) route();
  } catch (e) {
    // قد تكون عمليات سُجّلت قبل انقطاع الاتصال
    if (!parseHash().parts[0]) route();
    // انقطاع الإنترنت عند الفتح أمر عادي ولا يستحق تنبيهاً
    if (force || !e.offline) toast(e.message, 'error', 6000);
  }
}
window.addEventListener('inbox-sync', () => pullInbox(true));

/* ---------------- التشغيل ---------------- */
async function boot() {
  try {
    await openDB();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    await ensureSeed();
    await load();
  } catch (e) {
    document.getElementById('view').innerHTML = `<div class="empty">تعذر فتح قاعدة البيانات: ${e.message}<br>إذا كنت تستخدم التصفح الخاص فافتح التطبيق في نافذة عادية.</div>`;
    return;
  }
  applyTheme();
  await lockScreen();
  window.addEventListener('hashchange', route);
  route();
  pullInbox();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
