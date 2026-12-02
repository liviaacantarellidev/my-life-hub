"use strict";

let financeRange = null;
let financeCategory = "";
let financePaidOnly = false;
const financeQuery = new URLSearchParams(location.search);
const settled = (row) => ["Realizado", "Pago", "Recebido"].includes(row.status);
function monthBounds(value) {
  const [year, month] = value.split("-").map(Number);
  return [value + "-01", value + "-" + new Date(year, month, 0).getDate()];
}
function financeTrips() {
  const trips = read("my-life-hub-area-v1:6", { sections: [] });
  return (trips.sections || []).filter((section) => section.kind === "trips" || section.fields?.some((item) => item.label === "Destino")).flatMap((section) => section.records || []);
}
function financeRows() {
  return Object.values(data.months).flatMap((month) => month.transactions || []);
}
function financeMonth(value) {
  return data.months[value] ??= { transactions: [], budgets: [], notes: "" };
}
function sumTransactions(rows, kind, realized = false) {
  return rows.filter((row) => row.kind === kind && !row.invoicePayment && (!realized || settled(row))).reduce((sum, row) => sum + row.amount, 0);
}
function shiftMonth(value, offset) {
  const [year, month] = value.split("-").map(Number);
  return monthKey(new Date(year, month - 1 + offset, 1));
}
function shiftDate(value, offset) {
  const target = shiftMonth(value.slice(0, 7), offset);
  return target + "-" + String(Math.min(Number(value.slice(8)), Number(monthBounds(target)[1].slice(8)))).padStart(2, "0");
}
function financePeriod() {
  const block = el("div", null, "month-bar");
  const select = (month, range = null) => { selectedMonth = month; financeRange = range; financeCategory = ""; render(); $("finance-period")?.focus(); };
  const [start, end] = financeRange || monthBounds(selectedMonth);
  const title = financeRange ? dateText(start) + " a " + dateText(end) : monthFormat.format(new Date(selectedMonth + "-01T12:00:00"));
  const trigger = button(title.charAt(0).toUpperCase() + title.slice(1), () => editor("Selecionar período", [
    field("mode", "Período", ["Este mês", "Mês passado", "Escolher mês", "Período personalizado"], true),
    field("start", "Data inicial", "date", true), field("end", "Data final", "date", true)
  ], { mode: financeRange ? "Período personalizado" : "Escolher mês", start, end }, (value) => {
    const now = monthKey(new Date());
    selectedMonth = value.mode === "Este mês" ? now : value.mode === "Mês passado" ? shiftMonth(now, -1) : value.start.slice(0, 7);
    financeRange = value.mode === "Período personalizado" ? [value.start, value.end] : null;
    financeCategory = "";
  }, undefined, { setup: (form) => {
    const mode = form.elements.namedItem("mode");
    const initial = form.elements.namedItem("start");
    const final = form.elements.namedItem("end");
    let calendarMonth = start.slice(0, 7);
    let rangeStart = false;
    const calendar = el("div", null, "finance-calendar");
    const drawCalendar = () => {
      const first = new Date(calendarMonth + "-01T12:00:00");
      const bar = el("div", null, "finance-calendar-title");
      bar.append(button("‹", () => { calendarMonth = shiftMonth(calendarMonth, -1); drawCalendar(); }), el("strong", monthFormat.format(first)), button("›", () => { calendarMonth = shiftMonth(calendarMonth, 1); drawCalendar(); }));
      bar.firstChild.setAttribute("aria-label", "Mês anterior no calendário");
      bar.lastChild.setAttribute("aria-label", "Próximo mês no calendário");
      const grid = el("div", null, "finance-calendar-grid");
      ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].forEach((day) => grid.append(el("small", day)));
      for (let day = 0; day < first.getDay(); day++) grid.append(el("span"));
      for (let day = 1; day <= Number(monthBounds(calendarMonth)[1].slice(8)); day++) {
        const date = calendarMonth + "-" + String(day).padStart(2, "0");
        const control = button(String(day), () => {
          if (mode.value === "Período personalizado" && rangeStart && date >= initial.value) { final.value = date; rangeStart = false; }
          else { initial.value = date; if (mode.value === "Período personalizado") { final.value = date; rangeStart = true; } }
          drawCalendar();
          calendar.querySelector(`[data-date="${date}"]`)?.focus();
        });
        control.dataset.date = date;
        control.setAttribute("aria-label", dateText(date));
        control.setAttribute("aria-pressed", String(date === initial.value || mode.value === "Período personalizado" && date >= initial.value && date <= final.value));
        grid.append(control);
      }
      calendar.replaceChildren(bar, grid);
    };
    form.prepend(calendar);
    initial.addEventListener("change", () => { if (initial.value) calendarMonth = initial.value.slice(0, 7); drawCalendar(); });
    final.addEventListener("change", drawCalendar);
    const sync = () => {
      calendar.hidden = !["Escolher mês", "Período personalizado"].includes(mode.value);
      rangeStart = false;
      drawCalendar();
      for (const [key, shown] of [["start", ["Escolher mês", "Período personalizado"].includes(mode.value)], ["end", mode.value === "Período personalizado"]]) {
        const input = form.elements.namedItem(key);
        input.disabled = !shown;
        input.closest("label").hidden = !shown;
      }
    };
    mode.addEventListener("change", sync);
    sync();
  }, validate: (value) => value.end && value.end < value.start ? { key: "end", message: "A data final deve ser igual ou posterior à inicial." } : null }));
  trigger.id = "finance-period";
  block.append(button("Anterior", () => select(shiftMonth(selectedMonth, -1))), trigger, button("Próximo", () => select(shiftMonth(selectedMonth, 1))));
  return block;
}
function transactionEditor(record, defaultKind = "Despesa") {
  const source = record && Object.values(data.months).find((month) => month.transactions?.includes(record));
  const trips = financeTrips();
  const choices = new Map(trips.map((trip) => [trip.title + " · " + trip.id, trip.id]));
  const fields = [titleField("Descrição"), field("kind", "Tipo", ["Despesa", "Receita", "Transferência"], true),
    field("amount", "Valor em R$", "money", true), deadline("Data prevista ou vencimento"),
    field("status", "Situação", ["Previsto", "Pago", "Recebido", "Realizado"], true),
    field("category", "Categoria", "text", true), field("method", "Forma de pagamento", ["Pix", "Débito", "Dinheiro", "Cartão de crédito", "Boleto", "Pagamento de fatura", "Outro"]),
    field("account", "Conta ou cartão"), field("invoice", "Mês da fatura"), field("parts", "Quantidade de parcelas", "number"),
    field("from", "Origem ou conta de origem"), field("to", "Conta de destino"), field("received", "Data efetiva", "date"),
    field("repeat", "Repetir mensalmente (quantidade)", "number"), field("travel", "Viagem vinculada", [...choices.keys()]), detail()];
  fields.find((item) => item.key === "date").required = true;
  const current = monthKey(new Date());
  const defaults = { kind: defaultKind, status: "Previsto", date: current === selectedMonth ? current + "-" + String(new Date().getDate()).padStart(2, "0") : selectedMonth + "-01" };
  const saved = record ? { ...record, travel: [...choices.keys()].find((name) => choices.get(name) === record.tripId) } : defaults;
  editor(record ? "Editar lançamento" : "Novo lançamento", fields, saved, (value) => {
    const { parts, repeat, travel, ...attrs } = value;
    attrs.tripId = choices.get(travel) || (attrs.kind === "Despesa" && /^viage/i.test(attrs.category || "") ? record?.tripId : undefined);
    attrs.invoicePayment = attrs.method === "Pagamento de fatura";
    const count = record ? 1 : Math.min(120, Number(parts || repeat || 1));
    const isSplit = Number(parts) > 1 && !record;
    if (source) source.transactions.splice(source.transactions.indexOf(record), 1);
    for (let index = 0; index < count; index++) {
      const date = shiftDate(attrs.date, index);
      const amount = isSplit ? Math.floor(attrs.amount / count) + (index < attrs.amount % count ? 1 : 0) : attrs.amount;
      const title = isSplit ? attrs.title + " (" + (index + 1) + "/" + count + ")" : attrs.title;
      const installment = isSplit ? (index + 1) + "/" + count : record?.installment || record?.title.match(/\((\d+\/\d+)\)$/)?.[1];
      financeMonth(date.slice(0, 7)).transactions.push({ ...(record || {}), ...attrs, date, amount, title, installment, id: record?.id || newId(), status: index ? "Previsto" : attrs.status, received: index ? "" : attrs.received });
    }
  }, record ? () => {
    source.transactions.splice(source.transactions.indexOf(record), 1);
  } : undefined, {
    suggestions: [...categories, "Viagens"],
    setup: (form) => {
      const get = (key) => form.elements.namedItem(key);
      const sync = () => {
        const kind = get("kind").value;
        const expense = kind === "Despesa", income = kind === "Receita", card = get("method").value === "Cartão de crédito";
        get("status").querySelectorAll("option").forEach((option) => {
          option.hidden = (expense && option.value === "Recebido") || (income && option.value === "Pago");
          if (option.hidden && option.selected) get("status").value = expense ? "Pago" : "Recebido";
        });
        for (const [name, shown] of Object.entries({ category: expense, method: expense, account: expense, invoice: expense && card, parts: expense && card && !record, from: !expense, to: !expense, repeat: kind !== "Transferência" && !(expense && card) && !record, travel: expense && /^viage/i.test(get("category").value), received: income && settled({ status: get("status").value }) })) {
          get(name).disabled = !shown;
          get(name).closest("label").hidden = !shown;
        }
        get("parts").max = "120";
        get("repeat").max = "120";
      };
      for (const name of ["kind", "method", "category", "status"]) get(name).addEventListener("input", sync);
      sync();
    },
    validate: (value) => value.parts && value.amount < Number(value.parts) ? { key: "parts", message: "Cada parcela precisa ter pelo menos um centavo." } : null
  });
}
function chartSvg(viewBox, name) {
  const svg = chartShape("svg", { viewBox, "aria-label": name });
  svg.setAttribute("role", "group");
  return svg;
}
function chartShape(tag, attrs, text) {
  const shape = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
  if (text) shape.textContent = text;
  return shape;
}
function chartControl(shape, label, select) {
  shape.setAttribute("tabindex", "0");
  shape.setAttribute("role", "button");
  shape.setAttribute("aria-label", label);
  shape.addEventListener("click", select);
  shape.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    select();
  });
}
function financeLine(points, interval) {
  const box = el("article", null, "item finance-chart");
  box.append(el("h3", "Evolução do saldo"), el("p", interval));
  if (!points.length) {
    box.append(el("p", "Nenhum saldo registrado neste período.", "empty"));
    return box;
  }
  const svg = chartSvg("0 0 520 225", "Saldo em reais por mês");
  const detail = el("div", "Selecione um ponto para ver os detalhes.", "chart-detail");
  detail.setAttribute("aria-live", "polite");
  const legend = el("div", null, "line-legend");
  legend.append(el("span", "Realizado"), el("span", "Projetado"));
  const values = points.flatMap((row) => row.values);
  const low = Math.min(...values, 0);
  const high = Math.max(...values, low + 100);
  const x = (step) => points.length === 1 ? 297 : 100 + step * 388 / (points.length - 1);
  const y = (value) => 181 - 145 * (value - low) / (high - low);
  for (let index = 0; index <= 4; index++) {
    const value = low + (high - low) * index / 4;
    svg.append(chartShape("line", {x1: 96, x2: 502, y1: y(value), y2: y(value), class: "chart-gridline"}));
    svg.append(chartShape("text", {x: 91, y: y(value) + 4, "text-anchor": "end", class: "chart-axis"}, money(value)));
  }
  const labelEvery = Math.ceil(points.length / 6);
  points.forEach((point, step) => {
    if (step % labelEvery && step !== points.length - 1) return;
    svg.append(chartShape("text", {x: x(step), y: 206, "text-anchor": "middle", class: "chart-axis"}, point.label));
  });
  const series = [{ name: "Projetado", index: 1, color: "#92505e" }, { name: "Realizado", index: 0, color: "#28634d" }];
  for (const {index, color} of series) {
    const line = chartShape("polyline", { points: points.map((row, step) => x(step) + "," + y(row.values[index])).join(" "), fill: "none", stroke: color, "stroke-width": 3 });
    if (index) line.setAttribute("stroke-dasharray", "7 5");
    svg.append(line);
  }
  for (const {name, index, color} of series) {
    points.forEach((row, step) => {
      const point = chartShape(index ? "rect" : "circle", index
        ? {x: x(step) - 5, y: y(row.values[index]) - 5, width: 10, height: 10, fill: "#fffcf8", stroke: color, class: "chart-point"}
        : {cx: x(step), cy: y(row.values[index]), r: 4, fill: color, stroke: color, class: "chart-point"});
      const label = row.label + " · " + name + " · " + money(row.values[index]);
      chartControl(point, label, () => { detail.textContent = label; });
      point.addEventListener("focus", () => { detail.textContent = label; });
      svg.append(point);
    });
  }
  box.append(legend, svg, detail);
  return box;
}
function financePie(totals) {
  const box = el("article", null, "item finance-chart");
  const toggle = button("Apenas despesas pagas", () => {
    financePaidOnly = !financePaidOnly;
    financeCategory = "";
    render();
    $("finance-paid-only").focus();
  });
  toggle.id = "finance-paid-only";
  toggle.setAttribute("aria-pressed", String(financePaidOnly));
  box.append(el("h3", "Despesas por categoria"), toggle);
  const expense = [...totals.values()].reduce((sum, value) => sum + value, 0);
  if (!expense || !totals.size) {
    box.append(el("p", financePaidOnly ? "Nenhuma despesa paga neste período." : "Nenhuma despesa neste período.", "empty"));
    return box;
  }
  const colors = ["#a85c6e", "#477e69", "#ab743d", "#6f6594", "#4d7892", "#aa6e60", "#8c8444", "#87637d"];
  const svg = chartSvg("0 0 180 180", "Distribuição das despesas por categoria");
  const legend = el("ul", null, "pie-legend");
  let angle = -Math.PI / 2;
  const coord = (value) => [90 + 83 * Math.cos(value), 90 + 83 * Math.sin(value)];
  [...totals].sort((a,b) => b[1] - a[1]).forEach(([category, value], index) => {
    const share = value / expense;
    const next = angle + share * Math.PI * 2;
    const color = colors[index % colors.length];
    const slice = share >= 1 ? chartShape("circle", {cx: 90, cy: 90, r: 83, fill: color})
      : chartShape("path", { d: "M90 90 L" + coord(angle).join(" ") + " A83 83 0 " + (share > 0.5 ? 1 : 0) + " 1 " + coord(next).join(" ") + " Z", fill: color, stroke: "#fffcf8", "stroke-width": 1 });
    const percent = new Intl.NumberFormat("pt-BR", {style: "percent", maximumFractionDigits: 1}).format(share);
    const select = () => {
      financeCategory = category;
      render();
      $("clear-finance-category")?.focus();
      $("finance-movements")?.scrollIntoView({ block: "start" });
    };
    chartControl(slice, category + " · " + money(value) + " · " + percent, select);
    svg.append(slice);
    const entry = el("li");
    const control = button("", select);
    const marker = el("span", null, "pie-marker");
    marker.style.backgroundColor = color;
    control.setAttribute("aria-pressed", String(financeCategory === category));
    control.append(marker, el("span", category), el("strong", money(value)), el("small", percent));
    entry.append(control);
    legend.append(entry);
    angle = next;
  });
  box.append(svg, legend);
  return box;
}
function financeContent() {
  if (financeQuery.has("tx")) {
    const tx = financeRows().find((row) => row.id === financeQuery.get("tx"));
    if (tx) selectedMonth = tx.date.slice(0, 7);
  }
  const month = data.months[selectedMonth] || { transactions: [], budgets: [], notes: "" };
  const [start, end] = financeRange || monthBounds(selectedMonth);
  const rows = financeRows().filter((row) => row.date >= start && row.date <= end);
  const opening = (month.opening || 0) + sumTransactions(month.transactions.filter((row) => row.date < start), "Receita", true) - sumTransactions(month.transactions.filter((row) => row.date < start), "Despesa", true);
  const income = sumTransactions(rows, "Receita", true), expense = sumTransactions(rows, "Despesa", true);
  const totalIncome = sumTransactions(rows, "Receita"), totalExpense = sumTransactions(rows, "Despesa");
  const summary = pane("Resumo financeiro", "Editar saldo inicial", () => editor("Editar mês", [field("opening", "Saldo inicial de " + selectedMonth + " em R$", "signedMoney"), detail("Anotações do mês")], { opening: month.opening, detail: month.notes }, (value) => {
    Object.assign(financeMonth(selectedMonth), { opening: value.opening, notes: value.detail });
  }));
  const metrics = el("div", null, "finance-metrics");
  const periodLabel = financeRange ? "do período" : "do mês";
  for (const [label, value, description, className] of [
    ["Saldo atual", opening + income - expense, "Lançamentos realizados", "finance-balance"],
    ["Saldo projetado", opening + totalIncome - totalExpense, "Realizados e previstos", "finance-projection"],
    ["Receitas " + periodLabel, totalIncome, "Recebido " + money(income) + " · Pendente " + money(totalIncome - income)],
    ["Despesas " + periodLabel, totalExpense, "Pago " + money(expense) + " · Pendente " + money(totalExpense - expense)]
  ]) {
    const metric = el("article", null, className);
    metric.append(el("small", label), el("strong", money(value), value < 0 ? "area-negative" : undefined));
    metric.append(el("small", description));
    metrics.append(metric);
  }
  summary.append(metrics, el("p", "Saldo inicial " + money(opening), "finance-opening"));
  if (month.notes) summary.append(el("p", month.notes, "area-note"));
  const move = pane("Lançamentos");
  const today = monthKey(new Date()) + "-" + String(new Date().getDate()).padStart(2, "0");
  const pending = rows.filter((row) => row.kind === "Despesa" && !settled(row)).sort((a, b) => a.date.localeCompare(b.date));
  const due = pane("Contas a pagar");
  due.append(table(["Vencimento", "Descrição", "Valor", "Ações"], pending.map((row) => [dateText(row.date), row.title + (row.date < today ? " · vencida" : ""), money(row.amount), button("Editar", () => transactionEditor(row))]), "Nenhuma conta a pagar no período."));
  const chartExpenses = rows.filter((row) => row.kind === "Despesa" && !row.invoicePayment && (!financePaidOnly || settled(row)));
  const shown = (financeCategory ? chartExpenses.filter((row) => (row.category || "Outros") === financeCategory) : rows).sort((a, b) => a.date.localeCompare(b.date));
  if (financeCategory) {
    const active = el("div", null, "filters");
    const clear = button("Limpar filtro", () => { financeCategory = ""; render(); $("finance-movements")?.focus(); });
    clear.id = "clear-finance-category";
    active.append(el("strong", financeCategory), clear);
    move.append(active);
  }
  if (!rows.length) move.append(button("Adicionar primeiro lançamento", () => transactionEditor()));
  else move.append(table(["Data", "Descrição", "Categoria", "Tipo", "Situação", "Valor", "Ações"], shown.map((row) => {
    const label = row.status === "Realizado" ? row.kind === "Receita" ? "Recebido" : row.kind === "Despesa" ? "Pago" : "Realizado" : row.status;
    const title = el("span", row.title + (row.invoicePayment ? " · fatura" : ""));
    title.id = "registro-" + row.id;
    const trip = financeTrips().find((item) => item.id === row.tripId);
    if (trip) { const ref = el("small"); ref.append(moduleLink(trip.title, travelUrl(trip))); title.append(ref); }
    return [dateText(row.date), title, row.category || "—", el("strong", row.kind, row.kind === "Despesa" ? "finance-expense" : row.kind === "Receita" ? "finance-income" : ""), label, money(row.amount), button("Editar", () => transactionEditor(row))];
  }), "Nenhum lançamento nesta categoria."));

  const categoryTotals = new Map();
  for (const row of chartExpenses) categoryTotals.set(row.category || "Outros", (categoryTotals.get(row.category || "Outros") || 0) + row.amount);
  const chartGrid = el("div", null, "finance-charts");
  const rangeMonths = [...new Set([start.slice(0, 7), ...Object.keys(data.months).filter((key) => key >= start.slice(0, 7) && key <= end.slice(0, 7)), end.slice(0, 7)])].sort();
  const months = financeRange ? rangeMonths : Array.from({length: 6}, (_, index) => shiftMonth(selectedMonth, index - 5));
  const comparisons = months.map((key) => {
    const entries = (financeRange ? rows : data.months[key]?.transactions || []).filter((row) => row.date.slice(0, 7) === key);
    const [year, month] = key.split("-");
    const opening = key === start.slice(0, 7) && financeRange ? (data.months[key]?.opening ?? 0) + sumTransactions((data.months[key]?.transactions || []).filter((row) => row.date < start), "Receita", true) - sumTransactions((data.months[key]?.transactions || []).filter((row) => row.date < start), "Despesa", true) : data.months[key]?.opening || 0;
    return { label: month + "/" + year, entries, opening };
  });
  const interval = financeRange ? dateText(start) + " a " + dateText(end) : comparisons[0].label + " a " + comparisons.at(-1).label;
  const points = comparisons.some((item) => item.entries.length || item.opening)
    ? comparisons.map(({label, entries, opening}) => ({label, values: [opening + sumTransactions(entries, "Receita", true) - sumTransactions(entries, "Despesa", true), opening + sumTransactions(entries, "Receita") - sumTransactions(entries, "Despesa")]}))
    : [];
  chartGrid.append(financeLine(points, interval), financePie(categoryTotals));
  const normalize = (value) => value?.trim().toLocaleLowerCase("pt-BR") || "";
  const editBudget = (record) => editor(record ? "Editar orçamento" : "Novo orçamento", financial.budgets, record || {}, (value) => {
    if (record) {
      const previous = normalize(record.title);
      month.transactions.filter((row) => row.kind === "Despesa" && normalize(row.category) === previous).forEach((row) => { row.category = value.title; });
      Object.assign(record, value);
    } else financeMonth(selectedMonth).budgets.push({ id: newId(), ...value });
  }, record ? () => month.budgets.splice(month.budgets.indexOf(record), 1) : undefined, {
    validate: (value) => month.budgets.some((row) => row !== record && normalize(row.title) === normalize(value.title)) ? { key: "title", message: "Já existe um orçamento com esta categoria." } : null
  });
  const budgets = pane("Orçamento por categoria", "+ Categoria", () => editBudget());
  const spent = (title, entries) => sumTransactions(entries.filter((row) => normalize(row.category) === normalize(title)), "Despesa", true);
  budgets.append(el("p", "Limites de " + selectedMonth), table(["Categoria", "Limite", "Gasto pago no mês", "Disponível", "Ações"], month.budgets.map((row) => {
    const total = spent(row.title, month.transactions);
    return [row.title, money(row.amount), money(total), money(row.amount - total), button("Editar", () => editBudget(row))];
  }), "Nenhum orçamento definido para este mês."));
  const goTargets = [...financeTrips().map((row) => ({ title: row.title + " · Viagem", href: travelUrl(row), id: "trip-" + row.id })), ...(read("my-life-hub-area-v1:7", {}).sections || []).flatMap((section) => section.records || []).map((row) => ({ title: row.title + " · Objetivo", href: "area.html?area=7#registro-" + encodeURIComponent(row.id), id: "goal-" + row.id }))];
  const targetNames = goTargets.map((item) => item.title + " · " + item.id);
  const editGoal = (row) => recordEditor("meta", [...financial.goals, field("destination", "Viagem ou objetivo em texto"), field("target", "Vincular registro", targetNames)], data.goals, row);
  const goals = pane("Metas de economia", "+ Meta", () => editGoal(null));
  const goalRows = data.goals.map((row) => {
    const saved = (row.saved || 0) + (row.contributions || []).reduce((sum, item) => sum + item.amount, 0);
    const title = el("span", row.title);
    title.id = "registro-" + row.id;
    const progress = el("progress");
    progress.max = row.amount;
    progress.value = saved;
    progress.setAttribute("aria-label", "Progresso de " + row.title);
    const actions = el("div", null, "filters");
    actions.append(button("Editar", () => editGoal(row)), button("Registrar aporte", () => recordEditor("aporte", [titleField("Descrição"), field("amount", "Aporte em R$", "money", true), deadline("Data")], row.contributions ??= [], null)));
    for (const item of row.contributions || []) actions.append(button("Editar aporte: " + item.title, () => recordEditor("aporte", [titleField("Descrição"), field("amount", "Aporte em R$", "money", true), deadline("Data")], row.contributions, item)));
    return [title, money(row.amount), money(saved), progress, money(Math.max(0, row.amount - saved)), row.date ? dateText(row.date) : "—", goTargets.find((item) => item.title + " · " + item.id === row.target) ? moduleLink("Abrir vínculo", goTargets.find((item) => item.title + " · " + item.id === row.target).href) : row.destination || "—", actions];
  });
  goals.append(table(["Meta", "Alvo", "Reservado", "Progresso", "Falta", "Prazo", "Vínculo", "Ações"], goalRows, "Nenhuma meta cadastrada."));
  move.id = "finance-movements";
  if (financeQuery.has("new") || financeQuery.has("tx")) {
    const target = rows.find((row) => row.id === financeQuery.get("tx"));
    const adding = financeQuery.has("new");
    financeQuery.delete("new"); financeQuery.delete("tx");
    history.replaceState(null, "", "area.html?area=0");
    if (adding || target) queueMicrotask(() => transactionEditor(target));
  }
  move.tabIndex = -1;
  const controls = financePeriod();
  controls.classList.add("finance-toolbar");
  controls.append(button("Novo lançamento", () => transactionEditor(), "primary"));
  return [controls, summary, chartGrid, move, budgets, goals, due];
}
