import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.hctresearch.chatbot"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.hctresearch.chatbot"
        minSdk = 26
        targetSdk = 36
        versionCode = 58
        versionName = "17.5"
        ndk { abiFilters += "arm64-v8a" } // phones; keeps the APK small
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Sideloading only; use your own key before publishing to a store.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // The interface is shared with the desktop version.
    sourceSets["main"].assets.srcDir("../../chatbot")

    packaging { jniLibs.useLegacyPackaging = true } // compressed native libraries
}

kotlin { compilerOptions { jvmTarget = JvmTarget.JVM_17 } }

dependencies {
    implementation("com.google.ai.edge.litertlm:litertlm-android:0.21.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.32.0") // the voice
    // /Übersetzen: Google's ML Kit on the phone; only language packs are downloaded.
    implementation("com.google.mlkit:translate:17.0.3")
    implementation("com.google.mlkit:text-recognition:16.0.1") // Latin script
    implementation("com.google.mlkit:language-id:17.0.6")
}

// Tests on the computer, with a simulated Android: ./gradlew testReleaseUnitTest
android { testOptions { unitTests { isIncludeAndroidResources = true } } }
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.10.2")
}
