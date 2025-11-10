// ========================= ESTADO GLOBAL =========================

// Tipo de ejercicio actual
let tipoActual = null; // "suma" | "resta" | "multiplicacion" | "division" | "potencia" | "ecuacion"

// Resultado correcto de la operación actual (string)
let solucionActual = null;

// Temporizador por ejercicio (segundos)
let intervaloTemporizador = null;
let segundosTranscurridos = 0;

// Estadísticas de sesión en memoria
const contadores = { suma: 0, resta: 0, multiplicacion: 0, division: 0, potencia: 0, ecuacion: 0 };
let rachaActual = 0;

// Persistencia (LocalStorage) claves
const LS_STATS = "mateESO_stats_v2";
const LS_HISTORY = "mateESO_history_v2";
const LS_EXAM_BEST = "mateESO_exam_best_v2";

// Estructuras de persistencia (se cargan al iniciar)
let statsPersist = loadStatsPersist();      // { [tipo]: { solved:int, totalTime:int, bestStreak:int } }
let historyPersist = loadHistoryPersist();  // array de entradas {date, tipo, correcto, timeSec}
let examBestPersist = loadExamBest();       // { [tipo|mixto]: [ {timeSec, score, dateISO} ] }

// Modo examen
let modoExamen = false;
let examenConfig = { tipo: "mixto", total: 10 };
let examenEstado = null; // { idx, correctos, start, ejercicios: [ {tipo, correcto, timeSec} ] }

// Mapa de nombres bonitos
const nombresOperacion = {
  suma: "Sumas", resta: "Restas", multiplicacion: "Multiplicaciones",
  division: "Divisiones", potencia: "Potencias", ecuacion: "Ecuaciones"
};

// ========================= DOM =========================
const menuScreen = document.getElementById("menu-screen");
const exerciseScreen = document.getElementById("exercise-screen");

const operationTextEl = document.getElementById("operation-text");
const solutionTextEl = document.getElementById("solution-text");
const exerciseTitleEl = document.getElementById("exercise-title");
const exerciseTypeLabelEl = document.getElementById("exercise-type-label");
const exerciseCounterEl = document.getElementById("exercise-counter");
const timerEl = document.getElementById("timer");
const operationBoxEl = document.getElementById("operation-box");

const backMenuBtn = document.getElementById("back-menu-btn");
const showSolutionBtn = document.getElementById("show-solution-btn");
const refreshBtn = document.getElementById("refresh-btn");
const checkBtn = document.getElementById("check-btn");
const answerInput = document.getElementById("answer-input");
const feedbackEl = document.getElementById("feedback");

const statSolvedEl = document.getElementById("stat-solved");
const statAvgEl = document.getElementById("stat-avg");
const statStreakEl = document.getElementById("stat-streak");

const modeIndicatorEl = document.getElementById("mode-indicator");

const menuOperationButtons = document.querySelectorAll(".operation-button[data-operation-type]");

const examToggle = document.getElementById("exam-toggle");
const examOptions = document.getElementById("exam-options");
const examTypeSelect = document.getElementById("exam-type");

const leaderboardTypeSelect = document.getElementById("lb-type");
const leaderboardTableBody = document.querySelector("#leaderboard-table tbody");

// Modal examen
const examModal = document.getElementById("exam-results");
const examSummary = document.getElementById("exam-summary");
const examBreakdownBody = document.querySelector("#exam-breakdown tbody");
const examCloseBtn = document.getElementById("exam-close");

