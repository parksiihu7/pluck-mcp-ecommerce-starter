#!/usr/bin/env node
/**
 * pluck-kit — a tiny CLI over Pluck's free preview API, x402 challenge inspector
 * and MCP server.
 *
 *   node src/cli.mjs kit https://plucklive.com/for/matcha
 *   node src/cli.mjs extract https://plucklive.com/for/skincare
 *   node src/cli.mjs x402 shopify-extract url=https://plucklive.com/for/skincare
 *   node src/cli.mjs mcp tools
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';

import { createPluckClient, PREVIEW_TOOLS, PLUCK_BASE_URL, summarizeX402 } from './client.mjs';
import { buildTiktokLaunchKit, renderKitMarkdown, shortProductName, slugify } from './workflow.mjs';

const USAGE = `pluck-kit — Pluck ecommerce / TikTok Shop starter (${PLUCK_BASE_URL})

Usage:
  pluck-kit doctor                         Check manifests, preview API and MCP against live Pluck
  pluck-kit extract <url>                  Shopify/store product facts        (/api/v1/shopify-extract)
  pluck-kit markdown <url>                 Clean URL → Markdown + JSON-LD     (/api/v1/url-markdown)
  pluck-kit stack <url>                    Store platform, pixels, payments  (/api/v1/store-tech-stack)
  pluck-kit audit <url>                    Technical SEO + AI/GEO score      (/api/v1/seo-meta-audit)
  pluck-kit host <url>                     Grounded AI live-host pack        (/api/v1/product-pack)
  pluck-kit script <product> [--audience]  Hooks + 30s shot-by-shot script    (/api/v1/tiktok-script)
  pluck-kit hooks <hook...> [--product]    Score & rank up to 10 hooks        (/api/v1/score-hooks-batch)
  pluck-kit kit <url> [--product] [--audience] [--out <dir>]
                                           Full workflow → JSON + Markdown launch kit
  pluck-kit x402 <tool> [key=value ...]    Inspect the live x402 v2 402 terms  (/api/x402/<tool>)
  pluck-kit mcp tools                      List Pluck MCP tools               (/api/mcp tools/list)
  pluck-kit mcp call <tool> [--args <json>]  Call an MCP tool                 (/api/mcp tools/call)

Options:
  --compact        Print compact JSON instead of pretty JSON
  --summary        For x402, print only the priced terms (network, amount, asset, payTo)
  --api-key <key>  Pluck Pro key (or set PLUCK_API_KEY) for paid endpoints
  -h, --help       This help text

Examples:
  node src/cli.mjs kit https://plucklive.com/for/matcha --out ./out
  node src/cli.mjs x402 score-hook hook="Stop buying bitter matcha" product="Uji Matcha"
`;

function parseArgs(argv) {
  const flags = { _hooks: [] };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg === '--compact') {
      flags.compact = true;
    } else if (arg === '--summary') {
      flags.summary = true;
    } else if (arg === '--product') {
      flags.product = argv[++i];
    } else if (arg === '--audience') {
      flags.audience = argv[++i];
    } else if (arg === '--out') {
      flags.out = argv[++i];
    } else if (arg === '--api-key') {
      flags.apiKey = argv[++i];
    } else if (arg === '--args') {
      flags.args = argv[++i];
    } else if (arg === '--hook') {
      flags._hooks.push(argv[++i]);
    } else {
      positional.push(arg);
    }
  }
  return { flags, positional };
}

function printJson(value, flags) {
  console.log(JSON.stringify(value, null, flags.compact ? 0 : 2));
}

async function readJsonArg(raw) {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`--args must be valid JSON, got: ${raw}`);
  }
}

async function cmdDoctor(client) {
  const checks = [];
  const check = async (name, fn) => {
    const started = Date.now();
    try {
      const detail = await fn();
      checks.push({ name, ok: true, latencyMs: Date.now() - started, detail });
    } catch (err) {
      checks.push({ name, ok: false, latencyMs: Date.now() - started, error: err.message });
    }
  };

  await check('well-known/x402.json', async () => {
    const doc = await client.discovery('x402');
    return { x402Version: doc.x402Version, network: doc.network, endpoints: doc.resources?.length ?? 0 };
  });
  await check('well-known/mcp.json', async () => {
    const doc = await client.discovery('mcp');
    return { name: doc.name, version: doc.version, tools: doc.tools?.length ?? 0 };
  });
  await check('/api/v1/url-markdown', async () => {
    const out = await client.preview('url-markdown', { url: 'https://plucklive.com' });
    return { title: out.title, wordCount: out.wordCount };
  });
  await check('/api/v1/shopify-extract', async () => {
    const out = await client.preview('shopify-extract', { url: 'https://plucklive.com/for/skincare' });
    return { title: out.title, priceUsd: out.priceUsd };
  });
  await check('/api/x402/shopify-extract (402 challenge)', async () => {
    const out = await client.x402Challenge('shopify-extract', { url: 'https://plucklive.com/for/skincare' });
    const terms = out.requirements?.accepts?.[0] ?? {};
    return { status: out.status, network: terms.network, amountAtomic: terms.amount, asset: terms.asset };
  });
  await check('/api/mcp initialize', async () => {
    const { message } = await client.initializeMCP({ name: 'pluck-kit-doctor', version: '1.0.0' });
    return { serverInfo: message?.result?.serverInfo, protocolVersion: message?.result?.protocolVersion };
  });
  await check('/api/mcp tools/list', async () => {
    const tools = await client.listMCPTools();
    return { tools: tools.length, names: tools.map((t) => t.name) };
  });

  printJson({ baseUrl: client.baseUrl, checkedAt: new Date().toISOString(), checks }, { compact: false });
  const failed = checks.filter((c) => !c.ok);
  if (failed.length) {
    console.error(`\n${failed.length} check(s) failed.`);
    process.exitCode = 1;
  }
}

async function cmdKit(client, positional, flags) {
  const url = positional[0];
  if (!url) throw new Error('kit needs a public product URL');
  const kit = await buildTiktokLaunchKit(client, {
    url,
    product: flags.product,
    audience: flags.audience,
    hooks: flags._hooks
  });

  const outDir = resolve(flags.out || 'out');
  await mkdir(outDir, { recursive: true });
  const base = slugify(flags.product || shortProductName(kit.product?.title, 'kit'));
  const jsonPath = join(outDir, `${base}-kit.json`);
  const mdPath = join(outDir, `${base}-kit.md`);
  await writeFile(jsonPath, `${JSON.stringify(kit, null, 2)}\n`);
  await writeFile(mdPath, renderKitMarkdown(kit));

  printJson(
    {
      sourceUrl: kit.sourceUrl,
      product: shortProductName(kit.product?.title, url),
      priceUsd: kit.product?.priceUsd,
      seoGeoScore: kit.seo?.seoGeoScore,
      winner: kit.hooks?.winner,
      steps: kit.steps,
      wrote: [jsonPath, mdPath]
    },
    flags
  );
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { flags, positional } = parseArgs(rest);
  if (!command || command === 'help' || flags.help) {
    console.log(USAGE);
    return;
  }

  const client = createPluckClient({ apiKey: flags.apiKey });

  switch (command) {
    case 'doctor':
      return cmdDoctor(client);
    case 'extract':
      return printJson(await client.preview('shopify-extract', { url: positional[0] }), flags);
    case 'markdown':
      return printJson(await client.preview('url-markdown', { url: positional[0] }), flags);
    case 'stack':
      return printJson(await client.preview('store-tech-stack', { url: positional[0] }), flags);
    case 'audit':
      return printJson(await client.preview('seo-meta-audit', { url: positional[0] }), flags);
    case 'host':
      return printJson(await client.preview('product-pack', { url: positional[0] }), flags);
    case 'script':
      return printJson(
        await client.preview('tiktok-script', { product: positional[0], audience: flags.audience }),
        flags
      );
    case 'hooks': {
      const hooks = flags._hooks.length ? flags._hooks : positional;
      if (!hooks.length) throw new Error('hooks needs at least one hook string');
      return printJson(await client.preview('score-hooks-batch', { hooks: hooks.slice(0, 10), product: flags.product }), flags);
    }
    case 'kit':
      return cmdKit(client, positional, flags);
    case 'x402': {
      const tool = positional[0];
      if (!tool) throw new Error(`x402 needs a tool name. Known: ${Object.keys(PREVIEW_TOOLS).join(', ')}`);
      const params = Object.fromEntries(
        positional.slice(1).map((pair) => {
          const idx = pair.indexOf('=');
          return idx === -1 ? [pair, true] : [pair.slice(0, idx), pair.slice(idx + 1)];
        })
      );
      const out = await client.x402Challenge(tool, params);
      if (flags.summary) {
        return printJson(
          { status: out.status, paid: out.paid, terms: summarizeX402(out.requirements) },
          flags
        );
      }
      return printJson(out, flags);
    }
    case 'mcp': {
      const sub = positional[0] || 'tools';
      if (sub === 'tools') return printJson(await client.listMCPTools(), flags);
      if (sub === 'call') {
        const tool = positional[1];
        if (!tool) throw new Error('mcp call needs a tool name');
        return printJson(await client.callMCPTool(tool, await readJsonArg(flags.args)), flags);
      }
      throw new Error(`Unknown mcp subcommand "${sub}" (use "tools" or "call")`);
    }
    default:
      console.error(`Unknown command "${command}".\n`);
      console.log(USAGE);
      process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(`error: ${err.message}`);
  if (err.body) console.error(JSON.stringify(err.body, null, 2));
  process.exitCode = 1;
});
