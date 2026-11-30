#!/usr/bin/env bash
set -uo pipefail

input=$(cat)

# Вибір: варіант (а) — при stop_hook_active == true пропускаємо далі (exit 0).
# Компроміс: жорстке блокування (варіант б) може зациклити агента і спалити токени,
# якщо помилка типу виникла в чужому легасі-коді або в сторонніх @types, які агент
# не може змінити. Варіант (а) дає агенту одну гарантовану спробу полагодити свої
# помилки, а якщо проблема глуха — повертає контроль розробнику.
stop_hook_active=$(echo "$input" | jq -r '.stop_hook_active // false')
if [ "$stop_hook_active" = "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1

if ! output=$(pnpm typecheck 2>&1); then
  {
    echo "Typecheck failed. Fix the TypeScript errors below before finishing:"
    echo ""
    echo "$output"
  } >&2
  exit 2
fi

exit 0
