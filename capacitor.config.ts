/**
 * Capacitor Configuration for wrapping SilenceFlow into an Android APK.
 *
 * AndroidManifest.xml required permissions:
 *   <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
 *   <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
 *   <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
 *   <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
 *   <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />
 *   <uses-permission android:name="android.permission.RECORD_AUDIO" />
 *   <uses-permission android:name="android.permission.INTERNET" />
 *
 * Build steps:
 *   1. npm run build
 *   2. npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/filesystem @capacitor/share @capacitor/haptics
 *   3. npx cap add android
 *   4. npx cap sync android
 *   5. npx cap open android  (or cd android && ./gradlew assembleRelease)
 */
const config = {
  appId: 'com.silenceflow.studio',
  appName: 'SilenceFlow',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      backgroundColor: '#07070A',
    },
  },
};

export default config;
