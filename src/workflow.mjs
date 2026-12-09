/**
 * The runnable workflow this starter demonstrates:
 *
 *   product URL ─▶ product facts ─▶ store tech stack ─▶ SEO/GEO audit
 *                ─▶ grounded AI-host pack ─▶ 30s TikTok script ─▶ ranked 3-second hooks
 *
 * Every step calls Pluck live (https://plucklive.com). Steps are independent:
 * a failing step is recorded in `steps` and the rest of the kit still builds.
 */

const SHORT_TITLE = /\s*[|–—]\s*/;

export function shortProductName(title, fallback = 'This product') {
  if (!title) return fallback;
  return String(title).split(SHORT_TITLE)[0].trim() || fallback;
}

export function slugify(value, fallback = 'product') {
  const slug = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

/**
 * @param {ReturnType<import('./client.mjs').createPluckClient>} client
 * @param {{url: string, product?: string, audience?: string, hooks?: string[]}} input
 */
export async function buildTiktokLaunchKit(client, input = {}) {
  const { url } = input;
  if (!url) throw new Error('buildTiktokLaunchKit needs a public product URL');
  const audience = input.audience || 'TikTok Shop shoppers';
  const steps = [];
  const generatedAt = new Date().toISOString();

  async function step(name, fn, { required = false } = {}) {
    const started = Date.now();
    try {
      const value = await fn();
      steps.push({ step: name, status: 'ok', latencyMs: Date.now() - started });
      return value;
    } catch (err) {
      steps.push({ step: name, status: 'error', latencyMs: Date.now() - started, error: err.message });
      if (required) throw err;
      return undefined;
    }
  }

  // 1. Grounded product facts (deterministic, zero-LLM).
  const product = await step('shopify-extract', () => client.preview('shopify-extract', { url }), { required: true });
  const shortName = input.product || shortProductName(product?.title, url);

  // 2. Storefront platform, pixels and payment rails.
  const store = await step('store-tech-stack', () => client.preview('store-tech-stack', { url }));

  // 3. Technical SEO + AI/GEO readiness score with concrete fixes.
  const seo = await step('seo-meta-audit', () => client.preview('seo-meta-audit', { url }));

  // 4. Grounded AI live-host pack: intro, cue chips, spec sheet.
  const host = await step('product-pack', () => client.preview('product-pack', { url }));

  // 5. Three opening hooks plus a timed shot-by-shot 30s script.
  const script = await step('tiktok-script', () =>
    client.preview('tiktok-script', { product: shortName, audience })
  );

  // 6. Score and rank the hooks with Google Jev (gemini-decision-1).
  const candidates = (input.hooks?.length ? input.hooks : script?.hooks || []).slice(0, 10);
  const hookScores = candidates.length
    ? await step('score-hooks-batch', () => client.preview('score-hooks-batch', { hooks: candidates, product: shortName }))
    : undefined;

  return {
    generatedAt,
    sourceUrl: url,
    audience,
    product,
    store,
    seo,
    host,
    script,
    hooks: hookScores
      ? {
          winner: hookScores.ranked?.find((h) => h.index === hookScores.winner?.index) ?? hookScores.winner,
          ranked: hookScores.ranked,
          engine: hookScores.engine,
          latencyMs: hookScores.latencyMs
        }
      : undefined,
    steps
  };
}

/** Human-readable brief you can paste into a content doc or a shoot list. */
export function renderKitMarkdown(kit) {
  const name = shortProductName(kit.product?.title, kit.sourceUrl);
  const lines = [];
  const push = (...xs) => lines.push(...xs);

  push(`# TikTok Shop launch kit — ${name}`, '');
  push(`- Source: ${kit.sourceUrl}`);
  push(`- Generated: ${kit.generatedAt}`);
  push(`- Price: ${kit.product?.priceUsd != null ? `$${kit.product.priceUsd} ${kit.product.currency || ''}`.trim() : 'n/a'}`);
  push(`- Store platform: ${kit.store?.platform ?? 'n/a'}`, '');

  push('## Grounded product facts', '');
  for (const fact of kit.product?.facts || []) push(`- ${fact}`);
  push('');

  if (kit.seo) {
    push('## SEO / AI-GEO readiness', '');
    push(`- Score: **${kit.seo.seoGeoScore}/100** (grade ${kit.seo.grade})`);
    for (const fix of kit.seo.fixes || []) push(`- Fix: ${fix}`);
    push('');
  }

  if (kit.host) {
    push('## AI live host', '');
    if (kit.host.hostName) push(`- Host: ${kit.host.hostName} (voice ${kit.host.hostVoice ?? 'default'})`);
    if (kit.host.spokenIntro) push(`- Spoken intro: ${kit.host.spokenIntro}`);
    if (kit.host.cueChips?.length) push(`- Cue chips: ${kit.host.cueChips.join(' · ')}`);
    push('');
  }

  if (kit.hooks?.winner) {
    push('## Winning 3-second hook', '');
    push(`- “${kit.hooks.winner.hook}” — score **${kit.hooks.winner.score}** (${kit.hooks.winner.verdict})`, '');
  }

  if (kit.hooks?.ranked?.length) {
    push('## All hooks, ranked', '');
    kit.hooks.ranked.forEach((h, i) => push(`${i + 1}. [${h.score}] ${h.hook} — ${h.verdict}`));
    push('');
  }

  if (kit.script?.shots?.length) {
    push('## 30-second shot list', '');
    for (const shot of kit.script.shots) {
      push(`### ${shot.time}`);
      push(`- Visual: ${shot.visual}`);
      push(`- Spoken: ${shot.spoken}`);
      push(`- Caption: ${shot.caption}`, '');
    }
  }

  return `${lines.join('\n').trim()}\n`;
}
