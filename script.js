/* ============================================================
   MesaLivre — reservas de mesas para restaurante pequeno
   HTML/CSS/JS puro, sem build e sem dependências.
   - Mapa do salão com mesas por área e status colorido
   - Disponibilidade por data + turno (almoço/jantar):
     reservas fictícias determinísticas + reservas do usuário
   - Fila de espera inteligente: ao liberar uma mesa, o primeiro
     grupo compatível da fila é chamado automaticamente
   - Painel do restaurante e persistência em localStorage
   Todos os nomes e telefones exibidos são fictícios.
   ============================================================ */

"use strict";

/* ---------------- dados fixos do restaurante ---------------- */

const AREAS = {
  salao: "Salão",
  varanda: "Varanda",
  balcao: "Balcão",
};

// x/y = posição (%) do centro da mesa dentro da planta do salão
const TABLES = [
  // Varanda (faixa superior, junto às janelas)
  { id: "V1", area: "varanda", seats: 2, shape: "round", x: 13, y: 15 },
  { id: "V2", area: "varanda", seats: 4, shape: "square", x: 37, y: 15 },
  { id: "V3", area: "varanda", seats: 4, shape: "square", x: 61, y: 15 },
  { id: "V4", area: "varanda", seats: 6, shape: "rect", x: 85, y: 15 },
  // Salão (área principal)
  { id: "S1", area: "salao", seats: 2, shape: "round", x: 14, y: 44 },
  { id: "S2", area: "salao", seats: 4, shape: "square", x: 36, y: 44 },
  { id: "S3", area: "salao", seats: 6, shape: "rect", x: 58, y: 44 },
  { id: "S4", area: "salao", seats: 4, shape: "square", x: 14, y: 71 },
  { id: "S5", area: "salao", seats: 2, shape: "round", x: 36, y: 71 },
  { id: "S6", area: "salao", seats: 8, shape: "rect", x: 57, y: 72 },
  // Balcão (banquetas junto ao balcão de madeira)
  { id: "B1", area: "balcao", seats: 2, shape: "counter", x: 87, y: 44 },
  { id: "B2", area: "balcao", seats: 2, shape: "counter", x: 87, y: 62 },
  { id: "B3", area: "balcao", seats: 2, shape: "counter", x: 87, y: 80 },
];

const TOTAL_SEATS = TABLES.reduce((sum, t) => sum + t.seats, 0);
const MAX_SEATS = Math.max(...TABLES.map((t) => t.seats));

const SHIFTS = {
  almoco: {
    label: "Almoço",
    times: ["11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30"],
    defaultTime: "12:30",
    busyRate: 0.45, // proporção média de mesas já reservadas (fictícias)
  },
  jantar: {
    label: "Jantar",
    times: ["18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00", "22:30"],
    defaultTime: "19:30",
    busyRate: 0.58,
  },
};

// Nomes inventados apenas para popular a demonstração
const FICTIONAL_NAMES = [
  "Marina Costa", "Rafael Teixeira", "Beatriz Lima", "Carlos Eduardo",
  "Fernanda Rocha", "Paulo Henrique", "Juliana Prado", "André Martins",
  "Camila Ferreira", "Lucas Almeida", "Patrícia Gomes", "Bruno Cardoso",
  "Aline Ribeiro", "Diego Santos", "Larissa Moraes", "Felipe Duarte",
];
const FICTIONAL_NOTES = [
  "", "", "", "Aniversário", "Mesa perto da janela",
  "Cadeira para criança", "Jantar a dois", "Sem pressa, por favor",
];

const STORAGE_KEY = "mesalivre-v1";

/* ---------------- estado ---------------- */

const todayISO = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

function seedState() {
  const today = todayISO();
  const now = Date.now();
  return {
    // reservas feitas pelo usuário (e confirmações vindas da fila)
    reservations: [],
    // ids de reservas fictícias canceladas/liberadas pelo painel
    cancelledFictional: [],
    // status forçado pelo painel: "data|turno|mesa" -> "ocupada"
    statusOverrides: {},
    // fila de espera (começa com grupos fictícios de hoje)
    waitlist: [
      {
        id: "fila-seed-1", name: "Rafael Teixeira", people: 2,
        phone: "(11) 90000-0001", date: today, shift: "almoco", time: "12:30",
        createdAt: now - 18 * 60000, status: "aguardando", tableId: null,
      },
      {
        id: "fila-seed-2", name: "Marina Costa", people: 4,
        phone: "(11) 90000-0002", date: today, shift: "jantar", time: "19:30",
        createdAt: now - 24 * 60000, status: "aguardando", tableId: null,
      },
      {
        id: "fila-seed-3", name: "Paulo Henrique", people: 6,
        phone: "(11) 90000-0003", date: today, shift: "jantar", time: "20:00",
        createdAt: now - 11 * 60000, status: "aguardando", tableId: null,
      },
    ],
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.reservations) || !Array.isArray(parsed.waitlist)) {
      return seedState();
    }
    return {
      reservations: parsed.reservations,
      cancelledFictional: Array.isArray(parsed.cancelledFictional) ? parsed.cancelledFictional : [],
      statusOverrides: parsed.statusOverrides || {},
      waitlist: parsed.waitlist,
    };
  } catch (err) {
    return seedState();
  }
}

