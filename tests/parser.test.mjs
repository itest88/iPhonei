// اختبارات محلّل الرسائل ومحرك الحسابات: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessages, splitMessages, extractFields, matchMerchant } from '../js/parser.js';
import { buildSeed, UNCAT_EXP, UNCAT_INC } from '../js/seed.js';
import { allBalances, filterTx, sumType, netWorth } from '../js/ledger.js';
import { parseMoney } from '../js/util.js';

const seed = buildSeed();
const accounts = [
  ...seed.accounts,
  { id: 'acc-rajhi', name: 'الراجحي', type: 'bank', currency: 'SAR', openingBalance: 0, number: '1234567805678' },
  { id: 'acc-cc', name: 'بطاقة الأهلي الائتمانية', type: 'credit', currency: 'SAR', openingBalance: 0 },
];
const cards = [
  { id: 'card-mada', name: 'مدى الراجحي', type: 'mada', last4: '1234', accountId: 'acc-rajhi' },
  { id: 'card-cc', name: 'فيزا الأهلي', type: 'credit', last4: '9876', accountId: 'acc-cc' },
];
const ctx = {
  merchants: seed.merchants,
  cards,
  accounts,
  uncatExp: UNCAT_EXP,
  uncatInc: UNCAT_INC,
  catIds: { salary: 'salary', refund: 'refund', incoming: 'incoming' },
};
const REF = new Date(2026, 11, 11);
const merchName = (id) => seed.merchants.find((m) => m.id === id)?.name;

test('المثال الوارد في المتطلبات', () => {
  const msg = `عملية شراء عبر نقاط البيع
بمبلغ 45.50 SAR
لدى McDonald’s
بطاقة مدى ****1234
بتاريخ 10/12/2026 الساعة 08:30 PM.`;
  const [r] = parseMessages(msg, ctx, REF);
  assert.equal(r.fields.amount, 4550);
  assert.equal(r.fields.currency, 'SAR');
  assert.equal(r.fields.date, '2026-12-10');
  assert.equal(r.fields.time, '20:30');
  assert.equal(r.fields.cardLast4, '1234');
  assert.equal(r.fields.cardType, 'mada');
  assert.equal(r.draft.type, 'expense');
  assert.equal(merchName(r.draft.merchantId), 'ماكدونالدز');
  assert.equal(r.draft.categoryId, 'food-fast');
  assert.equal(r.draft.accountId, 'acc-rajhi');
  assert.equal(r.draft.cardId, 'card-mada');
});

test('صيغة الراجحي المختصرة مع Apple Pay', () => {
  const msg = `شراء نقاط بيع
بطاقة:1234;مدى-ابل باي
مبلغ:SAR 120.75
لدى:LULU HYPERMARKET RIYADH
في:05/12/26 19:41`;
  const [r] = parseMessages(msg, ctx, REF);
  assert.equal(r.fields.amount, 12075);
  assert.equal(r.fields.date, '2026-12-05');
  assert.equal(r.fields.time, '19:41');
  assert.equal(r.fields.applePay, true);
  assert.equal(r.draft.method, 'applepay');
  assert.equal(merchName(r.draft.merchantId), 'لولو');
  assert.equal(r.draft.categoryId, 'market');
});

test('رسالة إنجليزية مع الرصيد', () => {
  const msg = `Purchase
Card: **9876 Credit Card
Amount: SAR 89.00
At: ALDREES 4512
Date: 2026-12-09 07:15
Balance: SAR 4,310.25`;
  const [r] = parseMessages(msg, ctx, REF);
  assert.equal(r.fields.amount, 8900);
  assert.equal(r.fields.balanceAfter, 431025);
  assert.equal(merchName(r.draft.merchantId), 'الدريس');
  assert.equal(r.draft.categoryId, 'fuel');
  assert.equal(r.draft.accountId, 'acc-cc');
});

