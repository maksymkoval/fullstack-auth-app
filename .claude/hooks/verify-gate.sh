#!/usr/bin/env bash
# Stop hook: the agent can't finish while the repo has type errors or
# unformatted files. It checks the repo's state, not a specific tool call,
# so it also catches files written via Bash (sed, printf >>, heredoc) that
# the Edit|Write-only PostToolUse hook never sees.
set -uo pipefail

input=$(cat)

# Вибір: варіант (а) — при stop_hook_active == true пропускаємо далі (exit 0).
# Компроміс: жорстке блокування (варіант б) може зациклити агента і спалити токени,
# якщо помилка типу виникла в чужому легасі-коді або в сторонніх @types, які агент
# не може змінити. Варіант (а) дає агенту одну гарантовану спробу полагодити свої
# помилки, а якщо проблема глуха — повертає контроль розробнику.
# Без jq поле читається як порожнє, і запобіжник не спрацює (жорсткі ворота).
stop_hook_active=$(echo "$input" | jq -r '.stop_hook_active // false')
if [ "$stop_hook_active" = "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1

report=""

# --continue: turbo checks every package instead of stopping at the first failure,
# so the agent sees all errors in one pass.
if ! output=$(pnpm typecheck --continue 2>&1); then
  # Keep only tsc error lines; fall back to the tail if the failure isn't a tsc error.
  errors=$(grep 'error TS' <<<"$output" || tail -n 30 <<<"$output")
  report+="TypeScript errors:"$'\n'"$errors"$'\n\n'
fi

if ! output=$(pnpm format:check 2>&1); then
  files=$(grep '^\[warn\]' <<<"$output" | grep -v 'Code style issues' | sed 's/^\[warn\] //')
  report+="Unformatted files (fix with: pnpm exec prettier --write <file>):"$'\n'"$files"$'\n'
fi

if [ -n "$report" ]; then
  {
    echo "Verification failed. Fix these before finishing:"
    echo ""
    echo "$report"
  } >&2
  exit 2
fi

exit 0
