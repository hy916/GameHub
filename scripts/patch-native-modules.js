// Patch outdated Gradle configs in native modules for Expo SDK 54 compatibility

const fs = require("fs");
const path = require("path");

const modules = [
  {
    name: "react-native-udp",
    content: `apply plugin: 'com.android.library'

def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
    compileSdk safeExtGet('compileSdk', 35)

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_1_8
        targetCompatibility JavaVersion.VERSION_1_8
    }

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 16)
        targetSdkVersion safeExtGet('targetSdkVersion', 35)
    }
    lintOptions{
        abortOnError false
    }
}

repositories {
    maven {
        url "$rootDir/../node_modules/react-native/android"
    }
    google()
    mavenLocal()
    mavenCentral()
}

dependencies {
    implementation 'com.facebook.react:react-native:+'
}
`,
  },
  {
    name: "react-native-tcp-socket",
    content: `apply plugin: 'com.android.library'

def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
    compileSdk safeExtGet('compileSdk', 35)

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 21)
        targetSdkVersion safeExtGet('targetSdkVersion', 35)
    }
}

dependencies {
    implementation 'com.facebook.react:react-native:+'
    implementation 'org.bouncycastle:bcprov-jdk15to18:1.78.1'
    implementation 'org.bouncycastle:bcpkix-jdk15to18:1.78.1'
}
`,
  },
];

for (const mod of modules) {
  const filePath = path.join(
    __dirname,
    "..",
    "node_modules",
    mod.name,
    "android",
    "build.gradle"
  );
  if (fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, mod.content, "utf-8");
    console.log(`[patch] ${mod.name} → OK`);
  } else {
    console.log(`[patch] ${mod.name} → SKIP (not found)`);
  }
}
