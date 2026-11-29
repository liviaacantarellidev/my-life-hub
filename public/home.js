"use strict";

const homeAreaNames = ["Finanças", "Estudos", "Carreira", "Casa", "Relacionamentos", "Saúde", "Viagens", "Desenvolvimento pessoal"];
const homeSections = { hoje: "Hoje", visao: "Vision Board", atalhos: "Minhas páginas", resumo: "Visão geral", foco: "Foco atual", planejamento: "Planejamento", mural: "Mural", entrada: "Caixa de entrada" };
function homeRead(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function homePreferences() {
  return state.preferences ??= { order: [], collapsed: [], mode: "Confortável" };
}
function moduleRecords() {
  const items = [];
  for (let index = 0; index < homeAreaNames.length; index++) {
    const area = homeRead("my-life-hub-area-v1:" + index);
    const base = "area.html?area=" + index;
    if (index === 0) {
      for (const month of Object.values(area.months || {})) for (const tx of month.transactions || []) {
        items.push({ ...tx, type: "Lançamento", title: tx.title, href: base + "&tx=" + encodeURIComponent(tx.id), due: tx.kind === "Despesa" && tx.status === "Previsto" ? tx.date : "", done: tx.status !== "Previsto" });
      }
      for (const goal of area.goals || []) items.push({ ...goal, type: "Meta", href: base + "#registro-" + encodeURIComponent(goal.id) });
    }
    for (const section of area.sections || []) for (const row of section.records || []) {
      const isTrip = index === 6 && (section.kind === "trips" || section.fields?.some((item) => item.label === "Destino"));
      const href = isTrip ? base + "&trip=" + encodeURIComponent(row.id) : index === 2 && section.template === "Projetos" ? base + "&project=" + encodeURIComponent(row.id) : base + "#registro-" + encodeURIComponent(row.id);
      items.push({ ...row, type: isTrip ? "Viagem" : homeAreaNames[index], href, due: row.reminder || row.review || row.date, done: /^(conclu[ií]d|entregue|realizad|comprado)/i.test(row.status || "") });
      if (!isTrip) continue;
      for (const [key, type] of Object.entries({ itinerary: "Roteiro", lodging: "Hospedagem", transport: "Transporte", bookings: "Reserva", costs: "Gasto de viagem", checklist: "Tarefa de viagem" })) for (const item of row[key] || []) {
        items.push({ ...item, type, href: href + "#registro-" + encodeURIComponent(item.id), due: item.date, done: item.status === "Concluído" || key === "costs" && Boolean(item.financeId) });
      }
    }
  }
  return items;
}
function homeAnchor(title, href) {
  return el("a", title, { href });
}
function hubTasks() {
  return state.tasks.map((row) => ({ ...row, type: "Tarefa", href: "#task-" + encodeURIComponent(row.id) }));
}
function weekEnd() {
  const date = new Date();
  const weekday = date.getDay();
  date.setDate(date.getDate() + (7 - weekday) % 7);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((piece) => String(piece).padStart(2, "0")).join("-");
}
function homeDialog(title, content) {
  $("home-dialog-title").textContent = title;
  $("home-dialog-content").replaceChildren(...content);
  const modal = $("home-dialog");
  if (!modal.open) modal.showModal();
}
function homeList(items, message) {
  const list = el("div", null, { class: "task-list" });
  for (const item of items) {
    const row = el("article", null, { class: "task-row" });
    const info = el("div", null, { class: "task-text" });
    info.append(homeAnchor(item.title || item.type, item.href), el("small", [item.type, item.due && prettyDate(item.due)].filter(Boolean).join(" · ")));
    row.append(info);
    list.append(row);
  }
  if (!items.length) list.append(empty(message));
  return list;
}
function renderHomeExtras() {
  const prefs = homePreferences();
  document.body.classList.toggle("compact-home", prefs.mode === "Compacto");
  document.body.classList.toggle("discreet-home", Boolean(prefs.discreet));
  $("discreet-home").setAttribute("aria-pressed", String(Boolean(prefs.discreet)));
  $("discreet-home").textContent = prefs.discreet ? "◉ Revelar resumos" : "◉ Ocultar resumos";
  const content = $("home-sections");
  const order = [...new Set([...(prefs.order || []), ...Object.keys(homeSections)])];
  for (const id of order) {
    const section = $(id);
    if (!section) continue;
    section.classList.toggle("collapsed-home", Boolean(prefs.collapsed?.includes(id)));
    content.append(section);
  }
  content.classList.toggle("planning-first", Boolean(prefs.planningFirst));
  const today = localDate();
  const todayItems = [...hubTasks(), ...moduleRecords()].filter((row) => !row.done && row.due && (row.due === today || row.due >= today && ["Lançamento", "Reserva", "Tarefa de viagem", "Transporte", "Hospedagem"].includes(row.type))).sort((a,b)=>a.due.localeCompare(b.due)).slice(0, 10);
  $("today-items").replaceChildren(homeList(todayItems, "Tudo em dia por aqui."));
  const inbox = state.inbox || [];
  $("inbox-items").replaceChildren(...(inbox.length ? inbox.map((item) => {
    const row = el("div", null, { class: "task-row" });
    const title = el("div", item.title, { class: "task-text" });
    title.append(el("small", item.type));
    row.append(title);
    if (item.type === "Link") row.append(button("Criar atalho", "organize-link", item.id));
    else row.append(button("Virar tarefa", "organize-capture", item.id));
    row.append(button("Arquivar", "archive-capture", item.id));
    return row;
  }) : [empty("As capturas novas aparecem aqui.")]));
}
function dashboardSettings() {
  const prefs = homePreferences();
  const order = [...new Set([...(prefs.order || []), ...Object.keys(homeSections)])];
  const controls = el("div", null, { class: "filters" });
  controls.append(button("Compacto", "density-compact"), button("Confortável", "density-comfort"), button(prefs.planningFirst ? "Celular: Planejamento primeiro" : "Celular: Foco primeiro", "flip-mobile"));
  const rows = order.map((id, index) => {
    const row = el("div", null, { class: "task-row" });
    row.append(el("span", homeSections[id], { class: "task-text" }), button(prefs.collapsed?.includes(id) ? "Expandir" : "Recolher", "collapse-home", id));
    if (index > 0) row.append(button("Subir", "move-home-up", id));
    if (index < order.length - 1) row.append(button("Descer", "move-home-down", id));
    return row;
  });
  homeDialog("Personalizar início", [controls, ...rows]);
}
function captureDialog() {
  const form = el("form");
  form.append(field("title", "Título", "text", true), field("type", "Tipo", ["Tarefa", "Ideia", "Link"], true, "Tarefa"), el("button", "Capturar", { class: "primary" }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const title = data.get("title").trim();
    if (!title) return;
    (state.inbox ??= []).push({ title, type: data.get("type"), id: globalThis.crypto?.randomUUID?.() || String(Date.now()) });
    $("home-dialog").close();
    save();
  });
  homeDialog("Captura rápida", [form]);
}
function searchDialog() {
  const search = el("input", null, { type: "search", placeholder: "Buscar no My Life Hub", "aria-label": "Buscar no My Life Hub" });
  const results = el("div");
  const pages = state.vision.map((card) => ({ title: card.title, type: "Página", href: "area.html?area=" + encodeURIComponent(card.id) }));
  const all = [...pages, ...hubTasks(), ...moduleRecords()];
  const normalize = (value) => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const query = () => results.replaceChildren(homeList(all.filter((row) => normalize(row.title + " " + row.type).includes(normalize(search.value.trim()))).slice(0, 25), "Nenhum resultado."));
  query();
  search.addEventListener("input", query);
  results.addEventListener("click", (event) => {
    const anchor = event.target.closest("a");
    if (anchor?.getAttribute("href").startsWith("#task-")) {
      filter = "all";
      renderTasks();
      $("home-dialog").close();
    }
  });
  homeDialog("Busca geral", [search, results]);
  search.focus();
}
function focusPicker() {
  const ids = state.focusTaskIds || [];
  const rows = state.tasks.map((task) => {
    const row = el("div", null, { class: "task-row" });
    row.append(el("span", task.title, { class: "task-text" }), button(ids.includes(task.id) ? "Remover do foco" : "Adicionar ao foco", "pin-task", task.id));
    return row;
  });
  homeDialog("Escolher até três prioridades", rows.length ? rows : [empty("Crie uma tarefa no Planejamento para fixá-la aqui.")]);
}
function weekReview() {
  const pending = [...state.tasks].filter((task) => !task.done && (!task.due || task.due <= weekEnd()));
  const rows = pending.map((task) => {
    const row = el("div", null, { class: "task-row" });
    const date = el("input", null, { type: "date", "aria-label": "Reagendar " + task.title });
    date.value = task.due || "";
    date.addEventListener("change", () => { task.due = date.value; save(); });
    row.append(el("span", task.title, { class: "task-text" }), date);
    return row;
  });
  homeDialog("Revisão semanal", [...rows, homeList(moduleRecords().filter((item) => item.due && !item.done && item.due <= weekEnd()), "Nenhum prazo de módulo nesta semana."), button("Escolher prioridades", "pick-focus"), button("Revisar com Gemini", "review-gemini")]);
}
function handleHomeAction(action, id) {
  const prefs = homePreferences();
  if (!action) return false;
  if (action === "home-settings") dashboardSettings();
  else if (action === "capture") captureDialog();
  else if (action === "search-home") searchDialog();
  else if (action === "pick-focus") focusPicker();
  else if (action === "week-review") weekReview();
  else if (action === "review-gemini") { $("home-dialog").close(); openGemini("Revise minha semana. Resuma prazos, metas e pendências das fontes autorizadas e sugira até três tarefas para priorizar."); }
  else if (action === "toggle-discreet") { prefs.discreet = !prefs.discreet; save(); }
  else if (action === "pin-vision") {
    const card = state.vision.find((item) => item.id === id);
    if (card) { card.favorite = !card.favorite; save(); }
  } else if (action === "pin-task") {
    const ids = state.focusTaskIds ??= [];
    if (ids.includes(id)) ids.splice(ids.indexOf(id), 1);
    else if (ids.length < 3) ids.push(id);
    else { say("Remova uma prioridade para adicionar outra."); return true; }
    save(); focusPicker();
  } else if (["organize-capture", "organize-link", "archive-capture"].includes(action)) {
    const item = state.inbox.find((entry) => entry.id === id);
    if (!item) return true;
    if (action === "organize-link") {
      openEditor("links");
      $("editor").elements.title.value = item.title;
      editor.captureId = id;
    } else {
      if (action === "organize-capture") state.tasks.push({ title: item.title, id: item.id });
      state.inbox = state.inbox.filter((entry) => entry !== item);
      save();
    }
  } else if (["density-compact", "density-comfort", "flip-mobile", "collapse-home", "move-home-up", "move-home-down"].includes(action)) {
    if (action.startsWith("density-")) prefs.mode = action === "density-compact" ? "Compacto" : "Confortável";
    if (action === "flip-mobile") prefs.planningFirst = !prefs.planningFirst;
    if (action === "collapse-home") {
      const list = prefs.collapsed ??= [];
      if (list.includes(id)) list.splice(list.indexOf(id), 1);
      else list.push(id);
    }
    if (action.startsWith("move-home-")) {
      const order = [...new Set([...(prefs.order || []), ...Object.keys(homeSections)])];
      const from = order.indexOf(id);
      const to = from + (action.endsWith("up") ? -1 : 1);
      if (from >= 0 && to >= 0 && to < order.length) [order[from], order[to]] = [order[to], order[from]];
      prefs.order = order;
    }
    save(); dashboardSettings();
  } else return false;
  return true;
}
