import java.security.MessageDigest
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The speech engine (sherpa-onnx) is not on Maven; fetch its author's build and verify it.
val speechLibrary = tasks.register("fetchSpeechLibrary") {
    val target = layout.buildDirectory.file("speech/sherpa-onnx.aar")
    outputs.file(target)
    doLast {
        val file = target.get().asFile
        uri(
            "https://huggingface.co/csukuangfj2/sherpa-onnx-libs/resolve/" +
                "d0196cb80ed922ce67b6a56838c71962abd19a47/android/aar/2.0.4/" +
                "sherpa-onnx-static-link-onnxruntime-2.0.4.aar",
        ).toURL().openStream().use { input -> file.outputStream().use { input.copyTo(it) } }
        val digest = MessageDigest.getInstance("SHA-256").digest(file.readBytes())
        check(digest.joinToString("") { "%02x".format(it) } == "575859f1cfe7cf91906745e01cbc8a86e85ab6967ff13056d61aff6619663b3c") {
            "Checksum of the speech library does not match."
        }
    }
}

android {
    namespace = "com.hctresearch.chatbot"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.hctresearch.chatbot"
        minSdk = 26
        targetSdk = 36
        versionCode = 4
        versionName = "1.3"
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
    implementation(files(speechLibrary))
}
