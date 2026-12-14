import { getStore } from "@netlify/blobs";
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const json = (statusCode, body, extra = {}) => ({
  statusCode,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  body: JSON.stringify(body)
});

function sign(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", process.env.SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}
function verify(token) {
  if (!token || !process.env.SESSION_SECRET) return false;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;
  const expected = createHmac("sha256", process.env.SESSION_SECRET).update(encoded).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return false; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString());
    return payload.exp > Date.now();
  } catch { return false; }
}
function authorized(event) {
  const header = event.headers.authorization || event.headers.Authorization || "";
  return header.startsWith("Bearer ") && verify(header.slice(7));
}
function getClientIp(event) {
  // Cabeçalho fornecido pela infraestrutura Netlify; não aceitar IP enviado no corpo.
  return event.headers["x-nf-client-connection-ip"] || "";
}
function validIp(ip) {
  return typeof ip === "string" && ip.length <= 64 &&
    (/^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(ip) || /^[0-9a-fA-F:]+$/.test(ip));
}

export default async (event) => {
  const requestUrl = event.rawUrl || event.url || event.path || "/";
const path = new URL(requestUrl, "https://netlify.local").pathname.split("/").pop();
  if (event.httpMethod === "OPTIONS") return json(204, {});
  if (path === "collect" && event.httpMethod === "POST") {
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Pedido inválido." }); }
    if (body.record !== true) return json(400, { error: "Pedido inválido." });
    const ip = getClientIp(event);
    if (!validIp(ip)) return json(400, { error: "Não foi possível obter um IP válido nesta requisição." });
    const store = getStore("visitor-records");
    const id = `${Date.now()}-${randomBytes(5).toString("hex")}`;
    await store.setJSON(id, { ip, timestamp: new Date().toISOString(), purpose: "security_and_site_administration" });
    return json(200, { ok: true });
  }

  if (path === "login" && event.httpMethod === "POST") {
    if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) {
      return json(500, { error: "Configure ADMIN_USER, ADMIN_PASSWORD e SESSION_SECRET no Netlify." });
    }
    let body;
    try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Pedido inválido." }); }
    const usernameOk = typeof body.username === "string" && body.username === process.env.ADMIN_USER;
    const passwordOk = typeof body.password === "string" && body.password === process.env.ADMIN_PASSWORD;
    if (!usernameOk || !passwordOk) return json(401, { error: "Usuário ou senha incorretos." });
    return json(200, { token: sign({ exp: Date.now() + 8 * 60 * 60 * 1000, nonce: randomBytes(8).toString("hex") }) });
  }

  if (!authorized(event)) return json(401, { error: "Acesso não autorizado. Entre novamente." });

  if (path === "records" && event.httpMethod === "GET") {
    const store = getStore("visitor-records");
    const listed = await store.list({ paginate: false });
    const keys = (listed.blobs || []).map(x => x.key).sort().reverse().slice(0, 200);
    const records = [];
    for (const key of keys) {
      const item = await store.get(key, { type: "json" });
      if (item && item.purpose === "security_and_site_administration") records.push({ ip: item.ip, timestamp: item.timestamp });
    }
    return json(200, { records });
  }

  if (path === "lookup" && event.httpMethod === "GET") {
    const ip = event.queryStringParameters?.ip || "";
    if (!validIp(ip)) return json(400, { error: "IP inválido." });
    const url = `https://ipinfo.io/${encodeURIComponent(ip)}/json`;
    const response = await fetch(url, { headers: process.env.IPINFO_TOKEN ? { Authorization: `Bearer ${process.env.IPINFO_TOKEN}` } : {} });
    if (!response.ok) return json(502, { error: "Serviço de localização indisponível." });
    const data = await response.json();
    return json(200, { city: data.city || "", region: data.region || "", country: data.country || "", org: data.org || "" });
  }

  return json(404, { error: "Rota não encontrada." });
};
