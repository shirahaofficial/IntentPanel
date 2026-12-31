import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync, writeFileSync, lstatSync, realpathSync } from 'node:fs'
import { randomBytes, randomUUID, createHmac } from 'node:crypto'
import { markdown } from './markdown.mjs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { context, issues, inbox } from './context.mjs'
const [cmd, ...args] = process.argv.slice(2)
process.on('uncaughtException', (error) => {
  console.error('IntentPanel: ' + error.message)
  process.exit(1)
})
const version = '0.1.1'
if (cmd === '--version') {
  console.log('IntentPanel ' + version)
  process.exit(0)
}
if (
  ![
    'start',
    'serve',
    'stop',
    'context',
    'summary',
    'page',
    'read',
    'patch',
    'confirm',
    'final',
    'export',
  ].includes(cmd)
) {
  console.error(
    'IntentPanel: start | stop | context | read | summary | page | patch | confirm | final | export [all|confirmed|reasons]',
  )
  process.exit(1)
}
const dir = '.intent-panel'
mkdirSync(dir, { recursive: true, mode: 0o700 })
for (const p of [dir, dir + '/state.sqlite'])
  if (lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())
    throw Error('请使用本项目的真实数据目录')
try {
  writeFileSync(dir + '/.gitignore', '*\n', { flag: 'wx' })
} catch (e) {
  if (e.code !== 'EEXIST') throw e
}
const db = new DatabaseSync(dir + '/state.sqlite')
db.exec(
  'PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS revisions(v INTEGER PRIMARY KEY, body TEXT, actor TEXT, stamp TEXT); CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY)',
)
db.prepare("INSERT OR IGNORE INTO revisions VALUES(0,?, '初始化',datetime('now'))").run(
  '{"items":[],"locked":false}',
)
db.prepare('INSERT INTO config SELECT ? WHERE NOT EXISTS(SELECT 1 FROM config)').run(
  randomBytes(24).toString('hex'),
)
const { key } = db.prepare('SELECT key FROM config').get()
const host = '127.0.0.1'
const appId = createHmac('sha256', key).update(realpathSync(dir)).digest('hex')
const defaultPort = 32000 + (parseInt(key.slice(0, 4), 16) % 20000)
db.exec('CREATE TABLE IF NOT EXISTS runtime (id INTEGER PRIMARY KEY, port INTEGER)')
const preferred = () => db.prepare('SELECT port FROM runtime WHERE id=1').get()?.port || defaultPort
const address = (p) => 'http://' + host + ':' + p
const proof = (nonce) => createHmac('sha256', appId).update(nonce).digest('hex')
const get = (v) => {
  let r =
    v === undefined
      ? db.prepare('SELECT * FROM revisions ORDER BY v DESC LIMIT 1').get()
      : db.prepare('SELECT * FROM revisions WHERE v=?').get(v)
  if (!r) throw Error('版本不存在')
  return { v: r.v, actor: r.actor, stamp: r.stamp, ...JSON.parse(r.body) }
}
const check = (ok, msg) => {
  if (!ok) throw Error(msg)
}
// The journal stays append-only. Navigation stacks reference content revisions.
db.exec('CREATE TABLE IF NOT EXISTS navigation (id INTEGER PRIMARY KEY, data TEXT)')
function navigation() {
  const saved = db.prepare('SELECT data FROM navigation WHERE id=1').get()
  if (saved) return JSON.parse(saved.data)
  const undo = []
  let last, prev
  for (const { v, body } of db.prepare('SELECT v,body FROM revisions ORDER BY v').iterate()) {
    const current = JSON.stringify(JSON.parse(body).items)
    if (last !== undefined && last !== current) undo.push(prev)
    last = current
    prev = v
  }
  return { undo, redo: [] }
}
function state() {
  db.exec('BEGIN')
  try {
    const d = get(),
      n = navigation()
    return { ...d, issues: issues(d.items), canUndo: !!n.undo.length, canRedo: !!n.redo.length }
  } finally {
    db.exec('COMMIT')
  }
}
function apply(p, actor) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const d = get(),
      user = actor === '面板'
    check(p.v === d.v, '版本冲突，请核对新版')
    check(!d.locked || (user && p.op === 'open'), '已锁定，请在面板重新讨论')
    const items = d.items,
      n = navigation()
    if (p.op === 'undo' || p.op === 'redo') {
      check(user && n[p.op].length, '没有可操作的版本')
      n[p.op === 'undo' ? 'redo' : 'undo'].push(d.v)
      d.items = get(n[p.op].pop()).items
    } else if (p.op === 'open') {
      check(user && d.locked, '不允许解锁')
      d.locked = false
    } else if (p.op === 'lock') {
      const warnings = issues(items.filter((x) => x.status === '已确认'))
      check(!warnings.some((x) => x.block), '已确认条目互斥，请先处理冲突')
      check(!warnings.length || p.reviewed === true, '请先核对重复或可能冲突的需求')
      check(
        items.some((i) => i.status === '已确认') && !items.some((i) => i.status === '待确认'),
        '请先确认有效需求并处理待确认项',
      )
      d.locked = true
    } else if (p.op === 'restore') {
      check(user && Number.isInteger(p.target) && p.target < d.v, '无法恢复')
      d.items = get(p.target).items
    } else {
      for (const a of p.ops ?? [p]) {
        check(
          a.op === 'add' ? !Object.hasOwn(a, 'id') : typeof a.id === 'string' && a.id.length > 0,
          '新增用 add 且不传 id，修改或删除需提供有效 id',
        )
        const i = items.findIndex((x) => x.id === a.id),
          old = items[i]
        check(!a.id || old, '找不到条目')
        check(user || actor === '聊天确认' || old?.status !== '已确认', '已确认条目需要明确授权')
        if (a.op === 'delete') {
          check(old, '找不到条目')
          items.splice(i, 1)
          continue
        }
        check(['set', 'add'].includes(a.op), '操作无效')
        const row = {
          id: old?.id ?? randomUUID().slice(0, 12),
          group: (a.group ?? old?.group ?? '目标').trim(),
          text: (a.text ?? old?.text ?? '').trim(),
          status: a.status ?? old?.status ?? '待确认',
        }
        const reason = (a.reason ?? old?.reason ?? '').trim()
        if (reason) row.reason = reason
        check(
          row.group &&
            row.text &&
            (row.group === inbox ? ['待确认', '暂存'] : ['已确认', '待确认', 'AI 建议']).includes(
              row.status,
            ),
          '模糊需求请先归类再确认，或选择暂存',
        )
        if (old?.original || old?.group === inbox) row.original = old.original || old.text
        for (const field of ['links', 'conflicts']) {
          const ids = a[field] ?? old?.[field] ?? []
          check(
            Array.isArray(ids) && ids.every((id) => typeof id === 'string' && id !== row.id),
            '关联编号无效',
          )
          if (ids.length) row[field] = [...new Set(ids)]
        }
        check(user || row.status !== '已确认' || actor === '聊天确认', '请明确确认')
        if (old) items[i] = row
        else items.push(row)
      }
    }
    const all = new Set(d.items.map((x) => x.id))
    for (const x of d.items)
      for (const id of [...(x.links || []), ...(x.conflicts || [])])
        check(all.has(id), '请先解除关联再删除，引用来自 ' + x.id)
    const body = JSON.stringify({ items: d.items, locked: d.locked })
    check(body !== JSON.stringify({ items: get().items, locked: get().locked }), '内容未变化')
    if (!['undo', 'redo', 'open', 'lock'].includes(p.op)) {
      n.undo.push(d.v)
      n.redo = []
    }
    db.prepare('INSERT OR REPLACE INTO navigation VALUES(1,?)').run(JSON.stringify(n))
    const label = { undo: '撤销', redo: '重做', restore: '恢复' }[p.op] || actor
    db.prepare("INSERT INTO revisions VALUES(?,?,?,datetime('now'))").run(d.v + 1, body, label)
    db.exec('COMMIT')
    return d.v + 1
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
const out = (x) => console.log(JSON.stringify(x))
function executionItems(d) {
  check(d.locked, '需求尚未锁定，请先确认需求')
  return d.items.filter((i) => i.status === '已确认').map(({ id, group, text }) => ({ id, group, text }))
}
// Read a pinned revision in bounded chunks when a tool cuts off a long response.
function page(d, mode, offset) {
  check(['review', 'final'].includes(mode), '请选择 review 或 final')
  const rows = mode === 'final' ? executionItems(d) : d.items
  const data = Array.from(rows.map((row) => JSON.stringify(row)).join('\n'))
  check(
    Number.isSafeInteger(offset) && offset >= 0 && (offset < data.length || offset === 0),
    '分页位置无效',
  )
  const end = Math.min(offset + 2400, data.length)
  return {
    v: d.v,
    mode,
    count: rows.length,
    offset,
    text: data.slice(offset, end).join(''),
    next: end < data.length ? end : null,
  }
}
if (cmd === 'export') {
  process.stdout.write(markdown(get(), args[0]))
} else if (cmd === 'serve') {
  const port = Number(args[0]),
    origin = address(port)
  const html = new URL('../assets/index.html', import.meta.url)
  let last = Date.now()
  const server = createServer(async (q, r) => {
    const send = (code, data) => {
      r.writeHead(code, {
        'Content-Type': q.url === '/' ? 'text/html;charset=utf-8' : 'application/json',
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      })
      r.end(data)
    }
    try {
      if (q.headers.host !== host + ':' + port || (q.headers.origin && q.headers.origin !== origin))
        return send(403)
      if (q.url === '/' && q.method === 'GET') return send(200, readFileSync(html))
      if (/^\/id\/[a-f0-9]{32}$/.test(q.url)) return send(200, proof(q.url.slice(4)))
      if (q.headers['x-panel'] !== key) return send(403)
      last = Date.now()
      if (q.method === 'GET' && q.url === '/state') {
        if (
          q.headers['if-none-match'] ===
          '"' + db.prepare('SELECT max(v) v FROM revisions').get().v + '"'
        )
          return send(304)
        return send(200, JSON.stringify(state()))
      }
      if (q.method === 'GET' && /^\/export\/(confirmed|all|reasons)$/.test(q.url)) {
        const doc = get(),
          mode = q.url.slice(8)
        return send(200, JSON.stringify({ text: markdown(doc, mode), v: doc.v }))
      }
      if (q.method === 'POST' && q.url === '/stop' && !q.headers.origin) {
        send(200, 'true')
        server.close(() => process.exit(0))
        return
      }
      if (q.method === 'GET' && q.url === '/history')
        return send(
          200,
          JSON.stringify(db.prepare('SELECT v,actor,stamp FROM revisions ORDER BY v DESC').all()),
        )
      if (q.method === 'GET' && /^\/v\/\d+$/.test(q.url))
        return send(200, JSON.stringify(get(+q.url.slice(3))))
      if (q.method === 'POST' && q.url === '/edit' && q.headers.origin === origin) {
        let b = ''
        q.setEncoding('utf8')
        for await (const c of q) {
          b += c
          check(b.length < 200000, '内容过长')
        }
        return send(200, JSON.stringify(apply(JSON.parse(b), '面板')))
      }
      send(404)
    } catch (e) {
      send(409, JSON.stringify({ error: e.message }))
    }
  })
  server.on('error', () => process.exit(1))
  server.listen(port, host, () => db.prepare('INSERT OR REPLACE INTO runtime VALUES(1,?)').run(port))
  setInterval(() => {
    if (Date.now() - last > 1800000) process.exit()
  }, 60000)
} else if (cmd === 'start' || cmd === 'stop') {
  const probe = async (port) => {
    const nonce = randomBytes(16).toString('hex')
    try {
      const r = await fetch(address(port) + '/id/' + nonce, {
        signal: AbortSignal.timeout(650),
        redirect: 'error',
      })
      return r.ok && (await r.text()) === proof(nonce) ? 'ours' : 'occupied'
    } catch (e) {
      return e.cause?.code === 'ECONNREFUSED' ? 'free' : 'occupied'
    }
  }
  let port = preferred()
  if (cmd === 'stop') {
    if ((await probe(port)) === 'ours') {
      const r = await fetch(address(port) + '/stop', {
        method: 'POST',
        headers: { 'X-Panel': key },
        redirect: 'error',
        signal: AbortSignal.timeout(2000),
      })
      check(r.ok, '无法停止服务')
    }
    console.log('IntentPanel 已停止')
  } else {
    let ready = false
    for (let attempt = 0; attempt < 12; attempt++) {
      const status = await probe(port)
      if (status === 'ours') {
        ready = true
        break
      }
      if (status === 'free') {
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve', String(port)], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        })
        child.unref()
        for (let i = 0; i < 24; i++) {
          await new Promise((r) => setTimeout(r, 100))
          if ((await probe(port)) === 'ours') {
            ready = true
            break
          }
          if (child.exitCode !== null) break
        }
        if (ready) break
      }
      port = 32000 + ((port - 32000 + 1) % 20000)
    }
    check(ready, '无法启动，请检查本机回环端口或 Node.js 环境')
    console.log(address(port) + '/#' + key)
  }
} else if (cmd === 'context') {
  const d = get(),
    carry = args[0]?.startsWith('--carry=') ? args.shift().slice(8) : undefined
  const since =
    carry !== undefined
      ? Number(carry.split('-')[0])
      : args[0]?.startsWith('--since=')
        ? Number(args.shift().slice(8))
        : undefined
  const valid = Number.isSafeInteger(since) && since >= 0 && since <= d.v
  out(context(d, valid ? get(since) : undefined, args, carry))
} else if (cmd === 'summary') {
  const d = get(),
    groups = [...new Set(d.items.map((i) => i.group))]
  const prev = args.length ? get(Number(args[0])) : undefined
  const changed = prev
    ? [
        ...new Set(
          [...prev.items, ...d.items]
            .filter(
              (i) =>
                !prev.items.some((x) => JSON.stringify(x) === JSON.stringify(i)) ||
                !d.items.some((x) => JSON.stringify(x) === JSON.stringify(i)),
            )
            .map((i) => i.group),
        ),
      ]
    : undefined
  out({ v: d.v, locked: d.locked, groups, changed })
} else if (cmd === 'page') {
  const d = get()
  check(d.v === Number(args[1]), '版本已变化，请从最新版本重新核对')
  out(page(d, args[0], Number(args[2] ?? 0)))
} else if (cmd === 'read') {
  const d = get()
  if (args.length) d.items = d.items.filter((x) => args.includes(x.group) || args.includes(x.id))
  out(d)
} else if (cmd === 'patch' || cmd === 'confirm') {
  const p = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''))
  check(cmd === 'confirm' || p.op !== 'lock', '请先确认')
  const v = apply(p, cmd === 'confirm' ? '聊天确认' : 'AI'),
    warnings = issues(get(v).items)
  out({ v, issues: warnings.length ? warnings : undefined })
} else if (cmd === 'final') {
  const d = get()
  check(d.locked, '需求尚未锁定，请先在面板点击「确认需求」')
  check(d.v === Number(args[0]), '版本已变化，请确认最新版本')
  out({ v: d.v, items: executionItems(d) })
} else
  throw Error(
    'start | context [--carry=标记] [分类或编号] | read | summary | page | patch | confirm | final 版本号',
  )
