/**
 * Pluck API client — zero dependencies, Node.js 18+ (global fetch).
 *
 * Three ways to use Pluck (https://plucklive.com/agents):
 *   1. Free preview REST API       GET/POST /api/v1/<tool>       (no key, no payment)
 *   2. x402 v2 paid REST API       GET/POST /api/x402/<tool>     (Base USDC, eip155:8453)
 *   3. MCP server (streamable HTTP) POST    /api/mcp             (no key for preview tools)
 *
 * Docs: https://plucklive.com/agents · OpenAPI: https://plucklive.com/openapi.json
 */

export const PLUCK_BASE_URL = 'https://plucklive.com';
export const X402_NETWORK = 'eip155:8453'; // Base mainnet
export const X402_ASSET_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

/** Free preview tools exposed at /api/v1/* (verified 2026-12-09). */
export const PREVIEW_TOOLS = Object.freeze({
  'url-markdown': { method: 'GET', params: ['url'], paidVersion: '/api/x402/url-markdown', priceUsd: 0.002 },
  'shopify-extract': { method: 'GET', params: ['url'], paidVersion: '/api/x402/shopify-extract', priceUsd: 0.005 },
  'store-tech-stack': { method: 'GET', params: ['url'], paidVersion: '/api/x402/store-tech-stack', priceUsd: 0.003 },
  'seo-meta-audit': { method: 'GET', params: ['url'], paidVersion: '/api/x402/seo-meta-audit', priceUsd: 0.005 },
  'product-pack': { method: 'GET', params: ['url'], paidVersion: '/api/x402/product-pack', priceUsd: 0.05 },
  'competitor-audit': { method: 'GET', params: ['url'], paidVersion: '/api/x402/competitor-audit', priceUsd: 0.03 },
  'score-hook': { method: 'GET', params: ['hook', 'product'], paidVersion: '/api/x402/score-hook', priceUsd: 0.01 },
  'score-hooks-batch': { method: 'POST', body: ['hooks', 'product'], paidVersion: '/api/x402/score-hooks-batch', priceUsd: 0.02 },
  'tiktok-script': { method: 'GET', params: ['product', 'audience'], paidVersion: '/api/x402/tiktok-script', priceUsd: 0.02 },
  'objection-replies': { method: 'GET', params: ['product', 'price', 'objection'], paidVersion: '/api/x402/objection-replies', priceUsd: 0.02 },
  'tiktok-compliance': { method: 'GET', params: ['script'], paidVersion: '/api/x402/tiktok-compliance', priceUsd: 0.005 },
  'classify-intent': { method: 'POST', body: ['text', 'productTitle'], paidVersion: '/api/x402/classify-intent', priceUsd: 0.003 },
  'email-verify': { method: 'GET', params: ['email'], paidVersion: '/api/x402/email-verify', priceUsd: 0.002 },
  'domain-intel': { method: 'GET', params: ['domain'], paidVersion: '/api/x402/domain-intel', priceUsd: 0.002 },
  'github-repo': { method: 'GET', params: ['repo'], paidVersion: '/api/x402/github-repo', priceUsd: 0.003 },
  'reddit-thread': { method: 'GET', params: ['url'], paidVersion: '/api/x402/reddit-thread', priceUsd: 0.004 }
});

export class PluckApiError extends Error {
  constructor(message, { status, body, url, endpoint } = {}) {
    super(message);
    this.name = 'PluckApiError';
    this.status = status;
    this.body = body;
    this.url = url;
    this.endpoint = endpoint;
  }
}

