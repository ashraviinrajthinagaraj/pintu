// Run after `npx cap add android`: what the plain Capacitor project needs
// for Pintu. Permissions for location with the screen off, the notification
// that goes with it, the camera for the dashcam, Android Auto (car/), the
// version, and signing with Pintu's own key.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = readFileSync(manifestPath, 'utf8');
const permissions = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
  // The dashcam: the back camera, while driving. No microphone.
  'android.permission.CAMERA',
];
// Android Auto: Pintu's map on the car's screen, with the car's own cards.
permissions.push('androidx.car.app.NAVIGATION_TEMPLATES', 'androidx.car.app.ACCESS_SURFACE');
const missing = permissions.filter((p) => !manifest.includes(`"${p}"`));
manifest = manifest.replace('</manifest>', `${missing.map((p) => `    <uses-permission android:name="${p}" />`).join('\n')}\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>`);
if (!manifest.includes('PintuCarAppService')) {
  manifest = manifest.replace('</application>', `
        <service android:name=".car.PintuCarAppService" android:exported="true">
            <intent-filter>
                <action android:name="androidx.car.app.CarAppService" />
                <category android:name="androidx.car.app.category.NAVIGATION" />
            </intent-filter>
        </service>
        <service android:name=".car.CarNavService" android:exported="false" android:foregroundServiceType="location" />
        <meta-data android:name="com.google.android.gms.car.application" android:resource="@xml/automotive_app_desc" />
        <meta-data android:name="androidx.car.app.minCarApiLevel" android:value="1" />
    </application>`);
}
writeFileSync(manifestPath, manifest);

// Its code and the pictures it needs, into the project.
const carJava = 'android/app/src/main/java/io/github/ashraviinrajthinagaraj/pintu/car';
mkdirSync(carJava, { recursive: true });
for (const f of readdirSync('car').filter((n) => n.endsWith('.java'))) copyFileSync(`car/${f}`, `${carJava}/${f}`);
for (const dir of ['xml', 'drawable']) {
  mkdirSync(`android/app/src/main/res/${dir}`, { recursive: true });
  for (const f of readdirSync(`car/res/${dir}`)) copyFileSync(`car/res/${dir}/${f}`, `android/app/src/main/res/${dir}/${f}`);
}

const stringsPath = 'android/app/src/main/res/values/strings.xml';
let strings = readFileSync(stringsPath, 'utf8');
if (!strings.includes('capacitor_background_geolocation_notification_channel_name')) {
  strings = strings.replace('</resources>', '    <string name="capacitor_background_geolocation_notification_channel_name">Panduan memandu</string>\n</resources>');
}
writeFileSync(stringsPath, strings);

const gradlePath = 'android/app/build.gradle';
let gradle = readFileSync(gradlePath, 'utf8');
const code = Number(process.env.VERSION_CODE || 1);
const name = process.env.VERSION_NAME || '1.0';
gradle = gradle.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${name}"`);
// Android Auto's library for cars.
if (!gradle.includes('androidx.car.app:app')) {
  gradle = gradle.replace(/\ndependencies \{/, '\ndependencies {\n    implementation "androidx.car.app:app:1.7.0"');
}
if (process.env.PINTU_SIGN === '1' && !gradle.includes('signingConfigs')) {
  gradle = gradle.replace(/\n(\s*)buildTypes \{/, `
$1signingConfigs {
$1    release {
$1        storeFile file(System.getenv("PINTU_KEYSTORE"))
$1        storePassword System.getenv("PINTU_KEYSTORE_PASSWORD")
$1        keyAlias "pintu"
$1        keyPassword System.getenv("PINTU_KEYSTORE_PASSWORD")
$1        storeType "pkcs12"
$1    }
$1}
$1buildTypes {`);
  gradle = gradle.replace(/(buildTypes \{\s*release \{)/, '$1\n            signingConfig signingConfigs.release');
}
writeFileSync(gradlePath, gradle);
console.log(`Prepared Pintu ${name} (${code}), ${missing.length} permissions added.`);
