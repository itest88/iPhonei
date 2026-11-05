plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.example.iptvplayer"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.example.iptvplayer"
        // Android 5.0+ covers most receivers.
        minSdk = 21
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
        // Default playlist URL, injected at build time from the IPTV_DEFAULT_URL environment
        // variable (a GitHub Actions secret). Empty when not set, so no credentials live in git.
        buildConfigField("String", "DEFAULT_PLAYLIST_URL", "\"${System.getenv("IPTV_DEFAULT_URL") ?: ""}\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.4.1")
    implementation("androidx.media3:media3-ui:1.4.1")
}