let state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    // localStorage indisponível (ex.: modo privado): o app segue em memória
  }
}

/* seleção atual da tela */
const view = {
  date: todayISO(),
  shift: new Date().getHours() < 15 ? "almoco" : "jantar",
  time: null, // definido ao montar os horários
  people: 2,
  bookingTableId: null,
};
view.time = SHIFTS[view.shift].defaultTime;

/* ---------------- utilidades ---------------- */

const $ = (selector) => document.querySelector(selector);

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hashCode(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Gerador pseudoaleatório determinístico: a mesma data+turno+mesa
// sempre produz a mesma reserva fictícia.
function seededRandom(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDateLong(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("pt-BR", {
    weekday: "long", day: "numeric", month: "long",
  });
}

function formatDateShort(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });
}

function generateCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ML-${code}`;
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function formatPhoneInput(input) {
  const digits = digitsOnly(input.value).slice(0, 11);
  if (digits.length <= 2) {
    input.value = digits ? `(${digits}` : "";
  } else if (digits.length <= 6) {
    input.value = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  } else if (digits.length <= 10) {
    input.value = `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  } else {
    input.value = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
}

let toastTimer = null;
function showToast(html) {
  const toast = $("#toast");
  toast.innerHTML = html;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5200);
}

/* ---------------- reservas fictícias determinísticas ---------------- */

function fictionalReservations(date, shift) {
  const config = SHIFTS[shift];
  const isToday = date === todayISO();
  const result = [];

  for (const table of TABLES) {
    const rng = seededRandom(hashCode(`${date}|${shift}|${table.id}`));
    let busyRate = config.busyRate;
    if (table.area === "varanda") busyRate += 0.05; // varanda é disputada
    if (table.area === "balcao") busyRate -= 0.1;   // balcão gira mais

    const roll = rng();
    const name = FICTIONAL_NAMES[Math.floor(rng() * FICTIONAL_NAMES.length)];
    const time = config.times[Math.floor(rng() * config.times.length)];
    const notes = FICTIONAL_NOTES[Math.floor(rng() * FICTIONAL_NOTES.length)];
    const occupiedRoll = rng();
    const phoneSuffix = String(1000 + Math.floor(rng() * 9000));

    if (roll >= busyRate) continue; // mesa livre neste turno

    const people = table.seats <= 2
      ? (rng() < 0.3 ? 1 : 2)
      : Math.min(table.seats, Math.max(2, Math.round(table.seats * (0.5 + rng() * 0.5))));

    result.push({
      id: `fic-${date}-${shift}-${table.id}`,
      source: "ficticia",
      tableId: table.id,
      date,
      shift,
      time,
      name,
      people,
      phone: `(11) 90000-${phoneSuffix}`,
      notes,
      code: `ML-${hashCode(`${date}|${shift}|${table.id}|codigo`).toString(36).toUpperCase().slice(0, 4)}`,
      // "ocupada" só faz sentido no dia de hoje; em datas futuras é reserva
      status: isToday && occupiedRoll < 0.38 ? "ocupada" : "reservada",
    });
  }
  return result;
}

/* ---------------- visão consolidada do turno ----------------
   Junta reservas fictícias, reservas do usuário e mesas seguradas
   para um grupo da fila que acabou de ser chamado.            */

