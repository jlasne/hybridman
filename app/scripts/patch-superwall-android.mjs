// postinstall: makes @capawesome/capacitor-superwall 0.1.x build with Capacitor 9's Android Gradle Plugin 9.
// AGP 9 has Kotlin built in, so the plugin's own `apply plugin: 'org.jetbrains.kotlin.android'` (and its AGP 8.13
// buildscript) fail with "Cannot add extension with name 'kotlin'". This removes those 2 lines and aligns AGP with
// Capacitor's 9.4.1, the way Capacitor 9's own plugins are written. Idempotent; does nothing when the plugin is absent
// or already fixed. Delete this script (and "postinstall" in package.json) once a Capacitor 9 release of the plugin
// (0.2.x per Capawesome's docs) is on npm. docs/paywall.md "Superwall setup".
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = fileURLToPath(new URL('../node_modules/@capawesome/capacitor-superwall/android/build.gradle', import.meta.url))
if (!existsSync(file)) process.exit(0)
const src = readFileSync(file, 'utf8')
const out = src
  .replace(/^\s*apply plugin: 'org\.jetbrains\.kotlin\.android'\s*\n/m, '')
  .replace(/^\s*classpath "org\.jetbrains\.kotlin:kotlin-gradle-plugin:\$kotlin_version"\s*\n/m, '')
  .replace("classpath 'com.android.tools.build:gradle:8.13.0'", "classpath 'com.android.tools.build:gradle:9.4.1'")
if (out !== src) {
  writeFileSync(file, out)
  console.log('patch-superwall-android: plugin build.gradle aligned with AGP 9 (built-in Kotlin)')
}
