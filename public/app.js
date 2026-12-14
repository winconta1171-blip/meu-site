// O IP é identificado no backend Netlify, não pelo navegador.
fetch("/api/collect", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ record: true }),
  keepalive: true
}).catch(() => {});
