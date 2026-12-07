#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

trap 'kill 0' INT TERM EXIT

uv run --directory backend pyforge-backend &
pnpm --dir frontend dev &

wait
