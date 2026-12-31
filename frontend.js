// src/shared/time.ts
var MIN_MS = 60000;
var HOUR_MS = 60 * MIN_MS;
var DAY_MS = 24 * HOUR_MS;
function localDate(ms, offsetMin) {
  return new Date(ms + offsetMin * MIN_MS);
}
function weekday(ms, offsetMin) {
  return localDate(ms, offsetMin).getUTCDay();
}
function minutesOfDay(ms, offsetMin) {
  const d = localDate(ms, offsetMin);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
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

// src/shared/derive.ts
function getMeter(state, meterId) {
  return state.meters.find((m) => m.id === meterId);
}
function recursToday(task, dateKey, offsetMin) {
  if (task.repeat === "daily")
    return true;
  if (task.repeat === "weekly")
    return task.weekdays.includes(weekday(lookupNoon(dateKey), offsetMin));
  return false;
}
function lookupNoon(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 12);
}
function isCompletedOn(task, dateKey) {
  return task.completedOn.includes(dateKey);
}
function tasksCompletedOn(state, dateKey) {
  return state.tasks.filter((t) => isCompletedOn(t, dateKey));
}
function meterValue(state, meterId, dateKey) {
  const manual = state.log[dateKey]?.[meterId] ?? 0;
  const meter = getMeter(state, meterId);
  if (meter?.builtIn === "tasks") {
    return manual + tasksCompletedOn(state, dateKey).length;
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
function companionAvatar(state) {
  const c = state.companion;
  return c.source === "card" ? c.cardAvatar : null;
}
function unreadCount(state) {
  let n = 0;
  for (let i = state.thread.length - 1;i >= 0 && n < 99; i--) {
    const m = state.thread[i];
    if (m.role !== "companion" || m.kind === "system")
      continue;
    if (m.read)
      break;
    n++;
  }
  return n;
}
function companionConfigured(state) {
  const c = state.companion;
  if (c.source === "card")
    return !!c.characterId && (!!c.cardName || !!c.cardDescription);
  return c.customName.trim().length > 0;
}

// src/shared/types.ts
var MIN_PROACTIVE_GAP_MS = 8 * 60000;
var PRIVILEGED_NEEDED = ["generation", "characters", "push_notification"];

// src/frontend/ui.ts
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false)
      continue;
    if (k === "class")
      el.className = String(v);
    else if (k === "html")
      el.innerHTML = String(v);
    else if (k === "style")
      el.setAttribute("style", String(v));
    else if (v === true)
      el.setAttribute(k, "");
    else
      el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false)
      continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
