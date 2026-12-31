// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "TupTakip",
    defaultLocalization: "tr",
    platforms: [
        .iOS(.v16)
    ],
    products: [
        .library(
            name: "TupTakip",
            targets: ["TupTakip"]
        )
    ],
    dependencies: [
        .package(url: "https://github.com/zxing-cpp/zxing-cpp.git", from: "3.2.3")
    ],
    targets: [
        .target(
            name: "TupTakip",
            dependencies: [
                .product(name: "ZXingCpp", package: "zxing-cpp")
            ],
            path: "Sources/TupTakip",
            resources: [
                .copy("PrivacyInfo.xcprivacy")
            ],
            linkerSettings: [
                .linkedFramework("WebKit"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("CoreImage"),
                .linkedFramework("Vision"),
                .linkedFramework("UIKit")
            ]
        )
    ]
)