test('إيداع راتب يصبح إيراداً بتصنيف الراتب', () => {
  const msg = `إيداع راتب
حساب: **5678
مبلغ: 12,500.00 ريال
الرصيد: 15,200.30 ريال
في: 2026-11-27 09:00`;
  const [r] = parseMessages(msg, ctx, REF);
  assert.equal(r.fields.amount, 1250000);
  assert.equal(r.fields.balanceAfter, 1520030);
  assert.equal(r.draft.type, 'income');
  assert.equal(r.draft.categoryId, 'salary');
  assert.equal(r.draft.accountId, 'acc-rajhi');
});

test('السحب من الصراف تحويل إلى الكاش وليس مصروفاً', () => {
  const [r] = parseMessages('سحب صراف آلي\nبطاقة: 1234 مدى\nمبلغ: 300 SAR\nالموقع: الرياض حي النرجس\nفي: 2026-12-01 13:00', ctx, REF);
  assert.equal(r.draft.type, 'transfer');
  assert.equal(r.draft.accountId, 'acc-rajhi');
  assert.equal(r.draft.toAccountId, 'acc-cash');
  assert.equal(r.fields.location, 'الرياض حي النرجس');
});

test('سداد البطاقة الائتمانية تحويل داخلي', () => {
  const [r] = parseMessages('سداد بطاقة ائتمانية\nمن حساب **5678\nمبلغ 2,000.00 SAR\nبتاريخ 2026-12-02', ctx, REF);
  assert.equal(r.draft.type, 'transfer');
  assert.equal(r.draft.toAccountId, 'acc-cc');
});

test('الاسترداد إيراد بتصنيف استرداد مبالغ', () => {
  const [r] = parseMessages('Refund\nAmount: SAR 45.00\nFrom: NOON\nCard: ****1234\nDate: 08/12/2026', ctx, REF);
  assert.equal(r.draft.type, 'income');
  assert.equal(r.draft.categoryId, 'refund');
  assert.equal(r.fields.merchantRaw, 'NOON');
});

test('محل غير معروف يذهب لغير مصنف ولا يُخمَّن', () => {
  const [r] = parseMessages('شراء بمبلغ 23 ريال لدى مطعم الذواقة بتاريخ 2026-12-10', ctx, REF);
  assert.equal(r.fields.merchantRaw, 'مطعم الذواقة');
  assert.equal(r.draft.merchantId, null);
  assert.equal(r.draft.categoryId, UNCAT_EXP);
  assert.equal(r.fields.time, null);
  assert.equal(r.fields.cardLast4, null);
});

test('رسالة ناقصة: يظهر فقط ما تم التعرف عليه', () => {
  const [r] = parseMessages('تم خصم مبلغ من حسابك', ctx, REF);
  assert.equal(r.fields.amount, null);
  assert.equal(r.fields.date, null);
  assert.equal(r.understood, false);
  assert.ok(r.report.missing.includes('المبلغ'));
});

test('تاريخ بسنة من رقمين بصيغة سنة/شهر/يوم', () => {
  const f = extractFields('شراء انترنت\nمبلغ: 50 SAR\nفي: 26/12/03 10:00', REF);
  assert.equal(f.date, '2026-12-03');
});

test('عدة رسائل دفعة واحدة', () => {
  const text = `شراء
مبلغ: 10 SAR
لدى: Starbucks
في: 2026-12-10

شراء
مبلغ: 20 SAR
لدى: Herfy
في: 2026-12-10
شراء
مبلغ: 30 SAR
لدى: كارفور
في: 2026-12-11`;
  const msgs = splitMessages(text);
  assert.equal(msgs.length, 3);
  const res = parseMessages(text, ctx, REF);
  assert.deepEqual(res.map((r) => merchName(r.draft.merchantId)), ['ستاربكس', 'هرفي', 'كارفور']);
});

