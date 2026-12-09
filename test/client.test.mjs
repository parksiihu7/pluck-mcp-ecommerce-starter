import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createPluckClient,
  decodePaymentRequired,
  parseSse,
  PluckApiError,
  PREVIEW_TOOLS,
  summarizeX402
} from '../src/client.mjs';
import { shortProductName, slugify, renderKitMarkdown } from '../src/workflow.mjs';

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers }
  });
}

test('preview GET builds the /api/v1 path and query string', async () => {
  const calls = [];
  const client = createPluckClient({
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return jsonResponse({ title: 'Matcha', priceUsd: 34 });
    }
  });

  const out = await client.preview('shopify-extract', { url: 'https://shop.example/products/matcha' });

  assert.equal(out.priceUsd, 34);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, 'https://plucklive.com/api/v1/shopify-extract');
  assert.equal(url.searchParams.get('url'), 'https://shop.example/products/matcha');
  assert.equal(calls[0].init.method, 'GET');
});

test('preview POST sends a JSON body for score-hooks-batch', async () => {
  let seen;
  const client = createPluckClient({
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return jsonResponse({ winner: { index: 1, hook: 'b' }, ranked: [] });
    }
  });

  await client.preview('score-hooks-batch', { hooks: ['a', 'b'], product: 'Matcha' });

  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.init.body), { hooks: ['a', 'b'], product: 'Matcha' });
});

test('unknown preview tool is rejected before any network call', async () => {
  const client = createPluckClient({ fetchImpl: async () => jsonResponse({}) });
  await assert.rejects(() => client.preview('nope', {}), /Unknown preview tool/);
});

test('HTTP errors surface as PluckApiError with status and body', async () => {
  const client = createPluckClient({
    fetchImpl: async () => jsonResponse({ error: 'missing url' }, { status: 400 })
  });

  await assert.rejects(
    () => client.preview('shopify-extract', {}),
    (err) => err instanceof PluckApiError && err.status === 400 && err.body.error === 'missing url'
  );
});

test('x402Challenge decodes the base64 payment-required header', async () => {
  const terms = {
    x402Version: 2,
    resource: { url: 'https://plucklive.com/api/x402/shopify-extract' },
    accepts: [{ scheme: 'exact', network: 'eip155:8453', amount: '5000' }]
  };
  const header = Buffer.from(JSON.stringify(terms)).toString('base64');
  const client = createPluckClient({
    fetchImpl: async () => jsonResponse({ x402Version: 2 }, { status: 402, headers: { 'payment-required': header } })
  });

  const out = await client.x402Challenge('shopify-extract', { url: 'https://plucklive.com' });

  assert.equal(out.status, 402);
  assert.equal(out.paid, false);
  assert.equal(out.requirements.accepts[0].network, 'eip155:8453');
  assert.equal(out.requirements.accepts[0].amount, '5000');
});

test('a paid response (200) is returned as the result instead of a challenge', async () => {
  const client = createPluckClient({
    fetchImpl: async () => jsonResponse({ title: 'paid result' })
  });
  const out = await client.x402Challenge('shopify-extract', { url: 'https://plucklive.com' });
  assert.equal(out.status, 200);
  assert.equal(out.paid, true);
  assert.equal(out.result.title, 'paid result');
});

test('describePaymentRequired tolerates garbage', () => {
  assert.equal(decodePaymentRequired(undefined), undefined);
  assert.equal(decodePaymentRequired('not-base64-json'), undefined);
});

test('summarizeX402 condenses a challenge to price, network, asset and payTo', () => {
  const summary = summarizeX402({
    x402Version: 2,
    resource: { url: 'https://plucklive.com/api/x402/shopify-extract', description: 'Shopify extract' },
    accepts: [
      {
        scheme: 'exact',
        network: 'eip155:8453',
        amount: '5000',
        asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        payTo: '0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228',
        maxTimeoutSeconds: 300
      }
    ]
  });

  assert.equal(summary.priceUsd, 0.005);
  assert.equal(summary.amountAtomic, '5000');
  assert.equal(summary.network, 'eip155:8453');
  assert.equal(summary.payTo, '0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228');
  assert.equal(summarizeX402(undefined), undefined);
});

test('parseSse returns the last JSON-RPC message of an event stream', () => {
  const sse = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n';
  assert.deepEqual(parseSse(sse), { jsonrpc: '2.0', id: 1, result: { ok: true } });
  assert.equal(parseSse('no events here'), undefined);
});

test('mcp tools/call unwraps the JSON text content block', async () => {
  const client = createPluckClient({
    fetchImpl: async () =>
      jsonResponse({
        jsonrpc: '2.0',
        id: 3,
        result: { content: [{ type: 'text', text: '{"title":"Matcha","wordCount":12}' }] }
      })
  });

  const out = await client.callMCPTool('extract_url_markdown', { url: 'https://plucklive.com/for/matcha' });
  assert.equal(out.data.title, 'Matcha');
});

test('PREVIEW_TOOLS entries declare a paid counterpart and a price', () => {
  for (const [tool, spec] of Object.entries(PREVIEW_TOOLS)) {
    assert.ok(spec.paidVersion.startsWith('/api/x402/'), `${tool} paidVersion`);
    assert.equal(typeof spec.priceUsd, 'number', `${tool} priceUsd`);
  }
});

test('shortProductName trims site suffixes, slugify is URL-safe', () => {
  assert.equal(
    shortProductName('Pluck for Matcha & Ceremonial Tea | Interactive AI TikTok Shop Host'),
    'Pluck for Matcha & Ceremonial Tea'
  );
  assert.equal(slugify('Ceremonial Uji Matcha — 100g'), 'ceremonial-uji-matcha-100g');
});

test('renderKitMarkdown includes the winner hook and the shot list', () => {
  const md = renderKitMarkdown({
    sourceUrl: 'https://shop.example/products/matcha',
    generatedAt: '2026-12-09T00:00:00.000Z',
    product: { title: 'Uji Matcha | Store', priceUsd: 34, currency: 'USD', facts: ['Stone-milled in Uji'] },
    seo: { seoGeoScore: 72, grade: 'C', fixes: ['Add llms.txt'] },
    host: { hostName: 'Aria', spokenIntro: 'Meet your matcha.' },
    hooks: { winner: { hook: 'This $34 matcha replaced my $7 latte', score: 2.34, verdict: 'viral' }, ranked: [] },
    script: { shots: [{ time: '0-3s', visual: 'Macro foam', spoken: 'Watch this', caption: 'Proof' }] }
  });

  assert.match(md, /# TikTok Shop launch kit — Uji Matcha/);
  assert.match(md, /Stone-milled in Uji/);
  assert.match(md, /This \$34 matcha replaced my \$7 latte/);
  assert.match(md, /### 0-3s/);
});
