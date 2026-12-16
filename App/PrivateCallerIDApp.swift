import SwiftUI

@main
struct PrivateCallerIDApp: App {
    @StateObject private var store = ContactStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .environment(\.layoutDirection, .rightToLeft)
                .environment(\.locale, Locale(identifier: "ar"))
        }
    }
}

struct ContentView: View {
    @EnvironmentObject private var store: ContactStore
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        TabView {
            LookupView()
                .tabItem { Label("بحث", systemImage: "magnifyingglass") }
            DatabaseView()
                .tabItem { Label("القاعدة", systemImage: "person.2") }
            SettingsView()
                .tabItem { Label("الإعدادات", systemImage: "gearshape") }
        }
        .onChange(of: scenePhase) { phase in
            if phase == .active { store.refreshExtensionStatus() }
        }
    }
}
