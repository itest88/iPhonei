// شعارات التصنيفات والمحلات: شعار معروف/مرفوع إن توفر، وإلا شعار مصمم تلقائياً من الاسم.
import { S } from './state.js';
import { catById } from './ledger.js';
import { h, normalize } from './util.js';

// [الموقع, أسماء تُطابَق (عربي/إنجليزي)...] — المطابقة على الاسم أو الأسماء البديلة للمحل
const KNOWN = [
  // الوقود
  ['aldrees.com', 'الدريس', 'aldrees', 'al drees'],
  ['sasco.com.sa', 'ساسكو', 'sasco'],
  ['aramco.com', 'ارامكو', 'aramco'],
  ['petromin.com', 'بترومين', 'petromin'],
  ['naft.com.sa', '=نفط', '=naft'],
  // الوجبات السريعة والمطاعم
  ['mcdonalds.com.sa', 'ماكدونالدز', 'ماكدونالز', 'mcdonald', 'mcdonalds'],
  ['kfc.com', 'كنتاكي', 'kfc'],
  ['herfy.com', 'هرفي', 'herfy'],
  ['albaik.com', 'البيك', 'albaik', 'al baik'],
  ['burgerking.com.sa', 'برجر كنج', 'برغر كنج', 'burger king'],
  ['pizzahut.com.sa', 'بيتزا هت', 'pizza hut', 'pizzahut'],
  ['dominos.com.sa', 'دومينوز', 'dominos', "domino's"],
  ['kudu.com.sa', 'كودو', 'kudu'],
  ['shawarmer.com', 'شاورمر', 'shawarmer'],
  ['maestropizza.com', 'مايسترو', 'maestro pizza'],
  ['hardees.com', 'هارديز', 'hardees', "hardee's"],
  ['subway.com', 'صب واي', 'subway'],
  ['popeyes.com', 'بوبايز', 'popeyes'],
  ['texaschicken.com', 'تكساس', 'texas chicken'],
  ['shakeshack.com', 'شيك شاك', 'shake shack'],
  ['fiveguys.com', 'فايف قايز', 'five guys'],
  // المقاهي
  ['starbucks.com', 'ستاربكس', 'starbucks'],
  ['dunkindonuts.com', 'دانكن', 'dunkin'],
  ['barns.com.sa', 'بارنز', 'barns', "barn's"],
  ['timhortons.com', 'تيم هورتنز', 'tim hortons'],
  ['halfmillion.com', 'هاف مليون', 'half million'],
  ['caribou.com.sa', 'كاريبو', 'caribou'],
  ['dr-cafe.com', 'د.كيف', 'دكتور كيف', 'dr cafe', 'dr.cafe'],
  // التوصيل
  ['jahez.net', '=جاهز', 'jahez'],
  ['hungerstation.com', 'هنقرستيشن', 'hungerstation', 'hunger station'],
  ['mrsool.co', 'مرسول', 'mrsool'],
  ['keeta.com', 'كيتا', 'keeta'],
  ['thechefz.co', 'ذا شفز', 'the chefz', 'chefz'],
  ['toyou.io', 'تويو', 'toyou'],
  // السوبر ماركت
  ['luluhypermarket.com', 'لولو', 'lulu'],
  ['carrefourksa.com', 'كارفور', 'carrefour'],
  ['othaimmarkets.com', 'العثيم', 'عثيم', 'othaim'],
  ['danube.sa', 'الدانوب', 'danube'],
  ['tamimimarkets.com', 'التميمي', 'tamimi'],
  ['panda.com.sa', 'بنده', 'panda'],
  ['nesto.com.sa', 'نستو', 'nesto'],
  // الاشتراكات
  ['netflix.com', 'نتفلكس', 'نتفليكس', 'netflix'],
  ['osnplus.com', 'osn'],
  ['primevideo.com', 'امازون برايم', 'برايم فيديو', 'prime video', 'amazon prime', 'primevideo'],
  ['disneyplus.com', 'ديزني', 'disney'],
  ['shahid.mbc.net', '=شاهد', 'shahid'],
  ['spotify.com', 'سبوتيفاي', 'spotify'],
  ['anghami.com', 'انغامي', 'أنغامي', 'anghami'],
  ['youtube.com', 'يوتيوب', 'youtube'],
  ['apple.com', 'apple.com', 'itunes', '=ابل', '=apple', 'apple services'],
  ['google.com', 'google', '=قوقل'],
  ['openai.com', 'chatgpt', 'openai'],
  ['claude.ai', 'claude', 'anthropic'],
  ['tod.tv', '=tod', 'beinconnect'],
  ['starzplay.com', 'starzplay', 'ستارز'],
  // الاتصالات والفواتير
  ['stc.com.sa', 'stc', 'اس تي سي'],
  ['mobily.com.sa', 'موبايلي', 'mobily'],
  ['sa.zain.com', '=زين', 'zain'],
  ['se.com.sa', 'السعودية للكهرباء', 'الكهرباء', 'saudi electricity'],
  ['nwc.com.sa', 'المياه الوطنية', 'national water'],
  // التسوق
  ['amazon.sa', 'امازون', 'amazon', 'amzn'],
  ['noon.com', '=نون', '=noon'],
  ['jarir.com', 'جرير', 'jarir'],
  ['extra.com', 'اكسترا', '=extra', 'extra stores'],
  ['centrepointstores.com', 'سنتربوينت', 'centrepoint', 'centerpoint'],
  ['maxfashion.com', '=ماكس', 'max fashion'],
  ['shein.com', 'شي ان', 'شين', 'shein'],
  ['namshi.com', 'نمشي', 'namshi'],
  ['ikea.com', 'ايكيا', 'ikea'],
  ['saco.sa', 'ساكو', 'saco'],
  ['homecentre.com', 'هوم سنتر', 'home centre', 'home center'],
  ['nahdionline.com', 'النهدي', 'nahdi'],
  ['al-dawaa.com', 'صيدلية الدواء', '=الدواء', 'aldawaa', 'al dawaa'],
  // النقل والسفر والترفيه
  ['uber.com', 'اوبر', 'أوبر', 'uber'],
  ['careem.com', '=كريم', 'careem'],
  ['saudia.com', 'الخطوط السعودية', 'saudia'],
  ['flynas.com', 'طيران ناس', 'flynas'],
  ['flyadeal.com', 'طيران أديل', 'flyadeal'],
  ['booking.com', 'booking'],
  ['airbnb.com', 'airbnb', 'ايربنب'],
  ['voxcinemas.com', 'vox', 'فوكس'],
  ['muvicinemas.com', 'muvi', 'موفي'],
  ['tabby.ai', 'تابي', 'tabby'],
  ['tamara.co', 'تمارا', 'tamara'],
].map(([domain, ...names]) => ({
  domain,
  // "=" قبل الاسم = مطابقة تامة فقط (أسماء قصيرة أو شائعة مثل "كريم" و"زين")
  keys: names.map((n) => ({ k: normalize(n.replace(/^=/, '')), exact: n.startsWith('=') })).filter((x) => x.k.length >= 2),
}));

