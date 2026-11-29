"use strict";

const categories = ["Finanças", "Estudos", "Trabalho e carreira", "Metas e objetivos", "Vida pessoal", "Planejamento"];
const noteTypes = ["Frase", "Foto", "Conquista", "Pequena vitória", "Reflexão e gratidão", "Meta concluída", "Memória de viagem"];
const focusFields = { first: "1ª prioridade", second: "2ª prioridade", third: "3ª prioridade", month: "Meta principal do mês", project: "Projeto em destaque", habit: "Hábito que quero desenvolver", gratitude: "Algo pelo qual sou grata" };
const themes = [
  ["💰", "Independência financeira", "1579621970563-ebec7560ff3e"],
  ["🎓", "Estudos e desenvolvimento", "1455390582262-044cdead277a"],
  ["💻", "Carreira e projetos", "1499951360447-b19be8fe80f5"],
  ["🏡", "Casa e estilo de vida", "1616486338812-3dadae4b4ace"],
  ["🤍", "Relacionamentos", "1529156069898-49953e39b3ac"],
  ["🌿", "Saúde e autocuidado", "1506126613408-eca07ce68773"],
  ["✈️", "Viagens e experiências", "1476514525535-07fb3b4ae5f1"],
  ["✨", "Desenvolvimento pessoal", "1456324504439-367cee3b3c32"]
];
const key = "my-life-hub-v1";
const $ = (id) => document.getElementById(id);
let state = {
  vision: themes.map(([emoji, title, image], index) => ({ id: String(index), emoji, title, image: "https://images.unsplash.com/photo-" + image + "?auto=format&fit=crop&w=600&q=80" })),
  links: [], tasks: [], notes: [], focus: {}
};
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) state = { ...state, ...saved };
} catch {
  // Defaults allow the dashboard to open if local storage is unavailable.
}
let filter = "upcoming";
let editor = null;
let feedbackTimer;
const schema = {
  vision: [["title", "Título", "text", true], ["emoji", "Emoji"], ["image", "URL da imagem", "url"], ["quote", "Frase", "textarea"], ["goal", "Objetivo", "textarea"], ["url", "Link da página", "url"]],
  links: [["title", "Nome da página", "text", true], ["url", "Link da página ou endereço interno", "text", true], ["category", "Categoria", categories, true]],
  tasks: [["title", "Tarefa", "text", true], ["due", "Prazo", "date"], ["category", "Categoria", categories], ["url", "Link de referência", "url"]],
  notes: [["title", "Título", "text", true], ["category", "Tipo", noteTypes, true], ["body", "Texto", "textarea"], ["image", "URL da foto", "url"]],
  focus: Object.entries(focusFields).map(([name, label]) => [name, label, "textarea"])
};
const labels = { vision: "card", links: "atalho", tasks: "tarefa", notes: "lembrete" };
function el(tag, content, attrs = {}) {
  const element = document.createElement(tag);
  if (content != null) element.textContent = content;
  Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));
  return element;
}
function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}
function shortcutUrl(value) {
  return /^(?:area\.html\?area=[\w-]+(?:&[\w-]+=[\w.%~-]+)*(?:#[\w.%~-]+)?|#[\w-]+)$/.test(value) ? value : safeUrl(value);
}
function link(title, url, attrs = {}) {
  const href = safeUrl(url);
  return href ? el("a", title, { href, target: "_blank", rel: "noopener noreferrer", ...attrs }) : el("span", title);
}
function image(url, className = "card-image") {
  const src = safeUrl(url);
  if (!src) return el("div", null, { class: className, "aria-hidden": "true" });
  const node = el("img", null, { src, alt: "", loading: "lazy", class: className, referrerpolicy: "no-referrer" });
  node.addEventListener("error", () => node.replaceWith(el("div", null, { class: className, "aria-hidden": "true" })));
  return node;
}
function button(title, action, id, className) {
  return el("button", title, { type: "button", "data-action": action, ...(id !== undefined ? { "data-id": id } : {}), ...(className ? { class: className } : {}) });
}
function empty(message) {
  return el("p", message, { class: "empty" });
}
function say(message) {
  $("feedback").textContent = message;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { $("feedback").textContent = ""; }, 3500);
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    say("Alterações salvas.");
  } catch {
    say("O navegador não conseguiu salvar. As alterações valem para esta sessão.");
  }
  render();
}
function localDate() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}
function prettyDate(value) {
  return new Intl.DateTimeFormat("pt-BR").format(new Date(value + "T12:00:00"));
}
function renderVision() {
  const visible = state.vision.filter((card) => !card.hidden).sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
  $("vision-items").replaceChildren(...(visible.length ? visible.map((card) => {
    const article = el("article", null, { class: "vision-card", id: "card-" + card.id });
    const body = el("div", null, { class: "card-body" });
    const title = el("h3");
    title.append(el("a", [card.emoji, card.title].filter(Boolean).join(" "), { class: "card-open", href: "area.html?area=" + encodeURIComponent(card.id) }));
    body.append(title);
    if (card.goal) body.append(el("p", card.goal));
    if (card.quote) body.append(el("p", "“" + card.quote + "”"));
    if (safeUrl(card.url)) body.append(link("Abrir página", card.url, { class: "card-link" }));
    const menu = el("details", null, { class: "vision-menu" });
    const trigger = el("summary", "⋯", { "aria-label": "Opções de " + card.title });
    const actions = el("div", null, { class: "vision-menu-actions" });
    actions.append(button("Editar card", "vision", card.id), button(card.favorite ? "Desafixar favorito" : "Fixar favorito", "pin-vision", card.id), button("Ocultar do Vision Board", "hide-vision", card.id));
    menu.append(trigger, actions);
    article.append(image(card.image), body, menu);
    return article;
  }) : [empty("Use Personalizar Vision Board para restaurar um card ou adicione um novo.")]));
  renderHiddenVision();
}
function renderHiddenVision() {
  const hidden = state.vision.filter((card) => card.hidden);
  const rows = hidden.map((card) => {
    const row = el("div", null, { class: "item hidden-vision-row" });
    const name = el("span", [card.emoji, card.title].filter(Boolean).join(" "));
    const restore = button("Mostrar novamente", "restore-vision", card.id);
    restore.setAttribute("aria-label", "Mostrar novamente " + card.title);
    row.append(name, restore);
    return row;
  });
  $("hidden-vision-items").replaceChildren(...(rows.length ? rows : [empty("Nenhum card oculto.")]));
}
function renderLinks() {
  const groups = categories.map((category) => {
    const matches = state.links.filter((item) => item.category === category).sort((a,b)=>Number(Boolean(b.pinned))-Number(Boolean(a.pinned)));
    if (!matches.length) return null;
    const group = el("article", null, { class: "item" });
    group.append(el("h3", category));
    matches.forEach((item) => {
      const row = el("div", null, { class: "item-actions" });
      const edit = button("Editar", "links", item.id);
      edit.setAttribute("aria-label", "Editar " + item.title);
      const href = shortcutUrl(item.url);
      row.append(href && !safeUrl(href) ? homeAnchor(item.title, href) : link(item.title, href), " ", edit, " ", button(item.pinned ? "Desafixar" : "Fixar", "pin-link", item.id));
      group.append(row);
    });
    return group;
  }).filter(Boolean);
  $("link-items").replaceChildren(...(groups.length ? groups : [empty("Adicione links para as páginas, calendários e materiais que você usa.")]));
  $("planning-links").replaceChildren(...state.links.filter((item) => item.category === "Planejamento").map((item) => homeAnchor(item.title, shortcutUrl(item.url))));
}
function renderOverview() {
  const metrics = categories.map((category) => {
    const tasks = state.tasks.filter((task) => task.category === category);
    const goals = state.vision.filter((card) => card.goal && (
      (category === "Finanças" && card.id === "0") ||
      (category === "Estudos" && card.id === "1") ||
      (category === "Trabalho e carreira" && card.id === "2") ||
      (category === "Vida pessoal" && ["3", "4", "5", "6", "7"].includes(card.id))
    ));
    if (!tasks.length && !goals.length) return null;
    const box = el("article", null, { class: "item" });
    box.append(el("h3", category));
    if (tasks.length) {
      box.append(el("p", tasks.filter((task) => task.done).length + " de " + tasks.length + " tarefas concluídas"));
      const next = tasks.filter((task) => !task.done && task.due && task.due >= localDate()).sort((a, b) => a.due.localeCompare(b.due))[0];
      if (next) box.append(el("small", "Próxima: " + next.title + " · " + prettyDate(next.due)));
      box.append(el("a", "Ver tarefas", { href: "#planejamento" }));
    }
    goals.forEach((card) => box.append(el("p", card.goal)));
    return box;
  }).filter(Boolean);
  $("resumo").hidden = !metrics.length;
  document.querySelector('nav a[href="#resumo"]').hidden = !metrics.length;
  $("overview-items").replaceChildren(...metrics);
}
function renderFocus() {
  const priorities = el("div", null, { class: "focus-box" });
  const list = el("ol");
  ["first", "second", "third"].forEach((name) => list.append(el("li", state.focus[name] || "—")));
  priorities.append(el("h3", "Minhas 3 prioridades"));
  const pinned = (state.focusTaskIds || []).map((id) => state.tasks.find((task) => task.id === id)).filter(Boolean);
  for (const task of pinned) {
    const label = el("label", null, { class: "focus-task" });
    const check = el("input", null, { type: "checkbox" });
    check.checked = Boolean(task.done);
    check.addEventListener("change", () => { task.done = check.checked; save(); });
    label.append(check, task.title);
    priorities.append(label);
  }
  if (!pinned.length && [state.focus.first, state.focus.second, state.focus.third].some(Boolean)) priorities.append(list);
  priorities.append(button(pinned.length ? "Escolher prioridades" : "Escolher minha primeira prioridade", "pick-focus"));
  const boxes = Object.entries(focusFields).slice(3).map(([name, label]) => {
    const box = el("div", null, { class: "focus-box" });
    box.append(el("h3", label));
    const goal = name === "month" && state.monthGoal && moduleRecords().find((item) => item.id === state.monthGoal.id);
    if (goal) box.append(homeAnchor(goal.title, goal.href), el("p", (goal.progress || 0) + "% · " + (goal.detail || "Definir próximo passo")));
    else if (state.focus[name]) box.append(el("p", state.focus[name]));
    else box.append(button("Definir", "focus"));
    return box;
  });
  $("focus-items").replaceChildren(priorities, ...boxes);
}
function renderTasks() {
  const today = localDate();
  const inFilter = (task) => filter === "all" || (filter === "done" ? Boolean(task.done) : !task.done && (filter === "today" ? task.due === today : filter === "week" ? task.due >= today && task.due <= weekEnd() : filter === "undated" ? !task.due : !task.due || task.due >= today));
  const tasks = state.tasks.filter(inFilter);
  tasks.sort((a, b) => Number(a.done) - Number(b.done) || (a.due || "9999").localeCompare(b.due || "9999"));
  const rows = tasks.map((task) => {
    const row = el("article", null, { class: "task-row" + (task.done ? " is-done" : ""), id: "task-" + task.id });
    const check = el("input", null, { type: "checkbox", "aria-label": "Concluir " + task.title });
    check.checked = Boolean(task.done);
    check.addEventListener("change", () => { task.done = check.checked; save(); document.getElementById("task-" + task.id)?.querySelector("input")?.focus(); });
    const content = el("div", null, { class: "task-text" });
    const meta = [task.due ? prettyDate(task.due) : "Sem prazo", task.category].filter(Boolean).join(" · ");
    const title = el("strong");
    title.append(link(task.title, task.url));
    content.append(title, el("small", meta));
    const edit = button("Editar", "tasks", task.id);
    edit.setAttribute("aria-label", "Editar " + task.title);
    row.append(check, content, edit);
    return row;
  });
  const modules = moduleRecords().filter((row) => (row.due || row.type === "Tarefa de viagem") && inFilter(row)).sort((a,b)=>(a.due || "9999").localeCompare(b.due || "9999"));
  if (modules.length) rows.push(homeList(modules, ""));
  $("task-items").replaceChildren(...(rows.length ? rows : [empty("Nenhuma tarefa nesta visualização.")]));
  document.querySelectorAll("[data-filter]").forEach((control) => control.setAttribute("aria-pressed", String(control.dataset.filter === filter)));
}
function renderNotes() {
  const items = state.notes.map((note) => {
    const box = el("article", null, { class: "item", id: "note-" + note.id });
    if (note.image) box.append(image(note.image, "note-image"));
    box.append(el("h3", note.title), el("small", note.category));
    if (note.body) box.append(el("p", note.body));
    const actions = el("div", null, { class: "item-actions" });
    actions.append(button("Editar", "notes", note.id), button("Destacar", "feature-note", note.id));
    box.append(actions);
    return box;
  });
  const featured = Math.max(0, state.notes.findIndex((note) => note.id === state.featuredNote));
  if (items.length) {
    const highlight = items.splice(featured, 1)[0];
    highlight.classList.add("featured-note");
    highlight.prepend(el("small", "Em destaque"));
    const gallery = el("details", null, { class: "reminder-gallery" });
    gallery.append(el("summary", "Ver galeria completa"), ...items);
    if (items.some((item) => "#" + item.getAttribute("id") === location.hash)) gallery.open = true;
    $("note-items").replaceChildren(highlight, ...(items.length ? [gallery] : []));
  } else $("note-items").replaceChildren(empty("Guarde aqui fotos, frases e pequenas vitórias."));
}
function render() {
  renderVision();
  renderLinks();
  renderOverview();
  renderFocus();
  renderTasks();
  renderNotes();
  renderHomeExtras();
}
function field(name, label, type = "text", required = false, value = "") {
  const container = el("label", label);
  const input = Array.isArray(type) ? el("select") :
    type === "textarea" ? el("textarea", null, { maxlength: "3000" }) :
    el("input", null, { type, maxlength: type === "url" ? "2000" : "180" });
  if (Array.isArray(type)) {
    input.append(el("option", "Selecione", { value: "" }));
    type.forEach((option) => input.append(el("option", option, { value: option })));
  }
  input.name = name;
  input.addEventListener("input", () => input.setCustomValidity(""));
  input.required = required;
  input.value = value || "";
  container.append(input);
  return container;
}
function openEditor(type, id) {
  editor = { type, id };
  const row = type === "focus" ? state.focus : state[type].find((item) => item.id === id) || {};
  $("dialog-title").textContent = type === "focus" ? "Editar foco" : (id !== undefined ? "Editar " : "Adicionar ") + labels[type];
  const actions = el("div", null, { class: "form-actions" });
  actions.append(el("button", "Salvar", { type: "submit", class: "primary" }));
  if (id !== undefined) actions.append(button("Excluir", "delete", id, "danger"));
  const fields = schema[type].map(([name, label, inputType, required]) => field(name, label, inputType, required, row[name]));
  $("editor").replaceChildren(...fields, actions);
  if (type === "links") {
    const records = [...state.vision.map((card) => ({ title: card.title, href: "area.html?area=" + encodeURIComponent(card.id) })), ...moduleRecords()];
    const picker = field("internal-picker", "Escolher página ou registro interno", records.map((item) => item.title + " · " + item.href));
    picker.querySelector("select").addEventListener("change", (event) => {
      const record = records.find((item) => item.title + " · " + item.href === event.target.value);
      if (!record) return;
      $("editor").elements.url.value = record.href;
      $("editor").elements.url.setCustomValidity("");
    });
    picker.querySelector("select").removeAttribute("name");
    $("editor").insertBefore(picker, actions);
  }
  $("dialog").showModal();
}
const aiGroups = {
  focus: ["Foco atual", "foco"],
  tasks: ["Tarefas e planejamento", "planejamento"],
  vision: ["Objetivos do Vision Board", "visao"],
  notes: ["Mural pessoal", "mural"],
  modules: ["Registros dos módulos", "planejamento"]
};
function openGemini(question = "") {
  editor = { type: "gemini", review: Boolean(question) };
  $("dialog-title").textContent = "Perguntar ao Gemini";
  const sources = el("fieldset");
  sources.append(el("legend", "Dados que você autoriza enviar nesta pergunta"));
  Object.entries(aiGroups).forEach(([name, [label]]) => {
    const wrapper = el("label");
    wrapper.append(el("input", null, { name: "source", type: "checkbox", value: name }), label);
    sources.append(wrapper);
  });
  $("editor").replaceChildren(field("question", "Sua pergunta", "textarea", true, question), sources,
    el("button", "Perguntar", { type: "submit", class: "primary" }), el("div", null, { class: "answer", role: "status" }));
  $("dialog").showModal();
}
async function askGemini(form, data) {
  const sections = data.getAll("source").filter((source) => Object.hasOwn(aiGroups, source));
  const answer = form.querySelector(".answer");
  if (!sections.length) { answer.textContent = "Selecione pelo menos uma fonte."; return; }
  const submit = form.querySelector('[type="submit"]');
  const context = Object.fromEntries(sections.map((source) => {
    const values = source === "modules" ? moduleRecords().filter((item) => item.due || editor.review).slice(0, 70).map(({ id, title, type, due, done, href }) => ({ id, title, type, due, done, href })) : state[source];
    const entries = Array.isArray(values) ? values.map(({ image, ...item }) => item) : values;
    return [aiGroups[source][0], entries];
  }));
  submit.disabled = true;
  answer.textContent = "Consultando Gemini…";
  try {
    const response = await fetch("/api/gemini", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: String(data.get("question")).trim(), context, today: localDate() })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.text) throw new Error(result.error || "Ative o servidor opcional com a chave do Gemini para usar este recurso.");
    answer.textContent = result.text;
    if (editor.review && sections.includes("tasks")) answer.append(button("Escolher tarefas para o Foco", "accept-review"));
    sections.forEach((source) => {
      const [label, section] = aiGroups[source];
      const anchor = el("a", label, { href: "#" + section });
      anchor.addEventListener("click", () => { if ($("dialog").open) $("dialog").close(); });
      answer.append(anchor);
    });
  } catch (error) {
    answer.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}
