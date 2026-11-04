import SwiftUI
import AVFoundation

@main
struct IPTVPlayerApp: App {
    init() {
        // Keep audio playing with the silent switch on and in the background.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
