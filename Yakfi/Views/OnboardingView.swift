import SwiftUI
import WidgetKit
import YakfiCore

struct OnboardingView: View {
    @AppStorage(SettingsKey.hasOnboarded, store: .shared) private var hasOnboarded = false
    @AppStorage(SettingsKey.income, store: .shared) private var income = ""
    @AppStorage(SettingsKey.incomeIsVariable, store: .shared) private var incomeIsVariable = false
    @AppStorage(SettingsKey.payday, store: .shared) private var payday = 27
    @AppStorage(SettingsKey.savings, store: .shared) private var savings = ""

    @State private var step = 0

    private var canContinue: Bool {
        step != 1 || incomeIsVariable || (MoneyFormat.parse(income) ?? 0) > 0
    }

    var body: some View {
        NavigationStack {
            VStack {
                TabView(selection: $step) {
                    welcome.tag(0)
                    incomeStep.tag(1)
                    linkStep.tag(2)
                }
                .tabViewStyle(.page(indexDisplayMode: .always))
                .indexViewStyle(.page(backgroundDisplayMode: .always))

                Button {
                    if step < 2 {
                        withAnimation { step += 1 }
                    } else {
                        finish()
                    }
                } label: {
                    Text(step < 2 ? "التالي" : "ابدأ")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(!canContinue)
                .padding()
            }
        }
    }

    private var welcome: some View {
        VStack(spacing: 20) {
            Spacer()
            Image(systemName: "gauge.with.needle")
                .font(.system(size: 80))
                .foregroundStyle(Theme.accent)
            Text("يكفي")
                .font(.largeTitle.bold())
            Text("رقم واحد كل يوم: كم تقدر تصرف اليوم وتوصل للراتب بدون ما تنكسر.")
                .font(.title3)
                .multilineTextAlignment(.center)
                .foregroundStyle(.secondary)
            VStack(alignment: .leading, spacing: 12) {
                Label("يقرأ رسائل البنك ويسجّل صرفك تلقائيًا", systemImage: "text.bubble")
                Label("يخصم التزاماتك ويقسّم الباقي على الأيام", systemImage: "calendar")
                Label("بياناتك على جهازك فقط", systemImage: "lock.shield")
            }
            .padding(.top)
            Spacer()
        }
        .padding()
    }

    private var incomeStep: some View {
        Form {
            Section {
                Toggle("دخلي متغيّر", isOn: $incomeIsVariable)
                if !incomeIsVariable {
                    AmountField(title: "الراتب الشهري", text: $income)
                }
                Picker("يوم نزول الراتب", selection: $payday) {
                    ForEach(1...31, id: \.self) { Text("\($0)").tag($0) }
                }
            } header: {
                Text("دخلك")
            } footer: {
                Text("تقدر تضيف الإيجار والأقساط والفواتير لاحقًا من تبويب الالتزامات.")
            }
            Section {
                AmountField(title: "ادخار شهري (اختياري)", text: $savings)
            } footer: {
                Text("يُحجز هذا المبلغ من ميزانيتك كل شهر.")
            }
        }
    }

    private var linkStep: some View {
        ScrollView {
            ShortcutGuideContent()
                .padding()
        }
    }

    private func finish() {
        Task { await NotificationManager.requestAuthorization() }
        WidgetCenter.shared.reloadAllTimelines()
        hasOnboarded = true
    }
}

struct ShortcutGuideView: View {
    var body: some View {
        ScrollView {
            ShortcutGuideContent().padding()
        }
        .navigationTitle("ربط رسائل البنك")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Step-by-step: a Shortcuts automation that sends every bank SMS to the app.
struct ShortcutGuideContent: View {
    @Environment(\.openURL) private var openURL

    private let steps: [(String, String)] = [
        ("square.stack.3d.up", "افتح تطبيق «الاختصارات» ثم تبويب «الأتمتة»، واضغط «أتمتة جديدة» أو زر +."),
        ("message", "اختر «الرسالة»، ثم في «المرسل» اختر اسم بنكك كما يظهر في الرسائل (مثل AlRajhiBank أو SNB-AlAhli)."),
        ("bolt", "اختر «تشغيل فورًا» حتى تعمل بدون سؤال، ثم «التالي»."),
        ("plus.app", "اختر «أتمتة جديدة فارغة»، وأضف الإجراء «سجّل رسالة بنك» من تطبيق يكفي."),
        ("text.bubble", "اضغط على حقل «نص الرسالة» واختر المتغير «الرسالة» (محتوى الرسالة)."),
        ("checkmark.circle", "احفظ. كرر الخطوات لكل بنك أو محفظة تستخدمها."),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("ربط تلقائي بالرسائل")
                .font(.title2.bold())
            Text("الاختصارات تمرّر نص رسالة البنك للتطبيق عند وصولها. لا نطلب رقم حسابك ولا كلمة مرورك، ولا نتصل بالبنك.")
                .foregroundStyle(.secondary)

            ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                HStack(alignment: .top, spacing: 12) {
                    Text("\(index + 1)")
                        .font(.headline)
                        .frame(width: 30, height: 30)
                        .background(Theme.accent.opacity(0.15), in: Circle())
                        .foregroundStyle(Theme.accent)
                    VStack(alignment: .leading, spacing: 4) {
                        Image(systemName: step.0).foregroundStyle(.secondary)
                        Text(step.1)
                    }
                }
            }

            Label("ما تبي تربط الآن؟ تقدر تنسخ أي رسالة بنك وتضغط «لصق رسالة بنك» في الصفحة الرئيسية.",
                  systemImage: "doc.on.clipboard")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .padding(12)
                .background(.background.secondary, in: RoundedRectangle(cornerRadius: 12))

            Button {
                if let url = URL(string: "shortcuts://") { openURL(url) }
            } label: {
                Label("افتح الاختصارات", systemImage: "arrow.up.forward.app")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
            .controlSize(.large)
        }
    }
}
