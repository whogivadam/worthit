#!/usr/bin/env bash
#
# Prints the xcodebuild setting overrides for a Safari release build.
#
#   xcodebuild ... $(scripts/safari-settings.sh 0.7.1) build
#
# Regenerating the project resets the version, the build number, the category
# and the Info.plist keys to the packager's defaults -- 1.0, build 1, no
# category -- so none of them can live in the project. They are passed on the
# command line instead, from one place, so that the archive CI uploads and a
# build run by hand carry the same values.
#
# No value here contains a space, which is what lets the caller use it
# unquoted. Keep it that way.

set -euo pipefail

TOOL=safari-settings
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

version=${1:-}
if [ -z "$version" ]; then
  printf '%s: usage: scripts/safari-settings.sh <version>\n' "$TOOL" >&2
  exit 1
fi

# Validates the version as well as converting it.
build=$(node "$here/safari-build-number.mjs" "$version")

printf '%s %s %s %s\n' \
  "MARKETING_VERSION=$version" \
  "CURRENT_PROJECT_VERSION=$build" \
  "INFOPLIST_KEY_LSApplicationCategoryType=public.app-category.shopping" \
  "INFOPLIST_KEY_ITSAppUsesNonExemptEncryption=NO"
