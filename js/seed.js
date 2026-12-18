// البيانات الافتراضية عند أول تشغيل. كلها قابلة للتعديل والحذف من داخل التطبيق.
import { db } from './db.js';

// [id, اسم, أيقونة, لون, [تصنيفات فرعية [id, اسم, أيقونة]], [محلات [اسم, أسماء بديلة...]]]
// المحلات تُربط بالتصنيف الأدق (الفرعي إن وجد).
const EXPENSE = [
  ['food', 'الأكل والمشروبات', '🍔', '#e8875b', [
    ['food-fast', 'الوجبات السريعة', '🍟', [
      ['هرفي', 'Herfy'],
      ['ماكدونالدز', "McDonald's", 'McDonalds', 'Mc Donalds', 'ماكدونالز', 'ماك دونالدز'],
      ['البيك', 'Albaik', 'Al Baik', 'Al-Baik'],
      ['برجر كنج', 'Burger King', 'برغر كنج', 'BK'],
      ['بيتزا هت', 'Pizza Hut', 'PizzaHut'],
      ['كودو', 'Kudu'],
      ['كنتاكي', 'KFC'],
      ['دومينوز', "Domino's", 'Dominos'],
    ]],
    ['food-rest', 'المطاعم', '🍽️', [
      ['مطاعم البخاري', 'Bukhari', 'بخاري'],
      ['المطاعم الأخرى'],
    ]],
    ['food-cafe', 'المقاهي', '☕', [
      ['ستاربكس', 'Starbucks'],
      ['دانكن', 'Dunkin', "Dunkin'", 'Dunkin Donuts'],
      ['بارنز', 'Barns', "Barn's"],
      ['كوفي أخرى'],
    ]],
    ['food-delivery', 'تطبيقات التوصيل', '🛵', [
      ['جاهز', 'Jahez'],
      ['هنقرستيشن', 'HungerStation', 'Hunger Station'],
      ['مرسول', 'Mrsool'],
      ['كيتا', 'Keeta'],
    ]],
  ], []],
  ['fuel', 'البنزين والوقود', '⛽', '#d4a72c', [], [
    ['الدريس', 'Aldrees', 'Al Drees', 'ALDREES PETROLEUM'],
    ['ساسكو', 'SASCO'],
    ['أرامكو', 'Aramco', 'ارامكو'],
    ['نفط', 'Naft'],
    ['محطات أخرى'],
  ]],
  ['grocery', 'البقالة', '🧺', '#6aa36f', [], [
    ['بقالة الحي'],
    ['بقالة أخرى'],
    ['متاجر التموينات', 'تموينات'],
  ]],
  ['market', 'السوبر ماركت', '🛒', '#3f8f7f', [], [
    ['لولو', 'LuLu', 'Lulu Hypermarket', 'لولو هايبر'],
    ['كارفور', 'Carrefour'],
    ['العثيم', 'Othaim', 'Al Othaim', 'Al-Othaim', 'عثيم'],
    ['الدانوب', 'Danube'],
    ['التميمي', 'Tamimi', 'Tamimi Markets'],
    ['كيو', 'Q Market', 'Q Markets'],
    ['بنده', 'Panda', 'هايبر بنده', 'Hyper Panda'],
    ['أسواق أخرى'],
  ]],
  ['veg', 'الخضار والفواكه', '🥬', '#7fb24a', [], [
    ['محلات الخضار'],
    ['محلات الفواكه'],
    ['أسواق الخضار والفواكه'],
  ]],
  ['bills', 'الفواتير والخدمات', '🧾', '#5b7fd4', [
    ['bills-power', 'الكهرباء والمياه', '💡', [
      ['السعودية للكهرباء', 'SEC', 'Saudi Electricity', 'الكهرباء'],
      ['المياه الوطنية', 'NWC', 'National Water'],
    ]],
    ['bills-telecom', 'الاتصالات والإنترنت', '📶', [
      ['STC', 'اس تي سي', 'stc pay'],
      ['موبايلي', 'Mobily'],
      ['زين', 'Zain'],
    ]],
    ['bills-subs', 'الاشتراكات', '🔁', [
      ['نتفلكس', 'Netflix'],
      ['شاهد', 'Shahid'],
      ['Apple', 'apple.com/bill', 'Apple.com', 'ابل'],
      ['Spotify', 'سبوتيفاي'],
    ]],
  ], []],
  ['shopping', 'التسوق والملابس', '🛍️', '#c06fb0', [], [
    ['أمازون', 'Amazon', 'AMZN'],
    ['نون', 'Noon', 'noon.com'],
    ['جرير', 'Jarir'],
    ['اكسترا', 'eXtra', 'Extra'],
    ['سنتربوينت', 'Centrepoint', 'Centerpoint'],
    ['ماكس', 'Max Fashion'],
  ]],
  ['health', 'الصحة والصيدليات', '💊', '#d45b6a', [], [
    ['النهدي', 'Nahdi', 'Al Nahdi'],
    ['الدواء', 'Al Dawaa', 'Aldawaa'],
    ['المستشفيات والعيادات'],
  ]],
  ['car', 'السيارات والصيانة', '🚗', '#8a8f99', [], [
    ['ورش الصيانة'],
    ['مغاسل السيارات'],
    ['أوبر', 'Uber'],
    ['كريم', 'Careem'],
  ]],
  ['home', 'المنزل والأثاث', '🛋️', '#a3825b', [], [
    ['ايكيا', 'IKEA'],
    ['ساكو', 'SACO'],
    ['هوم سنتر', 'Home Centre', 'Home Center'],
  ]],
  ['fun', 'الترفيه', '🎮', '#8f6fd4', [], [
    ['السينما', 'VOX', 'Muvi', 'AMC'],
  ]],
  ['travel', 'السفر والفنادق', '✈️', '#4aa3c0', [], [
    ['الخطوط السعودية', 'Saudia', 'Saudi Airlines'],
    ['طيران ناس', 'flynas', 'Flynas'],
    ['طيران أديل', 'flyadeal'],
    ['Booking', 'Booking.com'],
  ]],
  ['edu', 'التعليم', '🎓', '#5bb0a3', [], []],
  ['dues', 'المطالبات والالتزامات', '📌', '#b05b5b', [], []],
  ['personal', 'المصروفات الشخصية', '👤', '#c0a04a', [], []],
  ['other-exp', 'مصروفات أخرى', '📦', '#8a8a8a', [], []],
];

