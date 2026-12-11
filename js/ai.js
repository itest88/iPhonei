// تحليل الرسائل بنموذج Claude (اختياري). يعمل فقط إذا أدخلت مفتاح API في الإعدادات.
// المحلّل المحلي (parser.js) يعمل دائماً بدون إنترنت؛ هذا الملف طبقة إضافية لفهم الرسائل الغريبة.
// الطلب يذهب مباشرة من جوالك إلى Anthropic، والمفتاح محفوظ على جهازك فقط.

const MODEL = 'claude-opus-5-5';

const nullable = (type, extra = {}) => ({ anyOf: [{ type, ...extra }, { type: 'null' }] });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['messages'],
  properties: {
    messages: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'kind', 'amount', 'currency', 'date', 'time', 'merchant', 'counterparty', 'location', 'card_last4', 'card_type', 'apple_pay', 'account_last4', 'balance_after'],
        properties: {
          index: { type: 'integer' },
          kind: nullable('string', { enum: ['purchase', 'deposit', 'salary', 'withdrawal', 'transfer_out', 'refund', 'card_payment', 'bill'] }),
          amount: nullable('string'),
          currency: nullable('string'),
          date: nullable('string', { format: 'date' }),
          time: nullable('string'),
          merchant: nullable('string'),
          counterparty: nullable('string'),
          location: nullable('string'),
          card_last4: nullable('string'),
          card_type: nullable('string', { enum: ['mada', 'credit', 'prepaid'] }),
          apple_pay: { type: 'boolean' },
          account_last4: nullable('string'),
          balance_after: nullable('string'),
        },
      },
    },
  },
};

const SYSTEM = `You extract transaction data from Saudi (and other) bank SMS messages written in Arabic or English.
Rules:
- Return one item per input message, with the same index.
- Copy only facts written in the message. If a field is not stated, return null. Never guess or infer missing values (no guessed year, no guessed currency, no guessed card type).
- amount and balance_after: plain decimal string with Latin digits and no thousands separators, e.g. "1234.50".
- currency: ISO code (SAR for ريال / ر.س / SR).
- date: the transaction date written in the message, as YYYY-MM-DD. If the message shows a 2-digit year, the year is 20YY. If the order of day/month/year is ambiguous, prefer the reading closest to the reference date that is not after it.
- time: 24-hour HH:MM.
- merchant: the store name as written (purchases and refunds). counterparty: sender for incoming transfers, beneficiary for outgoing transfers/bills.
- kind: purchase (POS / online / Apple Pay), deposit (incoming transfer or deposit), salary, withdrawal (ATM cash), transfer_out, refund, card_payment (paying a credit card bill), bill (SADAD / bill payment).`;

let sdkPromise = null;
async function getClient(apiKey) {
  if (!sdkPromise) sdkPromise = import('https://esm.sh/@anthropic-ai/sdk');
  const { default: Anthropic } = await sdkPromise;
  // التطبيق شخصي ويعمل على جهازك فقط، والمفتاح مفتاحك أنت — لذلك نسمح بالاستدعاء من المتصفح.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

/** يعيد مصفوفة حقول بنفس شكل extractFields في parser.js */
export async function aiExtract(apiKey, messages, refDate = new Date()) {
  if (!apiKey) throw new Error('أدخل مفتاح Claude API من الإعدادات أولاً');
  const client = await getClient(apiKey);
  const ref = refDate.toISOString().slice(0, 10);
  const body = messages.map((m, i) => `<message index="${i}">\n${m}\n</message>`).join('\n');

  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: `Reference date (day the messages were pasted): ${ref}\n\n${body}` }],
  });

  if (res.stop_reason === 'refusal') throw new Error('رفض النموذج تحليل الرسالة');
  if (res.stop_reason === 'max_tokens') throw new Error('الرد أطول من المسموح، جرّب عدداً أقل من الرسائل');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('تعذر قراءة رد الذكاء الاصطناعي');
  }
  const { parseMoney } = await import('./util.js');
  const out = messages.map(() => null);
  for (const it of data.messages || []) {
    if (!Number.isInteger(it.index) || it.index < 0 || it.index >= messages.length) continue;
    out[it.index] = {
      kind: it.kind,
      amount: it.amount != null ? parseMoney(it.amount) : null,
      currency: it.currency ? String(it.currency).toUpperCase().slice(0, 3) : null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') ? it.date : null,
      dateAmbiguous: false,
      time: /^\d{2}:\d{2}$/.test(it.time || '') ? it.time : null,
      merchantRaw: it.merchant || null,
      counterparty: it.counterparty || null,
      location: it.location || null,
      cardLast4: /^\d{4}$/.test(it.card_last4 || '') ? it.card_last4 : null,
      cardType: it.card_type || null,
      network: null,
      applePay: !!it.apple_pay,
      accountLast4: /^\d{3,4}$/.test(it.account_last4 || '') ? it.account_last4 : null,
      balanceAfter: it.balance_after != null ? parseMoney(it.balance_after) : null,
      balanceCurrency: null,
    };
  }
  return out;
}
