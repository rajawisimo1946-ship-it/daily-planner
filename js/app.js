/* app.js — the screens and buttons. Rules live in logic.js, saving in storage.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.PlannerStorage;
  const icon = window.icon;
  const $ = (id) => document.getElementById(id);

  // If the app was away this long, coming back counts as "opening" it again.
  const REOPEN_AFTER = 5 * 60 * 1000;

  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const DAY_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const SHORT_DAYS = ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'];

  let state;
  let currentDay = L.today();
  let hiddenAt = null;
  const ui = {
    view: 'today', planTarget: 'tomorrow', month: currentDay.slice(0, 7), selected: currentDay,
    sheet: null, banner: false, justDone: null, movePick: null,
    reviewSkipped: false, promptDismissed: false
  };

  // ---------- Small helpers ----------
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => `<bdi dir="ltr">${v}</bdi>`;
  const pct = (p) => num(p + '%');

  function dateText(key) {
    const d = L.parseKey(key);
    const year = d.getFullYear() === L.now().getFullYear() ? '' : ' ' + d.getFullYear();
    return `${DAY_NAMES[d.getDay()]}، ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
  }

  function relative(key) {
    if (key === currentDay) return 'اليوم';
    if (key === L.addDays(currentDay, 1)) return 'غدًا';
    if (key === L.addDays(currentDay, -1)) return 'أمس';
    return dateText(key);
  }

  const tasksWord = (n) => (n === 1 ? 'مهمة واحدة' : n === 2 ? 'مهمتان' : n <= 10 ? `${n} مهام` : `${n} مهمة`);
  const daysWord = (n) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n >= 3 && n <= 10 ? `${n} أيام` : n === 0 ? '0 أيام' : `${n} يومًا`);

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
  }

  function save() {
    try {
      S.save(localStorage, state);
    } catch (e) {
      toast('تعذر الحفظ. صدّر نسخة احتياطية من الإعدادات.');
    }
  }
  const commit = () => { save(); render(); };

  // ---------- Shared pieces ----------
  const button = (action, label, cls, data) =>
    `<button type="button" class="${cls || 'btn'}" data-a="${action}" ${data || ''}>${label}</button>`;
  const ref = (key, id) => `data-k="${key}" data-id="${esc(id)}"`;

  const dot = (color) => `<span class="dot" style="background:${esc(color)}"></span>`;

  function statusText(t) {
    if (t.movedTo) return `منقولة إلى ${relative(t.movedTo)}`;
    return t.done ? 'منجزة' : 'لم تنجز';
  }

  // Buttons to move an unfinished one-time task, or leave it.
  function moveChoices(key, t) {
    const inPast = key < currentDay;
    const quick = inPast ? currentDay : L.addDays(currentDay, 1);
    const pick = ui.movePick === key + '|' + t.id;
    const min = L.addDays(currentDay, inPast ? 0 : 1);
    return `<div class="choices">
      ${button('move', inPast ? 'انقلها إلى اليوم' : 'انقلها إلى الغد', 'chip', ref(key, t.id) + ` data-to="${quick}"`)}
      ${button('move-pick', 'تاريخ آخر', 'chip' + (pick ? ' on' : ''), ref(key, t.id))}
      ${button('leave', 'اتركها غير منجزة', 'chip' + (t.left ? ' on' : ''), ref(key, t.id))}
    </div>
    ${pick ? `<div class="pick"><input type="date" id="move-date" min="${min}" value="${min}" aria-label="تاريخ النقل">
      ${button('move-date', 'نقل', 'btn small', ref(key, t.id))}</div>` : ''}`;
  }

  // ---------- Today ----------
  function onceRow(key, t) {
    const just = ui.justDone === t.id ? ' pop' : '';
    return `<li class="row card${t.done ? ' done' : ''}${t.movedTo ? ' moved' : ''}${just}">
      <button type="button" class="row-main" data-a="toggle" ${ref(key, t.id)} aria-pressed="${t.done}" ${t.movedTo ? 'disabled' : ''}>
        <span class="tick" style="border-color:${esc(t.color)};${t.done ? 'background:' + esc(t.color) : ''}">${t.done ? icon('check') : ''}</span>
        <span class="name">${esc(t.name)}${t.movedTo ? `<small>${statusText(t)}</small>` : ''}</span>
        ${t.starred ? icon('star', 'starred') : ''}
      </button>
      ${t.movedTo ? '' : button('edit-once', icon('edit'), 'icon-btn', ref(key, t.id) + ' aria-label="تعديل"')}
    </li>`;
  }

  function essentialCard(key, t) {
    const prayer = t.icon === 'prayer';
    const just = ui.justDone === t.id ? ' pop' : '';
    return `<button type="button" class="tile${prayer ? ' prayer' : ''}${t.done ? ' done' : ''}${just}"
      ${prayer ? '' : `style="background:${esc(t.color)}"`} data-a="toggle" ${ref(key, t.id)} aria-pressed="${t.done}">
      <span class="tile-top">${icon(t.icon, 'big')}<span class="mark">${t.done ? icon('check') : ''}</span></span>
      <span class="name">${t.starred ? icon('star', 'starred') : ''}${esc(t.name)}</span>
    </button>`;
  }

  function todayView() {
    const key = currentDay;
    const day = L.peekDay(state, key);
    const p = L.progress(day);
    const open = day.tasks.filter(L.isOpen).length;
    const next = L.nextTask(day);
    const essentials = L.ordered(day.tasks.filter((t) => t.type === 'essential'));
    const once = L.ordered(day.tasks.filter((t) => t.type === 'once'));

    let title = `بقي لك ${tasksWord(open)}`;
    let sub = p.done === 0 ? 'ابدأ بمهمة واحدة الآن.' : p.done * 2 < p.total ? 'بداية موفقة، استمر!' : 'أنت قريب جدًا من الهدف!';
    if (!p.total) { title = 'لا توجد مهام اليوم'; sub = 'استمتع بيومك أو أضف مهمة.'; }
    else if (!open) { title = p.done === p.total ? 'أحسنت! أنجزت كل مهامك' : 'لا مهام متبقية اليوم'; sub = 'يوم رائع.'; }

    return `
      <header class="top">
        <div>
          <p class="date">${dateText(key)}</p>
          <h1>${title}</h1>
          <p class="sub">${sub}</p>
        </div>
        <div class="streak" aria-label="سلسلة الأيام المتتالية">
          ${icon('flame')}<strong>${L.streak(state, key)}</strong><span>سلسلة</span>
        </div>
      </header>

      <section class="progress" aria-label="نسبة الإنجاز">
        ${p.total ? `<div class="segments">${Array.from({ length: p.total }, (_, i) => `<i class="${i < p.done ? 'full' : ''}"></i>`).join('')}</div>
          <strong>${pct(p.percent)}</strong>` : '<strong>لا توجد مهام</strong>'}
      </section>

      ${next ? `<section class="next">
        <div class="next-info">${icon(next.icon, 'big')}<div><small>المهمة التالية</small><h2>${esc(next.name)}</h2></div></div>
        ${button('toggle', 'تم', 'btn done-btn', ref(key, next.id))}
      </section>` : ''}

      ${essentials.length ? `<h3>المهام الأساسية</h3><div class="grid">${essentials.map((t) => essentialCard(key, t)).join('')}</div>` : ''}

      <h3>مهام لمرة واحدة</h3>
      ${once.length ? `<ul class="list">${once.map((t) => onceRow(key, t)).join('')}</ul>` : '<p class="empty">لا توجد مهام لمرة واحدة اليوم.</p>'}
    `;
  }

  // ---------- Plan ----------
  function planList(key, day) {
    if (!day.tasks.length) return '<p class="empty">لا توجد مهام بعد.</p>';
    return `<ul class="list">${L.ordered(day.tasks.filter((t) => !t.movedTo)).map((t) => `
      <li class="row card">
        ${button('star', icon('star'), 'icon-btn star' + (t.starred ? ' on' : ''), ref(key, t.id) + ` aria-pressed="${t.starred}" aria-label="من أهم المهام"`)}
        <span class="row-main static">${dot(t.color)}<span class="name">${esc(t.name)}</span></span>
        ${t.type === 'once' ? button('edit-once', icon('edit'), 'icon-btn', ref(key, t.id) + ' aria-label="تعديل"') : ''}
      </li>`).join('')}</ul>`;
  }

  function planView() {
    const forTomorrow = ui.planTarget === 'tomorrow';
    const key = forTomorrow ? L.addDays(currentDay, 1) : currentDay;
    const day = L.peekDay(state, key);
    const stars = day.tasks.filter((t) => t.starred && !t.movedTo).length;
    let review = '';

    if (forTomorrow) {
      const todayRec = L.peekDay(state, currentDay);
      const pending = L.pendingOnce(todayRec);
      review = `
        <h3>مراجعة اليوم</h3>
        <section class="card pad">
          ${pending.length ? `<p class="hint">مهام لم تنجز بعد. ما لا تنقله يبقى غير منجز.</p>
            ${pending.map((t) => `<div class="pending"><p>${dot(t.color)}${esc(t.name)}</p>${moveChoices(currentDay, t)}</div>`).join('')}`
          : '<p class="hint">لا توجد مهام لمرة واحدة معلقة.</p>'}
          <label for="note">ما الذي سار جيدًا اليوم؟ (اختياري)</label>
          <textarea id="note" data-note="${currentDay}" maxlength="500" rows="2">${esc(todayRec.note)}</textarea>
          ${todayRec.reviewed ? '<p class="saved">تمت مراجعة اليوم ✓</p>' : button('finish-today', 'إنهاء مراجعة اليوم', 'btn wide')}
        </section>`;
    }

    return `
      <header class="top"><div>
        <p class="date">${dateText(key)}</p>
        <h1>${forTomorrow ? 'خطة الغد' : 'خطة اليوم'}</h1>
      </div></header>
      <div class="switch">
        ${button('plan-today', 'اليوم', 'chip light' + (forTomorrow ? '' : ' on'))}
        ${button('plan-tomorrow', 'الغد', 'chip light' + (forTomorrow ? ' on' : ''))}
      </div>
      ${review}
      <h3>اختر أهم 3 مهام ${num(stars + '/' + L.MAX_STARS)}</h3>
      ${planList(key, day)}
      ${button('add-once', icon('plus') + 'مهمة لمرة واحدة', 'btn outline wide', `data-k="${key}"`)}
      ${button('save-plan', day.planned ? 'الخطة محفوظة ✓' : 'حفظ الخطة', 'btn light wide', `data-k="${key}"`)}
    `;
  }

  // ---------- Calendar ----------
  function calendarView() {
    const [year, month] = ui.month.split('-').map(Number);
    const first = `${ui.month}-01`;
    const count = new Date(year, month, 0).getDate();
    const blanks = (L.weekday(first) + 6) % 7;
    let cells = '<span></span>'.repeat(blanks);
    for (let i = 0; i < count; i++) {
      const key = L.addDays(first, i);
      const day = state.days[key];
      let info = '';
      if (day && key <= currentDay && day.tasks.length) info = `<small>${pct(L.progress(day).percent)}</small>`;
      else if (day && key > currentDay && day.tasks.some((t) => t.type === 'once')) info = '<small>●</small>';
      cells += `<button type="button" class="cell${key === currentDay ? ' is-today' : ''}${key === ui.selected ? ' selected' : ''}"
        data-a="select" data-k="${key}" aria-label="${dateText(key)}"><span>${i + 1}</span>${info}</button>`;
    }

    const week = L.weekSummary(state, ui.selected, currentDay);
    return `
      <header class="top"><div><h1>التقويم</h1></div></header>
      <section class="card pad calendar-card">
        <div class="month">
          ${button('month', icon('prev'), 'icon-btn', 'data-step="-1" aria-label="الشهر السابق"')}
          <strong>${MONTHS[month - 1]} ${year}</strong>
          ${button('month', icon('next'), 'icon-btn', 'data-step="1" aria-label="الشهر التالي"')}
        </div>
        <div class="calendar">${SHORT_DAYS.map((d) => `<b>${d}</b>`).join('')}${cells}</div>
      </section>

      <h3>ملخص الأسبوع</h3>
      <section class="card pad">
        <p class="hint">${dateText(week.start)} – ${dateText(week.end)}</p>
        <p>نسبة الإنجاز: <strong>${week.percent === null ? 'لا توجد مهام' : pct(week.percent)}</strong></p>
        <p>أكثر مهمة فاتتك: <strong>${week.mostMissed ? `${esc(week.mostMissed.name)} (${num(week.mostMissed.count)})` : 'لا شيء'}</strong></p>
      </section>

      ${dayDetail(ui.selected)}
    `;
  }

  function dayDetail(key) {
    const title = `<h3>${dateText(key)}</h3>`;
    if (key > currentDay) {
      return `${title}<p class="note-line">تخطيط مسبق: النجمة تعني من أهم 3 مهام.</p>
        ${planList(key, L.peekDay(state, key))}
        ${button('add-once', icon('plus') + 'مهمة لهذا اليوم', 'btn light wide', `data-k="${key}"`)}`;
    }
    const day = state.days[key];
    if (!day) return `${title}<p class="empty">لا يوجد سجل لهذا اليوم.</p>`;
    const p = L.progress(day);
    return `${title}
      <section class="card pad">
        <p><strong>${p.total ? pct(p.percent) : 'لا توجد مهام'}</strong></p>
        <ul class="history">${day.tasks.map((t) => `<li>${dot(t.color)}${icon(t.icon)}<span class="name">${esc(t.name)}</span>
          <small class="${t.done ? 'ok' : 'no'}">${statusText(t)}</small></li>`).join('')}</ul>
        ${day.note ? `<p class="hint">ما سار جيدًا: ${esc(day.note)}</p>` : ''}
        ${key < currentDay && L.needsReview(day) ? button('review-one', 'راجع هذا اليوم', 'btn wide', `data-k="${key}"`) : ''}
        ${key === currentDay ? button('go', 'افتح شاشة اليوم', 'btn wide', 'data-view="today"') : ''}
      </section>`;
  }

  // ---------- Settings ----------
  function daysText(days) {
    if (days.length === 7) return 'كل يوم';
    return WEEK_ORDER.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]).join('، ');
  }

  function settingsView() {
    return `
      <header class="top"><div><h1>الإعدادات</h1></div></header>
      <h3>المهام الأساسية</h3>
      <ul class="list">${state.essentials.map((t) => `
        <li class="row card">
          <button type="button" class="row-main" data-a="edit-essential" data-id="${esc(t.id)}">
            <span class="swatch" style="background:${esc(t.color)};color:${t.icon === 'prayer' ? '#3A2A00' : '#fff'}">${icon(t.icon)}</span>
            <span class="name">${esc(t.name)}<small>${daysText(t.days)}</small></span>
            ${icon('edit')}
          </button>
        </li>`).join('')}</ul>
      ${button('add-essential', icon('plus') + 'مهمة أساسية', 'btn light wide')}

      <h3>التخطيط والتحفيز</h3>
      <section class="card pad">
        <label for="plan-time">وقت التخطيط للغد</label>
        <input type="time" id="plan-time" data-setting="planTime" value="${state.settings.planTime}">
        <label for="motto">جملتي التحفيزية</label>
        <textarea id="motto" data-setting="motto" maxlength="200" rows="2">${esc(state.settings.motto)}</textarea>
      </section>

      <h3>النسخ الاحتياطي</h3>
      <section class="card pad">
        <p class="hint">بياناتك محفوظة على هذا الهاتف فقط. صدّر نسخة من وقت لآخر.</p>
        ${button('export', 'تصدير نسخة احتياطية', 'btn wide')}
        ${button('import', 'استيراد نسخة احتياطية', 'btn outline dark wide')}
      </section>`;
  }

  // ---------- Sheets (pop-up panels) ----------
  const palette = (selected) => `<div class="palette" role="group" aria-label="اللون">${L.PALETTE.map((c) =>
    button('color', c === selected ? icon('check') : '', 'color', `data-color="${c}" style="background:${c}" aria-label="لون" aria-pressed="${c === selected}"`)).join('')}</div>`;

  function onceForm(f) {
    const tomorrow = L.addDays(currentDay, 1);
    const custom = f.custom || (f.date !== tomorrow && f.date !== currentDay);
    return `<h2>${f.id ? 'تعديل المهمة' : 'مهمة لمرة واحدة'}</h2>
      <label for="f-name">اسم المهمة</label>
      <input id="f-name" data-field="name" maxlength="60" value="${esc(f.name)}" autocomplete="off">
      <label>اللون</label>${palette(f.color)}
      ${f.id ? '' : `<label>التاريخ</label>
        <div class="choices">
          ${f.date === currentDay && !custom ? button('noop', 'اليوم', 'chip on') : ''}
          ${button('date-tomorrow', 'غدًا', 'chip' + (!custom && f.date === tomorrow ? ' on' : ''))}
          ${button('date-custom', 'تاريخ آخر', 'chip' + (custom ? ' on' : ''))}
        </div>
        ${custom ? `<input type="date" data-field="date" min="${currentDay}" value="${f.date}" aria-label="التاريخ">` : ''}`}
      ${button('save-once', 'حفظ', 'btn wide')}
      ${f.id ? button('delete-once', 'حذف المهمة', 'btn danger wide') : ''}
      ${button('close', 'إلغاء', 'btn plain wide')}`;
  }

  function essentialForm(f) {
    return `<h2>${f.id ? 'تعديل مهمة أساسية' : 'مهمة أساسية جديدة'}</h2>
      <label for="f-name">اسم المهمة</label>
      <input id="f-name" data-field="name" maxlength="60" value="${esc(f.name)}" autocomplete="off">
      <label>الأيقونة</label>
      <div class="icons">${L.ICONS.map((n) => button('icon', icon(n), 'icon-choice' + (n === f.icon ? ' on' : ''), `data-icon="${n}" aria-label="${n}" aria-pressed="${n === f.icon}"`)).join('')}</div>
      <label>اللون</label>
      ${f.icon === 'prayer' ? '<p class="hint">بطاقة الصلاة ذهبية دائمًا.</p>' : palette(f.color)}
      <label>أيام التكرار</label>
      <div class="choices">
        ${button('every-day', 'كل يوم', 'chip' + (f.days.length === 7 ? ' on' : ''))}
        ${WEEK_ORDER.map((d) => button('weekday', DAY_NAMES[d], 'chip' + (f.days.includes(d) ? ' on' : ''), `data-day="${d}" aria-pressed="${f.days.includes(d)}"`)).join('')}
      </div>
      <p class="hint">التغيير يسري من اليوم، ولا يغير الأيام الماضية.</p>
      ${button('save-essential', 'حفظ', 'btn wide')}
      ${f.id ? button('delete-essential', 'حذف المهمة', 'btn danger wide') : ''}
      ${button('close', 'إلغاء', 'btn plain wide')}`;
  }

  function reviewSheet(sheet) {
    return `<h2>${sheet.keys.length > 1 ? 'راجع الأيام الماضية' : 'راجع ' + relative(sheet.keys[0])}</h2>
      <p class="hint">علّم ما أنجزته ونسيت تسجيله. المهام التي لا تنقلها تبقى غير منجزة.</p>
      ${sheet.keys.map((key) => {
        const day = state.days[key];
        const p = L.progress(day);
        return `<section class="review-day">
          <h3>${dateText(key)} <span>${p.total ? pct(p.percent) : ''}</span></h3>
          ${day.tasks.map((t) => `<div class="pending">
            <button type="button" class="check-row" data-a="toggle" ${ref(key, t.id)} aria-pressed="${t.done}" ${t.movedTo ? 'disabled' : ''}>
              <span class="tick" style="border-color:${esc(t.color)};${t.done ? 'background:' + esc(t.color) : ''}">${t.done ? icon('check') : ''}</span>
              <span class="name">${esc(t.name)}${t.movedTo ? `<small>${statusText(t)}</small>` : ''}</span>
            </button>
            ${t.type === 'once' && L.isOpen(t) ? moveChoices(key, t) : ''}
          </div>`).join('')}
          <label for="note-${key}">ما الذي سار جيدًا؟ (اختياري)</label>
          <textarea id="note-${key}" data-note="${key}" maxlength="500" rows="2">${esc(day.note)}</textarea>
        </section>`;
      }).join('')}
      <div class="sticky">
        ${button('finish-review', 'إنهاء المراجعة وتخطيط اليوم', 'btn wide')}
        ${button('skip-review', 'لاحقًا', 'btn plain wide')}
      </div>`;
  }

  function sheetBody(sheet) {
    switch (sheet.type) {
      case 'once': return onceForm(sheet.form);
      case 'essential': return essentialForm(sheet.form);
      case 'review': return reviewSheet(sheet);
      case 'plan-prompt': return `<h2>حان وقت التخطيط للغد</h2>
        <p>خذ دقيقتين لترتيب يومك القادم.</p>
        ${button('prompt-plan', 'خطط الآن', 'btn wide')}
        ${button('prompt-later', 'لاحقًا', 'btn plain wide')}`;
      case 'confirm': return `<h2>${sheet.title}</h2>${sheet.body}
        ${button('confirm-yes', sheet.yes, 'btn danger wide')}
        ${button('close', 'إلغاء', 'btn plain wide')}`;
      case 'message': return `<h2>${sheet.title}</h2><p>${sheet.body}</p>${button('close', 'حسنًا', 'btn wide')}`;
      default: return '';
    }
  }

  // ---------- Drawing ----------
  function renderNav() {
    const item = (view, name, label) =>
      `<button type="button" class="nav-item${ui.view === view ? ' on' : ''}" data-a="go" data-view="${view}">${icon(name)}<span>${label}</span></button>`;
    $('nav').innerHTML = item('today', 'home', 'اليوم') + item('plan', 'moon', 'خطة الغد') +
      `<button type="button" class="fab" data-a="add-once" aria-label="إضافة مهمة">${icon('plus')}</button>` +
      item('calendar', 'calendar', 'التقويم') + item('settings', 'settings', 'الإعدادات');
  }

  function renderBanner() {
    const show = ui.banner && state.settings.motto.trim();
    $('banner').innerHTML = show ? `<div class="banner card">${icon('star')}<p>${esc(state.settings.motto)}</p>
      ${button('close-banner', icon('close'), 'icon-btn', 'aria-label="إغلاق"')}</div>` : '';
  }

  function renderSheet() {
    const old = $('sheet').querySelector('.panel');
    const scroll = old && old.dataset.type === (ui.sheet && ui.sheet.type) ? old.scrollTop : 0;
    document.body.classList.toggle('locked', !!ui.sheet);
    if (!ui.sheet) { $('sheet').innerHTML = ''; return; }
    $('sheet').innerHTML = `<div class="overlay${old ? '' : ' enter'}"><div class="panel" data-type="${ui.sheet.type}" role="dialog" aria-modal="true">${sheetBody(ui.sheet)}</div></div>`;
    $('sheet').querySelector('.panel').scrollTop = scroll;
  }

  const views = { today: todayView, plan: planView, calendar: calendarView, settings: settingsView };

  function render() {
    $('view').innerHTML = views[ui.view]();
    renderNav();
    renderBanner();
    renderSheet();
    ui.justDone = null;
  }

  // ---------- Opening and day changes ----------
  function refresh() {
    const key = L.today();
    const changed = key !== currentDay;
    currentDay = key;
    L.catchUp(state, key);
    save();
    if (changed) {
      ui.planTarget = 'tomorrow';
      ui.selected = key;
      ui.month = key.slice(0, 7);
      ui.movePick = null;
      ui.promptDismissed = false;
      ui.reviewSkipped = false;
      // These pop-ups were about the old day.
      if (ui.sheet && (ui.sheet.type === 'review' || ui.sheet.type === 'plan-prompt')) ui.sheet = null;
    }
    return changed;
  }

  // Ask to review past days first; otherwise ask to plan tomorrow when it is time.
  function prompts() {
    if (ui.sheet) return;
    const queue = L.reviewQueue(state, currentDay);
    if (queue.length && !ui.reviewSkipped) ui.sheet = { type: 'review', keys: queue };
    else if (!ui.promptDismissed && L.shouldPromptPlan(state)) ui.sheet = { type: 'plan-prompt' };
  }

  function opened() {
    ui.banner = true;
    ui.reviewSkipped = false;
    ui.promptDismissed = false;
    refresh();
    prompts();
    render();
  }

  // ---------- Actions ----------
  const newOnce = (date) => ({ type: 'once', form: { name: '', color: L.PALETTE[6], date, custom: false } });

  function move(key, id, to) {
    if (!L.moveTask(state, key, id, to, currentDay)) { toast('اختر تاريخًا صحيحًا.'); return; }
    ui.movePick = null;
    toast(`نُقلت إلى ${relative(to)}`);
    commit();
  }

  function confirmSheet(title, body, yes, run) {
    ui.sheet = { type: 'confirm', title, body, yes, run };
    renderSheet();
  }

  const actions = {
    noop() {},
    go(el) {
      ui.view = el.dataset.view;
      if (ui.view === 'plan') ui.planTarget = 'tomorrow';
      ui.movePick = null;
      render();
      window.scrollTo(0, 0);
    },
    toggle(el) {
      const task = L.toggle(state, el.dataset.k, el.dataset.id);
      if (!task) return;
      if (task.done) ui.justDone = task.id;
      commit();
    },
    star(el) {
      if (!L.toggleStar(state, el.dataset.k, el.dataset.id)) { toast('يمكنك اختيار 3 مهام فقط.'); return; }
      commit();
    },
    move(el) { move(el.dataset.k, el.dataset.id, el.dataset.to); },
    'move-pick'(el) { ui.movePick = el.dataset.k + '|' + el.dataset.id; render(); },
    'move-date'(el) { move(el.dataset.k, el.dataset.id, $('move-date').value); },
    leave(el) { L.leaveTask(state, el.dataset.k, el.dataset.id); ui.movePick = null; commit(); },

    'plan-today'() { ui.planTarget = 'today'; render(); },
    'plan-tomorrow'() { ui.planTarget = 'tomorrow'; render(); },
    'finish-today'() { L.finishReview(state, [currentDay]); commit(); },
    'save-plan'(el) {
      L.getDay(state, el.dataset.k).planned = true;
      toast('تم حفظ الخطة.');
      commit();
    },

    'add-once'(el) {
      let date = el.dataset.k;
      if (!date) date = ui.view === 'calendar' && ui.selected > currentDay ? ui.selected : L.addDays(currentDay, 1);
      ui.sheet = newOnce(date);
      renderSheet();
      $('f-name').focus();
    },
    'edit-once'(el) {
      const t = L.peekDay(state, el.dataset.k).tasks.find((x) => x.id === el.dataset.id);
      if (!t) return;
      ui.sheet = { type: 'once', form: { id: t.id, name: t.name, color: t.color, date: el.dataset.k } };
      renderSheet();
    },
    'date-tomorrow'() { ui.sheet.form.date = L.addDays(currentDay, 1); ui.sheet.form.custom = false; renderSheet(); },
    'date-custom'() { ui.sheet.form.custom = true; renderSheet(); },
    color(el) { ui.sheet.form.color = el.dataset.color; renderSheet(); },
    icon(el) { ui.sheet.form.icon = el.dataset.icon; renderSheet(); },
    'every-day'() { ui.sheet.form.days = [0, 1, 2, 3, 4, 5, 6]; renderSheet(); },
    weekday(el) {
      const d = Number(el.dataset.day);
      const days = ui.sheet.form.days;
      ui.sheet.form.days = days.includes(d) ? days.filter((x) => x !== d) : days.concat(d);
      renderSheet();
    },
    'save-once'() {
      const f = ui.sheet.form;
      const name = f.name.trim();
      if (!name) { toast('اكتب اسم المهمة.'); return; }
      if (f.id) {
        const t = L.getDay(state, f.date).tasks.find((x) => x.id === f.id);
        if (t && f.date >= currentDay) { t.name = name; t.color = f.color; }
      } else {
        if (!L.isKey(f.date) || f.date < currentDay) { toast('اختر اليوم أو تاريخًا قادمًا.'); return; }
        L.addOnce(state, f.date, name, f.color);
        toast(`أضيفت إلى ${relative(f.date)}`);
      }
      ui.sheet = null;
      commit();
    },
    'delete-once'() {
      const { date, id, name } = ui.sheet.form;
      confirmSheet('حذف المهمة؟', `<p>${esc(name)}</p>`, 'نعم، احذف', () => {
        L.removeOnce(state, date, id, currentDay);
      });
    },

    'add-essential'() {
      ui.sheet = { type: 'essential', form: { name: '', icon: 'star', color: L.PALETTE[4], days: [0, 1, 2, 3, 4, 5, 6] } };
      renderSheet();
    },
    'edit-essential'(el) {
      const t = state.essentials.find((x) => x.id === el.dataset.id);
      const color = L.PALETTE.includes(t.color) ? t.color : L.PALETTE[4];
      ui.sheet = { type: 'essential', form: { id: t.id, name: t.name, icon: t.icon, color, days: t.days.slice() } };
      renderSheet();
    },
    'save-essential'() {
      const f = ui.sheet.form;
      const name = f.name.trim();
      if (!name) { toast('اكتب اسم المهمة.'); return; }
      if (!f.days.length) { toast('اختر يومًا واحدًا على الأقل.'); return; }
      L.saveEssential(state, { ...f, name }, currentDay);
      ui.sheet = null;
      commit();
    },
    'delete-essential'() {
      const { id, name } = ui.sheet.form;
      confirmSheet('حذف المهمة الأساسية؟', `<p>${esc(name)}</p><p class="hint">تبقى في سجل الأيام الماضية.</p>`, 'نعم، احذف', () => {
        L.deleteEssential(state, id, currentDay);
      });
    },

    'review-one'(el) { ui.sheet = { type: 'review', keys: [el.dataset.k] }; renderSheet(); },
    'finish-review'() {
      L.finishReview(state, ui.sheet.keys);
      ui.sheet = null;
      ui.view = 'plan';
      ui.planTarget = 'today';
      ui.promptDismissed = true;
      commit();
      window.scrollTo(0, 0);
    },
    'skip-review'() { ui.sheet = null; ui.reviewSkipped = true; prompts(); render(); },
    'prompt-plan'() { ui.sheet = null; ui.promptDismissed = true; ui.view = 'plan'; ui.planTarget = 'tomorrow'; render(); window.scrollTo(0, 0); },
    'prompt-later'() { ui.sheet = null; ui.promptDismissed = true; renderSheet(); },
    'confirm-yes'() {
      const run = ui.sheet.run;
      ui.sheet = null;
      run();
      commit();
    },
    close() { ui.sheet = null; ui.movePick = null; renderSheet(); },
    'close-banner'() { ui.banner = false; renderBanner(); },

    month(el) {
      const [y, m] = ui.month.split('-').map(Number);
      const first = L.dayKey(new Date(y, m - 1 + Number(el.dataset.step), 1, 12));
      ui.month = first.slice(0, 7);
      ui.selected = ui.month === currentDay.slice(0, 7) ? currentDay : first;
      render();
    },
    select(el) { ui.selected = el.dataset.k; render(); },

    export: exportBackup,
    import() { $('import-file').click(); }
  };

  // ---------- Backup ----------
  async function exportBackup() {
    const name = `planner-backup-${currentDay}.json`;
    const file = new File([JSON.stringify(state, null, 2)], name, { type: 'application/json' });
    // On the iPhone the share sheet lets you choose "Save to Files".
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function describe(s) {
    const i = S.summary(s);
    return `<ul>
      <li>المهام الأساسية: ${num(i.essentials)}</li>
      <li>مهام لمرة واحدة: ${num(i.once)}</li>
      <li>أيام محفوظة: ${num(i.days)}${i.first ? ` (من ${num(i.first)} إلى ${num(i.last)})` : ''}</li>
    </ul>`;
  }

  async function importBackup(file) {
    let data = null;
    try {
      if (file.size < 5 * 1024 * 1024) data = S.parseBackup(await file.text());
    } catch (e) { /* unreadable file: handled below */ }
    if (!data) {
      ui.sheet = { type: 'message', title: 'ملف غير صالح', body: 'لم يتم الاستيراد. بياناتك الحالية لم تتغير.' };
      renderSheet();
      return;
    }
    confirmSheet('استبدال البيانات؟',
      `<p><strong>سيتم حذف بياناتك الحالية:</strong></p>${describe(state)}
       <p><strong>وستحل محلها بيانات الملف:</strong></p>${describe(data)}`,
      'نعم، استبدل', () => {
        state = data;
        L.catchUp(state, currentDay);
        toast('تم الاستيراد.');
      });
  }

  // ---------- Events ----------
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-a]');
    if (!el || el.disabled) return;
    // Midnight passed while the screen was open: redraw first, so we never tick the wrong day.
    if (L.today() !== currentDay) { refresh(); prompts(); render(); return; }
    actions[el.dataset.a](el);
  });

  // Typing is saved without redrawing, so the keyboard stays open.
  document.addEventListener('input', (event) => {
    const el = event.target;
    if (el.dataset.field && ui.sheet) ui.sheet.form[el.dataset.field] = el.value;
    if (el.dataset.note) { L.getDay(state, el.dataset.note).note = el.value; save(); }
    if (el.dataset.setting === 'motto') { state.settings.motto = el.value; save(); }
    if (el.dataset.setting === 'planTime' && el.value) { state.settings.planTime = el.value.slice(0, 5); save(); }
  });

  $('import-file').addEventListener('change', (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) importBackup(file);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= REOPEN_AFTER) { opened(); return; }
    if (refresh()) { prompts(); render(); }
  });

  // Catches midnight while the app stays on screen.
  setInterval(() => {
    if (L.today() !== currentDay) { refresh(); prompts(); render(); }
  }, 30000);

  // ---------- Start ----------
  const loaded = S.load(localStorage);
  state = loaded.state;
  if (loaded.damaged) {
    ui.sheet = { type: 'message', title: 'تعذر قراءة البيانات', body: 'احتفظنا بنسخة من البيانات القديمة على الهاتف، وبدأنا من جديد. إن كانت لديك نسخة احتياطية فاستوردها من الإعدادات.' };
  }
  opened();

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

  // For testing from the browser console only.
  window.plannerTest = { opened };
})();
