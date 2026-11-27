#!/usr/bin/env bash
# Builds an unsigned package of the TV app: dist/iPTVKSA-unsigned.zip
# To install on a TV, sign it with Tizen Studio (see README.md):
#   tizen package -t wgt -s <your-certificate-profile> -- app
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
out="dist/iPTVKSA-unsigned.zip"
[ -f "$out" ] && mv "$out" "$out.old"
(cd app && zip -qr "../$out" . -x '.*')
echo "Built $out"
