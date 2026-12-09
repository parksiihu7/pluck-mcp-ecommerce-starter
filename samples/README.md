# Samples

Real JSON captured from **https://plucklive.com** on **2026-12-09** by running this repo's own code:

```bash
npm run samples
```

Each file is the raw API response written by [`scripts/capture-samples.mjs`](../scripts/capture-samples.mjs).
`samples/index.json` records the command, endpoint and latency for every capture, plus a workflow
summary (product, price, SEO score, winning hook).

| File | What it proves |
| --- | --- |
| `shopify-extract.json` | Free product extraction returns verified price, variants, stock and grounded facts |
| `url-markdown.json` | Zero-LLM URL → Markdown with headings, links and JSON-LD types |
| `store-tech-stack.json` | Storefront platform / payment / pixel detection |
| `seo-meta-audit.json` | SEO + AI/GEO readiness score with concrete fixes |
| `product-pack.json` | Grounded AI live-host intro, cue chips, verified facts |
| `tiktok-script.json` | Three opening hooks and a timed 30-second shot list |
| `score-hooks-batch.json` | Ranked hooks from Google Jev (`gemini-decision-1`) |
| `mcp-tools-list.json` | The 16 tools the MCP server advertises over `/api/mcp` |
| `x402-challenge.json` | The live 402 payment terms (Base USDC, atomic amount, payTo) |
| `tiktok-launch-kit.json` | The full workflow output, including per-step latency |

Re-running `npm run samples` replaces every file with a fresh capture and a new timestamp in
`index.json`, so the samples can never drift silently from the live API.
