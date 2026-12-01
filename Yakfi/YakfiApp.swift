import SwiftUI
import SwiftData

@main
struct YakfiApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(\.layoutDirection, .rightToLeft)
                .environment(\.locale, Locale(identifier: "ar"))
        }
        .modelContainer(SharedStore.container)
    }
}

struct RootView: View {
    @AppStorage(SettingsKey.hasOnboarded, store: .shared) private var hasOnboarded = false

    var body: some View {
        if hasOnboarded {
            MainTabView()
        } else {
            OnboardingView()
        }
    }
}

struct MainTabView: View {
    var body: some View {
        TabView {
            HomeView()
                .tabItem { Label("اليوم", systemImage: "gauge.with.needle") }
            TransactionsView()
                .tabItem { Label("العمليات", systemImage: "list.bullet.rectangle") }
            InsightsView()
                .tabItem { Label("التحليل", systemImage: "chart.pie") }
            CommitmentsView()
                .tabItem { Label("الالتزامات", systemImage: "calendar.badge.clock") }
            SettingsView()
                .tabItem { Label("الإعدادات", systemImage: "gearshape") }
        }
    }
}
