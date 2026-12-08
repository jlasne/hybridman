# R8 rules for the Hybridman release build (minifyEnabled true in build.gradle).
#
# Most rules come from the libraries themselves (consumer rules, merged automatically):
# - @capacitor/android keeps every class that extends com.getcapacitor.Plugin, its @PluginMethod
#   methods and the Capacitor annotations. PluginManager loads plugin classes by name from
#   capacitor.plugins.json, so those names must survive. This covers our own ReceptionPlugin.
# - sh.reception:reception keeps its public API and its kotlinx-serialization models. Reception's
#   Android docs (reception.sh/docs/android.md) state the SDK needs no host R8 rules.
# - proguard-android-optimize.txt keeps @JavascriptInterface methods (the Capacitor bridge).
#
# The rules below are belt and braces for what this app reaches by name or reflection.

# Our own classes referenced from the manifest or by Capacitor's registerPlugin(): keep their names.
-keep class app.hybridman.muscles.HybridmanApp { *; }
-keep class app.hybridman.muscles.MainActivity { *; }
-keep class app.hybridman.muscles.ReceptionPlugin { *; }

# Capacitor bridge and plugin plumbing, called from JavaScript through the WebView.
-keep class com.getcapacitor.** { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Reception public API, which ReceptionPlugin and HybridmanApp call (also in the SDK's consumer rules).
-keep public class sh.reception.** { public protected *; }

# Readable stack traces in Play Console crash reports. Upload build/outputs/mapping/release/mapping.txt
# with each release (Play Console > App bundle explorer) so traces can be deobfuscated.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# WorkManager and Room (pulled in by the Superwall SDK). Room builds each database class by reflection
# (Class.forName(...).getDeclaredConstructor().newInstance()), and WorkManager does the same for input mergers.
# Room 2.6.1 and work-runtime 2.9.0 keep only the class names; R8 full mode (AGP 9) then strips the no-arg
# constructors. Without these rules WorkManager's startup initializer throws NoSuchMethodException for
# WorkDatabase_Impl and the release app crashes at launch (Play build 1.8 (9) and (10)).
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); }
