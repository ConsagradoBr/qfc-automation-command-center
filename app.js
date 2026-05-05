const csvInput = document.querySelector("#csvInput");
const taskList = document.querySelector("#taskList");
let currentTasks = [];

function parseCSV(text) {
  const rows = text.trim().split(/\n+/).map((line) => line.split(",").map((cell) => cell.trim()));
  const headers = rows.shift()?.map((header) => header.toLowerCase()) || [];
  return rows.filter((row) => row.length > 1).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
}

function daysUntil(dateString) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(`${dateString}T00:00:00`);
  return Math.ceil((date - today) / 86400000);
}

function money(value) {
  const number = Number(String(value).replace(/\./g, "").replace(",", ".")) || 0;
  return number;
}

function processTasks() {
  currentTasks = parseCSV(csvInput.value).map((task) => {
    const days = daysUntil(task.vencimento);
    const open = !/concluido|pago|finalizado/i.test(task.status || "");
    const priority = open && days <= 3 ? "urgente" : open && days <= 7 ? "atenção" : "normal";
    return { ...task, days, open, priority, amount: money(task.valor) };
  }).sort((a, b) => a.days - b.days);

  render();
  localStorage.setItem("qfc-automation-csv", csvInput.value);
}

function render() {
  const urgent = currentTasks.filter((task) => task.priority === "urgente").length;
  const openValue = currentTasks.filter((task) => task.open).reduce((sum, task) => sum + task.amount, 0);
  document.querySelector("#total").textContent = currentTasks.length;
  document.querySelector("#urgent").textContent = urgent;
  document.querySelector("#openValue").textContent = openValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  taskList.innerHTML = "";
  if (!currentTasks.length) {
    taskList.innerHTML = `<p class="empty">Nenhuma tarefa processada.</p>`;
    return;
  }

  currentTasks.forEach((task) => {
    const item = document.createElement("article");
    item.className = `task ${task.priority === "urgente" ? "urgent" : ""}`;
    item.innerHTML = `
      <div>
        <h3>${task.titulo || "Sem título"}</h3>
        <p>${task.responsavel || "Sem responsável"} · vence em ${task.days} dia(s) · ${task.status || "sem status"}</p>
      </div>
      <span class="badge">${task.priority}</span>
    `;
    taskList.append(item);
  });
}

function download(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function makeN8nFlow() {
  const urgentTasks = currentTasks.filter((task) => task.priority === "urgente");
  return {
    name: "QFC - Alertas administrativos",
    nodes: [
      { parameters: { rule: { interval: [{ field: "hours", hoursInterval: 8 }] } }, id: "schedule", name: "A cada 8 horas", type: "n8n-nodes-base.scheduleTrigger", typeVersion: 1, position: [260, 300] },
      { parameters: { values: { string: [{ name: "tarefas_urgentes", value: JSON.stringify(urgentTasks) }] } }, id: "set", name: "Preparar tarefas urgentes", type: "n8n-nodes-base.set", typeVersion: 2, position: [520, 300] },
      { parameters: { chatId: "SEU_CHAT_ID", text: "Existem tarefas urgentes no painel QFC. Verifique vencimentos e responsáveis." }, id: "telegram", name: "Enviar alerta Telegram", type: "n8n-nodes-base.telegram", typeVersion: 1, position: [780, 300] }
    ],
    connections: { "A cada 8 horas": { main: [[{ node: "Preparar tarefas urgentes", type: "main", index: 0 }]] }, "Preparar tarefas urgentes": { main: [[{ node: "Enviar alerta Telegram", type: "main", index: 0 }]] } }
  };
}

document.querySelector("#sampleBtn").addEventListener("click", () => {
  csvInput.value = `titulo,responsavel,vencimento,valor,status
Contrato fornecedor A,Quésede,2026-05-07,2450.00,aberto
Compra de insumos,Compras,2026-05-10,1800.50,aberto
Relatório financeiro,Financeiro,2026-05-06,0,pendente
NF manutenção,Administrativo,2026-05-18,930.00,pago`;
  processTasks();
});

document.querySelector("#processBtn").addEventListener("click", processTasks);
document.querySelector("#downloadReportBtn").addEventListener("click", () => {
  const rows = ["titulo,responsavel,vencimento,valor,status,prioridade,dias"];
  currentTasks.forEach((task) => rows.push([task.titulo, task.responsavel, task.vencimento, task.valor, task.status, task.priority, task.days].join(",")));
  download("relatorio-automacao-qfc.csv", rows.join("\n"), "text/csv");
});
document.querySelector("#downloadFlowBtn").addEventListener("click", () => {
  download("qfc-n8n-alertas.json", JSON.stringify(makeN8nFlow(), null, 2), "application/json");
});

csvInput.value = localStorage.getItem("qfc-automation-csv") || "";
if (csvInput.value) processTasks();
