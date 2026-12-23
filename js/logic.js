/*
 * logic.js — dates, days, history and streak. No screen code here.
 *
 * A "day key" is the phone's LOCAL date as text: "2026-03-05".
 * For testing you can replace the current date:  Logic.setNow(() => new Date(2026, 0, 10, 22, 0));
 * and go back to the real clock with:            Logic.setNow(null);
 */
(function (root) {
  'use strict';

  const SCHEMA = 1;
  const PRAYER_COLOR = '#FFD84D';
  // Every colour here keeps white text readable (contrast 4.5:1 or more).
  const PALETTE = [
    '#B91C1C', '#C2410C', '#B45309', '#15803D', '#0F766E',
    '#0E7490', '#4338CA', '#7C3AED', '#BE185D', '#475569'
  ];
  const ICONS = [
    'prayer', 'exercise', 'sport', 'sleep', 'book', 'water',
    'food', 'work', 'heart', 'walk', 'pen', 'star', 'check'
  ];
  const MAX_STARS = 3;

  let nowFn = null;
  const now = () => (nowFn ? nowFn() : new Date());
  const setNow = (fn) => { nowFn = fn; };

  // ---------- Dates ----------
  const pad = (n) => String(n).padStart(2, '0');
  // Never use toISOString() for a day: it converts to UTC and can give the wrong date.
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dayKey(now());
  // Noon avoids problems when the clock changes for summer time.
  const parseKey = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  };
  const isKey = (key) =>
    typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && dayKey(parseKey(key)) === key;
  const addDays = (key, n) => {
    const d = parseKey(key);
    d.setDate(d.getDate() + n);
    return dayKey(d);
  };
  const weekday = (key) => parseKey(key).getDay(); // 0 = Sunday
  const weekStart = (key) => addDays(key, -((weekday(key) + 6) % 7)); // Monday

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const colorFor = (icon, color) => (icon === 'prayer' ? PRAYER_COLOR : color);

  // ---------- State ----------
  function defaultState(todayKey = today()) {
    const all = [0, 1, 2, 3, 4, 5, 6];
    const make = (id, name, icon, color) => ({ id, name, icon, color, days: all.slice() });
    return {
      schema: SCHEMA,
      startDate: todayKey,
      lastSeen: todayKey,
      settings: { planTime: '21:00', motto: 'خطوة صغيرة كل يوم تصنع فرقًا كبيرًا.' },
      essentials: [
        make('prayer', 'الصلاة', 'prayer', PRAYER_COLOR),
        make('exercise', 'التمارين', 'exercise', '#C2410C'),
        make('sport', 'الرياضة', 'sport', '#15803D'),
        make('sleep', 'النوم', 'sleep', '#4338CA')
      ],
      days: {}
    };
  }

  // ---------- Day records (the history snapshots) ----------
  const fromTemplate = (t) => ({
    id: t.id, sourceId: t.id, type: 'essential',
    name: t.name, color: colorFor(t.icon, t.color), icon: t.icon,
    done: false, starred: false
  });

  const scheduled = (state, key) => state.essentials.filter((t) => t.days.includes(weekday(key)));

  const buildDay = (state, key) => ({
    tasks: scheduled(state, key).map(fromTemplate),
    reviewed: false, planned: false, note: ''
  });

  // Look at a day without saving it.
  const peekDay = (state, key) => state.days[key] || buildDay(state, key);

  // Get a day and keep it in the state.
  function getDay(state, key) {
    if (!state.days[key]) state.days[key] = buildDay(state, key);
    return state.days[key];
  }

  // After essential tasks change: update today and future days only. Past days stay as they were.
  function syncFuture(state, todayKey = today()) {
    Object.keys(state.days).forEach((key) => {
      if (key < todayKey) return;
      const day = state.days[key];
      const old = new Map(day.tasks.filter((t) => t.type === 'essential').map((t) => [t.sourceId, t]));
      const essentials = scheduled(state, key).map((t) => {
        const fresh = fromTemplate(t);
        const before = old.get(t.id);
        if (before) { fresh.done = before.done; fresh.starred = before.starred; }
        return fresh;
      });
      day.tasks = essentials.concat(day.tasks.filter((t) => t.type === 'once'));
    });
  }

  // Create a record for today and for every day that passed while the app was closed.
  function catchUp(state, todayKey = today()) {
    let key = state.lastSeen;
    // The limit protects against a phone clock set far in the future.
    for (let i = 0; i < 1000 && key < todayKey; i++) {
      key = addDays(key, 1);
      getDay(state, key);
    }
    getDay(state, todayKey);
    if (todayKey > state.lastSeen) state.lastSeen = todayKey;
    return state;
  }

  // ---------- Reading a day ----------
  function progress(day) {
    const total = day.tasks.length;
    const done = day.tasks.filter((t) => t.done).length;
    let percent = null; // null means "no tasks"
    if (total) percent = done === total ? 100 : Math.min(99, Math.round((done / total) * 100));
    return { total, done, percent };
  }

  const isOpen = (t) => !t.done && !t.movedTo;

  // Starred first; otherwise keep the original order.
  const ordered = (tasks) => tasks.filter((t) => t.starred).concat(tasks.filter((t) => !t.starred));

  function nextTask(day) {
    const open = day.tasks.filter(isOpen);
    return open.find((t) => t.starred && t.type === 'essential') ||
      open.find((t) => t.starred) ||
      open.find((t) => t.type === 'essential') ||
      open[0] || null;
  }

  // ---------- Changing tasks ----------
  const findTask = (state, key, id) => getDay(state, key).tasks.find((t) => t.id === id);

  function toggle(state, key, id) {
    const t = findTask(state, key, id);
    if (!t || t.movedTo) return null;
    t.done = !t.done;
    if (t.done) delete t.left;
    return t;
  }

  // Returns false when 3 tasks are already starred.
  function toggleStar(state, key, id) {
    const day = getDay(state, key);
    const t = day.tasks.find((x) => x.id === id);
    if (!t) return false;
    if (!t.starred && day.tasks.filter((x) => x.starred && !x.movedTo).length >= MAX_STARS) return false;
    t.starred = !t.starred;
    return true;
  }

  function addOnce(state, key, name, color) {
    const task = { id: uid(), type: 'once', name, color, icon: 'check', done: false, starred: false };
    getDay(state, key).tasks.push(task);
    return task;
  }

  function removeOnce(state, key, id, todayKey = today()) {
    if (key < todayKey || !state.days[key]) return false;
    const day = state.days[key];
    const before = day.tasks.length;
    day.tasks = day.tasks.filter((t) => !(t.id === id && t.type === 'once' && !t.movedTo));
    return day.tasks.length < before;
  }

  const pendingOnce = (day) => day.tasks.filter((t) => t.type === 'once' && isOpen(t));

  // The original stays in its day as "moved" (not done); a copy goes to the new date.
  function moveTask(state, fromKey, id, toKey, todayKey = today()) {
    const t = findTask(state, fromKey, id);
    if (!t || t.type !== 'once' || !isOpen(t)) return false;
    if (!isKey(toKey) || toKey < todayKey || toKey <= fromKey) return false;
    getDay(state, toKey).tasks.push({
      id: uid(), type: 'once', name: t.name, color: t.color, icon: t.icon, done: false, starred: false
    });
    t.movedTo = toKey;
    delete t.left;
    return true;
  }

  function leaveTask(state, key, id) {
    const t = findTask(state, key, id);
    if (t && t.type === 'once' && isOpen(t)) t.left = true;
  }

  // ---------- Essential tasks ----------
  function saveEssential(state, data, todayKey = today()) {
    const task = {
      id: data.id || uid(), name: data.name, icon: data.icon,
      color: colorFor(data.icon, data.color), days: data.days.slice().sort()
    };
    const i = state.essentials.findIndex((t) => t.id === task.id);
    if (i >= 0) state.essentials[i] = task; else state.essentials.push(task);
    syncFuture(state, todayKey);
    return task;
  }

  function deleteEssential(state, id, todayKey = today()) {
    state.essentials = state.essentials.filter((t) => t.id !== id);
    syncFuture(state, todayKey);
  }

  // ---------- Review ----------
  const needsReview = (day) => !day.reviewed && day.tasks.some(isOpen);

  // Past days waiting for review, newest first.
  const reviewQueue = (state, todayKey = today()) =>
    Object.keys(state.days)
      .filter((k) => k < todayKey && needsReview(state.days[k]))
      .sort()
      .reverse();

  const finishReview = (state, keys) => keys.forEach((k) => { getDay(state, k).reviewed = true; });

  function shouldPromptPlan(state, date = now()) {
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    const tomorrow = state.days[addDays(dayKey(date), 1)];
    return time >= state.settings.planTime && !(tomorrow && tomorrow.planned);
  }

  // ---------- Streak and weekly summary ----------
  // Consecutive days with all essential tasks done. Days with none are ignored.
  // An unfinished today does not break the streak yet.
  function streak(state, todayKey = today()) {
    let count = 0;
    for (let key = todayKey; key >= state.startDate; key = addDays(key, -1)) {
      const day = state.days[key];
      if (!day) continue;
      const essentials = day.tasks.filter((t) => t.type === 'essential');
      if (!essentials.length) continue;
      if (essentials.every((t) => t.done)) count++;
      else if (key !== todayKey) break;
    }
    return count;
  }

  function weekSummary(state, anyKey, todayKey = today()) {
    const start = weekStart(anyKey);
    let done = 0;
    let total = 0;
    const missed = new Map();
    for (let i = 0; i < 7; i++) {
      const key = addDays(start, i);
      const day = state.days[key];
      if (!day || key > todayKey) continue;
      const p = progress(day);
      done += p.done;
      total += p.total;
      if (key === todayKey) continue; // today is not "missed" yet
      day.tasks.filter((t) => !t.done).forEach((t) => {
        const id = t.type === 'essential' ? 'e:' + t.sourceId : 'o:' + t.name;
        const item = missed.get(id) || { name: t.name, count: 0 };
        item.count++;
        item.name = t.name;
        missed.set(id, item);
      });
    }
    let top = null;
    missed.forEach((m) => { if (!top || m.count > top.count) top = m; });
    const percent = total ? progress({ tasks: Array.from({ length: total }, (_, i) => ({ done: i < done })) }).percent : null;
    return { start, end: addDays(start, 6), percent, done, total, mostMissed: top };
  }

  const Logic = {
    SCHEMA, PALETTE, PRAYER_COLOR, ICONS, MAX_STARS,
    now, setNow, today, dayKey, parseKey, isKey, addDays, weekday, weekStart,
    defaultState, buildDay, peekDay, getDay, syncFuture, catchUp,
    progress, isOpen, ordered, nextTask,
    toggle, toggleStar, addOnce, removeOnce, pendingOnce, moveTask, leaveTask,
    saveEssential, deleteEssential,
    needsReview, reviewQueue, finishReview, shouldPromptPlan,
    streak, weekSummary
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(this);
