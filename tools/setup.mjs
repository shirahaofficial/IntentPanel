import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { resolve, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  readdirSync,
  realpathSync,
} from 'node:fs'
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const source = join(root, 'intent-panel')
const files = [
  'SKILL.md',
  'agents/openai.yaml',
  'scripts/context.mjs',
  'scripts/panel.mjs',
  'scripts/markdown.mjs',
  'assets/index.html',
]
const receipt = '.intentpanel-install.json'
const legacy = [...files]
files.push('Open.cmd')
const version = '0.1.1'
const [action = 'install', scope, project, ...extra] = process.argv.slice(2)
const stat = (p) => lstatSync(p, { throwIfNoEntry: false })
function ensure(test, msg) {
  if (!test) throw Error(msg)
}
function fingerprint(dir, names = files) {
  const result = {}
  for (const name of names) {
    const p = join(dir, name)
    ensure(stat(p)?.isFile(), '缺少文件 / Missing file: ' + name)
    result[name] = createHash('sha256').update(readFileSync(p)).digest('hex')
  }
  return result
}
function verify(dir) {
  const refuse =
    '保留已有目录，发现自定义文件或非本安装器创建的版本。Existing or modified files preserved: ' + dir
  ensure(stat(dir)?.isDirectory() && stat(join(dir, receipt))?.isFile(), refuse)
  const info = JSON.parse(readFileSync(join(dir, receipt), 'utf8'))
  const names = info.version === '0.1.0' && !Object.hasOwn(info.files, 'Open.cmd') ? legacy : files
  const expected = new Set([...names, receipt, 'agents', 'scripts', 'assets'])
  for (const item of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(item.parentPath, item.name)
      .slice(dir.length + 1)
      .replaceAll('\\', '/')
    ensure(expected.delete(path) && !item.isSymbolicLink(), refuse)
  }
  ensure(!expected.size, refuse)
  ensure(
    info.name === 'intent-panel' &&
      JSON.stringify(info.files) === JSON.stringify(fingerprint(dir, names)),
    refuse,
  )
  return info
}
function shortcut(target) {
  if (project || process.platform !== 'win32' || process.env.INTENTPANEL_TEST) return
  try {
    execFileSync(
      join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        readFileSync(join(root, 'tools/shortcut.ps1'), 'utf8'),
      ],
      {
        env: { ...process.env, IP_TARGET: join(target, 'Open.cmd'), IP_ACTION: action },
        windowsHide: true,
        stdio: 'pipe',
      },
    )
    if (action !== 'uninstall')
      console.log('Windows 开始菜单 · 搜索 IntentPanel / Search Start for IntentPanel')
  } catch {
    console.warn(
      action === 'uninstall'
        ? '请检查开始菜单是否有残留快捷方式。'
        : '开始菜单入口不可用，可双击解压目录中的 Open.cmd。Use Open.cmd instead.',
    )
  }
}
function ready(target) {
  const info = verify(target)
  const result = execFileSync(process.execPath, [join(target, 'scripts/panel.mjs'), '--version'], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim()
  ensure(result === 'IntentPanel ' + info.version, '版本不一致，请重新安装 / Version mismatch')
  console.log('已验证安装文件 / Installed ' + info.version + ' · ' + target)
  shortcut(target)
  console.log(
    '在 Codex 项目新聊天中说「打开需求面板」。未识别时输入 $intent-panel 打开需求面板，或重启 Codex。',
  )
  console.log('In Codex, type $intent-panel Open the requirements panel. Restart Codex if missing.')
  console.log(
    '独立打开 · 双击 Open.cmd，选择同一个项目文件夹 / Open.cmd opens a project in your browser.',
  )
}
async function setup() {
  ensure(
    ['install', 'uninstall', 'check'].includes(action) &&
      (!scope || (scope === '--project' && project)) &&
      !extra.length,
    'node tools/setup.mjs install|uninstall|check [--project PATH]',
  )
  const base = realpathSync(project ? resolve(project) : homedir())
  const parent = join(base, '.agents', 'skills'),
    target = join(parent, 'intent-panel')
  for (const p of [join(base, '.agents'), parent])
    ensure(!stat(p) || stat(p).isDirectory(), '不处理链接目录 / Linked parent: ' + p)
  const info = stat(target) ? verify(target) : null
  if (action === 'uninstall') {
    if (info) rmSync(target, { recursive: true })
    shortcut(target)
    console.log('已卸载，项目数据保留。Uninstalled. Project data preserved.')
    return
  }
  const [major, minor] = process.versions.node.split('.').map(Number)
  ensure(
    major > 22 || (major === 22 && minor >= 13),
    '请安装支持 SQLite 的 Node.js LTS / Install Node.js LTS: https://nodejs.org/',
  )
  const { DatabaseSync } = await import('node:sqlite')
  new DatabaseSync(':memory:').close()
  const hashes = fingerprint(source)
  if (action === 'check') {
    console.log('Node ' + process.version + ' / SQLite OK')
    ensure(info, '本安装器未找到安装记录。请双击 Install.cmd 安装 / Not installed by this installer.')
    ready(target)
    return
  }
  if (info && info.version === version && JSON.stringify(info.files) === JSON.stringify(hashes)) {
    console.log('已是当前版本 / Already installed: ' + target)
    ready(target)
    return
  }
  mkdirSync(parent, { recursive: true })
  const temp = join(parent, '.staging-' + randomUUID()),
    previous = join(parent, '.upgrade-' + randomUUID())
  mkdirSync(temp)
  try {
    for (const name of files) {
      const p = join(temp, name)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, readFileSync(join(source, name)), { flag: 'wx' })
    }
    writeFileSync(join(temp, receipt), JSON.stringify({ name: 'intent-panel', version, files: hashes }))
    verify(temp)
    if (info) {
      verify(target)
      renameSync(target, previous)
    }
    try {
      renameSync(temp, target)
    } catch (e) {
      if (info) renameSync(previous, target)
      throw e
    }
    if (info) {
      verify(previous)
      rmSync(previous, { recursive: true })
    }
  } finally {
    if (stat(temp)?.isDirectory()) rmSync(temp, { recursive: true })
  }
  console.log('IntentPanel ' + version + ' 安装成功 / Installed: ' + target)
  ready(target)
}
setup().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
