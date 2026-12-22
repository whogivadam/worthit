#!/usr/bin/env bash
#
# Selects the newest released Xcode on a CI runner, and fails if none is recent
# enough: the packager's behaviour is only known from 27.2 on, and App Store
# Connect refuses builds made with a beta.
#
#   scripts/safari-xcode.sh

set -euo pipefail

MINIMUM=27.2
apps=${XCODE_DIR:-/Applications}

best=$(
  for app in "$apps"/Xcode*.app; do
    case $app in *[Bb]eta*) continue ;; esac
    plist="$app/Contents/version.plist"
    [ -f "$plist" ] || continue
    printf '%s\t%s\n' "$(plutil -extract CFBundleShortVersionString raw -o - "$plist")" "$app"
  done | sort -t . -k1,1n -k2,2n -k3,3n | tail -1
)
version=${best%%$'\t'*}

if [ -z "$best" ] || ! awk -v have="$version" -v want="$MINIMUM" 'BEGIN {
  split(have, h, "."); split(want, w, ".")
  exit !(h[1] > w[1] || (h[1] == w[1] && h[2] + 0 >= w[2] + 0))
}'; then
  printf 'safari-xcode: needs Xcode %s or later; the newest here is %s\n' \
    "$MINIMUM" "${version:-none}" >&2
  exit 1
fi

sudo xcode-select -s "${best#*$'\t'}"
printf 'safari-xcode: using Xcode %s\n' "$version" >&2
