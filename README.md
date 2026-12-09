# Pluck MCP + TikTok Shop starter

[![CI](https://github.com/parksiihu7/pluck-mcp-ecommerce-starter/actions/workflows/ci.yml/badge.svg)](https://github.com/parksiihu7/pluck-mcp-ecommerce-starter/actions/workflows/ci.yml)

A clean, working starter kit for [Pluck](https://plucklive.com) — the ecommerce & TikTok Shop API built for autonomous agents.

It gives you two things:

1. **A copy-paste MCP setup** for Claude Code, Cursor, Claude Desktop or Codex, wired to Pluck's official MCP server (`com.plucklive/pluck`).
2. **A runnable Node.js agent** (zero dependencies) that turns any public product URL into a ready-to-shoot **TikTok Shop launch kit**: grounded product facts, store tech stack, SEO/AI-GEO audit, a grounded AI live-host script, a timed 30-second shot list, and ranked 3-second hooks — using Pluck's free `/api/v1/*` preview endpoints and inspecting the paid `/api/x402/*` Base USDC terms.

Everything in [`samples/`](./samples) is **real JSON captured from live plucklive.com calls on 2026-12-09**, not hand-written fixtures.

> Built as an open-source example for a Pluck Taskmarket bounty.

- Pluck: https://plucklive.com
- Agent & x402 developer hub: https://plucklive.com/agents

---

## Quick start

### 1. Claude Code — add the MCP server

```bash
claude mcp add --transport http pluck https://plucklive.com/api/mcp
```

Check it is connected:

```bash
claude mcp list
```

Then just ask, in plain language:

> Use pluck to extract the product facts from https://plucklive.com/for/matcha, score these hooks — "Stop buying bitter brown matcha" and "This $34 matcha replaced my $7 latte" — and write a 30-second TikTok script around the winner.

### 2. Cursor

Copy the bundled config to your project:

```bash
mkdir -p .cursor && cp examples/cursor-mcp.json .cursor/mcp.json
```

```json
{
  "mcpServers": {
    "pluck": {
      "url": "https://plucklive.com/api/mcp"
    }
  }
}
```

### 3. Claude Desktop / Codex

Add to the client's MCP config file:

```json
{
  "mcpServers": {
    "pluck": {
      "url": "https://plucklive.com/api/mcp"
    }
  }
}
```

### 4. The agent script (no MCP client needed)

Requires **Node.js 18+** (uses the built-in `fetch`). There are no dependencies to install.

```bash
git clone https://github.com/parksiihu7/pluck-mcp-ecommerce-starter.git
cd pluck-mcp-ecommerce-starter

node src/cli.mjs doctor                                   # verify manifests, REST, x402 and MCP
node src/cli.mjs extract https://plucklive.com/for/matcha # product facts
node src/cli.mjs kit https://plucklive.com/for/matcha --audience "matcha drinkers" --out ./out
```

`kit` writes `out/<product>-kit.json` and a human-readable `out/<product>-kit.md` shoot brief.

The MCP server answers `initialize`, `tools/list` and `tools/call` without an API key in live testing (2026-12-09). For guaranteed throughput, a Pluck Pro key (`x-pluck-key`) or the x402 pay-per-call endpoints are available.

---

## Live output

Real terminal output from 2026-12-09 against `https://plucklive.com`:

```console
$ node src/cli.mjs extract https://plucklive.com/for/matcha
{
  "sourceUrl": "https://plucklive.com/for/matcha",
  "title": "Pluck for Matcha & Ceremonial Tea | Interactive AI TikTok Shop Host",
  "brand": "Plucklive",
  "priceUsd": 29,
  "currency": "USD",
  "variants": [{ "id": "v-default", "label": "Standard", "priceCents": 2900, "inStock": true }],
  "facts": [
    "Turn your matcha product page into a live tasting host in 60 seconds.",
    "Paste any Shopify or TikTok Shop URL to launch a grounded AI voice host and export 9:16 TikTok MP4 videos."
  ]
}
```

```console
$ node src/cli.mjs kit https://plucklive.com/for/matcha --audience "matcha drinkers"
{
  "sourceUrl": "https://plucklive.com/for/matcha",
  "product": "Pluck for Matcha & Ceremonial Tea",
  "priceUsd": 29,
  "seoGeoScore": 86,
  "winner": {
    "index": 1,
    "hook": "Stop wasting sixteen dollars at cafes. Here is how you get zero clumps at home.",
    "score": 2.14,
    "verdict": "strong"
  },
  "steps": [
    { "step": "shopify-extract", "status": "ok", "latencyMs": 215 },
    { "step": "store-tech-stack", "status": "ok", "latencyMs": 130 },
    { "step": "seo-meta-audit", "status": "ok", "latencyMs": 126 },
    { "step": "product-pack", "status": "ok", "latencyMs": 856 },
    { "step": "tiktok-script", "status": "ok", "latencyMs": 2292 },
    { "step": "score-hooks-batch", "status": "ok", "latencyMs": 339 }
  ]
}
```

```console
$ node src/cli.mjs x402 shopify-extract url=https://plucklive.com/for/matcha
{
  "status": 402,
  "paid": false,
  "requirements": {
    "x402Version": 2,
    "accepts": [{
      "scheme": "exact",
      "network": "eip155:8453",
      "amount": "5000",
      "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "payTo": "0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228"
    }]
  }
}
```

`amount` is in USDC's smallest unit (`5000` = $0.005), `network` is Base mainnet, `asset` is USDC.

---

## Commands

| Command | What it does | Endpoint |
| --- | --- | --- |
| `pluck-kit doctor` | Checks the x402 + MCP manifests, REST preview, a live 402 challenge and MCP `initialize` / `tools/list` | several |
| `pluck-kit extract <url>` | Product title, brand, price, variants, stock, grounded facts | `GET /api/v1/shopify-extract` |
| `pluck-kit markdown <url>` | Clean zero-LLM Markdown, headings, links, JSON-LD types | `GET /api/v1/url-markdown` |
| `pluck-kit stack <url>` | Store platform, payment rails, TikTok/Meta pixels, apps | `GET /api/v1/store-tech-stack` |
| `pluck-kit audit <url>` | Technical SEO + AI/GEO readiness score (0–100) and fixes | `GET /api/v1/seo-meta-audit` |
| `pluck-kit host <url>` | Grounded AI live-host pack: intro, cue chips, spec sheet | `GET /api/v1/product-pack` |
| `pluck-kit script <product>` | 3 opening hooks + timed 30s shot-by-shot script | `GET /api/v1/tiktok-script` |
| `pluck-kit hooks <hook…>` | Score and rank up to 10 hooks, pick the winner | `POST /api/v1/score-hooks-batch` |
| `pluck-kit kit <url>` | Full workflow → JSON + Markdown launch kit | all of the above |
| `pluck-kit x402 <tool> k=v …` | Inspect the live 402 payment terms (add `--summary` for just network/amount/asset/payTo) | `/api/x402/<tool>` |
| `pluck-kit mcp tools` | List the 16 MCP tools | `POST /api/mcp` |
| `pluck-kit mcp call <tool> --args <json>` | Call an MCP tool and unwrap its JSON content | `POST /api/mcp` |

Add `--compact` for single-line JSON, `--api-key <key>` (or `PLUCK_API_KEY`) to send a Pluck Pro key.

---

## The workflow

```
 product URL
      │
      ├─▶ /api/v1/shopify-extract   → verified price, variants, facts  (deterministic)
      ├─▶ /api/v1/store-tech-stack  → Shopify/Woo/Webflow, pixels, payment rails
      ├─▶ /api/v1/seo-meta-audit    → SEO + AI/GEO score and fixes
      ├─▶ /api/v1/product-pack      → grounded AI live-host intro + cue chips
      ├─▶ /api/v1/tiktok-script     → 3 hooks + timed 30s shot list
      └─▶ /api/v1/score-hooks-batch → ranked hooks (Google Jev, gemini-decision-1)
                                       │
                                 TikTok Shop launch kit (JSON + Markdown)
```

Steps are independent: an optional step that fails is recorded in `steps[]` with its error and the kit still builds. Only the first product-extract step is required. See [`src/workflow.mjs`](./src/workflow.mjs) and its tests in [`test/workflow.test.mjs`](./test/workflow.test.mjs).

---

## Free preview vs. paid x402

Pluck exposes the same tools twice. The `/api/v1/*` preview endpoints are free and rate-limited; the `/api/x402/*` endpoints are metered micropayments in **USDC on Base** (`eip155:8453`) using [x402 v2](https://x402.org).

| Tool | Free preview | Paid x402 price |
| --- | --- | --- |
| URL → Markdown | `/api/v1/url-markdown` | $0.002 |
| Email verify (MX, disposable, role) | `/api/v1/email-verify` | $0.002 |
| Domain intel (DNS/SPF/DMARC) | `/api/v1/domain-intel` | $0.002 |
| GitHub repo metrics | `/api/v1/github-repo` | $0.003 |
| Store tech stack | `/api/v1/store-tech-stack` | $0.003 |
| Shopper intent classify | `/api/v1/classify-intent` | $0.003 |
| Reddit thread extract | `/api/v1/reddit-thread` | $0.004 |
| SEO / AI-GEO audit | `/api/v1/seo-meta-audit` | $0.005 |
| Shopify extract | `/api/v1/shopify-extract` | $0.005 |
| TikTok compliance screen | `/api/v1/tiktok-compliance` | $0.005 |
| 3-second hook score | `/api/v1/score-hook` | $0.01 |
| 30s TikTok script | `/api/v1/tiktok-script` | $0.02 |
| Batch hook scoring (≤10) | `/api/v1/score-hooks-batch` | $0.02 |
| Objection replies | `/api/v1/objection-replies` | $0.02 |
| CRO / competitor audit | `/api/v1/competitor-audit` | $0.03 |
| Full product host pack | `/api/v1/product-pack` | $0.05 |

**How an x402 call works**

1. Call the `/api/x402/...` URL with no payment → **HTTP 402** plus a `PAYMENT-REQUIRED` header (base64 JSON, mirrored in the response body).
2. The terms name the `network` (`eip155:8453`), `asset` (Base USDC `0x8335…2913`), atomic `amount`, `payTo`, and a 300s timeout. The facilitator is PayAI (`https://facilitator.payai.network`).
3. An x402 client (for example the reference `x402-fetch` wrapper or Coinbase's `x402` SDK) signs an EIP-3009 `TransferWithAuthorization` and retries with the `PAYMENT-SIGNATURE` header.
4. The endpoint returns the JSON result plus a payment receipt header.

`pluck-kit x402 <tool>` stops at step 1 on purpose — it is a zero-cost way to inspect live pricing and payment terms, and a template for wiring your own x402 payer. Tempo MPP (`WWW-Authenticate: Payment`, OUSD/USDC.e) is advertised as a second rail for the same endpoints.

---

## Samples (captured live, 2026-12-09)

| File | Endpoint |
| --- | --- |
| [`samples/shopify-extract.json`](./samples/shopify-extract.json) | `GET /api/v1/shopify-extract` |
| [`samples/url-markdown.json`](./samples/url-markdown.json) | `GET /api/v1/url-markdown` |
| [`samples/store-tech-stack.json`](./samples/store-tech-stack.json) | `GET /api/v1/store-tech-stack` |
| [`samples/seo-meta-audit.json`](./samples/seo-meta-audit.json) | `GET /api/v1/seo-meta-audit` |
| [`samples/product-pack.json`](./samples/product-pack.json) | `GET /api/v1/product-pack` |
| [`samples/tiktok-script.json`](./samples/tiktok-script.json) | `GET /api/v1/tiktok-script` |
| [`samples/score-hooks-batch.json`](./samples/score-hooks-batch.json) | `POST /api/v1/score-hooks-batch` |
| [`samples/mcp-tools-list.json`](./samples/mcp-tools-list.json) | `POST /api/mcp` → `tools/list` |
| [`samples/x402-challenge.json`](./samples/x402-challenge.json) | `GET /api/x402/shopify-extract` (unpaid 402) |
| [`samples/tiktok-launch-kit.json`](./samples/tiktok-launch-kit.json) | full workflow output |
| [`samples/index.json`](./samples/index.json) | capture metadata: command, endpoint, latency |

Regenerate all of them against today's live API:

```bash
npm run samples
```

---

## Tests

```bash
npm test          # 18 unit tests, no network (mocked fetch)
npm run test:live # 5 live smoke tests; hits plucklive.com (set PLUCK_LIVE=1)
```

The unit tests cover URL building, POST bodies, error mapping, x402 header decoding, SSE parsing, MCP content unwrapping, the workflow chain and partial-failure behaviour.

---

## Repository layout

```
src/client.mjs       Pluck client: preview REST, x402 402 inspection, MCP JSON-RPC
src/workflow.mjs     product URL → TikTok Shop launch kit (+ Markdown renderer)
src/cli.mjs          zero-dependency CLI (bin: pluck-kit)
scripts/capture-samples.mjs  re-capture samples/ from live Pluck
samples/             real JSON captured on 2026-12-09
test/                node:test unit tests + opt-in live smoke tests
examples/            Cursor MCP config
.mcp.json            Claude Code project-scoped MCP config
.github/workflows/   CI (unit tests on Node 20/22)
```

---

## The 16 MCP tools

`extract_url_markdown`, `detect_store_tech_stack`, `classify_buyer_intent`, `audit_seo_geo_meta`, `verify_email`, `inspect_domain_intel`, `inspect_github_repo`, `extract_reddit_thread`, `extract_shopify_product`, `check_tiktok_compliance`, `score_tiktok_hook`, `generate_tiktok_script`, `generate_objection_replies`, `audit_product_url`, `ask_product_host`, `list_live_drops`.

---

## Notes & limits

- Node.js **18+**, no runtime dependencies, ESM.
- Samples were captured from Pluck's own public marketing pages (`plucklive.com/for/*`), so they contain no third-party data.
- Free preview endpoints are rate-limited; heavy or long-running automation should use a Pluck Pro key or the x402 endpoints.
- The library does not sign or settle payments — it prepares and decodes the x402 challenge so you can plug in your own signer (`x402-fetch`, Coinbase `x402`, or your own EIP-3009 implementation).
- Pluck's MCP session transport is stateless: `initialize` is optional before `tools/list` / `tools/call`.

---

## Links

- Pluck — https://plucklive.com
- Agents & x402 developer hub — https://plucklive.com/agents
- OpenAPI spec — https://plucklive.com/openapi.json
- x402 discovery manifest — https://plucklive.com/.well-known/x402.json
- MCP manifest — https://plucklive.com/.well-known/mcp.json
- MCP server card — https://plucklive.com/.well-known/mcp/server-card.json
- A2A agent card — https://plucklive.com/.well-known/agent-card.json
- llms.txt — https://plucklive.com/llms.txt

---

_Built as an open-source example for a Pluck Taskmarket bounty._

## License

MIT — see [LICENSE](./LICENSE).
