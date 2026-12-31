# IntentPanel

[English](README.en.md) · [下载 Windows 安装包 · v0.1.0](https://github.com/shirahaofficial/IntentPanel/releases/download/v0.1.0/IntentPanel-v0.1.0.zip) · [MIT](LICENSE)

边和 Codex 聊，边在旁边看它记住了什么。直接说「把每周一上午改成周五下午，再加一个分类筛选」，就能在原文里看到改动。点错了可以撤销。

![绿色为新增，蓝色为修改，删除的文字带删除线](docs/changes.jpg)

也可以在 Codex 聊天框粘贴下面这句话安装。需先安装 Node.js。两种安装方式任选其一，后续更新和卸载请沿用原安装方式。

~~~text
请用 $skill-installer 安装 https://github.com/shirahaofficial/IntentPanel/tree/main/intent-panel 中的 intent-panel，然后告诉我怎么打开。
~~~

## Windows 快速开始

1. 电脑上需要 Codex 和 [Node.js 长期支持版](https://nodejs.org/)，最低 22.13，须包含 `node:sqlite`。无需 npm 安装依赖，也无需单独的 API Key。
2. 完整解压 [IntentPanel-v0.1.0.zip](https://github.com/shirahaofficial/IntentPanel/releases/download/v0.1.0/IntentPanel-v0.1.0.zip)，双击 **Install.cmd**。看到安装成功后，在 Codex 打开你的项目文件夹，新建聊天。
3. 在聊天框输入下面这句话。也可以输入 `$` 搜索 `intent-panel`。

```text
$intent-panel 打开需求面板。我想做一个不用登录的记账工具，先整理需求。
```

这是一个 Agent Skill。安装后从聊天调用，没有独立桌面图标。如果没找到，完全退出再打开 Codex。面板优先在客户端右侧打开，客户端不支持时点击聊天里的本机链接。当前面板使用中文。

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
