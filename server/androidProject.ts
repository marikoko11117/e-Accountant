import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import JSZip from 'jszip';

export interface AndroidProjectOptions {
  packageId: string;
  appName: string;
  mobileDistDir: string;
  publicDir: string;
  wrapperDir: string;
  mobileDistReady: boolean;
}

export const WORKFLOW_YAML = `name: Build Signed Play Release AAB

on:
  push:
    branches: [ main ]
    tags: [ 'v*' ]
  workflow_dispatch:
    inputs:
      version_name:
        description: 'App versionName (e.g. 1.0.1)'
        required: false
        default: ''
      version_code:
        description: 'Monotonic integer versionCode override (optional)'
        required: false
        default: ''

jobs:
  build-play-release:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Set up Node.js
        if: hashFiles('package.json') != ''
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Build Mobile-Only Web Bundle & Prepare Android Project
        if: hashFiles('package.json') != '' && hashFiles('android/app/build.gradle') == ''
        run: |
          npm ci
          npm run build:mobile
          npx tsx scripts/prepare-android.ts

      - name: Set up Java 21
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'

      - name: Set up Android SDK (API 36)
        uses: android-actions/setup-android@v3

      - name: Set up Gradle
        uses: gradle/actions/setup-gradle@v4

      - name: Compute Monotonic Version Metadata
        id: version
        run: |
          BASE_RUN=\${{ github.run_number }}
          INPUT_CODE="\${{ github.event.inputs.version_code }}"
          INPUT_NAME="\${{ github.event.inputs.version_name }}"
          V_CODE="\${INPUT_CODE:-\$BASE_RUN}"
          V_NAME="\${INPUT_NAME:-1.0.\$BASE_RUN}"
          echo "VERSION_CODE=\$V_CODE" >> "\$GITHUB_ENV"
          echo "VERSION_NAME=\$V_NAME" >> "\$GITHUB_ENV"
          echo "Resolved release version: \$V_NAME (\$V_CODE)"

      - name: Decode Upload Keystore from GitHub Secrets
        env:
          ANDROID_KEYSTORE_BASE64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
        run: |
          if [ -z "\$ANDROID_KEYSTORE_BASE64" ]; then
            echo "::error::Missing ANDROID_KEYSTORE_BASE64 secret. Create a release upload keystore locally and add GitHub Secrets before running."
            exit 1
          fi
          printf '%s' "\$ANDROID_KEYSTORE_BASE64" | tr -d '\\n\\r' | base64 --decode > "\$RUNNER_TEMP/upload-keystore.jks"
          echo "ANDROID_KEYSTORE_PATH=\$RUNNER_TEMP/upload-keystore.jks" >> "\$GITHUB_ENV"

      - name: Build Signed Release AAB (API 36 / R8 / 64-bit)
        working-directory: android
        env:
          ANDROID_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: \${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: \${{ secrets.ANDROID_KEY_PASSWORD }}
        run: ./gradlew bundleRelease -PrequireReleaseSigning=true --no-daemon

      - name: Verify AAB Signature
        run: |
          AAB_FILE="android/app/build/outputs/bundle/release/app-release.aab"
          test -f "\$AAB_FILE"
          jarsigner -verify -verbose -certs "\$AAB_FILE" | tail -n 20

      - name: Upload Signed Play Release AAB
        uses: actions/upload-artifact@v4
        with:
          name: e-accountant-play-release-aab
          path: android/app/build/outputs/bundle/release/app-release.aab
          if-no-files-found: error

      - name: Clean Up Ephemeral Keystore
        if: always()
        run: rm -f "\$RUNNER_TEMP/upload-keystore.jks"
`;

