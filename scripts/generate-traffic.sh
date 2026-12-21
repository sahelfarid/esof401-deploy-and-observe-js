#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:8000}"
ROUNDS="${1:-30}"

echo "Generating ${ROUNDS} rounds of traffic against ${BASE_URL}..."

for i in $(seq 1 "${ROUNDS}"); do
  curl -s -o /dev/null -w "GET /health -> %{http_code}\n" "${BASE_URL}/health"
  curl -s -o /dev/null -w "GET /items  -> %{http_code}\n" "${BASE_URL}/items"
  curl -s -o /dev/null -w "GET /items/1 -> %{http_code}\n" "${BASE_URL}/items/1"

  if (( i % 5 == 0 )); then
    curl -s -o /dev/null -w "POST /items -> %{http_code}\n" \
      -X POST -H "Content-Type: application/json" \
      -d "{\"name\":\"Traffic Item ${i}\",\"category\":\"demo\"}" \
      "${BASE_URL}/items"
  fi

  if (( i % 4 == 0 )); then
    curl -s -o /dev/null -w "GET /error  -> %{http_code}\n" "${BASE_URL}/error"
  fi

  sleep 0.4
done

echo "Traffic generation complete."