function currentReservations() {
  const fictional = fictionalReservations(view.date, view.shift)
    .filter((r) => !state.cancelledFictional.includes(r.id))
    .map((r) => {
      const override = state.statusOverrides[`${view.date}|${view.shift}|${r.tableId}`];
      return override ? { ...r, status: override } : r;
    });

  const mine = state.reservations.filter(
    (r) => r.date === view.date && r.shift === view.shift &&
      (r.status === "reservada" || r.status === "ocupada")
  );

  const holds = state.waitlist
    .filter((w) => w.date === view.date && w.shift === view.shift && w.status === "chamado" && w.tableId)
    .map((w) => ({
      id: w.id,
      source: "fila",
      tableId: w.tableId,
      date: w.date,
      shift: w.shift,
      time: w.time,
      name: w.name,
      people: w.people,
      phone: w.phone,
      notes: "Grupo chamado da fila de espera",
      code: "FILA",
      status: "chamada",
    }));

  return [...fictional, ...mine, ...holds];
}

function tableStates() {
  const reservations = currentReservations();
  const byTable = new Map(reservations.map((r) => [r.tableId, r]));
  return TABLES.map((table) => {
    const reservation = byTable.get(table.id) || null;
    return {
      table,
      reservation,
      status: reservation ? reservation.status : "livre", // livre|reservada|ocupada|chamada
    };
  });
}

function queueForView() {
  return state.waitlist
    .filter((w) => w.date === view.date && w.shift === view.shift)
    .sort((a, b) => a.createdAt - b.createdAt);
}

function tableById(id) {
  return TABLES.find((t) => t.id === id);
}

/* ---------------- fila inteligente ----------------
   Quando uma mesa é liberada, o primeiro grupo da fila deste
   turno que cabe nela é chamado e a mesa fica segurada para ele. */

function callNextInQueue(tableId) {
  const table = tableById(tableId);
  if (!table) return null;

  const next = state.waitlist
    .filter((w) => w.date === view.date && w.shift === view.shift && w.status === "aguardando")
    .sort((a, b) => a.createdAt - b.createdAt)
    .find((w) => w.people <= table.seats);

  if (!next) return null;
  next.status = "chamado";
  next.tableId = tableId;
  next.calledAt = Date.now();
  return next;
}

function freeReservation(reservation, finalStatus) {
  if (reservation.source === "ficticia") {
    if (!state.cancelledFictional.includes(reservation.id)) {
      state.cancelledFictional.push(reservation.id);
    }
    delete state.statusOverrides[`${view.date}|${view.shift}|${reservation.tableId}`];
  } else if (reservation.source === "usuario") {
    const stored = state.reservations.find((r) => r.id === reservation.id);
    if (stored) stored.status = finalStatus; // cancelada | concluida
  }
}

function confirmQueueArrival(entryId, asOccupied) {
  const entry = state.waitlist.find((w) => w.id === entryId);
  if (!entry || !entry.tableId) return null;
  const reservation = {
    id: uid("res"),
    source: "usuario",
    tableId: entry.tableId,
    date: entry.date,
    shift: entry.shift,
    time: entry.time,
    name: entry.name,
    people: entry.people,
    phone: entry.phone,
    notes: "Veio da fila de espera",
    code: generateCode(),
    status: asOccupied ? "ocupada" : "reservada",
    createdAt: Date.now(),
  };
  state.reservations.push(reservation);
  state.waitlist = state.waitlist.filter((w) => w.id !== entryId);
  return reservation;
}

/* Ações do painel / detalhes: ocupar, liberar, cancelar, fila */
function performAction(action, reservationId) {
  const reservation = currentReservations().find((r) => r.id === reservationId);
  if (!reservation) return;
  const table = tableById(reservation.tableId);
  const tableLabel = `Mesa ${table.id} (${AREAS[table.area].toLowerCase()})`;

  if (action === "ocupar") {
    if (reservation.source === "fila") {
      confirmQueueArrival(reservation.id, true);
      showToast(`<strong>${escapeHtml(reservation.name)}</strong> chegou e já está na ${tableLabel}.`);
    } else if (reservation.source === "ficticia") {
      state.statusOverrides[`${view.date}|${view.shift}|${table.id}`] = "ocupada";
      showToast(`${tableLabel} marcada como <strong>ocupada</strong>.`);
    } else {
      const stored = state.reservations.find((r) => r.id === reservation.id);
      if (stored) stored.status = "ocupada";
      showToast(`${tableLabel} marcada como <strong>ocupada</strong>. Bom apetite, ${escapeHtml(reservation.name)}!`);
    }
  }

  if (action === "confirmar-fila") {
    const created = confirmQueueArrival(reservation.id, false);
    showToast(
      `Mesa confirmada para <strong>${escapeHtml(reservation.name)}</strong>` +
      (created ? ` — código <strong>${created.code}</strong>.` : ".")
    );
  }

  if (action === "liberar" || action === "cancelar" || action === "desistir-fila") {
    if (action === "desistir-fila") {
      state.waitlist = state.waitlist.filter((w) => w.id !== reservation.id);
    } else {
      freeReservation(reservation, action === "liberar" ? "concluida" : "cancelada");
    }
    const called = callNextInQueue(table.id);
    if (called) {
      showToast(
        `${tableLabel} liberada — <strong>${escapeHtml(called.name)}</strong> ` +
        `(${called.people} ${called.people === 1 ? "pessoa" : "pessoas"}) foi chamado(a) da fila!`
      );
    } else if (action === "cancelar") {
      showToast(`Reserva de <strong>${escapeHtml(reservation.name)}</strong> cancelada. A ${tableLabel} está livre.`);
    } else if (action === "desistir-fila") {
      showToast(`<strong>${escapeHtml(reservation.name)}</strong> saiu da fila. A ${tableLabel} está livre.`);
    } else {
      showToast(`${tableLabel} liberada e pronta para a próxima reserva.`);
    }
  }

  saveState();
  render();
}

