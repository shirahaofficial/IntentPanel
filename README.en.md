# IntentPanel

[简体中文](README.md) · [Download for Windows · v0.1.0](https://github.com/shirahaofficial/IntentPanel/releases/download/v0.1.0/IntentPanel-v0.1.0.zip) · [MIT](LICENSE)

Keep a live requirements list beside your Codex chat. Say “Move the weekly summary to Friday afternoon and add category filters.” Read the changes in place, edit a line or undo a decision.

![Green additions and blue inline edits](docs/changes.jpg)

Alternatively, install Node.js and paste this into Codex. Choose one installation method and use it for updates and removal.

~~~text
Use $skill-installer to install intent-panel from https://github.com/shirahaofficial/IntentPanel/tree/main/intent-panel and tell me how to open it.
~~~

## Start on Windows

1. Install Codex and [Node.js LTS](https://nodejs.org/) with built-in SQLite (22.13 or newer). No npm dependencies or separate API key.
2. Extract the entire release ZIP and double-click **Install.cmd**. Open your project folder in Codex and start a new chat.
3. Type `$` to find `intent-panel`, or paste this prompt.

```text
$intent-panel Open the requirements panel. Help me plan an expense tracker without sign-in. Stay in discussion mode.
```

IntentPanel is an Agent Skill. Launch it from chat. Restart Codex if the skill is missing. The agent tries to open the panel on the right. If unavailable, follow the local link in chat. The current panel UI is in Chinese.

## Try a change

- Keep chatting. The agent records clear decisions during the turn. Resume in a new chat in the same project root with `$intent-panel Continue refining requirements`. Other chats are not monitored.
- Save a rough idea in 模糊需求 with 记下 for the next conversation turn. Use **＋** beside a group, or click any line to edit in place. Reasons are optional and searchable.
- Click 新增 (added) or 修改 (edited) to jump between changes. Use the arrows to undo and redo, or 历史 to restore a revision. Review newer edits before retrying stale writes.
- Resolve pending items and review warnings. Click **确认需求** to lock, then tell Codex **Implement the locked requirements**. Only confirmed items are in scope. Click 重新讨论 to reopen.
- 导出 saves a Markdown snapshot of all items, confirmed items only, or all items with reasons. Search filters do not affect exports. Review before sharing.

| Requirements | Cross-category warning |
| --- | --- |
| ![List](docs/panel.jpg) | ![Local-only storage vs online backup](docs/conflict.jpg) |

## Maintenance

Save edits and ask Codex to stop the project's IntentPanel service. Run **Install.cmd** from a newer release to update or **Uninstall.cmd** to remove the skill. Project history stays intact. The installer refuses unmanaged, linked or locally modified installations. Preserve your edits and move the old skill aside before retrying.

Run these commands from the extracted directory. The default target is `~/.agents/skills/intent-panel`. For a project-only installation append `--project "/absolute/project/path"` to each command. Avoid duplicate installations.

```sh
node tools/setup.mjs install
node tools/setup.mjs check
node tools/setup.mjs uninstall
```

## Privacy and limitations

- The service binds to 127.0.0.1 and tries alternative ports when busy. Ask Codex to reopen a disconnected panel. Stop the service before backing up the entire project-local `.intent-panel/` folder. Remove it manually only if you intend to erase the data.
- Keep the URL, SQLite database, history and private screenshots confidential. The database includes access credentials. No built-in cloud sync or telemetry. Content read by the agent enters your model context. Use trusted projects only.
- Automatic capture depends on agent judgment. Conflict checks cover common phrases only. Review before execution. Locking does not send a chat message or start a session. Token use varies.
- Tested on Windows with Node.js 26.15.0 and the Codex in-app browser. Other platforms, clients and minimum versions remain unverified.

Run `node --test tests/release.test.mjs` from the repository root. Report issues with OS, Node version and redacted steps. See the [changelog](CHANGELOG.md).