// ========================= INICIALIZACIÓN =========================
document.addEventListener("DOMContentLoaded", () => {
  // Botones del menú
  menuOperationButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const tipo = btn.dataset.operationType;
      if (modoExamen) {
        // Inicia examen (10 ejercicios) del tipo seleccionado o mixto si así está configurado
        iniciarExamen(examTypeSelect.value === "mixto" ? "mixto" : tipo);
      } else {
        iniciarEjercicio(tipo);
      }
    });
  });

  // Toggle modo examen
  examToggle.addEventListener("change", (e) => {
    modoExamen = e.target.checked;
    examOptions.hidden = !modoExamen;
    actualizarIndicadorModo();
  });

  // Volver al menú
  backMenuBtn.addEventListener("click", () => {
    detenerTemporizador();
    if (examenEstado) finalizarExamenCancelado(); // si sale en medio, cancelamos
    cambiarPantalla("menu");
    answerInput.value = "";
  });

  // Mostrar solución (rompe la racha y no suma correcto)
  showSolutionBtn.addEventListener("click", () => {
    mostrarSolucion();
    registrarResultado(false, segundosTranscurridos); // marcado como no correcto
    rachaActual = 0;
    actualizarStatsUI();
    if (examenEstado) {
      avanzarExamen();
    }
  });

  // Refrescar (solo práctica)
  refreshBtn.addEventListener("click", () => {
    if (examenEstado) return; // en examen no se puede refrescar manualmente
    generarNuevoEjercicio();
  });

  // Comprobar respuesta
  checkBtn.addEventListener("click", chequearRespuesta);
  answerInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") chequearRespuesta();
  });

  // Leaderboard selector
  leaderboardTypeSelect.addEventListener("change", renderLeaderboard);

  // Cerrar modal examen
  examCloseBtn.addEventListener("click", () => {
    ocultarModalExamen();
    cambiarPantalla("menu");
    renderLeaderboard();
  });

  // Render inicial leaderboard
  renderLeaderboard();
  actualizarIndicadorModo();
  actualizarVisualTemporizador();
});

// ========================= NAVEGACIÓN / PANTALLAS =========================
function cambiarPantalla(nombre) {
  if (nombre === "menu") {
    menuScreen.classList.add("active");
    exerciseScreen.classList.remove("active");
  } else {
    menuScreen.classList.remove("active");
    exerciseScreen.classList.add("active");
    answerInput.focus();
  }
}

function actualizarIndicadorModo() {
  modeIndicatorEl.textContent = modoExamen ? "Modo examen" : "Modo práctica";
  refreshBtn.disabled = modoExamen; // en examen no hay refrescar manual
}

// ========================= EJERCICIOS (PRÁCTICA) =========================
function iniciarEjercicio(tipo) {
  tipoActual = tipo;
  const nombreBonito = nombresOperacion[tipo] || "Ejercicios";
  exerciseTitleEl.textContent = nombreBonito;
  exerciseTypeLabelEl.textContent = `Tipo de ejercicio: ${nombreBonito}`;
  rachaActual = 0;
  generarNuevoEjercicio();
  cambiarPantalla("ejercicio");
}

function generarNuevoEjercicio() {
  if (!tipoActual) return;

  contadores[tipoActual] = (contadores[tipoActual] || 0) + 1;
  exerciseCounterEl.textContent = `Ejercicios realizados: ${contadores[tipoActual]}`;

  const { texto, solucion } = generarOperacion(tipoActual);

  operationTextEl.textContent = texto;
  solucionActual = solucion;
  solutionTextEl.textContent = "---";
  feedbackEl.textContent = "";
  limpiarAnimaciones();
  answerInput.value = "";
  answerInput.classList.remove("input-correct", "input-incorrect");

  reiniciarTemporizador();
}

// ========================= GENERACIÓN DE OPERACIONES =========================
function generarOperacion(tipo) {
  switch (tipo) {
    case "suma": return generarSuma();
    case "resta": return generarResta();
    case "multiplicacion": return generarMultiplicacion();
    case "division": return generarDivision();
    case "potencia": return generarPotencia();
    case "ecuacion": return generarEcuacionLineal();
    default: return { texto: "Operación no disponible", solucion: "" };
  }
}

/* SUMA: 0-999 + 0-999 */
function generarSuma() {
  const a = randInt(0, 999), b = randInt(0, 999);
  return { texto: `${a} + ${b} = ?`, solucion: String(a + b) };
}