export function buildAndroidConfigFiles(options: { packageId: string; appName: string }) {
  const { packageId, appName } = options;
  const packagePath = packageId.replace(/\./g, '/');

  const capacitorConfigJson = JSON.stringify(
    {
      appId: packageId,
      appName,
      webDir: 'www',
      bundledWebRuntime: false,
      server: {
        androidScheme: 'https',
        cleartext: false,
      },
      android: {
        backgroundColor: '#EDF0F7',
        allowMixedContent: false,
      },
    },
    null,
    2
  );

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${appName}"
include ':app'
`;

  const rootBuildGradle = `plugins {
    id 'com.android.application' version '8.10.1' apply false
}
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
`;

  const appBuildGradle = `plugins {
    id 'com.android.application'
}

def resolveVersionCode = {
    if (project.hasProperty('VERSION_CODE') && project.property('VERSION_CODE').toString().isInteger()) {
        return project.property('VERSION_CODE').toString().toInteger()
    }
    def envCode = System.getenv('VERSION_CODE')
    if (envCode != null && envCode.isInteger()) {
        return envCode.toInteger()
    }
    return 1
}

def resolveVersionName = {
    if (project.hasProperty('VERSION_NAME') && !project.property('VERSION_NAME').toString().trim().isEmpty()) {
        return project.property('VERSION_NAME').toString().trim()
    }
    def envName = System.getenv('VERSION_NAME')
    if (envName != null && !envName.trim().isEmpty()) {
        return envName.trim()
    }
    return '1.0.0'
}

def releaseKeystorePath = System.getenv('ANDROID_KEYSTORE_PATH') ?: (project.hasProperty('ANDROID_KEYSTORE_PATH') ? project.property('ANDROID_KEYSTORE_PATH').toString() : '')
def hasReleaseSigning = releaseKeystorePath != null && !releaseKeystorePath.trim().isEmpty() && file(releaseKeystorePath).exists()

android {
    namespace '${packageId}'
    compileSdk 36

    defaultConfig {
        applicationId "${packageId}"
        minSdk 23
        targetSdk 36
        versionCode resolveVersionCode()
        versionName resolveVersionName()
    }

    signingConfigs {
        release {
            if (hasReleaseSigning) {
                storeFile file(releaseKeystorePath)
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD') ?: ''
                keyAlias System.getenv('ANDROID_KEY_ALIAS') ?: ''
                keyPassword System.getenv('ANDROID_KEY_PASSWORD') ?: (System.getenv('ANDROID_KEYSTORE_PASSWORD') ?: '')
            }
        }
    }

    buildTypes {
        debug {
            debuggable true
        }
        release {
            debuggable false
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
            if (hasReleaseSigning) {
                signingConfig signingConfigs.release
            } else if (project.hasProperty('requireReleaseSigning') || System.getenv('CI') == 'true') {
                throw new GradleException('Release upload keystore is required for Play release builds. Provide ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, and ANDROID_KEY_PASSWORD.')
            }
        }
    }

    packaging {
        jniLibs {
            useLegacyPackaging = false
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.appcompat:appcompat:1.7.0'
    implementation 'androidx.webkit:webkit:1.12.1'
    implementation 'androidx.activity:activity:1.9.3'
    implementation 'com.google.android.material:material:1.12.0'
}
`;

  const proguardRules = `# Keep MainActivity & WebView lifecycle hooks
-keep class ${packageId}.MainActivity { *; }

# Keep WebView JavaScript interfaces (if enabled)
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep AndroidX WebKit asset loader classes
-keep class androidx.webkit.** { *; }

# Keep Capacitor bridge, plugins, and Cordova compatibility layer safely intact under R8
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class org.apache.cordova.** { *; }
-dontwarn com.getcapacitor.**
-dontwarn org.apache.cordova.**
`;

  const androidManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Optional HTTPS font loading & user-initiated support links (accounting runs 100% offline) -->
    <uses-permission android:name="android.permission.INTERNET" />
    <!-- Strictly requested at runtime when user taps Scan Receipt / Camera -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />

    <application
        android:allowBackup="false"
        android:fullBackupContent="false"
        android:dataExtractionRules="@xml/data_extraction_rules"
        android:usesCleartextTraffic="false"
        android:networkSecurityConfig="@xml/network_security_config"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="${packageId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`;

  const mainActivityJava = `package ${packageId};

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends AppCompatActivity {
    private static final String APP_ASSET_HOST = "appassets.androidplatform.net";
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermission;

    private final ActivityResultLauncher<Intent> filePickerLauncher =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (filePathCallback == null) return;
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(result.getResultCode(), result.getData());
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        });

    private final ActivityResultLauncher<String> cameraPermissionLauncher =
        registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (pendingWebPermission == null) return;
            if (granted) {
                pendingWebPermission.grant(pendingWebPermission.getResources());
            } else {
                pendingWebPermission.deny();
            }
            pendingWebPermission = null;
        });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Enforce WebView debugging ONLY in debug builds; always disabled in release builds
        boolean isDebuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(isDebuggable);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        // Disable file://, content://, and universal file URL access inside WebView
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                String host = uri.getHost() != null ? uri.getHost() : "";

                if ("https".equals(scheme) && APP_ASSET_HOST.equals(host)) {
                    return false;
                }

                // Route external HTTPS / mailto links out to system browser/app; block http:// or file://
                if ("https".equals(scheme) || "mailto".equals(scheme)) {
                    try {
                        Intent externalIntent = new Intent(Intent.ACTION_VIEW, uri);
                        startActivity(externalIntent);
                    } catch (Exception ignored) {
                        // Safe no-op if no handler exists on device
                    }
                    return true;
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String scheme = url.getScheme() != null ? url.getScheme().toLowerCase() : "";

                if ("http".equals(scheme) || "file".equals(scheme)) {
                    byte[] blocked = "{\\\"error\\\":\\\"Cleartext and file schemes are blocked\\\"}".getBytes(StandardCharsets.UTF_8);
                    return new WebResourceResponse(
                        "application/json",
                        "UTF-8",
                        403,
                        "Forbidden",
                        null,
                        new ByteArrayInputStream(blocked)
                    );
                }

                if (APP_ASSET_HOST.equals(url.getHost())) {
                    String path = url.getPath();
                    if (path != null && path.startsWith("/api/")) {
                        byte[] offlinePayload = "{\\\"error\\\":\\\"Offline device mode\\\"}".getBytes(StandardCharsets.UTF_8);
                        return new WebResourceResponse(
                            "application/json",
                            "UTF-8",
                            503,
                            "Offline Device Mode",
                            null,
                            new ByteArrayInputStream(offlinePayload)
                        );
                    }
                    if (path == null || path.equals("/")) {
                        url = Uri.parse("https://appassets.androidplatform.net/public/index.html");
                    } else if (!path.startsWith("/public/")) {
                        url = Uri.parse("https://appassets.androidplatform.net/public" + path);
                    }
                    WebResourceResponse res = assetLoader.shouldInterceptRequest(url);
                    if (res != null) return res;
                    return assetLoader.shouldInterceptRequest(
                        Uri.parse("https://appassets.androidplatform.net/public/index.html")
                    );
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            == PackageManager.PERMISSION_GRANTED) {
                        request.grant(request.getResources());
                    } else {
                        pendingWebPermission = request;
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                Intent intent = params.createIntent();
                filePickerLauncher.launch(intent);
                return true;
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url == null) return;
            Uri downloadUri = Uri.parse(url);
            String scheme = downloadUri.getScheme() != null ? downloadUri.getScheme().toLowerCase() : "";
            if ("https".equals(scheme)) {
                try {
                    Intent downloadIntent = new Intent(Intent.ACTION_VIEW, downloadUri);
                    startActivity(downloadIntent);
                } catch (Exception ignored) {
                    // Safe no-op if no download handler exists on device
                }
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        webView.loadUrl("https://appassets.androidplatform.net/public/index.html");
    }
}
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${appName}</string>
</resources>
`;

  const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#5C67E6</color>
    <color name="colorPrimaryDark">#434CC9</color>
    <color name="colorSurface">#EDF0F7</color>
</resources>
`;

  const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="android:statusBarColor">@color/colorPrimary</item>
        <item name="android:windowBackground">@color/colorSurface</item>
    </style>
</resources>
`;

  const filePathsXml = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-files-path name="receipt_images" path="Pictures" />
    <cache-path name="cache" path="." />
</paths>
`;

  const networkSecurityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;

  const dataExtractionRulesXml = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup disableIfNoEncryptionCapabilities="true">
        <exclude domain="root" path="." />
        <exclude domain="file" path="." />
        <exclude domain="database" path="." />
        <exclude domain="sharedpref" path="." />
    </cloud-backup>
    <device-transfer>
        <exclude domain="root" path="." />
        <exclude domain="file" path="." />
        <exclude domain="database" path="." />
        <exclude domain="sharedpref" path="." />
    </device-transfer>
</data-extraction-rules>
`;

  const setupAndroidSdkSh = `#!/usr/bin/env bash
set -euo pipefail
# Installs Android SDK Platform 36, Build-Tools 36.0.0, and Platform-Tools for Java 21 + Gradle 8.11.1 Wrapper
ANDROID_SDK_DIR="\${ANDROID_HOME:-\$HOME/android-sdk}"
mkdir -p "\$ANDROID_SDK_DIR/cmdline-tools"
curl -sL "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip" -o /tmp/cmdline-tools.zip
unzip -q -o /tmp/cmdline-tools.zip -d "\$ANDROID_SDK_DIR/cmdline-tools"
rm -rf "\$ANDROID_SDK_DIR/cmdline-tools/latest"
mv "\$ANDROID_SDK_DIR/cmdline-tools/cmdline-tools" "\$ANDROID_SDK_DIR/cmdline-tools/latest"
yes | "\$ANDROID_SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null || true
"\$ANDROID_SDK_DIR/cmdline-tools/latest/bin/sdkmanager" "platform-tools" "platforms;android-36" "build-tools;36.0.0"
printf "sdk.dir=%s\n" "\$ANDROID_SDK_DIR" > android/local.properties
echo "Android SDK 36 ready at \$ANDROID_SDK_DIR. Now run: cd android && ./gradlew bundleRelease"
`;

  const buildApkMd = `# ${appName} — Google Play Compliant Android Release Guide

This archive packages the **standalone Mobile-Only build** (\`dist-mobile/\`, bundled into \`android/app/src/main/assets/public\` and \`www/\`) together with the **Gradle 8.11.1 Wrapper** (\`android/gradlew\`) targeting **Android 16 (API 36)**.

## Play Compliance Highlights
- **compileSdk 36 / targetSdk 36** (compliant with Google Play's August 31, 2026 API 36 mandate)
- **AGP 8.10.1 + Gradle 8.11.1**
- **64-bit & 16 KB Memory Page Size Ready**: Pure Java/AndroidX shell with zero native \`.so\` binaries + \`useLegacyPackaging = false\`
- **Release Hardening**: \`debuggable false\`, \`allowBackup="false"\`, \`minifyEnabled true\`, \`shrinkResources true\`, Capacitor/WebView ProGuard rules
- **WebView & Network Security**: \`usesCleartextTraffic="false"\`, \`network_security_config.xml\`, \`setAllowFileAccess(false)\`, \`setAllowContentAccess(false)\`, \`WebView.setWebContentsDebuggingEnabled\` disabled in release

## Build Signed Release AAB for Google Play
Set your local keystore environment variables (never commit \`.jks\` files to git):
\`\`\`bash
export ANDROID_KEYSTORE_PATH=/path/to/upload-keystore.jks
export ANDROID_KEYSTORE_PASSWORD=your_store_password
export ANDROID_KEY_ALIAS=upload
export ANDROID_KEY_PASSWORD=your_key_password
export VERSION_CODE=2
export VERSION_NAME=1.0.1

cd android && ./gradlew bundleRelease -PrequireReleaseSigning=true
\`\`\`
Output: \`android/app/build/outputs/bundle/release/app-release.aab\`

## GitHub Actions Play Release Secrets
Configure these 4 Repository Secrets in GitHub (**Settings → Secrets and variables → Actions**):
- \`ANDROID_KEYSTORE_BASE64\` (\`base64 -w 0 upload-keystore.jks\`)
- \`ANDROID_KEYSTORE_PASSWORD\`
- \`ANDROID_KEY_ALIAS\`
- \`ANDROID_KEY_PASSWORD\`
`;

  return {
    packagePath,
    capacitorConfigJson,
    settingsGradle,
    rootBuildGradle,
    gradleProperties,
    appBuildGradle,
    proguardRules,
    androidManifest,
    mainActivityJava,
    stringsXml,
    colorsXml,
    stylesXml,
    filePathsXml,
    networkSecurityConfigXml,
    dataExtractionRulesXml,
    workflowYaml: WORKFLOW_YAML,
    setupAndroidSdkSh,
    buildApkMd,
  };
}

export async function addDirectoryToZip(zipFolder: JSZip, fsDir: string) {
  const entries = await fsp.readdir(fsDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(fsDir, entry.name);
    if (entry.isDirectory()) {
      const subFolder = zipFolder.folder(entry.name);
      if (subFolder) {
        await addDirectoryToZip(subFolder, fullPath);
      }
    } else if (entry.isFile()) {
      const content = await fsp.readFile(fullPath);
      zipFolder.file(entry.name, content);
    }
  }
}

export async function buildAndroidProjectZip(options: AndroidProjectOptions): Promise<Buffer> {
  const { packageId, appName, mobileDistDir, publicDir, wrapperDir } = options;
  const files = buildAndroidConfigFiles({ packageId, appName });
  const zip = new JSZip();

  const androidAssetsPublic = zip.folder('android/app/src/main/assets/public');
  const wwwFolder = zip.folder('www');
  if (fs.existsSync(mobileDistDir) && androidAssetsPublic && wwwFolder) {
    await addDirectoryToZip(androidAssetsPublic, mobileDistDir);
    await addDirectoryToZip(wwwFolder, mobileDistDir);
  }

  zip.file('capacitor.config.json', files.capacitorConfigJson);
  zip.file('android/settings.gradle', files.settingsGradle);
  zip.file('android/build.gradle', files.rootBuildGradle);
  zip.file('android/gradle.properties', files.gradleProperties);

  if (fs.existsSync(path.join(wrapperDir, 'gradlew'))) {
    zip.file('android/gradlew', await fsp.readFile(path.join(wrapperDir, 'gradlew')), {
      unixPermissions: '755',
    });
  }
  if (fs.existsSync(path.join(wrapperDir, 'gradlew.bat'))) {
    zip.file('android/gradlew.bat', await fsp.readFile(path.join(wrapperDir, 'gradlew.bat')));
  }
  if (fs.existsSync(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.jar'))) {
    zip.file(
      'android/gradle/wrapper/gradle-wrapper.jar',
      await fsp.readFile(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.jar'))
    );
  }
  if (fs.existsSync(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.properties'))) {
    zip.file(
      'android/gradle/wrapper/gradle-wrapper.properties',
      await fsp.readFile(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.properties'))
    );
  }

  zip.file('android/app/build.gradle', files.appBuildGradle);
  zip.file('android/app/proguard-rules.pro', files.proguardRules);
  zip.file('android/app/src/main/AndroidManifest.xml', files.androidManifest);
  zip.file(`android/app/src/main/java/${files.packagePath}/MainActivity.java`, files.mainActivityJava);
  zip.file('android/app/src/main/res/values/strings.xml', files.stringsXml);
  zip.file('android/app/src/main/res/values/colors.xml', files.colorsXml);
  zip.file('android/app/src/main/res/values/styles.xml', files.stylesXml);
  zip.file('android/app/src/main/res/xml/file_paths.xml', files.filePathsXml);
  zip.file('android/app/src/main/res/xml/network_security_config.xml', files.networkSecurityConfigXml);
  zip.file('android/app/src/main/res/xml/data_extraction_rules.xml', files.dataExtractionRulesXml);

  const mipmapMap: Array<{ src: string; dir: string }> = [
    { src: 'pwa-48x48.png', dir: 'mipmap-mdpi' },
    { src: 'pwa-72x72.png', dir: 'mipmap-hdpi' },
    { src: 'pwa-96x96.png', dir: 'mipmap-xhdpi' },
    { src: 'pwa-144x144.png', dir: 'mipmap-xxhdpi' },
    { src: 'pwa-192x192.png', dir: 'mipmap-xxxhdpi' },
  ];
  for (const item of mipmapMap) {
    const iconFile = path.join(publicDir, item.src);
    if (fs.existsSync(iconFile)) {
      const buf = await fsp.readFile(iconFile);
      zip.file(`android/app/src/main/res/${item.dir}/ic_launcher.png`, buf);
      zip.file(`android/app/src/main/res/${item.dir}/ic_launcher_round.png`, buf);
    }
  }

  zip.file('.github/workflows/android-release.yml', files.workflowYaml);
  zip.file('setup-android-sdk.sh', files.setupAndroidSdkSh, { unixPermissions: '755' });
  zip.file('BUILD_APK.md', files.buildApkMd);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function writeAndroidProjectToDisk(
  targetRoot: string,
  options: Omit<AndroidProjectOptions, 'mobileDistReady'>
) {
  const { packageId, appName, mobileDistDir, publicDir, wrapperDir } = options;
  const files = buildAndroidConfigFiles({ packageId, appName });

  const writeRel = async (rel: string, content: string | Buffer, mode?: number) => {
    const full = path.join(targetRoot, rel);
    await fsp.mkdir(path.dirname(full), { recursive: true });
    await fsp.writeFile(full, content);
    if (mode !== undefined) {
      await fsp.chmod(full, mode);
    }
  };

  const copyDirRecursive = async (srcDir: string, destDir: string) => {
    await fsp.mkdir(destDir, { recursive: true });
    const entries = await fsp.readdir(srcDir, { withFileTypes: true });
    for (const entry of entries) {
      const src = path.join(srcDir, entry.name);
      const dst = path.join(destDir, entry.name);
      if (entry.isDirectory()) {
        await copyDirRecursive(src, dst);
      } else if (entry.isFile()) {
        await fsp.copyFile(src, dst);
      }
    }
  };

  if (fs.existsSync(mobileDistDir)) {
    await copyDirRecursive(mobileDistDir, path.join(targetRoot, 'android/app/src/main/assets/public'));
    await copyDirRecursive(mobileDistDir, path.join(targetRoot, 'www'));
  }

  await writeRel('capacitor.config.json', files.capacitorConfigJson);
  await writeRel('android/settings.gradle', files.settingsGradle);
  await writeRel('android/build.gradle', files.rootBuildGradle);
  await writeRel('android/gradle.properties', files.gradleProperties);
  await writeRel('android/app/build.gradle', files.appBuildGradle);
  await writeRel('android/app/proguard-rules.pro', files.proguardRules);
  await writeRel('android/app/src/main/AndroidManifest.xml', files.androidManifest);
  await writeRel(`android/app/src/main/java/${files.packagePath}/MainActivity.java`, files.mainActivityJava);
  await writeRel('android/app/src/main/res/values/strings.xml', files.stringsXml);
  await writeRel('android/app/src/main/res/values/colors.xml', files.colorsXml);
  await writeRel('android/app/src/main/res/values/styles.xml', files.stylesXml);
  await writeRel('android/app/src/main/res/xml/file_paths.xml', files.filePathsXml);
  await writeRel('android/app/src/main/res/xml/network_security_config.xml', files.networkSecurityConfigXml);
  await writeRel('android/app/src/main/res/xml/data_extraction_rules.xml', files.dataExtractionRulesXml);

  if (fs.existsSync(path.join(wrapperDir, 'gradlew'))) {
    await writeRel('android/gradlew', await fsp.readFile(path.join(wrapperDir, 'gradlew')), 0o755);
  }
  if (fs.existsSync(path.join(wrapperDir, 'gradlew.bat'))) {
    await writeRel('android/gradlew.bat', await fsp.readFile(path.join(wrapperDir, 'gradlew.bat')));
  }
  if (fs.existsSync(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.jar'))) {
    await writeRel(
      'android/gradle/wrapper/gradle-wrapper.jar',
      await fsp.readFile(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.jar'))
    );
  }
  if (fs.existsSync(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.properties'))) {
    await writeRel(
      'android/gradle/wrapper/gradle-wrapper.properties',
      await fsp.readFile(path.join(wrapperDir, 'gradle/wrapper/gradle-wrapper.properties'))
    );
  }

  const mipmapMap: Array<{ src: string; dir: string }> = [
    { src: 'pwa-48x48.png', dir: 'mipmap-mdpi' },
    { src: 'pwa-72x72.png', dir: 'mipmap-hdpi' },
    { src: 'pwa-96x96.png', dir: 'mipmap-xhdpi' },
    { src: 'pwa-144x144.png', dir: 'mipmap-xxhdpi' },
    { src: 'pwa-192x192.png', dir: 'mipmap-xxxhdpi' },
  ];
  for (const item of mipmapMap) {
    const iconFile = path.join(publicDir, item.src);
    if (fs.existsSync(iconFile)) {
      const buf = await fsp.readFile(iconFile);
      await writeRel(`android/app/src/main/res/${item.dir}/ic_launcher.png`, buf);
      await writeRel(`android/app/src/main/res/${item.dir}/ic_launcher_round.png`, buf);
    }
  }
}