function button(label, attrs = {}, ...children) {
  return h("button", { type: "button", "aria-label": label, ...attrs }, ...children);
}
var svg = (body, viewBox = "0 0 24 24") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
var ICONS = {
  send: svg('<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/>'),
  list: svg('<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="m4 6 1 1 2-2"/><path d="m4 12 1 1 2-2"/><path d="m4 18 1 1 2-2"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  close: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  trash: svg('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  check: svg('<path d="m5 12 5 5L20 7"/>'),
  expand: svg('<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="M9 21H3v-6"/><path d="m3 21 7-7"/>'),
  back: svg('<path d="m15 18-6-6 6-6"/>'),
  pause: svg('<circle cx="12" cy="12" r="9"/><path d="M10 9v6"/><path d="M14 9v6"/>'),
  drop: svg('<path d="M12 2.7s6 6.3 6 10.3a6 6 0 0 1-12 0C6 9 12 2.7 12 2.7z"/>')
};
function avatarEl(avatar, name, cls) {
  if (avatar) {
    const img = h("img", { class: cls, src: avatar, alt: "", draggable: "false" });
    img.addEventListener("error", () => img.replaceWith(initialsEl(name, cls)));
    return img;
  }
  return initialsEl(name, cls);
}
function initialsEl(name, cls) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.[0] ?? "?").toUpperCase();
  return h("span", { class: `${cls} ct-initials`, "aria-hidden": "true" }, initials);
}
function pad2(n) {
  return n < 10 ? "0" + n : String(n);
}
function fmtClock(ms, offsetMin) {
  const d = new Date(ms + offsetMin * 60000);
  const hr = d.getUTCHours();
  const min = pad2(d.getUTCMinutes());
  return `${pad2(hr % 12 || 12)}:${min} ${hr >= 12 ? "pm" : "am"}`;
}
function localDateKey(ms, offsetMin) {
  const d = new Date(ms + offsetMin * 60000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function fmtDay(key, today) {
  if (key === today)
    return "Today";
  const d = new Date(key + "T12:00:00Z");
  const label = `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return label;
}
function fmtShortDay(key, today, offsetMin) {
  if (key === today)
    return "today";
  const d = new Date(key + "T12:00:00Z");
  return `${DAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
function fmtAmount(n) {
  const r = Math.round(n * 10) / 10;
  return r.toLocaleString();
}
function fmtDuration(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60)
    return `${min} min`;
  const h2 = Math.floor(min / 60);
  return `${h2} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

// src/frontend/permissions.ts
var INFO = {
  generation: {
    title: "Texting is off",
    why: "They can't text you or answer back until this is allowed.",
    action: "Allow texting",
    reason: "So your companion can text you and reply to your messages."
  },
  characters: {
    title: "Card access is off",
    why: "Needed to pick one of your character cards as the companion.",
    action: "Allow card access",
    reason: "To pick one of your character cards as the companion."
  },
  push_notification: {
    title: "Notifications are off",
    why: "Texts only arrive while the app is open on screen.",
    action: "Allow notifications",
    reason: "To bring their texts to your notifications when the app is in the background."
  }
};
function missingPermissions(store) {
  return PRIVILEGED_NEEDED.filter((p) => store.perms[p] === false && (p !== "push_notification" || !!store.state?.nudges.push));
}
function loadPermissions(store) {
  store.request("get_permissions").then((res) => {
    const data = res.data ?? {};
    const granted = new Set(Array.isArray(data.granted) ? data.granted.map(String) : []);
    store.perms = Object.fromEntries(PRIVILEGED_NEEDED.map((p) => [p, granted.has(p)]));
  }).catch(() => {}).finally(() => {
    store.permsLoaded = true;
    store.bump();
  });
}
function loadCards(store) {
  store.request("list_characters").then((res) => {
    const data = res.data ?? {};
    store.cards = Array.isArray(data.items) ? data.items : [];
    store.cardsPermission = !!data.permission;
    store.cardsError = data.error ?? null;
  }).catch((err) => {
    store.cards = [];
    store.cardsPermission = false;
    store.cardsError = err.message;
  }).finally(() => {
    store.cardsLoaded = true;
    store.bump();
  });
}
function refreshAccess(store) {
  loadPermissions(store);
  loadCards(store);
}
async function allowPermission(store, perm, busy) {
  const ctx = store.ctx;
  const info = INFO[perm];
  const request = ctx.permissions?.request?.bind(ctx.permissions);
  if (busy)
    busy.setAttribute("disabled", "");
  let ok = false;
  try {
    if (!request) {
      openExtensionsPanel(ctx);
    } else {
      await request([perm], { reason: info?.reason });
      ok = true;
    }
  } catch (err) {
    if (!/denied by user/i.test(String(err)))
      openExtensionsPanel(ctx);
  } finally {
    if (busy)
      busy.removeAttribute("disabled");
  }
  if (ok)
    store.send("access_changed");
  refreshAccess(store);
  return ok;
}
function openExtensionsPanel(ctx) {
  const fallback = () => ctx.events.emit("open-settings", { view: "extensions" });
  try {
    const surfaces = ctx.host.surfaces;
    const tab = surfaces?.list(["settings_tab"]).find((s) => s.id === "extensions");
    if (!surfaces || !tab)
      return fallback();
    Promise.resolve(surfaces.invoke({ kind: "settings_tab", id: tab.id })).catch(fallback);
  } catch {
    fallback();
  }
}
function permissionSection(store) {
  const missing = missingPermissions(store);
  if (!missing.length)
    return null;
  const box = h("div", { class: "ct-section ct-perms" }, h("h4", {}, "Permissions"));
  const manage = button("Manage in Extensions", { class: "ct-link" }, "Manage in Extensions");
  manage.addEventListener("click", () => openExtensionsPanel(store.ctx));
  for (const perm of missing) {
    const info = INFO[perm];
    const allow = button(info.action, { class: "ct-btn primary" }, info.action);
    allow.addEventListener("click", () => void allowPermission(store, perm, allow));
    box.append(h("div", { class: "ct-card ct-perm", "data-perm": perm }, h("div", { class: "ct-grow" }, h("div", { class: "ct-name", style: "font-size:14px" }, info.title), h("p", { class: "ct-hint", style: "margin:2px 0 0" }, info.why)), allow));
  }
  box.append(h("p", { class: "ct-hint", style: "margin:6px 0 0" }, "Lumiverse asks before an extension may text, read cards or notify. You only do this once. ", manage));
  return box;
}

// src/frontend/thread.ts
function mountThread(store, opts) {
  const header = h("div", { class: "ct-header" });
  const msgs = h("div", { class: "ct-msgs", tabindex: "-1", role: "log", "aria-label": "Text conversation" });
  const newBtn = button("Jump to new messages", { class: "ct-new", style: "display:none" });
  const chips = h("div", { class: "ct-chips" });
  const input = h("input", {
    class: "ct-input",
    type: "text",
    autocomplete: "off",
    placeholder: "Text them…",
    enterkeyhint: "send",
    "aria-label": "Text message"
  });
  const sendBtn = button("Send", { class: "ct-send", type: "submit" }, h("span", { html: ICONS.send }));
  const form = h("form", { class: "ct-composer" }, input, sendBtn);
  const el = h("div", { class: "ct-thread" }, ...opts.compact ? [] : [header], msgs, newBtn, chips, form);
  let forceScroll = true;
  let unreadTimer = null;
  let destroyed = false;
  newBtn.addEventListener("click", () => {
    forceScroll = true;
    if (store.state)
      renderList(store.state);
    msgs.focus({ preventScroll: true });
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text)
      return;
    input.value = "";
    forceScroll = true;
    store.send("send_text", { text });
    input.focus({ preventScroll: true });
  });
  const chip = (label, onClick, active = false) => {
    const b = button(label, { class: active ? "ct-chip active" : "ct-chip" }, label);
    b.addEventListener("click", onClick);
    return b;
  };
  function renderHeader(state) {
    const name = companionName(state);
    const n = state.nudges;
    const paused = n.snoozedUntil > Date.now();
    const subtitle = !companionConfigured(state) ? "not set up yet" : store.typing ? "typing…" : store.perms.generation === false ? "texting is off" : !n.enabled ? "nudges off" : paused ? `nudges paused · ${fmtDuration(n.snoozedUntil - Date.now())} left` : "in your corner";
    header.replaceChildren(avatarEl(companionAvatar(state), name, "ct-ava"), h("div", { class: "ct-grow" }, h("div", { class: "ct-name" }, name), h("div", { class: "ct-sub" }, subtitle)));
    if (!opts.compact && opts.onNavigate) {
      const tasks = button("Tasks & trackers", { class: "ct-iconbtn", title: "Tasks & trackers" }, h("span", { html: ICONS.list }));
      tasks.addEventListener("click", () => opts.onNavigate?.("today"));
      const settings = button("Companion settings", { class: "ct-iconbtn", title: "Settings" }, h("span", { html: ICONS.gear }));
      settings.addEventListener("click", () => opts.onNavigate?.("settings"));
      header.append(tasks, settings);
    }
    const configured = companionConfigured(state);
    input.placeholder = configured ? `Text ${name}…` : "Text them…";
    input.disabled = !configured;
    sendBtn.disabled = !configured;
  }
  function renderEmpty(state) {
    if (!companionConfigured(state)) {
      const box = h("div", { class: "ct-empty" }, avatarEl(null, "?", "ct-ava lg"), h("h3", {}, "Pick your companion"), h("p", {}, "Choose one of your character cards, or describe a custom companion. They'll text you from there."));
      if (!opts.compact && opts.onNavigate) {
        const b = button("Set up companion", { class: "ct-btn primary" }, "Set up companion");
        b.addEventListener("click", () => opts.onNavigate?.("settings"));
        box.append(b);
      }
      msgs.append(box);
      return;
    }
    msgs.append(h("div", { class: "ct-empty" }, avatarEl(companionAvatar(state), companionName(state), "ct-ava lg"), h("h3", {}, "No texts yet"), h("p", {}, `${companionName(state)} will text you when something's due — or say hi first.`)));
  }
  function renderList(state) {
    const off = state.schedule.tzOffsetMin;
    const now = Date.now();
    const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 90;
    const thread = state.thread;
    const last = thread[thread.length - 1];
    forceScroll = forceScroll || !!last && last.role === "user";
    msgs.replaceChildren();
    if (!thread.length)
      renderEmpty(state);
    const name = companionName(state);
    const ava = companionAvatar(state);
    const today = localDateKey(now, off);
    let lastDay = "";
    let lastAt = 0;
    let group = null;
    for (const m of thread) {
      if (m.kind === "system") {
        msgs.append(h("div", { class: "ct-system", role: "status" }, m.text));
        group = null;
        continue;
      }
      const day = localDateKey(m.at, off);
      if (day !== lastDay) {
        msgs.append(h("div", { class: "ct-day" }, fmtDay(day, today)));
        lastDay = day;
        group = null;
      }
      if (!group || group.role !== m.role || group.kind !== m.kind || m.at - lastAt > 5 * 60000) {
        const stack = h("div", { class: `ct-stack ${m.role === "user" ? "me" : "them"}` });
        const meta = h("div", { class: "ct-meta" });
        const col = h("div", { class: "ct-col" }, stack, meta);
        const row = h("div", { class: `ct-row ${m.role === "user" ? "me" : "them"}` });
        if (m.role === "companion")
          row.append(avatarEl(ava, name, "ct-ava sm"));
        row.append(col);
        msgs.append(row);
        group = { role: m.role, kind: m.kind, stack, meta };
      }
      group.stack.append(h("div", { class: `ct-bubble${m.role === "user" ? " me" : ""}` }, m.text));
      group.meta.textContent = fmtClock(m.at, off);
      lastAt = m.at;
    }
    if (store.typing) {
      const bubble = h("div", { class: "ct-bubble ct-typing", "aria-label": "Typing" }, h("i"), h("i"), h("i"));
      msgs.append(h("div", { class: "ct-row them" }, avatarEl(ava, name, "ct-ava sm"), h("div", { class: "ct-col" }, bubble)));
    }
    const unread = unreadCount(state);
    if (forceScroll || nearBottom) {
      newBtn.style.display = "none";
      requestAnimationFrame(() => {
        msgs.scrollTop = msgs.scrollHeight;
      });
      forceScroll = false;
    } else {
      newBtn.style.display = unread > 0 ? "" : "none";
      newBtn.textContent = unread > 0 ? `${unread} new message${unread === 1 ? "" : "s"}` : "New messages";
    }
    if (unread > 0 && opts.isVisible() && !destroyed) {
      if (unreadTimer)
        clearTimeout(unreadTimer);
      unreadTimer = setTimeout(() => {
        unreadTimer = null;
        if (!destroyed && opts.isVisible())
          store.send("mark_read");
      }, 450);
    }
  }
  function renderChips(state) {
    chips.replaceChildren();
    if (store.perms.generation === false && companionConfigured(state)) {
      chips.append(chip("Allow texting", () => void allowPermission(store, "generation"), true));
    }
    const water = getMeter(state, "water");
    if (water && water.quick[0]) {
      chips.append(chip(`${water.icon} +${water.quick[0]} ${water.unit}`, () => store.send("add_log", { meterId: water.id, amount: water.quick[0] })));
    }
    const pausedFor = state.nudges.snoozedUntil - Date.now();
    if (pausedFor > 0) {
      chips.append(chip(`${ICONS_PAUSE_ICON}${fmtDuration(pausedFor)} paused · resume`, () => store.send("snooze", { minutes: 0 }), true));
    } else if (state.nudges.enabled) {
      chips.append(chip("Snooze nudges 1 h", () => store.send("snooze", { minutes: 60 })));
    }
    if (!opts.compact && opts.onNavigate) {
      chips.append(chip("Tasks & trackers", () => opts.onNavigate?.("today")));
    }
  }
  const render = () => {
    const state = store.state;
    if (!state) {
      msgs.replaceChildren(h("div", { class: "ct-empty" }, h("h3", {}, "Connecting…"), h("p", {}, store.lastError ?? "Waiting for the companion service. If this stays empty, check that the extension is enabled in Extensions.")));
      return;
    }
    renderHeader(state);
    renderList(state);
    renderChips(state);
  };
  const unsub = store.subscribe(render);
  render();
  requestAnimationFrame(() => {
    msgs.scrollTop = msgs.scrollHeight;
  });
  return {
    el,
    scrollToEnd() {
      forceScroll = true;
      if (store.state)
        renderList(store.state);
    },
    destroy() {
      destroyed = true;
      unsub();
      if (unreadTimer)
        clearTimeout(unreadTimer);
    }
  };
}
var ICONS_PAUSE_ICON = "⏸ ";

// src/frontend/bubble.ts
var COLLAPSED = 62;
function createBubble(store, opts) {
  let widget = null;
  let thread = null;
  let isOpen = false;
  let lastSeenId = null;
  let peekTimer = null;
  let down = null;
  let resting = null;
  const peek = h("div", { class: "ct-peek", role: "status", "aria-live": "polite" }, h("div", { class: "ct-peekname" }), h("div", { class: "ct-peektext" }));
  const badge = h("span", { class: "ct-bubble-badge", style: "display:none", "aria-label": "Unread messages" });
  const panelHead = h("div", { class: "ct-header" });
  const panelBody = h("div", { style: "flex:1 1 auto;min-height:0;display:flex;flex-direction:column" });
  const panel = h("div", { class: "ct-fabpanel", style: "display:none" }, panelHead, panelBody);
  const btn = button("Open chat", { class: "ct-bubble-btn" }, h("span", { class: "ct-fabicon", html: ICONS.chat }), badge);
  const fab = h("div", { class: "ct-fab" }, peek, panel, btn);
  function panelSize() {
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    return { width: Math.max(280, Math.min(360, vw - 24)), height: Math.max(320, Math.min(560, vh - 24)) };
  }
  const hidePeek = () => {
    if (peekTimer)
      clearTimeout(peekTimer);
    peekTimer = null;
    peek.classList.remove("show");
  };
  function setOpen(open) {
    if (!widget)
      return;
    isOpen = open;
    hidePeek();
    panel.style.display = open ? "" : "none";
    btn.style.display = open ? "none" : "";
    btn.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    const size = open ? panelSize() : { width: COLLAPSED, height: COLLAPSED };
    try {
      widget.setSize(size.width, size.height);
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      if (open) {
        if (!resting)
          resting = widget.getPosition();
        widget.moveTo(Math.max(12, Math.min(vw - size.width - 12, resting.x)), Math.max(12, Math.min(vh - size.height - 12, resting.y)));
      } else if (resting) {
        widget.moveTo(resting.x, resting.y);
      }
    } catch {}
    if (open) {
      if (!thread) {
        thread = mountThread(store, {
          compact: true,
          isVisible: () => isOpen && document.visibilityState === "visible"
        });
        panelBody.append(thread.el);
      }
      thread.scrollToEnd();
    }
    render(store.state);
  }
  btn.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY };
  });
  btn.addEventListener("click", (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) {
      down = null;
      return;
    }
    down = null;
    setOpen(!isOpen);
  });
  function renderHead(state) {
    const name = companionName(state);
    const expand = button("Open full view", { class: "ct-iconbtn", title: "Open in sidebar" }, h("span", { html: ICONS.expand }));
    expand.addEventListener("click", () => {
      setOpen(false);
      opts.openTab();
    });
    const close = button("Close chat", { class: "ct-iconbtn", title: "Close" }, h("span", { html: ICONS.close }));
    close.addEventListener("click", () => setOpen(false));
    panelHead.replaceChildren(avatarEl(companionAvatar(state), name, "ct-ava"), h("div", { class: "ct-grow" }, h("div", { class: "ct-name" }, name), h("div", { class: "ct-sub" }, store.typing ? "typing…" : "")), expand, close);
    const unread = unreadCount(state);
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.style.display = unread > 0 && !isOpen ? "" : "none";
  }
  function render(state) {
    if (!state || !widget)
      return;
    renderHead(state);
    const name = companionName(state);
    const ava = companionAvatar(state);
    const face = avatarEl(ava, name, "ct-ava");
    const expanded = isOpen;
    btn.replaceChildren(expanded ? h("span", { class: "ct-fabicon", html: ICONS.close }) : face, badge);
    const last = [...state.thread].reverse().find((m) => m.role === "companion");
    if (last && last.id !== lastSeenId && !isOpen && !opts.isTabThreadVisible()) {
      lastSeenId = last.id;
      peek.querySelector(".ct-peekname").textContent = name;
      peek.querySelector(".ct-peektext").textContent = last.text;
      peek.classList.add("show");
      btn.classList.remove("ct-pulse");
      btn.offsetWidth;
      btn.classList.add("ct-pulse");
      if (peekTimer)
        clearTimeout(peekTimer);
      peekTimer = setTimeout(hidePeek, 7000);
    } else if (last) {
      lastSeenId = last.id;
    }
  }
  function ensureWidget() {
    if (widget)
      return;
    try {
      widget = store.ctx.ui.createFloatWidget({
        width: COLLAPSED,
        height: COLLAPSED,
        initialPosition: { x: Math.max(12, window.innerWidth - COLLAPSED - 16), y: Math.max(12, window.innerHeight - COLLAPSED - 140) },
        snapToEdge: true,
        chromeless: true,
        tooltip: "Companion"
      });
    } catch {
      widget = null;
      return;
    }
    widget.root.style.overflow = "visible";
    widget.root.append(fab);
    render(store.state);
  }
  function dropWidget() {
    hidePeek();
    thread?.destroy();
    thread = null;
    isOpen = false;
    widget?.destroy();
    widget = null;
  }
  const refresh = () => {
    const state = store.state;
    if (!state)
      return;
    if (state.ui.bubble && !widget)
      ensureWidget();
    if (!state.ui.bubble && widget)
      dropWidget();
    render(state);
  };
  return { destroy: dropWidget, refresh };
}