/* RESTA: 0-999 - 0-999 (>=0) */
function generarResta() {
  let a = randInt(0, 999), b = randInt(0, 999);
  if (b > a) [a, b] = [b, a];
  return { texto: `${a} - ${b} = ?`, solucion: String(a - b) };
}

/* MULTIPLICACIÓN: 0-99 × 0-99 */
function generarMultiplicacion() {
  const a = randInt(0, 99), b = randInt(0, 99);
  return { texto: `${a} × ${b} = ?`, solucion: String(a * b) };
}

/* DIVISIÓN: cociente 1-50, divisor 1-20 (entera) */
function generarDivision() {
  const divisor = randInt(1, 20), cociente = randInt(1, 50);
  const dividendo = divisor * cociente;
  return { texto: `${dividendo} ÷ ${divisor} = ?`, solucion: String(cociente) };
}

/* POTENCIA: base 0-10, exponente 0-5 */
function generarPotencia() {
  const base = randInt(0, 10), exp = randInt(0, 5);
  return { texto: `${base}^${exp} = ?`, solucion: String(Math.pow(base, exp)) };
}

/* ECUACIÓN: a x + b = c ; a 1-10, x -20..20, b -20..20 */
function generarEcuacionLineal() {
  const a = randInt(1, 10);
  const x = randInt(-20, 20);
  const b = randInt(-20, 20);
  const c = a * x + b;

  const btxt = b >= 0 ? `+ ${b}` : `- ${Math.abs(b)}`;
  return { texto: `${a}x ${btxt} = ${c}`, solucion: `x = ${x}` };
}

// ========================= TEMPORIZADOR POR EJERCICIO =========================
function reiniciarTemporizador() {
  detenerTemporizador();
  segundosTranscurridos = 0;
  actualizarVisualTemporizador();
  intervaloTemporizador = setInterval(() => {
    segundosTranscurridos++;
    actualizarVisualTemporizador();
  }, 1000);
}

function detenerTemporizador() {
  if (intervaloTemporizador !== null) {
    clearInterval(intervaloTemporizador);
    intervaloTemporizador = null;
  }
}

