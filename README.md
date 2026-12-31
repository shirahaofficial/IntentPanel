# IntentPanel

[English](README.en.md) · [下载 Windows 安装包 · v0.1.1](https://github.com/shirahaofficial/IntentPanel/releases/download/v0.1.1/IntentPanel-v0.1.1.zip) · [MIT](LICENSE)

边和 Codex 聊，边在旁边看它记住了什么。直接说「把每周一上午改成周五下午，再加一个分类筛选」，就能在原文里看到改动。点错了可以撤销。

![绿色为新增，蓝色为修改，删除的文字带删除线](docs/changes.jpg)

## Windows 安装与打开

1. 准备 [Node.js 长期支持版](https://nodejs.org/)（22.13 或更新版本，带内置 SQLite）。无需另外安装 npm 包或申请 API Key。
2. [下载 v0.1.1 安装包](https://github.com/shirahaofficial/IntentPanel/releases/download/v0.1.1/IntentPanel-v0.1.1.zip)，完整解压，双击 **Install.cmd**。默认给当前 Windows 用户安装，项目之间的需求各自保存。
3. 选择一种打开方式。

| 想做什么 | 从哪里打开 |
| --- | --- |
| 边聊边整理 | 在 Codex 打开项目，新建聊天，输入「打开需求面板」。 |
| 自己看或改需求 | 按 **Win**，搜索 **IntentPanel**，选择和 Codex 相同的项目根文件夹。 |
| 开始菜单找不到 | 双击解压目录的 **Open.cmd**，也可把项目文件夹拖到它上面。 |

独立入口用默认浏览器，不消耗模型调用。选错文件夹会出现另一份清单。切回 Codex 时，在同一个项目继续聊天，即可读取已保存的修改。客户端支持时，Agent 可以把面板打开在右侧，否则使用本机链接。

**没有自动打开？** 在聊天里直接粘贴下面一行，即使输入 `$` 没出现菜单也可以试。仍未识别就重启 Codex，双击 **Check.cmd** 检查本安装器的安装文件和环境。检查成功不代表客户端已刷新。

```text
$intent-panel 打开需求面板，帮我整理项目需求。
```

<details>
<summary>只安装 Skill，不用 Windows 开始菜单</summary>

装好 Node.js 后，可将这句话发给 Codex。与上面的安装方式任选其一。更新、卸载请沿用原安装方式。

```text
请用 $skill-installer 安装 https://github.com/shirahaofficial/IntentPanel/tree/main/intent-panel 中的 intent-panel。
```

</details>

## 试着改一次需求

- 继续聊天。明确要求会在本轮记入，提问和建议不会自动成为决定。换会话后，在同一个项目根目录输入 `$intent-panel 继续整理需求`。Skill 不会监听其他聊天。
- 随手记进「模糊需求」，点「记下」。下次聊天时由 Agent 整理。点分类旁的 **＋** 新增，点原文就地改字，可填写决策原因。搜索也会匹配原因。
- 点顶部「新增」或「修改」定位变化。用左右箭头撤销和重做，或从「历史」恢复版本。两边同时修改时先核对新版本，再保存。
- 处理待确认项、核对冲突，点 **确认需求** 锁定，然后在聊天里说 **按锁定的需求开始执行**。只有已确认条目进入执行范围。想继续修改，点「重新讨论」。
- 「导出」可选完整需求、仅已确认或完整需求与决策原因。搜索不会缩小导出范围。分享前检查内容。Markdown 是快照，不会带上撤销历史。

| 需求清单 | 跨分类核对 |
| --- | --- |
| ![示例清单](docs/panel.jpg) | ![提醒核对本地保存和上传备份](docs/conflict.jpg) |

## 更新与卸载

先保存编辑，告诉 Codex「关闭本项目的 IntentPanel 服务」。解压新版并重新双击 **Install.cmd** 即可升级。双击 **Uninstall.cmd** 卸载，项目需求和历史保留。安装程序遇到手动安装、链接目录或修改过的文件会停止。先核对并另存自己的改动，再移走旧 Skill 目录。

在解压目录也可以用命令行。默认安装在用户目录的 `.agents/skills/intent-panel`。只安装到单个项目时，给每个命令追加 `--project "项目根目录的完整路径"`，避免同时安装两份。

```sh
node tools/setup.mjs install
node tools/setup.mjs check
node tools/setup.mjs uninstall
```

## 数据与限制

- 项目根目录的 `.intent-panel/` 保存 SQLite 数据、历史和访问凭据。本机服务只监听 127.0.0.1，端口占用时自动尝试其他端口。面板断线时让 Codex 重新打开。备份前停止服务，复制整个数据目录。要彻底清除数据，确认无需恢复后自行移除该目录。
- 不要分享面板地址、数据库或含私密需求的截图。IntentPanel 没有云端同步和遥测。Agent 读取的内容仍会进入你使用的模型上下文。只在可信项目中使用。
- 自动记录依赖 Agent 对对话的判断，冲突提醒只覆盖部分常见表达。执行前请核对。锁定不会自动发消息或创建会话。实际 Token 用量随模型和上下文变化。
- 已在 Windows、Node.js 26.15.0 和 Codex 内置浏览器测试。其他平台、客户端及最低版本组合未逐一验证。

开发者在仓库根目录运行 `node --test tests/release.test.mjs`。反馈问题时请提供系统、Node 版本和脱敏复现步骤。见[更新记录](CHANGELOG.md)。
