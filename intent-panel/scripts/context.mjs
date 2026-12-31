import { createHash } from 'node:crypto'
export const inbox = '模糊需求'
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const clean = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[。.!！]$/, '')
const signals = [
  [
    '联网方式',
    /完全离线|禁止联网|不得联网|不允许联网|无网络也能/,
    /必须联网|强制联网|必须在线|依赖云端|实时云同步/,
  ],
  ['账号要求', /无需登[录陆]|免登录|不需要账号|无需账号|不得要求登录/, /必须登[录陆]|强制登录|必须注册/],
  ['数据存放', /仅本地保存|只保存在本地|禁止上传|不得上传/, /自动上传|必须上传|同步到云端/],
]
const format = (s) => s.toUpperCase().replace('EXCEL', 'XLSX')
const only = /仅(?:支持)?导出\s*(PDF|XLSX|EXCEL|CSV)|只(?:能|允许)?导出\s*(PDF|XLSX|EXCEL|CSV)/i
const outputs = /导出\s*(PDF|XLSX|EXCEL|CSV)|支持\s*(PDF|XLSX|EXCEL|CSV)\s*导出/i
function matchFormat(text, pattern) {
  const m = text.match(pattern)
  return m && format(m[1] || m[2])
}
function inspect(items) {
  const by = new Map(items.map((i) => [i.id, i]))
  const edges = new Map(items.map((i) => [i.id, new Set()]))
  const issues = [],
    seen = new Set()
  function connect(a, b, why, explicit = false) {
    if (!a || !b || a === b) return
    if (a.status === '暂存' || b.status === '暂存') return
    edges.get(a.id).add(b.id)
    edges.get(b.id).add(a.id)
    const ids = [a.id, b.id].sort(),
      k = ids.join('|') + why
    if (!why || seen.has(k)) return
    seen.add(k)
    issues.push({ ids, why, block: explicit && a.status === '已确认' && b.status === '已确认' })
  }
  const copies = new Map()
  for (const x of items) {
    for (const id of x.links || []) connect(x, by.get(id))
    for (const id of x.conflicts || []) connect(x, by.get(id), '标记为互斥', true)
    if (x.status === '暂存') continue
    const key = clean(x.text)
    if (key && copies.has(key)) connect(x, copies.get(key), '内容重复')
    else copies.set(key, x)
  }
  for (const [title, left, right] of signals) {
    const a = items.filter((x) => left.test(x.text)),
      b = items.filter((x) => right.test(x.text))
    for (const x of a) for (const y of b) connect(x, y, title + '可能冲突')
  }
  const exports = items.map((x) => [x, matchFormat(x.text, outputs)]).filter(([, f]) => f)
  for (const x of items) {
    const limit = matchFormat(x.text, only)
    if (limit) for (const [y, f] of exports) if (f !== limit) connect(x, y, '导出格式可能冲突')
  }
  // An explicit exclusion takes precedence over hints for the same pair.
  const explicitPairs = new Set(issues.filter((x) => x.why === '标记为互斥').map((x) => x.ids.join('|')))
  return {
    by,
    edges,
    issues: issues.filter((x) => x.why === '标记为互斥' || !explicitPairs.has(x.ids.join('|'))),
  }
}
export const issues = (items) => inspect(items).issues
// A cursor identifies a particular snapshot, not just a revision number.
export function cursor(d) {
  const mark = createHash('sha256')
    .update(JSON.stringify([d.v, d.locked, d.items]))
    .digest('hex')
    .slice(0, 16)
  return d.v + '-' + mark
}
export function context(d, prev, targets = [], carry) {
  const { by, edges, issues } = inspect(d.items)
  const past = new Map(prev?.items.map((x) => [x.id, x]))
  const deleted = [...past.keys()].filter((id) => !by.has(id))
  const wanted = new Set()
  for (const i of d.items) {
    if (
      (i.group === inbox && i.status !== '暂存') ||
      targets.includes(i.id) ||
      targets.includes(i.group) ||
      (prev && !equal(past.get(i.id), i))
    )
      wanted.add(i.id)
  }
  const missing = targets.filter(
    (t) => !d.items.some((i) => i.id === t || i.group === t) && !deleted.includes(t),
  )
  const delta =
    !!prev &&
    carry === cursor(prev) &&
    d.v >= prev.v &&
    d.v - prev.v <= 1 &&
    !missing.length &&
    !d.locked &&
    !prev.locked &&
    !['撤销', '重做', '恢复'].includes(d.actor)
  if (!delta) for (const x of d.items) wanted.add(x.id)
  // Include old neighbours when a link disappears.
  for (const old of past.values()) {
    if (deleted.includes(old.id) || wanted.has(old.id))
      for (const id of [...(old.links || []), ...(old.conflicts || [])]) if (by.has(id)) wanted.add(id)
  }
  for (const id of wanted) for (const other of edges.get(id) || []) wanted.add(other)
  const groups = new Map()
  for (const x of d.items)
    if (wanted.has(x.id)) {
      if (!groups.has(x.group)) groups.set(x.group, [])
      const row = [x.id, x.status, x.text]
      if (x.links || x.conflicts || x.original || x.reason)
        row.push({ links: x.links, conflicts: x.conflicts, original: x.original, reason: x.reason })
      groups.get(x.group).push(row)
    }
  const alerts = issues.filter((i) => wanted.has(i.ids[0]) || wanted.has(i.ids[1]))
  return {
    mode: delta ? '增量，未列出的条目沿用上版' : '完整，取代此前版本',
    base: delta ? prev.v : undefined,
    v: d.v,
    locked: d.locked,
    missing: missing.length ? missing : undefined,
    groups: Object.fromEntries(groups),
    deleted: deleted.length ? deleted : undefined,
    issues: alerts.length ? alerts : undefined,
    count: wanted.size,
    total: d.items.length,
    cursor: cursor(d),
  }
}
