// اختبارات قواعد الصندوق التلقائي: متى تُحفظ الرسالة لحالها ومتى تُراجَع
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessages } from '../js/parser.js';
import { cleanBody, isOtp, parseRepo, reviewReason } from '../js/inbox-rules.js';
import { buildSeed, UNCAT_EXP, UNCAT_INC } from '../js/seed.js';

const seed = buildSeed();
const accounts = [
  { id: 'a1', name: 'الجاري', type: 'bank', currency: 'SAR', number: '2001' },
  { id: 'a2', name: 'الادخار', type: 'savings', currency: 'SAR', number: '2003' },
];
const cards = [{ id: 'c1', name: 'مدى', type: 'mada', last4: '1234', accountId: 'a1' }];
const ctx = { merchants: seed.merchants, cards, accounts, uncatExp: UNCAT_EXP, uncatInc: UNCAT_INC, catIds: { salary: 'salary', refund: 'refund', incoming: 'incoming' } };
const run = (t, o = {}) => {
  const rs = parseMessages(cleanBody(t), ctx, new Date(2026, 11, 26));
  assert.equal(rs.length, 1);
  return { r: rs[0], why: reviewReason(rs[0], { accounts, ...o }) };
};
const BUY = 'شراء\nبطاقة: مدى *1234\nمبلغ: SAR 45.50\nلدى: ZZ NEW SHOP\nفي: 2026-12-26 14:20';

test('شراء واضح يُحفظ تلقائياً، والمشابه يُراجَع', () => {
  const { r, why } = run(BUY);
  assert.equal(why, null);
  assert.equal(r.draft.amount, 4550);
  assert.equal(r.draft.accountId, 'a1');
  assert.ok(run(BUY, { similar: true }).why);
});
test('سطر فارغ داخل الرسالة لا يقسمها', () => assert.equal(run(BUY.replace('\nلدى', '\n\nلدى')).why, null));
test('تحويل بين حساباتك يُحفظ', () => {
  const { r, why } = run('تحويل بين حساباتك\nمن: XXX2001\nالى: XXX2003\nمبلغ: SAR 1,000\nفي: 2026-12-26 18:00');
  assert.equal(r.draft.type, 'transfer');
  assert.equal(why, null);
});
test('ما فيه شك يُراجَع', () => {
  assert.ok(run(BUY.replace('*1234', '*7777')).why);
  assert.ok(run(BUY.replace('SAR', 'USD')).why);
  assert.ok(run(BUY.replace('شراء', 'عملية شراء مرفوضة')).why);
  assert.ok(run('حوالة صادرة\nمن حساب: *2001\nالمستفيد: محمد علي\nمبلغ: SAR 500\nفي: 2026-12-26 16:05').why);
});
test('رمز التحقق يُتجاهل، والشراء العادي لا', () => {
  assert.ok(isOtp('رمز التحقق 123456 لعملية شراء بمبلغ SAR 50'));
  assert.ok(isOtp('Your OTP is 1234 for SAR 50'));
  assert.ok(!isOtp(BUY));
});
test('قراءة اسم المستودع', () => {
  assert.equal(parseRepo('https://github.com/me/bank-inbox/'), 'me/bank-inbox');
  assert.equal(parseRepo('me/bank-inbox.git'), 'me/bank-inbox');
  assert.equal(parseRepo('bank-inbox'), null);
});
