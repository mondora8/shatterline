#!/bin/sh
# Builds Shatterline.apk from dist/ (run "node build.mjs" first).
# Needs: aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 and a JDK.
# SHATTERLINE_KEYSTORE and SHATTERLINE_KEYPASS pick the signing key; keep it, since
# Android only installs an update signed with the same key.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
jar=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
key=${SHATTERLINE_KEYSTORE:?path to the keystore}
: "${SHATTERLINE_KEYPASS:?keystore password}"
export SHATTERLINE_KEYPASS
out="$here/out"
rm -rf "$out"
mkdir -p "$out/classes" "$out/assets"
cp "$here/../dist/index.html" "$here/../dist/menu.mp3" "$out/assets/"
javac --release 8 -nowarn -classpath "$jar" -d "$out/classes" "$here"/src/app/shatterline/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$out/classes.dex" "$out/classes"
aapt package -f -M "$here/AndroidManifest.xml" -S "$here/res" -A "$out/assets" -I "$jar" -F "$out/unaligned.apk"
(cd "$out" && aapt add unaligned.apk classes.dex >/dev/null)
zipalign -f 4 "$out/unaligned.apk" "$out/aligned.apk"
apksigner sign --ks "$key" --ks-pass env:SHATTERLINE_KEYPASS --out "$out/Shatterline.apk" "$out/aligned.apk"
apksigner verify "$out/Shatterline.apk"
echo "$out/Shatterline.apk"
