// الإعدادات: المظهر، القفل برمز، الذكاء الاصطناعي، النسخ الاحتياطي والاستعادة.
import { S, load, setSetting } from '../state.js';
import { db } from '../db.js';
import { CURRENCIES, download, h, sha256, today } from '../util.js';
import { $, confirmBox, modal, toast } from '../ui.js';
import { applyTheme } from '../theme.js';
import { INBOX_MARK as INBOX } from './add.js';
import { inboxReady, verifyInbox } from '../inbox.js';
import { parseRepo } from '../inbox-rules.js';

export const APP_VERSION = '1.5.0';

export function render(el) {
  const st = S.settings;
  const hasPin = !!st.pinHash;
  el.innerHTML = `
  <div class="page-head"><h2>الإعدادات</h2></div>

  <section class="card"><h3>المظهر</h3>
    <div class="segs">${[['auto', 'تلقائي'], ['light', 'نهاري ☀️'], ['dark', 'ليلي 🌙']].map(([k, v]) => `<button class="seg ${(st.theme || 'auto') === k ? 'on' : ''}" data-theme="${k}">${v}</button>`).join('')}</div>
    <div class="grid2">
      <label>العملة الأساسية<select id="baseCur">${Object.entries(CURRENCIES).map(([k, v]) => `<option value="${k}" ${(st.baseCurrency || 'SAR') === k ? 'selected' : ''}>${k} — ${v.ar}</option>`).join('')}</select></label>
      <label>بداية الأسبوع<select id="week">${[[0, 'الأحد'], [6, 'السبت'], [1, 'الإثنين']].map(([k, v]) => `<option value="${k}" ${(st.weekStart ?? 0) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    </div>
    <label class="check"><input type="checkbox" id="autoLogos" ${st.autoLogos !== false ? 'checked' : ''}> عرض شعارات التصنيفات والمحلات (المعروفة تلقائياً، والمصممة من الاسم عند عدم توفرها)</label>
    <p class="hint">يجلب التطبيق الشعار من خدمة أيقونات Google باسم موقع العلامة فقط (مثل netflix.com)، دون أي مبالغ أو بيانات شخصية. إن لم يتوفر شعار معروف، يصمم التطبيق شعاراً من اسم المحل. ويمكنك أيضاً رفع شعار أو اختيار إيموجي لأي محل من «التصنيفات».</p>
  </section>

  <section class="card"><h3>🔒 حماية التطبيق</h3>
    <p class="hint">${hasPin ? 'التطبيق محمي برمز سري، ويُقفل تلقائياً بعد دقيقة من الخروج منه.' : 'أضف رمزاً سرياً (4–8 أرقام) لفتح التطبيق.'}</p>
    <div class="row wrap"><button class="btn ${hasPin ? '' : 'primary'}" id="pin">${hasPin ? 'تغيير الرمز' : 'تعيين رمز سري'}</button>
    ${hasPin ? '<button class="btn ghost" id="nopin">إزالة الرمز</button><button class="btn ghost" id="lockNow">قفل الآن</button>' : ''}</div>
    <p class="hint">بياناتك محفوظة على هذا الجهاز${inboxReady() ? '، ورسائل البنك تمر عبر مستودعك الخاص في GitHub' : ' فقط (لا يوجد خادم)'}. احرص على أخذ نسخة احتياطية دورياً.</p>
  </section>

  <section class="card"><h3>✨ الذكاء الاصطناعي (اختياري)</h3>
    <p class="hint">المحلّل المدمج يفهم رسائل البنوك السعودية الشائعة بدون إنترنت. للرسائل غير المعتادة يمكنك تفعيل التحليل بنموذج Claude بإدخال مفتاح API خاص بك من console.anthropic.com. يُحفظ المفتاح على جهازك فقط، وتُرسل نصوص الرسائل التي تختار تحليلها إلى Anthropic فقط عند ضغطك زر "تحليل بالذكاء الاصطناعي"، وتُحتسب تكلفتها على حسابك.</p>
    <label>مفتاح Claude API<input id="aiKey" type="password" autocomplete="off" placeholder="sk-ant-…" value="${h(st.aiKey || '')}"></label>
    <div class="row"><button class="btn sm" id="saveAi">حفظ المفتاح</button>${st.aiKey ? '<button class="btn sm ghost" id="delAi">حذف المفتاح</button>' : ''}</div>
  </section>

  <section class="card"><h3>💾 النسخ الاحتياطي والاستعادة</h3>
    <p class="hint">${st.lastBackup ? 'آخر نسخة احتياطية: ' + h(st.lastBackup) : 'لم تأخذ نسخة احتياطية بعد.'} عدد العمليات: ${S.transactions.length}</p>
    <div class="row wrap">
      <button class="btn primary" id="backup">⬇️ تنزيل نسخة احتياطية</button>
      <label class="btn">⬆️ استعادة من ملف<input type="file" id="restore" accept="application/json,.json" hidden></label>
    </div>
    <p class="hint">على الآيفون: احفظ الملف في تطبيق "الملفات" أو iCloud Drive.</p>
  </section>

  ${inboxSection()}

  ${autoSmsSection()}

  <section class="card"><h3>📲 التثبيت على الجوال</h3>
    <ol class="help"><li>افتح التطبيق في Safari.</li><li>اضغط زر المشاركة <b>⎋</b>.</li><li>اختر <b>"إضافة إلى الشاشة الرئيسية"</b>.</li></ol>
    <p class="hint">بعدها يعمل كتطبيق مستقل وبدون إنترنت.</p>
  </section>

  <section class="card danger-zone"><h3>منطقة الخطر</h3>
    <p class="hint">الحذف نهائي ولا يمكن التراجع عنه. خذ نسخة احتياطية أولاً.</p>
    <div class="wipe-list">
      <button class="btn danger ghost" id="wipeTx">حذف جميع العمليات (${S.transactions.length})</button>
      <button class="btn danger ghost" id="wipeCards">حذف جميع البطاقات (${S.cards.length})</button>
      <button class="btn danger ghost" id="wipeAcc">حذف جميع الحسابات (${S.accounts.length})</button>
      <button class="btn danger" id="wipe">حذف كل البيانات</button>
    </div></section>
  <p class="hint center">مصروفاتي | My Expenses — الإصدار ${APP_VERSION}</p>`;

  el.querySelectorAll('[data-copy]').forEach((b) =>
    (b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast('تم النسخ ✓'); } catch { toast('انسخ النص يدوياً', 'warn'); }
    })
  );
  el.querySelectorAll('[data-theme]').forEach((b) =>
    (b.onclick = async () => { await setSetting('theme', b.dataset.theme); applyTheme(); render(el); })
  );
  $('#baseCur', el).onchange = async (e) => { await setSetting('baseCurrency', e.target.value); toast('تم الحفظ'); };
  $('#autoLogos', el).onchange = async (e) => { await setSetting('autoLogos', e.target.checked); toast(e.target.checked ? 'تم تفعيل الشعارات' : 'تم إيقاف الشعارات'); };
  $('#week', el).onchange = async (e) => { await setSetting('weekStart', +e.target.value); toast('تم الحفظ'); };

  $('#pin', el).onclick = () => pinDialog(async (pin) => {
    const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
    await setSetting('pinSalt', salt);
    await setSetting('pinHash', await sha256(salt + pin));
    await setSetting('pinLen', pin.length);
    toast('تم تعيين الرمز السري');
    render(el);
  });
  const np = $('#nopin', el);
  if (np) np.onclick = async () => {
    if (!(await confirmBox('إزالة الرمز السري؟', { ok: 'إزالة' }))) return;
    await setSetting('pinHash', null);
    toast('تمت إزالة الرمز');
    render(el);
  };
  const ln = $('#lockNow', el);
  if (ln) ln.onclick = () => window.dispatchEvent(new Event('app-lock'));

  $('#saveAi', el).onclick = async () => {
    const k = $('#aiKey', el).value.trim();
    if (k && !k.startsWith('sk-')) return toast('صيغة المفتاح غير صحيحة', 'warn');
    await setSetting('aiKey', k || null);
    toast(k ? 'تم حفظ المفتاح' : 'تم الحذف');
    render(el);
  };
  const da = $('#delAi', el);
  if (da) da.onclick = async () => { await setSetting('aiKey', null); render(el); };

  $('#saveInbox', el).onclick = async (e) => {
    const btn = e.currentTarget;
    const repo = parseRepo($('#inboxRepo', el).value);
    const token = $('#inboxToken', el).value.trim();
    if (!repo) return toast('اكتب المستودع بهذا الشكل: اسم-الحساب/اسم-المستودع', 'warn', 5000);
    if (!token) return toast('الصق المفتاح أولاً', 'warn');
    btn.disabled = true;
    btn.textContent = '⏳ جاري التحقق…';
    try {
      await verifyInbox(repo, token);
      await setSetting('inboxRepo', repo);
      await setSetting('inboxToken', token);
      toast('تم ربط الصندوق ✓');
      render(el);
      window.dispatchEvent(new Event('inbox-sync'));
    } catch (err) {
      toast(err.message, 'error', 7000);
      btn.disabled = false;
      btn.textContent = 'تحقق وحفظ';
    }
  };
  const di = $('#delInbox', el);
  if (di) di.onclick = async () => {
    if (!(await confirmBox('إيقاف الاستقبال التلقائي؟ العمليات المسجلة تبقى كما هي.', { ok: 'إيقاف' }))) return;
    await setSetting('inboxToken', null);
    render(el);
  };

  $('#backup', el).onclick = async () => {
    const data = await db.exportAll();
    // لا نضع المفاتيح السرية في النسخة الاحتياطية
    data.data.settings = data.data.settings.filter((s) => s.key !== 'aiKey' && s.key !== 'inboxToken');
    download(`masrofati-backup-${today()}.json`, JSON.stringify(data), 'application/json');
    await setSetting('lastBackup', new Date().toLocaleString('ar-SA-u-nu-latn'));
    toast('تم تنزيل النسخة الاحتياطية');
    render(el);
  };
  $('#restore', el).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const n = data?.data?.transactions?.length ?? 0;
      if (!(await confirmBox(`استعادة النسخة (${n} عملية)؟ سيتم استبدال جميع البيانات الحالية.`, { ok: 'استعادة', danger: true }))) return;
      const { aiKey: keepKey, inboxToken: keepToken, inboxRepo: keepRepo } = S.settings;
      await db.importAll(data);
      if (keepKey) await db.setSetting('aiKey', keepKey);
      if (keepToken) {
        await db.setSetting('inboxToken', keepToken);
        await db.setSetting('inboxRepo', keepRepo);
      }
      await load();
      applyTheme();
      toast('تمت الاستعادة بنجاح');
      location.hash = '#/';
    } catch (err) {
      toast('فشلت الاستعادة: ' + err.message, 'error', 5000);
    } finally {
      e.target.value = '';
    }
  };
  // حذف جزئي: تأكيد يوضح ما سيُحذف وما سيبقى، ثم حذف ذرّي
  const wipePart = (sel, { count, guard, msg, ok, ops, reset = [], done }) => {
    $(sel, el).onclick = async () => {
      if (!count()) return toast('لا يوجد شيء لحذفه', 'warn');
      const blocked = guard?.();
      if (blocked) return toast(blocked, 'warn', 6000);
      if (!(await confirmBox(msg(), { ok, danger: true }))) return;
      await db.batch([...ops, ...reset.map((key) => ({ store: 'settings', op: 'del', id: key }))]);
      await load();
      toast(done);
      render(el);
    };
  };
  const clear = (store) => ({ store, op: 'clear' });
  wipePart('#wipeTx', {
    count: () => S.transactions.length,
    msg: () => `سيتم حذف جميع العمليات (${S.transactions.length}) وصور فواتيرها نهائياً، وترجع الأرصدة إلى الرصيد الافتتاحي. تبقى الحسابات والبطاقات والتصنيفات والميزانيات. هل أخذت نسخة احتياطية؟`,
    ok: 'حذف العمليات',
    ops: [clear('transactions'), clear('receipts')],
    reset: ['budgetAlerts'],
    done: 'تم حذف جميع العمليات',
  });
  wipePart('#wipeAcc', {
    count: () => S.accounts.length,
    guard: () => (S.transactions.length ? `لا يمكن حذف الحسابات وعليها ${S.transactions.length} عملية. احذف جميع العمليات أولاً.` : null),
    msg: () => `سيتم حذف جميع الحسابات (${S.accounts.length}) وأرصدتها الافتتاحية، ومعها البطاقات المرتبطة بها (${S.cards.length}) نهائياً. تبقى التصنيفات والمحلات والميزانيات. هل أخذت نسخة احتياطية؟`,
    ok: 'حذف الحسابات',
    ops: [clear('accounts'), clear('cards')],
    reset: ['lastAccountId', 'lastSmsAccountId'],
    done: 'تم حذف جميع الحسابات وبطاقاتها',
  });
  wipePart('#wipeCards', {
    count: () => S.cards.length,
    msg: () => `سيتم حذف جميع البطاقات (${S.cards.length}) نهائياً. تبقى الحسابات والعمليات السابقة، لكن رسائل البنك لن تُربط بحساباتك عن طريق رقم البطاقة حتى تضيفها من جديد. هل أخذت نسخة احتياطية؟`,
    ok: 'حذف البطاقات',
    ops: [clear('cards')],
    done: 'تم حذف جميع البطاقات',
  });
  $('#wipe', el).onclick = async () => {
    if (!(await confirmBox('سيتم حذف كل شيء نهائياً: العمليات والحسابات والبطاقات والتصنيفات والميزانيات والإعدادات، ومنها ربط رسائل البنك. هل أخذت نسخة احتياطية؟', { ok: 'حذف الكل', danger: true }))) return;
    if (!(await confirmBox('تأكيد أخير: حذف كل البيانات؟', { ok: 'نعم، احذف', danger: true }))) return;
    await db.wipe();
    location.reload();
  };
}

function pinDialog(onDone) {
  const m = modal(`<h3>الرمز السري</h3><form class="form">
    <label>الرمز الجديد (4–8 أرقام)<input name="a" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required></label>
    <label>تأكيد الرمز<input name="b" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required></label>
    <p class="form-err" data-err></p><div class="row-end"><button class="btn primary">حفظ</button></div></form>`);
  const f = m.el.querySelector('form');
  f.onsubmit = (e) => {
    e.preventDefault();
    const a = f.a.value, b = f.b.value;
    if (!/^\d{4,8}$/.test(a)) return (m.el.querySelector('[data-err]').textContent = 'الرمز يجب أن يكون من 4 إلى 8 أرقام');
    if (a !== b) return (m.el.querySelector('[data-err]').textContent = 'الرمزان غير متطابقين');
    m.close();
    onDone(a);
  };
}

// ---- الاستقبال التلقائي عبر مستودع GitHub خاص ----
function inboxSection() {
  const st = S.settings;
  const on = inboxReady();
  const url = on ? `https://api.github.com/repos/${st.inboxRepo}/issues` : '';
  return `<section class="card"><h3>📡 الاستقبال التلقائي لرسائل البنك ${on ? '<small class="badge ok">مفعّل</small>' : ''}</h3>
    <p class="hint">اختصار الآيفون يرسل رسالة البنك إلى مستودع <b>خاص</b> في حسابك على GitHub، ويسجلها التطبيق تلقائياً كلما فتحته. العمليات غير الواضحة تنتظر مراجعتك في الرئيسية. نصوص الرسائل تمر عبر GitHub وتبقى في سجله حتى تحذف المستودع.</p>
    <label>المستودع<input id="inboxRepo" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="username/bank-inbox" value="${h(st.inboxRepo || '')}"></label>
    <label>المفتاح (Fine-grained token)<input id="inboxToken" type="password" autocomplete="off" placeholder="github_pat_…" value="${h(st.inboxToken || '')}"></label>
    <p class="hint">أعطِ المفتاح هذا المستودع وحده، وصلاحية <b>Issues: Read and write</b> فقط. يُحفظ على جهازك ولا يدخل في النسخة الاحتياطية.</p>
    <div class="row wrap"><button class="btn primary" id="saveInbox">تحقق وحفظ</button>${on ? '<button class="btn ghost" id="delInbox">إيقاف</button>' : ''}</div>
    ${on ? `<p class="hint">رابط الاختصار:</p><span class="code-line">${h(url)}</span><button class="btn sm ghost" data-copy="${h(url)}">نسخ الرابط</button>` : ''}
  </section>`;
}

// ---- دليل القراءة التلقائية لرسائل البنك عبر تطبيق «الاختصارات» ----
function autoSmsSection() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const url = location.origin + location.pathname + '#/add/sms?text=';
  const trigger = `
    <li>افتح تطبيق <b>الاختصارات</b> ← تبويب <b>الأتمتة</b> ← <b>＋</b> ← اختر <b>«رسالة»</b>.</li>
    <li>في <b>«المرسل»</b> اختر اسم البنك (أو استخدم <b>«الرسالة تحتوي على»</b> واكتب <code>SAR</code>)، ثم اختر <b>«تشغيل فوراً»</b> ← <b>التالي</b> ← <b>«اختصار جديد فارغ»</b>.</li>`;
  const inputNote = `<p class="hint">💡 «مدخل الاختصار»: اضغط على المتغير واختر <b>«المحتوى»</b> حتى يُؤخذ نص الرسالة فقط.</p>`;
  const clip = `
  <div class="method ${standalone ? 'rec' : ''}"><h4>الطريقة 1: صندوق الحافظة ${standalone ? '<small class="badge ok">موصى بها لك</small>' : ''}</h4>
    <p class="hint">تناسب من يفتح التطبيق من أيقونة الشاشة الرئيسية. الاختصار يجمع الرسائل الجديدة في الحافظة تلقائياً، وأنت متى ما فتحت التطبيق تضغط <b>«📥 استيراد رسائل البنك»</b> فتُحلَّل كلها دفعة واحدة.</p>
    <ol class="steps">${trigger}
      <li>أضف إجراء <b>«الحصول على الحافظة»</b>.</li>
      <li>أضف إجراء <b>«إذا»</b>: <b>الحافظة</b> ← <b>«تحتوي على»</b> ← <code>${INBOX}</code> <button class="btn sm ghost" data-copy="${INBOX}">نسخ</button></li>
      <li>داخل <b>«إذا»</b> أضف إجراء <b>«نص»</b> واكتب فيه: متغير <b>الحافظة</b>، ثم سطرين جديدين، ثم متغير <b>مدخل الاختصار</b>.</li>
      <li>داخل <b>«وإلا»</b> أضف إجراء <b>«نص»</b> واكتب: <code>${INBOX}</code> ثم سطر جديد، ثم متغير <b>مدخل الاختصار</b>.</li>
      <li>بعد <b>«انتهاء إذا»</b> أضف <b>«نسخ إلى الحافظة»</b> واختر المتغير <b>«نتيجة إذا»</b>.</li>
      <li>(اختياري) أضف <b>«إظهار إشعار»</b>: «رسالة بنكية جديدة في مصروفاتي».</li>
      <li>احفظ. أول مرة سيسألك الآيفون عن السماح بالحافظة: اختر <b>«السماح دائماً»</b>.</li>
    </ol>${inputNote}
    <p class="hint">لا تقلق من التكرار: إذا استوردت نفس الرسالة مرتين يكشفها التطبيق. وبعد الاستيراد يُفرَّغ الصندوق تلقائياً. إذا نسخت شيئاً آخر قبل الاستيراد، الصق الرسائل يدوياً.</p>
  </div>`;
  const link = `
  <div class="method ${standalone ? '' : 'rec'}"><h4>الطريقة 2: فتح التطبيق مباشرة بالرسالة ${standalone ? '' : '<small class="badge ok">موصى بها لك</small>'}</h4>
    <p class="hint">تفتح «مصروفاتي» فوراً والرسالة محللة وجاهزة للحفظ. ⚠️ الروابط تفتح في <b>Safari</b>، وبيانات Safari منفصلة عن أيقونة الشاشة الرئيسية؛ لذا استخدمها فقط إذا كنت تستخدم التطبيق من Safari.</p>
    <ol class="steps">${trigger}
      <li>أضف إجراء <b>«ترميز URL»</b> على <b>مدخل الاختصار</b>.</li>
      <li>أضف إجراء <b>«نص»</b> والصق فيه الرابط التالي، ثم أضف بعده متغير <b>«نص مرمّز بـ URL»</b>:
        <span class="code-line">${h(url)}</span><button class="btn sm ghost" data-copy="${h(url)}">نسخ الرابط</button></li>
      <li>أضف إجراء <b>«فتح عناوين URL»</b> على النص.</li>
    </ol>${inputNote}
  </div>`;
  return `<section class="card"><h3>⚡ البديل بدون إنترنت: القراءة عبر الحافظة</h3>
    <p class="hint">اجعل الآيفون يرسل رسائل البنك إلى التطبيق بدون نسخ ولصق، عبر تطبيق «الاختصارات». لن تُحفظ أي عملية قبل مراجعتك.</p>
    <details><summary><b>عرض خطوات الإعداد</b></summary>${standalone ? clip + link : link + clip}</details>
  </section>`;
}
