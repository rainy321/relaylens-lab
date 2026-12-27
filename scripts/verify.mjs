import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { Engine } from '../docs/runtime/engine.js'
import { AgentNetwork, validateNetwork } from '../docs/runtime/kernel.js'
import { registerActions } from '../docs/site-actions.js'
import { registerActions as registerPublic } from '../docs/bridge/bridge-actions.js'
const fromDocs = async (name) =>
  JSON.parse(await readFile(new URL('../docs/' + name, import.meta.url), 'utf8'))
const [m, net, links, bridge] = await Promise.all(
  ['agent-manifest.json', 'relaylens.network.json', 'links.json', 'bridge/agent-manifest.json'].map(
    fromDocs,
  ),
)
const entry = m.networks[0]
const network = new AgentNetwork(net, entry.name)
assert.deepEqual(validateNetwork(network).errors, [])
assert.equal(network.findFrontMan(), entry.front_man)
assert.equal(links.version, 1)
assert.equal(bridge.actions.module, './bridge-actions.js')
const local = [],
  peer = []
registerActions({ register: (x) => local.push(x) })
registerPublic({ register: (x) => peer.push(x) })
assert.deepEqual(
  local.map((x) => x.name),
  m.actions.agentTools,
)
assert.deepEqual(
  peer.map((x) => x.name),
  local.filter((x) => x.effect === 'read').map((x) => x.name),
)
assert(
  net.tools.every((t) => !t.toolbox || m.actions.agentTools.includes(t.toolbox.replace(/^website_/, ''))),
)
console.log('Checked network, front agent, tools and public bridge.')
if (process.argv.includes('--live')) {
  // This integration test calls the same pure runtime as the web page. Instead
  // of importing a browser URL from Node, attach the same site actions directly.
  const base = 'http://127.0.0.1:17375'
  const router = 'http://127.0.0.1:19841/v1'
  const engine = new Engine({
    originUrl: base,
    byokKey: 'local-fixture',
    routerOverride: router,
    modelOverride: 'qwen3-0.6b',
  })
  const comp = await engine._compile(base, m, entry, { isTop: true })
  assert.equal(comp.llm.baseUrl, router)
  engine.top = { base, manifest: m, ...comp }
  registerActions({ register: (d) => engine.actions.register({ base, network: entry.name }, d) })
  const optics = process.argv.includes('--optics')
  const q = optics
    ? 'Ask optical_reviewer to check the optics of QL-402. Which values fail?'
    : 'Use inspect_quote for QL-401. Briefly report the decision and both receiver IDs.'
  const result = await engine.run(q + ' /no_think')
  const answer = result.split('</think>').at(-1).trim()
  const events = engine.trace.events
  const tools = events.filter((x) => x.kind === 'tool_result').map((x) => x.tool)
  const calls = events.filter((x) => x.kind === 'model_call' && x.phase === 'start').length
  const agents = events
    .filter((x) => x.kind === 'agent' && x.phase === 'start')
    .map((x) => x.agent || x.name)
  console.log('Local trace', { agents, tools, calls })
  assert(!answer.includes('<think>') && answer.length < 900)
  console.log('Model output', answer.slice(0, 420))
  if (!optics) {
    assert(tools.includes('website_inspect_quote'))
    for (const term of ['HOLD', 'RCV-2048', 'RCV-2084']) assert(answer.toUpperCase().includes(term))
  } else {
    assert(tools.includes('website_check_optics'))
    assert(answer.includes('536') && answer.includes('40'))
  }
  console.log('Checked values match the selected demo case.')
  if (process.argv.includes('--capture') && !optics) {
    const packet = { model: 'Qwen3-0.6B · llama.cpp', question: q, answer, tools, calls }
    await writeFile(
      new URL('../docs/sample-run.json', import.meta.url),
      JSON.stringify(packet, null, 2) + '\n',
    )
  }
}
