/* storage.js — saving in localStorage, checking data, export and import. */
(function (root) {
  'use strict';

  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  const KEY = 'daily-planner-data';

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isText = (v, max) => typeof v === 'string' && v.length <= max;
  const isName = (v) => isText(v, 200) && v.trim().length > 0;
  const isColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  const isId = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);

  // Returns true when the data has exactly the shape this app understands.
  function isValid(data) {
    if (!isObject(data) || data.schema !== L.SCHEMA) return false;
    if (!L.isKey(data.startDate) || !L.isKey(data.lastSeen)) return false;
    const s = data.settings;
    if (!isObject(s) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.planTime) || !isText(s.motto, 300)) return false;
    if (!Array.isArray(data.essentials) || !isObject(data.days)) return false;

    const unique = (list) => new Set(list.map((x) => x.id)).size === list.length;
    const goodLook = (t) => isObject(t) && isId(t.id) && isName(t.name) && isColor(t.color) && L.ICONS.includes(t.icon);

    const essentialsOk = data.essentials.every((t) =>
      goodLook(t) && Array.isArray(t.days) && t.days.length > 0 &&
      t.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6));
    if (!essentialsOk || !unique(data.essentials)) return false;

    return Object.entries(data.days).every(([key, day]) =>
      L.isKey(key) && isObject(day) && Array.isArray(day.tasks) &&
      typeof day.reviewed === 'boolean' && typeof day.planned === 'boolean' && isText(day.note, 2000) &&
      day.tasks.every((t) =>
        goodLook(t) && typeof t.done === 'boolean' && typeof t.starred === 'boolean' &&
        (t.type === 'once' || (t.type === 'essential' && isId(t.sourceId))) &&
        (t.movedTo === undefined || L.isKey(t.movedTo))) &&
      unique(day.tasks));
  }

  // Returns the data, or null if the text is not a valid backup.
  function parseBackup(text) {
    try {
      const data = JSON.parse(text);
      return isValid(data) ? data : null;
    } catch (e) {
      return null;
    }
  }

  function summary(state) {
    const keys = Object.keys(state.days).sort();
    const once = keys.reduce((n, k) => n + state.days[k].tasks.filter((t) => t.type === 'once').length, 0);
    return {
      essentials: state.essentials.length, days: keys.length, once,
      first: keys[0] || null, last: keys[keys.length - 1] || null
    };
  }

  // damaged = true means something is stored but cannot be read. We keep a copy and never lose it.
  function load(store) {
    const text = store.getItem(KEY);
    if (text === null) return { state: L.defaultState(), damaged: false };
    const data = parseBackup(text);
    if (data) return { state: data, damaged: false };
    store.setItem(KEY + '-damaged-' + L.now().getTime(), text);
    return { state: L.defaultState(), damaged: true };
  }

  const save = (store, state) => store.setItem(KEY, JSON.stringify(state));

  const Storage = { KEY, isValid, parseBackup, summary, load, save };

  if (typeof module !== 'undefined' && module.exports) module.exports = Storage;
  else root.PlannerStorage = Storage;
})(this);