// src/shared/defaults.ts
var DEFAULT_ROLE_INSTRUCTIONS = `Stay in character: keep your voice, humour and quirks. But you're in {user}'s everyday world now, not inside your usual story — text like a close friend who happens to know their schedule. Notice when they've been quiet, remember what matters to them, and be honest instead of just agreeable.`;

// src/frontend/settings.ts
function mountSettings(store) {
  const el = h("div", { class: "ct-view ct-settings", tabindex: "-1" });
  const handles = [];
  let lastKey = "";
  const patch = (p) => store.send("set_settings", { patch: p });
  function toggle(label, hint, checked, onChange) {
    const slot = h("div", { style: "flex:none" });
    const row = h("div", { class: "ct-toggle" }, h("div", { class: "ct-tlabel" }, label, hint ? h("small", {}, hint) : null), slot);
    try {
      handles.push(store.ctx.components.mountSwitch(slot, { checked, onChange, size: "sm", ariaLabel: label }));
    } catch {
      const cb = h("input", { type: "checkbox", checked: checked ? "" : undefined, "aria-label": label });
      cb.addEventListener("change", () => onChange(cb.checked));
      slot.append(cb);
    }
    return row;
  }
  function textField(label, value, onCommit, attrs = {}) {
    const input = h("input", { class: "ct-text", type: "text", value, ...attrs });
    input.addEventListener("change", () => onCommit(input.value));
    return h("div", { class: "ct-field" }, h("label", {}, label), input);
  }
  function timeField(label, value, onCommit) {
    const input = h("input", { class: "ct-time", type: "time", value, "aria-label": label });
    input.addEventListener("change", () => {
      if (/^\d{2}:\d{2}$/.test(input.value))
        onCommit(input.value);
    });
    return h("div", { class: "ct-field" }, h("label", {}, label), input);
  }
  function numberStepper(label, value, min, max, step, integer, onChange) {
    const slot = h("div", { style: "width:130px;flex:none" });
    const row = h("div", { class: "ct-toggle" }, h("div", { class: "ct-tlabel" }, label), slot);
    try {
      handles.push(store.ctx.components.mountNumberStepper(slot, { value, min, max, step, integer, allowEmpty: false, onChange: (v) => {
        if (v !== null)
          onChange(v);
      } }));
    } catch {
      const input = h("input", { class: "ct-text", type: "number", value: String(value), min: String(min), max: String(max), step: String(step), style: "width:110px" });
      input.addEventListener("change", () => {
        const n = Number(input.value);
        if (Number.isFinite(n))
          onChange(n);
      });
      slot.append(input);
    }
    return row;
  }
  function companionSection(state) {
    const c = state.companion;
    const box = h("div", { class: "ct-section" }, h("h4", {}, "Companion"));
    const src = h("div", { class: "ct-inline", style: "margin-bottom:8px" });
    for (const [value, label] of [["card", "Character card"], ["custom", "Custom"]]) {
      const b = button(label, { class: c.source === value ? "ct-chip active" : "ct-chip" }, label);
      b.addEventListener("click", () => patch({ companion: { source: value } }));
      src.append(b);
    }
    box.append(src);
    if (c.source === "card") {
      if (!store.cardsPermission && store.cardsLoaded) {
        const allow = button("Allow card access", { class: "ct-link" }, "Allow card access");
        allow.addEventListener("click", () => void allowPermission(store, "characters", allow));
        box.append(h("p", { class: "ct-hint", style: "margin:0 0 8px" }, "Card access is off — ", allow, " to pick one of your cards."));
      }
      const slot = h("div", { class: "ct-field" });
      const options = (store.cards ?? []).map((card) => ({ value: card.id, label: card.name }));
      if (options.length) {
        try {
          handles.push(store.ctx.components.mountSelect(slot, {
            value: c.characterId ?? "",
            options,
            placeholder: "Choose a character card…",
            ariaLabel: "Character card",
            onChange: (v) => patch({ companion: { characterId: v || null } })
          }));
        } catch {
          const sel = h("select", { class: "ct-select" }, h("option", { value: "" }, "Choose a character card…"));
          for (const card of store.cards ?? [])
            sel.append(h("option", { value: card.id, selected: card.id === c.characterId ? "" : undefined }, card.name));
          sel.addEventListener("change", () => patch({ companion: { characterId: sel.value || null } }));
          slot.append(sel);
        }
      } else if (store.cardsPermission) {
        slot.append(h("p", { class: "ct-hint" }, store.cardsError ? `Could not load your cards: ${store.cardsError}` : "No character cards found. Import one first, or use a custom companion."));
      }
      if (c.characterId && c.cardName) {
        const cardLine = h("p", { class: "ct-hint", style: "margin:2px 0 0" }, clipHint(c.cardDescription));
        box.append(h("div", { class: "ct-card ct-rowline" }, avatarEl(c.cardAvatar, c.cardName, "ct-ava"), h("div", { class: "ct-grow" }, h("div", { class: "ct-name" }, c.cardName), cardLine)));
      }
      box.append(slot);
    } else {
      box.append(h("p", { class: "ct-hint" }, "No card? Describe a companion in a couple of lines — personality, how they talk, what they care about."), textField("Name", c.customName, (v) => patch({ companion: { customName: v } }), { maxlength: "60", placeholder: "e.g. Juno" }));
      const area2 = h("textarea", { class: "ct-area", maxlength: "2500", placeholder: "e.g. Warm but straight-talking; teases gently; hates seeing me procrastinate; loves tea." });
      area2.value = c.customDescription;
      area2.addEventListener("change", () => patch({ companion: { customDescription: area2.value } }));
      box.append(h("div", { class: "ct-field" }, h("label", {}, "Who they are"), area2));
    }
    box.append(textField("What they call you", c.userName, (v) => patch({ companion: { userName: v } }), { maxlength: "60", placeholder: "e.g. Sam" }), h("p", { class: "ct-hint" }, "Use {user} in the text below to mean you."));
    const area = h("textarea", { class: "ct-area", maxlength: "4000" });
    area.value = c.roleInstructions;
    area.addEventListener("change", () => patch({ companion: { roleInstructions: area.value } }));
    const reset = button("Reset role text", { class: "ct-link" }, "reset");
    reset.addEventListener("click", () => patch({ companion: { roleInstructions: DEFAULT_ROLE_INSTRUCTIONS } }));
    box.append(h("div", { class: "ct-field" }, h("label", {}, "Companion role (how they play it)"), area, h("div", { class: "ct-hint" }, "This is added on top of the card. ", reset, " to default.")));
    box.append(toggle("Update trackers from chat", 'When you say "drank a glass" or "I finished it", they can log it for you.', c.quickActions, (on) => patch({ companion: { quickActions: on } })), toggle("Quick replies", "Skip deep thinking for faster, cheaper texts.", c.fastReplies, (on) => patch({ companion: { fastReplies: on } })));
    if (!companionConfigured(state)) {
      box.append(h("div", { class: "ct-banner warn" }, "Once a companion is set, they'll send you a first text."));
    }
    return box;
  }
  function nudgeSection(state) {
    const n = state.nudges;
    const now = Date.now();
    const box = h("div", { class: "ct-section" }, h("h4", {}, "Nudges"));
    if (n.snoozedUntil > now) {
      const resume = button("Resume nudges now", { class: "ct-link" }, "resume now");
      resume.addEventListener("click", () => store.send("snooze", { minutes: 0 }));
      box.append(h("div", { class: "ct-banner" }, h("div", { class: "ct-grow" }, `Nudges are paused for ${fmtDuration(n.snoozedUntil - now)}.`), resume));
    }
    box.append(toggle("Let them text first", "All proactive texts (reminders, check-ins, recaps).", n.enabled, (on) => patch({ nudges: { enabled: on } })), h("div", { class: "ct-inline" }, timeField("Quiet from", n.quietStart, (v) => patch({ nudges: { quietStart: v } })), timeField("until", n.quietEnd, (v) => patch({ nudges: { quietEnd: v } }))), toggle("Task reminders", "When a task is due, hours after it's missed, and once in the evening.", n.taskReminders, (on) => patch({ nudges: { taskReminders: on } })), toggle("Tracker reminders", "Water and other trackers below goal.", n.meterReminders, (on) => patch({ nudges: { meterReminders: on } })), toggle("Morning check-in", null, n.morningCheckIn, (on) => patch({ nudges: { morningCheckIn: on } })), timeField("Morning text at", n.morningTime, (v) => patch({ nudges: { morningTime: v } })), toggle("Evening recap", null, n.eveningRecap, (on) => patch({ nudges: { eveningRecap: on } })), timeField("Recap at", n.recapTime, (v) => patch({ nudges: { recapTime: v } })), toggle("React to finished tasks", null, n.celebrateWins, (on) => patch({ nudges: { celebrateWins: on } })), h("div", { style: "margin-top:6px" }), h("div", { class: "ct-name", style: "font-size:13px" }, "Spontaneous texts"), toggle("Random check-ins", '"Thinking of you" texts with no agenda.', n.spontaneous, (on) => patch({ nudges: { spontaneous: on } })), h("div", { class: "ct-inline", style: "padding-left:4px" }, numberStepper("At least every (h)", n.minGapHours, 0.25, 48, 0.5, false, (v) => patch({ nudges: { minGapHours: v } })), numberStepper("At most every (h)", n.maxGapHours, 0.25, 48, 0.5, false, (v) => patch({ nudges: { maxGapHours: v } }))), h("div", { class: "ct-inline" }, numberStepper("Max texts per day", n.maxPerDay, 0, 40, 1, true, (v) => patch({ nudges: { maxPerDay: v } }))), toggle("Push notifications", "Texts arrive as notifications when the app is in the background. Needs Settings → Notifications set up on this device.", n.push, (on) => patch({ nudges: { push: on } })));
    return box;
  }
  function displaySection(state) {
    const box = h("div", { class: "ct-section" }, h("h4", {}, "Display"));
    box.append(toggle("Floating chat bubble", "A round avatar you can tap from any screen. You can also hide it from the Extension UI panel.", state.ui.bubble, (on) => patch({ ui: { bubble: on } })));
    return box;
  }
  function toolsSection(state) {
    const box = h("div", { class: "ct-section" }, h("h4", {}, "Try & maintain"));
    const test = button("Text me now", { class: "ct-btn primary", style: "margin-right:8px" }, "Text me now");
    test.addEventListener("click", () => {
      test.disabled = true;
      setTimeout(() => test.disabled = false, 20000);
      store.send("text_me_now");
    });
    const clear = button("Clear conversation", { class: "ct-btn danger" }, "Clear conversation");
    clear.addEventListener("click", async () => {
      const { confirmed } = await store.ctx.ui.showConfirm({
        title: "Clear the conversation?",
        message: `${companionName(state)} forgets every text so far. Tasks, trackers and settings stay.`,
        variant: "danger",
        confirmLabel: "Clear"
      });
      if (confirmed)
        store.send("clear_thread");
    });
    const row = h("div", { class: "ct-inline" }, test, h("span", { class: "ct-hint" }, companionConfigured(state) ? "Sends a spontaneous text right away — handy for testing." : "Set up a companion first."));
    box.append(row, h("div", { class: "ct-inline", style: "margin-top:8px" }, clear));
    return box;
  }
  function render(force = false) {
    const state = store.state;
    if (!state) {
      el.replaceChildren(h("div", { class: "ct-empty" }, h("h3", {}, "Connecting…"), h("p", {}, "Waiting for the companion service.")));
      return;
    }
    const key = JSON.stringify([state.companion, state.nudges, state.ui, store.cards, store.cardsPermission, store.cardsLoaded, store.cardsError, store.perms]);
    if (!force && key === lastKey)
      return;
    lastKey = key;
    for (const handle of handles) {
      try {
        handle.destroy();
      } catch {}
    }
    handles.length = 0;
    const perms = permissionSection(store);
    el.replaceChildren(h("div", { class: "ct-header" }, avatarEl(companionAvatar(state), companionName(state), "ct-ava"), h("div", { class: "ct-grow" }, h("div", { class: "ct-name" }, "Companion settings"), h("div", { class: "ct-sub" }, companionConfigured(state) ? `${companionName(state)} · ${store.perms.generation === false ? "texting is off" : "ready to text"}` : "Not set up yet"))), ...perms ? [perms] : [], companionSection(state), nudgeSection(state), displaySection(state), toolsSection(state));
  }
  const unsub = store.subscribe(() => render());
  render(true);
  refreshAccess(store);
  const poll = setInterval(() => {
    if (missingPermissions(store).length)
      refreshAccess(store);
  }, 5000);
  return {
    el,
    destroy() {
      clearInterval(poll);
      unsub();
      for (const handle of handles) {
        try {
          handle.destroy();
        } catch {}
      }
    }
  };
}
function clipHint(text) {
  const t = (text ?? "").replace(/\{\{[^}]*\}\}/g, "").trim();
  return t.length > 160 ? `${t.slice(0, 160)}…` : t;
}

