# IPTV Player لـ iPhone (iOS 16+)

نسخة iPhone أصلية بـ SwiftUI من تطبيق IPTV Player لتلفاز Samsung. تشغّل قوائم M3U / M3U8 يضيفها المستخدم، وتستخدم `AVPlayer` الخاص بآبل، فتدعم HLS (`.m3u8`) وMP4 حسب البث.

**حدود:** لا تدعم MPEG-TS المباشر (`.ts`) لأن AVPlayer لا يشغّله، ولا دليل برامج (EPG)، ولا Xtream Codes، ولا DRM.

## الملفات

```
iphone-iptv-player/
├── README.md
└── IPTVPlayer/
    ├── IPTVPlayerApp.swift   # نقطة الدخول وإعداد الصوت
    ├── Models.swift          # Channel، ChannelGroup، محلل M3U
    ├── PlaylistStore.swift   # تحميل القائمة وحفظ الرابط
    ├── ContentView.swift     # التصنيفات وقوائم القنوات
    ├── PlayerView.swift      # المشغّل والتبديل بين القنوات
    ├── SettingsView.swift    # إدخال رابط القائمة
    └── Info.plist            # السماح بروابط http
```

## التثبيت على iPhone

يتطلب جهاز Mac وبرنامج **Xcode 15 أو أحدث**.

1. افتح Xcode واختر **File → New → Project → iOS → App**.
   - Product Name: `IPTVPlayer`
   - Interface: **SwiftUI**، Language: **Swift**
   - Deployment Target: **iOS 16.0** أو أحدث.
2. احذف الملفات الافتراضية التي أنشأها Xcode (`ContentView.swift` و`IPTVPlayerApp.swift`).
3. اسحب ملفات مجلد `IPTVPlayer/` إلى مجموعة المشروع، واختر **Copy items if needed**.
4. إن كان Xcode يحتوي على `Info.plist` خاص به، استبدل محتواه بمحتوى الملف المرفق، أو أضف يدوياً المفتاح `NSAppTransportSecurity` → `NSAllowsArbitraryLoads` = `YES`.
5. من **Signing & Capabilities** اختر فريقك (Team). يكفي Apple ID مجاني للتجربة على جهازك.
6. وصّل الـ iPhone بالكابل، فعّل **وضع المطوّر** من الإعدادات (Privacy & Security → Developer Mode)، ثم اضغط Run.

**ملاحظات التوقيع:**
- مع Apple ID مجاني ينتهي التطبيق بعد 7 أيام ويحتاج إعادة تثبيت من Xcode.
- للتوزيع عبر TestFlight أو App Store تحتاج إلى Apple Developer Program.

## الاستخدام

1. من أيقونة الترس أعلى اليمين أدخل رابط M3U واضغط **حفظ وتحميل**.
2. اختر التصنيف ثم القناة. في المشغّل يمكنك استخدام زر ملء الشاشة في الفيديو، وأزرار **السابقة/التالية** للتبديل.

## ملاحظة عن التحقق

كتب هذا الكود في بيئة لا تحتوي على Xcode، ولم يُجمَّع أو يُشغَّل على جهاز iOS بعد. عند أول تشغيل قد تحتاج إلى تعديلات بسيطة حسب رسائل Xcode.