/** موقع العلامة التجارية المعروفة لهذا المحل (أو null) */
export function brandDomain(m) {
  if (!m) return null;
  if (m.domain) return m.domain;
  const names = [m.name, ...(m.aliases || [])].map(normalize).filter(Boolean);
  let best = null;
  let bestLen = 0;
  for (const b of KNOWN) {
    for (const { k, exact } of b.keys) {
      // مطابقة تامة، أو الاسم يبدأ بالعلامة/يحتويها (للأسماء الطويلة مثل "ALDREES PETROLEUM 123")
      for (const n of names) {
        const hit = n === k || (!exact && ((k.length >= 4 && n.includes(k)) || (k.length >= 3 && n.startsWith(k))));
        if (hit && k.length > bestLen) {
          best = b.domain;
          bestLen = k.length;
        }
      }
    }
  }
  return best;
}

export const cleanDomain = (s) =>
  (s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');

/** رابط صورة الشعار أو null */
export function logoUrl(m) {
  if (!m) return null;
  if (m.logo) return m.logo;
  if (S.settings.autoLogos === false) return null;
  const d = brandDomain(m);
  return d ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128` : null;
}

// إخفاء الشعار إن فشل تحميله أو كان أيقونة افتراضية صغيرة (16px)
window.__logoOk = (img) => {
  if (img.naturalWidth && img.naturalWidth < 24) img.remove();
  else img.parentElement?.classList.add('has-logo');
};

const LOGO_PALETTE = [
  ['#0f766e', '#14b8a6'], ['#b45309', '#f59e0b'], ['#be123c', '#fb7185'],
  ['#1d4ed8', '#38bdf8'], ['#6d28d9', '#a78bfa'], ['#15803d', '#84cc16'],
  ['#c2410c', '#fb923c'], ['#0e7490', '#22d3ee'], ['#a21caf', '#e879f9'],
  ['#334155', '#94a3b8'],
];

function logoColors(name = '') {
  let hash = 0;
  for (const ch of normalize(name)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return LOGO_PALETTE[hash % LOGO_PALETTE.length];
}

/** الحروف الأولى لشعار مصمم من الاسم عند عدم توفر شعار معروف */
export function logoInitials(name = '') {
  const clean = String(name).replace(/[()\[\]{}]/g, ' ').trim();
  const latin = clean.match(/[A-Za-z][A-Za-z0-9]*/g);
  if (latin?.length) return latin.slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const words = clean.split(/\s+/).filter(Boolean).map((w) => w.replace(/^ال/, '') || w);
  return (words[0]?.[0] || '؟') + (words.length > 1 ? words[1][0] : '');
}

function generatedLogo(name, symbol = '') {
  const [from, to] = logoColors(name);
  const text = symbol || logoInitials(name);
  return `<span class="gen-logo" style="--logo-from:${from};--logo-to:${to}" aria-hidden="true">${h(text)}</span>`;
}

const CATEGORY_SYMBOLS = [
  [/قهوة|مقهى|كافي|coffee|cafe/i, '☕'], [/مطعم|أكل|وجبة|برجر|بيتزا|food/i, '🍽️'],
  [/بقالة|تموينات|سوبر|ماركت|grocery|market/i, '🛒'], [/خضار|فواكه|vegetable|fruit/i, '🥬'],
  [/بنزين|وقود|محطة|fuel|petrol/i, '⛽'], [/كهرباء|مياه|فاتورة|خدمة|bill/i, '🧾'],
  [/اتصال|إنترنت|جوال|هاتف|telecom|internet/i, '📶'], [/اشتراك|نتفلكس|شاهد|subscription/i, '🔁'],
  [/تسوق|ملابس|متجر|shopping|clothes/i, '🛍️'], [/صحة|صيدلية|مستشفى|عيادة|health|pharmacy/i, '💊'],
  [/سيارة|صيانة|ورشة|car|auto/i, '🚗'], [/منزل|أثاث|بيت|home|furniture/i, '🛋️'],
  [/ترفيه|سينما|ألعاب|fun|cinema|game/i, '🎮'], [/سفر|فندق|طيران|travel|hotel|flight/i, '✈️'],
  [/تعليم|مدرسة|جامعة|دورة|education|school/i, '🎓'], [/راتب|دخل|مكافأة|salary|income/i, '💼'],
  [/استثمار|أسهم|invest/i, '📈'], [/هدية|عائلة|gift|family/i, '🎁'],
];

/** شعار تصنيف: أيقونته المحفوظة، أو رمز مستنتج من اسمه، أو حروفه الأولى */
export function categoryBadge(c, { cls = 'cat-ic' } = {}) {
  if (!c) return generatedLogo('؟');
  const inferred = CATEGORY_SYMBOLS.find(([re]) => re.test(c.name || ''))?.[1];
  const symbol = c.icon || inferred || '';
  const color = c.color || logoColors(c.name)[0];
  return `<span class="${cls} cat-logo" style="--c:${h(color)}" title="${h(c.name || '')}">${symbol ? `<span class="cat-symbol">${h(symbol)}</span>` : generatedLogo(c.name)}</span>`;
}

/** شعار محل: المرفوع/المعروف أولاً، وإلا شعار مصمم من اسمه */
export function merchantBadge(m, { fallback = '•', color = 'var(--muted)', cls = 'tx-ic' } = {}) {
  const cat = m ? catById(S, m.categoryId) : null;
  const url = logoUrl(m);
  const designed = m?.icon
    ? `<span class="m-emoji">${h(m.icon)}</span>`
    : generatedLogo(m?.name || fallback);
  const catMark = cat?.icon && !m?.icon ? `<span class="m-cat-mark">${h(cat.icon)}</span>` : '';
  return `<span class="${cls} m-ic" style="--c:${color}" title="${h(m?.name || '')}">${designed}${catMark}${
    url ? `<img class="m-logo" src="${h(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onload="__logoOk(this)" onerror="this.remove()">` : ''
  }</span>`;
}
