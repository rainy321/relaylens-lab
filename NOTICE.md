# Third-party notices

RelayLens uses the browser runtime and generated action bridge supplied for the Open Agentic Web Challenge by Cognizant AI Labs and its contributors. The source version is [cognizant-ai-labs/agentic-web at a5efcf5](https://github.com/cognizant-ai-labs/agentic-web/tree/a5efcf59148eebb7f37a97874532f9f6d03637df/skills/agentify-website/runtime). The runtime in turn incorporates the nsDeploy browser runtime. Its upstream [README](docs/runtime/README.md), copyright notices, [runtime license](docs/runtime/LICENSE.txt) and the [repository license](THIRD-PARTY-LICENSE.txt) are included. The upstream license is Apache 2.0.

The files under `docs/runtime` are upstream code except for the two RelayLens modifications below. Each modified file has a notice at its beginning.

- `byok.js` scopes provider setup to tab session storage under a project-specific prefix. It disables cookie mirroring and removes local storage use for the setup.
- `ui.js` explains the session lifetime and handles a final-answer delimiter returned by some local model adapters.

`docs/bridge/action-bridge.html` and the discovery descriptors were emitted by the upstream build script. The page, desk state, review rules, charts, test cases, network definitions, page adapters and bridge reader definitions are specific to RelayLens. Nothing here implies endorsement by an SDK maintainer or sponsor.
