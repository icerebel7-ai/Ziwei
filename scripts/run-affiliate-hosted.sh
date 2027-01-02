#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $# == 3 && -t 0 && ! -e "$3" && ! -e "$3.session" && ! -L "$3" ]] || exit 2
attempt=$1
credentials=$2
journal=$3
recover_access() {
  if [[ -f "$journal" && ! -f "$journal.session" ]]; then
    node scripts/affiliate-hosted.mjs recover "$attempt" "$credentials" "$journal" || {
      echo 'Recovery incomplete. Stop and inspect synthetic permissions.' >&2
      exit 1
    }
  fi
}
trap recover_access EXIT
trap 'exit 130' INT TERM HUP
node scripts/affiliate-hosted.mjs run "$attempt" "$credentials" "$journal"
