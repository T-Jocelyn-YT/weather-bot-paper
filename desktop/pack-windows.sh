#!/bin/bash
# Build the read-only dashboard, then pack a Windows x64 portable exe.
# The owner does not run this. It produces desktop/release/WeatherBotPaper.exe.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT/frontend"
npm install
npm run build:preview

rm -rf "$ROOT/desktop/dashboard"
mkdir -p "$ROOT/desktop/dashboard"
cp -R dist/. "$ROOT/desktop/dashboard/"

cd "$ROOT/desktop"
npm install
export CSC_IDENTITY_AUTO_DISCOVERY=false
npx electron-builder --win portable --x64

echo "Windows package: $ROOT/desktop/release/WeatherBotPaper.exe"
