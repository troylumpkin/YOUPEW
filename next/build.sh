#!/bin/sh
# Rebuild next/app.js from next/src/main.js. Needs three (0.188) and esbuild: npm i three@0.188 n8ao esbuild
cd "$(dirname "$0")" && npx esbuild src/main.js --bundle --minify --format=esm --outfile=app.js