/* ---------------- desenho das mesas ---------------- */

function chairPositions(table) {
  if (table.shape === "rect") {
    const perSide = table.seats / 2;
    const positions = [];
    for (let i = 0; i < perSide; i++) {
      const x = ((i + 0.5) / perSide) * 100;
      positions.push([x, 4], [x, 96]);
    }
    return positions;
  }
  if (table.shape === "counter") {
    return [[90, 28], [90, 72]]; // banquetas do lado de fora do balcão
  }
  if (table.seats === 2) {
    return [[50, 5], [50, 95]];
  }
  return [[50, 5], [50, 95], [5, 50], [95, 50]]; // mesa de 4
}

const STATUS_LABEL = {
  livre: "Livre",
  reservada: "Reservada",
  ocupada: "Ocupada",
  chamada: "Chamada",
};

function renderTables(states) {
  const container = $("#tables");
  container.innerHTML = states.map(({ table, status, reservation }) => {
    const visualStatus = status === "chamada" ? "reservada" : status;
    const inadequate = status === "livre" && table.seats < view.people;
    const chairs = chairPositions(table)
      .map(([x, y]) => `<span class="chair" style="left:${x}%;top:${y}%"></span>`)
      .join("");
    const aria = status === "livre"
      ? `Mesa ${table.id}, ${AREAS[table.area]}, ${table.seats} lugares, livre. Toque para reservar.`
      : `Mesa ${table.id}, ${AREAS[table.area]}, ${table.seats} lugares, ${STATUS_LABEL[status].toLowerCase()} por ${reservation.name}. Toque para ver detalhes.`;

    return `
      <button type="button"
        class="table shape-${table.shape} seats-${table.seats} status-${visualStatus}${status === "chamada" ? " chamada" : ""}${inadequate ? " inadequada" : ""}"
        style="left:${table.x}%;top:${table.y}%"
        data-table-id="${table.id}"
        aria-label="${escapeHtml(aria)}">
        ${chairs}
        <span class="table-top">
          <span class="table-id">${table.id}</span>
          <span class="table-seats">${table.seats} lugares</span>
          <span class="table-status">${STATUS_LABEL[status]}</span>
        </span>
      </button>`;
  }).join("");
}

/* ---------------- fila (interface) ---------------- */

function estimatedWait(position) {
  // estimativa simples: ~12 min por grupo à frente, a partir de 10 min
  const base = 10 + (position - 1) * 12;
  return `${base}–${base + 10} min`;
}

