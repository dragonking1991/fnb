#!/usr/bin/env bash
set -euo pipefail

log=$(mktemp)
trap 'rm -f "$log"' EXIT

for attempt in 1 2 3; do
  status=0
  flutter build apk --release --split-per-abi 2>&1 | tee "$log" || status=$?
  if (( status == 0 )); then
    exit 0
  fi

  if (( attempt == 3 )) ||
    ! grep -Eq 'Could not (GET|HEAD)|Could not get resource|Gradle threw an error while downloading artifacts' "$log" ||
    ! grep -Eiq 'Too Many Requests|status code (429|500|502|503|504)|timed out|Connection reset|Temporary failure in name resolution' "$log"; then
    exit "$status"
  fi

  delay=$((attempt * 30))
  echo "::warning::Transient Gradle download failure. Retrying in ${delay}s (attempt $((attempt + 1))/3)."
  sleep "$delay"
done