function actualizarVisualTemporizador() {
  const m = Math.floor(segundosTranscurridos / 60);
  const s = segundosTranscurridos % 60;
  timerEl.textContent = `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}

// ========================= RESPUESTA Y FEEDBACK =========================
function chequearRespuesta() {
  if (solucionActual == null) return;

  // Normalizamos: ecuaciones requieren formato "x = n"
  const esperado = solucionActual.trim();
  const entrada = answerInput.value.trim();

  const esCorrecto = normalizar(entrada) === normalizar(esperado);
  detenerTemporizador();

  if (esCorrecto) {
    feedbackEl.textContent = "✅ ¡Correcto!";
    answerInput.classList.add("input-correct");
    operationBoxEl.classList.add("flash-correct");
    rachaActual++;
    registrarResultado(true, segundosTranscurridos);
  } else {
    feedbackEl.textContent = `❌ Incorrecto`;
    answerInput.classList.add("input-incorrect");
    operationBoxEl.classList.add("flash-incorrect");
    rachaActual = 0;
    registrarResultado(false, segundosTranscurridos);
  }

  actualizarStatsUI();

  // En examen pasamos al siguiente automáticamente
  if (examenEstado) {
    setTimeout(avanzarExamen, 650);
  } else {
    // En práctica: mostramos solución y generamos nueva tras un pequeño delay
    solutionTextEl.textContent = solucionActual;
    setTimeout(() => generarNuevoEjercicio(), 900);
  }
}

function normalizar(texto) {
  // Para ecuaciones permitimos "x=5" o "5" si la solución es "x = 5"
  const t = texto.replace(/\s+/g, "").toLowerCase();
  if (solucionActual && solucionActual.toLowerCase().startsWith("x=")) {
    if (t.startsWith("x=")) return t;
    // Si usuario pone solo "5" aceptamos si la solución es "x = 5"
    return `x=${t}`;
  }
  return t;
}

function limpiarAnimaciones() {
  operationBoxEl.classList.remove("flash-correct", "flash-incorrect");
}

// Mostrar solución (rompe racha, ya gestionado en el botón)
function mostrarSolucion() {
  solutionTextEl.textContent = solucionActual ?? "---";
}

// ========================= ESTADÍSTICAS & HISTORIAL =========================
function registrarResultado(correcto, timeSec) {
  // Estadística por tipo (guardamos incluso si mostró solución)
  const key = tipoActual ?? "mixto";
  if (!statsPersist[key]) statsPersist[key] = { solved: 0, totalTime: 0, bestStreak: 0 };

  statsPersist[key].solved += 1;
  statsPersist[key].totalTime += timeSec;
  statsPersist[key].bestStreak = Math.max(statsPersist[key].bestStreak, rachaActual);
  saveStatsPersist();

  // Historial (capamos a 300 últimas entradas)
  historyPersist.push({
    date: new Date().toISOString(),
    tipo: key,
    correcto,
    timeSec
  });
  if (historyPersist.length > 300) historyPersist.shift();
  saveHistoryPersist();

  actualizarStatsUI();

  // Si estamos en examen, guardamos en el estado del examen
  if (examenEstado) {
    examenEstado.ejercicios.push({ tipo: key, correcto, timeSec });
    if (correcto) examenEstado.correctos += 1;
  }
}

function actualizarStatsUI() {
  const key = tipoActual ?? "mixto";
  const st = statsPersist[key] || { solved: 0, totalTime: 0, bestStreak: 0 };

  statSolvedEl.textContent = String(st.solved);
  const avg = st.solved > 0 ? st.totalTime / st.solved : 0;
  statAvgEl.textContent = st.solved > 0 ? formatSeconds(avg) : "—";
  statStreakEl.textContent = String(rachaActual);
}

function formatSeconds(secFloat) {
  const sec = Math.round(secFloat);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2,"0")}s`;
}

// ========================= MODO EXAMEN =========================
function iniciarExamen(tipo) {
  // Tipo "mixto" (varía en cada ejercicio) o un tipo concreto
  examenConfig.tipo = tipo;
  examenEstado = {
    idx: 0,
    correctos: 0,
    start: Date.now(),
    ejercicios: []
  };

  // Si tipo es mixto, elegimos el primero random
  tipoActual = tipo === "mixto" ? tipoAleatorio() : tipo;

  const nombre = tipo === "mixto" ? "Mixto" : (nombresOperacion[tipo] || "Ejercicios");
  exerciseTitleEl.textContent = `Examen: ${nombre}`;
  exerciseTypeLabelEl.textContent = `Ejercicio 1 de ${examenConfig.total}`;
  rachaActual = 0;

  // Genera primer ejercicio
  const { texto, solucion } = generarOperacion(elegirTipoParaExamen());
  operationTextEl.textContent = texto;
  solucionActual = solucion;
  solutionTextEl.textContent = "---";
  feedbackEl.textContent = "";
  limpiarAnimaciones();
  answerInput.value = "";
  answerInput.classList.remove("input-correct", "input-incorrect");

  reiniciarTemporizador();
  cambiarPantalla("ejercicio");
  actualizarIndicadorModo();
  exerciseCounterEl.textContent = `Ejercicios realizados: 0`;
}

function avanzarExamen() {
  // Siguiente
  examenEstado.idx += 1;
  if (examenEstado.idx >= examenConfig.total) {
    // Finalizar
    finalizarExamen();
    return;
  }

  answerInput.value = "";
  answerInput.classList.remove("input-correct", "input-incorrect");
  feedbackEl.textContent = "";
  limpiarAnimaciones();
  solutionTextEl.textContent = "---";

  // Elegir tipo si es mixto
  tipoActual = examenConfig.tipo === "mixto" ? tipoAleatorio() : examenConfig.tipo;

  const { texto, solucion } = generarOperacion(elegirTipoParaExamen());
  operationTextEl.textContent = texto;
  solucionActual = solucion;

  exerciseTypeLabelEl.textContent = `Ejercicio ${examenEstado.idx + 1} de ${examenConfig.total}`;
  reiniciarTemporizador();
}

