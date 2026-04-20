# rymare-cli-bar

A tiny, zero-dependency statusline for [Claude Code](https://claude.com/claude-code). Shows the model, current in-progress task, working directory, and a color-coded context-usage bar that warns before auto-compact kicks in.

```
mac-mini │ Opus 4.7 (1M context) │ Refactoring auth middleware │ myproject (main●) █████░░░░░ 48%
```

## What it shows

- **Hostname** — bold bright magenta, leftmost. The `.local`/domain suffix is stripped. Handy when you run many SSH sessions to different boxes and want to know at a glance which one you're in.
- **Model** — dimmed
- **Current task** — bold, pulled from Claude Code's in-progress todo (only shown when there is one)
- **Directory** — basename of `cwd`
- **Git branch** — in parens after the directory, when inside a git repo. Green when clean, yellow with a `●` when dirty, dim `@<sha>` when detached HEAD. Branch is read directly from `.git/HEAD` (no shell-out); dirty state comes from `git status --porcelain` cached for 2 seconds to keep renders cheap on large repos.
- **Context bar** — 10-segment bar scaled to *usable* context (compensates for Claude Code's ~16.5% auto-compact reserve so 100% means "compact imminent")
  - Green `<50%`
  - Yellow `<65%`
  - Orange `<80%`
  - Blinking red skull `≥80%`

## Install

```bash
git clone https://github.com/YOUR_USER/rymare-cli-bar.git
cd rymare-cli-bar
./install.sh
```

The installer:
1. Copies `rymare-cli-bar.js` to `$HOME/.claude/hooks/` (respects `$CLAUDE_CONFIG_DIR`)
2. Patches `settings.json` to register it as the `statusLine` command
3. Backs up any existing `statusLine` entry to `statusLine_backup`

Restart Claude Code to see it.

## Manual install

If you prefer to wire it up yourself:

```bash
mkdir -p ~/.claude/hooks
cp rymare-cli-bar.js ~/.claude/hooks/
chmod +x ~/.claude/hooks/rymare-cli-bar.js
```

Then add to `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"$HOME/.claude/hooks/rymare-cli-bar.js\""
  }
}
```

## Requirements

- Node.js (any recent version — uses only built-in modules: `fs`, `path`, `os`)
- Claude Code

## Uninstall

```bash
rm ~/.claude/hooks/rymare-cli-bar.js
```

Then remove the `statusLine` entry from `~/.claude/settings.json` (or restore `statusLine_backup` if the installer left one).

## Credits

The context-bar rendering and auto-compact normalization logic originated in [obra/superpowers](https://github.com/obra/superpowers) / the `get-shit-done` plugin's statusline. This project extracts that core into a standalone, dependency-free tool for users who want the bar without the rest of the workflow.

## License

MIT
