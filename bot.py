"""بوت متجر آيفون على تليجرام."""
import json
import logging
import os
import warnings
from pathlib import Path

from dotenv import load_dotenv
from telegram import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
    ReplyKeyboardRemove,
    Update,
)
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    ConversationHandler,
    MessageHandler,
    filters,
)

load_dotenv()
warnings.filterwarnings("ignore", message="If 'per_message=False'")
logging.basicConfig(format="%(asctime)s %(levelname)s %(message)s", level=logging.INFO)
log = logging.getLogger(__name__)

BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
ADMIN_CHAT_ID = os.environ.get("ADMIN_CHAT_ID", "")
CURRENCY = os.environ.get("CURRENCY", "ريال")
PRODUCTS = {p["id"]: p for p in json.loads((Path(__file__).parent / "products.json").read_text("utf-8"))}

ASK_NAME, ASK_PHONE, ASK_CITY, CONFIRM = range(4)

MAIN_MENU = ReplyKeyboardMarkup(
    [["📱 المنتجات", "🛒 السلة"], ["📞 تواصل معنا", "ℹ️ مساعدة"]], resize_keyboard=True
)


def fmt_price(n: int) -> str:
    return f"{n:,} {CURRENCY}"


def cart_of(context: ContextTypes.DEFAULT_TYPE) -> dict:
    return context.user_data.setdefault("cart", {})


def cart_text(cart: dict) -> tuple[str, int]:
    lines, total = [], 0
    for pid, qty in cart.items():
        p = PRODUCTS.get(pid)
        if not p:
            continue
        sub = p["price"] * qty
        total += sub
        lines.append(f"• {p['name']} {p['storage']} × {qty} = {fmt_price(sub)}")
    return "\n".join(lines), total


# ---------- أوامر عامة ----------
async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    name = update.effective_user.first_name or ""
    await update.message.reply_text(
        f"هلا والله {name} 👋\nحياك في متجر آيفون 📱\nاختر من القائمة تحت:",
        reply_markup=MAIN_MENU,
    )


async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(
        "الأوامر المتاحة:\n"
        "/start — القائمة الرئيسية\n"
        "/products — عرض المنتجات\n"
        "/cart — عرض السلة\n"
        "/cancel — إلغاء الطلب الحالي",
        reply_markup=MAIN_MENU,
    )


async def contact(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text("للتواصل اكتب استفسارك هنا وبيوصل للإدارة مباشرة ✉️")
    context.user_data["awaiting_contact"] = True


# ---------- المنتجات والسلة ----------
async def products(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    buttons = [
        [InlineKeyboardButton(f"{p['name']} {p['storage']} — {fmt_price(p['price'])}", callback_data=f"add:{pid}")]
        for pid, p in PRODUCTS.items()
    ]
    await update.message.reply_text(
        "اختر الجهاز اللي تبيه وبينضاف للسلة 👇", reply_markup=InlineKeyboardMarkup(buttons)
    )


def cart_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("✅ إتمام الطلب", callback_data="checkout")],
            [InlineKeyboardButton("🗑 تفريغ السلة", callback_data="clear")],
        ]
    )


