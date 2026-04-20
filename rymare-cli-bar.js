#!/usr/bin/env node
// rymare-cli-bar — Claude Code statusline
// Shows: model | current task | directory | context usage bar
//
// Install:
//   1. Copy this file to ~/.claude/hooks/rymare-cli-bar.js
//   2. chmod +x ~/.claude/hooks/rymare-cli-bar.js
//   3. Add to ~/.claude/settings.json:
//        "statusLine": {
//          "type": "command",
//          "command": "node \"$HOME/.claude/hooks/rymare-cli-bar.js\""
//        }

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execSync } = require('child_process');

// Walk up from startDir to find .git (dir or file for worktrees/submodules).
function findGitDir(startDir) {
  let dir = path.resolve(startDir);
  while (true) {
    const gitPath = path.join(dir, '.git');
    try {
      const stat = fs.statSync(gitPath);
      if (stat.isDirectory()) return gitPath;
      const contents = fs.readFileSync(gitPath, 'utf8').trim();
      const m = contents.match(/^gitdir:\s*(.+)$/);
      if (m) return path.isAbsolute(m[1]) ? m[1] : path.resolve(dir, m[1]);
      return null;
    } catch (e) {}
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function readBranch(gitDir) {
  try {
    const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    const m = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    if (m) return { name: m[1], detached: false };
    return { name: head.slice(0, 7), detached: true };
  } catch (e) {
    return null;
  }
}

// Cache dirty status for 2s to keep statusline renders cheap.
// Claude Code re-renders frequently; uncached `git status` on a big repo
// can take 100ms+ and make the UI feel laggy.
function getDirty(workDir) {
  const key = crypto.createHash('md5').update(workDir).digest('hex').slice(0, 12);
  const cachePath = path.join(os.tmpdir(), `rymare-git-${key}.json`);
  const now = Date.now();
  const TTL_MS = 2000;

  try {
    const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (now - cache.timestamp < TTL_MS) return cache.dirty;
  } catch (e) {}

  try {
    const out = execSync('git status --porcelain', {
      cwd: workDir,
      timeout: 500,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const dirty = out.trim().length > 0;
    try { fs.writeFileSync(cachePath, JSON.stringify({ dirty, timestamp: now })); } catch (e) {}
    return dirty;
  } catch (e) {
    return null;
  }
}

let input = '';
const stdinTimeout = setTimeout(() => process.exit(0), 3000);
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  clearTimeout(stdinTimeout);
  try {
    const data = JSON.parse(input);
    const model = data.model?.display_name || 'Claude';
    const dir = data.workspace?.current_dir || process.cwd();
    const session = data.session_id || '';
    const remaining = data.context_window?.remaining_percentage;

    // Context window display (shows USED percentage scaled to usable context)
    // Claude Code reserves ~16.5% for autocompact buffer, so usable context
    // is 83.5% of the total window. We normalize to show 100% at that point.
    const AUTO_COMPACT_BUFFER_PCT = 16.5;
    let ctx = '';
    if (remaining != null) {
      const usableRemaining = Math.max(0, ((remaining - AUTO_COMPACT_BUFFER_PCT) / (100 - AUTO_COMPACT_BUFFER_PCT)) * 100);
      const used = Math.max(0, Math.min(100, Math.round(100 - usableRemaining)));

      // 10-segment progress bar
      const filled = Math.floor(used / 10);
      const bar = '█'.repeat(filled) + '░'.repeat(10 - filled);

      // Color thresholds
      if (used < 50) {
        ctx = ` \x1b[32m${bar} ${used}%\x1b[0m`;
      } else if (used < 65) {
        ctx = ` \x1b[33m${bar} ${used}%\x1b[0m`;
      } else if (used < 80) {
        ctx = ` \x1b[38;5;208m${bar} ${used}%\x1b[0m`;
      } else {
        ctx = ` \x1b[5;31m💀 ${bar} ${used}%\x1b[0m`;
      }
    }

    // Current task from Claude Code's todos directory
    let task = '';
    const homeDir = os.homedir();
    const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(homeDir, '.claude');
    const todosDir = path.join(claudeDir, 'todos');
    if (session && fs.existsSync(todosDir)) {
      try {
        const files = fs.readdirSync(todosDir)
          .filter(f => f.startsWith(session) && f.includes('-agent-') && f.endsWith('.json'))
          .map(f => ({ name: f, mtime: fs.statSync(path.join(todosDir, f)).mtime }))
          .sort((a, b) => b.mtime - a.mtime);

        if (files.length > 0) {
          try {
            const todos = JSON.parse(fs.readFileSync(path.join(todosDir, files[0].name), 'utf8'));
            const inProgress = todos.find(t => t.status === 'in_progress');
            if (inProgress) task = inProgress.activeForm || '';
          } catch (e) {}
        }
      } catch (e) {}
    }

    let git = '';
    const gitDir = findGitDir(dir);
    if (gitDir) {
      const branch = readBranch(gitDir);
      if (branch) {
        if (branch.detached) {
          git = ` \x1b[2m(@${branch.name})\x1b[0m`;
        } else {
          const dirty = getDirty(dir);
          if (dirty === true) {
            git = ` \x1b[33m(${branch.name}●)\x1b[0m`;
          } else {
            git = ` \x1b[32m(${branch.name})\x1b[0m`;
          }
        }
      }
    }

    const dirname = path.basename(dir);
    const host = (os.hostname() || '').split('.')[0];
    const hostPrefix = host ? `\x1b[1;95m${host}\x1b[0m │ ` : '';
    if (task) {
      process.stdout.write(`${hostPrefix}\x1b[2m${model}\x1b[0m │ \x1b[1m${task}\x1b[0m │ \x1b[2m${dirname}\x1b[0m${git}${ctx}`);
    } else {
      process.stdout.write(`${hostPrefix}\x1b[2m${model}\x1b[0m │ \x1b[2m${dirname}\x1b[0m${git}${ctx}`);
    }
  } catch (e) {
    // Silent fail - don't break statusline on parse errors
  }
});
