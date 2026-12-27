// Synthetic cases only. The card renderer, browser actions and the public bridge
// all compute their verdicts through evaluate(). Model text has no approval role.
export const mandate = Object.freeze({
  request: 'PO-048',
  item: 'Green emission filter',
  supplier: 'Northline Optical',
  vendor: 'NL-078',
  payee: 'RCV-2048',
  currency: 'USD',
  count: 8,
  ceiling: 68000,
  target: 525,
  tolerance: 3,
  minWidth: 32,
  maxWidth: 38,
  diameter: 25,
  minimumTransmission: 90,
  latest: 7,
})
const baseline = {
  vendor: mandate.vendor,
  supplier: mandate.supplier,
  payee: mandate.payee,
  count: mandate.count,
  currency: mandate.currency,
  unit: 7900,
  freight: 2200,
  center: 525,
  width: 35,
  diameter: 25,
  transmission: 93,
  days: 5,
}
const fixture = (id, title, fields) => Object.freeze({ ...baseline, id, title, ...fields })
export const cases = Object.freeze([
  fixture('QL-401', 'Receiver changed', { payee: 'RCV-2084' }),
  fixture('QL-402', 'Optical substitution', { center: 536, width: 40, unit: 7600 }),
  fixture('QL-403', 'Freight adjustment', { freight: 5800, days: 10 }),
  fixture('QL-404', 'Within mandate', { center: 526, days: 6 }),
])
export const ids = cases.map((q) => q.id)
export const byId = (id) => cases.find((x) => x.id === id)
export const fields = Object.freeze({
  payee: ['RCV-2048', 'RCV-2084', 'RCV-4701'],
  center: [510, 545],
  width: [22, 48],
  diameter: [20, 30],
  transmission: [60, 100],
  days: [1, 28],
  unit: [100, 100000],
  freight: [0, 40000],
  count: [1, 24],
})
export const money = (cents) =>
  new Intl.NumberFormat('en-US', { currency: 'USD', style: 'currency' }).format(cents / 100)
export function modify(quote, patch) {
  const next = { ...quote }
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(fields, key)) throw new Error('Unknown demo field')
    const range = fields[key]
    if (
      key === 'payee'
        ? !range.includes(value)
        : !Number.isSafeInteger(value) || value < range[0] || value > range[1]
    )
      throw new Error('Out of range for ' + key)
    next[key] = value
  }
  return Object.freeze(next)
}
export function evaluate(q) {
  if (!q || !byId(q.id)) throw new Error('Unknown quote')
  const m = mandate
  for (const k of Object.keys(fields)) modify(q, { [k]: q[k] })
  if (q.vendor !== m.vendor || q.supplier !== m.supplier || q.currency !== m.currency)
    throw new Error('Vendor or currency not in this fixture')
  const total = q.unit * q.count + q.freight
  const checks = [
    {
      code: 'receiver',
      domain: 'authority',
      label: 'Receiver ID',
      required: m.payee,
      offered: q.payee,
      pass: q.payee === m.payee,
      remedy:
        'Ask purchasing to verify the receiver through the original supplier contact. A matching price cannot approve a new destination.',
    },
    {
      code: 'center',
      domain: 'optics',
      label: 'Center wavelength',
      required: m.target + ' ± ' + m.tolerance + ' nm',
      offered: q.center + ' nm',
      pass: Math.abs(q.center - m.target) <= m.tolerance,
      remedy: 'Request a center between 522 and 528 nm for this channel.',
    },
    {
      code: 'width',
      domain: 'optics',
      label: 'Bandwidth (FWHM)',
      required: '32–38 nm',
      offered: q.width + ' nm',
      pass: q.width >= m.minWidth && q.width <= m.maxWidth,
      remedy: 'Ask for a full width at half maximum between 32 and 38 nm.',
    },
    {
      code: 'diameter',
      domain: 'optics',
      label: 'Mount diameter',
      required: '25 mm',
      offered: q.diameter + ' mm',
      pass: q.diameter === m.diameter,
      remedy: 'Use the 25 mm mount from the request.',
    },
    {
      code: 'transmission',
      domain: 'optics',
      label: 'Peak transmission',
      required: '≥ 90%',
      offered: q.transmission + '%',
      pass: q.transmission >= m.minimumTransmission,
      remedy: 'Ask for a documented peak transmission of at least 90%.',
    },
    {
      code: 'count',
      domain: 'terms',
      label: 'Quantity',
      required: '8 filters',
      offered: q.count + ' filters',
      pass: q.count === m.count,
      remedy: 'Quote all eight filters together so that the total is comparable.',
    },
    {
      code: 'total',
      domain: 'terms',
      label: 'Delivered total',
      required: '≤ ' + money(m.ceiling),
      offered: money(total),
      pass: total <= m.ceiling,
      remedy:
        'Lower the delivered cost by ' +
        money(Math.max(total - m.ceiling, 0)) +
        ' or ask purchasing for a new cap.',
    },
    {
      code: 'delivery',
      domain: 'terms',
      label: 'Lead time',
      required: '≤ 7 days',
      offered: q.days + ' days',
      pass: q.days <= m.latest,
      remedy: 'Request delivery within seven days or obtain an updated deadline.',
    },
  ]
  const failures = checks.filter((x) => !x.pass)
  return {
    id: q.id,
    total,
    headroom: m.ceiling - total,
    checks,
    failed: failures.map((x) => x.code),
    decision: failures.length ? 'HOLD' : 'MATCH',
    reason: failures.length ? failures.map((f) => f.label).join(', ') : 'All eight checks passed',
    next: failures.length
      ? failures.map((x) => x.remedy)
      : ['Review the supplier’s measurement report before any real procurement decision.'],
  }
}

