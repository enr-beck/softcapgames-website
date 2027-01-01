#!/usr/bin/env bash
# One line for the summary of the run: what an upload sent. Called by .github/workflows/ci.yml:
#
#   upload-summary.sh <seconds> < <output of rsync --stats>
set -euo pipefail

awk -F': ' -v seconds="${1:?usage: upload-summary.sh <seconds>}" '
  function number(text) { sub(/ .*/, "", text); gsub(/[^0-9]/, "", text); return text + 0 }
  /^Number of files: /                     { all = $0; sub(/.*reg: /, "", all); sub(/[,)] ?[a-z].*|\)$/, "", all); all = number(all) }
  /^Number of regular files transferred: / { sent = number($2); found = 1 }
  /^Number of deleted files: /             { deleted = number($2) }
  /^Total bytes sent: /                    { bytes = number($2) }
  END {
    if (!found) { print "upload-summary.sh: no statistics of rsync" > "/dev/stderr"; exit 1 }
    size = bytes < 1e6 ? sprintf("%.0f KB", bytes / 1e3) : sprintf("%.1f MB", bytes / 1e6)
    printf "Uploaded: %d of %d files, %d deleted, %s in %d s\n", sent, all, deleted, size, seconds
  }'