function finalizarExamen() {
  detenerTemporizador();
  const totalTiempo = Math.round((Date.now() - examenEstado.start) / 1000);
  const puntuacion = examenEstado.correctos;

  // Guardar en leaderboard por tipo (o mixto)
  const key = examenConfig.tipo;
  if (!examBestPersist[key]) examBestPersist[key] = [];
  examBestPersist[key].push({ timeSec: totalTiempo, score: puntuacion, dateISO: new Date().toISOString() });
  // Ordena por tiempo y puntuación (mejor: menos tiempo y mayor score), y limita a top 10
  examBestPersist[key].sort((a, b) => (a.timeSec - b.timeSec) || (b.score - a.score));
  examBestPersist[key] = examBestPersist[key].slice(0, 10);
  saveExamBest();

  // Render modal
  examSummary.textContent = `Has acertado ${puntuacion} de ${examenConfig.total} en ${formatSeconds(totalTiempo)}.`;
  examBreakdownBody.innerHTML = examenEstado.ejercicios.map((e, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${nombresOperacion[e.tipo] ?? e.tipo}</td>
      <td>${e.correcto ? "✅" : "❌"}</td>
      <td>${formatSeconds(e.timeSec)}</td>
    </tr>
  `).join("");

  mostrarModalExamen();
  examenEstado = null;
}

function finalizarExamenCancelado() {
  examenEstado = null;
}

function mostrarModalExamen() {
  examModal.classList.add("show");
  examModal.setAttribute("aria-hidden", "false");
}
function ocultarModalExamen() {
  examModal.classList.remove("show");
  examModal.setAttribute("aria-hidden", "true");
}

// En examen, si es mixto, elegimos tipo para cada ejercicio
function elegirTipoParaExamen() {
  if (examenConfig.tipo !== "mixto") return examenConfig.tipo;
  return tipoActual = tipoAleatorio();
}

function tipoAleatorio() {
  const keys = ["suma","resta","multiplicacion","division","potencia","ecuacion"];
  return keys[Math.floor(Math.random() * keys.length)];
}

// ========================= LEADERBOARD (MEJORES TIEMPOS) =========================
function renderLeaderboard() {
  const key = leaderboardTypeSelect.value || "mixto";
  const filas = (examBestPersist[key] || []).map((r, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>${formatSeconds(r.timeSec)}</td>
      <td>${new Date(r.dateISO).toLocaleString()}</td>
      <td>${r.score}/10</td>
    </tr>
  `).join("");
  leaderboardTableBody.innerHTML = filas || `<tr><td colspan="4">Aún no hay registros. ¡Haz tu primer examen!</td></tr>`;
}

// ========================= PERSISTENCIA =========================
function loadStatsPersist() {
  try { return JSON.parse(localStorage.getItem(LS_STATS)) || {}; }
  catch { return {}; }
}
function saveStatsPersist() {
  localStorage.setItem(LS_STATS, JSON.stringify(statsPersist));
}

function loadHistoryPersist() {
  try { return JSON.parse(localStorage.getItem(LS_HISTORY)) || []; }
  catch { return []; }
}
function saveHistoryPersist() {
  localStorage.setItem(LS_HISTORY, JSON.stringify(historyPersist));
}

function loadExamBest() {
  try { return JSON.parse(localStorage.getItem(LS_EXAM_BEST)) || {}; }
  catch { return {}; }
}
function saveExamBest() {
  localStorage.setItem(LS_EXAM_BEST, JSON.stringify(examBestPersist));
}

// ========================= UTILIDADES =========================
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