$("editor").addEventListener("submit", (event) => {
  event.preventDefault();
  const { type, id } = editor;
  const data = new FormData(event.currentTarget);
  if (type === "gemini") { void askGemini(event.currentTarget, data); return; }
  const values = Object.fromEntries([...data].map(([name, value]) => [name, value.trim()]));
  const invalid = schema[type].find(([name, , inputType, required]) => (required && !values[name]) || (inputType === "url" && values[name] && !safeUrl(values[name])));
  if (type === "links" && !shortcutUrl(values.url)) { event.currentTarget.elements.url.setCustomValidity("Informe uma URL http/https ou o endereço interno da página."); event.currentTarget.elements.url.reportValidity(); return; }
  if (invalid) { say("Confira o campo " + invalid[1] + "."); event.currentTarget.elements[invalid[0]].focus(); return; }
  if (type === "focus") {
    state.focus = values;
  } else if (id !== undefined) {
    Object.assign(state[type].find((item) => item.id === id), values);
  } else {
    state[type].push({ id: globalThis.crypto?.randomUUID?.() || Date.now().toString(36), ...values });
  }
  if (editor.captureId) state.inbox = state.inbox.filter((item) => item.id !== editor.captureId);
  $("dialog").close();
  save();
});
document.addEventListener("click", (event) => {
  const activeMenu = event.target.closest(".vision-menu");
  document.querySelectorAll(".vision-menu[open]").forEach((menu) => {
    if (menu !== activeMenu) menu.open = false;
  });
  const control = event.target.closest("button");
  if (!control) return;
  const { action, id, filter: newFilter } = control.dataset;
  if (newFilter) { filter = newFilter; renderTasks(); return; }
  if (action === "close") { $("dialog").close(); return; }
  if (action === "gemini") { openGemini(); return; }
  if (action === "customize-vision") { $("vision-settings").showModal(); return; }
  if (action === "hide-vision" || action === "restore-vision") {
    const card = state.vision.find((item) => item.id === id);
    if (!card) return;
    card.hidden = action === "hide-vision";
    save();
    if (card.hidden) $("customize-vision").focus();
    else ($("hidden-vision-items").querySelector("button") || $("vision-settings").querySelector("button")).focus();
    return;
  }
  if (activeMenu && (action === "vision" || action === "pin-vision")) activeMenu.open = false;
  if (action === "pin-link") { const item = state.links.find((row) => row.id === id); if (item) { item.pinned = !item.pinned; save(); } return; }
  if (action === "feature-note") { state.featuredNote = id; save(); return; }
  if (action === "accept-review") { $("dialog").close(); focusPicker(); return; }
  if (handleHomeAction(action, id)) return;
  if (action === "delete" && confirm("Excluir este registro?")) {
    state[editor.type] = state[editor.type].filter((item) => item.id !== id);
    $("dialog").close();
    save();
    return;
  }
  if (Object.hasOwn(schema, action)) openEditor(action, id);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const menu = document.querySelector(".vision-menu[open]");
  if (!menu) return;
  menu.open = false;
  menu.querySelector("summary").focus();
});
function markSection() {
  const section = location.hash || "#inicio";
  highlightSection(section); 
}
function highlightSection(section) {
  document.querySelectorAll("nav[aria-label=\"Navegação principal\"] a").forEach((anchor) => {
    if (anchor.hash === section) anchor.setAttribute("aria-current", "location");
    else anchor.removeAttribute("aria-current");
  });
}
window.addEventListener("hashchange", markSection);
window.addEventListener("storage", (event) => {
  if (event.key === key && event.newValue) { try { state = { ...state, ...JSON.parse(event.newValue) }; } catch {} }
  if (event.key === key || event.key?.startsWith("my-life-hub-area-v1:")) render();
});
$("today").dateTime = localDate();
$("today").textContent = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
render();
markSection();
if (typeof IntersectionObserver !== "undefined") {
  const visibleSections = new Set();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => entry.isIntersecting ? visibleSections.add(entry.target) : visibleSections.delete(entry.target));
    const first = [...visibleSections].sort((a,b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
    if (first) highlightSection("#" + first.id);
    else if (window.scrollY < 100) highlightSection("#inicio");
  }, {rootMargin: "-18% 0px -48% 0px"});
  document.querySelectorAll("nav[aria-label=\"Navegação principal\"] a[href^=\"#\"]").forEach((anchor) => {
    const next = $(anchor.hash.slice(1));
    if (next && next.id !== "inicio") observer.observe(next);
  });
}