function renderQueue() {
  const queue = queueForView();
  const called = queue.filter((w) => w.status === "chamado");
  const waiting = queue.filter((w) => w.status === "aguardando");
  const container = $("#queue");

  if (queue.length === 0) {
    container.innerHTML = `
      <div class="queue-empty">
        Ninguém na fila deste turno.<br />
        Se as mesas acabarem, o primeiro nome aqui é o primeiro a ser chamado.
      </div>`;
    return;
  }

  const calledHtml = called.map((entry) => `
    <article class="queue-item chamado">
      <span class="queue-pos" aria-hidden="true">!</span>
      <div>
        <strong>${escapeHtml(entry.name)}</strong>
        <small>${entry.people} ${entry.people === 1 ? "pessoa" : "pessoas"} · ${escapeHtml(entry.phone)}</small>
        <span class="badge-chamado">Chamado — mesa ${entry.tableId} (${AREAS[tableById(entry.tableId).area].toLowerCase()})</span>
      </div>
      <div class="queue-actions">
        <button type="button" class="btn btn-gold btn-small" data-queue-action="confirmar-fila" data-id="${entry.id}">Confirmar mesa</button>
        <button type="button" class="btn btn-ghost btn-small" data-queue-action="desistir-fila" data-id="${entry.id}">Desistir</button>
      </div>
    </article>`).join("");

  const waitingHtml = waiting.map((entry, index) => {
    const position = index + 1;
    return `
    <article class="queue-item">
      <span class="queue-pos" aria-label="Posição ${position}">${position}º</span>
      <div>
        <strong>${escapeHtml(entry.name)}</strong>
        <small>${entry.people} ${entry.people === 1 ? "pessoa" : "pessoas"} · ${escapeHtml(entry.phone)}</small>
        <small>Posição ${position} · espera estimada de ${estimatedWait(position)}</small>
      </div>
      <div class="queue-actions">
        <button type="button" class="btn btn-ghost btn-small" data-queue-action="sair-fila" data-id="${entry.id}">Sair da fila</button>
      </div>
    </article>`;
  }).join("");

  container.innerHTML = calledHtml + waitingHtml;
}

/* ---------------- painel do restaurante ---------------- */

function actionButtons(reservation) {
  const id = reservation.id;
  if (reservation.status === "chamada") {
    return `
      <button type="button" class="btn btn-gold btn-small" data-panel-action="confirmar-fila" data-id="${id}">Confirmar chegada</button>
      <button type="button" class="btn btn-ghost btn-small" data-panel-action="desistir-fila" data-id="${id}">Desistir</button>`;
  }
  if (reservation.status === "ocupada") {
    return `
      <button type="button" class="btn btn-gold btn-small" data-panel-action="liberar" data-id="${id}">Liberar mesa</button>
      <button type="button" class="btn btn-danger btn-small" data-panel-action="cancelar" data-id="${id}">Cancelar</button>`;
  }
  return `
    <button type="button" class="btn btn-ghost btn-small" data-panel-action="ocupar" data-id="${id}">Marcar ocupada</button>
    <button type="button" class="btn btn-danger btn-small" data-panel-action="cancelar" data-id="${id}">Cancelar reserva</button>`;
}

function sourceLabel(reservation) {
  if (reservation.source === "usuario") return "reserva feita aqui";
  if (reservation.source === "fila") return "veio da fila";
  return "reserva da casa";
}

function renderPanel(reservations) {
  const sorted = [...reservations].sort((a, b) => {
    if (a.status === "chamada" && b.status !== "chamada") return -1;
    if (b.status === "chamada" && a.status !== "chamada") return 1;
    return a.time.localeCompare(b.time) || a.tableId.localeCompare(b.tableId);
  });

  const list = $("#panel-list");
  if (sorted.length === 0) {
    list.innerHTML = `<div class="panel-empty">Nenhuma reserva neste turno ainda — o salão está todo livre.</div>`;
    return;
  }

  list.innerHTML = sorted.map((r) => {
    const table = tableById(r.tableId);
    const pillClass = r.status === "chamada" ? "pill-chamada" : `pill-${r.status}`;
    const pillText = r.status === "chamada" ? "Fila chamada" : STATUS_LABEL[r.status];
    return `
    <article class="panel-row${r.status === "chamada" ? " chamada" : ""}">
      <div class="panel-mesa">${r.tableId}<small>${AREAS[table.area]} · ${table.seats} lugares</small></div>
      <div class="panel-reserva">
        <strong>${escapeHtml(r.name)} <span aria-hidden="true">·</span> ${r.people} ${r.people === 1 ? "pessoa" : "pessoas"}</strong>
        <small>${escapeHtml(r.code)} · ${sourceLabel(r)} · ${escapeHtml(r.phone)}${r.notes ? ` · ${escapeHtml(r.notes)}` : ""}</small>
      </div>
      <div class="panel-horario">${r.status === "chamada" ? "agora" : r.time}</div>
      <div class="panel-status"><span class="pill ${pillClass}">${pillText}</span></div>
      <div class="panel-actions">${actionButtons(r)}</div>
    </article>`;
  }).join("");
}

/* ---------------- render geral ---------------- */