test('أرقام عربية', () => {
  const [r] = parseMessages('شراء بمبلغ ٤٥٫٥٠ ر.س لدى البيك بتاريخ ١٠/١٢/٢٠٢٦', ctx, REF);
  assert.equal(r.fields.amount, 4550);
  assert.equal(r.fields.date, '2026-12-10');
  assert.equal(merchName(r.draft.merchantId), 'البيك');
});

test('مطابقة الأسماء بالعربي والإنجليزي', () => {
  assert.equal(matchMerchant(seed.merchants, 'MCDONALDS #123 JEDDAH').name, 'ماكدونالدز');
  assert.equal(matchMerchant(seed.merchants, 'ماكدونالز').name, 'ماكدونالدز');
  assert.equal(matchMerchant(seed.merchants, 'AL OTHAIM MARKETS').name, 'العثيم');
});

test('parseMoney دقيق', () => {
  assert.equal(parseMoney('1,234.56'), 123456);
  assert.equal(parseMoney('0.1'), 10);
  assert.equal(parseMoney('12'), 1200);
  assert.equal(parseMoney('abc'), null);
});

test('الأرصدة: التحويلات لا تؤثر على المصروفات والإيرادات، وسداد البطاقة لا يُحتسب مرتين', () => {
  const S = {
    accounts: [
      { id: 'a', openingBalance: 500000, currency: 'SAR', type: 'bank' },
      { id: 'b', openingBalance: 0, currency: 'SAR', type: 'bank' },
      { id: 'cc', openingBalance: 0, currency: 'SAR', type: 'credit' },
    ],
    transactions: [
      { id: 1, type: 'transfer', amount: 100000, accountId: 'a', toAccountId: 'b', date: '2026-12-01' },
      { id: 2, type: 'expense', amount: 30000, accountId: 'cc', categoryId: 'x', date: '2026-12-02' },
      { id: 3, type: 'transfer', amount: 30000, accountId: 'a', toAccountId: 'cc', date: '2026-12-05' },
      { id: 4, type: 'income', amount: 1000000, accountId: 'a', categoryId: 'salary', date: '2026-12-27' },
    ],
    categories: [],
    budgets: [],
  };
  const b = allBalances(S);
  assert.equal(b.a, 500000 - 100000 - 30000 + 1000000);
  assert.equal(b.b, 100000);
  assert.equal(b.cc, 0);
  const list = filterTx(S, {});
  assert.equal(sumType(list, 'expense'), 30000);
  assert.equal(sumType(list, 'income'), 1000000);
  assert.equal(netWorth(S).net, 500000 + 1000000 - 30000);
});

test('رقم الحساب المقنّع لا يُقرأ كبطاقة', () => {
  const [r] = parseMessages('إيداع راتب\nحساب: **5678\nمبلغ: 100 ريال\nفي: 2026-11-27', ctx, REF);
  assert.equal(r.fields.cardLast4, null);
  assert.equal(r.fields.accountLast4, '5678');
  assert.equal(r.draft.notes.some((n) => n.includes('غير معرّفة')), false);
});

test('رسالة مدى-ابل مع اسم ملتصق وسطر تكميلي، ومطابقة عربي/إنجليزي تقريبية', () => {
  const merchants = [...seed.merchants, { id: 'neb', name: 'بقالة النبراس', aliases: [], categoryId: 'grocery' }];
  const msg = 'شراء-POS\nبـ20 SAR\nمنALNEBRAS\nمدى-ابل*3421\n30/11/26 18:58\n\nتم الشراء من ALNEBRAS';
  const res = parseMessages(msg, { ...ctx, merchants }, REF);
  assert.equal(res.length, 1);
  const [r] = res;
  assert.equal(r.fields.amount, 2000);
  assert.equal(r.fields.merchantRaw, 'ALNEBRAS');
  assert.equal(r.fields.date, '2026-11-30');
  assert.equal(r.fields.dateAmbiguous, false);
  assert.equal(r.fields.time, '18:58');
  assert.equal(r.fields.cardLast4, '3421');
  assert.equal(r.fields.applePay, true);
  assert.equal(r.draft.merchantId, 'neb');
  assert.equal(r.draft.categoryId, 'grocery');
});

