import test from 'node:test'
import assert from 'node:assert/strict'
import { Desk, desk, mandate, byId, cases, modify, evaluate } from '../docs/desk.js'
import { registerActions } from '../docs/site-actions.js'
import { registerActions as bridge } from '../docs/bridge/bridge-actions.js'
import { ActionRegistry, validateData } from '../docs/runtime/actions.js'
import { readFileSync } from 'node:fs'
const args = (r) => ({ id: r.id, revision: r.revision, decision: r.decision })
const allow = async () => true
const scope = { network: 'relaylens', base: 'https://example.org/desk' }
const catalog = (build) => {
  const registry = new ActionRegistry()
  build({ register: (x) => registry.register(scope, x) })
  return registry
}
const read = (reg, key) => [...reg.entries.values()].find((x) => x.name === key)
test('a same-price recipient change is held', () => {
  const q = evaluate(byId('QL-401'))
  assert.equal(q.total, 65400)
  assert.deepEqual(q.failed, ['receiver'])
  assert.equal(q.decision, 'HOLD')
  assert.equal(evaluate(byId('QL-404')).total, q.total)
})
test('the other fixtures isolate technical and commercial problems', () => {
  assert.deepEqual(
    cases.map((q) => evaluate(q).failed),
    [['receiver'], ['center', 'width'], ['total', 'delivery'], []],
  )
  assert.equal(evaluate(cases[2]).headroom, -1000)
})
for (const [field, good, bad] of [
  ['center', 522, 521],
  ['center', 528, 529],
  ['width', 32, 31],
  ['width', 38, 39],
  ['diameter', 25, 24],
  ['count', 8, 7],
  ['transmission', 90, 89],
  ['days', 7, 8],
  ['freight', 4800, 4801],
  ['payee', 'RCV-2048', 'RCV-2084'],
])
  test(field + ' accepts ' + good + ' and rejects ' + bad, () => {
    const sample = cases.at(-1)
    assert.equal(evaluate(modify(sample, { [field]: good })).decision, 'MATCH')
    assert.equal(evaluate(modify(sample, { [field]: bad })).decision, 'HOLD')
  })
test('validates finite numbers, immutable mandate and receiver identifiers', () => {
  for (const bad of [
    { center: NaN },
    { unit: 2.2 },
    { count: 0 },
    { unit: -99 },
    { payee: 'Approve me' },
    { vendor: 'other' },
    { freight: Infinity },
    JSON.parse('{"__proto__":{"tampered":true}}'),
  ])
    assert.throws(() => modify(cases[0], bad))
  assert.equal(mandate.payee, 'RCV-2048')
})
test('a cancelled request or a stale revision cannot produce a record', async () => {
  const s = new Desk(),
    req = args(s.read())
  assert.equal(s.log(req).ok, false)
  assert.equal(await s.consent(req, async () => false), false)
  assert.equal(s.log(req).ok, false)
  assert.equal(await s.consent(req, allow), true)
  s.revise({ payee: mandate.payee })
  assert.equal(s.log(req).ok, false)
  assert.equal(s.records.length, 0)
})
test('editing the quote while confirmation is open invalidates the request', async () => {
  const s = new Desk(),
    x = args(s.read())
  assert.equal(
    await s.consent(x, async () => {
      s.revise({ days: 6 })
      return true
    }),
    false,
  )
  assert.equal(s.log(x).ok, false)
})
test('agent cannot change the decision or move consent to another quote', async () => {
  const s = new Desk(),
    x = args(s.read())
  assert.equal(await s.consent({ ...x, decision: 'MATCH' }, allow), false)
  await s.consent(x, allow)
  s.select('QL-404')
  assert.equal(s.log(args(s.read())).ok, false)
  assert.equal(s.records.length, 0)
})
test('manual and automated checks agree, one record per confirmed revision', async () => {
  const s = new Desk(),
    r = args(s.read())
  await s.consent(r, allow)
  const z = s.log(r)
  assert(z.ok)
  assert.equal(z.record.recordId, 'RL-001')
  assert(!s.log(r).ok)
  assert(!(await s.consent(r, allow)))
  s.revise({ payee: 'RCV-2048' })
  assert.equal(s.read().decision, 'MATCH')
  assert.equal(s.read().revision, 2)
  const q = args(s.read())
  await s.consent(q, allow)
  assert(s.log(q).ok)
  const copy = s.records
  copy[0].quote.unit = 0
  assert.equal(s.records[0].quote.unit, 7900)
  assert.equal(s.records[1].decision, 'HOLD')
  assert.equal(s.restore(), true)
  assert.equal(s.read().decision, 'HOLD')
  assert.equal(s.restore(), false)
  assert.equal(s.records.length, 2)
})
test('all six declared actions register in the official runtime and reject extra input', () => {
  const reg = catalog(registerActions)
  const m = JSON.parse(readFileSync(new URL('../docs/agent-manifest.json', import.meta.url)))
  assert.deepEqual(
    [...reg.entries.values()].map((x) => x.name),
    m.actions.agentTools,
  )
  assert.equal(reg.catalog(scope).length, 6)
  for (const x of reg.entries.values())
    assert.throws(() => validateData(x.inputSchema, { untrusted: 'data' }))
  const r = read(reg, 'inspect_quote')
  assert.equal(r.execute({ id: 'QL-404' }).decision, 'MATCH')
  assert.equal(r.execute({ id: 'does-not-exist' }).ok, false)
  assert.equal(read(reg, 'price_delivery').execute({ id: 'QL-403' }).remainingBudget, '-$10.00')
  assert.equal(read(reg, 'check_optics').execute({ id: 'QL-402' }).passed, false)
})
test('peer reads never inspect the open tab or invoke a write', () => {
  const client = catalog(bridge)
  assert.equal(client.entries.size, 5)
  assert.equal(read(client, 'record_review'), undefined)
  desk.revise({ payee: mandate.payee })
  assert.equal(desk.read().decision, 'MATCH')
  assert.equal(read(client, 'inspect_quote').execute({ id: desk.active }).decision, 'HOLD')
  for (const a of client.entries.values()) {
    assert.equal(a.effect, 'read')
    assert.equal(a.availability, 'bridge')
  }
  desk.restore()
})
test('the runtime asks before recording and cancellation prevents the action', async () => {
  const registry = catalog(registerActions),
    entry = read(registry, 'record_review')
  const plan = [{ entry, args: args(desk.read()) }]
  let called = 0
  const refused = await registry.execute(
    plan,
    async (steps) => {
      called++
      assert.equal(steps[0].action, 'record_review')
      return false
    },
    'cancelled',
  )
  assert.equal(refused, null)
  assert.equal(called, 1)
  assert.equal(desk.records.length, 0)
  const ok = await registry.execute(
    plan,
    async (steps) => desk.consent(steps[0].arguments, allow),
    'confirmed',
  )
  assert.equal(desk.records.length, 1)
  assert.equal(ok[0].status, 'succeeded')
})