// src/frontend/store.ts
var REQUEST_TIMEOUT_MS = 15000;
var TYPING_TIMEOUT_MS = 120000;
function createStore(ctx) {
  const listeners = new Set;
  const pending = new Map;
  let seq = 0;
  const store = {
    ctx,
    state: null,
    typing: false,
    typingSince: 0,
    cards: null,
    cardsPermission: false,
    cardsLoaded: false,
    cardsError: null,
    perms: {},
    permsLoaded: false,
    lastError: null,
    updatedAt: 0,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    setState(state) {
      const previousThread = store.state?.thread;
      store.state = state;
      store.updatedAt = Date.now();
      store.lastError = null;
      if (store.typing) {
        const thread = state.thread;
        const last = thread[thread.length - 1];
        const prevLen = previousThread?.length ?? thread.length;
        const arrived = thread.length > prevLen && last && (last.role === "companion" || last.kind === "system");
        if (arrived || store.typingSince && Date.now() - store.typingSince > TYPING_TIMEOUT_MS) {
          store.typing = false;
          store.typingSince = 0;
        }
      }
      for (const fn of listeners) {
        try {
          fn();
        } catch (err) {
          console.error("[companion] listener failed", err);
        }
      }
    },
    bump() {
      for (const fn of listeners) {
        try {
          fn();
        } catch (err) {
          console.error("[companion] listener failed", err);
        }
      }
    },
    send(op, payload = {}) {
      const msg = { type: "req", id: `f${++seq}`, op, ...payload };
      ctx.sendToBackend(msg);
      if (op === "send_text") {
        store.typing = true;
        store.typingSince = Date.now();
        for (const fn of listeners)
          fn();
      }
    },
    request(op, payload = {}) {
      const id = `f${++seq}`;
      const msg = { type: "req", id, op, ...payload };
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          store.lastError = "The companion service did not answer. Is the extension enabled?";
          reject(new Error(store.lastError));
        }, REQUEST_TIMEOUT_MS);
        pending.set(id, { resolve, reject, timer });
        try {
          ctx.sendToBackend(msg);
        } catch (err) {
          clearTimeout(timer);
          pending.delete(id);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    },
    handleBackend(payload) {
      if (!payload || typeof payload !== "object")
        return;
      const msg = payload;
      if (msg.type === "state") {
        const state = msg.state;
        if (state && typeof state === "object" && Array.isArray(state.thread))
          store.setState(state);
        return;
      }
      if (msg.type === "res" && typeof msg.id === "string") {
        const entry = pending.get(msg.id);
        if (!entry)
          return;
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        entry.resolve(msg);
      }
    }
  };
  return store;
}
function localOffsetMin() {
  return -new Date().getTimezoneOffset();
}
function localZoneName() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

