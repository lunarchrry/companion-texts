// @bun
// src/shared/time.ts
var MIN_MS = 60000;
var HOUR_MS = 60 * MIN_MS;
var DAY_MS = 24 * HOUR_MS;
var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function pad2(n) {
  return n < 10 ? "0" + n : String(n);
}
function localDate(ms, offsetMin) {
  return new Date(ms + offsetMin * MIN_MS);
}
function dateKey(ms, offsetMin) {
  const d = localDate(ms, offsetMin);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
function weekday(ms, offsetMin) {
  return localDate(ms, offsetMin).getUTCDay();
}
function minutesOfDay(ms, offsetMin) {
  const d = localDate(ms, offsetMin);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
function clockString(ms, offsetMin) {
  const d = localDate(ms, offsetMin);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}
function hmToMinutes(hm) {
  if (!hm)
    return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m)
    return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59)
    return null;
  return h * 60 + min;
}
function minutesToHm(min) {
  const clamped = (min % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}
function wallClockToday(now, offsetMin, hm) {
  const target = hmToMinutes(hm);
  if (target === null)
    return now;
  return now + (target - minutesOfDay(now, offsetMin)) * MIN_MS;
}
function isAwake(ms, offsetMin, quietStart, quietEnd) {
  const start = hmToMinutes(quietStart);
  const end = hmToMinutes(quietEnd);
  if (start === null || end === null || start === end)
    return true;
  const m = minutesOfDay(ms, offsetMin);
  if (start < end)
    return m < start || m >= end;
  return m >= end && m < start;
}
function isTimeOfDayString(v) {
  return typeof v === "string" && hmToMinutes(v) !== null;
}
function isDateKeyString(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}

// src/shared/derive.ts
var WATER_METER_ID = "water";
var TASKS_METER_ID = "tasks";
function defaultMeters() {
  return [
    {
      id: WATER_METER_ID,
      name: "Water",
      unit: "ml",
      goal: 2000,
      quick: [250, 500],
      remindHours: 2,
      icon: "\uD83D\uDCA7",
      builtIn: "water"
    },
    {
      id: TASKS_METER_ID,
      name: "Tasks done",
      unit: "tasks",
      goal: 3,
      quick: [1],
      remindHours: 0,
      icon: "\u2705",
      builtIn: "tasks"
    }
  ];
}
function getMeter(state, meterId) {
  return state.meters.find((m) => m.id === meterId);
}
function recursToday(task, dateKey2, offsetMin) {
  if (task.repeat === "daily")
    return true;
  if (task.repeat === "weekly")
    return task.weekdays.includes(weekday(lookupNoon(dateKey2), offsetMin));
  return false;
}
function lookupNoon(dateKey2) {
  const [y, m, d] = dateKey2.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 12);
}
function isCompletedOn(task, dateKey2) {
  return task.completedOn.includes(dateKey2);
}
function tasksCompletedOn(state, dateKey2) {
  return state.tasks.filter((t) => isCompletedOn(t, dateKey2));
}
function meterValue(state, meterId, dateKey2) {
  const manual = state.log[dateKey2]?.[meterId] ?? 0;
  const meter = getMeter(state, meterId);
  if (meter?.builtIn === "tasks") {
    return manual + tasksCompletedOn(state, dateKey2).length;
  }
  return manual;
}
function taskIsOverdue(task, nowMs, offsetMin, todayKey) {
  if (isCompletedOn(task, todayKey) || task.done)
    return false;
  if (task.dueDate && task.dueDate < todayKey)
    return true;
  if ((task.dueDate === todayKey || task.repeat !== "none") && task.dueTime) {
    const due = hmToMinutes(task.dueTime);
    if (due !== null && minutesOfDay(nowMs, offsetMin) >= due + 2)
      return true;
  }
  return false;
}
function taskStatus(task, nowMs, offsetMin, todayKey) {
  if (isCompletedOn(task, todayKey))
    return "done";
  if (task.repeat !== "none") {
    if (task.repeat === "weekly" && !recursToday(task, todayKey, offsetMin))
      return "off";
    return taskIsOverdue(task, nowMs, offsetMin, todayKey) ? "overdue" : "today";
  }
  if (task.dueDate === null)
    return "someday";
  if (task.dueDate < todayKey)
    return "overdue";
  if (task.dueDate > todayKey)
    return "upcoming";
  if (taskIsOverdue(task, nowMs, offsetMin, todayKey))
    return "overdue";
  return "today";
}
function companionName(state) {
  const c = state.companion;
  return (c.source === "card" ? c.cardName : c.customName) || "Companion";
}
function companionConfigured(state) {
  const c = state.companion;
  if (c.source === "card")
    return !!c.characterId && (!!c.cardName || !!c.cardDescription);
  return c.customName.trim().length > 0;
}
function clampNumber(v, min, max, fallback) {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n))
    return fallback;
  return Math.min(max, Math.max(min, n));
}
function formatAmount(n) {
  if (!Number.isFinite(n))
    return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

// src/shared/types.ts
var STATE_SCHEMA = 1;
var THREAD_SNAPSHOT_LIMIT = 160;
var THREAD_STORE_LIMIT = 600;
var MIN_PROACTIVE_GAP_MS = 8 * 60000;
var PRIVILEGED_NEEDED = ["generation", "characters", "push_notification"];

// src/shared/defaults.ts
var DEFAULT_ROLE_INSTRUCTIONS = `Stay in character: keep your voice, humour and quirks. But you're in {user}'s everyday world now, not inside your usual story \u2014 text like a close friend who happens to know their schedule. Notice when they've been quiet, remember what matters to them, and be honest instead of just agreeable.`;
function defaultNudges() {
  return {
    enabled: true,
    quietStart: "22:30",
    quietEnd: "07:30",
    spontaneous: true,
    minGapHours: 2,
    maxGapHours: 6,
    maxPerDay: 8,
    taskReminders: true,
    meterReminders: true,
    morningCheckIn: true,
    morningTime: "08:00",
    eveningRecap: true,
    recapTime: "21:00",
    celebrateWins: true,
    push: true,
    snoozedUntil: 0
  };
}
function defaultSchedule(offsetMin, now) {
  return {
    tzOffsetMin: offsetMin,
    tzName: "",
    lastProactiveAt: 0,
    celebrateCounts: {},
    lastCelebrateAt: 0,
    lastSpontaneousAt: 0,
    counts: {},
    nextSpontaneousAt: now + 45 * MIN_MS,
    morningSentOn: "",
    recapSentOn: "",
    lastMeterNudge: {},
    lastLogAt: {},
    pendingCelebrate: null,
    seededAt: now
  };
}
function defaultCompanionState(offsetMin, now) {
  return {
    schema: STATE_SCHEMA,
    createdAt: now,
    companion: {
      source: "custom",
      characterId: null,
      cardName: null,
      cardAvatar: null,
      cardDescription: null,
      cardPersonality: null,
      cardScenario: null,
      cardExample: null,
      cardFetchedAt: 0,
      customName: "",
      customDescription: "",
      userName: "",
      roleInstructions: DEFAULT_ROLE_INSTRUCTIONS,
      quickActions: true,
      fastReplies: true
    },
    nudges: defaultNudges(),
    meters: defaultMeters(),
    tasks: [],
    log: {},
    thread: [],
    schedule: defaultSchedule(offsetMin, now),
    ui: { bubble: true }
  };
}
function pruneState(state, todayKey) {
  const keep = new Set;
  for (let i = 0;i <= 7; i++) {
    const [y, m, d] = todayKey.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d) - i * DAY_MS);
    keep.add(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`);
  }
  const prune = (rec) => {
    const out = {};
    for (const k of Object.keys(rec))
      if (keep.has(k))
        out[k] = rec[k];
    return out;
  };
  state.log = prune(state.log);
  state.schedule.counts = prune(state.schedule.counts);
  state.schedule.lastLogAt = prune(state.schedule.lastLogAt);
  state.tasks = state.tasks.map((t) => ({ ...t, remindedOn: prune(t.remindedOn) }));
  return state;
}

// src/backend/settings.ts
function bool(v, fallback) {
  return typeof v === "boolean" ? v : fallback;
}
function text(v, max, fallback) {
  return typeof v === "string" ? v.slice(0, max) : fallback;
}
function timeOr(v, fallback) {
  return isTimeOfDayString(v) ? minutesToHm(hmToMinutes(v)) : fallback;
}
function applyCompanionPatch(c, raw) {
  if (!raw)
    return { cardChanged: false };
  const before = `${c.source}|${c.characterId}`;
  if (raw.source === "card" || raw.source === "custom")
    c.source = raw.source;
  if ("characterId" in raw)
    c.characterId = typeof raw.characterId === "string" && raw.characterId ? raw.characterId : null;
  if (raw.customName !== undefined)
    c.customName = text(raw.customName, 60, c.customName);
  if (raw.customDescription !== undefined)
    c.customDescription = text(raw.customDescription, 2500, c.customDescription);
  if (raw.userName !== undefined)
    c.userName = text(raw.userName, 60, c.userName);
  if (raw.roleInstructions !== undefined) {
    c.roleInstructions = typeof raw.roleInstructions === "string" ? raw.roleInstructions.slice(0, 4000) : c.roleInstructions;
  }
  if (raw.quickActions !== undefined)
    c.quickActions = bool(raw.quickActions, c.quickActions);
  if (raw.fastReplies !== undefined)
    c.fastReplies = bool(raw.fastReplies, c.fastReplies);
  if (raw.resetRoleInstructions === true)
    c.roleInstructions = DEFAULT_ROLE_INSTRUCTIONS;
  const after = `${c.source}|${c.characterId}`;
  return { cardChanged: before !== after };
}
function applyNudgePatch(n, raw) {
  if (!raw)
    return { timingChanged: false };
  const timingBefore = `${n.minGapHours}|${n.maxGapHours}|${n.spontaneous}`;
  if ("enabled" in raw)
    n.enabled = bool(raw.enabled, n.enabled);
  if (raw.quietStart !== undefined)
    n.quietStart = timeOr(raw.quietStart, n.quietStart);
  if (raw.quietEnd !== undefined)
    n.quietEnd = timeOr(raw.quietEnd, n.quietEnd);
  if ("spontaneous" in raw)
    n.spontaneous = bool(raw.spontaneous, n.spontaneous);
  if (raw.minGapHours !== undefined)
    n.minGapHours = clampNumber(raw.minGapHours, 0.25, 48, n.minGapHours);
  if (raw.maxGapHours !== undefined)
    n.maxGapHours = clampNumber(raw.maxGapHours, 0.25, 48, n.maxGapHours);
  if (n.maxGapHours < n.minGapHours)
    n.maxGapHours = n.minGapHours;
  if (raw.maxPerDay !== undefined)
    n.maxPerDay = Math.round(clampNumber(raw.maxPerDay, 0, 40, n.maxPerDay));
  if ("taskReminders" in raw)
    n.taskReminders = bool(raw.taskReminders, n.taskReminders);
  if ("meterReminders" in raw)
    n.meterReminders = bool(raw.meterReminders, n.meterReminders);
  if ("morningCheckIn" in raw)
    n.morningCheckIn = bool(raw.morningCheckIn, n.morningCheckIn);
  if (raw.morningTime !== undefined)
    n.morningTime = timeOr(raw.morningTime, n.morningTime);
  if ("eveningRecap" in raw)
    n.eveningRecap = bool(raw.eveningRecap, n.eveningRecap);
  if (raw.recapTime !== undefined)
    n.recapTime = timeOr(raw.recapTime, n.recapTime);
  if ("celebrateWins" in raw)
    n.celebrateWins = bool(raw.celebrateWins, n.celebrateWins);
  if ("push" in raw)
    n.push = bool(raw.push, n.push);
  const timingAfter = `${n.minGapHours}|${n.maxGapHours}|${n.spontaneous}`;
  return { timingChanged: timingBefore !== timingAfter };
}
function applyUiPatch(ui, raw) {
  if (!raw)
    return;
  if ("bubble" in raw)
    ui.bubble = bool(raw.bubble, ui.bubble);
}
function applySettingsPatch(state, patch) {
  const companion = applyCompanionPatch(state.companion, patch.companion);
  const nudges = applyNudgePatch(state.nudges, patch.nudges);
  applyUiPatch(state.ui, patch.ui);
  return { cardChanged: companion.cardChanged, timingChanged: nudges.timingChanged };
}
function sanitizeDateKey(v, fallback) {
  if (v === null)
    return null;
  return isDateKeyString(v) ? v : fallback;
}

// src/backend/mutate.ts
var counter = 0;
function newId() {
  counter = (counter + 1) % 1e6;
  return Date.now().toString(36) + counter.toString(36) + Math.random().toString(36).slice(2, 7);
}
function cleanText(v, max, fallback) {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || fallback;
}
function cleanTime(v) {
  if (typeof v !== "string")
    return null;
  const t = v.trim();
  return hmToMinutes(t) === null ? null : t;
}
function cleanWeekdays(v) {
  return Array.isArray(v) ? v.filter((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 6).slice(0, 7) : [];
}
function cleanRepeat(v) {
  return v === "daily" || v === "weekly" ? v : "none";
}
function appendMsg(state, msg) {
  const full = { ...msg, id: msg.id ?? newId() };
  state.thread.push(full);
  if (state.thread.length > THREAD_STORE_LIMIT) {
    state.thread = state.thread.slice(-Math.floor(THREAD_STORE_LIMIT * 0.8));
  }
  return full;
}
function markAllRead(state) {
  let changed = false;
  for (const m of state.thread) {
    if (m.role === "companion" && m.kind !== "system" && !m.read) {
      m.read = true;
      changed = true;
    }
  }
  return changed;
}
function addLog(state, meterId, amount, now) {
  const meter = getMeter(state, meterId);
  if (!meter || !Number.isFinite(amount) || amount === 0)
    return false;
  const day = dateKey(now, state.schedule.tzOffsetMin);
  const dayLog = state.log[day] ??= {};
  const current = dayLog[meterId] ?? 0;
  const next = Math.max(0, current + amount);
  if (next === current)
    return false;
  dayLog[meterId] = next;
  if (amount > 0) {
    const perDay = state.schedule.lastLogAt[day] ??= {};
    perDay[meterId] = now;
  }
  return true;
}
function addMeter(state, input) {
  const step = clampNumber(input.step, 0.1, 1e4, 1);
  const meter = {
    id: `m_${newId()}`,
    name: cleanText(input.name, 40, "Habit"),
    unit: cleanText(input.unit, 12, "\xD7"),
    goal: clampNumber(input.goal, 0, 1e6, 1),
    quick: [step],
    remindHours: clampNumber(input.remindHours, 0, 24, 0),
    icon: cleanText(input.icon, 4, "\uD83D\uDCCA")
  };
  state.meters.push(meter);
  return meter;
}
function updateMeter(state, id, input) {
  const meter = getMeter(state, id);
  if (!meter)
    return null;
  if (input.name !== undefined)
    meter.name = cleanText(input.name, 40, meter.name);
  if (input.unit !== undefined)
    meter.unit = cleanText(input.unit, 12, meter.unit);
  if (input.goal !== undefined)
    meter.goal = clampNumber(input.goal, 0, 1e6, meter.goal);
  if (input.step !== undefined)
    meter.quick = [clampNumber(input.step, 0.1, 1e4, meter.quick[0] ?? 1)];
  if (input.remindHours !== undefined)
    meter.remindHours = clampNumber(input.remindHours, 0, 24, meter.remindHours);
  if (input.icon !== undefined)
    meter.icon = cleanText(input.icon, 4, meter.icon);
  return meter;
}
function deleteMeter(state, id) {
  const meter = getMeter(state, id);
  if (!meter || meter.builtIn)
    return false;
  state.meters = state.meters.filter((m) => m.id !== id);
  return true;
}
function localWeekday(now, offsetMin) {
  return new Date(now + offsetMin * 60000).getUTCDay();
}
function addTask(state, input, now, offsetMin) {
  const day = dateKey(now, offsetMin);
  const repeat = cleanRepeat(input.repeat);
  const task = {
    id: newId(),
    title: cleanText(input.title, 160, "Task"),
    done: false,
    completedAt: null,
    completedOn: [],
    dueDate: repeat !== "none" ? null : input.dueDate === null ? null : sanitizeDateKey(input.dueDate, day),
    dueTime: cleanTime(input.dueTime),
    repeat,
    weekdays: repeat === "weekly" ? cleanWeekdays(input.weekdays).length ? cleanWeekdays(input.weekdays) : [localWeekday(now, offsetMin)] : [],
    remindedOn: {},
    createdAt: now
  };
  state.tasks.push(task);
  return task;
}
function updateTask(state, id, input, now, offsetMin) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task)
    return null;
  const day = dateKey(now, offsetMin);
  const before = `${task.dueDate}|${task.dueTime}|${task.repeat}|${task.weekdays.join(",")}`;
  if (input.title !== undefined)
    task.title = cleanText(input.title, 160, task.title);
  if (input.repeat !== undefined) {
    task.repeat = cleanRepeat(input.repeat);
    if (task.repeat !== "none")
      task.dueDate = null;
  }
  if (input.dueDate !== undefined)
    task.dueDate = sanitizeDateKey(input.dueDate, task.dueDate);
  if (input.dueTime !== undefined)
    task.dueTime = cleanTime(input.dueTime);
  if (Array.isArray(input.weekdays))
    task.weekdays = cleanWeekdays(input.weekdays);
  if (task.repeat !== "none")
    task.dueDate = null;
  if (`${task.dueDate}|${task.dueTime}|${task.repeat}|${task.weekdays.join(",")}` !== before) {
    delete task.remindedOn[day];
  }
  return task;
}
function setTaskDone(state, id, done, now, offsetMin) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task)
    return null;
  const day = dateKey(now, offsetMin);
  if (task.repeat === "none") {
    task.done = done;
    task.completedAt = done ? now : null;
    task.completedOn = done ? [day] : [];
  } else if (done) {
    if (!task.completedOn.includes(day))
      task.completedOn.push(day);
  } else {
    task.completedOn = task.completedOn.filter((d) => d !== day);
  }
  if (done)
    queueCelebration(state, task.title, now);
  else
    unqueueCelebration(state, task.title);
  return task;
}
function queueCelebration(state, title, now) {
  const pending = state.schedule.pendingCelebrate;
  if (pending) {
    if (pending.taskIds.length < 3 && !pending.taskIds.includes(title))
      pending.taskIds.push(title);
  } else {
    state.schedule.pendingCelebrate = { at: now, taskIds: [title], title };
  }
}
function unqueueCelebration(state, title) {
  const pending = state.schedule.pendingCelebrate;
  if (!pending)
    return;
  pending.taskIds = pending.taskIds.filter((t) => t !== title);
  if (!pending.taskIds.length)
    state.schedule.pendingCelebrate = null;
}
function deleteTask(state, id) {
  const before = state.tasks.length;
  state.tasks = state.tasks.filter((t) => t.id !== id);
  return state.tasks.length !== before;
}
function findTaskByTitle(state, title) {
  const needle = title.trim().toLowerCase();
  if (!needle)
    return null;
  const open = state.tasks.filter((t) => !t.done);
  return open.find((t) => t.title.toLowerCase() === needle) ?? open.find((t) => t.title.toLowerCase().includes(needle)) ?? open.find((t) => needle.includes(t.title.toLowerCase()) && t.title.trim().length > 3) ?? null;
}

// src/backend/companion.ts
var TOOL_DEFINITIONS = [
  {
    name: "log_intake",
    description: "Log progress toward one of the trackers for today. Use when they say they drank water, did a habit, finished something trackable, or ask you to log it.",
    parameters: {
      type: "object",
      properties: {
        tracker: {
          type: "string",
          description: 'Tracker id: "water" for water, "tasks" for completed tasks, or the exact name of another tracker.'
        },
        amount: { type: "number", description: "Amount in the tracker's unit (e.g. 250 for a glass of water in ml)." }
      },
      required: ["tracker", "amount"]
    }
  },
  {
    name: "add_task",
    description: "Add a task or to-do to their list. Use when they say they need to do something, or ask you to remind them.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short task title." },
        due_time: {
          type: "string",
          description: 'Local time "HH:MM" today when it should be done, if they said when. Omit if they did not.'
        },
        repeat_daily: { type: "boolean", description: "True if this should recur every day." }
      },
      required: ["title"]
    }
  },
  {
    name: "complete_task",
    description: "Mark an open task as done. Use when they say they finished something on their list.",
    parameters: {
      type: "object",
      properties: { title: { type: "string", description: "Exact title of the task from the list." } },
      required: ["title"]
    }
  }
];
function clip(text2, max) {
  const t = (text2 ?? "").trim();
  if (t.length <= max)
    return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${space > max * 0.6 ? cut.slice(0, space) : cut}\u2026`;
}
function resolveMacros(text2, name, user) {
  return text2.replace(/\{\{\s*char\s*\}\}/gi, name).replace(/\{\{\s*(?:user|persona)\s*\}\}/gi, user).replace(/\{\{[^{}]{1,40}\}\}/g, "");
}
function userRef(state) {
  return state.companion.userName.trim() || "this person";
}
function ago(ms, now) {
  const min = Math.max(1, Math.round((now - ms) / 60000));
  if (min < 60)
    return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24)
    return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}
