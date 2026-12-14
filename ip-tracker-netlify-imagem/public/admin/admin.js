const form = document.getElementById("loginForm");
const loginStatus = document.getElementById("loginStatus");
const dashboard = document.getElementById("dashboard");
const recordsEl = document.getElementById("records");
let sessionToken = "";

async function api(path, options = {}) {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}), ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}) }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Falha na solicitação.");
  return data;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginStatus.textContent = "Verificando...";
  try {
    const result = await api("login", { method: "POST", body: JSON.stringify({
      username: document.getElementById("username").value,
      password: document.getElementById("password").value
    })});
    sessionToken = result.token;
    form.hidden = true;
    dashboard.hidden = false;
    await loadRecords();
  } catch (error) {
    loginStatus.textContent = error.message;
  }
});

async function loadRecords() {
  try {
    const result = await api("records");
    document.getElementById("count").textContent = result.records.length;
    recordsEl.replaceChildren();
    for (const item of result.records) {
      const row = document.createElement("tr");
      const values = [item.ip, new Date(item.timestamp).toLocaleString("pt-BR"), "Aceito", "Não consultada"];
      for (const value of values) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      }
      const locationCell = row.lastElementChild;
      const locate = document.createElement("button");
      locate.className = "small";
      locate.textContent = "Consultar";
      locate.addEventListener("click", async () => {
        locate.disabled = true;
        try {
          const info = await api(`lookup?ip=${encodeURIComponent(item.ip)}`);
          locationCell.textContent = [info.city, info.region, info.country].filter(Boolean).join(", ") || "Indisponível";
        } catch (e) { locationCell.textContent = e.message; }
        finally { locate.disabled = false; }
      });
      locationCell.replaceChildren(locate);
      recordsEl.appendChild(row);
    }
  } catch (error) {
    alert(error.message);
  }
}

document.getElementById("refresh").addEventListener("click", loadRecords);
document.getElementById("logout").addEventListener("click", () => {
  sessionToken = "";
  dashboard.hidden = true;
  form.hidden = false;
  document.getElementById("password").value = "";
  loginStatus.textContent = "Você saiu do painel.";
});
