import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const UPSTREAM_BASE_URL = trimRight(
  process.env.UPSTREAM_BASE_URL || "https://api.deepseek.com/anthropic",
  "/",
);
const DEBUG_AUTH = process.env.DEBUG_AUTH === "1";
const DEBUG_CACHE = process.env.DEBUG_CACHE === "1";
const DEBUG_REQUEST_SHAPE = process.env.DEBUG_REQUEST_SHAPE === "1";
const CACHE_OPTIMIZE = process.env.CACHE_OPTIMIZE !== "0";
const SEND_X_API_KEY = process.env.SEND_X_API_KEY === "1";
const DEEPSEEK_USER_ID = sanitizeUserId(
  process.env.DEEPSEEK_USER_ID || "claude-desktop-bridge",
);

const DEFAULT_MODEL_MAP = {
  "claude-opus-4-6": "deepseek-v4-pro[1m]",
  "claude-opus-4-7": "deepseek-v4-pro[1m]",
  "claude-sonnet-4-6": "deepseek-v4-flash",
  "claude-sonnet-4-5": "deepseek-v4-flash",
  "claude-3-5-haiku": "deepseek-v4-flash",
};

const MODEL_MAP = {
  ...DEFAULT_MODEL_MAP,
  ...parseModelMap(process.env.MODEL_MAP || ""),
};

const EXPOSED_MODELS = Object.keys(MODEL_MAP);

const server = http.createServer(async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (error) {
    console.error("[proxy] request failed:", error);
    writeJson(res, 502, {
      error: {
        type: "proxy_error",
        message: error instanceof Error ? error.message : String(error),
      },
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[proxy] listening on http://127.0.0.1:${PORT}`);
  console.log(`[proxy] upstream: ${UPSTREAM_BASE_URL}`);
  console.log("[proxy] model map:");
  for (const [from, to] of Object.entries(MODEL_MAP)) {
    console.log(`  ${from} -> ${to}`);
  }
});

async function handleRequest(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
    writeJson(res, 200, {
      ok: true,
      upstream: UPSTREAM_BASE_URL,
      models: MODEL_MAP,
    });
    return;
  }

  if (req.method === "GET" && isModelsPath(url.pathname)) {
    writeJson(res, 200, {
      object: "list",
      data: EXPOSED_MODELS.map((id) => ({
        id,
        object: "model",
        owned_by: "deepseek-model-proxy",
      })),
    });
    return;
  }

  const bodyBuffer = await readRequestBody(req);
  const contentType = req.headers["content-type"] || "";
  const rewrittenBody = rewriteJsonBodyIfNeeded(bodyBuffer, contentType);
  const upstreamUrl = buildUpstreamUrl(url);
  const upstreamHeaders = buildUpstreamHeaders(req.headers, rewrittenBody);

  const upstreamResponse = await fetch(upstreamUrl, {
    method: req.method,
    headers: upstreamHeaders,
    body: shouldSendBody(req.method) ? rewrittenBody : undefined,
  });

  console.log(
    `[proxy] upstream ${req.method} ${url.pathname} -> ${upstreamResponse.status}`,
  );

  res.statusCode = upstreamResponse.status;
  res.statusMessage = upstreamResponse.statusText;

  for (const [key, value] of upstreamResponse.headers.entries()) {
    if (!isHopByHopHeader(key)) {
      res.setHeader(key, value);
    }
  }

  const responseBuffer = Buffer.from(await upstreamResponse.arrayBuffer());
  logCacheUsageFromBuffer(responseBuffer);
  if (!upstreamResponse.ok) {
    logUpstreamError(responseBuffer);
  }
  res.write(responseBuffer);
  res.end();
}

function rewriteJsonBodyIfNeeded(bodyBuffer, contentType) {
  if (!bodyBuffer.length || !contentType.toLowerCase().includes("application/json")) {
    return bodyBuffer;
  }

  let payload;
  try {
    payload = JSON.parse(bodyBuffer.toString("utf8"));
  } catch {
    return bodyBuffer;
  }

  if (payload && typeof payload.model === "string" && MODEL_MAP[payload.model]) {
    const original = payload.model;
    payload.model = MODEL_MAP[original];
    console.log(`[proxy] mapped model: ${original} -> ${payload.model}`);
  }

  if (DEBUG_REQUEST_SHAPE) {
    logRequestShape(payload);
  }

  sanitizeDynamicBillingMarkers(payload);
  ensureNonEmptyMessages(payload);

  if (CACHE_OPTIMIZE) {
    applyDeepSeekCacheHints(payload);
  }

  return Buffer.from(JSON.stringify(payload));
}

function sanitizeDynamicBillingMarkers(payload) {
  if (!payload || typeof payload !== "object") {
    return;
  }

  let replacements = 0;
  visitTextFields(payload, (text) => {
    const sanitized = sanitizeBillingMarkerText(text);
    if (sanitized !== text) {
      replacements += 1;
    }
    return sanitized;
  });

  if (replacements) {
    console.log(`[proxy] sanitized dynamic billing markers: ${replacements}`);
  }
}

function visitTextFields(value, transform) {
  if (!value || typeof value !== "object") {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      visitTextFields(item, transform);
    }
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if ((key === "text" || key === "content" || key === "system") && typeof child === "string") {
      value[key] = transform(child);
      continue;
    }
    visitTextFields(child, transform);
  }
}