test('المطابقة التقريبية لا تخلط بين المحلات المعروفة', () => {
  // كل اسم بديل لاتيني لمحل افتراضي يجب أن يطابق محله هو
  for (const m of seed.merchants) {
    for (const a of m.aliases.filter((x) => /[A-Za-z]{3}/.test(x))) {
      const got = matchMerchant(seed.merchants, a.toUpperCase() + ' RIYADH');
      assert.equal(got?.id, m.id, `${a} → ${got?.name}`);
    }
  }
  // أسماء غير موجودة لا تطابق شيئاً
  for (const raw of ['ALMANSOUR TRADING', 'ZAD FOODS', 'MARWA CAFE', 'SHAWARMER', 'BAIT ALSHAWARMA', 'NAHAM BAKERY']) {
    assert.equal(matchMerchant(seed.merchants, raw), null, raw + ' → ' + matchMerchant(seed.merchants, raw)?.name);
  }
});

test('رسالة بطاقة ائتمانية مع الصرف المتبقي', () => {
  const msg = 'شراء-POS\nبـ15.00 SAR\nمن Kamshet Z\nإئتمانية **4084 (Apple Pay)\nفي 01/12/26 12:34\nالصرف المتبقي 28.39 SAR';
  const f = extractFields(msg, new Date('2026-12-11T10:00:00'));
  assert.equal(f.kind, 'purchase');
  assert.equal(f.amount, 1500);
  assert.equal(f.merchantRaw, 'Kamshet Z');
  assert.equal(f.cardLast4, '4084');
  assert.equal(f.cardType, 'credit');
  assert.equal(f.applePay, true);
  assert.equal(f.date, '2026-12-01');
  assert.equal(f.dateAmbiguous, false);
  assert.equal(f.time, '12:34');
  assert.equal(f.balanceAfter, null);
  assert.equal(f.availableAfter, 2839);
});

test('عند تشابه الاسم يُفضَّل المحل الذي تعلّمه المستخدم مؤخراً', () => {
  const ms = [
    { id: 'a', name: 'جرير', aliases: ['Jarir'], updatedAt: 1 },
    { id: 'b', name: 'مكتبة جرير', aliases: ['Jarir'], updatedAt: 5 },
  ];
  assert.equal(matchMerchant(ms, 'Jarir').id, 'b');
  assert.equal(matchMerchant(ms, 'JARIR RIYADH').id, 'b');
});

test('رسائل SIB: تاريخ بدون سنة و"مدى ابل" ورقم مقنّع بحرف X', () => {
  const ref = new Date('2026-12-15T13:17:00');
  const f = extractFields('شراء POS\nب14 SAR\nمنSHAMS AL\nمدى ابل X0504\nب13-12 14:18', ref);
  assert.equal(f.kind, 'purchase');
  assert.equal(f.amount, 1400);
  assert.equal(f.merchantRaw, 'SHAMS AL');
  assert.equal(f.cardLast4, '0504');
  assert.equal(f.applePay, true);
  assert.equal(f.date, '2026-12-13');
  assert.equal(f.time, '14:18');
  // تاريخ مستقبلي بدون سنة يعني السنة الماضية
  assert.equal(extractFields('شراء POS\nب5 SAR\nمنX\nمدى ابل X0504\nب20-12 11:09', ref).date, '2025-12-20');
});

