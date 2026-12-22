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
    targets: [
        .target(
            name: "TupTakip",
            path: "Sources/TupTakip",
            linkerSettings: [
                .linkedFramework("WebKit"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("UIKit")
            ]
        )
    ]
)
