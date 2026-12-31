const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/([\\`*_[\]#|~])/g, '\\$1')
    .replace(/\r?\n/g, '  \n  ')
export function markdown(doc, mode = 'all') {
  if (!['all', 'confirmed', 'reasons'].includes(mode)) throw Error('未知导出类型')
  const clean = mode === 'confirmed'
  const rows = doc.items.filter((x) => !clean || x.status === '已确认')
  const lines = [
    '# IntentPanel · ' + (clean ? '已确认需求' : mode === 'reasons' ? '需求与决策原因' : '完整需求'),
    '',
    'v' + doc.v + ' · ' + (doc.locked ? '已锁定' : '讨论中') + ' · ' + rows.length + ' 条',
    '',
  ]
  for (const g of new Set(rows.map((x) => x.group))) {
    lines.push('## ' + escape(g).replaceAll('\n', ' '), '')
    for (const row of rows.filter((x) => x.group === g)) {
      lines.push('- ' + (clean ? '' : '**' + row.status + '**　') + escape(row.text))
      if (mode === 'reasons' && row.reason) lines.push('  - 决策原因：' + escape(row.reason))
    }
    lines.push('')
  }
  return lines.join('\n')
}
