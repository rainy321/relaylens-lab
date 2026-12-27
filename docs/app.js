import { desk, mandate, byId, cases, fields, money } from './desk.js'
import { readActions } from './site-actions.js'
const $ = (id) => document.getElementById(id)
const el = (name, text, style = '') => {
  const tag = document.createElement(name)
  if (text !== undefined) tag.textContent = text
  if (style) tag.className = style
  return tag
}
const put = (id, txt) => ($(id).textContent = txt)
const fmt = (n, unit = ' nm') => (n > 0 ? '+' : '') + n + unit
const buttons = Array.from(document.querySelectorAll('[data-tool]'))
const reads = new Map(readActions(desk).map((d) => [d.name, d]))
const codeArgs = (r) => ({ id: r.id, revision: r.revision, decision: r.decision })
let timer
function notify(txt) {
  put('notice', txt)
  $('notice').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => {
    $('notice').hidden = true
  }, 4200)
}
function plot(q) {
  const area = $('plot')
  const points = []
  const X = (x) => 28 + (x - 480) * 2.74,
    Y = (y) => 155 - y * 1.32
  const profile = (w, center, width, peak) =>
    peak * Math.exp(-Math.log(2) * Math.pow(Math.abs((w - center) / (width / 2)), 4))
  const d = (center, width, peak) =>
    Array.from({ length: 181 }, (_, i) => {
      const w = 480 + i / 2
      return (i ? 'L' : 'M') + X(w).toFixed(2) + ',' + Y(profile(w, center, width, peak)).toFixed(2)
    }).join(' ')
  const quote = d(q.center, q.width, q.transmission)
  const target = d(mandate.target, 35, mandate.minimumTransmission)
  function tag(name, attrs, content) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', name)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
    if (content !== undefined) e.textContent = content
    return e
  }
  const defs = tag('defs', {})
  const grad = tag('linearGradient', { id: 'wave', x1: 0, y1: 0, x2: 0, y2: 1 })
  for (const [offset, opacity] of [
    [0, 0.24],
    [1, 0.02],
  ])
    grad.append(tag('stop', { offset, 'stop-color': '#1461f1', 'stop-opacity': opacity }))
  defs.append(grad)
  points.push(defs)
  for (const y of [0, 25, 50, 75, 100]) {
    points.push(tag('line', { x1: X(480), x2: X(570), y1: Y(y), y2: Y(y), stroke: '#dfe7f1' }))
    if (y % 50 === 0) points.push(tag('text', { x: 23, y: Y(y) + 3, 'text-anchor': 'end' }, String(y)))
  }
  for (const x of [480, 495, 510, 525, 540, 555, 570])
    points.push(tag('text', { x: X(x), y: 173, 'text-anchor': 'middle' }, String(x)))
  points.push(
    tag('rect', {
      x: X(522),
      y: Y(100),
      width: X(528) - X(522),
      height: 132,
      fill: '#0ea98b',
      opacity: 0.1,
    }),
  )
  points.push(
    tag('path', { d: quote + ' L ' + X(570) + ' 155 L ' + X(480) + ' 155 Z', fill: 'url(#wave)' }),
  )
  points.push(
    tag('path', {
      d: target,
      stroke: '#09967e',
      'stroke-width': 1.9,
      'stroke-dasharray': '5 4',
      fill: 'none',
    }),
  )
  points.push(tag('path', { d: quote, stroke: '#245ae5', 'stroke-width': 2.6, fill: 'none' }))
  points.push(
    tag('circle', {
      cx: X(q.center),
      cy: Y(q.transmission),
      r: 4,
      fill: '#235be5',
      stroke: 'white',
      'stroke-width': 1.8,
    }),
  )
  points.push(
    tag(
      'text',
      { x: X(q.center), y: Y(q.transmission) - 10, 'text-anchor': 'middle', class: 'plotlabel' },
      q.center + ' nm',
    ),
  )
  area.replaceChildren(...points)
  area.setAttribute(
    'aria-label',
    'Illustrative peak ' +
      q.center +
      ' nm, ' +
      q.transmission +
      '% transmission. Target center ' +
      mandate.target +
      ' nm. Peak and width are quoted values.',
  )
}
function badge(result) {
  return el('span', result.decision === 'HOLD' ? 'Hold' : 'Match', 'badge ' + result.decision.toLowerCase())
}
function showLog() {
  put('nav-count', String(desk.records.length))
  $('download').disabled = desk.records.length === 0
  const views = desk.records.map((item) => {
    const line = el('details'),
      head = el('summary')
    head.append(
      el('b', item.recordId),
      el('span', item.id + ' · Rev ' + item.revision),
      badge(item),
      el('span', money(item.total)),
      el('small', new Date(item.recorded).toLocaleTimeString()),
    )
    line.append(
      head,
      el(
        'p',
        item.reason +
          ' · Receiver ' +
          item.quote.payee +
          ' · ' +
          item.quote.center +
          ' nm · ' +
          item.quote.days +
          ' days.',
      ),
    )
    return line
  })
  if (!views.length)
    views.push(el('p', 'Record a review to keep its current checks and revision here.', 'empty'))
  $('records').replaceChildren(...views)
}
function refresh() {
  const r = desk.read(),
    q = r.quote
  $('queue').replaceChildren(
    ...cases.map((sample) => {
      const row = desk.read(sample.id)
      const b = el('button')
      b.setAttribute('aria-pressed', String(row.id === r.id))
      b.dataset.id = row.id
      const head = el('span', undefined, 'cardhead')
      head.append(el('span', row.id), badge(row))
      b.append(
        head,
        el('b', row.revision === 1 ? row.quote.title : 'Edited offer · Rev ' + row.revision),
        el(
          'small',
          money(row.total) + '   ·   ' + row.quote.days + ' days   ·   ' + row.quote.center + ' nm',
        ),
      )
      b.onclick = () => {
        if (desk.active !== row.id) {
          desk.select(row.id)
          document.querySelector('[data-id="' + row.id + '"]').focus({ preventScroll: true })
        }
      }
      return b
    }),
  )
  put('quote-number', r.id)
  put('revision', 'Rev ' + r.revision)
  $('verdict').replaceWith(Object.assign(badge(r), { id: 'verdict' }))
  put('sku', q.center + '/' + q.width + ' nm · Ø' + q.diameter + ' mm')
  put('cost', money(r.total))
  put('lineprice', q.count + ' × ' + money(q.unit) + ' + ' + money(q.freight) + ' freight')
  const failed = r.checks.filter((x) => !x.pass)
  $('summary').dataset.decision = r.decision
  put('sigil', failed.length ? '!' : '✓')
  const headline = {
    receiver: 'Same supplier, different receiver',
    center: 'The passband has shifted',
    width: 'Bandwidth outside the request',
    diameter: 'The filter will not fit the mount',
    transmission: 'Peak transmission is too low',
    count: 'Quantity changed',
    total: 'The delivered total exceeds the cap',
    delivery: 'Delivery is too late',
  }
  put('reason', failed.length ? headline[failed[0].code] : 'This offer matches the request')
  put('reasonNote', failed.length ? failed.map((f) => f.remedy).join(' ') : r.next[0])
  put('passed', String(r.checks.length - failed.length) + ' / ' + r.checks.length + ' passed')
  $('checks').replaceChildren(
    ...r.checks.map((c) => {
      const tr = el('tr')
      tr.className = c.pass ? '' : 'difference'
      const result = el('td')
      const mark = el('span', c.pass ? '✓' : '!')
      mark.setAttribute('aria-label', c.pass ? 'Passed' : 'Outside mandate')
      result.append(mark)
      tr.append(el('td', c.label), el('td', c.required), el('td', c.offered), result)
      return tr
    }),
  )
  put('shift', fmt(q.center - mandate.target))
  put('budget', money(r.headroom))
  $('budget').classList.toggle('negative', r.headroom < 0)
  $('shift').classList.toggle('negative', r.failed.includes('center'))
  plot(q)
  $('record').disabled = r.logged
  put('record', r.logged ? 'Recorded' : r.decision === 'MATCH' ? 'Record match' : 'Record hold')
  $('restore').disabled = Object.keys(fields).every((k) => q[k] === byId(q.id)[k])
  showLog()
  updateFinding(r.id, 'Active quote')
  if ($('tool-answer').dataset.selected) showTool($('tool-answer').dataset.selected)
}
function updateFinding(id, source) {
  const r = desk.read(id)
  if (!r.ok) return
  const label = el('span', source + ' · ' + r.id + ' · Rev ' + r.revision)
  const info = r.checks
    .filter((x) => !x.pass)
    .map((x) => x.label + ' requires ' + x.required + ', offered ' + x.offered)
    .join(' · ')
  $('finding').replaceChildren(label, badge(r), el('strong', info || 'All eight checks passed'))
}
document.addEventListener('relaylens-tool', (ev) => {
  const { id, tool } = ev.detail
  if (byId(id) && reads.has(tool)) updateFinding(id, 'Tool evidence')
})
async function showMeasuredRun() {
  try {
    const response = await fetch(new URL('./sample-run.json', import.meta.url))
    if (!response.ok) return
    const r = await response.json()
    if (!r.tools.includes('website_inspect_quote')) return
    put('sample-question', r.question)
    put('sample-steps', r.calls + ' model calls · ' + r.tools.join(' → '))
    put('sample-answer', 'Recorded reply — ' + r.answer.replace(/\*\*/g, ''))
    $('sample-turn').hidden = false
  } catch {
    /* The interactive desk remains available without an example. */
  }
}
void showMeasuredRun()
function showTool(name) {
  const d = reads.get(name)
  if (!d) return
  updateFinding(desk.active, 'Direct check')
  $('tool-answer').hidden = false
  $('tool-answer').dataset.selected = name
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.tool === name))
  put('tool-title', 'website_' + name + ' · ' + desk.active)
  put('tool-output', JSON.stringify(d.execute({ id: desk.active }), null, 2))
}
function approve(record) {
  const modal = $('approval')
  if (modal.open) return Promise.resolve(false)
  modal.returnValue = 'cancel'
  put('confirm-title', 'Record a ' + record.decision.toLowerCase() + ' for ' + record.id + '?')
  put('confirm-body', record.reason + '. Check the exact details before recording.')
  const fields = [
    ['Destination', 'Local review log · ' + location.host],
    ['Quote', record.id + ' · revision ' + record.revision],
    ['Receiver', record.quote.payee],
    ['Delivered total', money(record.total)],
    ['Decision', record.decision],
  ]
  $('confirm-facts').replaceChildren(...fields.flatMap(([k, v]) => [el('dt', k), el('dd', v)]))
  put('approve', 'Confirm ' + record.decision.toLowerCase())
  return new Promise((resolve) => {
    modal.addEventListener('close', () => resolve(modal.returnValue === 'approved'), { once: true })
    modal.showModal()
  })
}
$('record').onclick = async () => {
  const args = codeArgs(desk.read())
  if (await desk.consent(args, approve)) {
    const result = desk.log(args)
    notify(result.ok ? 'Saved ' + result.record.recordId + ' in this session.' : result.reason)
  }
}
$('policy').onclick = () => $('request').showModal()
$('restore').onclick = () => {
  desk.restore()
  notify('Restored the supplier’s original example.')
}
function edit(q) {
  for (const k of Object.keys(fields)) {
    $('revise').elements.namedItem(k).value = ['unit', 'freight'].includes(k)
      ? (q[k] / 100).toFixed(2)
      : q[k]
  }
  put('editerror', '')
}
$('edit').onclick = () => {
  edit(desk.read().quote)
  $('editor').showModal()
}
$('cancel-edit').onclick = () => $('editor').close()
$('correct').onclick = () => edit({ ...byId('QL-404'), days: 5, center: mandate.target })
$('revise').onsubmit = (e) => {
  e.preventDefault()
  const values = new FormData(e.currentTarget)
  const patch = {}
  for (const k of Object.keys(fields)) {
    const v = values.get(k)
    patch[k] = k === 'payee' ? v : ['unit', 'freight'].includes(k) ? Math.round(Number(v) * 100) : Number(v)
  }
  try {
    const revised = desk.revise(patch)
    $('editor').close()
    notify(revised ? 'Rechecked revision ' + desk.read().revision + '.' : 'The offer is unchanged.')
  } catch (error) {
    put('editerror', error.message)
  }
}
$('download').onclick = () => {
  if (!desk.records.length) return
  const file = new Blob(
    [JSON.stringify({ scope: 'RelayLens demonstration only', mandate, records: desk.records }, null, 2)],
    { type: 'application/json' },
  )
  const a = el('a')
  a.href = URL.createObjectURL(file)
  a.download = 'relaylens-review.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
for (const b of buttons) b.onclick = () => showTool(b.dataset.tool)
$('hidetool').onclick = () => {
  $('tool-answer').hidden = true
  delete $('tool-answer').dataset.selected
  for (const b of buttons) b.setAttribute('aria-pressed', 'false')
}
function navigation() {
  const current = ['assistant', 'history'].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : 'workbench'
  document
    .querySelectorAll('[data-nav]')
    .forEach((a) => a.classList.toggle('current', a.dataset.nav === current))
}
navigation()
window.addEventListener('hashchange', navigation)
document.addEventListener('relaylens-change', refresh)
refresh()

async function loadRuntime() {
  try {
    const { boot } = await import('./runtime/index.js')
    const siteBase = new URL('./', import.meta.url).href
    const { engine } = await boot('#agent-app', {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', siteBase).href,
    })
    engine.onActionConfirm = async (items) => {
      if (items.length !== 1) return false
      const action = items[0]
      if (
        action.origin !== location.origin ||
        action.action !== 'record_review' ||
        action.effect !== 'irreversible'
      )
        return false
      return desk.consent(action.arguments, approve)
    }
    put('assistant-status', engine.byokKey ? 'Provider configured' : 'Choose an AI provider for chat')
  } catch (err) {
    put(
      'assistant-status',
      'The chat runtime could not load. The review desk and direct checks still work.',
    )
    console.warn('RelayLens initialization failed', err.name)
  }
}
void loadRuntime()
