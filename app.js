const DURATIONS = { work: 25 * 60, short: 5 * 60, long: 15 * 60 };
const STORAGE_KEY = "pomodoro-tracker-state";

const timeDisplay = document.getElementById("timeDisplay");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const modeTabs = document.querySelectorAll(".mode-tab");
const currentTaskLabel = document.getElementById("currentTaskLabel");
const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskList = document.getElementById("taskList");
const statToday = document.getElementById("statToday");
const statMinutes = document.getElementById("statMinutes");
const statStreak = document.getElementById("statStreak");

function playDing() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  [880, 1320].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.connect(gain).connect(ctx.destination);
    const start = ctx.currentTime + i * 0.15;
    gain.gain.setValueAtTime(0.2, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const fallback = {
    tasks: [],
    selectedTaskId: null,
    date: todayKey(),
    sessionsToday: 0,
    minutesToday: 0,
    streak: 0,
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed.date !== todayKey()) {
      return { ...parsed, date: todayKey(), sessionsToday: 0, minutesToday: 0, streak: 0 };
    }
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let mode = "work";
let secondsLeft = DURATIONS[mode];
let timerId = null;
let running = false;

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

function renderTimer() {
  timeDisplay.textContent = formatTime(secondsLeft);
  document.title = `${formatTime(secondsLeft)} · 포모도로`;
}

function renderStats() {
  statToday.textContent = state.sessionsToday;
  statMinutes.textContent = state.minutesToday;
  statStreak.textContent = state.streak;
}

function renderCurrentTaskLabel() {
  const task = state.tasks.find((t) => t.id === state.selectedTaskId);
  currentTaskLabel.textContent = task ? `현재 집중: ${task.text}` : "선택된 할 일 없음";
}

function renderTasks() {
  taskList.innerHTML = "";
  if (state.tasks.length === 0) {
    const hint = document.createElement("li");
    hint.className = "empty-hint";
    hint.textContent = "할 일을 추가하고 클릭해서 선택하세요";
    taskList.appendChild(hint);
    return;
  }
  state.tasks.forEach((task) => {
    const li = document.createElement("li");
    li.className = "task-item" + (task.done ? " done" : "") + (task.id === state.selectedTaskId ? " selected" : "");
    li.dataset.id = task.id;

    const check = document.createElement("div");
    check.className = "task-check";
    check.addEventListener("click", (e) => {
      e.stopPropagation();
      task.done = !task.done;
      saveState();
      renderTasks();
    });

    const text = document.createElement("span");
    text.className = "task-text";
    text.textContent = task.text;

    const pomos = document.createElement("span");
    pomos.className = "task-pomos";
    pomos.textContent = task.pomodoros > 0 ? `🍅 ${task.pomodoros}` : "";

    const del = document.createElement("button");
    del.className = "task-delete";
    del.textContent = "✕";
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      state.tasks = state.tasks.filter((t) => t.id !== task.id);
      if (state.selectedTaskId === task.id) state.selectedTaskId = null;
      saveState();
      renderTasks();
      renderCurrentTaskLabel();
    });

    li.addEventListener("click", () => {
      state.selectedTaskId = state.selectedTaskId === task.id ? null : task.id;
      saveState();
      renderTasks();
      renderCurrentTaskLabel();
    });

    li.append(check, text, pomos, del);
    taskList.appendChild(li);
  });
}

taskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = taskInput.value.trim();
  if (!text) return;
  state.tasks.push({ id: Date.now().toString(), text, done: false, pomodoros: 0 });
  taskInput.value = "";
  saveState();
  renderTasks();
});

function setMode(newMode, { resetTimer = true } = {}) {
  mode = newMode;
  modeTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.mode === newMode));
  document.body.className = newMode === "work" ? "" : `mode-${newMode}`;
  if (resetTimer) {
    pauseTimer();
    secondsLeft = DURATIONS[newMode];
    renderTimer();
  }
}

modeTabs.forEach((tab) => {
  tab.addEventListener("click", () => setMode(tab.dataset.mode));
});

function tick() {
  secondsLeft -= 1;
  renderTimer();
  if (secondsLeft <= 0) {
    completeSession();
  }
}

function startTimer() {
  if (running) return;
  running = true;
  startBtn.textContent = "일시정지";
  startBtn.classList.add("running");
  timerId = setInterval(tick, 1000);
}

function pauseTimer() {
  running = false;
  startBtn.textContent = "시작";
  startBtn.classList.remove("running");
  clearInterval(timerId);
}

startBtn.addEventListener("click", () => {
  if (running) {
    pauseTimer();
  } else {
    startTimer();
  }
});

resetBtn.addEventListener("click", () => {
  pauseTimer();
  secondsLeft = DURATIONS[mode];
  renderTimer();
  if (mode === "work") {
    state.streak = 0;
    saveState();
    renderStats();
  }
});

function completeSession() {
  pauseTimer();
  secondsLeft = 0;
  renderTimer();
  playDing();

  if (mode === "work") {
    state.sessionsToday += 1;
    state.minutesToday += 25;
    state.streak += 1;
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (task) task.pomodoros += 1;
    saveState();
    renderStats();
    renderTasks();
    const nextMode = state.streak % 4 === 0 ? "long" : "short";
    setMode(nextMode);
  } else {
    setMode("work");
  }
}

// init
setMode("work");
renderTimer();
renderStats();
renderTasks();
renderCurrentTaskLabel();
