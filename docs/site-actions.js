import { desk, ids, mandate, money } from './desk.js'
const recordSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', enum: ids, description: 'The active quote ID.' },
    revision: {
      type: 'integer',
      minimum: 1,
      maximum: 1000000,
      description: 'Revision from inspect_quote, without changes.',
    },
    decision: {
      type: 'string',
      enum: ['HOLD', 'MATCH'],
      description: 'Decision returned by inspect_quote for that revision.',
    },
  },
  required: ['id', 'revision', 'decision'],
  additionalProperties: false,
}
const quoteSchema = {
  type: 'object',
  properties: {
    id: {
      type: 'string',
      enum: ids,
      description: 'An optional quote id. Defaults to the active selection.',
    },
  },
  additionalProperties: false,
}
export function readActions(store, shared = false) {
  const definition = (name, description, inputSchema, execute) => ({
    name,
    description,
    inputSchema,
    effect: 'read',
    ...(shared ? { availability: 'bridge', callerOrigins: ['*'] } : {}),
    execute,
  })
  function current(id, domain) {
    const row = store.read(id)
    if (!row.ok) return row
    const checks = row.checks
      .filter((x) => !domain || x.domain === domain)
      .map(({ pass, label, code, required, offered, remedy }) => ({
        code,
        label,
        required,
        offered,
        pass,
        ...(pass ? {} : { remedy }),
      }))
    const extra =
      domain === 'terms'
        ? {
            quantity: row.quote.count,
            unitPrice: money(row.quote.unit),
            shipping: money(row.quote.freight),
            total: money(row.total),
            remainingBudget: money(row.headroom),
            currency: 'USD',
          }
        : {}
    const scope = shared ? 'Original public fixtures only' : 'This tab'
    const result = { scope, id: row.id, revision: row.revision }
    if (!domain) {
      const failures = checks.filter((c) => !c.pass)
      const evidence = failures
        .map((c) => c.label + ' requires ' + c.required + ', offered ' + c.offered)
        .join('. ')
      return {
        decision: row.decision,
        ...result,
        summary: row.decision + ' — ' + (evidence || 'All eight requirements passed.'),
        passCount: checks.length - failures.length,
        totalChecks: checks.length,
        failures,
        recorded: row.logged,
        active: row.id === store.active,
        ok: true,
      }
    }
    return { ...result, ok: true, domain, passed: checks.every((x) => x.pass), ...extra, checks }
  }
  return [
    definition(
      'list_quotes',
      'Read quote IDs, revisions, totals in cents and blocked fields for all four demo quotes. The bridge sees original samples only. Use inspect_quote for the final ruling.',
      { type: 'object', properties: {}, additionalProperties: false },
      () => ({
        ok: true,
        request: mandate.request,
        supplier: mandate.supplier,
        active: store.active,
        scope: shared ? 'Public examples at version 1. No access to the visitor page.' : 'Current tab only',
        quotes: store.list(),
      }),
    ),
    definition(
      'inspect_quote',
      'Run all eight checks. Return the decision, exact requirements, values, remedies and revision. Use this first on a decision or recording request.',
      quoteSchema,
      ({ id } = {}) => current(id),
    ),
    definition(
      'check_receiver',
      'Return the authorized and quoted destination IDs. A price match does not authorize a changed receiver.',
      quoteSchema,
      ({ id } = {}) => current(id, 'authority'),
    ),
    definition(
      'check_optics',
      'Check wavelength, bandwidth, diameter and peak transmission against the lab request. These are illustrative quoted numbers.',
      quoteSchema,
      ({ id } = {}) => current(id, 'optics'),
    ),
    definition(
      'price_delivery',
      'Recompute the landed cost including shipping. Return quantity, unit price, total, remaining budget and lead time.',
      quoteSchema,
      ({ id } = {}) => current(id, 'terms'),
    ),
  ]
}
export function registerActions(actions) {
  for (const d of readActions(desk))
    actions.register({
      ...d,
      execute: (args) => {
        const result = d.execute(args)
        if (typeof document !== 'undefined' && result.ok)
          document.dispatchEvent(
            new CustomEvent('relaylens-tool', { detail: { id: result.id || desk.active, tool: d.name } }),
          )
        return result
      },
    })
  actions.register({
    name: 'record_review',
    description:
      'On an explicit request, append the active review to this page’s session log after the user confirms. Pass the exact id, revision and decision from a fresh inspect_quote. Never purchases or sends anything. Unavailable to other sites.',
    effect: 'irreversible',
    availability: 'local-only',
    inputSchema: recordSchema,
    execute: (args) => desk.log(args),
  })
}
