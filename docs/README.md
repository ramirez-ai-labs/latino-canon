# Latino Canon docs

Grouped by who's reading. Start with your row; each doc links onward.

## Talk audiences and anyone new to AI

No code needed - these are pages on the live site.

- [How AI works here](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/how-ai-works) - every AI job, a live search, and AI fact-checking AI
- [Evals](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/eval) - every test result, weak ones included
- [About](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/about) - how a title qualifies, and where each fact comes from

## Hiring managers and recruiters

- [PORTFOLIO.md](PORTFOLIO.md) - the skills this project shows, each linked to code or a PR, with the number it moved
- [EVALS.md](EVALS.md) - how the search and groundedness numbers got where they are, with dates
- [operations/monitoring.md](operations/monitoring.md) - eleven real production incidents: cause, fix, and the guard added

## Developers

| Doc | What's in it |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | The four Workers, why each piece of the stack, the "Latino-focused" model, repo layout |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Local setup, running evals, CI, deploys, adding a title |
| [API.md](API.md) | Public API (also live as [Swagger UI](https://latino-canon-api.ai-builders-studio-latinx.workers.dev/docs)) |
| [INGEST.md](INGEST.md) · [INGEST_API.md](INGEST_API.md) | The ingest pipeline, and its admin API behind a token |
| [MCP.md](MCP.md) | The MCP server: tools, design, costs, and its tool-selection eval |
| [operations/BUDGET.md](operations/BUDGET.md) | The free-tier limits and the shared Workers AI neuron budget |
| [operations/monitoring.md](operations/monitoring.md) | Runbook and incident history |
| [operations/BRANCH_PROTECTION_SETUP.md](operations/BRANCH_PROTECTION_SETUP.md) | Protecting `main` |
| [../.github/WORKFLOWS.md](../.github/WORKFLOWS.md) | Every GitHub Actions workflow and what triggers it |
| [../infra/README.md](../infra/README.md) | Creating the Cloudflare resources and secrets |
| [../CLAUDE.md](../CLAUDE.md) | Rules for AI coding agents working in this repo (also a dense summary for humans) |

## Policy and design

- [../apps/ingest/src/seed/CRITERIA.md](../apps/ingest/src/seed/CRITERIA.md) - the inclusion policy, with past rulings
- [ADULT_CONTENT_POLICY.md](ADULT_CONTENT_POLICY.md) - how mature content is handled
- [design/IDENTITY_DIRECTIONS.md](design/IDENTITY_DIRECTIONS.md) - the visual identity and the directions considered
- [design/AGENTIC_CURATION_V2.md](design/AGENTIC_CURATION_V2.md) - the next curation agent, and the eval gate it must pass
- [design/WHERE_TO_WATCH.md](design/WHERE_TO_WATCH.md) - where-to-watch design

## Plans and history

- [ROADMAP.md](ROADMAP.md) - design philosophy and the prioritized backlog
- [archive/](archive/) - development logs and superseded docs, kept for the record