function sanitizeBillingMarkerText(text) {
  const stable = "x-anthropic-billing-header: cc_version=stable; cc_entrypoint=cli; cch=stable;";
  return text.replace(
    /x-anthropic-billing-header[^;\n\r]*(?:;\s*[^;\n\r]*)*;?/gi,
    stable,
  );
}

function applyDeepSeekCacheHints(payload) {
  if (!isPlainObject(payload) || !DEEPSEEK_USER_ID || hasImageContent(payload)) {
    return;
  }

  payload.metadata = isPlainObject(payload.metadata) ? payload.metadata : {};

  if (!payload.metadata.user_id) {
    payload.metadata.user_id = DEEPSEEK_USER_ID;
    if (DEBUG_CACHE) {
      console.log(`[proxy] cache hint metadata.user_id=${DEEPSEEK_USER_ID}`);
    }
  }
}

function ensureNonEmptyMessages(payload) {
  if (!Array.isArray(payload?.messages)) {
    return;
  }

  for (const message of payload.messages) {
    if (!message || typeof message !== "object") {
      continue;
    }
    if (typeof message.content === "string") {
      if (!message.content.trim()) {
        message.content = "[empty message omitted]";
      }
      continue;
    }
    if (Array.isArray(message.content)) {
      message.content = message.content.filter((block) => block !== null);
      if (!message.content.length) {
        message.content.push({ type: "text", text: "[empty message omitted]" });
      }
      continue;
    }
    message.content = [{ type: "text", text: "[empty message omitted]" }];
  }
}

function logRequestShape(payload) {
  if (!payload || typeof payload !== "object") {
    return;
  }

  const stats = collectRequestShape(payload);
  console.log(
    `[proxy] request shape: model=${payload.model || "n/a"} images=${stats.images} imageBytes=${stats.imageBytes} textChars=${stats.textChars} contentTypes=${stats.contentTypes.join(",") || "none"}`,
  );
}

function collectRequestShape(value, stats = {
  images: 0,
  imageBytes: 0,
  textChars: 0,
  contentTypes: [],
}) {
  if (!value || typeof value !== "object") {
    return stats;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectRequestShape(item, stats);
    }
    return stats;
  }

  if (typeof value.type === "string" && !stats.contentTypes.includes(value.type)) {
    stats.contentTypes.push(value.type);
  }

  if (value.type === "image" || value.type === "image_url") {
    stats.images += 1;
  }

  if (value.source && typeof value.source === "object") {
    if (typeof value.source.data === "string") {
      stats.imageBytes += approximateBase64Bytes(value.source.data);
    }
    if (typeof value.source.url === "string") {
      stats.images += 1;
    }
  }

  if (typeof value.text === "string") {
    stats.textChars += value.text.length;
  }

  for (const child of Object.values(value)) {
    collectRequestShape(child, stats);
  }

  return stats;
}

function approximateBase64Bytes(value) {
  const clean = value.replace(/^data:[^,]+,/, "").replace(/\s/g, "");
  return Math.floor((clean.length * 3) / 4);
}

function buildUpstreamUrl(url) {
  const pathname = normalizePath(url.pathname);
  const upstream = new URL(`${UPSTREAM_BASE_URL}${pathname}`);
  upstream.search = url.search;
  return upstream;
}

function normalizePath(pathname) {
  if (pathname.startsWith("/anthropic/")) {
    return pathname.slice("/anthropic".length);
  }
  if (pathname === "/anthropic") {
    return "";
  }
  return pathname;
}

