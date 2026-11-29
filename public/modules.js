"use strict";

const moduleAdditions = () => ({
  "1": { "Cursos e disciplinas": [field("grade", "Nota"), field("assessment", "Tipo de avaliação")], "Sessões e revisões": [field("course", "Disciplina ou curso")], "Agenda de provas e entregas": [titleField("Prova ou entrega"), field("course", "Disciplina"), field("assessment", "Tipo", ["Prova", "Trabalho", "Entrega"]), deadline(), field("grade", "Nota"), status("Pendente", "Concluído"), reference] },
  "2": { "Projetos": [field("priority", "Prioridade", ["Baixa", "Média", "Alta"]), field("next", "Próxima ação")], "Entregas": [field("priority", "Prioridade", ["Baixa", "Média", "Alta"]), reference] },
  "3": { "Ambientes e melhorias": [field("room", "Cômodo"), field("measure", "Medidas"), field("price", "Preço em R$", "money"), reference], "Lista de compras": [field("room", "Cômodo"), field("measure", "Medidas"), field("price", "Preço em R$", "money"), reference], "Manutenção": [titleField("Serviço"), field("room", "Cômodo"), deadline(), field("price", "Preço em R$", "money"), status("Pendente", "Concluído"), reference, detail()] },
  "4": { "Pessoas e momentos": [field("occasion", "Ocasião"), field("gift", "Ideia de presente"), field("reminder", "Data do lembrete", "date")], "Memórias": [titleField("Memória"), deadline("Data"), field("photo", "URL da foto", "url"), detail()] },
  "5": { "Registro de bem-estar": [field("sleep", "Horas de sono"), field("energy", "Energia", ["Baixa", "Média", "Alta"])] },
  "7": { "Objetivos pessoais": [field("quarter", "Trimestre", ["1º", "2º", "3º", "4º"]), field("review", "Data de revisão", "date"), field("progress", "Progresso em %", "percent")], "Reflexões": [field("type", "Tipo", ["Reflexão", "Conquista"])] }
});
function upgradeModules() {
  const additions = moduleAdditions();
  if (!Object.hasOwn(additions, id)) return;
  for (const [name, fields] of Object.entries(additions[id])) {
    const original = tracks[id][1].find(([title]) => title === name);
    const section = data.sections.find((item) => item.template === name || item.title === name ||
      original && item.fields.length === original.length - 1 && item.fields.every((item, index) => item.key === original[index + 1].key && item.label === original[index + 1].label));
    if (!section) {
      if (!original) data.sections.push({ id: newId(), title: name, template: name, fields, records: [] });
      continue;
    }
    section.template = name;
    for (const entry of fields) if (!section.fields.some((item) => item.key === entry.key)) section.fields.push(entry);
  }
}
function recordCard(section, record, projectList = true) {
  const item = el("article", null, "item");
  item.id = "registro-" + record.id;
  const heading = el("h3");
  if (id === "2" && projectList && section.template === "Projetos") heading.append(moduleLink(record.title, "area.html?area=2&project=" + encodeURIComponent(record.id)));
  else heading.textContent = record.title;
  item.append(heading);
  const info = el("dl", null, "area-fields");
  for (const { key, label, type } of section.fields.slice(1)) {
    const value = record[key];
    if (value == null || value === "") continue;
    const line = el("div");
    const description = el("dd");
    if (type === "url" && http(value)) description.append(external("Abrir link", value));
    else description.textContent = type === "date" ? dateText(value) : type === "money" ? money(value) : type === "percent" ? value + "%" : value;
    line.append(el("dt", label), description);
    info.append(line);
  }
  item.append(info);
  const actions = el("div", null, "filters");
  actions.append(button("Editar", () => recordEditor("registro", section.fields, section.records, record)));
  const statuses = section.fields.find((entry) => entry.key === "status");
  const done = statuses?.type.find((entry) => /^(conclu[ií]d|entregue|realizad|comprado)/i.test(entry));
  if (done && record.status !== done) actions.append(button("Concluir", () => { record.status = done; save(); }));
  if (done && record.status === done) actions.append(button("Reabrir", () => { record.status = statuses.type[0]; save(); }));
  if (id === "5" && section.title === "Hábitos de autocuidado") {
    const now = new Date(), days = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    const dates = el("div", null, "filters");
    for (let index = 0; index < days.length; index++) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const key = monthKey(day) + "-" + String(day.getDate()).padStart(2, "0");
      const check = button(days[index], () => {
        const log = record.checks ??= {};
        if (log[key]) delete log[key];
        else log[key] = true;
        save();
      });
      check.setAttribute("aria-label", record.title + " em " + dateText(key));
      check.setAttribute("aria-pressed", String(Boolean(record.checks?.[key])));
      dates.append(check);
    }
    item.append(dates);
  }
  if (id === "7" && section.template === "Objetivos pessoais") {
    const progress = el("progress");
    progress.value = Number(record.progress) || 0;
    progress.max = 100;
    progress.setAttribute("aria-label", "Progresso de " + record.title);
    item.append(progress);
    actions.append(button("Fixar como meta do mês", () => {
      const hub = read("my-life-hub-v1", {});
      hub.monthGoal = { id: record.id, area: id };
      localStorage.setItem("my-life-hub-v1", JSON.stringify(hub));
      feedback("Meta vinculada ao Foco atual.");
    }));
  }
  item.append(actions);
  return item;
}
let relationshipMonth = null;
function relationshipCalendar() {
  relationshipMonth ??= monthKey(new Date());
  const dates = data.sections.flatMap((section) => section.records).filter((row) => row.date || row.reminder);
  const block = pane("Calendário de datas importantes");
  const bar = el("div", null, "finance-calendar-title");
  const step = (offset) => { relationshipMonth = shiftMonth(relationshipMonth, offset); render(); };
  bar.append(button("Anterior", () => step(-1)), el("strong", monthFormat.format(new Date(relationshipMonth + "-01T12:00:00"))), button("Próximo", () => step(1)));
  const items = dates.flatMap((row) => [[row.date, row.title], [row.reminder, "Lembrete: " + row.title]].filter(([date]) => date?.startsWith(relationshipMonth)).map(([date, title]) => ({ date, title, id: row.id }))).sort((a,b)=>a.date.localeCompare(b.date));
  block.append(bar, table(["Data", "Ocasião ou lembrete"], items.map((row) => [dateText(row.date), moduleLink(row.title, "#registro-" + encodeURIComponent(row.id))]), "Nenhuma data cadastrada para este mês."));
  return block;
}
function nextStudyDeadline() {
  const now = new Date();
  const today = monthKey(now) + "-" + String(now.getDate()).padStart(2, "0");
  const agenda = data.sections.find((section) => section.template === "Agenda de provas e entregas");
  if (!agenda) return null;
  const next = [...agenda.records].filter((row) => row.status !== "Concluído" && row.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const box = el("section", null, "item next-study");
  box.append(el("h2", "Próxima prova ou entrega"),
    next ? moduleLink(next.title + " · " + dateText(next.date), "#registro-" + encodeURIComponent(next.id))
      : button("Adicionar prova ou entrega", () => recordEditor("prova ou entrega", agenda.fields, agenda.records, null), "primary"));
  return box;
}
function moduleSection(section) {
  const label = section.title === "Sessões e revisões" ? "Registrar sessão" : section.title === "Hábitos de autocuidado" ? "Registrar hábito" : "+ Adicionar";
  const block = pane(section.title, label, () => recordEditor("registro", section.fields, section.records, null));
  const grid = el("div", null, "area-grid");
  if (section.template === "Projetos") {
    const byStage = new Map();
    for (const row of section.records) {
      const stage = row.status || "Ideia";
      if (!byStage.has(stage)) byStage.set(stage, []);
      byStage.get(stage).push(row);
    }
    for (const [stage, rows] of byStage) {
      const column = el("section", null, "task-list");
      column.append(el("strong", stage), ...rows.map((row) => recordCard(section, row)));
      grid.append(column);
    }
    grid.classList.add("project-board");
  } else {
    const rows = [...section.records].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    grid.append(...rows.map((row) => recordCard(section, row)));
  }
  block.append(section.records.length ? grid : el("p", "Nenhum registro nesta seção.", "empty"));
  const actions = el("div", null, "item-actions");
  actions.append(button("Editar seção", () => sectionEditor(section)));
  block.append(actions);
  return block;
}
function projectDetail(projectId) {
  const section = data.sections.find((item) => item.template === "Projetos");
  const project = section?.records.find((row) => row.id === projectId);
  if (!project) return el("p", "Projeto indisponível.", "empty");
  document.title = project.title + " | Carreira";
  const wrapper = el("div");
  const block = pane(project.title);
  block.prepend(moduleLink("Carreira", "area.html?area=2"), el("span", " › " + project.title));
  block.append(recordCard(section, project, false));
  const deliveries = data.sections.find((item) => item.template === "Entregas");
  const matches = (deliveries?.records || []).filter((row) => row.projectId === project.id || !row.projectId && row.project === project.title);
  const tasks = pane("Tarefas e entregas", deliveries ? "+ Adicionar entrega" : "", deliveries ? () => {
    editor("Adicionar entrega", deliveries.fields, { project: project.title, status: "Pendente" }, (values) => {
      deliveries.records.push({ id: newId(), ...values, projectId: project.id, project: project.title });
    });
  } : undefined);
  tasks.append(...(matches.length ? matches.map((row) => recordCard(deliveries, row)) : [el("p", "Nenhuma entrega neste projeto.", "empty")]));
  wrapper.append(block, tasks);
  return wrapper;
}
function areaAssistant() {
  const trip = id === "6" ? travelSection().records.find((item) => item.id === new URLSearchParams(location.search).get("trip")) : null;
  const question = finance ? "Quais categorias mais pesaram neste mês?" : trip ? "Quais reservas desta viagem ainda faltam pagar?" : "Quais são as próximas pendências desta área?";
  const dialog = $("module-ai-dialog");
  const form = $("module-ai-form");
  form.elements.question.value = question;
  form.elements.allow.checked = false;
  $("module-ai-answer").textContent = "";
  form.onsubmit = async (event) => {
    event.preventDefault();
    const answer = $("module-ai-answer");
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    answer.textContent = "Consultando Gemini…";
    try {
      const [start, end] = finance ? financeRange || monthBounds(selectedMonth) : ["", ""];
      const source = finance ? { start, end, transactions: financeRows().filter((row) => row.date >= start && row.date <= end) } : trip || data.sections;
      const res = await fetch("/api/gemini", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: form.elements.question.value, context: { "Módulo selecionado": source } }) });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.text) throw Error(payload.error || "Ative o servidor Node e configure GEMINI_API_KEY.");
      answer.textContent = payload.text;
      if (trip) answer.append(moduleLink(trip.title, travelUrl(trip)));
      else if (finance) for (const row of source.transactions.slice(0, 12)) answer.append(moduleLink(row.title, "area.html?area=0&tx=" + encodeURIComponent(row.id)));
      else for (const row of data.sections.flatMap((section) => section.records).slice(0, 12)) answer.append(moduleLink(row.title, "area.html?area=" + encodeURIComponent(id) + "#registro-" + encodeURIComponent(row.id)));
    } catch (error) { answer.textContent = error.message; }
    finally { submit.disabled = false; }
  };
  dialog.showModal();
}