const INCOME = [
  ['salary', 'الراتب', '💼', '#2e9e6a'],
  ['bonus', 'المكافآت', '🎁', '#3fae7f'],
  ['overtime', 'العمل الإضافي', '⏱️', '#4ab28a'],
  ['extra-inc', 'إيرادات إضافية', '➕', '#5bb895'],
  ['refund', 'استرداد مبالغ', '↩️', '#6abfa0'],
  ['incoming', 'تحويلات واردة من أشخاص', '📥', '#7ac5ab'],
  ['other-inc', 'إيرادات أخرى', '💰', '#8acbb5'],
];

export const UNCAT_EXP = 'uncat-exp';
export const UNCAT_INC = 'uncat-inc';

export function buildSeed() {
  const categories = [];
  const merchants = [];
  let order = 0;
  const addMerchants = (catId, list) =>
    list.forEach(([name, ...aliases], i) =>
      merchants.push({ id: `m-${catId}-${i}`, name, aliases, categoryId: catId, createdAt: Date.now() })
    );
  for (const [id, name, icon, color, subs, ms] of EXPENSE) {
    categories.push({ id, kind: 'expense', parentId: null, name, icon, color, order: order++, system: false });
    subs.forEach(([sid, sname, sicon, sms], j) => {
      categories.push({ id: sid, kind: 'expense', parentId: id, name: sname, icon: sicon, color, order: j, system: false });
      addMerchants(sid, sms);
    });
    addMerchants(id, ms);
  }
  categories.push({ id: UNCAT_EXP, kind: 'expense', parentId: null, name: 'غير مصنف', icon: '❔', color: '#9aa0a6', order: 999, system: true });
  INCOME.forEach(([id, name, icon, color], i) =>
    categories.push({ id, kind: 'income', parentId: null, name, icon, color, order: i, system: false })
  );
  categories.push({ id: UNCAT_INC, kind: 'income', parentId: null, name: 'غير مصنف', icon: '❔', color: '#9aa0a6', order: 999, system: true });

  const now = Date.now();
  const accounts = [
    { id: 'acc-bank1', name: 'الحساب البنكي الأول', institution: 'البنك', type: 'bank', currency: 'SAR', openingBalance: 0, number: '', note: '', order: 0, archived: false, createdAt: now },
    { id: 'acc-cash', name: 'المحفظة النقدية (الكاش)', institution: '', type: 'cash', currency: 'SAR', openingBalance: 0, number: '', note: '', order: 1, archived: false, createdAt: now },
  ];
  const cards = [];
  return { categories, merchants, accounts, cards };
}

export async function ensureSeed() {
  const done = await db.getSetting('seeded');
  if (done) return false;
  const { categories, merchants, accounts, cards } = buildSeed();
  const ops = [
    ...categories.map((value) => ({ store: 'categories', value })),
    ...merchants.map((value) => ({ store: 'merchants', value })),
    ...accounts.map((value) => ({ store: 'accounts', value })),
    ...cards.map((value) => ({ store: 'cards', value })),
    { store: 'settings', value: { key: 'seeded', value: true } },
    { store: 'settings', value: { key: 'baseCurrency', value: 'SAR' } },
    { store: 'settings', value: { key: 'weekStart', value: 0 } },
    { store: 'settings', value: { key: 'theme', value: 'auto' } },
    { store: 'settings', value: { key: 'autoLogos', value: true } },
  ];
  await db.batch(ops);
  return true;
}