test('تحويل بين حسابين بأرقام مقنّعة', () => {
  const ref = new Date('2026-12-15T13:17:00');
  const msg = 'حوالة\nمن: XXX2001\nمبلغ: SAR 1\nالى: XXX2003\n13:59 12-12';
  const f = extractFields(msg, ref);
  assert.equal(f.kind, 'transfer_out');
  assert.equal(f.amount, 100);
  assert.equal(f.accountLast4, '2001');
  assert.equal(f.toAccountLast4, '2003');
  assert.equal(f.cardLast4, null);
  assert.equal(f.date, '2026-12-12');
  const seed = buildSeed();
  const accounts = [
    { id: 'a1', name: 'SIB', number: '1234562001', currency: 'SAR' },
    { id: 'a2', name: 'الراجحي', number: '9992003', currency: 'SAR' },
  ];
  const [r] = parseMessages(msg, { ...seed, accounts, cards: [], uncatExp: UNCAT_EXP, uncatInc: UNCAT_INC }, ref);
  assert.equal(r.draft.type, 'transfer');
  assert.equal(r.draft.accountId, 'a1');
  assert.equal(r.draft.toAccountId, 'a2');
});

test('رسالة SIB الفعلية: العملة قبل المبلغ وتاريخ شهر-يوم', () => {
  const ref = new Date('2026-12-15T15:00:00');
  const f = extractFields('شراء POS\nبSAR 29.25\nمنALNEBRAS \nمدى ابل X0504 \nب12-15 14:38', ref);
  assert.equal(f.amount, 2925);
  assert.equal(f.currency, 'SAR');
  assert.equal(f.merchantRaw, 'ALNEBRAS');
  assert.equal(f.cardLast4, '0504');
  assert.equal(f.applePay, true);
  assert.equal(f.date, '2026-12-15');
  assert.equal(f.dateAmbiguous, false);
  assert.equal(f.time, '14:38');
  // 12-05 تعني 5 ديسمبر (الأقرب) وليس 12 مايو
  assert.equal(extractFields('شراء POS\nبSAR 5\nمنSaif Bin\nمدى ابل X0504\nب12-05 11:09', ref).date, '2026-12-05');
});

test('رقم الحساب داخل اسم الحساب يكفي للربط', () => {
  const ref = new Date('2026-12-15T15:00:00');
  const accounts = [{ id: 'inv', name: 'الاستثمار - الحساب الجاري 2001', currency: 'SAR' }, { id: 'x', name: 'برق', currency: 'SAR' }];
  const seed = buildSeed();
  const [r] = parseMessages('إيداع\nمبلغ: SAR 100\nالى: XXX2001\n18:19 12-11', { ...seed, accounts, cards: [], uncatExp: UNCAT_EXP, uncatInc: UNCAT_INC }, ref);
  assert.equal(r.draft.type, 'income');
  assert.equal(r.draft.accountId, 'inv');
});

test('سداد بطاقة ائتمانية من حساب *1205 إلى بطاقة **4084', () => {
  const ref = new Date('2026-12-15T15:00:00');
  const msg = 'سداد بطاقة ائتمانية\nمن حساب *1205\nالى بطاقة **4084\nمبلغ SAR 33.01\nفي 05/12/26 17:01\nالصرف المتبقي SAR 2662.50';
  const accounts = [
    { id: 'ahli', name: 'الأهلي - الحساب الجاري', number: '1205', type: 'bank', currency: 'SAR' },
    { id: 'cc', name: 'بطاقة الأهلي الائتمانية', type: 'credit', currency: 'SAR' },
  ];
  const cards = [{ id: 'c1', last4: '4084', type: 'credit', accountId: 'cc' }];
  const [r] = parseMessages(msg, { ...buildSeed(), accounts, cards, uncatExp: UNCAT_EXP, uncatInc: UNCAT_INC }, ref);
  assert.equal(r.fields.kind, 'card_payment');
  assert.equal(r.fields.availableAfter, 266250);
  assert.equal(r.draft.type, 'transfer');
  assert.equal(r.draft.amount, 3301);
  assert.equal(r.draft.accountId, 'ahli');
  assert.equal(r.draft.toAccountId, 'cc');
  assert.equal(r.draft.date, '2026-12-05');
});
