#!/usr/bin/env bash
# Run only from the trusted base checkout; never import candidate code.
set -euo pipefail
git diff --cached --quiet
printf '%s' "$PATCH" | base64 -d | git apply --cached --binary
git diff --cached --name-only -z | python -c '
import json,sys
allowed=set(json.load(open("public/editor-source.json"))["hashes"]) | {"public/editor-source.json"}
paths=set(sys.stdin.buffer.read().decode().split("\0")[:-1])
if not paths or not paths <= allowed: sys.exit(1)'
git diff --cached --quiet --diff-filter=ACDRTUXB
git diff --cached --raw --no-abbrev | awk '$1 != ":100644" || $2 != "100644" {exit 1}'
