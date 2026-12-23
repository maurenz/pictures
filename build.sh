#!/bin/sh
set -e
cd "$(dirname "$0")"
npx esbuild src/app.js --bundle --minify --format=iife --target=es2020 --outfile=website/assets/app.js --log-level=warning
npx esbuild src/app.css --minify --outfile=website/assets/app.css --log-level=warning
# WEIHNACHTEN 2026 · vorübergehend – Rückbau: diese Zeile, src/geschenk.css und src/geschenk.js entfernen
npx esbuild src/geschenk.css --minify --log-level=warning >> website/assets/app.css
npx esbuild src/verwaltung.js --bundle --minify --format=iife --target=es2020 --outfile=website/assets/verwaltung.js --log-level=warning
npx esbuild src/verwaltung.css --minify --outfile=website/assets/verwaltung.css --log-level=warning
echo gebaut
