/**
 * Opt-in live smoke test against https://plucklive.com.
 * These calls hit the real API, so they are skipped unless PLUCK_LIVE=1:
 *
 *   npm run test:live
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createPluckClient } from '../src/client.mjs';
import { buildTiktokLaunchKit } from '../src/workflow.mjs';

const live = process.env.PLUCK_LIVE === '1';
const client = createPluckClient({ timeoutMs: 30000 });

test('live: discovery manifest advertises x402 v2 on Base', { skip: !live }, async () => {
  const doc = await client.discovery('x402');
  assert.equal(doc.x402Version, 2);
  assert.equal(doc.network, 'eip155:8453');
  assert.ok(doc.resources.length >= 10);
});

test('live: product extract returns real facts', { skip: !live }, async () => {
  const out = await client.preview('shopify-extract', { url: 'https://plucklive.com/for/skincare' });
  assert.ok(out.title);
  assert.ok(Array.isArray(out.facts));
});

test('live: paid endpoint answers 402 with Base USDC terms', { skip: !live }, async () => {
  const out = await client.x402Challenge('shopify-extract', { url: 'https://plucklive.com/for/skincare' });
  assert.equal(out.status, 402);
  assert.equal(out.requirements.accepts[0].network, 'eip155:8453');
});

test('live: MCP tools/list exposes the ecommerce tools', { skip: !live }, async () => {
  const tools = await client.listMCPTools();
  const names = tools.map((t) => t.name);
  assert.ok(names.includes('extract_url_markdown'));
  assert.ok(names.includes('score_tiktok_hook'));
});

test('live: full TikTok launch kit builds end to end', { skip: !live }, async () => {
  const kit = await buildTiktokLaunchKit(client, { url: 'https://plucklive.com/for/matcha' });
  assert.ok(kit.product.title);
  assert.ok(kit.script.hooks.length > 0);
  assert.ok(kit.hooks.ranked.length > 0);
  assert.ok(kit.steps.every((s) => s.status === 'ok'));
});
