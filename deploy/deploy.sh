#!/usr/bin/env bash
# Publishes a build of the website. Runs on the server as the deploy user, called by .github/workflows/ci.yml:
#
#   ssh deploy-website@host bash -s -- <version> <folder> < deploy/deploy.sh
#
# The folder holds the whole build and stays, so that the next upload only has to send what changed.
# The link to the current version switches at once, so nobody sees half a release. The three newest stay. To go back:
#   ln -sfn <folder in /var/www/softcapgames/releases> /var/www/softcapgames/current
set -euo pipefail

VERSION=${1:?usage: deploy.sh <version> <folder>}
UPLOAD=${2:?missing folder}
WEB_DIR=${TEST_WEB_DIR:-/var/www/softcapgames} # TEST_WEB_DIR: only for test/deploy.test.mjs
CURRENT=$WEB_DIR/current
KEEP=3

fail() { echo "::error::$*" >&2; exit 1; }
[[ "$VERSION" =~ ^[0-9a-f]{40}$ ]] || fail "invalid version $VERSION"
[ -d "$UPLOAD" ] || fail "folder $UPLOAD not found"

exec 9> "$WEB_DIR/.deploy.lock"
flock -w 120 9 || fail "another deployment is running"

RELEASE=$(mktemp -d "$WEB_DIR/releases/$(date -u +%Y%m%dT%H%M%S%N)-XXXX")
trap 'rm -rf "$RELEASE"' ERR EXIT
cp -r --preserve=timestamps "$UPLOAD/." "$RELEASE"
[ "$(cat "$RELEASE/version.txt" 2> /dev/null)" = "$VERSION" ] || fail "the upload is not $VERSION"
for file in index.html style.css de/index.html en/index.html; do
  [ -s "$RELEASE/$file" ] || fail "$file is missing in the upload"
done
# Caddy runs as its own user and only needs to read
chmod -R u=rwX,go=rX "$RELEASE"

ln -sfn "$RELEASE" "$CURRENT.new"
mv -T "$CURRENT.new" "$CURRENT"
trap - ERR EXIT

find "$WEB_DIR/releases" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +$((KEEP + 1)) | while read -r old; do
  [ "$(readlink -f "$old")" = "$(readlink -f "$CURRENT")" ] || rm -rf "$old"
done
echo "$VERSION is published"
