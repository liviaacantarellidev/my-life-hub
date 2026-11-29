"use strict";

const Hub = (() => {
  let snapshot;
  let staged = {};
  let queue = Promise.resolve();
  let pending = 0;
  let failed = false;
  let notificationRecords = null;
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("my-life-hub-account") : null;
  const validKey = /^my-life-hub-(?:v1|area-v1:[\w-]{1,100})$/;
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const login = () => location.replace("/login.html?next=" + encodeURIComponent(location.pathname + location.search + location.hash));

  async function api(path, method = "GET", body) {
    const response = await fetch("/api/" + path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(snapshot ? { "X-Hub-Account": snapshot.account } : {})
      }
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const message = response.status === 413 ? "Os dados excedem o limite desta hospedagem." : "O servidor não conseguiu concluir a operação.";
      throw Object.assign(new Error(result?.error || message), { status: response.status });
    }
    return result;
  }

  function message(value) {
    document.getElementById("account-status").textContent = value;
  }

  function stage(key, value) {
    const copy = JSON.parse(JSON.stringify(value));
    snapshot.records[key] = copy;
    notificationRecords = null;
    staged[key] = copy;
    pending++;
    message("Salvando…");
    refreshNotifications();
    queue = queue.then(async () => {
      if (failed || !Object.keys(staged).length) return;
      const records = staged;
      staged = {};
      const result = await api("data", "PUT", { records, versions: Object.fromEntries(Object.keys(records).map((key) => [key, snapshot.versions[key] || 0])) });
      for (const key of Object.keys(records)) snapshot.versions[key] = result.versions[key];
      notificationRecords = null;
      channel?.postMessage("records");
    }).catch((error) => {
      failed = true;
      message((error.status ? error.message : "Falha de conexão.") + " As últimas alterações ainda estão nesta página.");
    }).finally(() => {
      pending--;
      if (!pending && !failed) message("Alterações salvas.");
    });
  }

  function dueToday(records, now = new Date()) {
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
    const ledger = records["my-life-hub-area-v1:0"];
    const unique = new Map();
    for (const month of Object.values(ledger?.months || {})) {
      for (const row of month.transactions || []) {
        if (row.kind === "Despesa" && row.date === today && !["Pago", "Realizado", "Recebido"].includes(row.status)) unique.set(row.id, row);
      }
    }
    return [...unique.values()].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  }

  function refreshNotifications(records = snapshot.records) {
    const due = dueToday(records);
    document.querySelectorAll(".due-count").forEach((badge) => {
      badge.hidden = !due.length;
      badge.textContent = due.length || "";
      badge.setAttribute("aria-label", due.length + " vencimentos hoje");
    });
    const list = document.getElementById("due-items");
    if (!list) return;
    list.replaceChildren();
    if (!due.length) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "Nenhuma conta pendente vence hoje.";
      list.append(empty);
    }
    for (const row of due) {
      const item = document.createElement("article");
      const title = document.createElement("a");
      const info = document.createElement("p");
      title.href = "/area.html?area=0&tx=" + encodeURIComponent(row.id);
      title.textContent = row.installment ? row.title.replace(/ \(\d+\/\d+\)$/, "") : row.title;
      const installment = row.installment || row.title.match(/\((\d+\/\d+)\)$/)?.[1];
      info.textContent = money.format(row.amount / 100) + " · " + row.date.split("-").reverse().join("/") + (installment ? " · Parcela " + installment : "");
      item.append(title, info);
      list.append(item);
    }
  }

  function legacyRecords() {
    const records = {};
    try {
      for (const key of Object.keys(localStorage).filter((key) => validKey.test(key)).sort()) {
        const value = JSON.parse(localStorage.getItem(key));
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
        records[key] = value;
      }
    } catch {
      throw new Error("Não foi possível ler todos os registros antigos deste navegador.");
    }
    return records;
  }

  function orderedJson(value) {
    return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
      : item);
  }

  function navigation() {
    for (const nav of document.querySelectorAll(".sidebar nav, .mobile-home-nav")) {
      const link = document.createElement("a");
      link.href = "/notificacoes.html";
      link.textContent = "Notificações";
      if (location.pathname === link.getAttribute("href")) link.setAttribute("aria-current", "page");
      const badge = document.createElement("span");
      badge.className = "due-count";
      link.append(badge);
      nav.append(link);
    }
    const menu = document.querySelector(".sidebar nav");
    const profile = document.createElement("a");
    profile.href = "/perfil.html";
    profile.textContent = "Meu perfil";
    if (location.pathname === "/perfil.html") profile.setAttribute("aria-current", "page");
    menu.append(profile);
    const tools = document.createElement("div");
    tools.className = "account-tools";
    const status = document.createElement("span");
    status.id = "account-status";
    status.setAttribute("role", "status");
    const logout = document.createElement("button");
    logout.textContent = "Sair";
    logout.onclick = async () => {
      await queue;
      if (failed && !confirm("Há alterações sem salvar. Deseja sair mesmo assim?")) return;
      try {
        await api("logout", "POST", {});
        failed = false;
        channel?.postMessage("session");
        location.replace("/login.html");
      } catch (error) { message(error.message); }
    };
    tools.append(logout);
    const migrate = document.createElement("button");
    migrate.textContent = "Importar registros antigos";
    migrate.onclick = async () => {
      migrate.disabled = true;
      try {
        await queue;
        const records = legacyRecords();
        if (!Object.keys(records).length) return message("Nenhum registro antigo encontrado neste endereço.");
        if (!confirm("Importar os registros antigos deste navegador para " + (snapshot.email || "a conta em uso") + "? Confirme se esta é a sua conta e se os dados são seus.")) return;
        await api("import", "POST", { records });
        const saved = await api("data");
        if (saved.account !== snapshot.account || !Object.entries(records).every(([key, value]) => orderedJson(saved.records[key]) === orderedJson(value))) {
          return message("A cópia atual da conta é diferente dos dados antigos. Os registros do navegador foram preservados.");
        }
        channel?.postMessage("records");
        alert("Importação concluída e conferida. Os registros antigos continuam no navegador.");
        location.reload();
      } catch (error) { message(error.message); }
      finally { migrate.disabled = false; }
    };
    tools.prepend(migrate);
    tools.append(status);
    document.querySelector(".sidebar").append(tools);
    refreshNotifications();
  }

  async function setupProfile(form) {
    const output = form.querySelector("[role=status]");
    const pending = document.getElementById("pending-email");
    const render = (profile) => {
      for (const field of ["name", "birthday", "email"]) form.elements[field].value = profile[field];
      pending.hidden = !profile.pendingEmail;
      pending.textContent = profile.pendingEmail ? "Aguardando confirmação de " + profile.pendingEmail + "." : "";
      form.elements.resend.hidden = pending.hidden;
    };
    const controls = [...form.querySelectorAll("button")];
    form.onsubmit = async (event) => {
      event.preventDefault();
      controls.forEach((button) => { button.disabled = true; });
      try {
        const values = Object.fromEntries(new FormData(form));
        const updated = await api("profile", "PUT", { ...values, resend: event.submitter === form.elements.resend });
        render(updated);
        output.textContent = updated.pendingEmail ? "Perfil salvo. Confirme o novo endereço pelo link enviado." : "Perfil salvo.";
      } catch (error) {
        output.textContent = error.message;
        if ([502, 503].includes(error.status)) {
          try { render(await api("profile")); } catch {}
        }
      }
      finally {
        form.elements.password.value = "";
        controls.forEach((button) => { button.disabled = false; });
      }
    };
    try { render(await api("profile")); }
    catch (error) { output.textContent = error.message; }
  }

  async function start() {
    const forms = document.querySelectorAll("[data-auth]");
    if (forms.length) {
      let token = "";
      const confirmation = document.querySelector("[data-auth=confirm-email]");
      if (confirmation) {
        const readToken = () => {
          if (!location.hash) return;
          token = location.hash.slice(1);
          confirmation.hidden = false;
          history.replaceState(null, "", location.pathname);
        };
        readToken();
        window.addEventListener("hashchange", readToken);
      }
      for (const form of forms) {
        const mode = form.dataset.auth;
        if (mode === "confirm-email") form.hidden = !token;
        form.onsubmit = async (event) => {
          event.preventDefault();
          const submit = form.querySelector("button");
          const output = form.querySelector("[role=status]");
          submit.disabled = true;
          try {
            const data = Object.fromEntries(new FormData(form));
            if (mode === "confirm-email") data.token = token;
            await api(mode, "POST", data);
            if (mode !== "login") {
              form.reset();
              output.textContent = mode === "confirm-email" ? "E-mail confirmado. Agora você pode entrar." : "Link enviado. Confira sua caixa de entrada e a pasta de spam.";
              return;
            }
            channel?.postMessage("session");
            const candidate = new URLSearchParams(location.search).get("next") || "/";
            const next = new URL(candidate, location.origin);
            location.replace(next.origin === location.origin && ["/", "/index.html", "/area.html", "/notificacoes.html", "/perfil.html"].includes(next.pathname) ? next.href : "/");
          } catch (error) { output.textContent = error.message; }
          finally { submit.disabled = false; }
        };
      }
      return;
    }
    try { snapshot = await api("data"); }
    catch (error) {
      if (error.status === 401) return login();
      document.body.className = "auth-page";
      const card = document.createElement("main");
      card.className = "auth-card";
      const heading = document.createElement("h1");
      heading.textContent = "Painel indisponível";
      const detail = document.createElement("p");
      detail.textContent = error.status ? error.message : "Confira a conexão com o servidor e tente de novo.";
      const retry = document.createElement("button");
      retry.textContent = "Tentar novamente";
      retry.onclick = () => location.reload();
      card.append(heading, detail, retry);
      document.body.replaceChildren(card);
      return;
    }
    navigation();
    const profile = document.getElementById("profile-form");
    if (profile) await setupProfile(profile);
    window.addEventListener("beforeunload", (event) => {
      if (pending || failed) { event.preventDefault(); event.returnValue = ""; }
    });
    window.addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });
    async function refreshAccount() {
      await queue;
      try {
        const latest = await api("data");
        if (latest.account !== snapshot.account) { document.body.replaceChildren(); return login(); }
        notificationRecords = latest.records;
        if (!pending && !failed) refreshNotifications(notificationRecords);
      } catch (error) { if (error.status === 401) { document.body.replaceChildren(); login(); } }
    }
    if (channel) channel.onmessage = refreshAccount;
    window.addEventListener("focus", refreshAccount);
    setInterval(() => refreshNotifications(pending || failed ? snapshot.records : notificationRecords || snapshot.records), 30_000);
    const scripts = document.body.dataset.scripts?.split(" ") || [];
    for (const src of scripts) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    document.body.classList.remove("account-loading");
  }

  return {
    start, stage,
    read: (key, fallback) => snapshot.records[key] === undefined ? fallback : structuredClone(snapshot.records[key]),
    ask: (body) => api("gemini", "POST", body)
  };
})();
Hub.start().catch(() => {
  document.body.textContent = "Não foi possível carregar o painel. Recarregue a página para tentar novamente.";
});
