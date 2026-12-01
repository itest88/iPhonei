// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "YakfiCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "YakfiCore", targets: ["YakfiCore"])
    ],
    targets: [
        .target(name: "YakfiCore"),
        .testTarget(name: "YakfiCoreTests", dependencies: ["YakfiCore"])
    ]
)