function render() {
  const states = tableStates();
  const reservations = currentReservations();
  const queue = queueForView();
  const waitingCount = queue.filter((w) => w.status === "aguardando").length;
  const calledCount = queue.filter((w) => w.status === "chamado").length;

  const busyTables = states.filter((s) => s.status !== "livre").length;
  const freeTables = states.filter((s) => s.status === "livre");
  const suitableFree = freeTables.filter((s) => s.table.seats >= view.people);
  const occupancy = Math.round((busyTables / TABLES.length) * 100);
  const committedSeats = reservations.reduce((sum, r) => sum + r.people, 0);
  const occupiedNow = reservations.filter((r) => r.status === "ocupada").length;

  // hero + medidores do painel
  $("#stat-ocupacao").textContent = `${occupancy}%`;
  $("#stat-ocupacao-detalhe").textContent = `${busyTables} de ${TABLES.length} mesas comprometidas`;
  $("#stat-livres").textContent = String(freeTables.length);
  $("#stat-livres-detalhe").textContent = suitableFree.length
    ? `${suitableFree.length} ${suitableFree.length === 1 ? "cabe" : "cabem"} um grupo de ${view.people}`
    : `nenhuma cabe um grupo de ${view.people}`;
  $("#stat-fila").textContent = String(waitingCount + calledCount);
  $("#stat-fila-detalhe").textContent = calledCount
    ? `${calledCount} chamado(s) agora`
    : "aguardando mesa";

  $("#meter-ocupacao").textContent = `${occupancy}%`;
  $("#meter-bar-fill").style.width = `${occupancy}%`;
  $("#meter-lugares").textContent = `${committedSeats}/${TOTAL_SEATS}`;
  $("#meter-lugares-detalhe").textContent = "lugares reservados ou ocupados";
  $("#meter-reservas").textContent = String(reservations.length);
  $("#meter-reservas-detalhe").textContent = occupiedNow
    ? `${occupiedNow} mesa(s) ocupada(s) agora`
    : "nenhuma mesa ocupada agora";
  $("#panel-sub").textContent =
    `${formatDateLong(view.date)} · turno do ${SHIFTS[view.shift].label.toLowerCase()}`;

  // dica dos controles + convite para a fila
  const shiftLabel = SHIFTS[view.shift].label.toLowerCase();
  if (suitableFree.length > 0) {
    $("#controls-hint").innerHTML =
      `No <strong>${shiftLabel} de ${formatDateShort(view.date)}</strong> há ` +
      `<strong>${suitableFree.length} mesa(s) livre(s)</strong> para ${view.people} ` +
      `${view.people === 1 ? "pessoa" : "pessoas"} — toque numa mesa verde do mapa.`;
    $("#waitlist-intro").innerHTML =
      `Ainda há mesa livre para ${view.people} ${view.people === 1 ? "pessoa" : "pessoas"} neste turno — ` +
      `você pode reservar direto no mapa. A fila vale para quando o salão lotar: ` +
      `ao liberar uma mesa, o primeiro grupo compatível é chamado automaticamente.`;
  } else {
    $("#controls-hint").innerHTML =
      `Sem mesa livre para <strong>${view.people} pessoas</strong> no ${shiftLabel} de ` +
      `${formatDateShort(view.date)}. Entre na <strong>fila de espera</strong> ao lado do mapa.`;
    $("#waitlist-intro").innerHTML =
      `<strong>Não há mesa adequada livre agora.</strong> Entre na fila deste turno: ` +
      `se uma reserva for cancelada, o primeiro grupo compatível com a mesa liberada é chamado na hora.`;
  }

  renderTables(states);
  renderQueue();
  renderPanel(reservations);
}

/* ---------------- controles de data / turno / horário ---------------- */

function renderTimeOptions() {
  const select = $("#select-horario");
  select.innerHTML = SHIFTS[view.shift].times
    .map((time) => `<option value="${time}">${time}</option>`)
    .join("");
  if (!SHIFTS[view.shift].times.includes(view.time)) {
    view.time = SHIFTS[view.shift].defaultTime;
  }
  select.value = view.time;
}

function syncShiftButtons() {
  document.querySelectorAll(".segment").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.shift === view.shift));
  });
}

function initControls() {
  const dateInput = $("#input-data");
  dateInput.value = view.date;
  dateInput.min = todayISO();
  dateInput.addEventListener("change", () => {
    if (dateInput.value) {
      view.date = dateInput.value;
      render();
    }
  });

  document.querySelectorAll(".segment").forEach((button) => {
    button.addEventListener("click", () => {
      view.shift = button.dataset.shift;
      view.time = SHIFTS[view.shift].defaultTime;
      syncShiftButtons();
      renderTimeOptions();
      render();
    });
  });

  $("#select-horario").addEventListener("change", (event) => {
    view.time = event.target.value;
  });

  $("#select-pessoas").addEventListener("change", (event) => {
    view.people = Number(event.target.value);
    $("#fila-pessoas").value = String(view.people);
    render();
  });

  syncShiftButtons();
  renderTimeOptions();
}

