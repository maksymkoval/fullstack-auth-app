#!/usr/bin/env bash
set -uo pipefail

input=$(cat)

file_path=$(echo "$input" | jq -r '.tool_input.file_path // empty')

# Якщо шлях не передано або файл не існує на диску — нічого не робимо
if [ -z "$file_path" ] || [ ! -f "$file_path" ]; then
  exit 0
fi

project_dir="${CLAUDE_PROJECT_DIR:-$PWD}"

# Файли поза репо (скіли в ~/.claude, scratchpad) не підпадають під prettier-конфіг проєкту
case "$file_path" in
  "$project_dir"/*) ;;
  *) exit 0 ;;
esac

# Перевіряємо лише ті розширення, які зазвичай форматує Prettier
case "$file_path" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.json|*.css|*.scss|*.md|*.yaml|*.yml)
    ;;
  *)
    exit 0
    ;;
esac

cd "$project_dir" || exit 1

if ! output=$(pnpm exec prettier --check "$file_path" 2>&1); then
  {
    echo "Formatting check failed for $file_path. Run prettier or fix formatting:"
    echo ""
    echo "$output"
  } >&2
  exit 2
fi

exit 0
