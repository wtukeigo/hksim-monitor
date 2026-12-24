#!/bin/bash
# Build dist/hksim-monitor.zip: a Universal 2 app and a browser entry point sharing the same files.
# Needs macOS 14 or later with the Xcode Command Line Tools. Writes only to build/ and dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf build dist
mkdir -p build/icon.iconset dist
name="HKsim Monitor"
dir="build/$name"
app="$dir/$name.app"
res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res/web"

/usr/bin/python3 -B bundle.py "$res/gallery"
cp monitor.py analysis_core.py messages.py scenes.py local_inputs.py wcsim.py "$res/"
cp web/{index.html,style.css,lesson.css,app.js,view.js,i18n.js,strings.js,lesson.js} "$res/web/"

plist="$app/Contents/Info.plist"
cp macos/Info.plist "$plist"
plutil -replace CFBundleIdentifier -string local.hksim-monitor "$plist"
plutil -replace CFBundleShortVersionString -string 1.0.0 "$plist"
plutil -replace CFBundleVersion -string 1 "$plist"

flags=(-swift-version 6 -module-cache-path build/modules)
for arch in arm64 x86_64; do
  swiftc "${flags[@]}" -O -D GALLERY -target "$arch-apple-macosx14.0" macos/{main,Language,Strings}.swift -o "build/$arch"
done
lipo -create build/arm64 build/x86_64 -output "$app/Contents/MacOS/HKsimMonitor"
strip -Sx "$app/Contents/MacOS/HKsimMonitor"
swiftc "${flags[@]}" macos/icon.swift -o build/icon
build/icon build/icon.iconset
iconutil -c icns build/icon.iconset -o "$res/HKsim.icns"
codesign -s - --force "$app"
codesign --verify --strict "$app"

# A folder cannot contain both an app and working relative links without a base address.
sed "s|<head>|<head><base href=\"$name.app/Contents/Resources/gallery/\">|" "$res/gallery/index.html" > "$dir/Open.html"
cp macos/README.txt macos/README.ja.txt LICENSE THIRD_PARTY.md "$dir/"
ditto -c -k --norsrc --keepParent "$dir" dist/hksim-monitor.zip
echo "dist/hksim-monitor.zip"