// src/frontend/styles.ts
var CSS = `
.ct-app {
  --ct-text: var(--lumiverse-text, #e8e8e8);
  --ct-muted: var(--lumiverse-text-muted, #a0a0a0);
  --ct-dim: var(--lumiverse-text-dim, #707070);
  --ct-bg: var(--lumiverse-bg, #141414);
  --ct-fill: var(--lumiverse-fill, #1f1f1f);
  --ct-subtle: var(--lumiverse-fill-subtle, #262626);
  --ct-elevated: var(--lumiverse-bg-elevated, #1b1b1b);
  --ct-border: var(--lumiverse-border, #333333);
  --ct-border-hover: var(--lumiverse-border-hover, #444444);
  --ct-accent: var(--lumiverse-accent, #3b82f6);
  --ct-accent-fg: var(--lumiverse-accent-fg, #ffffff);
  --ct-radius: var(--lumiverse-radius, 12px);
  --ct-success: var(--lumiverse-success, #22c55e);
  --ct-warning: var(--lumiverse-warning, #f59e0b);
  --ct-danger: var(--lumiverse-danger, #ef4444);
  --ct-font: var(--lumiverse-font-family, system-ui, -apple-system, "Segoe UI", sans-serif);
  display: flex; flex-direction: column;
  height: 100%; min-height: 420px; width: 100%;
  color: var(--ct-text); font-family: var(--ct-font); font-size: 14px; line-height: 1.45;
  box-sizing: border-box;
  -webkit-text-size-adjust: 100%;
}
.ct-app *, .ct-bubble-btn *, .ct-peek * { box-sizing: border-box; }
.ct-app button { font-family: inherit; }

/* ---------- shell ---------- */
.ct-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.ct-view { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; overscroll-behavior: contain; }
.ct-view:focus { outline: none; }
.ct-nav { display: flex; flex: none; border-top: 1px solid var(--ct-border); background: var(--ct-elevated); padding-bottom: env(safe-area-inset-bottom, 0); }
.ct-nav button { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 8px 0 7px; background: none; border: 0; color: var(--ct-muted); font-size: 11px; cursor: pointer; position: relative; }
.ct-nav button[aria-selected="true"] { color: var(--ct-accent); }
.ct-nav button:hover { color: var(--ct-text); }
.ct-nav .ct-nav-badge { position: absolute; top: 4px; left: calc(50% + 8px); min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: var(--ct-danger); color: #fff; font-size: 10px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
.ct-header { display: flex; align-items: center; gap: 10px; padding: 10px 12px 8px; flex: none; }
.ct-header .ct-name { font-weight: 600; font-size: 15px; }
.ct-header .ct-sub { font-size: 12px; color: var(--ct-muted); min-height: 16px; }
.ct-header .ct-grow { flex: 1; min-width: 0; }
.ct-iconbtn { width: 34px; height: 34px; border-radius: 50%; border: 1px solid transparent; background: transparent; color: var(--ct-muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex: none; }
.ct-iconbtn:hover { background: var(--ct-subtle); color: var(--ct-text); }
.ct-ava { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex: none; background: var(--ct-subtle); display: block; }
.ct-ava.ct-initials { display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: var(--ct-accent-fg); background: var(--ct-accent); }
.ct-ava.sm { width: 28px; height: 28px; font-size: 11px; flex: none; }
.ct-ava.lg { width: 48px; height: 48px; font-size: 16px; }
.ct-banner { margin: 0 12px 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--ct-border); background: var(--ct-subtle); font-size: 12.5px; color: var(--ct-muted); display: flex; gap: 8px; align-items: flex-start; }
.ct-banner.warn { border-color: var(--ct-warning); }
.ct-banner .ct-link { margin-left: auto; flex: none; }

/* ---------- thread ---------- */
.ct-thread { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.ct-msgs { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 8px 12px 10px; display: flex; flex-direction: column; -webkit-overflow-scrolling: touch; }
.ct-day { align-self: center; font-size: 11px; color: var(--ct-dim); margin: 12px 0 6px; padding: 2px 10px; background: var(--ct-subtle); border-radius: 999px; }
.ct-row { display: flex; align-items: flex-start; gap: 8px; margin-top: 3px; }
.ct-row.me { justify-content: flex-end; align-items: flex-end; }
.ct-col { display: flex; flex-direction: column; gap: 2px; max-width: 84%; min-width: 0; }
.ct-row.me .ct-col { align-items: flex-end; }
.ct-stack { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ct-stack.me { align-items: flex-end; }
.ct-bubble { padding: 8px 12px; border-radius: 16px; background: var(--ct-subtle); border: 1px solid var(--ct-border); color: var(--ct-text); line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
.ct-stack.them .ct-bubble:first-of-type { border-bottom-left-radius: 6px; }
.ct-bubble.me { background: var(--ct-accent); color: var(--ct-accent-fg); border-color: transparent; border-bottom-right-radius: 6px; }
.ct-stack.me .ct-bubble:last-of-type { border-bottom-right-radius: 6px; }
.ct-stack.me .ct-bubble:not(:last-of-type) { border-bottom-right-radius: 16px; }
.ct-meta { font-size: 10.5px; color: var(--ct-dim); margin-top: 2px; text-align: right; }
.ct-row.them .ct-meta { text-align: left; }
.ct-system { align-self: center; font-size: 12px; color: var(--ct-muted); text-align: center; padding: 6px 12px; margin: 6px 0; border: 1px dashed var(--ct-border); border-radius: 12px; max-width: 86%; }
.ct-empty { margin: auto; text-align: center; color: var(--ct-muted); padding: 28px 20px; max-width: 340px; display: flex; flex-direction: column; gap: 10px; align-items: center; }
.ct-empty h3 { margin: 0; font-size: 16px; color: var(--ct-text); }
.ct-empty p { margin: 0; font-size: 13px; }
.ct-typing { display: inline-flex; gap: 4px; align-items: center; padding: 4px 2px; }
.ct-typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--ct-muted); opacity: .4; animation: ct-blink 1.2s infinite ease-in-out; }
.ct-typing i:nth-child(2) { animation-delay: .2s; }
.ct-typing i:nth-child(3) { animation-delay: .4s; }
@keyframes ct-blink { 0%, 80%, 100% { opacity: .3; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
.ct-new { margin: 0 0 6px; align-self: center; font-size: 12px; color: var(--ct-accent); background: var(--ct-elevated); border: 1px solid var(--ct-border); border-radius: 999px; padding: 3px 12px; cursor: pointer; }
.ct-chips { display: flex; gap: 6px; padding: 4px 10px; overflow-x: auto; flex: none; scrollbar-width: none; }
.ct-chips::-webkit-scrollbar { display: none; }
.ct-chip { border: 1px solid var(--ct-border); border-radius: 999px; padding: 4px 10px; font-size: 12px; background: transparent; color: var(--ct-muted); cursor: pointer; white-space: nowrap; flex: none; }
.ct-chip:hover { color: var(--ct-text); border-color: var(--ct-border-hover); }
.ct-chip.active { color: var(--ct-accent); border-color: var(--ct-accent); }
.ct-composer { display: flex; gap: 8px; padding: 8px 10px calc(10px + env(safe-area-inset-bottom, 0)); border-top: 1px solid var(--ct-border); flex: none; background: var(--ct-bg); }
.ct-input { flex: 1; min-width: 0; padding: 9px 14px; border-radius: 999px; border: 1px solid var(--ct-border); background: var(--ct-fill); color: var(--ct-text); font: inherit; outline: none; }
.ct-input:focus { border-color: var(--ct-accent); }
.ct-input::placeholder { color: var(--ct-dim); }
.ct-send { width: 38px; height: 38px; border-radius: 50%; border: 0; background: var(--ct-accent); color: var(--ct-accent-fg); display: flex; align-items: center; justify-content: center; cursor: pointer; flex: none; }
.ct-send:disabled { opacity: .45; cursor: default; }
.ct-send:hover:not(:disabled) { filter: brightness(1.08); }

/* ---------- generic controls ---------- */
.ct-btn { border: 1px solid var(--ct-border); border-radius: 10px; padding: 7px 12px; background: var(--ct-subtle); color: var(--ct-text); font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.ct-btn:hover { border-color: var(--ct-border-hover); }
.ct-btn.primary { background: var(--ct-accent); color: var(--ct-accent-fg); border-color: transparent; }
.ct-btn.danger { color: var(--ct-danger); }
.ct-btn:disabled { opacity: .5; cursor: default; }
.ct-link { background: none; border: 0; padding: 0; color: var(--ct-accent); font: inherit; cursor: pointer; text-decoration: underline; }
.ct-section { padding: 4px 12px 12px; }
.ct-section h4 { margin: 14px 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--ct-dim); }
.ct-card { background: var(--ct-subtle); border: 1px solid var(--ct-border); border-radius: var(--ct-radius); padding: 10px 12px; margin-bottom: 8px; }
.ct-rowline { display: flex; align-items: center; gap: 10px; }
.ct-rowline .ct-grow { flex: 1; min-width: 0; }
/* Permission rows on top of Settings: what is off, and the one-tap fix. */
.ct-perm { display: flex; align-items: center; gap: 10px; border-color: var(--ct-warning); }
.ct-perm .ct-grow { flex: 1; min-width: 0; }
.ct-perm .ct-btn { flex: none; }
.ct-perms > .ct-hint .ct-link { font-size: 12px; }
/* Modals live outside the drawer, so their content carries the themed container itself. */
.ct-modal { height: auto; min-height: 0; font-size: 14px; }
.ct-modal .ct-field { margin: 6px 0; }
.ct-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ct-field { display: flex; flex-direction: column; gap: 4px; margin: 8px 0; }
.ct-field > label { font-size: 12px; color: var(--ct-muted); }
.ct-text, .ct-area, .ct-time, .ct-select { box-sizing: border-box; width: 100%; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--ct-border); background: var(--ct-fill); color: var(--ct-text); font: inherit; outline: none; }
.ct-text:focus, .ct-area:focus, .ct-time:focus, .ct-select:focus { border-color: var(--ct-accent); }
.ct-area { min-height: 96px; resize: vertical; }
.ct-hint { font-size: 12px; color: var(--ct-dim); }
.ct-toggle { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; }
.ct-toggle .ct-tlabel { flex: 1; min-width: 0; }
.ct-toggle .ct-tlabel small { display: block; color: var(--ct-dim); font-size: 11.5px; }
.ct-inline { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.ct-inline .ct-time { width: auto; }

/* ---------- today: meters ---------- */
.ct-meter { margin-bottom: 8px; }
.ct-meter .ct-top { display: flex; align-items: baseline; gap: 8px; }
.ct-meter .ct-top .ct-mname { font-weight: 600; }
.ct-meter .ct-top .ct-mval { margin-left: auto; font-variant-numeric: tabular-nums; color: var(--ct-muted); font-size: 13px; }
.ct-meter .ct-top .ct-mval.met { color: var(--ct-success); }
.ct-bar { height: 8px; border-radius: 4px; background: var(--ct-fill); border: 1px solid var(--ct-border); overflow: hidden; margin: 6px 0 8px; }
.ct-bar i { display: block; height: 100%; background: var(--ct-accent); border-radius: 4px; transition: width .4s ease; }
.ct-bar i.met { background: var(--ct-success); }
.ct-meter .ct-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.ct-meter .ct-actions .ct-mini { border: 1px solid var(--ct-border); border-radius: 999px; padding: 4px 11px; background: var(--ct-fill); color: var(--ct-text); font-size: 12.5px; cursor: pointer; }
.ct-meter .ct-actions .ct-mini:hover { border-color: var(--ct-accent); }
.ct-meter .ct-actions .ct-undo { margin-left: auto; }
.ct-meter .ct-mremind { font-size: 11.5px; color: var(--ct-dim); margin-top: 4px; }
.ct-nudge-line { font-size: 12px; color: var(--ct-dim); padding: 2px 0 8px; }
.ct-nudge-line b { color: var(--ct-muted); font-weight: 600; }
.ct-nudge-line .ct-link { font-size: 12px; }

/* ---------- today: tasks ---------- */
.ct-addtask { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
.ct-addtask .ct-addrow { display: flex; gap: 6px; }
.ct-addtask .ct-addopts { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.ct-addtask .ct-addopts .ct-select, .ct-addtask .ct-addopts .ct-time { width: auto; padding: 6px 8px; font-size: 13px; }
.ct-task { display: flex; align-items: center; gap: 10px; padding: 8px 10px; margin-bottom: 6px; background: var(--ct-subtle); border: 1px solid var(--ct-border); border-radius: var(--ct-radius); }
.ct-task.done { opacity: .6; }
.ct-task .ct-check { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--ct-border-hover); background: transparent; display: inline-flex; align-items: center; justify-content: center; color: transparent; cursor: pointer; flex: none; padding: 0; }
.ct-task .ct-check:hover { border-color: var(--ct-accent); }
.ct-task.done .ct-check { background: var(--ct-success); border-color: var(--ct-success); color: #fff; }
.ct-task.done .ct-title { text-decoration: line-through; }
.ct-task .ct-title { flex: 1; min-width: 0; text-align: left; background: none; border: 0; color: var(--ct-text); font: inherit; cursor: pointer; padding: 0; overflow-wrap: anywhere; }
.ct-task .ct-due { font-size: 11.5px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--ct-border); color: var(--ct-muted); white-space: nowrap; }
.ct-task .ct-due.overdue { color: var(--ct-danger); border-color: var(--ct-danger); }
.ct-task .ct-due.soon { color: var(--ct-warning); border-color: var(--ct-warning); }
.ct-task .ct-due.today { color: var(--ct-accent); border-color: var(--ct-accent); }
.ct-task .ct-iconbtn { color: var(--ct-dim); }
.ct-weekdays { display: flex; gap: 4px; }
.ct-weekdays button { width: 30px; height: 30px; border-radius: 50%; border: 1px solid var(--ct-border); background: var(--ct-fill); color: var(--ct-muted); font-size: 11px; cursor: pointer; }
.ct-weekdays button.on { background: var(--ct-accent); color: var(--ct-accent-fg); border-color: var(--ct-accent); }
.ct-weekdays th { font-size: 10.5px; color: var(--ct-dim); font-weight: 500; padding: 2px; text-align: center; }
.ct-weektable { border-collapse: collapse; }
.ct-history { display: flex; gap: 3px; margin-top: 6px; flex-wrap: wrap; }
.ct-history i { width: 14px; height: 14px; border-radius: 3px; background: var(--ct-fill); border: 1px solid var(--ct-border); }
.ct-history i.on { background: var(--ct-success); border-color: var(--ct-success); }

/* ---------- floating bubble ---------- */
.ct-fab { position: relative; width: 100%; height: 100%; pointer-events: none; font-family: var(--ct-font, system-ui, sans-serif); }
.ct-bubble-btn { pointer-events: auto; position: absolute; right: 4px; bottom: 4px; width: 54px; height: 54px; border-radius: 50%; border: 2px solid var(--lumiverse-border, #333); background: var(--lumiverse-accent, #3b82f6); color: var(--lumiverse-accent-fg, #fff); display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.35); transition: transform .15s ease; padding: 0; overflow: visible; }
.ct-bubble-btn:hover { transform: scale(1.06); }
.ct-bubble-btn .ct-ava { width: 100%; height: 100%; }
.ct-bubble-btn .ct-fabicon { width: 26px; height: 26px; }
.ct-bubble-btn.ct-pulse { animation: ct-pulse 1.4s ease-out 2; }
@keyframes ct-pulse { 0% { box-shadow: 0 0 0 0 rgba(239,68,68,.7), 0 4px 14px rgba(0,0,0,.35); } 100% { box-shadow: 0 0 0 16px rgba(239,68,68,0), 0 4px 14px rgba(0,0,0,.35); } }
.ct-bubble-badge { position: absolute; top: -4px; right: -2px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--ct-danger, #ef4444); color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; border: 2px solid var(--lumiverse-bg, #141414); pointer-events: none; }
.ct-peek { pointer-events: none; position: absolute; right: 0; bottom: 66px; width: 236px; max-width: calc(100vw - 24px); background: var(--lumiverse-bg-elevated, #1b1b1b); color: var(--lumiverse-text, #e8e8e8); border: 1px solid var(--lumiverse-border, #333); border-radius: 14px 14px 4px 14px; padding: 9px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.4); font-size: 13px; line-height: 1.4; opacity: 0; transform: translateY(6px); transition: opacity .2s ease, transform .2s ease; }
.ct-peek.show { opacity: 1; transform: translateY(0); }
.ct-peek .ct-peekname { font-size: 11px; color: var(--lumiverse-text-muted, #a0a0a0); margin-bottom: 2px; }
.ct-peek .ct-peektext { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ct-fabpanel { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--lumiverse-bg, #141414); color: var(--lumiverse-text, #e8e8e8); border: 1px solid var(--lumiverse-border, #333); border-radius: 16px; overflow: hidden; box-shadow: 0 12px 40px rgba(0,0,0,.5); pointer-events: auto; }
`;

