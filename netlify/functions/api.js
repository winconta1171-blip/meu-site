
import { getStore } from "@netlify/blobs";
import {
  createHmac,
  timingSafeEqual,
  randomBytes
} from "node:crypto";

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function sign(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", process.env.SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${signature}`;
}

function verify(token) {
  if (!token || !process.env.SESSION_SECRET) return false;

  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;

  const expected = createHmac("sha256", process.env.SESSION_SECRET)
    .update(encoded)
    .digest();

  const actual = Buffer.from(signature, "base64url");

  if (
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  ) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString()
    );
    return payload.exp > Date.now();
  } catch {
    return false;
  }
}

function authorized(request) {
  const header = request.headers.get("authorization") || "";
  return header.startsWith("Bearer ") && verify(header.slice(7));
}

function validIp(ip) {
  return typeof ip === "string" &&
    ip.length <= 64 &&
    (
      /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(ip) ||
      /^[0-9a-fA-F:]+$/.test(ip)
    );
}

export default async (request) => {
  try {
    const url = new URL(request.url);
    const path = url.pathname.split("/").filter(Boolean).pop() || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204 });
    }

    if (path === "collect" && request.method === "POST") {
      let body;

      try {
        body = await request.json();
      } catch {
        return json(400, { error: "Pedido inválido." });
      }

      if (body.record !== true) {
        return json(400, { error: "Pedido inválido." });
      }

      const ip = request.headers.get("x-nf-client-connection-ip") || "";

      if (!validIp(ip)) {
        return json(400, {
          error: "Não foi possível obter um IP válido."
        });
      }

      const store = getStore("visitor-records");
      const id = `${Date.now()}-${randomBytes(5).toString("hex")}`;

      await store.setJSON(id, {
        ip,
        timestamp: new Date().toISOString(),
        purpose: "security_and_site_administration"
      });

      return json(200, { ok: true });
    }

    if (path === "login" && request.method === "POST") {
      if (
        !process.env.ADMIN_USER ||
        !process.env.ADMIN_PASSWORD ||
        !process.env.SESSION_SECRET
      ) {
        return json(500, {
          error: "Configure as variáveis de ambiente no Netlify."
        });
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json(400, { error: "Pedido inválido." });
      }

      const usernameOk =
        typeof body.username === "string" &&
        body.username === process.env.ADMIN_USER;

      const passwordOk =
        typeof body.password === "string" &&
        body.password === process.env.ADMIN_PASSWORD;

      if (!usernameOk || !passwordOk) {
        return json(401, {
          error: "Usuário ou senha incorretos."
        });
      }

      return json(200, {
        token: sign({
          exp: Date.now() + 8 * 60 * 60 * 1000,
          nonce: randomBytes(8).toString("hex")
        })
      });
    }

    if (!authorized(request)) {
      return json(401, {
        error: "Acesso não autorizado. Entre novamente."
      });
    }

    if (path === "records" && request.method === "GET") {
      const store = getStore("visitor-records");
      const listed = await store.list({ paginate: false });

      const keys = (listed.blobs || [])
        .map(item => item.key)
        .sort()
        .reverse()
        .slice(0, 200);

      const records = [];

      for (const key of keys) {
        const item = await store.get(key, { type: "json" });

        if (
          item &&
          item.purpose === "security_and_site_administration"
        ) {
          records.push({
            ip: item.ip,
            timestamp: item.timestamp
          });
        }
      }

      return json(200, { records });
    }

    if (path === "lookup" && request.method === "GET") {
      const ip = url.searchParams.get("ip") || "";

      if (!validIp(ip)) {
        return json(400, { error: "IP inválido." });
      }

      const response = await fetch(
        `https://ipinfo.io/${encodeURIComponent(ip)}/json`,
        {
          headers: process.env.IPINFO_TOKEN
            ? { Authorization: `Bearer ${process.env.IPINFO_TOKEN}` }
            : {}
        }
      );

      if (!response.ok) {
        return json(502, {
          error: "Serviço de localização indisponível."
        });
      }

      const data = await response.json();

      return json(200, {
        city: data.city || "",
        region: data.region || "",
        country: data.country || "",
        org: data.org || ""
      });
    }

    return json(404, { error: "Rota não encontrada." });

  } catch (error) {
    console.error("Erro na API:", error);
    return json(500, { error: "Erro interno do servidor." });
  }
};
