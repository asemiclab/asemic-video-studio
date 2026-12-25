#!/bin/sh
set -eu
command -v node >/dev/null 2>&1 || { echo "Install Node.js 24.2+ first. See README.md" >&2; exit 1; }
exec node "$(dirname "$0")/install.mjs" --setup "$@"