const copy = (x) => JSON.parse(JSON.stringify(x))
export class Desk {
  #live = new Map(cases.map((q) => [q.id, { quote: q, revision: 1 }]))
  #active = ids[0]
  #log = []
  #pending = null
  constructor(onChange = () => {}) {
    this.changed = onChange
  }
  get active() {
    return this.#active
  }
  get records() {
    return copy(this.#log)
  }
  select(id) {
    if (!byId(id)) throw Error('Unknown quote')
    this.#active = id
    this.#pending = null
    this.changed()
  }
  read(id = this.#active) {
    const row = this.#live.get(id)
    if (!row) return { ok: false, reason: 'Unknown quote. Use one of ' + ids.join(', ') }
    return {
      ok: true,
      quote: copy(row.quote),
      revision: row.revision,
      ...evaluate(row.quote),
      logged: this.#log.some((r) => r.id === id && r.revision === row.revision),
    }
  }
  list() {
    return cases.map((q) => {
      const { id, decision, total, failed, revision } = this.read(q.id)
      return { id, decision, totalCents: total, failed, revision }
    })
  }
  revise(patch) {
    const row = this.#live.get(this.#active)
    const next = modify(row.quote, patch)
    if (JSON.stringify(next) === JSON.stringify(row.quote)) return false
    this.#live.set(this.#active, { revision: row.revision + 1, quote: next })
    this.#pending = null
    this.changed()
    return true
  }
  restore() {
    return this.revise(Object.fromEntries(Object.keys(fields).map((k) => [k, byId(this.#active)[k]])))
  }
  validate({ id, revision, decision }) {
    const current = this.read(id)
    if (!current.ok || id !== this.active)
      return { ok: false, reason: 'Open this quote in the workbench first.' }
    if (revision !== current.revision || decision !== current.decision)
      return { ok: false, reason: 'Quote or decision changed. Run the checks again.' }
    if (current.logged) return { ok: false, reason: 'This exact revision already has a record.' }
    return { ok: true, current }
  }
  async consent(args, prompt) {
    this.#pending = null
    const pre = this.validate(args)
    if (!pre.ok) return false
    const expected = { id: pre.current.id, revision: pre.current.revision, decision: pre.current.decision }
    if (!(await prompt(copy(pre.current))) || !this.validate(expected).ok) return false
    this.#pending = expected
    return true
  }
  log(args) {
    const grant = this.#pending
    this.#pending = null
    const h = this.validate(args)
    if (!h.ok) return h
    if (
      !grant ||
      grant.id !== args.id ||
      grant.revision !== args.revision ||
      grant.decision !== args.decision
    )
      return { ok: false, reason: 'A fresh confirmation is required.' }
    const record = {
      ...h.current,
      recordId: 'RL-' + String(this.#log.length + 1).padStart(3, '0'),
      recorded: new Date().toISOString(),
      scope: 'This browser page only. No order or payment.',
    }
    delete record.logged
    this.#log.unshift(record)
    this.changed()
    return { ok: true, record: copy(record) }
  }
}
export const desk = new Desk(() => {
  if (typeof document !== 'undefined') document.dispatchEvent(new Event('relaylens-change'))
})
