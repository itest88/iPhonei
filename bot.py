"""بوت أفلام ومسلسلات: يعرض التفاصيل ووين تتوفر (نتفليكس، ديزني+، أبل تي في...) وينشرها في القناة."""
import html
import logging
import os

import httpx
from dotenv import load_dotenv
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.constants import ChatMemberStatus, ParseMode
from telegram.error import TelegramError
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    TypeHandler,
    filters,
)

from stats import Stats

from tmdb import TMDB

load_dotenv()
logging.basicConfig(format="%(asctime)s %(levelname)s %(message)s", level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger(__name__)

BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
TMDB_KEY = os.environ.get("TMDB_API_KEY", "")
CHANNEL_ID = os.environ.get("CHANNEL_ID", "").strip()
CHANNEL_LINK = os.environ.get("CHANNEL_LINK", "").strip() or (
    f"https://t.me/{CHANNEL_ID[1:]}" if CHANNEL_ID.startswith("@") else ""
)
ADMIN_IDS = {int(x) for x in os.environ.get("ADMIN_IDS", "").replace(" ", "").split(",") if x}
REGION = os.environ.get("REGION", "SA")
FORCE_SUBSCRIBE = os.environ.get("FORCE_SUBSCRIBE", "true").lower() == "true"
DB_PATH = os.environ.get("DB_PATH", "bot.db")
TIMEZONE = os.environ.get("TIMEZONE", "Asia/Riyadh")

tmdb: TMDB  # يتجهز في build_app
stats: Stats


def is_admin(user_id: int) -> bool:
    return user_id in ADMIN_IDS


def channel_handle() -> str:
    return CHANNEL_ID if CHANNEL_ID.startswith("@") else ""


async def is_subscribed(context: ContextTypes.DEFAULT_TYPE, user_id: int) -> bool:
    if not FORCE_SUBSCRIBE or not CHANNEL_ID or is_admin(user_id):
        return True
    try:
        m = await context.bot.get_chat_member(CHANNEL_ID, user_id)
    except TelegramError as e:
        log.warning("ما قدرت أتحقق من الاشتراك (لازم البوت يكون مشرف في القناة): %s", e)
        return True
    return m.status in (ChatMemberStatus.MEMBER, ChatMemberStatus.ADMINISTRATOR, ChatMemberStatus.OWNER) or (
        m.status == ChatMemberStatus.RESTRICTED and getattr(m, "is_member", False)
    )


async def ask_to_subscribe(update: Update, payload: str = "") -> None:
    rows = []
    if CHANNEL_LINK:
        rows.append([InlineKeyboardButton("📢 اشترك في القناة", url=CHANNEL_LINK)])
    rows.append([InlineKeyboardButton("✅ اشتركت", callback_data=f"check:{payload}")])
    await update.effective_message.reply_text(
        "🔒 عشان تستخدم البوت لازم تشترك في قناتنا أول 👇\nبعدها اضغط «✅ اشتركت»",
        reply_markup=InlineKeyboardMarkup(rows),
    )


# ---------- عرض بطاقة فلم/مسلسل ----------
async def send_card(update: Update, context: ContextTypes.DEFAULT_TYPE, kind: str, tmdb_id: int) -> None:
    msg = update.effective_message
    try:
        d = await tmdb.details(kind, tmdb_id)
    except httpx.HTTPError as e:
        log.error("TMDB: %s", e)
        await msg.reply_text("صار خطأ في جلب البيانات، جرب بعد شوي 🙏")
        return

    rows = []
    trailer = TMDB.trailer(d)
    if trailer:
        rows.append([InlineKeyboardButton("▶️ الإعلان", url=trailer)])
    if is_admin(update.effective_user.id):
        rows.append(
            [
                InlineKeyboardButton("📢 انشر في القناة", callback_data=f"post:{kind}:{tmdb_id}"),
                InlineKeyboardButton("❌ تجاهل", callback_data="dismiss"),
            ]
        )
    elif CHANNEL_LINK:
        rows.append([InlineKeyboardButton("📢 قناتنا", url=CHANNEL_LINK)])

    stats.view(kind, tmdb_id, d.get("title") or d.get("name") or "")
    caption = tmdb.caption(d, channel=channel_handle())
    markup = InlineKeyboardMarkup(rows) if rows else None
    poster = TMDB.poster(d)
    if poster:
        await msg.reply_photo(poster, caption=caption, parse_mode=ParseMode.HTML, reply_markup=markup)
    else:
        await msg.reply_text(caption, parse_mode=ParseMode.HTML, reply_markup=markup)


# ---------- الأوامر ----------
async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    payload = context.args[0] if context.args else ""
    if not await is_subscribed(context, update.effective_user.id):
        return await ask_to_subscribe(update, payload)
    if payload.startswith(("movie_", "tv_")):  # جاي من زر في القناة
        kind, _, tid = payload.partition("_")
        if tid.isdigit():
            return await send_card(update, context, kind, int(tid))
    text = (
        f"هلا {update.effective_user.first_name or ''} 👋\n"
        "🎬 اكتب اسم أي فلم أو مسلسل (عربي أو إنجليزي)\n"
        "وأعطيك تفاصيله ووين تقدر تشوفه: نتفليكس، ديزني+، أبل تي في، شاهد وغيرها 📺"
    )
    if is_admin(update.effective_user.id):
        text += "\n\n👑 أنت مشرف: تحت كل نتيجة بيطلع لك زر «انشر في القناة».\n📊 /stats للإحصائيات"
    await update.message.reply_text(text)


async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(
        "اكتب اسم الفلم أو المسلسل بس 👌\nمثال: Breaking Bad أو La Casa de Papel أو «الهيبة»"
    )


async def on_search(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not await is_subscribed(context, update.effective_user.id):
        return await ask_to_subscribe(update)
    query = update.message.text.strip()[:100]
    stats.search(update.effective_user.id)
    try:
        results = await tmdb.search(query)
    except httpx.HTTPError as e:
        log.error("TMDB: %s", e)
        await update.message.reply_text("صار خطأ في البحث، جرب بعد شوي 🙏")
        return
    if not results:
        await update.message.reply_text("ما لقيت شي بهالاسم 🤔 جرب تكتبه بالإنجليزي")
        return
    if len(results) == 1:
        r = results[0]
        return await send_card(update, context, r["type"], r["id"])
    buttons = [
        [
            InlineKeyboardButton(
                f"{'🎬' if r['type'] == 'movie' else '📺'} {r['title']}" + (f" ({r['year']})" if r["year"] else ""),
                callback_data=f"show:{r['type']}:{r['id']}",
            )
        ]
        for r in results
    ]
    await update.message.reply_text("اختر اللي تقصده 👇", reply_markup=InlineKeyboardMarkup(buttons))


async def on_button(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    q = update.callback_query
    action, _, rest = q.data.partition(":")
    user_id = update.effective_user.id

    if action == "check":
        if not await is_subscribed(context, user_id):
            await q.answer("لسا ما اشتركت 😅 اشترك وارجع اضغط", show_alert=True)
            return
        await q.answer("تم ✅")
        await q.message.delete()
        if rest.startswith(("movie_", "tv_")):
            kind, _, tid = rest.partition("_")
            if tid.isdigit():
                return await send_card(update, context, kind, int(tid))
        await q.message.reply_text("حياك 🌹 اكتب اسم أي فلم أو مسلسل")
        return

    if action == "show":
        if not await is_subscribed(context, user_id):
            await q.answer()
            return await ask_to_subscribe(update)
        kind, _, tid = rest.partition(":")
        await q.answer()
        await send_card(update, context, kind, int(tid))
        return

    if action == "dismiss":
        await q.answer()
        await q.message.delete()
        return

    if action == "post":
        if not is_admin(user_id):
            await q.answer("هذا للمشرفين فقط", show_alert=True)
            return
        kind, _, tid = rest.partition(":")
        await q.answer("جاري النشر…")
        await post_to_channel(update, context, kind, int(tid))


async def post_to_channel(update: Update, context: ContextTypes.DEFAULT_TYPE, kind: str, tmdb_id: int) -> None:
    msg = update.effective_message
    if not CHANNEL_ID:
        await msg.reply_text("⚠️ حط CHANNEL_ID في ملف .env")
        return
    d = await tmdb.details(kind, tmdb_id)
    rows = []
    trailer = TMDB.trailer(d)
    if trailer:
        rows.append([InlineKeyboardButton("▶️ الإعلان", url=trailer)])
    rows.append(
        [InlineKeyboardButton("🔍 ابحث عن أي فلم أو مسلسل", url=f"https://t.me/{context.bot.username}?start={kind}_{tmdb_id}")]
    )
    caption = tmdb.caption(d, channel=channel_handle())
    poster = TMDB.poster(d)
    try:
        if poster:
            sent = await context.bot.send_photo(
                CHANNEL_ID, poster, caption=caption, parse_mode=ParseMode.HTML, reply_markup=InlineKeyboardMarkup(rows)
            )
        else:
            sent = await context.bot.send_message(
                CHANNEL_ID, caption, parse_mode=ParseMode.HTML, reply_markup=InlineKeyboardMarkup(rows)
            )
    except TelegramError as e:
        await msg.reply_text(f"⚠️ ما قدرت أنشر: {e}\nتأكد إن البوت مشرف في القناة وله صلاحية النشر.")
        return
    stats.post(kind, tmdb_id, d.get("title") or d.get("name") or "")
    link = sent.link or ""
    await msg.edit_reply_markup(None)
    await msg.reply_text(f"✅ انتشر في القناة {link}", disable_web_page_preview=True)


async def track_user(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """يسجل كل مستخدم يكلم البوت في الخاص."""
    user, chat = update.effective_user, update.effective_chat
    if user and chat and chat.type == "private" and not user.is_bot:
        stats.touch(user.id, user.first_name or "", user.username)


async def stats_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not is_admin(update.effective_user.id):
        return
    s = stats.summary()
    members = ""
    if CHANNEL_ID:
        try:
            members = f"\n📢 مشتركين القناة: <b>{await context.bot.get_chat_member_count(CHANNEL_ID):,}</b>"
        except TelegramError as e:
            log.warning("ما قدرت أجيب عدد مشتركين القناة: %s", e)
    peak = max((n for _, n in s["daily"]), default=0) or 1
    chart = "\n".join(f"<code>{d[5:]} {'▇' * round(8 * n / peak):<8} {n}</code>" for d, n in s["daily"])
    top = "\n".join(f"{i}. {html.escape(t)} ({c})" for i, (t, c) in enumerate(s["top"], 1)) or "—"
    await update.message.reply_text(
        "📊 <b>إحصائيات البوت</b>\n\n"
        f"👥 إجمالي المستخدمين: <b>{s['total']:,}</b>{members}\n\n"
        f"🆕 جدد اليوم: <b>{s['new_today']:,}</b>\n"
        f"🆕 جدد آخر ٧ أيام: <b>{s['new_week']:,}</b>\n"
        f"🆕 جدد آخر ٣٠ يوم: <b>{s['new_month']:,}</b>\n\n"
        f"🔥 نشطين اليوم: <b>{s['active_today']:,}</b>\n"
        f"🔥 نشطين آخر ٧ أيام: <b>{s['active_week']:,}</b>\n\n"
        f"🔍 عمليات البحث: <b>{s['searches']:,}</b>\n"
        f"📢 منشورات القناة: <b>{s['posts']:,}</b>\n\n"
        f"📈 <b>المستخدمين الجدد يومياً:</b>\n{chart}\n\n"
        f"🏆 <b>الأكثر طلباً هالأسبوع:</b>\n{top}",
        parse_mode=ParseMode.HTML,
    )


async def on_error(update: object, context: ContextTypes.DEFAULT_TYPE) -> None:
    log.exception("خطأ", exc_info=context.error)


def build_app() -> Application:
    global tmdb, stats
    missing = [n for n, v in [("BOT_TOKEN", BOT_TOKEN), ("TMDB_API_KEY", TMDB_KEY)] if not v]
    if missing:
        raise SystemExit(f"ناقص في ملف .env: {', '.join(missing)} (انسخ .env.example)")
    tmdb = TMDB(TMDB_KEY, region=REGION)
    stats = Stats(DB_PATH, TIMEZONE)
    app = Application.builder().token(BOT_TOKEN).build()
    app.add_handler(TypeHandler(Update, track_user), group=-1)  # يشتغل قبل باقي الأوامر
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("stats", stats_cmd))
    app.add_handler(CommandHandler("help", help_cmd))
    app.add_handler(CallbackQueryHandler(on_button))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND & filters.ChatType.PRIVATE, on_search))
    app.add_error_handler(on_error)
    return app


if __name__ == "__main__":
    log.info("البوت شغال…")
    build_app().run_polling()
