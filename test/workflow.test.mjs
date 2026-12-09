import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTiktokLaunchKit } from '../src/workflow.mjs';

const canned = {
  'shopify-extract': { url: 'x', title: 'Uji Matcha | Store', priceUsd: 34, currency: 'USD', facts: ['Stone-milled'] },
  'store-tech-stack': { platform: 'Shopify', payments: ['Shop Pay'], pixelsAndAnalytics: ['TikTok Pixel'] },
  'seo-meta-audit': { seoGeoScore: 81, grade: 'B', fixes: [] },
  'product-pack': { hostName: 'Aria', hostVoice: 'Aoede', cueChips: ['How does it taste?'] },
  'tiktok-script': { product: 'Uji Matcha', hooks: ['Hook A', 'Hook B'], shots: [{ time: '0-3s' }] },
  'score-hooks-batch': {
    winner: { index: 1, hook: 'Hook B', score: 2.4, verdict: 'viral' },
    ranked: [
      { index: 1, hook: 'Hook B', score: 2.4, verdict: 'viral' },
      { index: 0, hook: 'Hook A', score: 1.9, verdict: 'strong' }
    ],
    engine: 'gemini-decision-1'
  }
};

function fakeClient(overrides = {}) {
  const seen = [];
  return {
    seen,
    async preview(tool, params) {
      seen.push({ tool, params });
      const impl = overrides[tool];
      if (impl instanceof Error) throw impl;
      if (typeof impl === 'function') return impl(params);
      return canned[tool];
    }
  };
}

test('buildTiktokLaunchKit chains every preview tool in order', async () => {
  const client = fakeClient();
  const kit = await buildTiktokLaunchKit(client, { url: 'https://shop.example/products/matcha' });

  assert.deepEqual(client.seen.map((s) => s.tool), [
    'shopify-extract',
    'store-tech-stack',
    'seo-meta-audit',
    'product-pack',
    'tiktok-script',
    'score-hooks-batch'
  ]);
  assert.equal(kit.hooks.winner.hook, 'Hook B');
  assert.equal(kit.seo.seoGeoScore, 81);
  assert.ok(kit.steps.every((s) => s.status === 'ok'));
  assert.equal(client.seen.at(-1).params.hooks.length, 2);
  assert.equal(client.seen.at(-1).params.product, 'Uji Matcha');
});

test('a failing optional step is recorded and the kit still builds', async () => {
  const client = fakeClient({ 'product-pack': new Error('boom') });
  const kit = await buildTiktokLaunchKit(client, { url: 'https://shop.example/products/matcha' });

  assert.equal(kit.host, undefined);
  const failed = kit.steps.find((s) => s.step === 'product-pack');
  assert.equal(failed.status, 'error');
  assert.equal(failed.error, 'boom');
  assert.equal(kit.script.hooks.length, 2);
});

test('a failing required step aborts the kit', async () => {
  const client = fakeClient({ 'shopify-extract': new Error('404 from store') });
  await assert.rejects(
    () => buildTiktokLaunchKit(client, { url: 'https://shop.example/products/matcha' }),
    /404 from store/
  );
});

test('caller-supplied hooks override the generated hooks', async () => {
  const client = fakeClient();
  await buildTiktokLaunchKit(client, {
    url: 'https://shop.example/products/matcha',
    hooks: ['Custom 1', 'Custom 2', 'Custom 3']
  });
  assert.deepEqual(client.seen.at(-1).params.hooks, ['Custom 1', 'Custom 2', 'Custom 3']);
});

test('a missing url is rejected without any network call', async () => {
  const client = fakeClient();
  await assert.rejects(() => buildTiktokLaunchKit(client, {}), /public product URL/);
  assert.equal(client.seen.length, 0);
});
