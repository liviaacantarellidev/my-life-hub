"use strict";

const travelStatuses = ["Ideia", "Planejando", "Confirmada", "Concluída"];
let travelFilter = "";
function travelSection() {
  const section = data.sections.find((item) => item.kind === "trips" || item.fields.some((item) => item.label === "Destino"));
  if (section) return section;
  const created = { id: newId(), kind: "trips", title: "Destinos e viagens", fields: [], records: [] };
  data.sections.unshift(created);
  return created;
}
function travelStatus(value) {
  return value === "Reservada" ? "Confirmada" : value === "Realizada" ? "Concluída" : value === "Sonho" ? "Ideia" : value || "Ideia";
}
function moduleLink(label, href, className) {
  const anchor = el("a", label, className);
  anchor.href = href;
  return anchor;
}
function travelUrl(trip) { return "area.html?area=6&trip=" + encodeURIComponent(trip.id); }
function editTrip(section, trip) {
  const fields = [
    titleField("Nome da viagem"), field("destination", "Destino"), deadline("Data de ida"),
    field("end", "Data de volta", "date"), field("travelers", "Acompanhantes (um por linha)", "textarea"),
    field("status", "Status", travelStatuses, true), field("image", "URL da capa", "url"),
    field("limit", "Limite do orçamento em R$", "money"), detail("Roteiro e pendências"), reference
  ];
  editor(trip ? "Editar viagem" : "Nova viagem", fields, trip ? { ...trip, status: travelStatus(trip.status) } : { status: "Ideia" }, (values) => {
    if (trip) Object.assign(trip, values);
    else {
      const created = { id: newId(), ...values };
      section.records.push(created);
      trip = created;
    }
  }, undefined, { validate: (values) => values.end && values.date && values.end < values.date
    ? { key: "end", message: "A volta deve ser na data da ida ou depois." } : null, afterSave: () => location.assign(travelUrl(trip)) });
}
function travelContent() {
  const section = travelSection();
  const trip = section.records.find((row) => row.id === new URLSearchParams(location.search).get("trip"));
  if (trip) return [tripDetail(section, trip)];
  if (new URLSearchParams(location.search).has("trip")) return [el("p", "Viagem indisponível.", "empty")];
  if (new URLSearchParams(location.search).get("new") === "1") {
    history.replaceState(null, "", "area.html?area=6");
    queueMicrotask(() => editTrip(section));
  }
  const block = pane("Minhas viagens", "Nova viagem", () => editTrip(section));
  block.querySelector("button").classList.add("primary");
  const filters = el("div", null, "filters");
  for (const [value, label] of [["", "Todas"], ["Ideia", "Ideias"], ["Planejando", "Planejando"], ["Confirmada", "Confirmadas"], ["Concluída", "Concluídas"]]) {
    const control = button(label, () => { travelFilter = value; render(); });
    control.setAttribute("aria-pressed", String(travelFilter === value));
    filters.append(control);
  }
  block.append(filters);
  const grid = el("div", null, "area-grid");
  for (const row of section.records.filter((item) => !travelFilter || travelStatus(item.status) === travelFilter)) {
    const tile = el("article", null, "vision-card");
    if (http(row.image)) {
      const cover = el("img", null, "card-image");
      cover.src = http(row.image);
      cover.alt = "";
      tile.append(cover);
    }
    const body = el("div", null, "card-body");
    const heading = el("h3");
    heading.append(moduleLink(row.title, travelUrl(row), "card-open"));
    body.append(heading, el("p", [row.destination, row.date && dateText(row.date), travelStatus(row.status)].filter(Boolean).join(" · ")));
    if (row.limit) body.append(el("p", money(travelCosts(row).reduce((sum, cost) => sum + (cost.paid || 0), 0)) + " pagos de " + money(row.limit)));
    const menu = el("details", null, "vision-menu");
    const trigger = el("summary", "⋯");
    trigger.setAttribute("aria-label", "Opções de " + row.title);
    const actions = el("div", null, "vision-menu-actions");
    actions.append(button("Editar", () => { menu.open = false; editTrip(section, row); }));
    menu.append(trigger, actions);
    tile.append(body, menu);
    grid.append(tile);
  }
  if (!grid.children.length) {
    const empty = el("div", null, "empty");
    empty.append(section.records.length ? el("p", "Nenhuma viagem neste status.") : button("Criar minha primeira viagem", () => editTrip(section)));
    grid.append(empty);
  }
  block.append(grid);
  return [block];
}
function tripList(trip, name) { return trip[name] ??= []; }
function travelCosts(trip) {
  return [...(trip.costs || []), ...["itinerary", "lodging", "transport", "bookings"].flatMap((name) =>
    (trip[name] || []).filter((row) => row.cost || row.final || row.paid || row.financeId))];
}
const travelCore = () => [titleField("Descrição"), deadline("Data"), field("time", "Horário", "time"), field("place", "Local"), field("address", "Endereço"), field("map", "Link do mapa", "url"), detail()];
const travelReservation = () => [field("end", "Check-out ou chegada", "date"), field("endTime", "Horário de saída ou chegada", "time"), field("confirmation", "Código de confirmação"), reference, field("proof", "Link do comprovante", "url")];
function currentFinance() {
  return read("my-life-hub-area-v1:0", { settings: {}, months: {}, goals: [], sections: [] });
}
function expenseChoices() {
  return Object.values(currentFinance().months || {}).flatMap((month) => month.transactions || []).filter((row) => row.kind === "Despesa" && settled(row) && row.id);
}
function linkedExpenses() {
  return travelSection().records.flatMap(travelCosts).filter((row) => row.financeId);
}
function settleTravelCost(trip, row) {
  const available = expenseChoices().filter((tx) => !linkedExpenses().some((item) => item !== row && item.financeId === tx.id) && (!tx.tripId || tx.tripId === trip.id) && !tx.invoicePayment);
  const opts = new Map(available.map((tx) => [tx.title + " · " + dateText(tx.date) + " · " + money(tx.amount) + " · " + tx.id, tx]));
  const fields = [field("existing", "Vincular despesa paga", [...opts.keys()]), field("paid", "Criar despesa com valor pago em R$", "money"), deadline("Data do pagamento")];
  editor("Registrar pagamento", fields, { paid: row.paid ?? row.final ?? row.cost, date: monthKey(new Date()) + "-" + String(new Date().getDate()).padStart(2, "0") }, (values) => {
    const ledger = currentFinance();
    const existing = opts.get(values.existing);
    const prior = Object.values(ledger.months).flatMap((month) => month.transactions || []).find((tx) => tx.id === row.financeId || tx.tripId === trip.id && tx.travelCostId === row.id);
    const tx = existing || prior || { id: newId(), title: row.title, category: "Viagens", kind: "Despesa", status: "Realizado", tripId: trip.id };
    if (!existing) {
      for (const month of Object.values(ledger.months)) {
        if (prior) month.transactions = month.transactions.filter((item) => item.id !== prior.id);
      }
      tx.amount = values.paid;
      tx.date = values.date;
      const target = ledger.months[tx.date.slice(0, 7)] ??= { transactions: [], budgets: [], notes: "" };
      target.transactions.push(tx);
    }
    tx.tripId = trip.id;
    tx.travelCostId = row.id;
    if (prior && existing && prior !== existing) {
      delete prior.tripId;
      delete prior.travelCostId;
    }
    localStorage.setItem("my-life-hub-area-v1:0", JSON.stringify(ledger));
    row.financeId = tx.id;
    row.paid = tx.amount;
  }, undefined, { validate: (values) => !values.existing && (!values.paid || !values.date)
    ? { key: "paid", message: "Escolha um lançamento existente ou informe valor e data." } : null });
}
function splitTravelTotals(trip, costs, paidFor) {
  const participants = [...new Set(trip.travelers?.split(/[,\n]/).map((name) => name.trim()).filter(Boolean) || [])];
  const balances = new Map(participants.map((name) => [name, { paid: 0, share: 0 }]));
  const account = (name) => { if (!balances.has(name)) balances.set(name, { paid: 0, share: 0 }); return balances.get(name); };
  for (const row of costs) {
    const value = paidFor(row);
    const people = [...new Set(row.split?.split(/[,\n]/).map((name) => name.trim()).filter(Boolean) || [])];
    if (!value || !row.payer?.trim() || !people.length) continue;
    account(row.payer.trim()).paid += value;
    people.forEach((name, index) => { account(name).share += Math.floor(value / people.length) + (index < value % people.length ? 1 : 0); });
  }
  return [...balances].filter(([, entry]) => entry.paid || entry.share).map(([name, entry]) => [name, money(entry.paid), money(entry.share), money(entry.paid - entry.share)]);
}
let activeTripTab = null;
function tripDetail(section, trip) {
  const wrapper = el("div", null, "trip-detail");
  const header = el("header", null, "trip-header");
  const breadcrumb = el("nav", null, "trip-breadcrumb");
  breadcrumb.setAttribute("aria-label", "Caminho da viagem");
  breadcrumb.append(moduleLink("Viagens", "area.html?area=6"), el("span", "›"), el("span", trip.title));
  const title = el("div", null, "trip-titlebar");
  const actions = el("div", null, "filters");
  const menu = el("details", null, "trip-actions");
  const trigger = el("summary", "⋯");
  trigger.setAttribute("aria-label", "Ações da viagem");
  const secondary = el("div", null, "vision-menu-actions");
  secondary.append(button("Personalizar capa", () => {
    menu.open = false;
    editor("Personalizar capa", [field("image", "URL da capa", "url")], trip, (value) => { trip.image = value.image; });
  }), button("Perguntar ao Gemini", () => { menu.open = false; areaAssistant(); }));
  menu.append(trigger, secondary);
  actions.append(button("Editar viagem", () => editTrip(section, trip), "primary"), menu);
  title.append(el("h1", trip.title), actions);
  const meta = el("p", [trip.destination, trip.date && dateText(trip.date), trip.end && "até " + dateText(trip.end), travelStatus(trip.status)].filter(Boolean).join(" · "));
  header.append(breadcrumb, title, meta);
  if (http(trip.image)) {
    const cover = el("img", null, "trip-cover");
    cover.alt = "";
    cover.src = http(trip.image);
    header.append(cover);
  }
  wrapper.append(header);
  document.title = trip.title + " | Viagens";
  const tabs = el("div", null, "trip-tabs");
  const panelHost = el("div");
  const panels = new Map();
  const controls = new Map();
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Abas da viagem");
  wrapper.append(tabs, panelHost);
  const tabNames = [["overview", "Visão geral"], ["itinerary", "Roteiro"], ["reservations", "Reservas"], ["budget", "Orçamento"], ["checklist", "Checklist"], ["memories", "Memórias"]];
  for (const [key, label] of tabNames) {
    const panel = el("section", null, "trip-tab-panel");
    panel.id = "trip-panel-" + key;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", "trip-tab-" + key);
    panel.tabIndex = 0;
    const control = button(label, () => activate(key));
    control.id = "trip-tab-" + key;
    control.setAttribute("role", "tab");
    control.setAttribute("aria-controls", panel.id);
    control.addEventListener("keydown", (event) => {
      const current = tabNames.findIndex(([value]) => value === key);
      const next = { ArrowRight: (current + 1) % tabNames.length, ArrowLeft: (current + tabNames.length - 1) % tabNames.length, Home: 0, End: tabNames.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      activate(tabNames[next][0], true);
    });
    controls.set(key, control);
    panels.set(key, panel);
    tabs.append(control);
    panelHost.append(panel);
  }
  function activate(key, focus = false) {
    activeTripTab = key;
    for (const [name, panel] of panels) {
      panel.hidden = name !== key;
      controls.get(name).tabIndex = name === key ? 0 : -1;
      controls.get(name).setAttribute("aria-selected", String(name === key));
    }
    if (focus) controls.get(key).focus();
  }
  const overview = panels.get("overview");
  const total = travelCosts(trip);
  const financeRows = new Map(expenseChoices().map((tx) => [tx.id, tx]));
  const paidFor = (row) => row.financeId ? financeRows.get(row.financeId)?.amount || 0 : row.paid || 0;
  const estimate = total.reduce((sum, row) => sum + (row.final ?? row.cost ?? 0), 0);
  const paid = total.reduce((sum, row) => sum + paidFor(row), 0);
  const due = total.reduce((sum, row) => sum + Math.max(0, (row.final ?? row.cost ?? 0) - paidFor(row)), 0);
  const today = monthKey(new Date()) + "-" + String(new Date().getDate()).padStart(2, "0");
  const upcoming = ["itinerary", "lodging", "transport", "bookings"].flatMap((name) => (trip[name] || []).map((row) => ({ row, name }))).filter(({row}) => row.date >= today)
    .sort((a, b) => (a.row.date + (a.row.time || "")).localeCompare(b.row.date + (b.row.time || "")))[0];
  const pending = (trip.checklist || []).filter((row) => row.status !== "Concluído");
  if (trip.travelers) overview.append(el("p", "Acompanhantes: " + trip.travelers, "area-note"));
  if (trip.detail) overview.append(el("p", trip.detail, "area-note"));
  if (http(trip.reference)) overview.append(external("Abrir referência", trip.reference));
  const summaries = el("div", null, "trip-summaries");
  const cards = [
    ["Próximo compromisso", upcoming ? upcoming.row.title + " · " + dateText(upcoming.row.date) : "Nenhum compromisso agendado", upcoming && upcoming.name !== "itinerary" ? "reservations" : "itinerary"],
    ["Pendências", pending.length ? pending.map((row) => row.title).join(", ") : "Nenhuma tarefa pendente", "checklist"],
    ["Orçamento", "Previsto " + money(estimate) + " · Pago " + money(paid) + " · Falta pagar " + money(due), "budget"]
  ];
  for (const [label, text, tab] of cards) {
    const tile = el("article", null, "item");
    tile.append(el("h2", label), el("p", text), button("Abrir " + tabNames.find(([key]) => key === tab)[1].toLowerCase(), () => activate(tab, true)));
    summaries.append(tile);
  }
  overview.append(summaries);
  const budget = pane("Orçamento da viagem");
  const items = tripList(trip, "costs");
  const editCost = (row) => recordEditor("gasto", [titleField("Descrição"), field("category", "Categoria"), field("cost", "Estimado em R$", "money"), field("final", "Valor final em R$", "money"), deadline("Vencimento"), field("paid", "Valor já pago em R$", "money"), field("currency", "Moeda original"), field("original", "Valor na moeda original"), field("payer", "Quem pagou"), field("split", "Dividir com (nomes separados por vírgula)"), detail()], items, row);
  const metrics = el("div", null, "area-totals");
  for (const [label, value] of [["Limite", trip.limit], ["Previsto", estimate], ["Pago", paid], ["Falta pagar", due], ["Disponível no orçamento", trip.limit == null ? null : trip.limit - paid - due]]) {
    const item = el("article", null, "item");
    item.append(el("small", label), el("strong", value == null ? "—" : money(value)));
    metrics.append(item);
  }
  const budgetList = pane("Gastos", "Adicionar gasto", () => editCost(null));
  budgetList.querySelector("button").classList.add("primary");
  budget.append(metrics, budgetList);
  budgetList.append(table(["Gasto", "Categoria", "Estimado", "Final", "Vencimento", "Pago", "Situação", "Ações"], total.map((row) => {
    const actions = el("div", null, "filters");
    if (items.includes(row)) actions.append(button("Editar", () => editCost(row)));
    const linked = financeRows.has(row.financeId);
    actions.append(button(linked ? "Ver lançamento" : "Registrar pagamento", () => {
      if (linked) location.assign("area.html?area=0&tx=" + encodeURIComponent(row.financeId));
      else settleTravelCost(trip, row);
    }));
    const title = el("span", row.title);
    title.id = "registro-" + row.id;
    if (row.currency && row.original) title.append(el("small", row.original + " " + row.currency));
    return [title, row.category || "Viagens", row.cost == null ? "—" : money(row.cost), row.final == null ? "—" : money(row.final), row.date ? dateText(row.date) : "—", money(paidFor(row)), paidFor(row) ? paidFor(row) < (row.final ?? row.cost ?? 0) ? "Parcial" : "Pago" : "Pendente", actions];
  }), "Nenhum gasto registrado."));
  const split = splitTravelTotals(trip, total, paidFor);
  if (split.length) {
    const details = el("details", null, "trip-split");
    details.append(el("summary", "Divisão de gastos"), table(["Pessoa", "Pagou", "Cota", "Saldo a receber ou pagar"], split, ""));
    budget.append(details);
  }
  panels.get("budget").append(budget);

  const cost = field("cost", "Custo estimado em R$", "money");
  const definitions = [
    ["itinerary", "Roteiro por dia", "atividade", [...travelCore(), cost]],
    ["lodging", "Hospedagem", "hospedagem", [...travelCore(), ...travelReservation(), cost]],
    ["transport", "Transporte", "transporte", [...travelCore(), ...travelReservation(), cost]],
    ["bookings", "Outras reservas", "reserva", [...travelCore(), ...travelReservation(), cost]],
    ["checklist", "Checklist", "tarefa", [titleField("Tarefa"), field("category", "Categoria", ["Mala", "Documentos", "Reservas", "Tarefas"]), deadline(), status("Pendente", "Concluído"), detail()]],
    ["memories", "Memórias", "memória", [titleField("Título"), field("image", "URL da foto", "url"), field("place", "Lugar favorito"), detail()]]
  ];
  for (const [name, label, noun, fields] of definitions) {
    const records = tripList(trip, name);
    const edit = (row) => recordEditor(noun, fields, records, row);
    const block = pane(label, "Adicionar " + noun, () => edit());
    block.querySelector("button").classList.add("primary");
    if (name === "checklist") {
      const completed = records.filter((row) => row.status === "Concluído").length;
      if (records.length) {
        const meter = el("progress");
        meter.max = records.length;
        meter.value = completed;
        meter.setAttribute("aria-label", "Progresso do checklist");
        block.append(meter, el("p", completed + " de " + records.length + " tarefas concluídas"));
      }
    }
    if (name === "checklist" && !records.length) block.append(button("Aplicar checklist básico", () => {
      for (const [category, title] of [["Mala", "Preparar a mala"], ["Documentos", "Verificar documentos"], ["Reservas", "Conferir reservas"], ["Tarefas", "Revisar pendências"]]) {
        if (!records.some((row) => row.template === category)) records.push({ id: newId(), title, category, status: "Pendente", template: category });
      }
      save();
    }));
    const draw = (onlyToday) => {
      const list = [...records].filter((row) => !onlyToday || row.date === today).sort((a, b) => ((a.date || "9999") + (a.time || "")).localeCompare((b.date || "9999") + (b.time || "")));
      const grid = el("div", null, name === "memories" ? "area-grid memories-grid" : "area-grid");
      let lastDate;
      for (const row of list) {
        if (name === "itinerary" && (row.date !== lastDate || !grid.children.length)) {
          grid.append(el("h3", row.date ? dateText(row.date) : "Para encaixar depois", "trip-day"));
          lastDate = row.date;
        }
        const item = el("article", null, "item");
        item.id = "registro-" + row.id;
        if (name === "memories" && http(row.image)) {
          const photo = el("img", null, "note-image");
          photo.src = http(row.image);
          photo.alt = "";
          item.append(photo);
        }
        item.append(el("h3", row.title));
        for (const { key, label, type } of fields.slice(1)) {
          if (!row[key] || name === "memories" && key === "image") continue;
          if (type === "url" && http(row[key])) item.append(external(label, row[key]));
          else item.append(el("p", label + " · " + (type === "date" ? dateText(row[key]) : type === "money" ? money(row[key]) : row[key])));
        }
        item.append(button("Editar", () => edit(row)));
        if (name === "checklist") item.append(button(row.status === "Concluído" ? "Reabrir" : "Concluir", () => {
          row.status = row.status === "Concluído" ? "Pendente" : "Concluído";
          save();
        }));
        const muralNote = name === "memories" && read("my-life-hub-v1", {}).notes?.find((note) => note.tripMemory === row.id);
        if (muralNote) item.append(moduleLink("Abrir no mural", "./#note-" + encodeURIComponent(muralNote.id)));
        else if (name === "memories") item.append(button("Guardar no mural", () => {
          const hub = read("my-life-hub-v1", {});
          const notes = hub.notes ??= [];
          if (!notes.some((note) => note.tripMemory === row.id)) notes.push({ id: newId(), tripMemory: row.id, title: row.title, category: "Memória de viagem", body: row.detail, image: row.image });
          localStorage.setItem("my-life-hub-v1", JSON.stringify(hub));
          feedback("Memória guardada no mural.");
          draw(false);
        }));
        grid.append(item);
      }
      if (!list.length) {
        const empty = el("div", null, "empty");
        empty.append(el("p", onlyToday ? "Nenhuma atividade para hoje." : "Nenhum registro nesta seção."));
        if (!onlyToday && !records.length) empty.append(button(name === "itinerary" ? "Adicionar primeira atividade" : "Adicionar " + noun, () => edit()));
        grid.append(empty);
      }
      container.replaceChildren(grid);
    };
    const container = el("div");
    if (name === "itinerary") {
      const controls = el("div", null, "filters");
      controls.append(button("Todos os dias", () => draw(false)), button("Hoje", () => draw(true)));
      block.append(controls);
    }
    draw(false);
    block.append(container);
    panels.get(["lodging", "transport", "bookings"].includes(name) ? "reservations" : name).append(block);
  }
  let linkedTab;
  if (location.hash.startsWith("#registro-")) {
    const recordId = location.hash.slice("#registro-".length);
    linkedTab = definitions.find(([key]) => trip[key]?.some((row) => encodeURIComponent(row.id) === recordId))?.[0];
    if (["lodging", "transport", "bookings"].includes(linkedTab)) linkedTab = "reservations";
    if (!linkedTab && total.some((row) => encodeURIComponent(row.id) === recordId)) linkedTab = "budget";
  }
  activate(activeTripTab || linkedTab || "overview");
  return wrapper;
}
