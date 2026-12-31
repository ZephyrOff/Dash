plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "dev.dash"
    compileSdk = 36
    defaultConfig {
        applicationId = "dev.dash"
        minSdk = 30
        targetSdk = 35
        versionCode = 23
        versionName = "0.10.2"
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies { implementation("com.squareup.okhttp3:okhttp:4.12.0") }
