// Run with:  node --test   (from inside the daily-planner folder)
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const S = require('../js/storage.js');

const ALL = [0, 1, 2, 3, 4, 5, 6];
// 2026-03-02 is a Monday.
const at = (key, h = 9, m = 0) => L.setNow(() => {
  const d = L.parseKey(key); d.setHours(h, m, 0, 0); return d;
});
const fresh = (key) => { at(key); return L.catchUp(L.defaultState(key), key); };
const finishAll = (state, key) => L.getDay(state, key).tasks.forEach((t) => { t.done = true; });
const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), m };
};

test.afterEach(() => L.setNow(null));

test('day key uses local date, also just after midnight and just before it', () => {
  assert.equal(L.dayKey(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
  assert.equal(L.dayKey(new Date(2026, 11, 31, 23, 55)), '2026-12-31');
});

test('adding days crosses months, years, leap day and summer time', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2026-03-01', -1), '2026-02-28');
  let k = '2026-01-01';
  for (let i = 0; i < 365; i++) k = L.addDays(k, 1);
  assert.equal(k, '2027-01-01');
});

test('weeks start on Monday', () => {
  assert.equal(L.weekStart('2026-03-02'), '2026-03-02');
  assert.equal(L.weekStart('2026-03-08'), '2026-03-02'); // Sunday
  assert.equal(L.weekStart('2026-03-09'), '2026-03-09');
});

test('new day resets essential tasks and respects selected weekdays', () => {
  const s = fresh('2026-03-02');
  L.saveEssential(s, { id: 'sport', name: 'الرياضة', icon: 'sport', color: '#15803D', days: [1] }, '2026-03-02');
  finishAll(s, '2026-03-02');
  at('2026-03-03');
  L.catchUp(s, '2026-03-03');
  const ids = s.days['2026-03-03'].tasks.map((t) => t.id);
  assert.deepEqual(ids, ['prayer', 'exercise', 'sleep']);
  assert.ok(s.days['2026-03-03'].tasks.every((t) => !t.done));
  assert.ok(s.days['2026-03-02'].tasks.every((t) => t.done), 'yesterday is unchanged');
});

test('percentage: null with no tasks, counts essential and one-time', () => {
  assert.equal(L.progress({ tasks: [] }).percent, null);
  const s = fresh('2026-03-02');
  L.addOnce(s, '2026-03-02', 'قراءة', '#475569');
  L.toggle(s, '2026-03-02', 'prayer');
  assert.deepEqual(L.progress(s.days['2026-03-02']), { total: 5, done: 1, percent: 20 });
});

test('tapping a done task undoes it', () => {
  const s = fresh('2026-03-02');
  L.toggle(s, '2026-03-02', 'sleep');
  L.toggle(s, '2026-03-02', 'sleep');
  assert.equal(s.days['2026-03-02'].tasks.find((t) => t.id === 'sleep').done, false);
});

test('at most 3 stars; next task is starred, then essential, then one-time', () => {
  const s = fresh('2026-03-02');
  const k = '2026-03-02';
  const once = L.addOnce(s, k, 'موعد', '#475569');
  assert.equal(L.nextTask(s.days[k]).id, 'prayer');
  L.toggleStar(s, k, once.id);
  assert.equal(L.nextTask(s.days[k]).id, once.id);
  assert.equal(L.ordered(s.days[k].tasks)[0].id, once.id);
  assert.equal(L.toggleStar(s, k, 'sport'), true);
  assert.equal(L.toggleStar(s, k, 'sleep'), true);
  assert.equal(L.toggleStar(s, k, 'prayer'), false);
  L.toggle(s, k, once.id);
  assert.equal(L.nextTask(s.days[k]).id, 'sport');
  s.days[k].tasks.forEach((t) => { t.done = true; });
  assert.equal(L.nextTask(s.days[k]), null);
});

test('a moved task frees its star', () => {
  const s = fresh('2026-03-02');
  const k = '2026-03-02';
  const t = L.addOnce(s, k, 'موعد', '#475569');
  [t.id, 'sport', 'sleep'].forEach((id) => L.toggleStar(s, k, id));
  L.moveTask(s, k, t.id, '2026-03-03', k);
  assert.equal(L.toggleStar(s, k, 'prayer'), true);
});

test('after midnight: previous day is queued, ticking forgotten tasks repairs the streak', () => {
  const s = fresh('2026-03-02');
  ['prayer', 'exercise', 'sport'].forEach((id) => L.toggle(s, '2026-03-02', id));
  at('2026-03-03', 0, 1);
  L.catchUp(s, L.today());
  assert.deepEqual(L.reviewQueue(s, '2026-03-03'), ['2026-03-02']);
  assert.equal(L.streak(s, '2026-03-03'), 0);
  // Skipped: it is asked again.
  assert.deepEqual(L.reviewQueue(s, '2026-03-03'), ['2026-03-02']);
  L.toggle(s, '2026-03-02', 'sleep');
  assert.equal(L.streak(s, '2026-03-03'), 1);
  L.finishReview(s, ['2026-03-02']);
  assert.deepEqual(L.reviewQueue(s, '2026-03-03'), []);
});

test('a day reviewed the same evening is not asked again', () => {
  const s = fresh('2026-03-02');
  L.finishReview(s, ['2026-03-02']);
  L.catchUp(s, '2026-03-03');
  assert.deepEqual(L.reviewQueue(s, '2026-03-03'), []);
});

test('several missed days: one record each, all in one queue', () => {
  const s = fresh('2026-03-02');
  at('2026-03-06');
  L.catchUp(s, '2026-03-06');
  ['03', '04', '05', '06'].forEach((d) => assert.equal(s.days[`2026-03-${d}`].tasks.length, 4));
  assert.deepEqual(L.reviewQueue(s, '2026-03-06'), ['2026-03-05', '2026-03-04', '2026-03-03', '2026-03-02']);
});

test('a day planned in advance keeps its tasks when it becomes a missed day', () => {
  const s = fresh('2026-03-02');
  L.addOnce(s, '2026-03-04', 'طبيب', '#475569');
  L.catchUp(s, '2026-03-06');
  assert.equal(s.days['2026-03-04'].tasks.length, 5);
});

test('clock moved backwards does not lower lastSeen or delete history', () => {
  const s = fresh('2026-03-05');
  L.catchUp(s, '2026-03-04');
  assert.equal(s.lastSeen, '2026-03-05');
  assert.ok(s.days['2026-03-05']);
});

test('streak counts full days; an unfinished today does not break it', () => {
  const s = fresh('2026-03-02');
  finishAll(s, '2026-03-02');
  assert.equal(L.streak(s, '2026-03-02'), 1);
  L.catchUp(s, '2026-03-03');
  finishAll(s, '2026-03-03');
  L.catchUp(s, '2026-03-04');
  assert.equal(L.streak(s, '2026-03-04'), 2);
  finishAll(s, '2026-03-04');
  assert.equal(L.streak(s, '2026-03-04'), 3);
  L.catchUp(s, '2026-03-06');
  assert.equal(L.streak(s, '2026-03-06'), 0, 'a missed day breaks it');
});

test('streak: days with no essential tasks neither break nor increase it', () => {
  const s = fresh('2026-03-02');
  s.essentials.forEach((t) => { t.days = [1, 3]; }); // Monday and Wednesday only
  L.syncFuture(s, '2026-03-02');
  finishAll(s, '2026-03-02');
  L.catchUp(s, '2026-03-04');
  assert.equal(s.days['2026-03-03'].tasks.length, 0);
  assert.equal(L.streak(s, '2026-03-04'), 1);
  finishAll(s, '2026-03-04');
  L.catchUp(s, '2026-03-08');
  assert.equal(L.streak(s, '2026-03-08'), 2);
});

test('unfinished one-time tasks never move by themselves', () => {
  const s = fresh('2026-03-02');
  L.addOnce(s, '2026-03-02', 'اتصال', '#475569');
  L.catchUp(s, '2026-03-03');
  assert.equal(s.days['2026-03-03'].tasks.filter((t) => t.type === 'once').length, 0);
});

test('moving keeps the original as "moved", not done', () => {
  const s = fresh('2026-03-02');
  const t = L.addOnce(s, '2026-03-02', 'اتصال', '#475569');
  assert.equal(L.moveTask(s, '2026-03-02', t.id, '2026-03-02', '2026-03-02'), false);
  assert.equal(L.moveTask(s, '2026-03-02', t.id, '2026-03-05', '2026-03-02'), true);
  const original = s.days['2026-03-02'].tasks.find((x) => x.id === t.id);
  assert.equal(original.movedTo, '2026-03-05');
  assert.equal(L.toggle(s, '2026-03-02', t.id), null);
  assert.equal(L.progress(s.days['2026-03-02']).total, 5);
  assert.equal(s.days['2026-03-05'].tasks.filter((x) => x.name === 'اتصال').length, 1);
  assert.equal(L.moveTask(s, '2026-03-02', t.id, '2026-03-06', '2026-03-02'), false, 'cannot move twice');
});

test('editing or deleting an essential task does not change past days', () => {
  const s = fresh('2026-03-02');
  L.toggle(s, '2026-03-02', 'sport');
  L.getDay(s, '2026-03-04'); // already planned future day
  L.catchUp(s, '2026-03-03');
  const past = JSON.stringify(s.days['2026-03-02']);
  L.saveEssential(s, { id: 'sport', name: 'سباحة', icon: 'water', color: '#0E7490', days: ALL }, '2026-03-03');
  assert.equal(JSON.stringify(s.days['2026-03-02']), past);
  assert.equal(s.days['2026-03-03'].tasks.find((t) => t.id === 'sport').name, 'سباحة');
  assert.equal(s.days['2026-03-04'].tasks.find((t) => t.id === 'sport').name, 'سباحة');
  L.deleteEssential(s, 'sport', '2026-03-03');
  assert.equal(JSON.stringify(s.days['2026-03-02']), past);
  assert.ok(!s.days['2026-03-03'].tasks.some((t) => t.id === 'sport'));
  assert.ok(!s.days['2026-03-04'].tasks.some((t) => t.id === 'sport'));
});

test('prayer is always gold', () => {
  const s = fresh('2026-03-02');
  L.saveEssential(s, { id: 'prayer', name: 'الصلاة', icon: 'prayer', color: '#B91C1C', days: ALL }, '2026-03-02');
  assert.equal(s.days['2026-03-02'].tasks[0].color, L.PRAYER_COLOR);
});

test('planning prompt: only after planning time and when tomorrow is not planned', () => {
  const s = fresh('2026-03-02');
  at('2026-03-02', 20, 59);
  assert.equal(L.shouldPromptPlan(s), false);
  at('2026-03-02', 21, 0);
  assert.equal(L.shouldPromptPlan(s), true);
  L.getDay(s, '2026-03-03').planned = true;
  assert.equal(L.shouldPromptPlan(s), false);
});

test('weekly summary: percentage and most missed task', () => {
  const s = fresh('2026-03-02');
  finishAll(s, '2026-03-02');
  L.catchUp(s, '2026-03-04');
  L.toggle(s, '2026-03-03', 'prayer');
  const w = L.weekSummary(s, '2026-03-04', '2026-03-04');
  assert.equal(w.total, 12);
  assert.equal(w.done, 5);
  assert.equal(w.percent, 42);
  assert.equal(w.mostMissed.count, 1);
  assert.equal(L.weekSummary(s, '2026-03-20', '2026-03-04').percent, null);
});

test('export then import gives the same data', () => {
  const s = fresh('2026-03-02');
  const t = L.addOnce(s, '2026-03-02', 'كتاب', '#475569');
  L.moveTask(s, '2026-03-02', t.id, '2026-03-03', '2026-03-02');
  s.days['2026-03-02'].note = 'يوم جيد';
  assert.deepEqual(S.parseBackup(JSON.stringify(s)), s);
});

test('invalid backups are rejected', () => {
  const good = fresh('2026-03-02');
  const broken = (change) => { const c = structuredClone(good); change(c); return JSON.stringify(c); };
  const bad = [
    'not json', '', '{}', '[]', 'null',
    broken((c) => { c.schema = 2; }),
    broken((c) => { delete c.settings; }),
    broken((c) => { c.settings.planTime = '25:00'; }),
    broken((c) => { c.essentials[0].color = 'red;x'; }),
    broken((c) => { c.essentials[0].days = [9]; }),
    broken((c) => { c.essentials[0].icon = '<img>'; }),
    broken((c) => { c.days['2026-02-30'] = c.days['2026-03-02']; }),
    broken((c) => { c.days['2026-03-02'].tasks[0].done = 'yes'; }),
    broken((c) => { c.days['2026-03-02'].tasks.push(null); })
  ];
  bad.forEach((text, i) => assert.equal(S.parseBackup(text), null, 'case ' + i));
});

test('loading: save and load, and damaged data is kept, not lost', () => {
  const store = memory();
  const s = fresh('2026-03-02');
  S.save(store, s);
  assert.deepEqual(S.load(store).state, s);
  store.setItem(S.KEY, '{broken');
  assert.equal(S.load(store).damaged, true);
  assert.ok([...store.m.values()].filter((v) => v === '{broken').length === 2);
});
