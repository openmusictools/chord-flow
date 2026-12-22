set -euo pipefail
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
jar=$(ls "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)
mkdir -p helper
javac -source 8 -target 8 -cp "$jar" -d helper tests/sender/Send.java
"$tools/d8" --lib "$jar" --min-api 30 --output helper helper/org/openmusictools/flowtest/Send.class
"$tools/aapt2" link -I "$jar" --manifest tests/sender/AndroidManifest.xml -o helper/sender.apk
(cd helper && zip -q sender.apk classes.dex)
keytool -genkeypair -alias debug -keyalg RSA -keystore helper/debug.p12 -storepass android -dname CN=Emulator -validity 1
"$tools/apksigner" sign --ks helper/debug.p12 --ks-pass pass:android helper/sender.apk