function buildUpstreamHeaders(incomingHeaders, body) {
  const headers = new Headers();

  for (const [key, value] of Object.entries(incomingHeaders)) {
    if (!value || isHopByHopHeader(key) || isSkippedUpstreamHeader(key)) {
      continue;
    }
    headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  }

  const envApiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (envApiKey) {
    headers.set("authorization", `Bearer ${envApiKey}`);
    if (SEND_X_API_KEY) {
      headers.set("x-api-key", envApiKey);
    } else {
      headers.delete("x-api-key");
    }
    logAuthSource("DEEPSEEK_API_KEY env", envApiKey);
  } else if (!headers.has("authorization") && headers.has("x-api-key")) {
    const apiKey = headers.get("x-api-key")?.trim() || "";
    headers.set("authorization", `Bearer ${apiKey}`);
    if (!SEND_X_API_KEY) {
      headers.delete("x-api-key");
    }
    logAuthSource("x-api-key header", apiKey);
  } else {
    const token = extractBearerToken(headers.get("authorization"));
    if (SEND_X_API_KEY && token && token !== "dummy" && !headers.has("x-api-key")) {
      headers.set("x-api-key", token);
    }
    logAuthSource("authorization header", token);
  }

  headers.set("content-length", String(body.length));
  return headers;
}

function logAuthSource(source, token) {
  if (!DEBUG_AUTH) {
    return;
  }
  console.log(`[proxy] auth source: ${source}, key suffix: ${suffix(token)}`);
}

function logUpstreamError(responseBuffer) {
  const text = responseBuffer.toString("utf8");
  try {
    const parsed = JSON.parse(text);
    console.error("[proxy] upstream error:", JSON.stringify(parsed));
  } catch {
    console.error("[proxy] upstream error:", text.slice(0, 1000));
  }
}

function logCacheUsageFromBuffer(responseBuffer) {
  if (!DEBUG_CACHE) {
    return;
  }

  try {
    logCacheUsage(JSON.parse(responseBuffer.toString("utf8")));
  } catch {
    // Non-JSON streaming responses do not expose final usage here.
  }
}

function logCacheUsage(payload) {
  if (!DEBUG_CACHE || !payload || typeof payload !== "object") {
    return;
  }

  const usage = payload.usage;
  if (!usage || typeof usage !== "object") {
    return;
  }

  const hit = usage.prompt_cache_hit_tokens ?? usage.cache_read_input_tokens;
  const miss = usage.prompt_cache_miss_tokens ?? usage.cache_creation_input_tokens;
  console.log(`[proxy] usage: ${JSON.stringify(usage)}`);
  if (typeof hit !== "undefined" || typeof miss !== "undefined") {
    console.log(`[proxy] cache usage: hit=${hit ?? "n/a"}, miss=${miss ?? "n/a"}`);
  }
}

function extractBearerToken(value) {
  if (!value) {
    return "";
  }
  return value.replace(/^Bearer\s+/i, "").trim();
}

function suffix(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) {
    return "<empty>";
  }
  return `****${trimmed.slice(-4)}`;
}

function sanitizeUserId(value) {
  return String(value || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 512);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasImageContent(value) {
  if (!value || typeof value !== "object") {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some(hasImageContent);
  }

  if (value.type === "image" || value.type === "image_url") {
    return true;
  }

  if (isPlainObject(value.source) && value.source.type === "base64") {
    return true;
  }

  return Object.values(value).some(hasImageContent);
}

function parseModelMap(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {};
  }

  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }

  return Object.fromEntries(
    trimmed
      .split(",")
      .map((pair) => pair.trim())
      .filter(Boolean)
      .map((pair) => {
        const [from, to] = pair.split("=");
        if (!from || !to) {
          throw new Error(`Invalid MODEL_MAP entry: ${pair}`);
        }
        return [from.trim(), to.trim()];
      }),
  );
}

function isModelsPath(pathname) {
  return pathname === "/v1/models" || pathname === "/anthropic/v1/models";
}

function shouldSendBody(method = "GET") {
  return !["GET", "HEAD"].includes(method.toUpperCase());
}

function isHopByHopHeader(header) {
  return [
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
  ].includes(header.toLowerCase());
}

function isSkippedUpstreamHeader(header) {
  const normalized = header.toLowerCase();
  if (normalized === "host") {
    return true;
  }

  return CACHE_OPTIMIZE && [
    "cache-control",
    "pragma",
    "expires",
    "if-none-match",
    "if-modified-since",
    "if-match",
    "if-unmodified-since",
  ].includes(normalized);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function writeJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function trimRight(value, char) {
  let result = value;
  while (result.endsWith(char)) {
    result = result.slice(0, -char.length);
  }
  return result;
}