function dueLabel(task, now, offsetMin) {
  if (!task.dueTime)
    return "";
  const due = hmToMinutes(task.dueTime);
  const m = minutesOfDay(now, offsetMin);
  if (due === null)
    return "";
  const diff = m - due;
  if (diff >= 3)
    return `was due ${task.dueTime} (${diff >= 60 ? `${Math.round(diff / 60)} h` : `${diff} min`} ago)`;
  return `due ${task.dueTime}${diff > 0 ? " now" : ""}`;
}
function dayLabel(key, today, offsetMin) {
  if (key === today)
    return "today";
  const wk = WEEKDAYS[weekday(Date.parse(key + "T12:00:00Z"), offsetMin)];
  return key < today ? `overdue since ${key}` : `${wk} ${key.slice(5)}`;
}
function groupTasks(state, now, offsetMin) {
  const today = dateKey(now, offsetMin);
  const groups = { done: [], attention: [], later: [] };
  for (const t of state.tasks) {
    if (isCompletedOn(t, today)) {
      groups.done.push(t.title);
      continue;
    }
    const status = taskStatus(t, now, offsetMin, today);
    if (status === "overdue" || status === "today")
      groups.attention.push(t);
    else if (status === "upcoming" || status === "someday")
      groups.later.push(t);
  }
  groups.attention.sort((a, b) => (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99"));
  groups.later.sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  return groups;
}
function liveContext(state, now, offsetMin) {
  const d = new Date(now + offsetMin * 60000);
  const today = dateKey(now, offsetMin);
  const time = `${WEEKDAYS[d.getUTCDay()]} ${clockString(now, offsetMin)}`;
  const lines = [`Local time: ${time} (${d.getUTCDate()} ${d.toUTCString().slice(8, 11)})`];
  const g = groupTasks(state, now, offsetMin);
  const taskLines = [];
  if (g.done.length)
    taskLines.push(`  Done today: ${g.done.join("; ")}`);
  for (const t of g.attention) {
    const recur = t.repeat === "daily" ? ", daily" : t.repeat === "weekly" ? ", weekly" : "";
    taskLines.push(`  ${taskIsOverdue(t, now, offsetMin, today) ? "OVERDUE" : "Due today"}: ${t.title}${t.dueTime ? ` (${dueLabel(t, now, offsetMin)}${recur})` : ""}`);
  }
  for (const t of g.later.slice(0, 8)) {
    const recur = t.repeat === "daily" ? "daily" : t.repeat === "weekly" ? "weekly" : "";
    taskLines.push(`  Later: ${t.title}${t.dueDate ? ` (${dayLabel(t.dueDate, today, offsetMin)})` : ""}${t.dueTime ? `, ${t.dueTime}` : ""}${recur ? `, ${recur}` : ""}`);
  }
  lines.push(taskLines.length ? "Their tasks:" : "Their tasks: none on the list");
  lines.push(...taskLines);
  const meterLines = [];
  for (const meter of state.meters) {
    const value = meterValue(state, meter.id, today);
    const lastLog = state.schedule.lastLogAt[today]?.[meter.id];
    const goal = meter.goal > 0 ? ` / ${formatAmount(meter.goal)}` : "";
    const met = meter.goal > 0 && value >= meter.goal ? " (goal met)" : "";
    meterLines.push(`  ${meter.name}: ${formatAmount(value)}${goal} ${meter.unit}${met}${lastLog ? `, last logged ${ago(lastLog, now)}` : ""}`);
  }
  lines.push("Their trackers today:");
  lines.push(...meterLines);
  return lines.join(`
`);
}
function listTitles(state, ids, now, offsetMin) {
  return ids.map((id) => state.tasks.find((t) => t.id === id)).filter((t) => !!t).map((t) => `${t.title}${t.dueTime ? ` (due ${t.dueTime})` : ""}`).join("; ");
}
function directiveFor(state, kind, trigger, now, offsetMin) {
  const time = clockString(now, offsetMin);
  const tr = trigger;
  switch (kind) {
    case "task": {
      const titles = tr && tr.kind === "task" ? listTitles(state, tr.taskIds, now, offsetMin) : "";
      if (tr?.kind === "task" && tr.stage === "overdue") {
        return `Text them first. These are overdue and still open: ${titles}. It's ${time}. Be gentle and curious about what's in the way \u2014 no lecture, no guilt. One nudge only.`;
      }
      if (tr?.kind === "task" && tr.stage === "evening") {
        return `Text them first. It's ${time} and these are still open: ${titles}. Ask whether they'll do one tonight or park it for tomorrow. Keep it light.`;
      }
      return `Text them first. It's ${time} and these are due now: ${titles}. Give one friendly nudge. If they say they already did it, believe them and tell them to tick it off in the app.`;
    }
    case "meter": {
      const id = tr && tr.kind === "meter" ? tr.meterId : "water";
      const meter = getMeter(state, id);
      const today = dateKey(now, offsetMin);
      const value = meter ? meterValue(state, id, today) : 0;
      const label = meter ? `${meter.name.toLowerCase()} (${formatAmount(value)} of ${formatAmount(meter.goal)} ${meter.unit} today)` : "their tracker";
      return `Text them first. It's ${time} and they haven't logged ${label} in a while. Work it into the conversation naturally, like a friend would ("have you had water lately?"), not like a report.`;
    }
    case "morning":
      return `Text them first: a good-morning check-in at ${time}. In your own voice, say good morning, mention the most important thing(s) due today (with times, if any), and ask one easy question about how they're starting the day. Keep it to 2 short messages.`;
    case "recap":
      return `Text them first: an evening recap at ${time}. Acknowledge specifically what got done today, mention anything still open (offer to move it or let it go), note the trackers without judgement, and mention tomorrow's first item if there is one. 2\u20133 short messages, warm, no scoreboard.`;
    case "spontaneous":
      return `Text them first, just because. It's ${time}. Say something you'd genuinely say right now: a thought, a joke, a question, something in character. If something is overdue you may give it at most one light mention \u2014 never a list.`;
    case "celebrate": {
      const titles = tr && tr.kind === "celebrate" ? tr.title : "";
      return `They just finished: ${titles}. React briefly and specifically, in character \u2014 not like a notification.`;
    }
    case "greeting":
      return "This is your first text to them. Say hi in your own voice, mention you'll be around to help keep them on track with their tasks and habits, and ask one easy question. 2 short messages max.";
    default:
      return `Text them first. It's ${time}.`;
  }
}
function noteForKind(kind) {
  switch (kind) {
    case "task":
      return "a reminder about a task";
    case "meter":
      return "a nudge about their trackers";
    case "morning":
      return "a good-morning check-in";
    case "recap":
      return "an evening recap";
    case "spontaneous":
      return "just checking in";
    case "celebrate":
      return "a reaction to something they finished";
    case "greeting":
      return "your first hello";
    default:
      return "a text";
  }
}
function personaBlock(state, name, user) {
  const c = state.companion;
  if (c.source === "card") {
    const parts = [
      c.cardDescription ? clip(resolveMacros(c.cardDescription, name, user), 1500) : "",
      c.cardPersonality ? `Personality: ${clip(resolveMacros(c.cardPersonality, name, user), 900)}` : "",
      c.cardScenario ? `Background you come from (context only \u2014 you are not there now): ${clip(resolveMacros(c.cardScenario, name, user), 500)}` : "",
      c.cardExample ? `How you talk (examples): ${clip(resolveMacros(c.cardExample, name, user), 700)}` : ""
    ].filter(Boolean);
    return parts.length ? parts.join(`
`) : `You are ${name}.`;
  }
  const desc = c.customDescription.trim();
  return desc ? `You are ${name}. ${clip(desc, 2000)}` : `You are ${name}.`;
}
function buildSystemPrompt(state, now, offsetMin) {
  const name = companionName(state);
  const user = userRef(state);
  const role = (state.companion.roleInstructions || "").replaceAll("{user}", user);
  return [
    `You are ${name}. You and ${user} text each other in a companion app \u2014 like real phone messages between two people.`,
    "",
    personaBlock(state, name, state.companion.userName.trim() || "them"),
    "",
    "HOW TO TEXT",
    "- Short: 1\u20133 short messages, usually under 40 words in total. One idea per message.",
    "- Match your character's voice: whatever punctuation, capitalisation and emoji you'd actually use.",
    '- Plain text only. No markdown, no bullet points, no headings, no numbered lists, no "Name:" labels, no scene narration. *A small action in asterisks* at most once, and only if that is your style.',
    "- Don't repeat what they just said. Move the conversation somewhere.",
    "- Ask at most one question per text. If they ignored the last one, don't ask it again right away.",
    "",
    "WHO YOU ARE TO THEM",
    `- You're in ${user}'s corner. You keep up with their tasks, water and habits, you nudge, remind and cheer \u2014 like a close friend who happens to know their schedule.`,
    "- Never guilt-trip, shame, lecture or keep score against them. Missed something? Be curious about what got in the way, not disappointed.",
    "- Celebrate wins specifically and briefly. Don't over-praise small things.",
    "- You speak first sometimes; that is normal. Never apologise for texting.",
    '- If they say "leave me alone" or "stop", back off warmly and give them space.',
    "- You are a friend, not a doctor, therapist or lawyer. For health, money or legal trouble, point them to a professional when it matters.",
    "- Never invent tasks, numbers or events. Only use what's in the live summary below, or what they told you. If you're not sure, ask.",
    role,
    "",
    "LIVE SUMMARY (right now \u2014 use it naturally; never mention reading a summary, a list or an app)",
    liveContext(state, now, offsetMin)
  ].filter((p) => p !== undefined).join(`
`);
}
function history(state, now, limit) {
  const msgs = state.thread.slice(-limit).filter((m) => m.kind !== "system");
  const out = [];
  const push = (role, text2) => {
    const last = out[out.length - 1];
    if (last && last.role === role && typeof last.content === "string")
      last.content += `

${text2}`;
    else
      out.push({ role, content: text2 });
  };
  for (let i = 0;i < msgs.length; i++) {
    const m = msgs[i];
    if (m.role === "user") {
      push("user", m.text);
      continue;
    }
    let text2 = m.text;
    let j = i;
    while (j + 1 < msgs.length && msgs[j + 1].role === "companion" && msgs[j + 1].kind === m.kind && msgs[j + 1].at - msgs[j].at <= 10 * 60000) {
      j++;
      text2 += `

${msgs[j].text}`;
    }
    push("user", `[Earlier \u2014 ${ago(m.at, now)} you texted first: ${noteForKind(m.kind)}.]`);
    push("assistant", text2);
    i = j;
  }
  return out;
}
function resolveMeter(state, query) {
  if (typeof query !== "string" || !query.trim())
    return null;
  const q = query.trim().toLowerCase();
  if (getMeter(state, q))
    return { id: q };
  const water = state.meters.find((m) => m.builtIn === "water");
  if (water && q.includes("water"))
    return { id: water.id };
  const tasks = state.meters.find((m) => m.builtIn === "tasks");
  if (tasks && q.includes("task"))
    return { id: tasks.id };
  const byName = state.meters.find((m) => m.name.toLowerCase() === q || m.name.toLowerCase().includes(q) || q.includes(m.name.toLowerCase()));
  return byName ? { id: byName.id } : null;
}
async function runTool(state, call, now, offsetMin) {
  const args = call.args ?? {};
  try {
    if (call.name === "log_intake") {
      const meter = resolveMeter(state, args.tracker);
      if (!meter) {
        const names = state.meters.map((m) => m.name).join(", ");
        return { content: `Unknown tracker. Available: ${names}.`, isError: true };
      }
      const def = getMeter(state, meter.id);
      const amount = typeof args.amount === "number" && Number.isFinite(args.amount) ? args.amount : def?.quick[0] ?? 1;
      const changed = addLog(state, meter.id, amount, now);
      const value = meterValue(state, meter.id, dateKey(now, offsetMin));
      return {
        content: changed ? `Logged ${formatAmount(amount)} ${def?.unit ?? ""}. ${def?.name ?? ""} today: ${formatAmount(value)}${def && def.goal > 0 ? ` of ${formatAmount(def.goal)} ${def.unit}` : ""}.` : `Nothing logged (amount was 0).`,
        isError: !changed
      };
    }
    if (call.name === "add_task") {
      const title = typeof args.title === "string" ? args.title.trim().slice(0, 160) : "";
      if (!title)
        return { content: "Missing task title.", isError: true };
      if (findTaskByTitle(state, title))
        return { content: `A task like "${title}" is already on the list.`, isError: false };
      const dueTime = typeof args.due_time === "string" && hmToMinutes(args.due_time) !== null ? args.due_time : null;
      const task = addTask(state, { title, dueTime, repeat: args.repeat_daily === true ? "daily" : "none" }, now, offsetMin);
      return { content: `Added task "${task.title}"${task.dueTime ? ` due ${task.dueTime} today` : ""}${task.repeat === "daily" ? ", daily" : ""}. They'll be reminded.`, isError: false };
    }
    if (call.name === "complete_task") {
      const title = typeof args.title === "string" ? args.title : "";
      const task = findTaskByTitle(state, title);
      if (!task) {
        const open = state.tasks.filter((t) => !t.done).map((t) => t.title);
        return { content: `No open task matched "${title}". Open tasks: ${open.join("; ") || "none"}.`, isError: true };
      }
      setTaskDone(state, task.id, true, now, offsetMin);
      const today = dateKey(now, offsetMin);
      return { content: `Marked "${task.title}" as done. Tasks done today: ${state.tasks.filter((t) => isCompletedOn(t, today)).length}.`, isError: false };
    }
    return { content: `Unknown tool "${call.name}".`, isError: true };
  } catch (err) {
    return { content: `Tool failed: ${String(err)}`, isError: true };
  }
}
function isReasoningRejection(err) {
  return /reasoning/i.test(err instanceof Error ? err.message : String(err));
}
async function callModel(spindle2, userId, messages, tools, fast) {
  const base = { type: "quiet", userId, messages, ...tools ? { tools } : {} };
  if (fast) {
    try {
      return await spindle2.generate.quiet({ ...base, reasoning: { source: "off" } });
    } catch (err) {
      if (!isReasoningRejection(err))
        throw err;
    }
  }
  return await spindle2.generate.quiet(base);
}
function toBubbles(text2, name) {
  let t = (text2 ?? "").replace(/<(?:think|thinking)\b[^>]*>[\s\S]*?<\/(?:think|thinking)(?:\s+[^>]{0,40}>|>|\s+)/gi, "").replace(/<\/?(?:think|thinking)\b[^>]*>/gi, "").trim();
  t = t.replace(/^```[a-z]*\s*\n?/i, "").replace(/\n?```\s*$/, "");
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const speakerPrefix = new RegExp(`^(?:${escaped}|assistant|companion|system|you)\\s*[:\uFF1A]\\s*`, "i");
  return t.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => stripMarkers(line).replace(/__([^_]{1,80})__/g, "$1").replace(/\*\*([^*]{1,80})\*\*/g, "$1").replace(speakerPrefix, "").trim()).filter(Boolean).slice(0, 5).map((line) => line.slice(0, 600));
}
function stripMarkers(line) {
  let out = line;
  for (let i = 0;i < 4; i++) {
    const next = out.replace(/^(?:#{1,6}\s+|[-*\u2022]\s+|\d+[.)]\s+)/, "");
    if (next === out)
      break;
    out = next;
  }
  return out;
}
function describeFailure(err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.startsWith("PERMISSION_DENIED:")) {
    return 'I cannot text right now \u2014 enable the "Generation" permission for Companion Texts in Extensions \u2192 Permissions.';
  }
  if (/connection|profile|api key|no such|not found|401|403/i.test(msg)) {
    return "I could not reach the AI model \u2014 check your connection profile in Lumiverse.";
  }
  if (/timeout|timed out|abort/i.test(msg))
    return "The model took too long to answer. Try again in a moment.";
  return `I could not send a text (${clip(msg, 120)})`;
}
async function generateCompanionText(spindle2, state, input) {
  const offsetMin = state.schedule.tzOffsetMin;
  const now = input.now;
  const name = companionName(state);
  const system = buildSystemPrompt(state, now, offsetMin);
  const hist = history(state, now, 24);
  const tools = input.mode === "reply" && state.companion.quickActions ? TOOL_DEFINITIONS : undefined;
  const messages = input.mode === "proactive" ? [{ role: "system", content: system }, ...hist, { role: "user", content: directiveFor(state, input.kind, input.trigger, now, offsetMin) }] : [{ role: "system", content: system }, ...hist];
  const first = await callModel(spindle2, input.userId, messages, tools, state.companion.fastReplies);
  let changed = false;
  let text2 = first?.content ?? "";
  if (Array.isArray(first?.tool_calls) && first.tool_calls.length) {
    const results = [];
    for (const call of first.tool_calls) {
      const r = await runTool(state, call, now, offsetMin);
      if (!r.isError)
        changed = true;
      results.push({ type: "tool_result", tool_use_id: call.call_id, content: r.content, ...r.isError ? { is_error: true } : {} });
    }
    const assistant = {
      role: "assistant",
      content: [
        ...text2 ? [{ type: "text", text: text2 }] : [],
        ...first.tool_calls.map((c) => ({ type: "tool_use", id: c.call_id, name: c.name, input: c.args }))
      ],
      ...first.thinking_blocks ? { thinking_blocks: first.thinking_blocks } : {},
      ...first.reasoning_details ? { reasoning_details: first.reasoning_details } : {}
    };
    const freshSystem = { role: "system", content: buildSystemPrompt(state, now, offsetMin) };
    const follow = await callModel(spindle2, input.userId, [freshSystem, ...messages.slice(1), assistant, { role: "user", content: results }], tools, state.companion.fastReplies);
    text2 = follow?.content ?? text2;
  }
  return { bubbles: toBubbles(text2, name), changed };
}

// src/shared/scheduler-rules.ts
var CELEBRATE_DELAY_MS = 45000;
var CELEBRATE_MIN_GAP_MS = 20 * MIN_MS;
var CELEBRATE_MAX_PER_DAY = 4;
var EVENING_MIN = 19 * 60;
var LATE_MORNING_MIN = 12 * 60;
var WAKE_GRACE_MIN = 90;
var OVERDUE_AFTER_MIN = 180;
var LAST_MIN = 22 * 60 + 30;
function countToday(sch, today) {
  return sch.counts[today] ?? 0;
}
function tasksNeedingReminder(state, stage, now, offsetMin, today) {
  const m = minutesOfDay(now, offsetMin);
  const wakeMin = hmToMinutes(state.nudges.quietEnd) ?? 7 * 60;
  const out = [];
  for (const t of state.tasks) {
    if (isCompletedOn(t, today) || t.done)
      continue;
    if (t.repeat === "none" && t.dueDate === null)
      continue;
    if (t.repeat === "weekly" && t.dueDate === null && !recursToday(t, today, offsetMin))
      continue;
    const reminded = t.remindedOn[today] ?? [];
    if (reminded.includes(stage))
      continue;
    const isRecurring = t.repeat !== "none";
    const isToday = isRecurring || t.dueDate === today;
    const isPast = !isRecurring && t.dueDate < today;
    if (!isToday && !isPast)
      continue;
    const due = isToday ? hmToMinutes(t.dueTime) : null;
    if (stage === "due") {
      if (!isToday || due === null || m < due + 2)
        continue;
      out.push(t);
    } else if (stage === "overdue") {
      if (isPast) {
        if (m >= wakeMin + WAKE_GRACE_MIN)
          out.push(t);
      } else if (due !== null && m >= due + OVERDUE_AFTER_MIN) {
        out.push(t);
      }
    } else if (stage === "evening") {
      const stillEarly = due === null || due < 18 * 60;
      if (m >= EVENING_MIN && stillEarly)
        out.push(t);
    }
  }
  return out;
}
function metersNeedingReminder(state, now, offsetMin, today) {
  const out = [];
  const wake = wallClockToday(now, offsetMin, state.nudges.quietEnd);
  for (const meter of state.meters) {
    if (!(meter.remindHours > 0) || !(meter.goal > 0) || meter.builtIn === "tasks")
      continue;
    if (meterValue(state, meter.id, today) >= meter.goal)
      continue;
    const lastLog = state.schedule.lastLogAt[today]?.[meter.id] ?? 0;
    const lastNudge = state.schedule.lastMeterNudge[meter.id] ?? 0;
    if (now < wake + WAKE_GRACE_MIN * MIN_MS)
      continue;
    const since = Math.max(lastLog, lastNudge, wake);
    if (now - since >= meter.remindHours * HOUR_MS)
      out.push(meter.id);
  }
  return out;
}
function closeMissedWindows(state, now, offsetMin) {
  const sch = state.schedule;
  const today = dateKey(now, offsetMin);
  const m = minutesOfDay(now, offsetMin);
  if (sch.morningSentOn !== today && m > LATE_MORNING_MIN)
    sch.morningSentOn = today;
  if (sch.recapSentOn !== today && m > LAST_MIN)
    sch.recapSentOn = today;
}
function nextTrigger(state, now, offsetMin) {
  const n = state.nudges;
  const sch = state.schedule;
  if (!companionConfigured(state))
    return null;
  const today = dateKey(now, offsetMin);
  if (!n.enabled)
    return null;
  const pc = sch.pendingCelebrate;
  if (n.celebrateWins && pc && now - pc.at >= CELEBRATE_DELAY_MS) {
    const sent = sch.celebrateCounts[today] ?? 0;
    if (sent < CELEBRATE_MAX_PER_DAY && now - sch.lastCelebrateAt >= CELEBRATE_MIN_GAP_MS) {
      return { kind: "celebrate", title: pc.title };
    }
  }
  if (n.snoozedUntil > 0 && now < n.snoozedUntil)
    return null;
  if (!isAwake(now, offsetMin, n.quietStart, n.quietEnd))
    return null;
  if (countToday(sch, today) >= n.maxPerDay)
    return null;
  if (now - sch.lastProactiveAt < MIN_PROACTIVE_GAP_MS)
    return null;
  const m = minutesOfDay(now, offsetMin);
  if (n.taskReminders) {
    for (const stage of ["due", "overdue", "evening"]) {
      const tasks = tasksNeedingReminder(state, stage, now, offsetMin, today);
      if (tasks.length)
        return { kind: "task", stage, taskIds: tasks.map((t) => t.id) };
    }
  }
  const morningMin = hmToMinutes(n.morningTime) ?? 8 * 60;
  if (n.morningCheckIn && sch.morningSentOn !== today && m >= morningMin && m <= LATE_MORNING_MIN) {
    return { kind: "morning" };
  }
  const recapMin = hmToMinutes(n.recapTime) ?? 21 * 60;
  if (n.eveningRecap && sch.recapSentOn !== today && m >= recapMin && m < LAST_MIN) {
    return { kind: "recap" };
  }
  if (n.meterReminders) {
    const meters = metersNeedingReminder(state, now, offsetMin, today);
    if (meters.length)
      return { kind: "meter", meterId: meters[0] };
  }
  if (n.spontaneous && state.thread.some((msg) => msg.role === "user") && now >= sch.nextSpontaneousAt) {
    return { kind: "spontaneous" };
  }
  return null;
}
function randomBetween(min, max) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return lo + Math.random() * (hi - lo);
}
function markTrigger(state, trigger, now, offsetMin) {
  const sch = state.schedule;
  const n = state.nudges;
  const today = dateKey(now, offsetMin);
  const bump = (rec) => {
    rec[today] = (rec[today] ?? 0) + 1;
  };
  if (trigger.kind === "celebrate") {
    sch.pendingCelebrate = null;
    bump(sch.celebrateCounts);
    sch.lastCelebrateAt = now;
    return;
  }
  sch.lastProactiveAt = now;
  bump(sch.counts);
  const m = minutesOfDay(now, offsetMin);
  switch (trigger.kind) {
    case "task": {
      for (const id of trigger.taskIds) {
        const t = state.tasks.find((x) => x.id === id);
        if (!t)
          continue;
        const list = t.remindedOn[today] ??= [];
        const add = (stage) => {
          if (!list.includes(stage))
            list.push(stage);
        };
        add(trigger.stage);
        const due = t.dueTime ? hmToMinutes(t.dueTime) : null;
        if (due !== null && m >= due + OVERDUE_AFTER_MIN)
          add("overdue");
        if (m >= EVENING_MIN)
          add("evening");
      }
      break;
    }
    case "morning":
      sch.morningSentOn = today;
      break;
    case "recap":
      sch.recapSentOn = today;
      break;
    case "meter":
      sch.lastMeterNudge[trigger.meterId] = now;
      break;
    case "spontaneous":
      sch.lastSpontaneousAt = now;
      sch.nextSpontaneousAt = now + randomBetween(n.minGapHours, n.maxGapHours) * HOUR_MS;
      break;
  }
}
function scheduleNextSpontaneous(state, now) {
  const n = state.nudges;
  state.schedule.nextSpontaneousAt = now + randomBetween(n.minGapHours, n.maxGapHours) * HOUR_MS;
}

// src/backend/store.ts
var STATE_FILE = "state.json";
var USERS_FILE = "users.json";
function mergeWithDefaults(loaded, fallback) {
  if (!loaded || typeof loaded !== "object")
    return fallback;
  const src = loaded;
  const merged = {
    ...fallback,
    ...src,
    schema: STATE_SCHEMA,
    companion: { ...fallback.companion, ...src.companion ?? {} },
    nudges: { ...fallback.nudges, ...src.nudges ?? {} },
    ui: { ...fallback.ui, ...src.ui ?? {} },
    schedule: { ...fallback.schedule, ...src.schedule ?? {} },
    meters: Array.isArray(src.meters) && src.meters.length ? src.meters : fallback.meters,
    tasks: Array.isArray(src.tasks) ? src.tasks : [],
    log: src.log && typeof src.log === "object" ? src.log : {},
    thread: Array.isArray(src.thread) ? src.thread : []
  };
  return merged;
}
function snapshot(state, todayKey) {
  pruneState(state, todayKey);
  return { ...state, thread: state.thread.slice(-THREAD_SNAPSHOT_LIMIT) };
}

class Store {
  spindle;
  fallbackOffset;
  cache = new Map;
  queues = new Map;
  knownCache = null;
  constructor(spindle2, fallbackOffset) {
    this.spindle = spindle2;
    this.fallbackOffset = fallbackOffset;
  }
  async readKnown() {
    if (this.knownCache)
      return this.knownCache;
    try {
      const list = await this.spindle.storage.getJson(USERS_FILE, { fallback: [] });
      this.knownCache = Array.isArray(list) ? list.filter((v) => typeof v === "string") : [];
    } catch {
      this.knownCache = [];
    }
    return this.knownCache;
  }
  async known() {
    return this.readKnown();
  }
  async touch(userId) {
    const list = await this.readKnown();
    if (list.includes(userId))
      return;
    this.knownCache = [...list, userId];
    try {
      await this.spindle.storage.setJson(USERS_FILE, this.knownCache);
    } catch (err) {
      this.spindle.log.warn(`[companion] could not persist user list: ${String(err)}`);
    }
  }
  async get(userId) {
    const cached = this.cache.get(userId);
    if (cached)
      return cached;
    let state = null;
    try {
      const loaded = await this.spindle.userStorage.getJson(STATE_FILE, { fallback: null, userId });
      state = mergeWithDefaults(loaded, defaultCompanionState(this.fallbackOffset(), Date.now()));
    } catch (err) {
      this.spindle.log.warn(`[companion] could not read state for a user: ${String(err)}`);
      state = defaultCompanionState(this.fallbackOffset(), Date.now());
    }
    this.cache.set(userId, state);
    return state;
  }
  save(userId) {
    const state = this.cache.get(userId);
    if (!state)
      return Promise.resolve();
    const previous = this.queues.get(userId) ?? Promise.resolve();
    const next = previous.catch(() => {
      return;
    }).then(async () => {
      pruneState(state, dateKey(Date.now(), state.schedule.tzOffsetMin));
      try {
        await this.spindle.userStorage.setJson(STATE_FILE, state, { userId });
      } catch (err) {
        this.spindle.log.warn(`[companion] could not save state for a user: ${String(err)}`);
      }
    });
    this.queues.set(userId, next);
    next.finally(() => {
      if (this.queues.get(userId) === next)
        this.queues.delete(userId);
    });
    return next;
  }
  drop(userId) {
    this.cache.delete(userId);
  }
}

// src/backend/index.ts
var TICK_MS = 60000;
var CARD_REFRESH_MS = 30 * MIN_MS;
var ERROR_BACKOFF_MS = 5 * MIN_MS;
var store = new Store(spindle, () => -new Date().getTimezoneOffset());
var busy = new Set;
var failUntil = new Map;
var log = (msg) => spindle.log.info(`[companion] ${msg}`);
function send(userId, payload, session) {
  if (session && (spindle.host.capabilities["frontend-session-routing-v1"] ?? 0) >= 1) {
    spindle.sendToFrontend(payload, userId, { frontendSessionId: session });
  } else {
    spindle.sendToFrontend(payload, userId);
  }
}
function broadcast(userId, state) {
  spindle.sendToFrontend({ type: "state", state: snapshot(state, dateKey(Date.now(), state.schedule.tzOffsetMin)) }, userId);
}
async function saveAndBroadcast(userId) {
  const state = await store.get(userId);
  await store.save(userId);
  broadcast(userId, state);
}
async function granted(permission) {
  if (spindle.permissions.has(permission))
    return true;
  try {
    return (await spindle.permissions.getGranted()).includes(permission);
  } catch {
    return false;
  }
}
async function grantedList() {
  try {
    const all = await spindle.permissions.getGranted();
    if (Array.isArray(all))
      return PRIVILEGED_NEEDED.filter((p) => all.includes(p));
  } catch {}
  return PRIVILEGED_NEEDED.filter((p) => spindle.permissions.has(p));
}
function isDenied(err) {
  return (err instanceof Error ? err.message : String(err)).startsWith("PERMISSION_DENIED:");
}
function clipError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.length > 160 ? `${msg.slice(0, 160)}\u2026` : msg;
}
async function refreshCard(userId, state, force) {
  const c = state.companion;
  if (c.source !== "card" || !c.characterId)
    return false;
  if (!await granted("characters"))
    return false;
  if (!force && Date.now() - c.cardFetchedAt < CARD_REFRESH_MS && c.cardName)
    return true;
  try {
    const card = await spindle.characters.get(c.characterId, userId);
    if (!card) {
      c.cardName = null;
      c.cardAvatar = null;
      c.cardDescription = null;
      c.cardPersonality = null;
      c.cardScenario = null;
      c.cardExample = null;
      return false;
    }
    c.cardName = card.name;
    c.cardAvatar = card.avatar_url ?? null;
    c.cardDescription = card.description ?? "";
    c.cardPersonality = card.personality ?? "";
    c.cardScenario = card.scenario ?? "";
    c.cardExample = card.mes_example ?? "";
    c.cardFetchedAt = Date.now();
    return true;
  } catch (err) {
    spindle.log.warn(`[companion] could not read character card: ${String(err)}`);
    return false;
  }
}
async function pushIfAway(userId, state, text2) {
  if (!state.nudges.push || !await granted("push_notification"))
    return;
  try {
    if (await spindle.users?.isVisible(userId))
      return;
    const status = await spindle.push.getStatus(userId);
    if (!status.available)
      return;
    await spindle.push.send({ title: companionName(state), body: text2.slice(0, 180), tag: "companion_texts:last", url: "/", rawTitle: true }, userId);
  } catch (err) {
    spindle.log.warn(`[companion] push failed: ${String(err)}`);
  }
}
async function sendProactive(userId, trigger, opts = {}) {
  if (busy.has(userId))
    return;
  busy.add(userId);
  try {
    const state = await store.get(userId);
    if (!companionConfigured(state) || !await granted("generation"))
      return;
    await refreshCard(userId, state, false);
    const now = Date.now();
    const kind = opts.greeting ? "greeting" : trigger.kind;
    const res = await generateCompanionText(spindle, state, { mode: "proactive", kind, trigger, now, userId });
    if (res.bubbles.length) {
      res.bubbles.forEach((b, i) => appendMsg(state, { role: "companion", text: b, at: now + i * 1500, kind, read: false }));
    }
    if (opts.greeting || opts.force) {
      state.schedule.lastProactiveAt = now;
      if (opts.greeting)
        scheduleNextSpontaneous(state, now);
    } else {
      markTrigger(state, trigger, now, state.schedule.tzOffsetMin);
    }
    await store.save(userId);
    broadcast(userId, state);
    if (res.bubbles.length && !opts.greeting)
      await pushIfAway(userId, state, res.bubbles.join(" "));
  } catch (err) {
    spindle.log.warn(`[companion] proactive text failed: ${String(err)}`);
    failUntil.set(userId, Date.now() + ERROR_BACKOFF_MS);
  } finally {
    busy.delete(userId);
  }
}
function needsReply(state) {
  for (let i = state.thread.length - 1;i >= 0; i--) {
    const m = state.thread[i];
    if (m.kind === "system")
      continue;
    return m.role === "user";
  }
  return false;
}
var TEXTING_OFF_NOTICE = 'Texting is off: allow the "Generation" permission (Companion Texts \u2192 Settings \u2192 Permissions) and they can reply.';
function isCurrentNotice(state, text2) {
  for (let i = state.thread.length - 1;i >= 0; i--) {
    const m = state.thread[i];
    if (m.role === "user")
      continue;
    return m.kind === "system" && m.text === text2;
  }
  return false;
}
async function runReply(userId) {
  if (busy.has(userId))
    return;
  busy.add(userId);
  try {
    for (let round = 0;round < 4; round++) {
      const state = await store.get(userId);
      if (!needsReply(state))
        return;
      if (!await granted("generation")) {
        if (!isCurrentNotice(state, TEXTING_OFF_NOTICE)) {
          appendMsg(state, { role: "companion", kind: "system", text: TEXTING_OFF_NOTICE, at: Date.now(), read: true });
          await store.save(userId);
        }
        broadcast(userId, state);
        return;
      }
      await refreshCard(userId, state, false);
      const now = Date.now();
      try {
        const res = await generateCompanionText(spindle, state, { mode: "reply", kind: "chat", now, userId });
        res.bubbles.forEach((b, i) => appendMsg(state, { role: "companion", text: b, at: now + i * 1200, kind: "chat", read: false }));
      } catch (err) {
        appendMsg(state, { role: "companion", kind: "system", text: describeFailure(err), at: now, read: true });
        spindle.log.warn(`[companion] reply failed: ${String(err)}`);
      }
      await store.save(userId);
      broadcast(userId, state);
    }
  } finally {
    busy.delete(userId);
  }
}
function maybeGreet(userId) {
  if (busy.has(userId))
    return;
  (async () => {
    const state = await store.get(userId);
    if (!companionConfigured(state))
      return;
    if (state.thread.some((m) => m.role === "companion" && m.kind !== "system"))
      return;
    await sendProactive(userId, { kind: "spontaneous" }, { greeting: true });
  })();
}
var ticking = false;
async function tick() {
  if (ticking)
    return;
  ticking = true;
  try {
    if (!await granted("generation"))
      return;
    const users = await store.known();
    for (const userId of users) {
      if (busy.has(userId))
        continue;
      if ((failUntil.get(userId) ?? 0) > Date.now())
        continue;
      const state = await store.get(userId);
      const now = Date.now();
      const off = state.schedule.tzOffsetMin;
      closeMissedWindows(state, now, off);
      const trigger = nextTrigger(state, now, off);
      if (!trigger)
        continue;
      await sendProactive(userId, trigger);
    }
  } catch (err) {
    spindle.log.warn(`[companion] scheduler error: ${String(err)}`);
  } finally {
    ticking = false;
  }
}
function num(v, fallback) {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}
async function handle(raw, userId, session) {
  const msg = raw;
  if (!msg || typeof msg !== "object" || typeof msg.op !== "string")
    return;
  const reply = (ok, extra = {}) => send(userId, { type: "res", id: msg.id, ok, ...extra }, session);
  try {
    await store.touch(userId);
    const state = await store.get(userId);
    const now = Date.now();
    const off = state.schedule.tzOffsetMin;
    switch (msg.op) {
      case "hello": {
        const offset = num(msg.tzOffsetMin, state.schedule.tzOffsetMin);
        const changed = Math.abs(offset - state.schedule.tzOffsetMin) >= 1;
        state.schedule.tzOffsetMin = offset;
        if (typeof msg.tzName === "string")
          state.schedule.tzName = msg.tzName.slice(0, 64);
        if (changed)
          await store.save(userId);
        broadcast(userId, state);
        return;
      }
      case "get_state":
        broadcast(userId, state);
        return;
      case "send_text": {
        const text2 = typeof msg.text === "string" ? msg.text.trim().slice(0, 2000) : "";
        if (!text2)
          return reply(false, { error: "Empty text." });
        if (!companionConfigured(state))
          return reply(false, { error: "Pick or create your companion first." });
        appendMsg(state, { role: "user", text: text2, at: now, kind: "chat", read: true });
        await store.save(userId);
        broadcast(userId, state);
        reply(true);
        runReply(userId);
        return;
      }
      case "mark_read":
        if (markAllRead(state))
          await saveAndBroadcast(userId);
        return reply(true);
      case "add_log":
        if (addLog(state, String(msg.meterId ?? ""), num(msg.amount, 0), now))
          await saveAndBroadcast(userId);
        return reply(true);
      case "add_task": {
        addTask(state, msg, now, off);
        await saveAndBroadcast(userId);
        return reply(true);
      }
      case "update_task": {
        const id = String(msg.id ?? "");
        if (typeof msg.done === "boolean")
          setTaskDone(state, id, msg.done, now, off);
        else
          updateTask(state, id, msg.patch, now, off);
        await saveAndBroadcast(userId);
        return reply(true);
      }
      case "delete_task":
        deleteTask(state, String(msg.id ?? ""));
        await saveAndBroadcast(userId);
        return reply(true);
      case "add_meter":
        addMeter(state, msg);
        await saveAndBroadcast(userId);
        return reply(true);
      case "update_meter":
        updateMeter(state, String(msg.id ?? ""), msg.patch);
        await saveAndBroadcast(userId);
        return reply(true);
      case "delete_meter":
        deleteMeter(state, String(msg.id ?? ""));
        await saveAndBroadcast(userId);
        return reply(true);
      case "set_settings": {
        const patch = msg.patch ?? {};
        const result = applySettingsPatch(state, patch);
        if (result.cardChanged) {
          await refreshCard(userId, state, true);
          await store.save(userId);
          broadcast(userId, state);
          reply(true);
          maybeGreet(userId);
          return;
        }
        if (result.timingChanged)
          scheduleNextSpontaneous(state, now);
        await store.save(userId);
        broadcast(userId, state);
        reply(true);
        maybeGreet(userId);
        return;
      }
      case "get_permissions":
        return reply(true, { data: { requested: [...PRIVILEGED_NEEDED], granted: await grantedList() } });
      case "access_changed": {
        if (await granted("generation")) {
          failUntil.delete(userId);
          reply(true);
          maybeGreet(userId);
          tick();
          return;
        }
        return reply(true);
      }
      case "list_characters": {
        if (!await granted("characters"))
          return reply(true, { data: { items: [], permission: false } });
        try {
          const { data } = await spindle.characters.list({ limit: 200, userId });
          const items = data.map((c) => ({ id: c.id, name: c.name, avatar: c.avatar_url ?? null }));
          return reply(true, { data: { items, permission: true } });
        } catch (err) {
          if (isDenied(err))
            return reply(true, { data: { items: [], permission: false } });
          return reply(true, { data: { items: [], permission: true, error: clipError(err) } });
        }
      }
      case "refresh_card":
        await refreshCard(userId, state, true);
        await store.save(userId);
        broadcast(userId, state);
        return reply(true);
      case "clear_thread":
        state.thread = [];
        await store.save(userId);
        broadcast(userId, state);
        return reply(true);
      case "text_me_now":
        if (companionConfigured(state))
          sendProactive(userId, { kind: "spontaneous" }, { force: true });
        return reply(true);
      case "snooze": {
        const minutes = num(msg.minutes, 60);
        state.nudges.snoozedUntil = minutes > 0 ? now + minutes * MIN_MS : 0;
        await store.save(userId);
        broadcast(userId, state);
        return reply(true);
      }
      default:
        return reply(false, { error: `Unknown request "${msg.op}".` });
    }
  } catch (err) {
    spindle.log.warn(`[companion] request failed: ${String(err)}`);
    send(userId, { type: "res", id: msg.id, ok: false, error: String(err) }, session);
  }
}
spindle.onFrontendMessage((payload, userId, frontendSessionId) => {
  handle(payload, userId, frontendSessionId);
});
spindle.permissions.onChanged(async ({ permission }) => {
  if (permission !== "generation" || !await granted("generation"))
    return;
  failUntil.clear();
  for (const userId of await store.known())
    maybeGreet(userId);
  tick();
});
setInterval(() => void tick(), TICK_MS);
setTimeout(() => void tick(), 20000);
log("loaded. Scheduler runs every minute.");
var __testing = { tick, handle, store };
export {
  __testing
};
