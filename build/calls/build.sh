#!/bin/sh
# Сборка vendor/calls.js (звонки). Исходники: vibecalls + phoneCallState из Telegram Web A (GPL-3.0), fflate (MIT), @cryptography (MIT).
cd "$(dirname "$0")" && npx esbuild entry.ts --bundle --format=esm --platform=browser --target=safari15,chrome100 --minify --legal-comments=none \
  --alias:fflate=./npm/fflate.ts --alias:@cryptography/aes=./npm/cryptography/aes/index.ts --alias:@cryptography/utils=./npm/cryptography/utils/index.ts \
  --outfile=../../vendor/calls.js