// src/frontend/today.ts
var WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
var WEEKDAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var lastQuick = new Map;
function addDays(key, days) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}
function mountToday(store, opts = {}) {
  const el = h("div", { class: "ct-view ct-today", tabindex: "-1" });
  const send = (op, payload = {}) => store.send(op, payload);
  function meterCard(state, meter, today) {
    const value = meterValue(state, meter.id, today);
    const hasGoal = meter.goal > 0;
    const met = hasGoal && value >= meter.goal;
    const pct = hasGoal ? Math.min(100, value / meter.goal * 100) : 0;
    const actions = h("div", { class: "ct-actions" });
    for (const q of Array.from(new Set(meter.quick))) {
      const b = button(`Log ${q} ${meter.unit}`, { class: "ct-mini" }, `+${fmtAmount(q)}`);
      b.addEventListener("click", () => {
        lastQuick.set(meter.id, q);
        send("add_log", { meterId: meter.id, amount: q });
      });
      actions.append(b);
    }
    const last = lastQuick.get(meter.id) ?? meter.quick[0] ?? 1;
    const undo = button(`Remove ${last} ${meter.unit}`, { class: "ct-mini ct-undo" }, `−${fmtAmount(last)}`);
    undo.addEventListener("click", () => send("add_log", { meterId: meter.id, amount: -last }));
    actions.append(undo);
    const history = h("div", { class: "ct-history", "aria-label": "Last 7 days" });
    for (let i = 6;i >= 0; i--) {
      const key = addDays(today, -i);
      const v = meterValue(state, meter.id, key);
      const on = hasGoal ? v >= meter.goal : v > 0;
      history.append(h("i", { class: on ? "on" : "", title: `${fmtShortDay(key, today, state.schedule.tzOffsetMin)}: ${fmtAmount(v)} ${meter.unit}` }));
    }
    const name = button(`Edit ${meter.name}`, { class: "ct-mname", title: "Edit tracker" }, meter.name);
    name.addEventListener("click", () => editMeter(store, state, meter));
    return h("div", { class: "ct-card ct-meter" }, h("div", { class: "ct-top" }, h("span", { "aria-hidden": "true" }, meter.icon), name, h("span", { class: `ct-mval${met ? " met" : ""}` }, hasGoal ? `${fmtAmount(value)} / ${fmtAmount(meter.goal)} ${meter.unit}` : `${fmtAmount(value)} ${meter.unit}`)), hasGoal ? h("div", { class: "ct-bar", role: "progressbar", "aria-valuenow": Math.round(value), "aria-valuemin": 0, "aria-valuemax": Math.round(meter.goal), "aria-label": meter.name }, h("i", { class: met ? "met" : "", style: `width:${pct}%` })) : null, actions, history, meter.remindHours > 0 ? h("div", { class: "ct-mremind" }, `Nudges every ${meter.remindHours} h until the goal`) : null);
  }
  function taskRow(state, task, today) {
    const now = Date.now();
    const off = state.schedule.tzOffsetMin;
    const doneToday = isCompletedOn(task, today) || task.done;
    const status = taskStatus(task, now, off, today);
    const due = task.dueTime ? h("span", { class: `ct-due ${status === "overdue" ? "overdue" : status === "today" ? "today" : ""}` }, task.dueTime) : task.dueDate ? h("span", { class: `ct-due ${status === "overdue" ? "overdue" : ""}` }, fmtShortDay(task.dueDate, today, off)) : null;
    const repeat = task.repeat === "daily" ? "↻" : task.repeat === "weekly" ? "↻ᵂ" : null;
    const check = button(doneToday ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`, {
      class: "ct-check",
      role: "checkbox",
      "aria-checked": doneToday ? "true" : "false"
    }, h("span", { html: ICONS.check }));
    check.addEventListener("click", () => send("update_task", { id: task.id, done: !doneToday }));
    const title = button(`Edit "${task.title}"`, { class: "ct-title" }, task.title);
    title.addEventListener("click", () => editTask(store, task));
    return h("div", { class: `ct-task${doneToday ? " done" : ""}` }, check, title, due, repeat ? h("span", { class: "ct-due", title: task.repeat === "daily" ? "Daily" : "Weekly", style: "border:0;padding:0" }, repeat) : null);
  }
  function addTaskForm(today) {
    const title = h("input", { class: "ct-text", type: "text", placeholder: "Add a task… e.g. Call the dentist", "aria-label": "Task title", maxlength: "160" });
    const date = h("input", { class: "ct-time", type: "date", value: today, "aria-label": "Due date" });
    const time = h("input", { class: "ct-time", type: "time", "aria-label": "Due time (optional)" });
    const repeat = h("select", { class: "ct-select", "aria-label": "Repeat" }, h("option", { value: "none" }, "Once"), h("option", { value: "daily" }, "Daily"), h("option", { value: "weekly" }, "Weekly"));
    const add = button("Add task", { class: "ct-btn primary" }, h("span", { html: ICONS.plus }), "Add");
    const someday = button("Add without a date (someday)", { class: "ct-link", style: "font-size:12.5px" }, "no date");
    const submit = (noDate) => {
      const text = title.value.trim();
      if (!text) {
        title.focus();
        return;
      }
      const rep = repeat.value;
      send("add_task", {
        title: text,
        dueDate: rep !== "none" || noDate ? null : date.value || null,
        dueTime: time.value || null,
        repeat: rep
      });
      title.value = "";
      time.value = "";
      repeat.value = "none";
      title.focus();
    };
    add.addEventListener("click", () => submit(false));
    someday.addEventListener("click", () => submit(true));
    title.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit(false);
      }
    });
    const opts2 = h("div", { class: "ct-addopts" }, date, time, repeat, someday);
    return h("div", { class: "ct-addtask" }, h("div", { class: "ct-addrow" }, title, add), opts2);
  }
  function nudgeCard(state) {
    const n = state.nudges;
    const today = localDateKey(Date.now(), state.schedule.tzOffsetMin);
    if (n.snoozedUntil > Date.now()) {
      const resume = button("Resume nudges now", { class: "ct-link" }, "resume");
      resume.addEventListener("click", () => send("snooze", { minutes: 0 }));
      return h("div", { class: "ct-card ct-nudge-line" }, h("b", {}, `Paused · ${fmtDuration(n.snoozedUntil - Date.now())} left`), " · ", resume);
    }
    if (!n.enabled) {
      const turnOn = button("Turn nudges on", { class: "ct-link" }, "turn on");
      turnOn.addEventListener("click", () => send("set_settings", { patch: { nudges: { enabled: true } } }));
      return h("div", { class: "ct-card ct-nudge-line" }, h("b", {}, "Nudges are off"), " · ", turnOn);
    }
    const items = [];
    if (n.morningCheckIn)
      items.push(`morning ${state.schedule.morningSentOn === today ? "✓" : n.morningTime}`);
    if (n.eveningRecap)
      items.push(`recap ${state.schedule.recapSentOn === today ? "✓" : n.recapTime}`);
    if (n.spontaneous)
      items.push(`next check-in in ~${fmtDuration(Math.max(0, state.schedule.nextSpontaneousAt - Date.now()))}`);
    items.push(`quiet ${n.quietStart}–${n.quietEnd}`);
    return h("div", { class: "ct-card ct-nudge-line" }, h("b", {}, "Nudges on"), ` · ${items.join(" · ")}`);
  }
  function render() {
    const state = store.state;
    if (!state) {
      el.replaceChildren(h("div", { class: "ct-empty" }, h("h3", {}, "Connecting…"), h("p", {}, "Waiting for the companion service.")));
      return;
    }
    const now = Date.now();
    const off = state.schedule.tzOffsetMin;
    const today = localDateKey(now, off);
    el.replaceChildren();
    const doneToday = state.tasks.filter((t) => isCompletedOn(t, today));
    const open = state.tasks.filter((t) => !t.done && !isCompletedOn(t, today) && !(t.repeat === "none" && t.dueDate && t.dueDate > today));
    el.append(h("div", { class: "ct-header" }, h("div", { class: "ct-grow" }, h("div", { class: "ct-name" }, fmtDay(today, today)), h("div", { class: "ct-sub" }, `${doneToday.length} task${doneToday.length === 1 ? "" : "s"} done today · ${open.length} open`))));
    const nudge = nudgeCard(state);
    if (nudge)
      el.append(h("div", { class: "ct-section" }, nudge));
    const trackers = h("div", { class: "ct-section" }, h("h4", {}, "Trackers"));
    for (const meter of state.meters)
      trackers.append(meterCard(state, meter, today));
    const addMeter = button("Add a tracker", { class: "ct-btn" }, h("span", { html: ICONS.plus }), "Add a tracker");
    addMeter.addEventListener("click", () => editMeter(store, state, null));
    trackers.append(addMeter);
    el.append(trackers);
    const rank = (t) => {
      const s = taskStatus(t, now, off, today);
      return s === "overdue" ? 0 : s === "today" ? 1 : s === "upcoming" ? 2 : 3;
    };
    const sorted = [...open].sort((a, b) => rank(a) - rank(b) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99"));
    const tasks = h("div", { class: "ct-section" }, h("h4", {}, "Tasks"));
    tasks.append(addTaskForm(today));
    if (!sorted.length)
      tasks.append(h("p", { class: "ct-hint" }, doneToday.length ? "Everything on the list is done. \uD83C\uDF89" : "Nothing on the list yet. Add what you need to get done."));
    for (const t of sorted)
      tasks.append(taskRow(state, t, today));
    if (doneToday.length) {
      const toggle = button(`Show ${doneToday.length} completed tasks`, { class: "ct-link", style: "margin: 4px 0" }, `${doneToday.length} completed`);
      const list = h("div", { style: "display:none" });
      for (const t of doneToday)
        list.append(taskRow(state, t, today));
      toggle.addEventListener("click", () => {
        const show = list.style.display === "none";
        list.style.display = show ? "" : "none";
        toggle.textContent = show ? "Hide completed" : `${doneToday.length} completed`;
      });
      tasks.append(toggle, list);
    }
    el.append(tasks);
  }
  const unsub = store.subscribe(render);
  render();
  return { el, destroy: unsub };
}
function field(label, control) {
  return h("div", { class: "ct-field" }, h("label", {}, label), control);
}
function numberInput(value, step = 1, min = 0, label = "") {
  return h("input", { class: "ct-text", type: "number", value: String(value), step: String(step), min: String(min), "aria-label": label });
}
function editMeter(store, state, meter) {
  const modal = store.ctx.ui.showModal({ title: meter ? `Edit ${meter.name}` : "New tracker", width: 380 });
  const name = h("input", { class: "ct-text", type: "text", value: meter?.name ?? "", placeholder: "e.g. Steps, Reading", maxlength: "40" });
  const unit = h("input", { class: "ct-text", type: "text", value: meter?.unit ?? "×", placeholder: "unit: steps, pages, min…", maxlength: "12" });
  const goal = numberInput(meter?.goal ?? 1, 1, 0, "Daily goal");
  const quick = numberInput(meter?.quick[0] ?? 1, 0.5, 0.1, "Quick add amount");
  const remind = numberInput(meter?.remindHours ?? 0, 0.5, 0, "Remind every N hours");
  const icon = h("input", { class: "ct-text", type: "text", value: meter?.icon ?? "\uD83D\uDCCA", maxlength: "4" });
  const save = button("Save tracker", { class: "ct-btn primary" }, "Save");
  save.addEventListener("click", () => {
    const patch = {
      name: name.value.trim() || undefined,
      unit: unit.value.trim() || undefined,
      goal: Number(goal.value),
      step: Number(quick.value),
      remindHours: Number(remind.value),
      icon: icon.value.trim() || undefined
    };
    if (meter)
      store.send("update_meter", { id: meter.id, patch });
    else
      store.send("add_meter", patch);
    modal.dismiss();
  });
  const del = button("Delete tracker", { class: "ct-btn danger" }, "Delete");
  del.addEventListener("click", () => {
    if (meter)
      store.send("delete_meter", { id: meter.id });
    modal.dismiss();
  });
  modal.root.append(h("div", { class: "ct-app ct-modal" }, h("p", { class: "ct-hint" }, "Counts something every day. A goal gives a progress bar and nudges."), field("Name", name), h("div", { class: "ct-grid2" }, field("Unit", unit), field("Icon", icon)), h("div", { class: "ct-grid2" }, field("Daily goal (0 = none)", goal), field("Quick-add amount", quick)), field("Remind every N hours while below goal (0 = never)", remind), h("div", { class: "ct-inline", style: "justify-content:space-between;margin-top:10px" }, meter && !meter.builtIn ? del : h("span"), save)));
  name.focus();
}
function editTask(store, task) {
  const modal = store.ctx.ui.showModal({ title: "Edit task", width: 380 });
  const title = h("input", { class: "ct-text", type: "text", value: task.title, maxlength: "160" });
  const date = h("input", { class: "ct-time", type: "date", value: task.repeat === "none" ? task.dueDate ?? "" : "" });
  const time = h("input", { class: "ct-time", type: "time", value: task.dueTime ?? "" });
  const repeat = h("select", { class: "ct-select" }, h("option", { value: "none", selected: task.repeat === "none" ? "" : undefined }, "Once"), h("option", { value: "daily", selected: task.repeat === "daily" ? "" : undefined }, "Daily"), h("option", { value: "weekly", selected: task.repeat === "weekly" ? "" : undefined }, "Weekly"));
  const weekdays = new Set(task.weekdays);
  const chips = h("div", { class: "ct-weekdays" });
  WEEKDAY_SHORT.forEach((label, i) => {
    const b = button(WEEKDAY_LABEL[i], { class: weekdays.has(i) ? "on" : "", "aria-pressed": weekdays.has(i) ? "true" : "false" }, label);
    b.addEventListener("click", () => {
      if (weekdays.has(i))
        weekdays.delete(i);
      else
        weekdays.add(i);
      b.classList.toggle("on", weekdays.has(i));
      b.setAttribute("aria-pressed", weekdays.has(i) ? "true" : "false");
    });
    chips.append(b);
  });
  const weeklyWrap = h("div", { class: "ct-field", style: "display:none" }, h("label", {}, "On days"), chips);
  const sync = () => {
    weeklyWrap.style.display = repeat.value === "weekly" ? "" : "none";
    date.disabled = repeat.value !== "none";
    if (date.disabled)
      date.value = "";
  };
  repeat.addEventListener("change", sync);
  sync();
  const save = button("Save task", { class: "ct-btn primary" }, "Save");
  save.addEventListener("click", () => {
    store.send("update_task", {
      id: task.id,
      patch: {
        title: title.value.trim() || task.title,
        dueDate: repeat.value === "none" ? date.value || null : null,
        dueTime: time.value || null,
        repeat: repeat.value,
        weekdays: [...weekdays]
      }
    });
    modal.dismiss();
  });
  const del = button("Delete task", { class: "ct-btn danger" }, "Delete");
  del.addEventListener("click", () => {
    store.send("delete_task", { id: task.id });
    modal.dismiss();
  });
  const hint = task.repeat === "none" ? 'Leave the date empty for "someday". A time makes the reminder arrive at that time.' : 'Repeating tasks reset every day (or week) and count toward "tasks done".';
  modal.root.append(h("div", { class: "ct-app ct-modal" }, field("Title", title), h("div", { class: "ct-inline" }, field("Due date", date), field("Time", time)), field("Repeat", repeat), weeklyWrap, h("p", { class: "ct-hint" }, hint), h("div", { class: "ct-inline", style: "justify-content:space-between;margin-top:10px" }, del, save)));
  title.focus();
}

// src/frontend/index.ts
var GUIDE = `# Companion Texts

Turn a character card into a companion who texts you like a friend in your corner.

## Texts
A messaging thread with your companion. They reply in character, and you can just say things like "just drank a glass" or "I finished the report" and they will log it (when *Update trackers from chat* is on).

## Today
- **Trackers**: water and tasks done come built in; add more (steps, reading, meds…). Each has a daily goal, quick-add buttons and a 7-day strip.
- **Tasks**: one-off or repeating, optional due time. Tick them off, or let the companion do it from chat.

## Settings
Pick the companion (a character card or a custom description), what they call you, and how they play the role. Then tune nudges.

## When will they text first?
The backend runs a one-minute scheduler:
- **Task reminders** at the due time, three hours after it's missed, and once in the evening if still open
- **Tracker reminders** when water (or another tracker) is below goal for a while
- **Morning check-in** and **evening recap**
- **Spontaneous texts** at random, within the gap you set
- **Reactions** when you finish a task

Quiet hours, a daily cap, and **Snooze nudges** (chips under the thread) keep it civil. If the app is in the background, texts arrive as push notifications once notifications are enabled in Settings.

## Permissions
Lumiverse asks before an extension may text, read your cards or send notifications, and it never switches these on by itself. The first time, open **Settings** in this tab and tap **Allow** next to whatever is off — that opens Lumiverse's own permission dialog, once each. The same switches live under **Extensions → Companion Texts → Permissions** (*Enable All*).
- *Generation* — required for any texting
- *Characters* — to pick from your card library
- *Push notification* — alerts while the app is in the background
- *UI panels* — the floating bubble (allowed automatically)
`;
function setup(ctx) {
  ctx.deferReady();
  const removeStyle = ctx.dom.addStyle(CSS);
  const store = createStore(ctx);
  let view = "texts";
  let current = null;
  const tab = ctx.ui.registerDrawerTab({
    id: "companion_texts",
    title: "Companion Texts",
    shortName: "Texts",
    headerTitle: "Companion",
    description: "Text your companion; tasks, water and habit nudges",
    keywords: ["companion", "texts", "nudge", "reminder", "water", "tasks", "habit", "tracker", "life"],
    iconSvg: ICONS.chat,
    guide: { title: "Companion Texts", markdown: GUIDE }
  });
  const tabActive = () => {
    try {
      const s = ctx.ui.events.getDrawerState();
      return s.open && s.tabId === tab.tabId;
    } catch {
      return true;
    }
  };
  const threadVisible = () => tabActive() && view === "texts" && document.visibilityState === "visible";
  const app = h("div", { class: "ct-app" });
  const main = h("div", { class: "ct-main" });
  const nav = h("div", { class: "ct-nav", role: "tablist", "aria-label": "Companion sections" });
  app.append(main, nav);
  tab.root.append(app);
  const navButtons = {};
  const navBadges = {};
  const defs = [
    ["texts", "Texts", ICONS.chat],
    ["today", "Today", ICONS.list],
    ["settings", "Settings", ICONS.gear]
  ];
  for (const [key, label, icon] of defs) {
    const badge = h("span", { class: "ct-nav-badge", style: "display:none" });
    const b = h("button", { type: "button", role: "tab", "aria-selected": key === view ? "true" : "false" }, h("span", { html: icon, "aria-hidden": "true" }), label, badge);
    b.addEventListener("click", () => go(key));
    nav.append(b);
    navButtons[key] = b;
    navBadges[key] = badge;
  }
  function go(next) {
    view = next;
    current?.destroy();
    current = next === "texts" ? mountThread(store, { isVisible: threadVisible, onNavigate: go }) : next === "today" ? mountToday(store, { onNavigate: go }) : mountSettings(store);
    main.replaceChildren(current.el);
    for (const k of Object.keys(navButtons)) {
      navButtons[k].setAttribute("aria-selected", k === next ? "true" : "false");
    }
    if (next === "texts")
      store.send("mark_read");
  }
  go("texts");
  const bubble = createBubble(store, {
    isTabThreadVisible: threadVisible,
    openTab: () => tab.activate()
  });
  const markReadIfVisible = () => {
    const state = store.state;
    if (state && unreadCount(state) > 0 && threadVisible())
      store.send("mark_read");
  };
  const unsubStore = store.subscribe(() => {
    const state = store.state;
    const unread = state ? unreadCount(state) : 0;
    try {
      tab.setBadge(unread > 0 ? String(Math.min(unread, 99)) : null);
    } catch {}
    navBadges.texts.textContent = unread > 99 ? "99+" : String(unread);
    navBadges.texts.style.display = unread > 0 ? "" : "none";
    bubble.refresh();
    markReadIfVisible();
  });
  const unsubBackend = ctx.onBackendMessage((payload) => store.handleBackend(payload));
  const recheckAccess = () => {
    if (missingPermissions(store).length)
      refreshAccess(store);
  };
  const unsubActivate = tab.onActivate(() => {
    markReadIfVisible();
    recheckAccess();
  });
  const unsubDrawer = ctx.ui.events.onDrawerChange(() => {
    markReadIfVisible();
    recheckAccess();
  });
  const hello = () => store.send("hello", { tzOffsetMin: localOffsetMin(), tzName: localZoneName() });
  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      hello();
      refreshAccess(store);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("focus", onVisibility);
  const resync = setInterval(() => {
    if (document.visibilityState === "visible" && tabActive()) {
      hello();
      refreshAccess(store);
    }
  }, 5 * 60000);
  ctx.ready();
  hello();
  refreshAccess(store);
  store.request("get_state").catch(() => {
    return;
  });
  return () => {
    clearInterval(resync);
    current?.destroy();
    current = null;
    bubble.destroy();
    unsubStore();
    unsubBackend();
    unsubActivate();
    unsubDrawer();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("focus", onVisibility);
    removeStyle();
    tab.destroy();
  };
}
export {
  setup
};
