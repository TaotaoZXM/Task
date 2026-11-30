# UpLoop iOS App

本项目通过 Capacitor 将现有 `web/` PWA 包装为 iOS App。网页资源没有构建步骤，Capacitor 使用 `web/` 作为 Web 资源目录。

## 前置条件

- macOS
- Xcode，包含 iOS 模拟器和命令行工具
- Apple Developer 账号，用于真机签名和 TestFlight 分发
- Node.js 与 npm

## 添加 iOS 工程

在项目根目录安装 Capacitor CLI 和 iOS 平台依赖，然后添加 iOS 工程：

```bash +code
npm install @capacitor/core @capacitor/ios
npm install --save-dev @capacitor/cli
npx cap add ios
```

首次添加完成后，网页资源或 Capacitor 配置有变更时运行 `npm run cap:sync`。用 `npm run cap:open:ios` 在 Xcode 中打开工程。

## 在模拟器或真机运行

在 Xcode 中选择已安装的 iOS 模拟器或已连接的 iPhone，选择 UpLoop target 后点击 Run。也可以在项目根目录运行 `npx cap run ios`，并按提示选择目标设备。

真机运行时，在 Xcode 的 Signing & Capabilities 中选择开发团队。连接 iPhone 并信任开发者签名后即可安装运行。

## 签名与 TestFlight

发布前在 Xcode 中设置 Bundle Identifier `com.uploop.app`，并选择 Apple Developer 团队和有效的签名配置。通过 Xcode 的 Product > Archive 创建归档，再使用 Organizer 上传至 App Store Connect。完成 App Store Connect 中的 TestFlight 配置后，可邀请内部或外部测试人员。

## 没有 Xcode 时

没有安装 Xcode 的环境只能在浏览器中调试 `web/` 页面。该环境无法添加、构建、运行或签名 iOS 工程，也无法制作安装包或上传 TestFlight。
