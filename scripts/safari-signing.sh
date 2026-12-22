#!/usr/bin/env bash
#
# Puts the Mac App Store signing material on a CI runner, and takes it off.
#
#   scripts/safari-signing.sh setup      keychain, certificates, profiles, API key
#   scripts/safari-signing.sh teardown   removes all of it; safe to run at any point
#
# For CI only: it reads the secrets from the environment and changes the user's
# keychain search list. Decoded files live in $RUNNER_TEMP. Nothing is echoed
# but certificate hashes and profile UUIDs, neither of which is secret.
#
# setup writes SIGN_APP, SIGN_INSTALLER, PROFILE_APP, PROFILE_EXT and
# ASC_KEY_PATH to $GITHUB_ENV, for scripts/safari-archive.sh.

set -euo pipefail

TOOL=safari-signing

die() {
  printf '%s: %s\n' "$TOOL" "$1" >&2
  exit 1
}

: "${RUNNER_TEMP:?is not set -- this script is for CI}"
work="$RUNNER_TEMP/safari-signing"
keychain="$work/signing.keychain-db"
# Where Xcode 16 and later look for profiles.
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"

decode() { # <variable name> <file>
  printf '%s' "${!1}" | base64 --decode > "$2" 2>/dev/null || die "$1 is not valid base64"
}

# The first identity in our keychain whose name matches, as a SHA-1 hash: a hash
# is unambiguous, where a name also matches an expired or renewed certificate.
identity() { # <what> <pattern>
  local hash
  hash=$(security find-identity -v "$keychain" | grep -E "$2" | awk 'NR == 1 { print $2 }') || true
  [ -n "$hash" ] || die "MAC_CERTS_P12_BASE64 holds no valid $1 certificate -- missing or expired"
  printf '%s' "$hash"
}

install_profile() { # <variable name>
  local file="$work/$1.provisionprofile" uuid
  decode "$1" "$file"
  uuid=$(security cms -D -i "$file" 2>/dev/null | plutil -extract UUID raw -o - -) \
    || die "$1 is not a provisioning profile"
  cp "$file" "$profiles/$uuid.provisionprofile"
  printf '%s\n' "$profiles/$uuid.provisionprofile" >> "$work/installed"
  printf '%s' "$uuid"
}

setup() {
  : "${GITHUB_ENV:?is not set -- this script is for CI}"
  local missing='' name password app installer profile_app profile_ext
  for name in APPLE_TEAM_ID ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8_BASE64 MAC_CERTS_P12_BASE64 \
    MAC_CERTS_P12_PASSWORD MAC_PROFILE_APP_BASE64 MAC_PROFILE_EXT_BASE64; do
    [ -n "${!name:-}" ] || missing="$missing $name"
  done
  [ -z "$missing" ] || die "missing secrets:$missing -- see docs/safari/README.md"

  umask 077
  mkdir -p "$work" "$profiles"

  password=$(uuidgen)
  decode MAC_CERTS_P12_BASE64 "$work/certs.p12"
  security create-keychain -p "$password" "$keychain"
  security set-keychain-settings -lut 7200 "$keychain"
  security unlock-keychain -p "$password" "$keychain"
  security import "$work/certs.p12" -k "$keychain" -f pkcs12 -P "$MAC_CERTS_P12_PASSWORD" \
    -T /usr/bin/codesign -T /usr/bin/productbuild -T /usr/bin/productsign >/dev/null \
    || die 'the certificates could not be imported -- is MAC_CERTS_P12_PASSWORD right?'
  rm -f "$work/certs.p12"
  # Without this codesign asks for permission in a dialog nobody will answer.
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" \
    >/dev/null
  # xcodebuild only finds identities on the search list. Keep what was there.
  local existing=() line
  while IFS= read -r line; do
    line=${line#*\"}
    existing+=("${line%\"*}")
  done < <(security list-keychains -d user)
  security list-keychains -d user -s "$keychain" ${existing[@]+"${existing[@]}"}

  app=$(identity 'Mac App Distribution' 'Apple Distribution|3rd Party Mac Developer Application')
  installer=$(identity 'Mac Installer Distribution' '3rd Party Mac Developer Installer')
  profile_app=$(install_profile MAC_PROFILE_APP_BASE64)
  profile_ext=$(install_profile MAC_PROFILE_EXT_BASE64)
  decode ASC_KEY_P8_BASE64 "$work/asc.p8"

  {
    printf 'SIGN_APP=%s\n' "$app"
    printf 'SIGN_INSTALLER=%s\n' "$installer"
    printf 'PROFILE_APP=%s\n' "$profile_app"
    printf 'PROFILE_EXT=%s\n' "$profile_ext"
    printf 'ASC_KEY_PATH=%s\n' "$work/asc.p8"
  } >> "$GITHUB_ENV"
}

teardown() {
  if [ -f "$work/installed" ]; then
    while IFS= read -r file; do rm -f -- "$file"; done < "$work/installed"
  fi
  # Also takes it off the search list.
  if [ -f "$keychain" ]; then security delete-keychain "$keychain"; fi
  rm -rf -- "$work"
}

case ${1:-} in
  setup) setup ;;
  teardown) teardown ;;
  *) die 'usage: scripts/safari-signing.sh setup|teardown' ;;
esac
