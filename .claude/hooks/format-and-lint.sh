#!/usr/bin/env bash
# PostToolUse (Write|Edit): formatea con Prettier y corrige con ESLint
# cualquier archivo creado o editado dentro de este proyecto.
set -u

project_dir="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
file="$(jq -r '.tool_input.file_path // .tool_response.filePath // empty')"

# Solo archivos existentes dentro del proyecto.
[ -n "$file" ] && [ -f "$file" ] || exit 0
case "$file" in
  "$project_dir"/*) ;;
  *) exit 0 ;;
esac

cd "$project_dir" || exit 0

# Prettier: cualquier tipo soportado (tsx, ts, js, md, css, json...); ignora el resto.
npx --no-install prettier --write --ignore-unknown --log-level warn "$file" >/dev/null 2>&1

# ESLint: solo archivos JS/TS.
case "$file" in
  *.js | *.jsx | *.ts | *.tsx | *.mjs | *.cjs)
    if ! output="$(npx --no-install eslint --fix --no-warn-ignored "$file" 2>&1)"; then
      echo "ESLint encontró problemas que no pudo corregir en $file:" >&2
      echo "$output" >&2
      exit 2
    fi
    ;;
esac

exit 0
