import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
const setup = resolve(import.meta.dirname, '../tools/setup.mjs')
function fixture(t) {
  const cwd = mkdtempSync(join(process.env.INTENTPANEL_TMP || tmpdir(), 'IntentPanel 测试-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 5 }))
  const path = join(cwd, '.agents/skills/intent-panel')
  const panel = join(path, 'scripts/panel.mjs')
  function run(args, input, failure = false) {
    const result = spawnSync(process.execPath, args, {
      cwd,
      encoding: 'utf8',
      input: JSON.stringify(input),
      windowsHide: true,
    })
    assert.equal(result.status, failure ? 1 : 0, result.stderr)
    return failure ? result.stderr : result.stdout.trim()
  }
  const install = (action = 'install', fail = false) =>
    run([setup, action, '--project', cwd], undefined, fail)
  install()
  const cli = (cmd, input, fail) => run([panel, ...cmd.split(' ')], input, fail)
  const service = async (cmd) =>
    (await promisify(execFile)(process.execPath, [panel, cmd], { cwd, windowsHide: true })).stdout.trim()
  return { cwd, path, panel, cli, install, service }
}
const add = { v: 0, op: 'add', text: '离线记录', reason: '通勤无网络', status: '已确认' }
test('install, simulated upgrade, uninstall and reinstall preserve data', (t) => {
  const { path, cli, install } = fixture(t)
  assert.match(install(), /Already installed/)
  cli('confirm', add)
  const data = cli('read')
  const file = join(path, '.intentpanel-install.json')
  const info = JSON.parse(readFileSync(file))
  // The first release had no Windows launcher in the managed skill directory.
  const launcher = join(path, 'Open.cmd')
  rmSync(launcher)
  delete info.files['Open.cmd']
  writeFileSync(file, JSON.stringify({ ...info, version: '0.1.0' }))
  install()
  assert.ok(existsSync(launcher))
  assert.match(install('check'), /Installed 0\.1\.1/)
  install('uninstall')
  assert.ok(!existsSync(path))
  assert.match(install('check', true), /Not installed/)
  install()
  assert.equal(cli('read'), data)
  const skill = join(path, 'SKILL.md')
  writeFileSync(skill, 'my edits')
  install('install', true)
  install('uninstall', true)
  assert.equal(readFileSync(skill, 'utf8'), 'my edits')
})
test('stale writes, export scope and execution gate', (t) => {
  const { cli } = fixture(t)
  cli('confirm', add)
  assert.match(cli('confirm', add, true), /冲突/)
  assert.match(cli('final 1', undefined, true), /尚未锁定/)
  cli('patch', { v: 1, op: 'add', text: '建议内容', status: 'AI 建议' })
  assert.match(cli('export all'), /建议内容/)
  assert.doesNotMatch(cli('export all'), /通勤/)
  assert.doesNotMatch(cli('export confirmed'), /建议内容/)
  assert.match(cli('export reasons'), /通勤/)
  cli('confirm', { v: 2, op: 'lock' })
  assert.match(cli('final 2', undefined, true), /版本已变化/)
  const doc = JSON.parse(cli('final 3'))
  assert.equal(doc.items.length, 1)
  assert.equal(doc.items[0].text, add.text)
  cli('confirm', { ...add, v: 3 }, true)
})
test('occupied port, session reuse, version checks and recovery', async (t) => {
  const { cwd, cli, panel, service } = fixture(t)
  cli('confirm', add)
  const db = new DatabaseSync(join(cwd, '.intent-panel/state.sqlite'))
  const { key } = db.prepare('SELECT key FROM config').get()
  db.close()
  const port = 32000 + (parseInt(key.slice(0, 4), 16) % 20000)
  const other = createServer((q, r) => {
    assert.ok(!q.headers['x-panel'])
    r.writeHead(404)
    r.end()
  })
  other.listen(port, '127.0.0.1')
  await once(other, 'listening')
  try {
    const url = new URL(await service('start'))
    assert.notEqual(+url.port, port)
    assert.equal(new URL(await service('start')).origin, url.origin)
    const headers = { 'X-Panel': key, origin: url.origin }
    const get = (extra = {}) => fetch(url.origin + '/state', { headers: { ...headers, ...extra } })
    assert.equal((await fetch(url.origin + '/state')).status, 403)
    assert.equal((await get({ origin: 'https://example.org' })).status, 403)
    assert.equal((await get({ 'If-None-Match': '"1"' })).status, 304)
    const edit = (v, op) =>
      fetch(url.origin + '/edit', { method: 'POST', headers, body: JSON.stringify({ v, op }) })
    assert.equal((await edit(0, 'undo')).status, 409)
    assert.equal((await edit(1, 'undo')).status, 200)
    assert.equal(JSON.parse(cli('read')).items.length, 0)
    assert.equal((await edit(2, 'redo')).status, 200)
    assert.equal((await (await get()).json()).items[0].reason, add.reason)
    await service('stop')
    const child = spawn(process.execPath, [panel, 'serve', url.port], { cwd, windowsHide: true })
    try {
      for (let i = 0; i < 50; i++) {
        if (
          await get().then(
            (r) => r.ok,
            () => false,
          )
        )
          break
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      assert.equal((await get()).status, 200)
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, 'exit')
        child.kill()
        await exited
      }
    }
    assert.equal(new URL(await service('start')).origin, url.origin)
    assert.equal((await (await get()).json()).v, 3)
  } finally {
    other.close()
    await service('stop')
  }
})