/* ---------------- reserva (diálogo) ---------------- */

function openBooking(table) {
  view.bookingTableId = table.id;
  $("#reserva-form-wrap").hidden = false;
  $("#reserva-sucesso").hidden = true;
  $("#reserva-erro").hidden = true;
  $("#dialog-reserva-titulo").textContent = `Reservar a mesa ${table.id}`;
  $("#reserva-mesa-info").innerHTML =
    `<strong>${AREAS[table.area]}</strong> · ${table.seats} lugares · ` +
    `${formatDateLong(view.date)} · ${SHIFTS[view.shift].label.toLowerCase()} às <strong>${view.time}</strong>`;
  $("#reserva-capacidade").textContent = `Esta mesa comporta até ${table.seats} pessoas.`;
  $("#reserva-pessoas").value = String(Math.min(view.people, table.seats));
  $("#reserva-pessoas").max = String(table.seats);
  const dialog = $("#dialog-reserva");
  if (!dialog.open) dialog.showModal();
  $("#reserva-nome").focus();
}

function submitBooking(event) {
  event.preventDefault();
  const table = tableById(view.bookingTableId);
  const name = $("#reserva-nome").value.trim();
  const people = Number($("#reserva-pessoas").value);
  const phone = $("#reserva-telefone").value.trim();
  const notes = $("#reserva-obs").value.trim();
  const errorBox = $("#reserva-erro");

  const fail = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };

  if (!table) return fail("Escolha uma mesa no mapa para continuar.");
  if (name.length < 2) return fail("Informe o nome de quem está reservando.");
  if (!Number.isInteger(people) || people < 1) {
    return fail("Informe quantas pessoas vêm (pelo menos 1).");
  }
  if (people > table.seats) {
    return fail(
      `A mesa ${table.id} comporta até ${table.seats} pessoas. ` +
      `Escolha uma mesa maior no mapa ou entre na fila de espera.`
    );
  }
  if (digitsOnly(phone).length < 10) {
    return fail("Informe um telefone fictício com DDD, ex.: (11) 90000-0000.");
  }

  // confere de novo se a mesa continua livre neste turno
  const stillFree = tableStates().find((s) => s.table.id === table.id).status === "livre";
  if (!stillFree) {
    return fail("Ops — esta mesa acabou de ser reservada. Escolha outra no mapa.");
  }

  const reservation = {
    id: uid("res"),
    source: "usuario",
    tableId: table.id,
    date: view.date,
    shift: view.shift,
    time: view.time,
    name,
    people,
    phone,
    notes,
    code: generateCode(),
    status: "reservada",
    createdAt: Date.now(),
  };
  state.reservations.push(reservation);
  saveState();
  render();

  $("#reserva-form-wrap").hidden = true;
  $("#reserva-sucesso").hidden = false;
  $("#sucesso-codigo").textContent = reservation.code;
  $("#sucesso-detalhes").innerHTML = `
    <div><dt>Mesa</dt><dd>${table.id} · ${AREAS[table.area]}</dd></div>
    <div><dt>Quando</dt><dd>${formatDateShort(view.date)} às ${view.time}</dd></div>
    <div><dt>Nome</dt><dd>${escapeHtml(name)}</dd></div>
    <div><dt>Grupo</dt><dd>${people} ${people === 1 ? "pessoa" : "pessoas"}</dd></div>`;
  $("#form-reserva").reset();
}

/* ---------------- detalhes de mesa ocupada/reservada ---------------- */

function openDetails(table, reservation) {
  $("#dialog-detalhes-titulo").textContent =
    `Mesa ${table.id} — ${STATUS_LABEL[reservation.status].toLowerCase()}`;
  $("#detalhes-conteudo").innerHTML = `
    <dl class="details-list">
      <div><dt>Área</dt><dd>${AREAS[table.area]} · ${table.seats} lugares</dd></div>
      <div><dt>Horário</dt><dd>${reservation.status === "chamada" ? "chamado agora" : reservation.time}</dd></div>
      <div><dt>Nome</dt><dd>${escapeHtml(reservation.name)}</dd></div>
      <div><dt>Grupo</dt><dd>${reservation.people} ${reservation.people === 1 ? "pessoa" : "pessoas"}</dd></div>
      <div><dt>Telefone (fictício)</dt><dd>${escapeHtml(reservation.phone)}</dd></div>
      <div><dt>Código</dt><dd>${escapeHtml(reservation.code)} · ${sourceLabel(reservation)}</dd></div>
      ${reservation.notes ? `<div><dt>Observações</dt><dd>${escapeHtml(reservation.notes)}</dd></div>` : ""}
    </dl>`;
  $("#detalhes-acoes").innerHTML = actionButtons(reservation);
  const dialog = $("#dialog-detalhes");
  if (!dialog.open) dialog.showModal();
}