async def show_cart(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    text, total = cart_text(cart_of(context))
    if not text:
        await update.effective_message.reply_text("السلة فاضية 🛒 — شوف /products")
        return
    await update.effective_message.reply_text(
        f"🛒 سلتك:\n{text}\n\nالإجمالي: {fmt_price(total)}", reply_markup=cart_keyboard()
    )


async def on_button(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    q = update.callback_query
    data = q.data
    if data.startswith("add:"):
        pid = data.split(":", 1)[1]
        if pid not in PRODUCTS:
            await q.answer("المنتج غير متوفر")
            return
        cart = cart_of(context)
        cart[pid] = cart.get(pid, 0) + 1
        await q.answer(f"انضاف {PRODUCTS[pid]['name']} للسلة ✅")
    elif data == "clear":
        cart_of(context).clear()
        await q.answer("تم تفريغ السلة")
        await q.edit_message_text("السلة فاضية الحين 🛒")


# ---------- إتمام الطلب ----------
async def checkout_start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    q = update.callback_query
    await q.answer()
    if not cart_of(context):
        await q.message.reply_text("السلة فاضية 🛒")
        return ConversationHandler.END
    await q.message.reply_text("تمام 👍 وش اسمك الكريم؟ (أو /cancel للإلغاء)", reply_markup=ReplyKeyboardRemove())
    return ASK_NAME


async def got_name(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    context.user_data["order_name"] = update.message.text.strip()
    kb = ReplyKeyboardMarkup(
        [[KeyboardButton("📲 إرسال رقمي", request_contact=True)]], resize_keyboard=True, one_time_keyboard=True
    )
    await update.message.reply_text("أرسل رقم جوالك (اكتبه أو اضغط الزر):", reply_markup=kb)
    return ASK_PHONE


async def got_phone(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    msg = update.message
    phone = msg.contact.phone_number if msg.contact else msg.text.strip()
    digits = phone.lstrip("+").replace(" ", "")
    if not digits.isdigit() or len(digits) < 8:
        await msg.reply_text("الرقم مو صحيح، أرسله مرة ثانية 🙏")
        return ASK_PHONE
    context.user_data["order_phone"] = phone
    await msg.reply_text("وش مدينتك وعنوان التوصيل؟", reply_markup=ReplyKeyboardRemove())
    return ASK_CITY


async def got_city(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    context.user_data["order_city"] = update.message.text.strip()
    text, total = cart_text(cart_of(context))
    ud = context.user_data
    kb = InlineKeyboardMarkup(
        [[InlineKeyboardButton("✅ تأكيد", callback_data="confirm"), InlineKeyboardButton("❌ إلغاء", callback_data="abort")]]
    )
    await update.message.reply_text(
        f"راجع طلبك:\n{text}\n\nالإجمالي: {fmt_price(total)}\n"
        f"الاسم: {ud['order_name']}\nالجوال: {ud['order_phone']}\nالعنوان: {ud['order_city']}",
        reply_markup=kb,
    )
    return CONFIRM


async def confirm(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    q = update.callback_query
    await q.answer()
    if q.data == "abort":
        await q.edit_message_text("تم إلغاء الطلب ❌")
        await q.message.reply_text("رجعناك للقائمة", reply_markup=MAIN_MENU)
        return ConversationHandler.END

    ud, user = context.user_data, update.effective_user
    text, total = cart_text(cart_of(context))
    order_no = context.bot_data["order_seq"] = context.bot_data.get("order_seq", 0) + 1
    if ADMIN_CHAT_ID:
        handle = f"@{user.username}" if user.username else f"id {user.id}"
        await context.bot.send_message(
            ADMIN_CHAT_ID,
            f"🆕 طلب جديد #{order_no}\n{text}\nالإجمالي: {fmt_price(total)}\n\n"
            f"الاسم: {ud['order_name']}\nالجوال: {ud['order_phone']}\nالعنوان: {ud['order_city']}\n"
            f"الحساب: {handle}",
        )
    cart_of(context).clear()
    await q.edit_message_text(f"تم استلام طلبك رقم #{order_no} ✅\nبنتواصل معك قريب إن شاء الله 🌹")
    await q.message.reply_text("شكراً لك 🙏", reply_markup=MAIN_MENU)
    return ConversationHandler.END


async def cancel(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    await update.message.reply_text("تم الإلغاء", reply_markup=MAIN_MENU)
    return ConversationHandler.END


# ---------- رسائل نصية عامة ----------
async def on_text(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    text = update.message.text
    if text == "📱 المنتجات":
        return await products(update, context)
    if text == "🛒 السلة":
        return await show_cart(update, context)
    if text == "📞 تواصل معنا":
        return await contact(update, context)
    if text == "ℹ️ مساعدة":
        return await help_cmd(update, context)
    if context.user_data.pop("awaiting_contact", False) and ADMIN_CHAT_ID:
        user = update.effective_user
        handle = f"@{user.username}" if user.username else f"id {user.id}"
        await context.bot.send_message(ADMIN_CHAT_ID, f"✉️ رسالة من {user.full_name} ({handle}):\n{text}")
        await update.message.reply_text("وصلت رسالتك ✅ بنرد عليك قريب", reply_markup=MAIN_MENU)
        return
    await update.message.reply_text("ما فهمت عليك 🤔 استخدم القائمة تحت", reply_markup=MAIN_MENU)


def build_app() -> Application:
    if not BOT_TOKEN:
        raise SystemExit("حط BOT_TOKEN في ملف .env (انسخ .env.example)")
    app = Application.builder().token(BOT_TOKEN).build()

    checkout = ConversationHandler(
        entry_points=[CallbackQueryHandler(checkout_start, pattern="^checkout$")],
        states={
            ASK_NAME: [MessageHandler(filters.TEXT & ~filters.COMMAND, got_name)],
            ASK_PHONE: [MessageHandler((filters.TEXT & ~filters.COMMAND) | filters.CONTACT, got_phone)],
            ASK_CITY: [MessageHandler(filters.TEXT & ~filters.COMMAND, got_city)],
            CONFIRM: [CallbackQueryHandler(confirm, pattern="^(confirm|abort)$")],
        },
        fallbacks=[CommandHandler("cancel", cancel)],
    )
    app.add_handler(checkout)
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("help", help_cmd))
    app.add_handler(CommandHandler("products", products))
    app.add_handler(CommandHandler("cart", show_cart))
    app.add_handler(CallbackQueryHandler(on_button, pattern="^(add:.*|clear)$"))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, on_text))
    return app


if __name__ == "__main__":
    log.info("البوت شغال...")
    build_app().run_polling()
