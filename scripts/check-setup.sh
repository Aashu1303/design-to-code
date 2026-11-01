#!/usr/bin/env bash
set -u
ok=0
check() {
  local name=$1; shift
  if command -v "$name" >/dev/null 2>&1; then
    printf "OK       %-10s %s\n" "$name" "$("$@" 2>&1 | head -1)"
  else
    printf "MISSING  %s\n" "$name"; ok=1
  fi
}
check git    git --version
check node   node --version
check pnpm   pnpm --version
check gh     gh --version
check claude claude --version
check codex  codex --version
check hc     hc --version
check herdr-app echo installed
if command -v node >/dev/null 2>&1; then
  major=$(node -p 'process.versions.node.split(".")[0]')
  [ "$major" -ge 20 ] || { echo "WARN     node $major < 20"; ok=1; }
fi
git config user.name >/dev/null || { echo "WARN     git user.name not set"; ok=1; }
command -v gh >/dev/null 2>&1 && { gh auth status >/dev/null 2>&1 && echo "OK       gh auth" || { echo "WARN     gh not logged in"; ok=1; }; }
[ -n "${HC_TERMINAL_ID:-}" ] && echo "OK       inside Herdr terminal $HC_TERMINAL_ID" || { echo "WARN     not inside a Herdr terminal (HC_TERMINAL_ID unset)"; ok=1; }
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "WARN     ~/.local/bin not on PATH (hc lives there)"; ok=1;; esac
exit $ok
