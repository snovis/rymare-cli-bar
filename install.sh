#!/usr/bin/env bash
# rymare-cli-bar installer
# Copies the statusline script into ~/.claude/hooks and wires up settings.json.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
HOOKS_DIR="$CLAUDE_DIR/hooks"
SETTINGS="$CLAUDE_DIR/settings.json"
SCRIPT_NAME="rymare-cli-bar.js"
SRC="$SCRIPT_DIR/$SCRIPT_NAME"
DST="$HOOKS_DIR/$SCRIPT_NAME"

if [ ! -f "$SRC" ]; then
  echo "error: $SRC not found" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "error: node is required but not installed" >&2
  exit 1
fi

mkdir -p "$HOOKS_DIR"
cp "$SRC" "$DST"
chmod +x "$DST"
echo "installed script → $DST"

# Patch settings.json via Node for safe JSON edit.
node - "$SETTINGS" "$DST" <<'NODE'
const fs = require('fs');
const [,, settingsPath, scriptPath] = process.argv;

let settings = {};
if (fs.existsSync(settingsPath)) {
  try {
    settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  } catch (e) {
    console.error(`error: could not parse ${settingsPath}: ${e.message}`);
    console.error('refusing to overwrite — fix the file and rerun');
    process.exit(1);
  }
}

const existing = settings.statusLine?.command || '';
if (existing && !existing.includes('rymare-cli-bar')) {
  console.error(`warning: settings.json already has a statusLine command:`);
  console.error(`  ${existing}`);
  console.error('backing it up to settings.json.statusLine.backup before overwriting');
  settings.statusLine_backup = settings.statusLine;
}

settings.statusLine = {
  type: 'command',
  command: `node "${scriptPath}"`,
};

fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
console.log(`patched settings → ${settingsPath}`);
NODE

echo ""
echo "done. restart Claude Code to see the statusline."