function headerValue(headers, name) {
  if (!headers) return undefined;
  if (typeof headers.get === 'function') return headers.get(name) ?? undefined;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

/** Decode the base64 `payment-required` header into x402 v2 requirements. */
export function decodePaymentRequired(header) {
  if (!header) return undefined;
  try {
    return JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Condense an x402 v2 `payment-required` document into the few fields a caller needs
 * to price and settle a call: network, atomic amount, USDC price, asset, payTo.
 */
export function summarizeX402(requirements) {
  if (!requirements) return undefined;
  const terms = requirements.accepts?.[0] || {};
  const amountAtomic = terms.amount;
  return {
    x402Version: requirements.x402Version,
    resource: requirements.resource?.url,
    description: requirements.resource?.description,
    scheme: terms.scheme,
    network: terms.network,
    amountAtomic,
    priceUsd: amountAtomic ? Number(amountAtomic) / 1e6 : undefined,
    asset: terms.asset,
    payTo: terms.payTo,
    maxTimeoutSeconds: terms.maxTimeoutSeconds,
    facilitator: requirements.facilitator
  };
}

/** Parse a Server-Sent-Events body from the MCP streamable-HTTP transport. */
export function parseSse(text) {
  const events = [];
  let data = [];
  const flush = () => {
    if (!data.length) return;
    const payload = data.join('\n');
    data = [];
    try {
      events.push(JSON.parse(payload));
    } catch {
      /* ignore non-JSON event */
    }
  };
  for (const line of String(text).split(/\r?\n/)) {
    if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    else if (line.trim() === '') flush();
  }
  flush();
  return events.length ? events[events.length - 1] : undefined;
}

/**
 * Create a client bound to one Pluck base URL.
 *
 * @param {object} [options]
 * @param {string} [options.baseUrl]   defaults to https://plucklive.com
 * @param {Function} [options.fetchImpl]  injectable fetch (tests)
 * @param {string} [options.apiKey]    optional Pluck Pro key → x-pluck-key header
 * @param {number} [options.timeoutMs] request timeout, default 20000
 */
export function createPluckClient(options = {}) {
  const baseUrl = (options.baseUrl || PLUCK_BASE_URL).replace(/\/+$/, '');
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const apiKey = options.apiKey ?? process.env.PLUCK_API_KEY;
  const timeoutMs = options.timeoutMs ?? 20000;

  if (typeof fetchImpl !== 'function') {
    throw new Error('No fetch available. Use Node.js 18+ or pass options.fetchImpl.');
  }

  async function request(path, { method = 'GET', query, body, headers = {}, allowStatus = [] } = {}) {
    const url = new URL(baseUrl + path);
    for (const [key, value] of Object.entries(query || {})) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const init = {
      method,
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(apiKey ? { 'x-pluck-key': apiKey } : {}),
        ...headers
      }
    };
    if (body !== undefined) init.body = JSON.stringify(body);

    let res;
    try {
      res = await fetchImpl(url.toString(), init);
    } catch (err) {
      throw new PluckApiError(`Network error calling ${url.pathname}: ${err.message}`, { url: url.toString(), endpoint: path });
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }

    if (!res.ok && !allowStatus.includes(res.status)) {
      throw new PluckApiError(`Pluck API returned HTTP ${res.status} for ${url.pathname}`, {
        status: res.status,
        body: json ?? text.slice(0, 2000),
        url: url.toString(),
        endpoint: path
      });
    }

    return { status: res.status, headers: res.headers, json, text, url: url.toString() };
  }

  /** Call a free preview tool: GET /api/v1/<tool> or POST when it takes a JSON body. */
  async function preview(tool, params = {}) {
    const spec = PREVIEW_TOOLS[tool];
    if (!spec) {
      throw new PluckApiError(`Unknown preview tool "${tool}". Known: ${Object.keys(PREVIEW_TOOLS).join(', ')}`);
    }
    if (spec.method === 'POST') {
      const res = await request(`/api/v1/${tool}`, { method: 'POST', body: params });
      return res.json;
    }
    const res = await request(`/api/v1/${tool}`, { query: params });
    return res.json;
  }

  /**
   * Inspect the live x402 v2 challenge of a paid endpoint without paying.
   * Returns the 402 terms (price, network, asset, payTo, facilitator hints),
   * or the actual result when an x-pluck-key / payment header was supplied.
   */
  async function x402Challenge(tool, params = {}) {
    const res = await request(`/api/x402/${tool}`, { query: params, allowStatus: [402] });
    if (res.status !== 402) {
      return { status: res.status, paid: true, requirements: null, result: res.json };
    }
    const header = headerValue(res.headers, 'payment-required');
    const requirements = decodePaymentRequired(header) ?? res.json;
    return { status: 402, paid: false, requirements, paymentRequiredHeader: header };
  }

  /** Send one JSON-RPC message to the streamable-HTTP MCP server. */
  async function mcp(payload, { sessionId } = {}) {
    const res = await request('/api/mcp', {
      method: 'POST',
      body: payload,
      headers: {
        accept: 'application/json, text/event-stream',
        ...(sessionId ? { 'mcp-session-id': sessionId } : {})
      }
    });
    const isSse = String(headerValue(res.headers, 'content-type') || '').includes('text/event-stream');
    const message = res.json ?? (isSse ? parseSse(res.text) : undefined);
    if (message?.error) {
      throw new PluckApiError(`MCP error ${message.error.code}: ${message.error.message}`, { status: res.status, body: message });
    }
    return { message, sessionId: headerValue(res.headers, 'mcp-session-id'), status: res.status };
  }

  async function initializeMCP(clientInfo = { name: 'pluck-mcp-ecommerce-starter', version: '1.0.0' }) {
    return mcp({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo }
    });
  }

  async function listMCPTools() {
    const { message } = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    return message?.result?.tools ?? [];
  }

  async function callMCPTool(name, args = {}) {
    const { message } = await mcp({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name, arguments: args }
    });
    const content = message?.result?.content ?? [];
    const textPart = content.find((part) => part.type === 'text');
    if (!textPart) return { content };
    try {
      return { content, data: JSON.parse(textPart.text) };
    } catch {
      return { content, text: textPart.text };
    }
  }

  /** Fetch one of Pluck's discovery manifests. */
  async function discovery(kind = 'x402') {
    const paths = {
      x402: '/.well-known/x402.json',
      mcp: '/.well-known/mcp.json',
      'server-card': '/.well-known/mcp/server-card.json',
      'agent-card': '/.well-known/agent-card.json',
      openapi: '/openapi.json'
    };
    const path = paths[kind];
    if (!path) throw new PluckApiError(`Unknown discovery document "${kind}"`);
    const res = await request(path);
    return res.json;
  }

  return { baseUrl, preview, x402Challenge, mcp, initializeMCP, listMCPTools, callMCPTool, discovery, request };
}
