# RelayLens

[Open the live review desk](https://rainy321.github.io/relaylens-lab/) · [Agent manifest](docs/agent-manifest.json) · [Network JSON](docs/relaylens.network.json) · [Review logic](docs/desk.js)

A fluorescence lab orders eight optical filters. Two quotes come back at the same delivered price. Only one uses the approved receiver. A cheaper offer shifts the center wavelength from 525 to 536 nm.

RelayLens turns the handoff between a lab engineer and a purchasing team into an inspectable browser workflow. An agent can ask questions, call specialists and propose a local record. Eight deterministic checks decide whether an offer matches. No real supplier, payment, instrument control or order system is connected.

![The spectral comparison for quote QL-402 highlights two mismatches](images/relaylens-optics.png)

## Try it in 90 seconds

1. Start on **QL-401**. Seven checks pass, including the $654 total. Compare the authorized and offered receiver IDs.
2. Choose **QL-402**. Inspect the passband overlay and the two failed optical limits. Curves are illustrations calculated from quoted center, width and peak values.
3. Choose **Edit offer → Use approved values → Recheck quote**. The purchase request stays fixed. The revision increases.
4. Select **Record match** and cancel. The log stays empty. Repeat and confirm, then export the record as JSON.
5. Open **Ask agents**. Try the receiver, optics and terms tools directly without a key. Expand the recorded model run for an example from an actual local inference session.

All data is synthetic. Leave provider settings empty to try every manual review action. For live chat, use the browser runtime’s AI model settings to choose your own compatible provider. Your provider receives your questions and the tool response data. Its usage limits and fees apply. Never paste credentials into the conversation. A page reload resets the demo ledger and edited fixtures.

## How the agents interact

The [Open Agentic Web network](docs/relaylens.hocon) starts at `review_guide`. The guide can inspect all eight checks and ask `optical_reviewer` or `terms_reviewer` for detail. All three use the same functions as the visible UI.

| Capability | Effect | Local page | External site |
| --- | --- | --- | --- |
| `list_quotes`, `inspect_quote` | Read | Current tab | Original examples only |
| `check_optics`, `check_receiver`, `price_delivery` | Read | Current tab | Original examples only |
| `record_review` | Append to the session log | Requires a fresh confirmation | Unavailable |

The runtime exposes these names to models with a `website_` prefix. A peer can resolve the network reference **https://rainy321.github.io/relaylens-lab/relaylens** by retrieving the manifest from its parent directory. The [bridge](docs/bridge/bridge-actions.js) constructs a fresh read-only desk. A visitor's session, changes and history cannot be queried through that adapter.

The guide must provide the quote ID, its current revision and the computed decision before a write. The page verifies them both before and after the user confirms, consumes the approval once, and rejects a second entry for the same revision. The only supported write adds a record to the local page. This is a demonstration of workflow integrity, not authentication of a real supplier.

### A useful mistake

In a local test a small model called the correct tool and then described a changed receiver as a match. The write check refused a contradictory decision. That led to a shorter tool response with an explicit decision and failed fields, and a persistent evidence strip above the chat. The model’s text is advisory. The [captured example](docs/sample-run.json) shows a later successful two-call run. It is labelled separately from live chat. Responses can still vary by model.

## Run and verify

Node.js 24 or newer. No package installation is needed.

```sh
npm test
npm run verify
npm start
```

Open [the local desk](http://127.0.0.1:17375/). The test suite covers eight policy limits, stale revisions, cancellation, replay, conflicting agent instructions, runtime schema checks and read-only peer isolation. The CLI verifies the exported network and registers the site actions with the reference implementation.

For an optional live smoke test, start a local OpenAI-compatible llama.cpp server with Qwen3-0.6B and alias `qwen3-0.6b` at `127.0.0.1:19841/v1`. Leave the web server running and use a separate terminal.

```sh
node scripts/verify.mjs --live
node scripts/verify.mjs --live --optics
```

The checks use a public test string against the loopback server only. The first verifies both receiver IDs and the hold decision. The second exercises specialist delegation and checks the two out-of-range values. These are live integration checks and a weak model can fail them. The decision checks never depend on that model.

### Rebuild the published artifacts

The network generator writes the HOCON input and the agent manifest. To rebuild the network JSON, bridge and discovery files, use the [challenge's builder](https://github.com/cognizant-ai-labs/agentic-web/tree/a5efcf59148eebb7f37a97874532f9f6d03637df) checked out in a sibling directory named `reference`.

```sh
node scripts/network.mjs
node ../reference/skills/agentify-website/scripts/build_network.mjs docs/relaylens.hocon --manifest docs/agent-manifest.json
node ../reference/conformance/check_site.mjs https://rainy321.github.io/relaylens-lab/
```

The last command is the organizers' independent checker. See its [documentation](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) for browser and optional provider requirements. A file-only check does not include the page check.

## Provenance

Created for the Open Agentic Web Challenge with AI assistance in development, testing and documentation. The request, suppliers, receiver IDs and cases are fictional. The illustration uses a super-Gaussian profile and should never substitute for a measured spectrum. See [NOTICE](NOTICE.md) for the upstream runtime, license and modifications. No employer code or internal data is used.
