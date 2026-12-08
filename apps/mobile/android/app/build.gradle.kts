plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val internalRelease = providers.gradleProperty("fnbInternalRelease").orNull == "true"
val keystorePath = System.getenv("FNB_ANDROID_KEYSTORE")
fun signingSecret(name: String): String =
    System.getenv(name)?.takeIf { it.isNotBlank() }
        ?: throw GradleException("Missing signing configuration: $name")
if (internalRelease && keystorePath.isNullOrBlank()) {
    throw GradleException("Internal releases require FNB_ANDROID_KEYSTORE; debug signing is forbidden")
}

android {
    namespace = "vn.fnbcloud.fnb_mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "vn.fnbcloud.fnb_mobile"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (!keystorePath.isNullOrBlank()) {
            create("internal") {
                storeFile = file(keystorePath)
                storePassword = signingSecret("FNB_ANDROID_STORE_PASSWORD")
                keyAlias = signingSecret("FNB_ANDROID_KEY_ALIAS")
                keyPassword = signingSecret("FNB_ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            // Unsigned-for-distribution CI smoke builds retain their existing debug key.
            signingConfig = signingConfigs.getByName(if (keystorePath.isNullOrBlank()) "debug" else "internal")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
