# Latino Canon

[![Retrieval eval](https://github.com/ramirez-ai-labs/latino-canon/actions/workflows/eval-retrieval.yml/badge.svg)](https://github.com/ramirez-ai-labs/latino-canon/actions/workflows/eval-retrieval.yml)
[![Security audit](https://github.com/ramirez-ai-labs/latino-canon/actions/workflows/security-audit.yml/badge.svg)](https://github.com/ramirez-ai-labs/latino-canon/actions/workflows/security-audit.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Search ~490 Latino-led films and series the way you remember them - by title, person or a
half-remembered plot, in English or Spanish. Every AI step is tested, published, and checked by a
second AI or a person. It runs for $0 a month.**

AI learns from the data we give it: if our stories are missing from the data, they are missing from
the answers. Latino Canon decides on purpose what counts as Latino-led
([the inclusion policy](apps/ingest/src/seed/CRITERIA.md)), shows the reason behind every tag, and
publishes where its AI still falls short. It's a community project, tied to the
[AI Builders: LatinX Edition](https://rss.com/podcasts/ai-builders-latinx-edition/) podcast and Latino
AI Summit talks.

## Try it

- **Search the canon:** [latino-canon-web.ai-builders-studio-latinx.workers.dev](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/)
- **See where AI is used, live:** [How AI works here](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/how-ai-works) -
  a title's journey from editor to search result, a live search, and AI fact-checking AI
- **See how well it works:** the [Evals page](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/eval)
  publishes every test run, weak results included
- **Ask your AI assistant:** connect Claude, ChatGPT or Cursor to
  `https://latino-canon-mcp.ai-builders-studio-latinx.workers.dev/mcp` ([how](docs/MCP.md))
- **Tell us who's missing:** [suggest a title](https://github.com/ramirez-ai-labs/latino-canon/issues/new?template=suggest-a-title.yml)

## Start here

| You are… | Read |
|---|---|
| **At a talk, or new to AI** | [How AI works here](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/how-ai-works): [when it went wrong](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/how-ai-works#went-wrong) and [the 10-minute audit](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/how-ai-works#audit). Then the [Evals page](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/eval). No code needed. |
| **A hiring manager or recruiter** | [What this project demonstrates](docs/PORTFOLIO.md): one page, each skill linked to the code or PR behind it, with the number it moved |
| **A developer** | [Architecture](docs/ARCHITECTURE.md), then [Development](docs/DEVELOPMENT.md) (setup, tests, deploys) |
| **Building with AI assistants** | [The MCP server](docs/MCP.md): four read-only tools, no API key, and the eval that scores how models use them |
| **Here for the films** | [The inclusion policy](apps/ingest/src/seed/CRITERIA.md): what counts as Latino-led, with past rulings |

Every document, grouped by reader: [docs/README.md](docs/README.md).

## At a glance

| | |
|---|---|
| **AI jobs** | Search that reads meaning (EN + ES) · suggested inclusion tags · "why it matters" notes written from cited sources · a second AI that fact-checks each note · an MCP server for AI assistants |
| **How it's checked** | Search tested after every deploy against a golden set, with a gate on drops · notes published only when every claim is backed · tool use scored on 41 requests · results public on the [Evals page](https://latino-canon-web.ai-builders-studio-latinx.workers.dev/eval) |
| **Latest numbers (2026-12-18)** | Search recall@5 **0.812** on 104 test searches · note claims backed by a source **0.988** · assistant requests handled right **95%** |
| **Stack** | Four Cloudflare Workers (web, api, ingest, mcp) · Next.js 15 · Hono · D1 + FTS5 · Vectorize (`bge-m3`) · Workers AI (open Llama models) · all on the free tier |
| **Honest gaps** | Half-remembered plots in Spanish still miss too often; facet queries (genre, era) are the weakest type. Both are measured, not hidden. |

```mermaid
flowchart LR
  user([People]) --> web["web<br/>Next.js"]
  assistant([AI assistants]) --> mcp["mcp<br/>MCP server"]
  web --> api["api<br/>search · titles · curation agent"]
  mcp --> api
  api --> store[("D1 + FTS5 · Vectorize · KV")]
  api --> ai{{"Workers AI"}}
  tmdb[/"TMDB · OMDb"/] --> ingest["ingest<br/>classify → embed → note → fact-check"]
  ingest --> store
  ingest --> ai
  ingest --> review([Editor review queue])
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Status

**v1.9.0** ([release notes](https://github.com/ramirez-ai-labs/latino-canon/releases/tag/latino-canon-v1.9.0)): a streaming-style site, a page that shows every place AI touches the canon
and where it went wrong, and home rows that lead with editors' picks instead of popularity.
What's next is in [docs/ROADMAP.md](docs/ROADMAP.md); how it's run in production, with eleven real
incidents and their fixes, is in [docs/operations/monitoring.md](docs/operations/monitoring.md).

MIT licensed. Title data from [TMDB](https://www.themoviedb.org/) (this product uses the TMDB API but
is not endorsed or certified by TMDB) and awards from [OMDb](https://www.omdbapi.com/).
