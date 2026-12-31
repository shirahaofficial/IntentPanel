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
const version = '0.1.0'
const [action = 'install', scope, project, ...extra] = process.argv.slice(2)
const stat = (p) => lstatSync(p, { throwIfNoEntry: false })
function ensure(test, msg) {
  if (!test) throw Error(msg)
}
function fingerprint(dir) {
  const result = {}
  for (const name of files) {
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
  const expected = new Set([...files, receipt, 'agents', 'scripts', 'assets'])
  for (const item of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(item.parentPath, item.name)
      .slice(dir.length + 1)
      .replaceAll('\\', '/')
    ensure(expected.delete(path) && !item.isSymbolicLink(), refuse)
  }
  ensure(!expected.size, refuse)
  const info = JSON.parse(readFileSync(join(dir, receipt), 'utf8'))
  ensure(
    info.name === 'intent-panel' && JSON.stringify(info.files) === JSON.stringify(fingerprint(dir)),
    refuse,
  )
  return info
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
    console.log(
      'Node ' +
        process.version +
        ' / SQLite OK. ' +
        (info ? 'Installed ' + info.version : 'Not installed') +
        ' ' +
        target,
    )
    return
  }
  if (info && info.version === version && JSON.stringify(info.files) === JSON.stringify(hashes)) {
    console.log('已是当前版本 / Already installed: ' + target)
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
  console.log('请在 Codex 项目聊天框输入 / Type in Codex: $intent-panel 打开需求面板')
}
setup().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