/* ---------------- fila (formulário) ---------------- */

function submitWaitlist(event) {
  event.preventDefault();
  const name = $("#fila-nome").value.trim();
  const people = Number($("#fila-pessoas").value);
  const phone = $("#fila-telefone").value.trim();
  const errorBox = $("#fila-erro");

  const fail = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };
  errorBox.hidden = true;

  if (name.length < 2) return fail("Informe o nome do grupo para entrar na fila.");
  if (!Number.isInteger(people) || people < 1) {
    return fail("Informe quantas pessoas estão no grupo.");
  }
  if (people > MAX_SEATS) {
    return fail(
      `Nossa maior mesa comporta ${MAX_SEATS} pessoas. ` +
      `Para grupos maiores, o ideal é ligar para o restaurante e juntar mesas.`
    );
  }
  if (digitsOnly(phone).length < 10) {
    return fail("Informe um telefone fictício com DDD, ex.: (11) 90000-0000.");
  }

  const entry = {
    id: uid("fila"),
    name,
    people,
    phone,
    date: view.date,
    shift: view.shift,
    time: view.time,
    createdAt: Date.now(),
    status: "aguardando",
    tableId: null,
  };
  state.waitlist.push(entry);
  saveState();
  render();

  const waiting = queueForView().filter((w) => w.status === "aguardando");
  const position = waiting.findIndex((w) => w.id === entry.id) + 1;
  showToast(
    `<strong>${escapeHtml(name)}</strong> entrou na fila do ${SHIFTS[view.shift].label.toLowerCase()} ` +
    `na posição <strong>${position}º</strong> — espera estimada de ${estimatedWait(position)}.`
  );
  $("#form-fila").reset();
  $("#fila-pessoas").value = String(view.people);
}

/* ---------------- eventos ---------------- */

function initEvents() {
  $("#tables").addEventListener("click", (event) => {
    const button = event.target.closest("[data-table-id]");
    if (!button) return;
    const stateOfTable = tableStates().find((s) => s.table.id === button.dataset.tableId);
    if (!stateOfTable) return;
    if (stateOfTable.status === "livre") {
      openBooking(stateOfTable.table);
    } else {
      openDetails(stateOfTable.table, stateOfTable.reservation);
    }
  });

  $("#panel-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-panel-action]");
    if (button) performAction(button.dataset.panelAction, button.dataset.id);
  });

  $("#detalhes-acoes").addEventListener("click", (event) => {
    const button = event.target.closest("[data-panel-action]");
    if (!button) return;
    $("#dialog-detalhes").close();
    performAction(button.dataset.panelAction, button.dataset.id);
  });

  $("#queue").addEventListener("click", (event) => {
    const button = event.target.closest("[data-queue-action]");
    if (!button) return;
    if (button.dataset.queueAction === "sair-fila") {
      const entry = state.waitlist.find((w) => w.id === button.dataset.id);
      state.waitlist = state.waitlist.filter((w) => w.id !== button.dataset.id);
      saveState();
      render();
      if (entry) showToast(`<strong>${escapeHtml(entry.name)}</strong> saiu da fila.`);
    } else {
      performAction(button.dataset.queueAction, button.dataset.id);
    }
  });

  $("#form-reserva").addEventListener("submit", submitBooking);
  $("#form-fila").addEventListener("submit", submitWaitlist);

  ["#reserva-telefone", "#fila-telefone"].forEach((selector) => {
    $(selector).addEventListener("input", (event) => formatPhoneInput(event.target));
  });

  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });

  // clicar fora do diálogo fecha
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      const rect = dialog.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) dialog.close();
    });
  });

  $("#btn-restaurar").addEventListener("click", () => {
    const confirmed = window.confirm(
      "Restaurar a demonstração? Suas reservas e a fila salvas neste navegador serão apagadas."
    );
    if (!confirmed) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* sem localStorage */ }
    state = seedState();
    saveState();
    render();
    showToast("Demonstração restaurada — salão e fila de volta ao início.");
  });
}

/* ---------------- início ---------------- */

initControls();
initEvents();
render();
