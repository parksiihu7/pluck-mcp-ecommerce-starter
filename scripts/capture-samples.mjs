#!/usr/bin/env node
/**
 * Re-capture every sample in ./samples from live Pluck.
 * Run this whenever you want proof that the samples match today's API:
 *
 *   npm run samples
 *
 * Each file is the raw JSON returned by https://plucklive.com, plus
 * samples/index.json records the command, endpoint and latency per capture.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import { createPluckClient } from '../src/client.mjs';
import { buildTiktokLaunchKit } from '../src/workflow.mjs';

const OUT = new URL('../samples/', import.meta.url).pathname;
const client = createPluckClient({ timeoutMs: 30000 });

const productUrl = 'https://plucklive.com/for/matcha';
const index = { capturedAt: new Date().toISOString(), baseUrl: client.baseUrl, captures: [] };

async function capture(file, { endpoint, command, run }) {
  const started = Date.now();
  const value = await run();
  const latencyMs = Date.now() - started;
  await writeFile(join(OUT, file), `${JSON.stringify(value, null, 2)}\n`);
  index.captures.push({ file, endpoint, command, latencyMs });
  console.log(`captured ${file} (${latencyMs} ms)`);
  return value;
}

await mkdir(OUT, { recursive: true });

await capture('shopify-extract.json', {
  endpoint: 'GET /api/v1/shopify-extract',
  command: `node src/cli.mjs extract ${productUrl}`,
  run: () => client.preview('shopify-extract', { url: productUrl })
});

await capture('url-markdown.json', {
  endpoint: 'GET /api/v1/url-markdown',
  command: `node src/cli.mjs markdown ${productUrl}`,
  run: () => client.preview('url-markdown', { url: productUrl })
});

await capture('store-tech-stack.json', {
  endpoint: 'GET /api/v1/store-tech-stack',
  command: `node src/cli.mjs stack ${productUrl}`,
  run: () => client.preview('store-tech-stack', { url: productUrl })
});

await capture('seo-meta-audit.json', {
  endpoint: 'GET /api/v1/seo-meta-audit',
  command: `node src/cli.mjs audit ${productUrl}`,
  run: () => client.preview('seo-meta-audit', { url: productUrl })
});

await capture('product-pack.json', {
  endpoint: 'GET /api/v1/product-pack',
  command: `node src/cli.mjs host ${productUrl}`,
  run: () => client.preview('product-pack', { url: productUrl })
});

await capture('tiktok-script.json', {
  endpoint: 'GET /api/v1/tiktok-script',
  command: 'node src/cli.mjs script "Ceremonial Uji Matcha" --audience "matcha drinkers"',
  run: () => client.preview('tiktok-script', { product: 'Ceremonial Uji Matcha', audience: 'matcha drinkers' })
});

await capture('score-hooks-batch.json', {
  endpoint: 'POST /api/v1/score-hooks-batch',
  command: 'node src/cli.mjs hooks "Stop buying bitter brown matcha" "This $34 matcha replaced my $7 latte" --product "Uji Matcha"',
  run: () =>
    client.preview('score-hooks-batch', {
      hooks: ['Stop buying bitter brown matcha', 'This $34 matcha replaced my $7 latte'],
      product: 'Uji Matcha'
    })
});

await capture('x402-challenge.json', {
  endpoint: 'GET /api/x402/shopify-extract (unpaid → 402)',
  command: `node src/cli.mjs x402 shopify-extract url=${productUrl}`,
  run: async () => {
    const out = await client.x402Challenge('shopify-extract', { url: productUrl });
    return {
      status: out.status,
      paid: out.paid,
      requirements: out.requirements,
      note: 'Returned by the live endpoint without payment. To settle it, pay the x402 v2 requirements on Base and retry with the PAYMENT-SIGNATURE header (or send a Pluck Pro x-pluck-key).'
    };
  }
});

await capture('mcp-tools-list.json', {
  endpoint: 'POST /api/mcp (tools/list)',
  command: 'node src/cli.mjs mcp tools',
  run: () => client.listMCPTools()
});

const kit = await capture('tiktok-launch-kit.json', {
  endpoint: 'full workflow',
  command: `node src/cli.mjs kit ${productUrl}`,
  run: () => buildTiktokLaunchKit(client, { url: productUrl, audience: 'matcha drinkers' })
});

index.summary = {
  product: kit.product?.title,
  priceUsd: kit.product?.priceUsd,
  seoGeoScore: kit.seo?.seoGeoScore,
  winningHook: kit.hooks?.winner,
  steps: kit.steps
};

await writeFile(join(OUT, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log('captured index.json');
