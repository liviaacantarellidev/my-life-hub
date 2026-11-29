"use strict";

const field = (key, label, type = "text", required = false) => ({ key, label, type, required });
const titleField = (label) => field("title", label, "text", true);
const detail = (label = "Anotações") => field("detail", label, "textarea");
const deadline = (label = "Prazo") => field("date", label, "date");
const status = (...options) => field("status", "Status", options);
const reference = field("reference", "Link de referência", "url");
const tracks = {
  "1": ["Organize cursos, estudos e revisões.", [
    ["Cursos e disciplinas", titleField("Curso ou disciplina"), field("provider", "Instituição"), deadline(), status("A iniciar", "Em andamento", "Concluído"), detail(), reference],
    ["Sessões e revisões", titleField("Assunto"), deadline("Data da sessão"), field("duration", "Duração"), detail("O que estudar ou revisar")],
    ["Materiais de estudo", titleField("Material"), reference, detail()]
  ]],
  "2": ["Acompanhe projetos, entregas e próximos passos profissionais.", [
    ["Projetos", titleField("Projeto"), deadline(), status("Ideia", "Em andamento", "Entregue"), detail("Objetivo e próximo passo"), reference],
    ["Entregas", titleField("Entrega"), field("project", "Projeto relacionado"), deadline(), status("Pendente", "Em andamento", "Concluída"), detail()],
    ["Desenvolvimento de carreira", titleField("Competência ou oportunidade"), detail("Plano de ação"), deadline()]
  ]],
  "3": ["Planeje melhorias, compras e rotinas da casa.", [
    ["Ambientes e melhorias", titleField("Ambiente ou melhoria"), detail("Plano"), deadline(), status("Ideia", "Em andamento", "Concluído")],
    ["Lista de compras", titleField("Item"), field("priority", "Prioridade", ["Baixa", "Média", "Alta"]), status("A comprar", "Comprado"), detail()],
    ["Rotinas da casa", titleField("Rotina"), field("frequency", "Frequência"), detail()]
  ]],
  "4": ["Reserve espaço para pessoas, encontros e datas importantes.", [
    ["Pessoas e momentos", titleField("Pessoa ou grupo"), deadline("Data importante"), detail("Como quero cultivar essa relação")],
    ["Encontros e planos", titleField("Plano"), deadline("Data"), status("Ideia", "Combinado", "Realizado"), detail()]
  ]],
  "5": ["Organize hábitos, descanso e compromissos de autocuidado.", [
    ["Hábitos de autocuidado", titleField("Hábito"), field("frequency", "Frequência"), status("A iniciar", "Praticando", "Pausado"), detail()],
    ["Compromissos", titleField("Compromisso"), deadline("Data"), field("place", "Local"), detail()],
    ["Registro de bem-estar", titleField("Registro"), deadline("Data"), detail("Como me senti")]
  ]],
  "6": ["Guarde destinos, itinerários e experiências que deseja viver.", [
    ["Destinos e viagens", titleField("Destino"), deadline("Data prevista"), status("Sonho", "Planejando", "Reservada", "Realizada"), detail("Roteiro e pendências"), reference],
    ["Experiências", titleField("Experiência"), field("place", "Local"), deadline("Data"), detail()]
  ]],
  "7": ["Transforme intenções em ações, hábitos e reflexões.", [
    ["Objetivos pessoais", titleField("Objetivo"), deadline(), status("A iniciar", "Em andamento", "Concluído"), detail("Próximo passo")],
    ["Hábitos", titleField("Hábito"), field("frequency", "Frequência"), detail("Como praticar")],
    ["Reflexões", titleField("Título"), deadline("Data"), detail("Reflexão")]
  ]]
};
const categories = ["Moradia", "Alimentação", "Transporte", "Saúde", "Educação", "Lazer", "Contas", "Dívidas", "Outros"];
const financial = {
  budgets: [titleField("Categoria"), field("amount", "Limite em R$", "money", true), detail()],
  goals: [titleField("Meta"), field("amount", "Valor alvo em R$", "money", true), field("saved", "Valor reservado em R$", "money"), deadline(), detail()]
};
const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get("area");
const finance = id === "0";
const defaultTitles = ["Independência financeira", "Estudos e desenvolvimento", "Carreira e projetos", "Casa e estilo de vida", "Relacionamentos", "Saúde e autocuidado", "Viagens e experiências", "Desenvolvimento pessoal"];
const defaultIcons = ["💰", "🎓", "💻", "🏡", "🤍", "🌿", "✈️", "✨"];
const key = "my-life-hub-area-v1:" + id;
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const monthFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const money = (value) => currency.format((value || 0) / 100);
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function el(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function button(label, action, className) {
  const node = el("button", label, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}
function http(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}
function external(label, value) {
  const anchor = el("a", label);
  anchor.href = http(value);
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}
function dateText(value) {
  return value.split("-").reverse().join("/");
}
function monthKey(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}
function newId() {
  return globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
}
const card = read("my-life-hub-v1", {}).vision?.find((row) => row.id === id);
const existing = id !== null && (card || Object.hasOwn(defaultTitles, id) && /^\d+$/.test(id));
const definition = Object.hasOwn(tracks, id) ? tracks[id] : ["Organize seus objetivos, ideias e referências.", [
  ["Objetivos", titleField("Objetivo"), deadline(), status("A iniciar", "Em andamento", "Concluído"), detail(), reference],
  ["Ideias e referências", titleField("Título"), detail(), reference]
]];
const data = read(key, {
  settings: {}, months: {}, goals: [],
  sections: finance ? [] : definition[1].map(([title, ...fields]) => ({ id: newId(), title, fields, records: [] }))
});
let selectedMonth = monthKey(new Date());
let feedbackTimer;

function feedback(text) {
  $("feedback").textContent = text;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { $("feedback").textContent = ""; }, 4000);
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    feedback("Alterações salvas.");
  } catch { feedback("O navegador não conseguiu salvar. As alterações valem nesta sessão."); }
  render();
}
function editor(title, fields, record, onSave, onDelete, options = {}) {
  const dialog = $("area-dialog");
  const form = $("area-form");
  $("area-dialog-title").textContent = title;
  const controls = fields.map(({ key, label, type, required }) => {
    const wrapper = el("label", label);
    const control = el(Array.isArray(type) ? "select" : type === "textarea" ? "textarea" : "input");
    if (Array.isArray(type)) {
      ["", ...type].forEach((value) => {
        const option = el("option", value || "Selecione");
        option.value = value;
        control.append(option);
      });
    } else if (type !== "textarea") {
      control.type = ["money", "signedMoney", "percent"].includes(type) ? "number" : type;
      if (type === "percent") { control.step = "1"; control.min = "0"; control.max = "100"; }
      if (["money", "signedMoney"].includes(type)) { control.step = "0.01"; control.min = type === "money" ? (key === "saved" ? "0" : "0.01") : "-999999999.99"; control.max = "999999999.99"; }
      if (type === "date" && options.minDate) { control.min = options.minDate; control.max = options.maxDate; }
      if (key === "category" && options.suggestions?.length) control.setAttribute("list", "finance-categories");
    }
    control.name = key;
    if (type === "number") { control.min = "1"; control.step = "1"; }
    control.required = Boolean(required);
    control.value = ["money", "signedMoney"].includes(type) && record[key] != null ? String(record[key] / 100) : record[key] ?? "";
    control.addEventListener("input", () => control.setCustomValidity(""));
    wrapper.append(control);
    return wrapper;
  });
  const actions = el("div", null, "form-actions");
  const submit = el("button", "Salvar", "primary");
  submit.type = "submit";
  actions.append(submit);
  if (onDelete) actions.append(button("Excluir", () => {
    if (!confirm(options.deleteMessage || "Excluir este registro?")) return;
    onDelete();
    dialog.close();
    save();
  }, "danger"));
  form.replaceChildren(...controls, actions);
  if (options.suggestions?.length) {
    const list = el("datalist");
    list.id = "finance-categories";
    options.suggestions.forEach((value) => {
      const suggestion = el("option");
      suggestion.value = value;
      list.append(suggestion);
    });
    form.append(list);
  }
  options.setup?.(form);
  form.onsubmit = (event) => {
    event.preventDefault();
    const cleaned = {};
    for (const { key, type, required } of fields) {
      const control = form.elements.namedItem(key);
      if (control.disabled) continue;
      const value = control.value.trim();
      if ((required && !value) || (type === "url" && value && !http(value))) {
        control.setCustomValidity(type === "url" ? "Informe um endereço http ou https." : "Preencha este campo.");
        control.reportValidity();
        return;
      }
      cleaned[key] = ["money", "signedMoney"].includes(type) ? (value ? Math.round(Number(value) * 100) : null) : value;
    }
    const problem = options.validate?.(cleaned);
    if (problem) {
      const control = form.elements.namedItem(problem.key);
      control.setCustomValidity(problem.message);
      control.reportValidity();
      return;
    }
    try { onSave(cleaned); }
    catch { feedback("Não foi possível salvar o registro."); return; }
    dialog.close();
    save();
    options.afterSave?.();
  };
  dialog.showModal();
}
function recordEditor(label, fields, records, record, defaults = {}, options = {}) {
  editor(record ? "Editar " + label : "Adicionar " + label, fields, record ?? defaults, (values) => {
    if (record) Object.assign(record, values);
    else records.push({ id: newId(), ...values });
  }, record ? () => records.splice(records.indexOf(record), 1) : undefined, options);
}
function pane(title, label, action) {
  const section = el("section", null, "area-pane");
  const head = el("div", null, "section-head");
  head.append(el("h2", title));
  if (action) head.append(button(label, action));
  section.append(head);
  return section;
}
function editPage() {
  const fields = [titleField("Título da página"), field("emoji", "Emoji"), field("description", "Descrição", "textarea"), field("image", "URL da capa", "url"), field("notes", "Anotações da página", "textarea"), reference];
  editor("Personalizar página", fields, {
    title: pageTitle(), emoji: data.settings.emoji ?? card?.emoji ?? defaultIcons[id],
    description: pageDescription(), image: data.settings.image ?? card?.image,
    reference: data.settings.reference ?? card?.url, notes: data.settings.notes
  }, (values) => { data.settings = values; });
}
function pageTitle() { return data.settings.title || card?.title || defaultTitles[id]; }
function pageDescription() { return data.settings.description ?? card?.goal ?? (finance ? "Planejamento financeiro mês a mês." : definition[0]); }
function sectionEditor(section) {
  const fields = [titleField("Nome da seção")];
  editor(section ? "Editar seção" : "Criar seção", fields, section || {}, (values) => {
    if (section) section.title = values.title;
    else data.sections.push({ id: newId(), title: values.title, fields: [titleField("Título"), detail(), reference], records: [] });
  }, section ? () => data.sections.splice(data.sections.indexOf(section), 1) : undefined, {
    deleteMessage: "Excluir esta seção e todos os seus registros?"
  });
}
function renderSections() {
  const sections = data.sections.filter((section) => id !== "6" || section !== travelSection());
  const first = id === "2" ? "Projetos" : id === "5" ? "Hábitos de autocuidado" : null;
  const preferred = sections.find((section) => first && (section.template || section.title) === first);
  const study = id === "1" && nextStudyDeadline();
  return [...(study ? [study] : []), ...(preferred ? [preferred, ...sections.filter((section) => section !== preferred)] : sections).map(moduleSection)];
}
function table(headers, rows, message) {
  if (!rows.length) return el("p", message, "empty");
  const wrap = el("div", null, "area-table-wrap");
  const table = el("table", null, "area-table");
  const head = el("thead");
  const headRow = el("tr");
  headers.forEach((name) => {
    const cell = el("th", name);
    cell.scope = "col";
    headRow.append(cell);
  });
  head.append(headRow);
  const body = el("tbody");
  rows.forEach((row) => {
    const tr = el("tr");
    row.forEach((value) => {
      const cell = el("td");
      if (typeof value === "string") cell.textContent = value;
      else cell.append(value);
      tr.append(cell);
    });
    body.append(tr);
  });
  table.append(head, body);
  wrap.append(table);
  return wrap;
}
function render() {
  if (!existing) {
    $("area-title").textContent = "Área indisponível";
    $("area-description").textContent = "Abra um card pelo Vision Board.";
    return;
  }
  const query = new URLSearchParams(location.search);
  const trip = id === "6" && query.has("trip") ? travelSection().records.find((row) => row.id === query.get("trip")) : null;
  $("area-cover").hidden = Boolean(trip);
  document.body.classList.toggle("finance-page", finance);
  $("area-title").textContent = id === "6" ? "Viagens e experiências" : pageTitle();
  $("area-icon").textContent = data.settings.emoji ?? card?.emoji ?? defaultIcons[id] ?? "✧";
  $("area-description").textContent = pageDescription();
  document.title = pageTitle() + " | My Life Hub";
  const image = http(data.settings.image ?? card?.image);
  $("area-cover").style.backgroundImage = image ? 'linear-gradient(90deg,#f3e6dbfa 12%,#f3e6dbe0 55%,#f3e6db69),url("' + image.replaceAll('"', "%22") + '")' : "";
  const settings = el("details", null, "area-settings area-actions");
  settings.append(el("summary", "Ações da página"));
  const menu = el("div", null, "vision-menu-actions");
  const ref = data.settings.reference ?? card?.url;
  if (http(ref)) menu.append(external("Abrir referência", ref));
  menu.append(button("Nova seção", () => {settings.open = false; sectionEditor();}), button("Perguntar ao Gemini", () => {settings.open = false; areaAssistant();}), button("Personalizar página", () => {settings.open = false; editPage();}));
  settings.append(menu);
  const notes = data.settings.notes ? el("p", data.settings.notes, "item area-note") : null;
  if (id === "5") document.body.classList.add("sage");
  const content = query.has("project") && id === "2" ? [projectDetail(query.get("project"))] : [
    ...(finance ? financeContent() : id === "6" ? travelContent() : id === "4" ? [relationshipCalendar()] : []),
    ...(id === "6" && query.has("trip") ? [] : renderSections())
  ];
  if (finance) content[0]?.append(settings);
  $("area-content").replaceChildren(...(trip || finance ? [] : [settings]), ...content, ...(notes && !trip ? [notes] : []));
}
upgradeModules();
render();
if (location.hash.startsWith("#registro-")) {
  try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); } catch {}
}
