import SwiftUI
import AVKit
import Combine

struct PlayerView: View {
    let channels: [Channel]
    @State var index: Int

    @State private var player = AVPlayer()
    @State private var errorText: String?
    @State private var statusObserver: AnyCancellable?

    private var current: Channel { channels[index] }

    var body: some View {
        VStack(spacing: 16) {
            // VideoPlayer includes the system controls and the fullscreen button.
            VideoPlayer(player: player)
                .aspectRatio(16.0 / 9.0, contentMode: .fit)
                .background(Color.black)

            VStack(spacing: 4) {
                Text(current.name)
                    .font(.title3.bold())
                    .multilineTextAlignment(.center)
                Text(current.group)
                    .foregroundStyle(.secondary)
            }

            HStack(spacing: 24) {
                Button {
                    step(-1)
                } label: {
                    Label("السابقة", systemImage: "chevron.up")
                }
                .buttonStyle(.bordered)

                Button {
                    step(1)
                } label: {
                    Label("التالية", systemImage: "chevron.down")
                }
                .buttonStyle(.bordered)
            }

            if let errorText {
                Text(errorText)
                    .foregroundStyle(.red)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal)
            }

            Spacer()
        }
        .padding()
        .onAppear { play() }
        .onDisappear {
            player.pause()
            player.replaceCurrentItem(with: nil)
        }
    }

    private func play() {
        errorText = nil
        let item = AVPlayerItem(url: current.url)
        statusObserver = item.publisher(for: \.status)
            .receive(on: DispatchQueue.main)
            .sink { status in
                if status == .failed {
                    errorText = item.error?.localizedDescription ?? "تعذر تشغيل هذه القناة"
                }
            }
        player.replaceCurrentItem(with: item)
        player.play()
    }

    private func step(_ delta: Int) {
        index = (index + delta + channels.count) % channels.count
        play()
    }
}
