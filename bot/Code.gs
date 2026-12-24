// Общая логика сайта и бота: даты, серии, слияние данных с разных устройств.
const GOAL = 0.7; // доля ежедневных привычек, с которой день считается «в темпе»
const dnum = k => { const a = k.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]) / 864e5; };
const dstr = n => new Date(n * 864e5).toISOString().slice(0, 10);
const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const FREEZES = 2; // заморозок на календарный месяц
// День для всех меняется в 00:00 по Москве
const mskDay = ms => new Date(ms + 3 * 36e5).toISOString().slice(0, 10);
const emptyState = () => ({ habits: {}, days: {}, sick: {}, frz: {}, tasks: {}, set: { u: 0 } });

// Частоту привычки можно поменять, но для прошлых дней действует прежняя: она лежит в was
const perOn = (h, k) => { const w = (h.was || []).find(x => k < x.to); return w ? w.per : h.per; };
const habitsOn = (s, k) => Object.keys(s.habits).map(id => Object.assign({ id }, s.habits[id], { per: perOn(s.habits[id], k) }))
  .filter(h => h.from <= k && (!h.to || k < h.to)).sort((a, b) => a.order - b.order);
const isDone = (s, k, id) => ((s.days[k] || {})[id] || 0) > 0;
const isSick = (s, k) => Object.values(s.sick).some(p => !p.del && p.from <= k && (!p.to || k <= p.to));
const isFrozen = (s, k) => !!s.frz[k];

// Сколько ежедневных привычек закрыто и сколько нужно для темпа
function score(s, k) {
  const list = habitsOn(s, k).filter(h => h.per === 7), done = list.filter(h => isDone(s, k, h.id)).length;
  const need = Math.ceil(list.length * GOAL - 1e-9);
  return { n: list.length, done, need, ok: list.length > 0 && done >= need };
}
// День, который продолжает серию: в темпе и без болезни (болезнь ставит серию на паузу)
const counts = (s, k) => !isSick(s, k) && score(s, k).ok;
// Серия «в темпе»: дни болезни и заморозки её не увеличивают и не сбрасывают, сегодняшний день ещё не проигран
function tempo(s, today) {
  let run = 0, best = 0, from = '';
  if (!s.set.start) return { run, best, from };
  // since: начало серии, которое человек указал сам. Дни до первого дня на сайте верим на слово, записанные дни не меняем
  const a = dnum(s.set.start), z = s.set.since ? dnum(s.set.since) : a;
  if (z < a) { run = best = a - z; from = s.set.since; }
  for (let n = a, t = dnum(today); n <= t; n++) {
    const k = dstr(n); if (n === z) run = z > a ? 0 : run;
    if (counts(s, k)) { if (!run) from = k; run++; best = Math.max(best, run); }
    else if (!isSick(s, k) && !isFrozen(s, k) && n < t) run = 0;
  }
  return { run, best, from: run ? from : '' };
}
const freezesLeft = (s, k) => Math.max(0, FREEZES - Object.keys(s.frz).filter(d => d.slice(0, 7) === k.slice(0, 7)).length);
// Последний пропуск, из-за которого прервалась серия: какие дни заморозить и какая серия вернётся
function broken(s, today) {
  if (!s.set.start) return null;
  const start = dnum(s.set.start), miss = [], bad = n => { const k = dstr(n); return !counts(s, k) && !isSick(s, k) && !isFrozen(s, k); };
  let n = dnum(today) - 1;
  while (n >= start && !bad(n)) n--;
  while (n >= start && !counts(s, dstr(n))) { if (bad(n)) miss.push(dstr(n)); n--; }
  if (!miss.length || (n < start && !(s.set.since && s.set.since < s.set.start))) return null;
  const need = {}; miss.forEach(k => need[k.slice(0, 7)] = (need[k.slice(0, 7)] || 0) + 1);
  const can = Object.keys(need).every(m => need[m] <= freezesLeft(s, m)), t = Object.assign({}, s, { frz: Object.assign({}, s.frz) });
  miss.forEach(k => t.frz[k] = { u: 1 });
  return { miss, can, run: tempo(t, today).run };
}
function restore(s, today) { const b = broken(s, today); if (!b || !b.can) return false; b.miss.forEach(k => s.frz[k] = { u: Date.now() }); return true; }
// Дни без болезни
function health(s, today) {
  const t = dnum(today), ps = Object.values(s.sick).filter(p => !p.del && p.from <= today).sort((a, b) => a.from < b.from ? -1 : 1);
  let from = dnum(s.set.healthy || s.set.start || today), best = 0;
  for (const p of ps) {
    best = Math.max(best, dnum(p.from) - from);
    if (!p.to || p.to >= today) return { sick: t - dnum(p.from) + 1, run: 0, best };
    from = Math.max(from, dnum(p.to) + 1);
  }
  const run = Math.max(0, t - from + 1);
  return { sick: 0, run, best: Math.max(best, run) };
}
// Дни без болезни для показа. Если указано время начала, считаем полные сутки от него: 13 часов это ещё не день
function healthNow(s, today, nowMs) {
  const h = health(s, today), from = dstr(dnum(today) - h.run + 1), t = s.set.healthyT;
  if (h.sick || !h.run || !t || t === '00:00' || from !== s.set.healthy) return { sick: h.sick, days: h.run, best: h.best, text: h.run + ' ' + plural(h.run, 'день', 'дня', 'дней') };
  const ms = Math.max(0, nowMs - (dnum(from) * 864e5 + (+t.slice(0, 2) * 60 + +t.slice(3, 5)) * 6e4 - 3 * 36e5)), d = Math.floor(ms / 864e5), hr = Math.floor(ms / 36e5);
  return { sick: 0, days: d, best: h.best > h.run ? h.best : d, text: d ? d + ' ' + plural(d, 'день', 'дня', 'дней') : hr ? hr + ' ' + plural(hr, 'час', 'часа', 'часов') : Math.floor(ms / 6e4) + ' мин' };
}
function weekCount(s, k, id) {
  const n = dnum(k), mon = n - (new Date(n * 864e5).getUTCDay() + 6) % 7;
  let c = 0; for (let i = 0; i < 7; i++) if (isDone(s, dstr(mon + i), id)) c++;
  return c;
}
// Серия одной привычки: у ежедневной считаем дни, у недельной (например, зал) недели с выполненной целью. Болезнь это пауза
function habitRun(s, id, today) {
  const h = s.habits[id], a = dnum(h.from), t = dnum(today), z = h.since ? dnum(h.since) : a, monday = n => n - (new Date(n * 864e5).getUTCDay() + 6) % 7;
  let run = 0, best = 0, total = 0, from = '';
  if (z < a) { run = best = h.per === 7 ? a - z : (monday(a) - monday(z)) / 7; from = h.since; }
  const step = (n, ok, pause) => { if (ok) { if (!run) from = dstr(Math.max(n, a)); best = Math.max(best, ++run); } else if (!pause) run = 0; };
  for (let n = a; n <= t; n++) if (isDone(s, dstr(n), id)) total++;
  if (h.per === 7) for (let n = a; n <= t; n++) { const k = dstr(n), sick = isSick(s, k); if (n === z && z > a) run = 0; step(n, !sick && isDone(s, k, id), sick || isFrozen(s, k) || n === t); }
  else for (let w = monday(a); w <= t; w += 7) {
    if (z > a && w === monday(z)) run = 0;
    const end = Math.min(w + 6, t); let sick = false; for (let n = w; n <= end; n++) sick = sick || isSick(s, dstr(n));
    step(w, weekCount(s, dstr(w), id) >= Math.min(h.per, perOn(h, dstr(end))), sick || w + 6 >= t);
  }
  return { run, best, total, from: run ? from : '' };
}
// Свои серии («Без сладкого»): секундомер от момента t. Лежат среди привычек с kind 'ser' и датой из далёкого будущего,
// поэтому в список дел и в темп не попадают, а синхронизируются как всё остальное
const SER = '9999-12-31';
const seriesOf = s => Object.keys(s.habits).map(id => Object.assign({ id }, s.habits[id])).filter(h => h.kind === 'ser' && !h.del).sort((a, b) => a.made - b.made);
const passed = ms => { const m = Math.max(0, Math.floor(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24; return (d ? d + ' ' + plural(d, 'день', 'дня', 'дней') + ' ' : '') + (d || h ? h + ' ч ' : '') + m % 60 + ' мин'; };
// Разовые задачи со сроком t (мс), done это время выполнения
const tasksOf = s => Object.keys(s.tasks || {}).map(id => Object.assign({ id }, s.tasks[id])).filter(a => !a.del).sort((a, b) => a.t - b.t);
// Итоги месяца m ('2026-12'): дни в темпе, отметки ежедневных привычек, задачи. Дни болезни не в счёт
function monthStats(s, m, today) {
  const r = { days: 0, ok: 0, done: 0, all: 0, sick: 0, tasks: tasksOf(s).filter(a => a.done && mskDay(a.done).slice(0, 7) === m).length };
  if (!s.set.start) return r;
  for (let n = Math.max(dnum(m + '-01'), dnum(s.set.start)), t = dnum(today); n <= t && dstr(n).slice(0, 7) === m; n++) {
    const k = dstr(n); if (isSick(s, k)) { r.sick++; continue; }
    const q = score(s, k); r.days++; r.ok += q.ok ? 1 : 0; r.done += q.done; r.all += q.n;
  }
  return r;
}
// Когда и как делать готовые привычки. t: время от подъёма (w), до сна (s) или по часам (f), в минутах. p: утро, день, вечер
const GUIDE = [
  { n: 'Встать вовремя', p: 'm', t: [['w', 0]], how: ['Поставь будильник подальше от кровати, чтобы пришлось встать.', 'Как прозвенел, сядь и опусти ноги на пол.', 'Открой шторы или включи яркий свет.'], min: 'Встань не позже чем через 10 минут после будильника.' },
  { n: 'Заправить кровать', p: 'm', t: [['w', 5]], how: ['Встряхни одеяло и подушку.', 'Расправь простыню.', 'Накрой покрывалом. Всё занимает около двух минут.'], min: 'Просто расправь одеяло.' },
  { n: 'Зарядка', p: 'm', t: [['w', 15]], how: ['Плечи и шея: по 5 плавных движений в каждую сторону.', 'Наклоны в стороны и повороты корпуса: по 8 раз.', 'Приседания до удобной глубины: 8–10 раз, можно держаться за стул.', 'Потянись вверх и спокойно подыши минуту.'], min: 'Потянись и сделай 5 приседаний.', care: 'Двигайся без боли. Если закружилась голова, остановись.' },
  { n: 'Холодный душ', p: 'm', t: [['w', 30]], how: ['Начни с тёплой воды.', 'В конце сделай воду прохладнее на 15–30 секунд, начиная с ног.', 'Дыши ровно, не задерживай дыхание.', 'Если всё хорошо, понемногу добавляй время.'], min: 'Ополосни прохладной водой ноги и руки до локтя.', care: 'При болезнях сердца, высоком давлении, беременности или простуде сначала спроси врача.' },
  { n: 'Витамины', p: 'm', t: [['w', 60]], how: ['Держи упаковку рядом с чашкой, чтобы не забыть.', 'Посмотри в инструкции: до еды или после.', 'Прими в той дозе, которую назначил врач.', 'Сразу поставь отметку, чтобы не выпить второй раз.'], care: 'Если пропустил приём, не удваивай следующий: загляни в инструкцию или спроси врача.' },
  { n: 'Пить воду', p: 'd', t: [['w', 120], ['f', 780], ['f', 1020]], how: ['Поставь стакан или бутылку на видное место.', 'Выпей по стакану утром, днём и ближе к вечеру.', 'В жару и после тренировки пей чаще.', 'Отметь привычку после последнего стакана: тогда напоминания на сегодня закончатся.'], min: 'Один стакан прямо сейчас.', care: 'Если врач ограничил жидкость, следуй его совету.' },
  { n: 'Упражнения на осанку', p: 'd', t: [['f', 840]], how: ['Встань к стене: затылок, лопатки и таз касаются её. Постой минуту.', 'Сведи лопатки, задержи на 5 секунд, повтори 10 раз.', 'Потянись макушкой вверх, плечи опусти.', 'Если работаешь сидя, вставай хотя бы раз в час.'], min: 'Одна минута у стены.', care: 'Если спина болит, упражнения лучше подобрать с врачом.' },
  { n: 'Прогулка', p: 'e', t: [['f', 1080]], how: ['Выйди на 20–30 минут в удобном темпе.', 'Телефон убери в карман.', 'Выбери маршрут заранее, чтобы не раздумывать.'], min: 'Обойди вокруг дома за 5 минут.' },
  { n: 'Зал', a: ['Тренировка'], p: 'e', t: [['f', 1110]], how: ['Собери сумку заранее.', 'Разминка: 5–10 минут.', 'Основная часть: 30–50 минут, между подходами отдыхай.', 'В конце растяжка и вода.'], min: 'Приди и сделай половину. Это тоже тренировка.', care: 'Вес прибавляй понемногу. При острой боли остановись.' },
  { n: 'Массажный коврик', a: ['Коврик с иголками'], p: 'e', t: [['s', -90]], how: ['Положи коврик на ровное место.', 'Ляг медленно, в первые дни в тонкой футболке.', 'Начни с 5 минут, постепенно дойди до 15.', 'Вставай не спеша, через бок.'], min: 'Полежи 3 минуты.', care: 'Не ложись на повреждённую кожу. При диабете, плохой свёртываемости крови или беременности сначала спроси врача.' },
  { n: 'Почитать', p: 'e', t: [['s', -45]], how: ['Положи книгу на подушку ещё днём.', 'Телефон оставь в другой комнате.', 'Читай 10–20 минут.'], min: 'Одна страница.' },
  { n: 'Лечь вовремя', p: 'e', t: [['s', -15]], how: ['За час до сна убавь свет и убери экран.', 'Проветри комнату и подготовь вещи на утро.', 'Ложись в одно и то же время, даже в выходные.'], min: 'Отложи телефон и ляг, даже если ещё не хочется спать.' }
];
const guideOf = h => { const x = (h.name || '').trim().toLowerCase(), g = GUIDE.find(g => [g.n].concat(g.a || []).some(n => n.toLowerCase() === x)) || {}, own = (h.how || '').split('\n').map(l => l.trim()).filter(Boolean); return { p: g.p, t: g.t || [], how: own.length ? own : g.how || [], min: g.min || '', care: g.care || '' }; };
const tmin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5), tstr = m => { m = (m % 1440 + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); };
// «09:00, 13:00 и 17:00»
const timesText = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1] : a.join('');
const atOf = h => (Array.isArray(h.at) ? h.at : []).filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));
// Какое время посоветовать: от подъёма и отбоя, указанных в распорядке
const WAKE = '07:00', BED = '22:30', PER_DAYS = { 1: [6], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const suggest = (h, wake, bed) => guideOf(h).t.map(x => tstr(x[1] + (x[0] === 'w' ? tmin(wake || WAKE) : x[0] === 's' ? tmin(bed || BED) : 0))).sort();
// Утро, день, вечер или любое время: по выбору человека, по напоминанию или по совету
const DAYPARTS = [['m', 'Утро'], ['d', 'День'], ['e', 'Вечер'], ['a', 'В любое время']];
const partOf = h => { if (h.part) return h.part; const t = atOf(h)[0]; return t ? (tmin(t) < 720 ? 'm' : tmin(t) < 1020 ? 'd' : 'e') : guideOf(h).p || 'a'; };
// Дни недели привычки (wd): 1 понедельник … 7 воскресенье. Пусто: любые дни
const DAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], dow = k => (new Date(dnum(k) * 864e5).getUTCDay() + 6) % 7 + 1;
const wdText = h => h.wd && h.wd.length && h.wd.length < 7 ? h.wd.map(n => DAYS_RU[n - 1]).join(', ') : '';
const freqText = h => wdText(h) ? 'По дням: ' + wdText(h) : h.per === 7 ? 'Каждый день' : h.per + ' ' + plural(h.per, 'раз', 'раза', 'раз') + ' в неделю, дни любые';
const offDay = (h, k) => !!(h.per < 7 && h.wd && h.wd.length && h.wd.indexOf(dow(k)) < 0); // сегодня по плану отдых
const nextDay = (h, k) => { for (let i = 1; i < 8; i++) { const d = dstr(dnum(k) + i); if (!offDay(h, d)) return i === 1 ? 'завтра' : DAYS_RU[dow(d) - 1]; } return ''; };
const planned = (s, k) => { const key = h => (offDay(h, k) ? 1e6 : 0) + DAYPARTS.findIndex(p => p[0] === partOf(h)) * 1e4 + tmin(atOf(h)[0] || suggest(h, s.set.wake, s.set.bed)[0] || '23:59'); return habitsOn(s, k).map((h, i) => [key(h), i, h]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); };
// Что делать сейчас и что дальше. Дела со временем: привычки этого дня недели и задачи
function agenda(s, k, nowMs) {
  const wd = (new Date(dnum(k) * 864e5).getUTCDay() + 6) % 7 + 1, m0 = dnum(k) * 864e5 - 3 * 36e5, L = [];
  for (const h of planned(s, k)) { if (h.wd && h.wd.length && h.wd.indexOf(wd) < 0) continue; const done = isDone(s, k, h.id), full = h.per < 7 && weekCount(s, k, h.id) >= h.per; if (full && !done) continue; atOf(h).forEach(t => L.push({ id: h.id, name: h.name, h, t: m0 + tmin(t) * 6e4, done })); }
  for (const a of tasksOf(s)) if (mskDay(a.t) === k || (!a.done && a.t < m0)) L.push({ id: a.id, name: a.x, task: true, t: a.t, done: !!a.done });
  L.sort((a, b) => a.t - b.t); const open = L.filter(x => !x.done), past = open.filter(x => x.t <= nowMs), next = open.filter(x => x.t > nowMs);
  const cur = past[past.length - 1] || null;
  return { list: L, now: cur, next: next.filter(x => !cur || x.id !== cur.id)[0] || null };
}
function mark(s, k, id, on) {
  const d = s.days[k] = s.days[k] || {}, t = Math.max(Math.floor(Date.now() / 1000), Math.abs(d[id] || 0) + 1);
  d[id] = on ? t : -t;
}
function editHabit(s, today, id, d) {
  const h = s.habits[id], was = (h.was || []).slice(), last = was[was.length - 1];
  if (d.per !== h.per && h.from < today && !(last && last.to === today)) was.push({ to: today, per: h.per });
  s.habits[id] = Object.assign({}, h, d, { u: Date.now() }, was.length ? { was } : {});
}
function setSick(s, today, on) {
  const u = Date.now(), open = Object.keys(s.sick).filter(i => !s.sick[i].del && !s.sick[i].to);
  if (on && !open.length) {
    // Если сегодня уже нажимали «Выздоровел», продолжаем ту же болезнь
    const y = dstr(dnum(today) - 1), prev = Object.keys(s.sick).find(i => !s.sick[i].del && s.sick[i].to === y);
    if (prev) s.sick[prev] = { from: s.sick[prev].from, to: '', u };
    else s.sick['s' + u.toString(36)] = { from: today, to: '', u };
  }
  if (!on) for (const i of open) {
    const p = s.sick[i];
    s.sick[i] = p.from >= today ? { from: p.from, to: p.from, del: true, u } : { from: p.from, to: dstr(dnum(today) - 1), u };
  }
}
// Настройки берём свежие, но начало серии всегда самое раннее: второе устройство не должно обнулить серию
function mergeSet(a, b) {
  const n = (b.u || 0) > (a.u || 0) ? b : a, o = n === a ? b : a, r = Object.assign({}, o, n);
  if (o.start && (!n.start || o.start < n.start)) { r.start = o.start; if (!n.healthy || n.healthy === n.start) r.healthy = o.healthy; }
  return r;
}
// Слияние: побеждает более свежая запись, отметки сравниваются по одной
function merge(a, b) {
  const r = JSON.parse(JSON.stringify(Object.assign(emptyState(), a))); b = Object.assign(emptyState(), b);
  for (const c of ['habits', 'sick', 'frz', 'tasks']) for (const id in b[c]) {
    const x = r[c][id], y = b[c][id]; if (!x) { r[c][id] = y; continue; }
    const n = (y.u || 0) > (x.u || 0) ? y : x, o = n === x ? y : x;
    // Ту же привычку выбрали на втором устройстве позже: прошлые дни остаются
    r[c][id] = c === 'habits' && o.from < n.from ? Object.assign({}, n, { from: o.from }, o.was && !n.was ? { was: o.was } : {}) : n;
  }
  for (const k in b.days) { const d = r.days[k] = r.days[k] || {}; for (const id in b.days[k]) if (Math.abs(b.days[k][id]) > Math.abs(d[id] || 0)) d[id] = b.days[k][id]; }
  r.set = mergeSet(r.set, b.set);
  return r;
}

// ===== Бот «В темпе» для Google Apps Script =====
// В «Свойствах скрипта» нужны TOKEN (от @BotFather) и SITE (адрес сайта, https://…/).
// Один раз запусти setup, затем опубликуй как веб-приложение (см. README).
const COL = { key: 0, chat: 1, m: 2, e: 3, lastM: 4, lastE: 5, state: 6, login: 16, pass: 17, sent: 18, tasks: 19, pend: 20 }, CHUNK = 45000, PARTS = 10, MAX_USERS = 100;
const VER = 11; // номер версии: поменяй его, когда меняешь код бота
const props = () => PropertiesService.getScriptProperties();
let sheet_, token_; // Google обнуляет их при каждом запуске
const sheet = () => sheet_ || (sheet_ = SpreadsheetApp.openById(props().getProperty('SHEET')).getSheets()[0]);

function setup() {
  const P = props();
  if (!P.getProperty('TOKEN') || !P.getProperty('SITE')) throw new Error('Сначала добавь TOKEN и SITE в свойства скрипта');
  if (!P.getProperty('SHEET')) {
    const ss = SpreadsheetApp.create('В темпе: данные бота'), sh = ss.getSheets()[0];
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
    P.setProperty('SHEET', ss.getId());
  }
  const me = tg('getMe', {});
  if (!me.ok) throw new Error('Telegram не принял TOKEN: ' + me.description);
  tg('deleteWebhook', {});
  ['MENU', 'HOOKON', 'HOOKT'].forEach(k => P.deleteProperty(k));
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(1).create();
  Logger.log('Готово. Бот: @' + me.result.username);
}

// Для проверки: 5 личных ссылок без Telegram. Запусти вручную, ссылки появятся в журнале выполнения
function testLinks() {
  locked(() => { for (let i = 1; i <= 5; i++) {
    const n = 'тест ' + i, have = accounts().findIndex(a => a[0] === n);
    if (have < 0) { if (!newRow('')) throw new Error('Мест больше нет'); sheet().getRange(users().length, COL.login + 1).setNumberFormat('@').setValue(n); }
    Logger.log(n + ': ' + link(users()[have < 0 ? users().length - 1 : have][COL.key]));
  } });
}
// Удаляет только тестовые ссылки, которым не задали пароль и не подключили Telegram
function deleteTestLinks() {
  locked(() => { for (let i = accounts().length - 1; i >= 0; i--) { const a = accounts()[i]; if (/^тест [1-5]$/.test(a[0]) && !a[1] && !users()[i][COL.chat]) sheet().deleteRow(i + 1); } });
}

// Меню команд обновляется само, когда меняется код
const MENU = [['today', 'Сегодня: привычки и задачи'], ['plan', 'Распорядок по часам'], ['tasks', 'Мои задачи'], ['remind', 'Напоминания'], ['stats', 'Статистика'], ['help', 'Что я умею'], ['start', 'Личная ссылка на сайт'], ['stop', 'Выключить напоминания'], ['delete', 'Удалить мои данные']].map(c => ({ command: c[0], description: c[1] }));
function menu() { const v = MENU.map(c => c.command).join(), P = props(); if (P.getProperty('MENU') !== v && tg('setMyCommands', { commands: MENU }).ok) P.setProperty('MENU', v); }

const tgReq = (method, body) => ({ url: 'https://api.telegram.org/bot' + (token_ || (token_ = props().getProperty('TOKEN'))) + '/' + method, method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
const tgRes = r => { try { return JSON.parse(r.getContentText()); } catch (e) { return { ok: false, description: 'HTTP ' + r.getResponseCode() }; } };
function tg(method, body) { const q = tgReq(method, body), url = q.url; delete q.url; return tgRes(UrlFetchApp.fetch(url, q)); }
const tgAll = L => UrlFetchApp.fetchAll(L.map(x => tgReq(x[0], x[1]))).map(tgRes);

// --- Хранение: одна строка на человека ---
function users() { const sh = sheet(), n = sh.getLastRow(); return n ? sh.getRange(1, 1, n, COL.state).getDisplayValues() : []; }
function readState(row) { const t = sheet().getRange(row, COL.state + 1, 1, PARTS).getValues()[0].join(''); return t ? JSON.parse(t) : emptyState(); }
function writeState(row, s) {
  // Экранируем эмодзи и знаки, которые Таблица может испортить на стыке ячеек или принять за формулу
  const t = JSON.stringify(s).replace(/[='+\ud800-\udfff]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)), hm = v => /^\d\d:\d\d$/.test(v) ? v : '';
  if (t.length > CHUNK * PARTS) throw new Error('too big');
  const sh = sheet(), out = []; for (let i = 0; i < PARTS; i++) out.push(t.slice(i * CHUNK, (i + 1) * CHUNK));
  sh.getRange(row, COL.state + 1, 1, PARTS).setNumberFormat('@').setValues([out]);
  sh.getRange(row, COL.m + 1, 1, 2).setNumberFormat('@').setValues([[hm(s.set.m), hm(s.set.e)]]);
}
function locked(f) { const l = LockService.getScriptLock(); l.waitLock(20000); try { const r = f(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); } }
function rowsAll() { const sh = sheet(), n = sh.getLastRow(); return n ? sh.getRange(1, 1, n, COL.pend + 1).getValues().map(r => r.map(String)) : []; }
const stateOf = r => { const t = r.slice(COL.state, COL.state + PARTS).join(''); return Object.assign(emptyState(), t ? JSON.parse(t) : {}); };
// Одинаковы ли данные, порядок полей не важен
const flat = v => v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(flat) + ']' : '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + flat(v[k])) + '}') : JSON.stringify(v), same = (a, b) => flat(a) === flat(b);
function change(chat, f) { return locked(() => { const R = rowsAll(), i = R.findIndex(u => u[COL.chat] === String(chat)); if (i < 0) return null; const s = stateOf(R[i]), was = flat(s); f(s); if (flat(s) !== was) writeState(i + 1, s); return s; }); }

// --- Вход по имени и паролю. Пароль хранится только в виде хеша с солью и секретом из свойств скрипта ---
const hex = s => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
function hashPass(p, salt) {
  let sec = props().getProperty('PEPPER'); if (!sec) { sec = hex(Utilities.getUuid() + Utilities.getUuid()); props().setProperty('PEPPER', sec); }
  let h = sec + salt + encodeURIComponent(p); for (let i = 0; i < 100; i++) h = hex(h + sec); return salt + ':' + h;
}
function newRow(chat) {
  if (users().length >= MAX_USERS) return null;
  const u = ['k' + hex(Utilities.getUuid() + Utilities.getUuid()).slice(0, 32), chat, '', '', '', ''], sh = sheet();
  sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setNumberFormat('@').setValues([u]); return u;
}
const accounts = () => { const sh = sheet(), n = sh.getLastRow(); return n ? sh.getRange(1, COL.login + 1, n, 2).getDisplayValues() : []; };
function auth(q) {
  const n = String(q.n || '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/ё/g, 'е'), p = String(q.p || '');
  if (!/^[a-zа-я0-9][a-zа-я0-9 ._-]{1,29}$/.test(n)) return { err: 'name' };
  if (p.length < 6 || p.length > 100) return { err: 'pass' };
  const cache = CacheService.getScriptCache(), i = accounts().findIndex(a => a[0] === n);
  if (q.op === 'login') {
    const f = 'fail' + encodeURIComponent(n), bad = +(cache.get(f) || 0);
    if (bad >= 10) return { err: 'wait' }; // защита от подбора: пауза 15 минут
    const real = i < 0 ? '' : accounts()[i][1];
    if (!real || hashPass(p, real.split(':')[0]) !== real) { cache.put(f, String(bad + 1), 900); return { err: 'wrong' }; }
    cache.remove(f); return { k: users()[i][COL.key] };
  }
  if (q.op !== 'reg') return { err: 'bad' };
  // Если сайт уже связан с ботом, имя и пароль добавляются к тем же данным
  let row = q.k ? users().findIndex(u => u[COL.key] === q.k) + 1 : 0;
  if (q.k && !row) return { err: 'nokey' };
  if (i >= 0 && i + 1 !== row) return { err: 'taken' };
  if (!row) {
    const c = +(cache.get('regs') || 0); if (c >= 20) return { err: 'wait' }; cache.put('regs', String(c + 1), 3600);
    if (!newRow('')) return { err: 'full' }; row = users().length;
  }
  sheet().getRange(row, COL.login + 1, 1, 2).setNumberFormat('@').setValues([[n, hashPass(p, hex(Utilities.getUuid()).slice(0, 16))]]);
  return { k: users()[row - 1][COL.key] };
}

// --- Сайт присылает данные и получает объединённые ---
function doPost(e) {
  if (e.parameter && e.parameter.hook) { // сообщение от Telegram, адрес с секретом знает только он
    if (e.parameter.hook === props().getProperty('HOOK')) try { once(JSON.parse(e.postData.contents), true); } catch (x) { console.error(x); }
    return HtmlService.createHtmlOutput('ok');
  }
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.op === 'ver') out = { ver: VER, fast: props().getProperty('HOOKON') === '1' };
    else if (q.op) out = locked(() => auth(q));
    else if (!/^k[0-9a-f]{32}$/.test(q.k || '') || !q.state || typeof q.state !== 'object') out = { err: 'bad' };
    else {
      // Сначала без очереди: сайт спрашивает раз в минуту, и чаще всего ничего не изменилось
      const find = () => { const R = rowsAll(), i = R.findIndex(u => u[COL.key] === q.k); return i < 0 ? null : { row: i + 1, u: R[i], s: stateOf(R[i]) }; };
      const reply = (x, s) => ({ state: s, login: x.u[COL.login], tg: !!x.u[COL.chat] });
      const x = find(), s = x && merge(x.s, q.state);
      if (!x) out = { err: 'nokey' };
      else if (same(x.s, s)) out = reply(x, s);
      else out = locked(() => { const x = find(); if (!x) return { err: 'nokey' }; const s = merge(x.s, q.state); if (!same(x.s, s)) writeState(x.row, s); return reply(x, s); });
    }
  } catch (x) { out = { err: 'fail' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// --- Быстрый режим: Telegram сам присылает сообщения в doPost. Включается, когда опубликована эта же версия кода,
// и выключается при сбоях: тогда бот снова проверяет сообщения раз в минуту ---
function deployed() {
  try {
    const m = /https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.exec(UrlFetchApp.fetch(props().getProperty('SITE').replace(/\/?$/, '/') + 'config.js?t=' + Date.now(), { muteHttpExceptions: true }).getContentText());
    if (!m) return null;
    const r = JSON.parse(UrlFetchApp.fetch(m[0], { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ op: 'ver' }), muteHttpExceptions: true }).getContentText());
    return r.ver >= 7 ? m[0] : null; // с седьмой версии скрипт умеет принимать сообщения сам
  } catch (e) { return null; }
}
function hooked() {
  const P = props(), t = Date.now(), on = P.getProperty('HOOKON') === '1'; if (t < +(P.getProperty('HOOKT') || 0)) return on;
  P.setProperty('HOOKT', String(t + 10 * 6e4)); const api = deployed();
  if (on) {
    const i = tg('getWebhookInfo', {}).result || {}, bad = i.pending_update_count > 0 && i.last_error_date && t / 1000 - i.last_error_date < 900;
    if (api && !bad && i.url === api + '?hook=' + P.getProperty('HOOK')) return true; // адрес развертывания сменился: подключаемся заново
    tg('deleteWebhook', {}); P.setProperty('HOOKON', '0'); if (bad) P.setProperty('HOOKT', String(t + 6 * 36e5)); if (bad || !api) return false;
  }
  if (!api) return false;
  let k = P.getProperty('HOOK'); if (!k) { k = hex(Utilities.getUuid() + Utilities.getUuid()).slice(0, 40); P.setProperty('HOOK', k); }
  if (!tg('setWebhook', { url: api + '?hook=' + k, allowed_updates: ['message', 'callback_query'], max_connections: 1 }).ok) return false;
  P.setProperty('HOOKON', '1'); return true;
}
function once(up, hook) { // одно и то же сообщение не обрабатываем дважды
  const c = CacheService.getScriptCache(), k = 'up' + up.update_id, P = props(); if (c.get(k)) return; c.put(k, '1', 21600);
  if (!hook) { P.setProperty('OFFSET', String(up.update_id + 1)); P.setProperty('SEEN', String(Date.now())); }
  try { onUpdate(up); } catch (e) {
    console.error(e); const m = up.message || (up.callback_query || {}).message;
    if (m) try { tg('sendMessage', { chat_id: m.chat.id, text: 'Что-то пошло не так. Попробуй ещё раз через минуту.' }); } catch (x) {}
  }
}

// --- Раз в минуту: сообщения (если быстрый режим выключен), напоминания, копии ---
function tick() {
  const P = props();
  if (!hooked()) {
    const old = Date.now() - +(P.getProperty('SEEN') || 0) > 5 * 864e5; // после недели тишины Telegram начинает нумерацию заново
    const r = tg('getUpdates', { offset: old ? 0 : +(P.getProperty('OFFSET') || 0), timeout: 0, allowed_updates: ['message', 'callback_query'] });
    if (r.ok) r.result.forEach(u => once(u));
  }
  const sh = sheet(), n = sh.getLastRow(), all = n ? sh.getRange(1, 1, n, COL.pend + 1).getDisplayValues() : [], st = n ? sh.getRange(1, COL.state + 1, n, PARTS).getValues() : [];
  all.forEach((u, i) => { if (u[COL.tasks][0] === '[') try { const L = JSON.parse(u[COL.tasks]); change(u[COL.chat], s => L.forEach(a => { s.tasks['t' + a.id] = { x: a.x, t: a.t, u: Date.now() }; })); putCell(i + 1, COL.tasks, ''); return; } catch (e) { console.error(e); } // задачи из прошлой версии
    const text = st[i].join(''); for (const f of [() => remind(u, i + 1), () => remindHabits(u, i + 1, text), () => remindTasks(u, i + 1, text)]) try { f(); } catch (e) { console.error(e); } });
  try { menu(); backup(); } catch (e) { console.error(e); }
}
// Копия всех данных раз в 12 часов: отдельные листы той же Таблицы, храним 14 последних (неделю)
const copies = ss => ss.getSheets().filter(s => /^Копия /.test(s.getName())).sort((a, b) => a.getName() < b.getName() ? -1 : 1);
function backup() {
  const P = props(), t = Date.now(), H = 36e5; if (t - +(P.getProperty('COPY') || 0) < 12 * H) return;
  P.setProperty('COPY', String(t - 11 * H)); // если не выйдет, повторим через час
  locked(() => {
    const ss = SpreadsheetApp.openById(P.getProperty('SHEET')); if (!sheet().getLastRow()) return;
    sheet().copyTo(ss).setName('Копия ' + now().toISOString().slice(0, 16).replace('T', ' ').replace(':', '-'));
    const c = copies(ss); c.slice(0, Math.max(0, c.length - 14)).forEach(s => ss.deleteSheet(s));
  });
  P.setProperty('COPY', String(t));
}
// Человек удалил свои данные: убираем их и из копий
function forget(key) { copies(SpreadsheetApp.openById(props().getProperty('SHEET'))).forEach(s => { const n = s.getLastRow(), i = n ? s.getRange(1, 1, n, 1).getDisplayValues().findIndex(r => r[0] === key) : -1; if (i >= 0) s.deleteRow(i + 1); }); }

// --- Мелочи ---
const now = () => new Date(Date.now() + 3 * 36e5); // московское время в полях UTC
const mins = t => { const a = t.split(':').map(Number); return a[0] * 60 + a[1]; };
const hhmm = t => ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2);
const link = k => props().getProperty('SITE').replace(/\/?$/, '/') + '#k=' + k;
const B = (text, callback_data) => ({ text, callback_data }), cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
const WD = DAYS_RU, isTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const days = n => n + ' ' + plural(n, 'день', 'дня', 'дней');
const timesOf = atOf, daysOf = h => h.wd && h.wd.length ? h.wd : [1, 2, 3, 4, 5, 6, 7];
const putCell = (row, col, v) => sheet().getRange(row, col + 1).setNumberFormat('@').setValue(v);
const jsonOf = (v, d) => { try { return JSON.parse(v) || d; } catch (e) { return d; } };
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const taskWhen = (t, nowMs) => { const k = mskDay(t), d = dnum(k) - dnum(mskDay(nowMs)), at = new Date(t + 3 * 36e5); return (d === 0 ? 'Сегодня' : d === 1 ? 'Завтра' : d === -1 ? 'Вчера' : at.getUTCDate() + ' ' + MONTHS[at.getUTCMonth()] + (k.slice(0, 4) === mskDay(nowMs).slice(0, 4) ? '' : ' ' + k.slice(0, 4))) + ' в ' + hhmm(at.getUTCHours() * 60 + at.getUTCMinutes()); };
const open = s => tasksOf(s).filter(a => !a.done);

// --- Экраны бота: текст и кнопки ---
function status(s, day, brief) {
  const h = health(s, day), t = tempo(s, day), c = score(s, day);
  if (!s.set.start) return 'Привычек пока нет. Напиши, например: добавь привычку зарядка в 9:00.\n\nЕсли на сайте они уже есть, значит, он со мной не связан. Открой на сайте настройки и нажми «Открыть бота».';
  if (h.sick) return `Болеешь ${h.sick}-й день. Отдыхай, серия в темпе (${days(t.run)}) подождёт.`;
  const b = broken(s, day), ice = b && b.can ? `\n\nСерия прервалась. Заморозка вернёт ${days(b.run)}, нужно заморозок: ${b.miss.length}.` : '';
  const left = planned(s, day).filter(x => x.per === 7 && !isDone(s, day, x.id)).map(x => '• ' + x.name + (timesOf(x).length ? ', ' + timesText(timesOf(x)) : ''));
  return `В темпе: ${days(t.run)}\nБез болезни: ${healthNow(s, day, Date.now()).text}` + (!c.n ? '' : `\nСегодня: ${c.done} из ${c.n}` + (c.ok ? ', день засчитан' : `, до темпа ещё ${c.need - c.done}`)) + (left.length && !brief ? '\n\nОсталось:\n' + left.join('\n') : '') + ice;
}
function vToday(k, s, day, pre) {
  const t = Date.now(), end = (dnum(day) + 1) * 864e5 - 3 * 36e5, T = open(s).filter(a => a.t < end), n = dnum(day), sick = isSick(s, day), b = broken(s, day);
  const text = (pre || '') + status(s, day, true) + (T.length ? '\n\nЗадачи:\n' + T.slice(0, 15).map(a => `• ${a.x}, ${a.t < t ? 'срок прошёл: ' : ''}${taskWhen(a.t, t).toLowerCase()}`).join('\n') : '') + (planned(s, day).some(h => offDay(h, day) && !isDone(s, day, h.id)) ? '\n\nСегодня отдых: ' + planned(s, day).filter(h => offDay(h, day) && !isDone(s, day, h.id)).map(h => `${h.name} (${nextDay(h, day).toLowerCase()})`).join(', ') : '');
  const all = planned(s, day).slice(0, 30), rest = all.filter(h => offDay(h, day) && !isDone(s, day, h.id));
  const rows = all.filter(h => rest.indexOf(h) < 0).map(h => [B((isDone(s, day, h.id) ? '✅ ' : '⬜️ ') + cut(h.name, 40) + (timesOf(h).length ? ', ' + timesText(timesOf(h)) : '') + (h.per < 7 ? ` (${weekCount(s, day, h.id)} из ${h.per} за неделю)` : ''), 'c:' + n + ':' + h.id)]);
  if (s.set.start) rows.push(sick ? [B('Выздоровел(а)', 'well')] : [B('Всё сделано', 'a:' + n), B('Я болею', 'sick')]);
  if (b && b.can) rows.push([B('Восстановить серию', 'ice')]);
  rows.push([B('Распорядок', 'v:plan'), { text: 'Открыть сайт', url: link(k) }]);
  return { text, kb: { inline_keyboard: rows } };
}
function vTasks(s, pre) {
  const L = open(s).slice(0, 25), t = Date.now(), wk = tasksOf(s).filter(a => a.done > t - 7 * 864e5).length, tail = wk ? `\n\nСделано за 7 дней: ${wk}` : '';
  return { text: (pre || '') + (L.length ? 'Твои задачи. Нажми на задачу, чтобы изменить:\n' + L.map((a, i) => `${i + 1}. ${a.x}\n    ${taskWhen(a.t, t)}${a.t < t ? ', срок прошёл' : ''}`).join('\n') : 'Задач пока нет. Напиши, например: завтра в 18:30 позвонить врачу.') + tail,
    kb: { inline_keyboard: L.map((a, i) => [B(`${i + 1}. ${cut(a.x, 32)}`, 't:' + a.id), B('✅', 'dl:' + a.id)]).concat([[B('Новая задача', 'new')]]) } };
}
function vTask(s, id, pre) {
  const a = tasksOf(s).find(x => x.id === id); if (!a) return vTasks(s, 'Этой задачи уже нет.\n\n'); const t = Date.now();
  return { text: (pre || '') + `${a.x}\n${taskWhen(a.t, t)}. ` + (a.done ? 'Сделано.' : a.t < t ? 'Срок прошёл.' : leadText(Object.assign({}, a, { r: leadsOf(a).filter(l => a.t - l * 6e4 > t) }))),
    kb: { inline_keyboard: a.done ? [[B('Вернуть в список', 'r:' + id)], [B('К списку задач', 'v:tasks')]] : [[B('Сделано', 'd:' + id), B('Удалить', 'x:' + id)], [B('+10 минут', 'q:' + id + ':10'), B('+1 час', 'q:' + id + ':60'), B('+1 день', 'q:' + id + ':1440')], [B('Другое время', 'tt:' + id), B('Изменить текст', 'tn:' + id)], [B('Когда напоминать', 'tr:' + id)], [B('К списку задач', 'v:tasks')]] } };
}
function vLead(s, id) {
  const a = tasksOf(s).find(x => x.id === id); if (!a) return vTasks(s, 'Этой задачи уже нет.\n\n'); const L = a.q ? [] : leadsOf(a), b = [5, 10, 15, 30, 60, 120, 1440].concat(L.filter(l => [5, 10, 15, 30, 60, 120, 1440].indexOf(l) < 0)).map(l => B((L.indexOf(l) >= 0 ? '✅ ' : '') + 'За ' + leadName(l), 'tl:' + id + ':' + l));
  return { text: `${a.x}\n${taskWhen(a.t, Date.now())}. ${leadText(a)}\n\nНажми, за сколько напоминать. Можно выбрать несколько.`, kb: { inline_keyboard: [b.slice(0, 3), b.slice(3, 6), b.slice(6), [B(a.q ? 'Включить напоминание' : 'Не напоминать', 'tl:' + id + ':0')], [B('Назад', 't:' + id)]] } };
}
const habitTimes = h => timesOf(h).length ? timesOf(h).join(', ') + (daysOf(h).length < 7 ? ' (' + daysOf(h).map(n => WD[n - 1]).join(', ') + ')' : '') : 'нет';
function vRem(s, day, pre) {
  const L = planned(s, day).slice(0, 30);
  return { text: (pre || '') + `Напоминания. Нажми, чтобы изменить. Время московское.\n\nУтром, список дел: ${s.set.m || 'нет'}\nВечером, если день ещё не в темпе: ${s.set.e || 'нет'}` + (L.length ? '\n\nПривычки:\n' + L.map(h => `• ${h.name}: ${habitTimes(h)}`).join('\n') : '') + (s.set.off ? '\n\nСейчас напоминания о привычках выключены.' : '') + '\n\nЗадачи со сроком лежат отдельно, в разделе «Задачи».',
    kb: { inline_keyboard: (s.set.off ? [[B('Включить напоминания', 'on')]] : []).concat([[B('Утром: ' + (s.set.m || 'нет'), 'g:m'), B('Вечером: ' + (s.set.e || 'нет'), 'g:e')]], L.map(h => [B(cut(h.name, 30) + ': ' + (timesOf(h).join(', ') || 'нет'), 'H:' + h.id)])) } };
}
function vGen(s, k) {
  const cur = s.set[k], opt = k === 'm' ? ['07:00', '07:30', '08:00', '08:30', '09:00', '10:00'] : ['19:00', '20:00', '20:30', '21:00', '22:00', '23:00'], b = opt.map(t => B((t === cur ? '✅ ' : '') + t, 'G:' + k + ':' + t.replace(':', '')));
  return { text: (k === 'm' ? 'Утреннее сообщение со списком дел' : 'Вечернее сообщение, если день ещё не в темпе') + '\nСейчас: ' + (cur || 'не приходит'), kb: { inline_keyboard: [b.slice(0, 3), b.slice(3), [B('Другое время', 'gt:' + k), B('Не напоминать', 'G:' + k + ':0')], [B('Назад', 'v:rem')]] } };
}
function vHabit(s, id, day, pre) {
  const h = habitsOn(s, day).find(x => x.id === id); if (!h) return vRem(s, day, 'Этой привычки уже нет.\n\n'); const T = timesOf(h), D = daysOf(h), code = t => 'T:' + id + ':' + t.replace(':', ''), rows = [];
  T.forEach(t => rows.push([B('Убрать ' + t, code(t))]));
  if (T.length < 6) { rows.push(['08:00', '12:00', '18:00', '21:00'].filter(t => T.indexOf(t) < 0).map(t => B('+ ' + t, code(t)))); rows.push([B('Другое время', 'ht:' + id)]); }
  const some = h.per < 7 && !wdText(h), d = WD.map((n, i) => B((!some && D.indexOf(i + 1) >= 0 ? '✅ ' : '⬜️ ') + n, 'D:' + id + ':' + (i + 1))); rows.push(d.slice(0, 4), d.slice(4));
  if (!T.length && suggest(h, s.set.wake, s.set.bed).length) rows.unshift([B('Поставить как советую: ' + suggest(h, s.set.wake, s.set.bed).join(', '), 'ps:' + id)]);
  rows.push([B('Как делать', 'w:' + id)], [B('Убрать привычку', 'hd:' + id), B('Назад', 'v:rem')]);
  return { text: (pre || '') + `${h.name}${h.note ? ' (' + h.note + ')' : ''}, ${freqText(h).toLowerCase().replace(/(^|[ ,])(пн|вт|ср|чт|пт|сб|вс)/g, (m, a, x) => a + x[0].toUpperCase() + x[1])}\nНапоминания: ${timesOf(h).length ? timesOf(h).join(', ') : 'нет'}\n\nДни недели выбираются кнопками.`, kb: { inline_keyboard: rows } };
}
// Распорядок: все дела дня по часам
function vPlan(s, day, pre) {
  const t = Date.now(), n0 = dnum(day) - dnum(mskDay(t)), A = agenda(s, day, t), free = planned(s, day).filter(h => !timesOf(h).length && !offDay(h, day)), can = planned(s, day).filter(h => !timesOf(h).length && suggest(h).length), at = x => hhmm(Math.floor((x.t + 3 * 36e5) / 6e4) % 1440);
  const from = dnum(day) * 864e5 - 3 * 36e5, old = n0 ? [] : A.list.filter(x => x.t < from), L = A.list.filter(x => x.t >= from);
  return { text: (pre || '') + 'Распорядок на ' + (n0 === 0 ? 'сегодня' : n0 === 1 ? 'завтра' : +day.slice(8) + ' ' + MONTHS[+day.slice(5, 7) - 1]) + (L.length ? '\n\n' + L.slice(0, 50).map(x => `${x.done ? '✅' : x === A.now ? '👉' : '▫️'} ${at(x)}  ${x.name}`).join('\n') : '\n\nПока ни у одного дела нет времени.') + (old.length ? '\n\nС прошлых дней: ' + old.map(x => x.name).join(', ') : '') + (free.length ? '\n\nБез времени: ' + free.map(h => h.name).join(', ') : ''),
    kb: { inline_keyboard: [[B('Рассказать свой день', 'day')]].concat(can.length ? [[B('Расставить время за меня', 'pl')]] : []).concat([[B('Отметить дела', 'v:today'), B('Изменить время', 'v:rem')]]) } };
}
function vHow(s, id, day) {
  const h = habitsOn(s, day).find(x => x.id === id); if (!h) return vToday(null, s, day); const g = guideOf(h), tip = suggest(h, s.set.wake, s.set.bed);
  return { text: h.name + '\n\nКогда: ' + (timesOf(h).length ? habitTimes(h) : tip.length ? 'время не выбрано, советую ' + tip.join(', ') : 'время не выбрано') + (h.note ? '\nЗаметка: ' + h.note : '') + (g.how.length ? '\n\nКак:\n' + g.how.map((x, i) => `${i + 1}. ${x}`).join('\n') : '\n\nШаги можно записать на сайте: «Мои привычки», «Изменить».') + (g.min ? '\n\nЕсли нет сил: ' + g.min : '') + (g.care ? '\n\nВажно: ' + g.care : ''),
    kb: { inline_keyboard: [[B(isDone(s, day, id) ? '✅ Отмечено' : 'Сделано', 'h:' + id), B('Время', 'H:' + id)]] } };
}
function vStats(k, s, day) {
  const kb = { inline_keyboard: [[{ text: 'Подробнее на сайте', url: link(k) }]] }; if (!s.set.start) return { text: status(s, day), kb };
  const te = tempo(s, day), h = health(s, day), m = monthStats(s, day.slice(0, 7), day), L = habitsOn(s, day), t = Date.now();
  const runs = L.map(x => { const r = habitRun(s, x.id, day); return `• ${x.name}: ` + (x.per === 7 ? days(r.run) : `${r.run} ${plural(r.run, 'неделя', 'недели', 'недель')}, на этой ${weekCount(s, day, x.id)} из ${x.per}`); });
  return { text: `В темпе: ${days(te.run)}, рекорд ${te.best}\n` + (h.sick ? `Болеешь: ${h.sick}-й день` : `Без болезни: ${healthNow(s, day, t).text}, рекорд ${healthNow(s, day, t).best}`) + seriesOf(s).map(x => `\n${x.name}: ${passed(t - x.t)}`).join('') + `\n\nЭтот месяц:\nДней в темпе: ${m.ok} из ${m.days}\nОтметок: ${m.done} из ${m.all}` + (m.all ? ` (${Math.round(m.done / m.all * 100)}%)` : '') + `\nСделано задач: ${m.tasks}\nЗаморозок осталось: ${freezesLeft(s, day)} из ${FREEZES}` + (runs.length ? '\n\nПодряд:\n' + runs.join('\n') : ''), kb };
}
const HELP = 'Пиши обычными словами, я пойму.\n\nЗаписать\n• завтра в 18:30 врач, напомни за час\n• через 20 минут снять бельё\n• мой день: в 8 зарядка, в 10 созвон, с 15 до 16 врач\n\nОтметить\n• сделал зарядку и выпил витамины\n• сделал всё, кроме зала\n• я заболел, я выздоровел\n\nИзменить\n• перенеси врача на 19:00\n• поменяй время зарядки на 8:00\n• не напоминай про зарядку\n• удали задачу врач\n\nПривычки и серии\n• зал по понедельникам и средам в 19:00\n• напоминай пить воду каждые 2 часа\n• не курю с 20 декабря\n\nСпросить\n• когда врач, что сейчас делать, как делать зарядку\n• что завтра, сколько дней я не болею';
const LOST = 'Не понял. Можно так:\n• сделал зарядку\n• завтра в 18:30 врач\n• перенеси врача на 19:00\n• когда врач\nИли нажми кнопку внизу.';
const CHANGE = / (перенеси|перенести|передвинь|отложи|сдвинь|поменяй|поменять|измени|изменить|смени|сменить|переставь|перенесем) /;
const PAD = { keyboard: [[{ text: 'Сегодня' }, { text: 'Распорядок' }], [{ text: 'Задачи' }, { text: 'Напоминания' }], [{ text: 'Статистика' }, { text: 'Помощь' }]], resize_keyboard: true, is_persistent: true };

// --- Напоминания ---
function remind(u, row) {
  if (!u[COL.chat]) return;
  const h = now(), at = h.getUTCHours() * 60 + h.getUTCMinutes(), date = mskDay(Date.now());
  for (const [t, last, evening] of [[COL.m, COL.lastM, false], [COL.e, COL.lastE, true]]) {
    const mark = date + ' ' + u[t]; // поменяли время, значит напомним и сегодня
    if (!u[t] || u[last] === mark || at < mins(u[t]) || at > mins(u[t]) + 120) continue;
    const s = readState(row);
    // Вечером не беспокоим, если день уже засчитан, человек болеет или ежедневных привычек нет
    if (!(evening && (score(s, date).ok || !score(s, date).n || isSick(s, date)))) {
      const v = vToday(u[COL.key], s, date, evening ? 'Ещё можно успеть, день закроется в 00:00 по Москве.\n\n' : 'Доброе утро' + (s.set.name ? ', ' + s.set.name : '') + '!\n\n');
      const r = tg('sendMessage', { chat_id: u[COL.chat], text: v.text, reply_markup: v.kb });
      if (!r.ok && r.error_code !== 403) continue; // сбой связи: попробуем через минуту
    }
    putCell(row, last, mark);
  }
}
// Своё время у привычек. В столбце sent помним, что сегодня уже прислали (s) и что отложили (z)
const sentOf = (u, date) => { const j = jsonOf(u[COL.sent], {}); return j.d === date ? j : { d: date, s: {}, z: {} }; };
function remindHabits(u, row, text) {
  if (!u[COL.chat] || text.indexOf('"at":["') < 0) return;
  const s = JSON.parse(text), date = mskDay(Date.now()), h = now(), at = h.getUTCHours() * 60 + h.getUTCMinutes(), wd = (h.getUTCDay() + 6) % 7 + 1;
  if (!s.set.start || s.set.off || isSick(s, date)) return;
  const j = sentOf(u, date), due = [];
  for (const x of habitsOn(s, date)) {
    if (isDone(s, date, x.id) || x.id.length > 40 || (x.per < 7 && weekCount(s, date, x.id) >= x.per)) continue;
    const times = timesOf(x).filter(t => daysOf(x).indexOf(wd) >= 0 && at >= mins(t) && at <= mins(t) + 60 && !j.s[x.id + '@' + t] && dnum(date) * 864e5 + mins(t) * 6e4 - 3 * 36e5 >= (x.u || 0) - 9e4); // время прошло ещё до настройки: молчим
    if (times.length || at >= j.z[x.id]) due.push({ x, times });
  }
  if (!due.length) return;
  const one = due.length === 1, r = tg('sendMessage', { chat_id: u[COL.chat], text: 'Пора: ' + (one ? '' : '\n• ') + due.map(({ x }) => x.name + (x.note ? ` (${x.note})` : '')).join('\n• ') + (one && guideOf(due[0].x).min ? '\n\nЕсли нет сил: ' + guideOf(due[0].x).min : ''),
    reply_markup: { inline_keyboard: due.map(({ x }) => [B(one ? 'Сделано' : 'Сделано: ' + cut(x.name, 30), 'h:' + x.id), B(one ? 'Через 30 минут' : 'Позже', 'z:' + x.id)]).concat(one && guideOf(due[0].x).how.length ? [[B('Как делать', 'w:' + due[0].x.id)]] : []) } });
  if (!r.ok && r.error_code !== 403) return;
  due.forEach(({ x, times }) => { times.forEach(t => j.s[x.id + '@' + t] = 1); delete j.z[x.id]; });
  putCell(row, COL.sent, JSON.stringify(j));
}
// Задачи: за 5 минут и в срок. За сколько, решает человек (r). В столбце tasks помним, о чём уже сказали: {id: [срок, за сколько минут, 1]}
function remindTasks(u, row, text) {
  if (!u[COL.chat] || text.indexOf('"tasks":{"') < 0) return;
  const s = JSON.parse(text), t = Date.now(), was = jsonOf(u[COL.tasks], {}), j = {}; let ch = false;
  for (const a of open(s)) {
    const w = was[a.id] && was[a.id][0] === a.t ? was[a.id] : null; let p = !w ? null : w[2] ? w[1] : w[1] === 2 ? 0 : 5; // без третьего числа: запись прошлой версии
    // Полминуты запаса: Google запускает нас не секунда в секунду. Напоминание, время которого прошло до записи задачи, пропускаем
    const fire = a.q ? undefined : leadsOf(a).filter(l => a.t - l * 6e4 >= (a.u || 0) + 3e4).concat(0).filter(l => (p === null || l < p) && t >= a.t - l * 6e4 - 3e4).pop(), due = fire === 0;
    if (fire !== undefined && t < a.t + 864e5) {
      const r = tg('sendMessage', { chat_id: u[COL.chat], text: due ? 'Пора: ' + a.x : fire <= 60 && mskDay(a.t) === mskDay(t) ? `Скоро, в ${taskWhen(a.t, t).slice(-5)}: ${a.x}` : `Напоминаю: ${a.x}, ${taskWhen(a.t, t).toLowerCase()}`, reply_markup: { inline_keyboard: due ? [[B('Сделано', 'd:' + a.id), B('Через 30 минут', 'p:' + a.id)], [B('Изменить', 't:' + a.id)]] : [[B('Уже сделано', 'd:' + a.id), B('Изменить', 't:' + a.id)]] } });
      if (r.ok || r.error_code === 403) { p = fire; ch = true; }
    }
    if (p !== null) j[a.id] = [a.t, p, 1];
  }
  if (ch) putCell(row, COL.tasks, JSON.stringify(j));
}

// --- Задачи текстом: «завтра в 18:30 позвонить врачу». Напоминаем за 5 минут и в срок ---
const MON = ['янв', 'фев', 'мар', 'апр', 'ма[йя]', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'], DOW = ['(?:понедельник|пн)', '(?:вторник|вт)', '(?:сред[ау]|ср)', '(?:четверг|чт)', '(?:пятниц[ау]|пт)', '(?:суббот[ау]|сб)', '(?:воскресенье|вс)'], DOWS = ['понедельник(?:ам)?|пн', 'вторник(?:ам)?|вт', 'сред(?:ам|у|а)|ср', 'четверг(?:ам)?|чт', 'пятниц(?:ам|у|а)|пт', 'суббот(?:ам|у|а)|сб', 'воскресень(?:ям|е)|вс'];
function parseTask(text, nowMs) {
  const today = mskDay(nowMs), T0 = dnum(today); let s = ' ' + text.replace(/\s+/g, ' ').trim() + ' ', day = null, min = null, ts = null, asked = false, fixed = false;
  const take = re => { const m = new RegExp('(?<![а-яёa-z0-9])(?:' + re + ')(?![а-яёa-z0-9])', 'i').exec(s); if (m) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m; };
  const pre = /^\s*(?:(?:поставь|добавь|создай|запиши|сделай|новая)\s+(?:мне\s+)?(?:задачу|задача|напоминание|дело)|задача|напомни(?:ть)?(?:\s+мне)?|(?:поставь|добавь|запиши|создай|внеси|запланируй)(?:\s+мне)?(?=[\s:]+\S)|пожалуйста)(?![а-яё])[\s:,-]*/i;
  for (let i = 0; i < 3 && pre.test(s); i++) { s = ' ' + s.replace(pre, ''); asked = true; }
  const title = s => { const x = s.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,:;-]+$/g, '').replace(/^(?:что надо|что нужно|что|чтобы|(?:мне |я )?(?:нужно|надо|хочу|буду|начну|планирую|собираюсь)|не забыть|не забудь|про)\s+/i, '').slice(0, 200) || 'Напоминание'; return x[0].toUpperCase() + x.slice(1); };
  let m;
  if (/(?<![а-яё])(каждый|каждую|каждое|ежедневно)(?![а-яё])/i.test(s)) return { err: 'repeat' };
  if (take('через полчаса')) ts = nowMs + 30 * 6e4;
  else if ((m = take('через (?:(\\d{1,3}) ?)?(минут[уы]?|мин|час(?:а|ов)?|ч|день|дня|дней|неделю|недели|недель)(?: и (\\d{1,2}) ?(?:минут[уы]?|мин))?'))) {
    const n = +(m[1] || 1), u = m[2].toLowerCase();
    if (/^мин/.test(u)) ts = nowMs + n * 6e4; else if (/^ч/.test(u)) ts = nowMs + n * 36e5 + +(m[3] || 0) * 6e4; else day = T0 + n * (/^нед/.test(u) ? 7 : 1);
  }
  if (ts === null) {
    let md = null;
    if (day !== null) fixed = true;
    else if (take('послезавтра')) { day = T0 + 2; fixed = true; } else if (take('завтра')) { day = T0 + 1; fixed = true; } else if (take('сегодня')) { day = T0; fixed = true; }
    else if ((m = take('(\\d{1,2}) (' + MON.join('|') + ')[а-я]*'))) md = [+m[1], MON.findIndex(x => new RegExp('^' + x, 'i').test(m[2])) + 1, null];
    else if ((m = /(?<!(?:^|\s)(?:в|на|к) )(?<![\d.:])(\d{1,2})\.(\d{1,2})(?:\.(\d{4}|\d{2}))?(?![\d:])/i.exec(s)) && +m[2] >= 1 && +m[2] <= 12) { s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); md = [+m[1], +m[2], m[3] ? +m[3] % 100 + 2000 : null]; }
    if (md) {
      const y = +today.slice(0, 4), mk = y => dnum(y + '-' + md[1] + '-' + md[0]); day = mk(md[2] || y); if (!md[2] && day < T0) day = mk(y + 1); fixed = true;
      if (+dstr(day).slice(8) !== md[0]) return { err: 'date' };
    }
    const part = ' ?(утра|дня|вечера|ночи)?';
    if ((m = take('(?:(?:в|на|к) )?(\\d{1,2}):(\\d{2})' + part) || take('(?:в|на|к) (\\d{1,2})[.-](\\d{2})' + part))) min = [+m[1], +m[2], m[3]];
    else if ((m = take('(?:в|на|к) (\\d{1,2}) ?(?:часов|часа|час|ч)' + part) || take('(?:в|на|к) (\\d{1,2}) (утра|дня|вечера|ночи)') || take('(?:в|к) (\\d{1,2})'))) min = [+m[1], 0, m[2]];
    else if (take('в полдень')) min = [12, 0]; else if (take('в полночь')) return { err: 'past0' };
    let w = -1; if (day === null) DOW.forEach((d, i) => { if (w < 0 && take('(?:во? )?' + d)) w = i; });
    if (!min) { const pre = w >= 0 ? 'в ' + ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'][w] : day === null ? '' : day === T0 ? 'сегодня' : day === T0 + 1 ? 'завтра' : +dstr(day).slice(8) + '.' + dstr(day).slice(5, 7) + '.' + dstr(day).slice(0, 4); return asked || pre ? { err: 'time', x: title(s), pre, asked } : null; }
    let [h, mi, p] = min; p = (p || '').toLowerCase(); if ((p === 'вечера' || p === 'дня') && h < 12) h += 12; if (p === 'ночи' && h === 12) h = 0;
    if (h > 23 || mi > 59) return { err: 'clock' };
    min = h * 60 + mi; const at = d => d * 864e5 + min * 6e4 - 3 * 36e5;
    if (w >= 0) { day = T0 + (w - (new Date(T0 * 864e5).getUTCDay() + 6) % 7 + 7) % 7; if (at(day) <= nowMs) day += 7; }
    if (day === null) day = at(T0) > nowMs ? T0 : T0 + 1;
    ts = at(day); if (ts <= nowMs) return { err: 'past', x: title(s), asked };
  }
  return { t: ts, x: title(s), asked };
}
const ERR = { clock: 'Такого времени не бывает. Напиши, например: 18:30.', repeat: 'Для дел, которые повторяются, лучше привычка: на сайте нажми «Добавить привычку» и поставь ей время.', date: 'Такой даты нет. Проверь число и месяц.', past: 'Это время уже прошло. Напиши другое.', past0: 'В полночь начинается новый день. Напиши время цифрами, например «завтра в 00:10».', time: 'Во сколько напомнить? Напиши дело и время одним сообщением, например: завтра в 18:30 позвонить врачу.' };

// --- Понимание речи ---
const norm = t => t.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9: ]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = t => norm(t).split(' ').filter(w => w.length > 2 && !/^(для|мне|мой|мою|мои|что|это|уже|все|сегодня|завтра|задачу|задача|задачи|привычку|привычка|напоминание)$/.test(w));
const stem = w => w.slice(0, Math.min(6, w.length > 5 ? w.length - 2 : w.length > 3 ? w.length - 1 : w.length));
// Ищем привычку или задачу по словам из сообщения. Несколько одинаково похожих вернём все
function find(list, text) {
  const W = words(text); let best = 0, out = [];
  for (const x of list) { const N = words(x.name || x.x), n = N.filter(a => W.some(b => b.indexOf(stem(a)) === 0)).length, sc = N.length ? n + n / N.length : 0; if (!n) continue; if (sc > best) { best = sc; out = [x]; } else if (sc === best) out.push(x); }
  return out;
}
const asTime = t => { t = norm(t.replace('.', ':')); return /^\d{1,2}$/.test(t) ? 'в ' + t : t; };
const newTask = (s, x, t, o) => { const u = Date.now(), id = 't' + u.toString(36) + Math.floor(Math.random() * 1296).toString(36); s.tasks[id] = Object.assign({ x, t, u }, o || {}); return id; };
const setTask = (s, id, d) => { const a = s.tasks[id]; if (!a || a.del) return null; return s.tasks[id] = Object.assign({}, a, d, { u: Math.max(Date.now(), (a.u || 0) + 1) }); };
const setHabit = (s, id, d) => { const h = s.habits[id]; if (h) s.habits[id] = Object.assign({}, h, d, { u: Math.max(Date.now(), (h.u || 0) + 1) }); if (d.at && d.at.length) s.set = Object.assign({}, s.set, { off: false, u: Date.now() }); };
function addHabit(s, day, name, per, at, wd, newId) {
  const u = Date.now(), id = newId || 'h' + u.toString(36), same = Object.keys(s.habits).find(i => !s.habits[i].to && s.habits[i].kind !== 'ser' && norm(s.habits[i].name) === norm(name));
  if (same) { setHabit(s, same, { at: at.length ? timesOf(s.habits[same]).concat(at).filter((t, i, a) => a.indexOf(t) === i).sort().slice(0, 6) : timesOf(s.habits[same]) }); return same; }
  s.habits[id] = { name, note: '', per, at, wd: wd || [], order: Math.max(-1, ...Object.keys(s.habits).map(i => s.habits[i].order || 0)) + 1, from: day, u };
  if (!s.set.start) s.set = Object.assign({ m: '08:30', e: '21:00' }, s.set, { start: day, healthy: day, u });
  return id;
}

// --- За сколько напоминать: «напомни за час и за 10 минут», «без напоминания» ---
const LEAD = '(полчаса|час(?!а|о)|(\\d{1,3})\\s*(минут[уы]?|мин|час(?:а|ов)|ч|дня|дней|день)|день|сутки)';
function takeLeads(text) {
  let s = ' ' + text + ' ', L = [], quiet = false;
  s = s.replace(/(^|[\s,.;])(?:и\s+)?(?:не\s+напомина[а-яё]*|не\s+надо\s+напомина[а-яё]*|без\s+напоминани[а-яё]*)(?![а-яё])/gi, (m, a) => { quiet = true; return a + ' '; });
  s = s.replace(new RegExp('(^|[\\s,.;:(])за\\s+' + LEAD + '(?:\\s+до(?:\\s+(?:этого|начала|него|неё))?)?(?![а-яё\\d])', 'gi'), (m, a, w, n, u) => { const x = w.toLowerCase(); L.push(x === 'полчаса' ? 30 : x === 'час' ? 60 : x === 'день' || x === 'сутки' ? 1440 : +n * (/^мин/i.test(u) ? 1 : /^ч/i.test(u) ? 60 : 1440)); return a + ' '; });
  const intime = /(^|[\s,.;])(?:и\s+)?(?:ещ[её]\s+)?(?:раз\s+)?(?:во\s+время|в\s+срок|в\s+это\s+время|в\s+само\s+время)(?![а-яё])/gi; let only = false;
  if (L.length || /напомн|напомин/i.test(s)) s = s.replace(intime, (m, a) => { only = true; return a + ' '; });
  if (L.length || only) s = s.replace(/(^|[\s,.;])(?:и\s+)?(?:напомни(?:ть)?|напоминай|напоминать|предупреди(?:ть)?)(?:\s+мне)?(?:\s+(?:об\s+этом|два\s+раза|дважды|\d\s+раза?))?[\s:,]*(?=$|[\s,.;]|и\s)/gi, '$1 ').replace(/\s+и\s+(?=и\s|$|[,.;])/g, ' ').replace(/\s+(и|а)\s*$/i, ' ');
  L = L.filter((x, i, a) => x > 0 && x <= 10080 && a.indexOf(x) === i).sort((a, b) => b - a).slice(0, 4);
  return { text: s.replace(/[ \t]+/g, ' ').replace(/ ([,.;])/g, '$1').replace(/[\s,;]+$/, '').trim(), leads: L.length ? L : only ? [] : null, quiet };
}
const leadName = l => l % 1440 === 0 ? (l === 1440 ? 'день' : days(l / 1440)) : l % 60 === 0 ? (l === 60 ? 'час' : l / 60 + ' ' + plural(l / 60, 'час', 'часа', 'часов')) : l + ' ' + plural(l, 'минуту', 'минуты', 'минут');
const leadsOf = a => Array.isArray(a.r) ? a.r : a.w ? [] : [5];
const leadText = a => a.q ? 'Без напоминания.' : 'Напомню ' + leadsOf(a).map(l => 'за ' + leadName(l)).concat('в срок').join(', ').replace(/, в срок$/, leadsOf(a).length ? ' и в срок' : '') + '.';

// --- Весь день одним сообщением: «вот мой день: в 8 зарядка, 10:00 созвон, напомни за 10 минут, с 15 до 16 врач» ---
const HEAD = /^\s*(?:вот\s+)?(?:(?:мой|моё|мое|у\s+меня)\s+)?(?:(?:день|план|планы|распорядок|расписание|дела)(?![а-яё])(?:\s+дня)?(?:\s+на(?=\s))?(?:\s+так(?:ой|ие))?)?[\s:.,—–-]*/i;
const PART_T = [['после обеда', 840], ['в обед', 780], ['перед сном', 1320], ['на ночь', 1320], ['ночью', 1380], ['утром', 480], ['дн[её]м', 780], ['вечером', 1140]];
function parseDay(text, nowMs) {
  const T0 = dnum(mskDay(nowMs)), TM = '\\d{1,2}(?:[:.]\\d{2})?', cut1 = (s, re) => { let m = null; const x = s.replace(new RegExp('(^|[\\s,(])(?:' + re + ')(?![а-яёa-z0-9])', 'i'), (a, b, ...r) => { m = [a].concat(r); return b + ' '; }); return [x, m]; };
  let s = text.replace(HEAD, '').replace(/\(([^)]*(?:напомн|напомин|за \d)[^)]*)\)/gi, ', $1 ').replace(/(^|[\n,;]\s*|\s(?:в|на|к|с|до)\s)(\d{1,2})\.(00|1[3-9]|[2-5]\d)(?!\.?\d)/gi, '$1$2:$3'), daily = false, all = null, day = null, prev = 0, loose = [], wait = []; const items = [];
  s = s.replace(/(^|[\s,])(каждый день|ежедневно)(?![а-яё])/gi, (m, a) => { daily = true; return a + ' '; });
  const segs = [];
  s.split(/\n|;|,(?!\d)|\.\s+(?=\S)|\s+(?:потом|затем|после этого|дальше|далее)\s+|\s+(?:и|а)\s+(?=(?:в|к|с)\s+\d|\d{1,2}[:.]\d\d|напомина?)/i).forEach(p => {
    p = p.replace(/^\s*(?:[-•*–—]\s*|\d{1,2}\)\s*)/, '').trim(); if (!p) return;
    // Несколько времён без запятых: «8:00 зарядка 9:00 завтрак»
    const N = (p.replace(new RegExp(TM + '\\s*[-–—]\\s*' + TM, 'g'), 'X').match(/\d{1,2}:\d{2}/g) || []).length;
    if (N > 1 && /^(?:в\s+)?\d{1,2}:\d{2}/i.test(p)) p.split(/\s+(?=(?:в\s+)?\d{1,2}:\d{2}(?!\s*[-–—]\s*$))/i).forEach(x => segs.push(x)); else segs.push(p);
  });
  for (let p of segs) {
    const ld = takeLeads(p); p = ' ' + ld.text + ' '; let m, end = '', guess = false, late = false;
    // День действует на это дело и следующие
    for (const [re, n] of [['послезавтра', 2], ['завтра', 1], ['сегодня', 0]]) { [p, m] = cut1(p, (n === 1 ? '(?:на\\s+)?' : '(?:на\\s+)?') + re); if (m) { day = T0 + n; break; } }
    for (let i = 0; i < 7; i++) { [p, m] = cut1(p, '(?:(?:во?|на)\\s+)?' + DOW[i]); if (m) { day = T0 + ((i - (new Date(T0 * 864e5).getUTCDay() + 6) % 7 + 7) % 7); break; } }
    if ((m = new RegExp('(^|\\s)(?:с|от)\\s+(' + TM + ')\\s+(?:до|по)\\s+(' + TM + ')(?![\\d:])', 'i').exec(p)) || (m = new RegExp('(^|\\s)(?:в\\s+)?(\\d{1,2}[:.]\\d{2})\\s*[-–—]\\s*(' + TM + ')(?![\\d:])', 'i').exec(p)) || (m = /^(\s*)(\d{1,2})\s*[-–—]\s*(\d{1,2})(?=\s+[а-яё])/i.exec(p))) { p = p.replace(m[0], ' в ' + m[2] + ' '); end = m[3].replace('.', ':'); if (end.indexOf(':') < 0) end += ':00'; }
    p = p.replace(/^\s*(\d{1,2})(?=\s*[—–:-]?\s+(?!(?:раз|минут|мин|час|шт|приседан|отжиман|км|стакан|кг|человек|%)))(?:\s*[—–:-](?=\s))?/i, (a, n) => +n < 24 ? ' в ' + n + ' ' : a).replace(/^\s*(\d{1,2}[:.]\d{2})\s*[—–-]\s*/, ' в $1 ');
    let part = null; for (const [re, t] of PART_T) { let x; [x, m] = cut1(p, re); if (m) { part = [re, t]; p = x; break; } }
    if (!/\d{1,2}:\d{2}|(^|\s)(в|к|на)\s+\d/i.test(p)) p = p.replace(/\s(\d{1,2})\s*$/, (a, n) => +n < 24 ? ' в ' + n + ' ' : a);
    const dated = new RegExp('(^|\\s)\\d{1,2} (?:' + MON.join('|') + ')|(^|\\s)\\d{1,2}\\.(?:0?[1-9]|1[0-2])(?!\\d)', 'i').test(p), bare = /(^|\s)(?:в|к)\s+\d{1,2}(?=\s|$)(?!\s*(?:утра|дня|вечера|ночи))/i.test(p), r = parseTask(p, nowMs), title = r && r.x ? r.x : p.replace(/\s+/g, ' ').replace(/^[\s,.:—–-]+|[\s,.:—–-]+$/g, '');
    const name = title === 'Напоминание' || /^(не|а|ну|ой|нет|ошибка|точнее|вернее|и|да)( (а|не|ну))*$/i.test(title) ? '' : cut(title, 150);
    if (!r || !r.t) {
      if (!name) { if (ld.leads || ld.quiet) { const o = { r: ld.leads, q: ld.quiet }; if (/вс[её]м?(?![а-я])|везде|напоминай|напоминать|каждо/i.test(segs.length > 1 ? text.slice(-60) : text) && /вс[её]м?(?![а-я])|везде|напоминай/i.test(text) || !items.length) all = o; else Object.assign(items[items.length - 1], ld.quiet ? { q: 1 } : { r: ld.leads }); } continue; }
      if (/^(вс[её]м?|везде|обо вс[её]м|про вс[её]|о каждом|за|и)$/i.test(name)) { if (ld.leads || ld.quiet) all = { r: ld.leads, q: ld.quiet }; continue; }
      if (!part) { loose.push(name[0].toUpperCase() + name.slice(1)); if (ld.leads) loose.lead = ld.leads; continue; }
      guess = true;
    }
    let min = guess ? part[1] : Math.round((r.t + 3 * 36e5) / 6e4) % 1440;
    if (!guess && part && /вечером|сном|на ночь/.test(part[0]) && min < 720 && min >= 240) min += 720;
    if (!guess && part && /дн|обед/.test(part[0]) && min < 420) min += 720;
    if (bare && !part && min >= 60 && min < 480 && prev > min && min + 720 > prev) min += 720; // «в 9 завтрак, в 1 обед»
    const abs = !guess && (dated || /через/i.test(p)) ? dnum(mskDay(r.t)) : null; let x = name; if (!x) { if (loose.length) x = loose.pop(); else { wait.push(min); continue; } }
    // «в 10 и в 15 выпить воды»: одно дело несколько раз
    wait.splice(0).concat(min).forEach(min => { prev = min; items.push(Object.assign({ x: x[0].toUpperCase() + x.slice(1), m: min }, abs !== null ? { d: abs } : day !== null ? { d: day } : {}, end && isTime(('0' + end).slice(-5)) ? { e: ('0' + end).slice(-5) } : {}, ld.quiet ? { q: 1 } : ld.leads ? { r: ld.leads } : {}, guess ? { g: 1 } : {})); });
  }
  if (all) items.forEach(i => { if (!i.r && !i.q) { if (all.q) i.q = 1; else if (all.r) i.r = all.r; } });
  return { items: items.slice(0, 30), loose: loose.slice(0, 10), daily, all };
}
// Черновик дня: показываем, как поняли, до сохранения
const itemAt = (i, d) => (i.d !== undefined ? i.d : d) * 864e5 + i.m * 6e4 - 3 * 36e5;
const habitFor = (s, day, i) => { const H = find(habitsOn(s, day), i.x); return H.length === 1 && words(H[0].name).length && words(H[0].name).every(a => words(i.x).some(b => b.indexOf(stem(a)) === 0)) ? H[0] : null; };
const dayTitle = (d, T0) => { const k = dstr(d), n = d - T0, a = +k.slice(8) + ' ' + MONTHS[+k.slice(5, 7) - 1]; return n === 0 ? 'Сегодня, ' + a : n === 1 ? 'Завтра, ' + a : WD[(new Date(d * 864e5).getUTCDay() + 6) % 7] + ', ' + a; };
function vDraft(s, day, p, pre) {
  const T0 = dnum(day), t = Date.now(), L = p.items.slice().sort((a, b) => itemAt(a, p.d) - itemAt(b, p.d)); let was = null;
  const text = L.map(i => { const at = itemAt(i, p.d), d = i.d !== undefined ? i.d : p.d, h = habitFor(s, day, i), head = !p.daily && d !== was ? '\n' + dayTitle(d, T0) + '\n' : ''; was = d;
    return head + `${hhmm(i.m)}  ${i.x}${i.e ? ' (до ' + i.e + ')' : ''}` + (h ? ', привычка' : '') + (!p.daily && at <= t ? ', уже прошло' : i.q ? ', без напоминания' : i.r && i.r.length ? ', напомню за ' + i.r.map(leadName).join(' и за ') : '') + (i.g ? ', время примерное' : ''); }).join('\n');
  const other = p.d === T0 ? T0 + 1 : T0;
  return { text: (pre || 'Понял так:\n') + (p.daily ? '\nКаждый день\n' : '') + text + (p.loose && p.loose.length ? '\n\nБез времени: ' + p.loose.join(', ') + '. Напиши, во сколько.' : '') + (p.daily ? '\n\nЭто станет привычками, они войдут в твои 70%.' : '\n\nГде не указано, напомню за 5 минут и в срок.') + '\n\nПоправить можно словами: «врач в 16», «убери обед», «всё за 10 минут».',
    kb: { inline_keyboard: [[B('Записать', 'ds')], [B(other === T0 ? 'На сегодня' : 'На завтра', 'dd:' + other), p.daily ? B('Только один раз', 'dd:' + p.d) : B('Каждый день', 'de')], [B('Отмена', 'cancel')]] } };
}

// --- Сообщения и кнопки ---
function onUpdate(up) {
  const cb = up.callback_query, msg = cb ? cb.message : up.message;
  if (!msg || msg.chat.type !== 'private') return;
  const chat = String(msg.chat.id), send = (text, kb) => tg('sendMessage', { chat_id: chat, text, reply_markup: kb });
  let note = '', answered = !cb;
  const answer = () => { answered = true; return Object.assign({ callback_query_id: cb.id }, note ? { text: note } : {}); };
  // Правку сообщения и ответ на нажатие отправляем одновременно, так вдвое быстрее
  const tg2 = (method, body) => answered ? tg(method, body) : tgAll([[method, body], ['answerCallbackQuery', answer()]])[0];
  try { handle(); } finally { if (!answered) tg('answerCallbackQuery', answer()); }

  function handle() {
    let R = rowsAll(), ri = R.findIndex(x => x[COL.chat] === chat), u = R[ri];
    const reload = () => { R = rowsAll(); ri = R.findIndex(x => x[COL.chat] === chat); u = R[ri]; };
    const text = cb ? '' : (msg.text || '').trim(), cmd = cb ? cb.data : text.split(/[\s@]/)[0];
    // Сайт открыл бота кнопкой «Открыть бота»: связываем Telegram с уже созданным аккаунтом
    const code = !cb && cmd === '/start' ? (/^\/start (k[0-9a-f]{32})$/.exec(text) || [])[1] : null;
    if (code && !(u && u[COL.key] === code)) {
      const no = locked(() => {
        const all = users(), r = all.findIndex(x => x[COL.key] === code), mine = all.findIndex(x => x[COL.chat] === chat);
        if (r < 0) return null;
        if (all[r][COL.chat]) return 'Этот аккаунт уже подключён к другому Telegram.';
        if (mine >= 0 && (readState(mine + 1).set.start || accounts()[mine][0])) return 'К этому Telegram уже подключён другой аккаунт. Если он не нужен, удали его командой /delete и попробуй снова.';
        // Здесь ещё не было привычек, но могли быть задачи: переносим их
        if (mine >= 0) writeState(r + 1, merge(readState(r + 1), readState(mine + 1)));
        putCell(r + 1, COL.chat, chat);
        if (mine >= 0) sheet().deleteRow(mine + 1);
        return null;
      });
      if (no) return send(no);
      reload();
    }
    if (!u) {
      if (cmd !== '/start') return send('Нажми /start, и я пришлю твою личную ссылку.');
      if (!locked(() => newRow(chat))) return send('Пока мест больше нет.');
      reload();
    }
    const k = u[COL.key], day = mskDay(Date.now()), t0 = Date.now();
    const show = v => { if (cb) { const r = tg2('editMessageText', { chat_id: chat, message_id: msg.message_id, text: v.text, reply_markup: v.kb }); if (r.ok || /not modified/.test(r.description || '')) return; } send(v.text, v.kb); };
    let cur = null; const st = () => cur || (cur = stateOf(u)), edit = f => cur = change(chat, f);
    const pend = v => putCell(ri + 1, COL.pend, v ? JSON.stringify(Object.assign({ at: t0 }, v)) : '');
    const getPend = () => jsonOf(u[COL.pend], null);
    const askDay = () => ask({ q: 'day' }, 'Расскажи свой день одним сообщением: что, во сколько и за сколько напомнить. Например:\n\nв 8 зарядка\n9:00 витамины\n10:30 созвон, напомни за 10 минут\nс 15 до 16 врач, напомни за час\nвечером в 7 позвонить маме\n\nМожно и в одну строку через запятую. Если это на завтра или каждый день, так и напиши.');
    // Черновик дня: показать, поправить, записать
    const draft = (p, pre) => { pend(p); show(vDraft(st(), day, p, pre)); };
    const newDraft = r => { const T0 = dnum(day), past = r.items.filter(i => i.d === undefined && itemAt(i, T0) <= t0).length, free = r.items.filter(i => i.d === undefined).length; draft({ q: 'draft', items: r.items, loose: r.loose, daily: r.daily, d: past * 2 > free ? T0 + 1 : T0 }); };
    const saveDraft = p => {
      let add = 0, hab = 0, old = 0, full = 0; const to = {};
      const s = edit(s => p.items.forEach(i => {
        const h = habitFor(s, day, i), t = itemAt(i, p.d), at = (i.q ? [] : (i.r || []).concat(0).map(l => tstr(i.m - l))).filter((x, n, a) => a.indexOf(x) === n).sort();
        if (h) { if (at.length) setHabit(s, h.id, { at: at }); hab++; return; }
        if (p.daily) { const n = Object.keys(s.habits).length; let id = 'h' + (Date.now() + n).toString(36); addHabit(s, day, cut(i.x, 50), 7, at, [], id); hab++; return; }
        if (t <= t0) { old++; return; } if (open(s).length >= 50) { full++; return; }
        newTask(s, i.x + (i.e ? ' (до ' + i.e + ')' : ''), t, i.q ? { q: 1 } : i.r ? { r: i.r } : null); add++; to[mskDay(t)] = 1;
      }));
      pend(null); const D = Object.keys(to).sort()[0] || day, w = [add ? `задач: ${add}` : '', hab ? `привычек: ${hab}` : ''].filter(Boolean).join(', ');
      show(vPlan(s, D, (w ? 'Записал, ' + w + '.' : 'Записывать нечего: это время уже прошло.') + (old && w ? ` Прошедшее пропустил: ${old}.` : '') + (full ? ` Не поместилось: ${full}, задач уже 50.` : '') + '\n\n'));
    };
    const ask = (v, q, rows) => { pend(v); send(q, { inline_keyboard: (rows || []).concat([[B('Отмена', 'cancel')]]) }); };
    const askTime = (x, pre, soft) => ask({ q: 'new', x, pre }, soft ? `Записать задачу «${x}»? Выбери или напиши время.` : `«${x}»${pre ? ', ' + pre : ''}. Во сколько напомнить? Выбери или напиши время.`, [(pre ? [] : [B('Через час', 'n:h')]).concat(['0900', '1200'].map(t => B(t.slice(0, 2) + ':00', 'n:' + t))), ['1500', '1800', '2100'].map(t => B(t.slice(0, 2) + ':00', 'n:' + t)), [B('Это привычка, каждый день', 'nh')]]);
    const create = (x, t, o) => { let id = null; const s = edit(s => { if (open(s).length < 50) id = newTask(s, x, t, o); }); if (!id) return send('Задач уже 50. Сначала удали лишние: /tasks'); pend({ q: 'last', id }); show({ text: vTask(s, id, 'Записал: ').text, kb: { inline_keyboard: [[B('Изменить', 't:' + id), B('Удалить', 'x:' + id)]] } }); };
    const today = (s, pre) => show(vToday(k, s, day, pre));

    if (cmd === '/start') {
      send('Привет! Я помогу не забывать дела и держать темп.\n\nПиши мне простыми словами:\n• сделал зарядку\n• завтра в 18:30 врач\n• мой день: в 8 зарядка, в 10 созвон\n\nИли нажимай кнопки внизу. Больше примеров в «Помощь».', PAD);
      return send('Это твоя личная ссылка на сайт, не пересылай её. Данные хранятся у владельца бота, удалить их можно командой /delete.', { inline_keyboard: [[{ text: 'Открыть сайт', url: link(k) }]] });
    }
    if (cmd === '/delete') return send('Удалить все твои данные у бота? На сайте в телефоне они останутся.', { inline_keyboard: [[B('Да, удалить', 'wipe')]] });
    if (cmd === 'wipe') { locked(() => { const row = users().findIndex(x => x[COL.chat] === chat) + 1; if (row) sheet().deleteRow(row); forget(k); }); return show({ text: 'Удалил. Захочешь вернуться, нажми /start.' }); }
    if (cmd === '/stop') { edit(s => { s.set = Object.assign({}, s.set, { m: '', e: '', off: true, u: Date.now() }); }); return send('Напоминания о привычках выключены. Включить: /remind. Задачи остались, посмотреть и удалить их: /tasks'); }
    if (cmd === '/help') return send(HELP, PAD);
    if (cmd === '/tasks') return show(vTasks(st()));
    if (cmd === '/remind') return show(vRem(st(), day));
    if (cmd === '/plan') return show(vPlan(st(), day));
    if (cmd === '/stats') return show(vStats(k, st(), day));
    if (!cb && !text) return send('Я понимаю только текст. Напиши словами, например: завтра в 18:30 позвонить врачу.', PAD);
    return cb ? press() : text[0] === '/' ? today(st()) : talk();

    // Нажатие кнопки
    function press() {
      const [a, id, v] = cmd.split(':'), m = now(), night = m.getUTCHours() === 0 && m.getUTCMinutes() < 3, sent = msg.date ? mskDay(msg.date * 1000) : day;
      // День закрывается в 00:00. Нажатие, которое дошло до нас чуть позже полуночи, засчитываем до 00:03
      const dayFor = k0 => dnum(day) - dnum(k0) === 1 && night ? k0 : day;
      const closed = () => today(st(), 'Тот день уже закрыт. Вот сегодняшний:\n\n');
      if (a === 'v') return show(id === 'tasks' ? vTasks(st()) : id === 'rem' ? vRem(st(), day) : id === 'plan' ? vPlan(st(), day) : id === 'stats' ? vStats(k, st(), day) : vToday(k, st(), day));
      if (a === 'cancel') { pend(null); return show({ text: 'Хорошо, отменил.' }); }
      if (a === 'new') return send('Напиши дело и время одним сообщением, например: завтра в 18:30 позвонить врачу.');
      if (a === 'on') return show(vRem(edit(s => { s.set = Object.assign({}, s.set, { off: false, u: Date.now() }); }), day, 'Включил.\n\n'));
      // Привычки: одна (c с номером дня, h из напоминания) или все сразу
      if (a === 'c' || a === 'a' || a === 'all' || a === 'h') {
        const k0 = a === 'c' || a === 'a' ? dstr(+id) : sent, d = dayFor(k0); if (k0 !== d) return closed();
        const hid = a === 'c' ? v : id; let name = '';
        const s = edit(s => habitsOn(s, d).forEach(h => { const was = isDone(s, d, h.id); if (a === 'c' ? h.id === hid : !was && (a === 'h' ? h.id === hid : h.per === 7)) mark(s, d, h.id, a === 'c' ? !was : true); if (h.id === hid) name = h.name; }));
        if (d !== day) return today(s, 'Отметил ' + d.split('-').reverse().join('.') + '.\n\n');
        note = a === 'c' ? (isDone(s, d, hid) ? 'Отметил' : 'Снял отметку') : 'Отметил'; return today(s, a === 'h' && name ? 'Отметил: ' + name + '.\n\n' : '');
      }
      if (a === 'z') {
        if (sent !== day) return closed(); const t = m.getUTCHours() * 60 + m.getUTCMinutes() + 30; if (t >= 1440) return send('До полуночи меньше 30 минут, лучше сделать сейчас.');
        locked(() => { const all = sheet().getRange(1, 1, sheet().getLastRow(), COL.sent + 1).getDisplayValues(), i = all.findIndex(x => x[COL.chat] === chat); if (i < 0) return; const j = sentOf(all[i], day); j.z[id] = t; putCell(i + 1, COL.sent, JSON.stringify(j)); });
        note = 'Напомню в ' + hhmm(t); return show({ text: 'Хорошо, напомню в ' + hhmm(t) + '.', kb: { inline_keyboard: [[B('Уже сделано', 'h:' + id)]] } });
      }
      if (a === 'sick' || a === 'well') return today(edit(s => { if (s.set.start) setSick(s, day, a === 'sick'); }), a === 'sick' ? 'Поправляйся.\n\n' : 'С возвращением!\n\n');
      if (a === 'ice') return today(edit(s => { restore(s, day); }));
      // Задачи
      if (a === 't') return show(vTask(st(), id));
      if (/^(d|dl|x|r|p|q)$/.test(a)) {
        let x = null; const s = edit(s => { const o = s.tasks[id]; if (!o) return;
          if (a === 'r') { s.tasks[id] = Object.assign({}, o, { del: false, done: 0, u: Date.now() }); x = s.tasks[id]; return; }
          let t = Math.max(o.t, t0) + (+v || 0) * 6e4; if (+v === 1440) { t = o.t + 864e5; while (t <= t0) t += 864e5; }
          x = setTask(s, id, a === 'x' ? { del: true } : a === 'p' ? { t: t0 + 30 * 6e4, r: [], done: 0 } : a === 'q' ? { t, done: 0 } : { done: t0 }); });
        if (!x) return show(vTasks(s, 'Этой задачи уже нет.\n\n'));
        const back = { inline_keyboard: [[B('Вернуть', 'r:' + id), B('Мои задачи', 'v:tasks')]] };
        if (a === 'dl') { note = 'Готово: ' + cut(x.x, 60); return show(vTasks(s)); }
        if (a === 'd') return show({ text: 'Готово: ' + x.x, kb: back }); if (a === 'x') return show({ text: 'Удалил: ' + x.x, kb: back });
        if (a === 'p') return show({ text: `Хорошо, напомню в ${taskWhen(x.t, t0).slice(-5)}: ${x.x}`, kb: { inline_keyboard: [[B('Уже сделано', 'd:' + id), B('Изменить', 't:' + id)]] } });
        return show(vTask(s, id));
      }
      if (a === 'tr') return show(vLead(st(), id));
      if (a === 'tl') return show(vLead(edit(s => { const o = s.tasks[id]; if (!o) return; const L = leadsOf(o), n = +v; setTask(s, id, !n ? { q: o.q ? 0 : 1 } : { q: 0, w: 0, r: (o.q ? [n] : L.indexOf(n) >= 0 ? L.filter(l => l !== n) : L.concat(n)).sort((a, b) => b - a).slice(0, 4) }); }), id));
      if (a === 'day') return askDay();
      if (a === 'nh') { const p = getPend(); if (!p || p.q !== 'new') return show({ text: 'Напиши привычку ещё раз.' }); pend(null); let hid; const s = edit(s => { hid = addHabit(s, day, cut(p.x, 50), 7, [], []); }); return show(vHabit(s, hid, day, 'Добавил привычку.\n\n')); }
      if (a === 'xa') { let n = 0; const s = edit(s => open(s).forEach(x => { setTask(s, x.id, { del: true }); n++; })); return show(vTasks(s, 'Удалил задач: ' + n + '.\n\n')); }
      if (a === 'sr' || a === 'sd') { let n = ''; edit(s => { const h = s.habits[id]; if (!h || h.kind !== 'ser') return; n = h.name; s.habits[id] = Object.assign({}, h, a === 'sd' ? { del: true } : { best: Math.max(h.best || 0, t0 - h.t), t: t0 }, { u: Math.max(t0, h.u + 1) }); }); return show({ text: !n ? 'Этой серии уже нет.' : a === 'sd' ? `Удалил серию «${n}».` : `«${n}»: начали заново с этой минуты. Рекорд сохранился. Ничего страшного, бывает.` }); }
      if (a === 'ds' || a === 'dd' || a === 'de') { const p = getPend(); if (!p || p.q !== 'draft') return show({ text: 'Этот план уже записан или отменён. Напиши его ещё раз.' });
        if (a === 'ds') return saveDraft(p); if (a === 'de') p.daily = true; else { p.daily = false; p.d = +id; } return draft(p); }
      if (a === 'tt') return ask({ q: 'tt', id }, 'На какое время перенести? Например: 19:00 или завтра в 10.');
      if (a === 'tn') return ask({ q: 'tn', id }, 'Напиши новый текст задачи.');
      if (a === 'n') { const p = getPend(); if (!p || p.q !== 'new') return show({ text: 'Напиши задачу ещё раз вместе со временем.' });
        const r = id === 'h' ? { t: t0 + 36e5 } : parseTask((p.pre ? p.pre + ' ' : '') + 'в ' + id.slice(0, 2) + ':' + id.slice(2), t0); if (!r || !r.t) return send(ERR[r && r.err] || ERR.time); pend(null); return create(p.x, r.t); }
      // Напоминания
      if (a === 'w') { const v = vHow(st(), id, day); return send(v.text, v.kb); }
      // Поставить время по совету: одной привычке (ps) или всем, у кого его нет (pl)
      const fill = (s, h) => setHabit(s, h.id, { at: suggest(h, s.set.wake, s.set.bed), wd: h.per < 7 && !(h.wd && h.wd.length) ? PER_DAYS[h.per] : h.wd || [] });
      if (a === 'ps') return show(vHabit(edit(s => habitsOn(s, day).filter(h => h.id === id && suggest(h).length).forEach(h => fill(s, h))), id, day, 'Поставил.\n\n'));
      if (a === 'pl') { const go = s => planned(s, day).filter(h => !timesOf(h).length && suggest(h).length), s = st(), L = go(s); if (!L.length) return show(vPlan(s, day));
        if (id !== '1') return show({ text: `Подъём в ${s.set.wake || WAKE}, отбой в ${s.set.bed || BED} (меняется на сайте, в распорядке). Советую так:\n\n` + L.map(h => `${suggest(h, s.set.wake, s.set.bed).join(', ')}  ${h.name}${h.per < 7 ? ', ' + (h.wd && h.wd.length ? h.wd : PER_DAYS[h.per]).map(n => WD[n - 1]).join(', ') : ''}`).join('\n') + '\n\nВ это время я буду напоминать.', kb: { inline_keyboard: [[B('Поставить', 'pl:1'), B('Не надо', 'v:plan')]] } });
        return show(vPlan(edit(s => go(s).forEach(h => fill(s, h))), day, 'Готово.\n\n')); }
      if (a === 'g') return show(vGen(st(), id));
      if (a === 'G') return show(vRem(edit(s => { const o = {}; o[id === 'm' ? 'm' : 'e'] = +v ? v.slice(0, 2) + ':' + v.slice(2) : v === '0' ? '' : v.slice(0, 2) + ':' + v.slice(2); s.set = Object.assign({}, s.set, o, { u: Date.now() }); }), day, 'Сохранил.\n\n'));
      if (a === 'gt') return ask({ q: 'gt', id }, 'Во сколько присылать? Например: 08:15.');
      if (a === 'H') return show(vHabit(st(), id, day));
      if (a === 'ht') return ask({ q: 'ht', id }, 'Во сколько напоминать? Можно несколько через пробел: 09:00 21:30.');
      if (a === 'T') { const t = v.slice(0, 2) + ':' + v.slice(2); return show(vHabit(edit(s => { const h = s.habits[id]; if (h && isTime(t)) { const T = timesOf(h); setHabit(s, id, { at: T.indexOf(t) >= 0 ? T.filter(x => x !== t) : T.concat(t).sort().slice(0, 6) }); } }), id, day)); }
      if (a === 'D') { let one = false; const s = edit(s => { const h = s.habits[id]; if (!h) return; const D = h.per < 7 && !wdText(h) ? [] : daysOf(h), n = +v, w = D.indexOf(n) >= 0 ? D.filter(x => x !== n) : D.concat(n).sort(); if (!w.length) { one = true; return; } editHabit(s, day, id, { per: w.length }); setHabit(s, id, { wd: w.length === 7 ? [] : w }); }); if (one) note = 'Нужен хотя бы один день'; return show(vHabit(s, id, day)); }
      if (a === 'hd') { let n = ''; edit(s => { const h = s.habits[id]; if (h && !h.to) { n = h.name; setHabit(s, id, { to: day }); } }); return show({ text: n ? `Убрал привычку «${n}». Прошлые отметки остались.` : 'Этой привычки уже нет.', kb: { inline_keyboard: [[B('Вернуть', 'hr:' + id), B('Напоминания', 'v:rem')]] } }); }
      if (a === 'hr') return show(vHabit(edit(s => { const h = s.habits[id]; if (h && h.to === day) { const c = Object.assign({}, h, { u: Date.now() }); delete c.to; s.habits[id] = c; } }), id, day, 'Вернул.\n\n'));
      return today(st());
    }

    // Обычная речь
    function talk() {
      const n = norm(text), has = re => re.test(' ' + n + ' '), menuKey = /^(сегодня|распорядок|задачи|мои задачи|напоминания|статистика|помощь)$/.test(n);
      const p = getPend(); if (p) pend(null);
      if (n === 'сегодня') return today(st()); if (/^(распорядок|расписание|план дня|мой день)( на сегодня| дня)?$/.test(n)) return show(vPlan(st(), day)); if (/^(мои )?задачи$/.test(n)) return show(vTasks(st())); if (n === 'напоминания') return show(vRem(st(), day)); if (n === 'статистика') return show(vStats(k, st(), day));
      if (has(/ (помощь|помоги|что ты умеешь|что умеешь|что ты можешь|что можешь|что ты можешь делать|как пользоваться|команды) /)) return send(HELP, PAD);
      // Черновик дня: согласие, правка или новое дело
      const verbless = x => x.replace(/^(?:перенеси|поменяй|измени|смени|исправь|добавь|плюс|ещ[её]|и ещ[её])\s+(?:время\s+)?/i, '');
      if (p && p.q === 'draft' && !menuKey && t0 - p.at < 60 * 6e4) {
        if (/^(да|ок|окей|ага|верно|все верно|все так|правильно|записать|запиши|записывай|сохрани|сохраняй|давай|хорошо|отлично|годится)( пожалуйста| все)?$/.test(n)) return saveDraft(p);
        if (/^(отмена|не надо|нет|отмени)$/.test(n)) return send('Хорошо, не записываю.', PAD);
        if (/^(на |это на )?завтра$/.test(n)) { p.d = dnum(day) + 1; p.daily = false; return draft(p); } if (/^(на |это на )?сегодня$/.test(n)) { p.d = dnum(day); p.daily = false; return draft(p); } if (/^(это )?(каждый день|ежедневно)$/.test(n)) { p.daily = true; return draft(p); }
        const rm = /^(?:убери|убрать|удали|без)\s+(.+)$/i.exec(text), same = x => { const L = p.items.map((i, k) => ({ x: i.x, k })), F = find(L, x); return F.length === 1 ? F[0].k : -1; };
        if (rm && !/напомин/i.test(rm[1])) { const k = same(rm[1]); if (k < 0) return draft(p, 'Не нашёл такое дело. Сейчас план такой:\n'); p.items.splice(k, 1); if (!p.items.length) return send('Дел не осталось, план отменил.', PAD); return draft(p, 'Убрал. Теперь так:\n'); }
        const r = parseDay(verbless(text), t0); let ch = false;
        if (r.all) { p.items.forEach(i => { delete i.q; delete i.r; if (r.all.q) i.q = 1; else i.r = r.all.r; }); ch = true; }
        r.items.forEach(i => { let k = same(i.x); if (k < 0 && p.loose) { const l = find(p.loose.map((x, k) => ({ x, k })), i.x); if (l.length === 1) p.loose.splice(l[0].k, 1); } if (k >= 0) p.items[k] = Object.assign({}, p.items[k], i, { x: p.items[k].x }); else p.items.push(i); ch = true; });
        if (!r.items.length && r.loose.length === 1 && r.loose.lead) { const k = same(r.loose[0]); if (k >= 0) { delete p.items[k].q; p.items[k].r = r.loose.lead; ch = true; } }
        if (ch) { p.items = p.items.slice(0, 30); return draft(p, 'Поправил. Теперь так:\n'); }
        pend(p); // непонятное не портит план: он ждёт, а мы отвечаем на сам вопрос
      }
      // Весь день одним сообщением
      if (/^(вот )?(мой )?(день|план|план дня|план на день|план на сегодня|план на завтра|хочу рассказать свой день|расскажу свой день|составь план|составим план|спланируй день|запланируем день)$/.test(n) && !/^(план дня|план на (сегодня|завтра|день)|план|день)$/.test(n)) return askDay();
      if (!has(CHANGE) && !has(/ (каждый|каждую|каждые|кроме|по [а-я]+(ам|ям)) /) && !/^(удали|убери|отмени|сними|ошибка|нет |не )/.test(n) && !/^(добавь|добавить|создай|новая|заведи)( мне)?( новую)? привычк/.test(n)) {
        const r = parseDay(text, t0), named = /^\s*(вот\s+)?(мой\s+)?(день|план|распорядок|расписание)/i.test(text); if (r.items.length > 1 || ((named || (p && p.q === 'day')) && r.items.length)) return newDraft(r);
        if (p && p.q === 'day' && r.loose.length) { pend(p); return send('Не увидел времени. Напиши, например: в 8 зарядка, 10:00 созвон, в 19 позвонить маме.'); }
      }
      // Ответ на вопрос бота
      if (p && /^(new|tt|tn|gt|ht)$/.test(p.q) && !menuKey && t0 - p.at < 15 * 6e4 && !/^(отмена|не надо|напомни|поставь|добавь|удали)/.test(n)) {
        const tm = asTime(text), again = () => { pend(p); send('Не разобрал время. Напиши, например: 19:00.'); };
        if (p.q === 'tn') return show(vTask(edit(s => { setTask(s, p.id, { x: cut(text, 200) }); }), p.id, 'Исправил: '));
        if (p.q === 'gt' || p.q === 'ht') {
          const T = (tm.match(/\d{1,2}(:\d{2})?/g) || []).map(x => { const q = x.split(':'); return ('0' + q[0]).slice(-2) + ':' + (q[1] || '00'); }).filter(isTime); if (!T.length) return again();
          return p.q === 'gt' ? show(vRem(edit(s => { const o = {}; o[p.id === 'm' ? 'm' : 'e'] = T[0]; s.set = Object.assign({}, s.set, o, { u: Date.now() }); }), day, 'Сохранил.\n\n')) : show(vHabit(edit(s => { const h = s.habits[p.id]; if (h) setHabit(s, p.id, { at: timesOf(h).concat(T).filter((x, i, a) => a.indexOf(x) === i).sort().slice(0, 6) }); }), p.id, day, 'Сохранил.\n\n'));
        }
        const clean = tm.replace(/(^| )(давай|ну|лучше|можно|пусть|наверное|да|ок)(?= |$)/g, ' ').trim(), r0 = parseTask(clean, t0), r = p.pre && r0 && r0.t && !/(сегодня|завтра|через|\d\.\d)/.test(clean) ? parseTask(p.pre + ' ' + clean, t0) : r0;
        // В ответе только время: это ответ. Есть и другие слова: значит, человек пишет уже о новом
        if (r && (r.x === 'Напоминание' || r.err === 'clock')) { if (r.t) return p.q === 'tt' ? move(p.id, r.t, clean) : create(p.x, r.t); pend(p); return send(r.err === 'time' ? 'Во сколько? Напиши, например: 19:00.' : ERR[r.err]); }
        if (r && r.t && !r.x) return again();
      }
      // «не в 6, а в 7» сразу после записи: поправляем последнюю задачу
      const fix = p && p.q === 'last' && t0 - p.at < 10 * 6e4 && /^(?:(?:ошибка|ой|нет|точнее|вернее|лучше|стоп|давай)[ ,]*)*(?:не (?:в|на) [\d:]+ ?)?(?:а )?(?:лучше )?((?:завтра |сегодня |послезавтра )?(?:в|на) \d{1,2}(?::\d\d)?(?: утра| дня| вечера)?)$/.exec(n);
      if (fix) { let r = parseTask(fix[1], t0); const o = st().tasks[p.id]; if (o && r && r.t) { if (/^(в|на) \d{1,2}$/.test(fix[1]) && +fix[1].split(' ')[1] < 12 && new Date(o.t + 3 * 36e5).getUTCHours() >= 12) r = { t: dnum(mskDay(o.t)) * 864e5 + (+fix[1].split(' ')[1] + 12) * 36e5 - 3 * 36e5 }; return move(p.id, r.t, fix[1]); } }
      // «Напомни через 5 минут», а потом текст
      if (p && p.q === 'what' && t0 - p.at < 15 * 6e4 && !/^(отмена|не надо)$/.test(n)) return create(cut(text[0].toUpperCase() + text.slice(1), 200), Math.max(p.t, t0 + 6e4), p.o);
      if (/^(отмена|не надо)$/.test(n)) return send('Хорошо, отменил.', PAD);
      // «Не болею уже 13 часов», «не болею с 20 декабря в 10:00»: ставим начало серии
      const hl = /^(?:я )?(?:уже )?(?:не болею|здоров[а]?|без болезни)(?: уже)? (?:(\d+|час|день|неделю) ?(мин[а-я]*|час[а-я]*|ч|дн[а-я]*|день|нед[а-я]*|мес[а-я]*)?|с (.+))$/.exec(norm(text.replace(/(\d{1,2})\.(0?[1-9]|1[0-2])(?:\.\d{2,4})?(?!\d)/g, (m, d, mo) => d + ' ' + MONTHS[mo - 1])));
      if (hl) {
        let t = null; if (hl[3]) { const w = hl[3] === 'вчера' ? { t: dnum(day) * 864e5 - 27 * 36e5 } : hl[3] === 'утра' ? { t: dnum(day) * 864e5 + 5 * 36e5 } : parseTask((/^\d{1,2}(:\d\d)?( утра| дня| вечера)?$/.test(hl[3]) ? 'в ' + hl[3] : hl[3] + (/ в \d|:\d\d/.test(hl[3]) ? '' : ' в 00:00')), t0 - (/^\d{1,2}(:\d\d)?( |$)(?!янв|фев|мар|апр|ма|июн|июл|авг|сен|окт|ноя|дек)/.test(hl[3]) ? 864e5 : 364 * 864e5)); if (w && w.t) { t = w.t; while (t > t0) t -= 365 * 864e5; } }
        else { const k0 = +hl[1] || 1, z = (hl[2] || hl[1]); t = t0 - k0 * (/^мин/.test(z) ? 6e4 : /^ч/.test(z) ? 36e5 : /^нед/.test(z) ? 7 * 864e5 : /^мес/.test(z) ? 30 * 864e5 : 864e5); }
        if (t && t <= t0) { const s = edit(s => { setSick(s, day, false); s.set = Object.assign({}, s.set, { healthy: mskDay(t), healthyT: tstr(Math.floor((t + 3 * 36e5) / 6e4) % 1440), u: Math.max(t0, (s.set.u || 0) + 1) }); }), at = taskWhen(t, t0).toLowerCase(), H = healthNow(s, day, t0); return send(`Записал. Без болезни: ${H.text}, начало: ${at}.`, s.set.start ? undefined : PAD); }
      }
      if (has(/ (выздоровел[аи]?|поправил(ся|ась)|я здоров[а]?) /) || /^(я )?(уже |больше )?не болею( больше)?$/.test(n)) { const ill = health(st(), day).sick; return today(edit(s => { if (s.set.start) setSick(s, day, false); }), ill ? 'С возвращением!\n\n' : 'Отлично, так держать!\n\n'); }
      if (has(/ (заболел[аи]?|приболел[аи]?|я болею|болею) /) && !has(/ не (болею|заболел)/)) return today(edit(s => { if (s.set.start) setSick(s, day, true); }), 'Поправляйся. Серия на паузе.\n\n');
      if (/^(я )?(все )(сделано|готово|сделал[аи]?|выполнил[аи]?|выполнено)( на сегодня| сегодня)?$/.test(n)) return today(edit(s => habitsOn(s, day).filter(h => h.per === 7 && !isDone(s, day, h.id)).forEach(h => mark(s, day, h.id, true))), 'Отметил всё. ');
      const s0 = st(), choose = (L, q, f) => send(q, { inline_keyboard: L.slice(0, 8).map(x => [B(cut(x.name || x.x, 40), f(x))]).concat([[B('Отмена', 'cancel')]]) });
      const card = x => show(x.name ? vHow(s0, x.id, day) : vTask(s0, x.id)), every = open(s0).concat(habitsOn(s0, day)), run = x => passed(t0 - x.t);
      // «Сделал всё, кроме зала»
      const exc = /^(?:я )?(?:сегодня )?(?:сделал[аи]? )?все (?:сделал[аи]? |сделано )?кроме (.+)$/.exec(n);
      if (exc) { const no = habitsOn(s0, day).filter(h => exc[1].split(/ и /).some(q => find([h], q).length)); return today(edit(s => habitsOn(s, day).filter(h => h.per === 7 && !isDone(s, day, h.id) && !no.some(x => x.id === h.id)).forEach(h => mark(s, day, h.id, true))), 'Отметил всё' + (no.length ? ', кроме: ' + no.map(h => h.name).join(', ') : '') + '.\n\n'); }
      if (/^что (я )?(уже |сегодня )*(сделал[аи]?|выполнил[аи]?)( сегодня| уже)?$/.test(n)) { const D = habitsOn(s0, day).filter(h => isDone(s0, day, h.id)).map(h => h.name).concat(tasksOf(s0).filter(x => x.done && mskDay(x.done) === day).map(x => x.x)); return today(s0, D.length ? 'Сегодня сделано: ' + D.join(', ') + '.\n\n' : 'Сегодня отметок пока нет.\n\n'); }
      // Вопросы «когда», «во сколько», «сколько дней»
      if (/^(а )?(во сколько|когда|на сколько|на какое время|в какое время)( |$)/.test(n)) {
        const L = find(every, text); if (!L.length) return show(vPlan(s0, day, 'Не нашёл такого дела. Вот что записано.\n\n'));
        return send(L.slice(0, 5).map(x => x.name ? `${x.name}: ${timesOf(x).length ? habitTimes(x) : 'время не выбрано'}` : `${x.x}: ${taskWhen(x.t, t0).toLowerCase()}`).join('\n'), { inline_keyboard: L.slice(0, 5).map(x => [B('Изменить: ' + cut(x.name || x.x, 30), (x.name ? 'H:' : 't:') + x.id)]) });
      }
      if (/^(а )?сколько( я)?( уже)?( дней| времени)? /.test(n + ' ')) {
        const S = find(seriesOf(s0), text), H = habitsOn(s0, day).filter(h => find([h], text).length), he = health(s0, day), te = tempo(s0, day);
        if (S.length) return send(S.map(x => `${x.name}: ${run(x)}`).join('\n')); if (has(/ (болею|болезн|здоров)/)) return send(he.sick ? `Болеешь ${he.sick}-й день.` : `Без болезни: ${healthNow(s0, day, t0).text}.` + (healthNow(s0, day, t0).best ? ` Рекорд: ${days(healthNow(s0, day, t0).best)}.` : ''));
        if (has(/ осталось /)) return today(s0); if (H.length === 1) { const r = habitRun(s0, H[0].id, day); return send(`${H[0].name}: ` + (H[0].per === 7 ? days(r.run) : r.run + ' ' + plural(r.run, 'неделя', 'недели', 'недель')) + ` подряд, всего ${r.total} ${plural(r.total, 'раз', 'раза', 'раз')}.`); }
        if (has(/ (темп|темпе|подряд|серия) /)) return send(`В темпе: ${days(te.run)}. Рекорд: ${days(te.best)}.`);
      }
      // Свои серии: «не курю с 20 декабря», «бросил пить», «сорвался»
      const quit = /^(?:я )?(?:хочу |решил[аи]? |буду )?(?:бросил[аи]?|бросить|бросаю|завязал[аи]? с|перестал[аи]?) (кури|пить|есть сладк|сладк)/.exec(n), nots = /^(?:я )?(?:уже )?((?:не (?:курю|пью|ем|употребляю|играю|сижу)|без)(?: [а-я]+){0,3}?)(?: с (.+)| уже (\d+) (?:день|дня|дней))?$/.exec(n);
      if (quit || nots) {
        const name = quit ? { кури: 'Не курю', пить: 'Не пью' }[quit[1]] || 'Без сладкого' : nots[1][0].toUpperCase() + nots[1].slice(1), have = find(seriesOf(s0), name)[0]; if (have && !(nots && (nots[2] || nots[3]))) return send(`${have.name}: ${run(have)}. Так держать!`, { inline_keyboard: [[B('Начать заново', 'sr:' + have.id)]] });
        let t = t0; if (nots && nots[3]) t = t0 - +nots[3] * 864e5; else if (nots && nots[2]) { const r = nots[2] === 'вчера' ? { t: dnum(day) * 864e5 - 27 * 36e5 } : parseTask(nots[2] + ' в 00:00', t0 - 364 * 864e5); if (r && r.t) { t = r.t; while (t > t0) t -= 365 * 864e5; } }
        const u1 = Date.now(), id = have ? have.id : 'r' + u1.toString(36); edit(s => { s.habits[id] = have ? Object.assign({}, s.habits[id], { t, u: Math.max(u1, s.habits[id].u + 1) }) : { name, kind: 'ser', t, made: u1, best: 0, note: '', per: 7, order: 0, from: SER, u: u1 }; });
        return send(`Считаю серию «${have ? have.name : name}»${t < t0 - 6e4 ? ': уже ' + passed(t0 - t) : ', начали с этой минуты'}. Она видна на сайте в «Мои серии».`, { inline_keyboard: [[B('Удалить серию', 'sd:' + id)]] });
      }
      if (has(/ (сорвал(ся|ась)|закурил[аи]?|выпил[аи]? алкоголь|начать заново|начни заново) /) && seriesOf(s0).length) { const L = find(seriesOf(s0), text), Q = L.length ? L : seriesOf(s0); return send('Начать серию заново? Рекорд сохранится.', { inline_keyboard: Q.slice(0, 6).map(x => [B(cut(x.name, 40), 'sr:' + x.id)]).concat([[B('Отмена', 'cancel')]]) }); }
      // «Как делать зарядку», «что сейчас делать»
      if (/^(как|расскажи как|покажи как|подскажи как) (правильно )?(надо |нужно )?[а-я]+/.test(n) && !/ дела$/.test(n)) { const H = find(habitsOn(s0, day), text); if (H.length === 1) { const v = vHow(s0, H[0].id, day); return send(v.text, v.kb); } if (H.length) return choose(H, 'О какой привычке рассказать?', x => 'w:' + x.id); }
      if (has(/ (сейчас|дальше|следующее|первым делом) /) && has(/ (что|чем|какое|делать) /)) {
        const A = agenda(s0, day, t0), x = A.now || A.next; if (!x) return show(vPlan(s0, day)); const id = x.id, tm = hhmm(Math.floor((x.t + 3 * 36e5) / 6e4) % 1440);
        return send((A.now ? 'Сейчас: ' : `Дальше, в ${tm}: `) + x.name + (A.now && A.next ? `\nПотом: ${A.next.name}, ${hhmm(Math.floor((A.next.t + 3 * 36e5) / 6e4) % 1440)}` : ''), { inline_keyboard: [[B('Сделано', (x.task ? 'd:' : 'h:') + id), x.task ? B('Изменить', 't:' + id) : B('Как делать', 'w:' + id)], [B('Весь распорядок', 'v:plan')]] });
      }
      if (/^(а )?(что )?(на )?завтра$/.test(n)) return show(vPlan(s0, dstr(dnum(day) + 1)));
      // «Не напоминай про зарядку»
      const mute = /^(?:больше )?не (?:надо )?напомина[а-я]+(?: мне)?(?: больше)?(?: про| о| об)? ?(.*)$/.exec(n);
      if (mute) { const L = mute[1] ? find(every, mute[1]) : []; if (!L.length) return show(vRem(s0, day, mute[1] ? 'Не нашёл такого дела.\n\n' : '')); if (L.length > 1) return choose(L, 'О чём не напоминать?', x => x.name ? 'H:' + x.id : 'tr:' + x.id);
        const x = L[0], s = edit(s => x.name ? setHabit(s, x.id, { at: [] }) : setTask(s, x.id, { q: 1 })); return show(x.name ? vHabit(s, x.id, day, 'Больше не напоминаю.\n\n') : vTask(s, x.id, 'Больше не напоминаю: ')); }
      if (/^(удали|убери|очисти|сотри) (все|всё)( мои)?( задачи| дела| напоминания)?$/.test(n)) { const c = open(s0).length; return c ? send(`Удалить все задачи (${c})? Привычки и серии останутся.`, { inline_keyboard: [[B('Да, удалить', 'xa'), B('Отмена', 'cancel')]] }) : send('Задач и так нет.'); }
      // Перенести или удалить
      // «Перенеси врача на 19:00», «поменяй время зарядки на 8», «врача перенеси на завтра в 12»
      let m = null;
      if (has(CHANGE) && !/ (цвет|имя) /.test(' ' + n + ' ')) {
        const q = text.replace(new RegExp('(^|\\s)(?:' + CHANGE.source.slice(1, -1).replace(/^\(|\)$/g, '') + ')(?=\\s|$)', 'i'), ' ').replace(/(^|\s)(мне|время|задачу|напоминание|о|об|про|у)(?=\s)/gi, ' '), r = parseTask(q, t0), L = find(every, q);
        if (!L.length) { if (p && p.q === 'last' && r && r.t && r.x === 'Напоминание') return move(p.id, r.t, norm(q)); return show(vTasks(s0, 'Не нашёл такое дело.\n\n')); }
        if (L.length > 1) return choose(L, 'Что именно изменить?', x => (x.name ? 'H:' : 't:') + x.id); const x = L[0];
        if (!r || !r.t) return x.name ? show(vHabit(s0, x.id, day)) : ask({ q: 'tt', id: x.id }, `На какое время перенести «${x.x}»?`);
        if (x.name) return show(vHabit(edit(s => setHabit(s, x.id, { at: [taskWhen(r.t, t0).slice(-5)] })), x.id, day, 'Поменял время.\n\n'));
        const own = new RegExp('сегодня|завтра|через|(?:^|\\s)(?:' + DOW.join('|') + ')(?=\\s|$)|\\d (?:' + MON.join('|') + ')|\\d\\.\\d', 'i').test(q); // назван день: берём его, иначе день прежний
        return move(x.id, r.t, own ? '' : norm(q).replace(/^.*? (?=(?:на|в) \d)/, ''));
      }
      m = /^(?:удали|удалить|убери|убрать|отмени|сними)(?: отметку| задачу| напоминание| привычку)?(?: с| про| о)? (.+)$/i.exec(text.trim());
      if (m) {
        const hab = /привычк/.test(n), un = /отметк|^отмени|^сними/.test(n), T = hab ? [] : find(open(s0), m[1]), H = /задач/.test(n) ? [] : find(habitsOn(s0, day), m[1]);
        if (un && H.length === 1 && isDone(s0, day, H[0].id) && !T.length) return today(edit(s => mark(s, day, H[0].id, false)), 'Снял отметку: ' + H[0].name + '.\n\n');
        if (T.length === 1 && !H.length) { edit(s => { setTask(s, T[0].id, { del: true }); }); return send('Удалил: ' + T[0].x, { inline_keyboard: [[B('Вернуть', 'r:' + T[0].id), B('Мои задачи', 'v:tasks')]] }); }
        const all = T.concat(H); if (all.length) return choose(all, 'Что убрать?', x => (x.name ? 'hd:' : 'x:') + x.id);
        return show(vTasks(s0, 'Не нашёл, что убрать.\n\n'));
      }
      // Новая привычка: «добавь привычку йога в 9:00», «каждый понедельник в 10 планёрка»
      const rep = /(?:^|\s)(?:каждый день|ежедневно|каждое утро|каждый вечер)(?=$|[\s,])/i.exec(text), nh = /^(?:добавь|добавить|создай|новая|заведи)(?: мне)? (?:новую )?привычк[ау][\s:,]*/i.exec(text), soft = /^напоминай(?: мне)?(?: про| о| об)?\s+/i.exec(text);
      const DW = '(?:' + DOWS.join('|') + ')', dw = new RegExp('(?:^|\\s)(?:(?:кажд[а-яё]+|по)\\s+)(' + DW + '(?:\\s*(?:,|и|,\\s*и)\\s*(?:по\\s+)?' + DW + ')*)(?=$|[\\s,])', 'i').exec(text), wk = /(?:^|\s)(?:по )(будням|выходным)(?=$|[\s,])/i.exec(text), hrs = /(?:^|\s)кажд(?:ый|ые)\s+(?:(\d)\s+)?час(?:а|ов)?(?=$|[\s,])/i.exec(text);
      if (rep || dw || wk || hrs || nh || soft) {
        let q = text, per = 7, wd = [], at = null; const drop = m => { if (m) q = q.replace(m[0], ' '); }; [nh, soft, rep, dw, wk, hrs].forEach(drop); const pw = /(\d) ?раза? в неделю/i.exec(q);
        if (dw) DOWS.forEach((d, i) => { if (new RegExp('(^|[\\s,])(?:' + d + ')(?=$|[\\s,])', 'i').test(dw[1])) wd.push(i + 1); }); if (wk) wd = /буд/i.test(wk[1]) ? [1, 2, 3, 4, 5] : [6, 7]; if (wd.length && wd.length < 7) per = wd.length;
        if (pw && +pw[1] >= 1 && +pw[1] <= 7) { per = +pw[1]; drop(pw); }
        if (hrs) { const st = +(hrs[1] || 1), from = /(?:^|\s)с (\d{1,2})/.exec(q), to = /(?:^|\s)до (\d{1,2})/.exec(q); at = []; for (let h = from ? +from[1] : 9; h <= (to ? +to[1] : 21) && at.length < 6; h += st) at.push(hhmm(h * 60)); q = q.replace(/(^|\s)(с|до) \d{1,2}(:00)?/g, ' '); }
        const T = []; q = q.replace(/(^|\s)(?:в |и |и в |, ?)?(\d{1,2}[:.]\d{2})/g, (m, a, x) => { x = ('0' + x.replace('.', ':')).slice(-5); if (!isTime(x)) return m; T.push(x); return ' '; });
        const r = parseTask('завтра ' + q, t0), w = r && r.x ? r.x : '', name0 = cut(w.replace(/^(ходить|заниматься|делать) (в |на )?/i, ''), 50), name = name0 && name0[0].toUpperCase() + name0.slice(1); if (!name || name === 'Напоминание') return send('Как назвать привычку? Напиши, например: добавь привычку йога в 9:00.');
        if (!at) at = T.concat(r.t && !T.length ? [taskWhen(r.t, t0).slice(-5)] : []).sort(); if (!at.length && rep && /утро/i.test(rep[0])) at = ['08:00']; if (!at.length && rep && /вечер/i.test(rep[0])) at = ['20:00'];
        const H = nh ? [] : find(habitsOn(s0, day), name).filter(h => words(h.name).every(a => words(name).some(b => b.indexOf(stem(a)) === 0)));
        if (H.length === 1) return show(vHabit(edit(s => { if (wd.length && H[0].per !== per) editHabit(s, day, H[0].id, { per }); setHabit(s, H[0].id, Object.assign(at.length ? { at: soft && !hrs ? timesOf(H[0]).concat(at).filter((x, i, a) => a.indexOf(x) === i).sort().slice(0, 6) : at } : {}, wd.length ? { wd } : {})); }), H[0].id, day, 'Поправил привычку.\n\n'));
        let id; const s = edit(s => { id = addHabit(s, day, name, per, at, wd); }); return show(vHabit(s, id, day, 'Добавил привычку.\n\n'));
      }
      // «Добавь зарядку в 8»: такая привычка уже есть, меняем время
      const ad = /^(?:добавь|поставь)(?: мне)? (?!задач|дело|напомин)(.+)$/i.exec(text);
      if (ad) { const r = parseTask(ad[1], t0), H = r && r.t ? find(habitsOn(s0, day), r.x).filter(h => words(h.name).length === words(r.x).length) : []; if (H.length === 1 && !/завтра|сегодня|через/.test(n)) return show(vHabit(edit(s => setHabit(s, H[0].id, { at: timesOf(H[0]).concat(taskWhen(r.t, t0).slice(-5)).filter((x, i, a) => a.indexOf(x) === i).sort().slice(0, 6) })), H[0].id, day, 'Поставил время.\n\n')); }
      // «Сделал зарядку», «позвонил врачу»
      const ld = takeLeads(text), a = parseTask(ld.text || text, t0), opt = ld.quiet ? { q: 1 } : ld.leads ? { r: ld.leads } : null;
      if (!(a && a.asked) && !has(/ не /) && has(/ (готово|сделано|отметь|отметить|[а-я]{2,}(?:л|ла|ли|лся|лась)) /)) {
        const H = find(habitsOn(s0, day).filter(h => !isDone(s0, day, h.id)), text), T = find(open(s0), text), all = H.concat(T);
        if (all.length === 1) { const x = all[0]; if (x.name) return today(edit(s => mark(s, day, x.id, true)), 'Отметил: ' + x.name + '.\n\n'); edit(s => { setTask(s, x.id, { done: t0 }); }); return send('Готово: ' + x.x, { inline_keyboard: [[B('Вернуть', 'r:' + x.id), B('Мои задачи', 'v:tasks')]] }); }
        // Несколько дел сразу: «сделал зарядку, выпил витамины и почитал»
        if (all.length) { const got = []; text.split(/,|\n|\s+и\s+/).forEach(q => { const F = find(all, q); if (F.length === 1 && got.indexOf(F[0]) < 0) got.push(F[0]); }); if (got.length > 1) return today(edit(s => got.forEach(x => x.name ? mark(s, day, x.id, true) : setTask(s, x.id, { done: t0 }))), 'Отметил: ' + got.map(x => x.name || x.x).join(', ') + '.\n\n'); }
        if (all.length) return choose(all, 'Что отметить?', x => x.name ? 'c:' + dnum(day) + ':' + x.id : 'd:' + x.id);
        const was = find(habitsOn(s0, day).filter(h => isDone(s0, day, h.id)), text); if (was.length) return today(s0, 'Уже отмечено: ' + was[0].name + '.\n\n');
        if (/^(я )?(сделал[аи]?|готово|сделано|отметь)$/.test(n)) return today(s0, 'Нажми, что отметить:\n\n');
      }
      if (!(a && (a.asked || a.t)) && has(/ не [а-я]+(л|ла|ли|лся|лась) /)) return today(s0, 'Ничего страшного.\n\n');
      // «Вечером полить цветы»: время по части дня
      if (!has(/ (что|какие|как) /) && PART_T.some(x => new RegExp('(^|\\s)' + x[0] + '(?=\\s|$)', 'i').test(text))) { const r = parseDay(text, t0), i = r.items[0]; if (i && r.items.length === 1) { let t = itemAt(i, dnum(day)); if (t <= t0) t += 864e5; return create(i.x, t, opt); } }
      if (a && a.t && a.x === 'Напоминание') { pend({ q: 'what', t: a.t, o: opt }); return send(`О чём напомнить ${taskWhen(a.t, t0).toLowerCase()}? Напиши одним сообщением.`); }
      if (a && a.t) return create(a.x, a.t, opt);
      // Только название: открываем карточку
      if (n.split(' ').length < 4) { const L = every.filter(x => { const N = words(x.name || x.x), W = words(text); return N.length && W.length === N.length && find([x], text).length && N.every(q => W.some(b => b.indexOf(stem(q)) === 0)); }); if (L.length === 1) return card(L[0]); }
      // Вопросы
      if (!(a && a.asked)) {
        if (/^(привет|здравствуй|хай)/.test(n) && has(/ (как дела|как ты) /)) return today(s0, 'Привет! У меня всё хорошо. Вот как у тебя:\n\n');
        if (has(/ (статистик|прогресс|рекорд|сери[яию]|сколько дней|как (у меня )?дела|итог)/)) return show(vStats(k, s0, day));
        if (has(/ напоминани/)) return show(vRem(s0, day)); if (has(/ завтра /) && has(/ (что|какие|план|планы|дела|задачи|покажи|распорядок|расписание) /)) return show(vPlan(s0, dstr(dnum(day) + 1))); if (has(/ задач/)) return show(vTasks(s0));
        if (has(/ план/) && n.split(' ').length < 7) return show(vPlan(s0, day)); if (has(/ (что|какие|осталось|дела|список|привычк)/) && n.split(' ').length < 7) return today(s0);
        if (has(/ (привет|здравствуй|здравствуйте|доброе утро|добрый день|добрый вечер|хай) /)) return today(s0, 'Привет' + (s0.set.name ? ', ' + s0.set.name : '') + '!\n\n');
        if (has(/ (спокойной ночи|доброй ночи|пока спать|иду спать|ложусь спать) /)) { const A = agenda(s0, dstr(dnum(day) + 1), t0).list.filter(x => !x.done && mskDay(x.t) !== day && x.t > t0)[0], c = score(s0, day); return send('Спокойной ночи!' + (c.n && !c.ok && !isSick(s0, day) ? ` До темпа сегодня не хватает ${c.need - c.done}, ещё можно успеть до 00:00.` : c.ok ? ' День засчитан.' : '') + (A ? `\nЗавтра первым делом: ${A.name}, ${hhmm(Math.floor((A.t + 3 * 36e5) / 6e4) % 1440)}.` : ''), PAD); }
        if (has(/ (спасибо|благодарю|молодец|супер|отлично|класс) /)) return send('Пожалуйста! Я рядом.', PAD);
        if (/^(да|нет|ок|окей|ага|угу|хорошо|пока)$/.test(n)) return send('Хорошо.', PAD);
        if (has(/ (кто ты|ты кто|как тебя зовут) /)) return send('Я бот «В темпе». Веду твои привычки, задачи и дни без болезни и напоминаю вовремя. Я понимаю простые фразы, примеры в «Помощь».', PAD);
        if (has(/ (устал[аи]?|тяжело|грустно|лень|не могу|не хочу|плохо|нет сил|скучно) /)) { const c = score(s0, day), L = habitsOn(s0, day).filter(h => h.per === 7 && !isDone(s0, day, h.id)); return today(s0, c.n && !c.ok && L.length ? `Бывает. До темпа сегодня ещё ${c.need - c.done}. Начни с самого лёгкого, например: ${L[0].name}.\n\n` : 'Бывает. На сегодня самое важное уже сделано, можно отдохнуть. Если приболел(а), нажми «Я болею».\n\n'); }
        if (has(/ сайт|ссылк/)) return send('Твоя личная ссылка, не пересылай её:', { inline_keyboard: [[{ text: 'Открыть сайт', url: link(k) }]] });
      }
      if (a && a.err !== 'time') return send(ERR[a.err]);
      if (/^(а|и|ну|да|нет|не)?$/.test(n) || PART_T.some(x => new RegExp('^' + x[0] + '$').test(n)) || (!(a && a.asked) && has(/ не /))) return send(LOST, PAD);
      if (n.split(' ').length > 15) return send(LOST, PAD);
      if (!a && /^(я|ты|он|она|мы|вы|они|почему|зачем|кто|где|когда|как) /.test(n + ' ')) return send(LOST, PAD);
      const x = a ? a.x : parseTask('завтра ' + text, t0).x || text; return askTime(cut(x, 200), a ? a.pre : '', !(a && (a.asked || a.pre)));
    }
    function move(id, t, src) {
      let x = null; const s = edit(s => { const o = s.tasks[id]; if (!o) return; const only = /^(?:(?:на|в) )?(\d{1,2})(?::(\d{2}))?$/.exec(src || ''), k0 = mskDay(o.t);
        if (only && k0 > day) t = dnum(k0) * 864e5 + (+only[1] * 60 + +(only[2] || 0)) * 6e4 - 3 * 36e5; x = setTask(s, id, { t, done: 0 }); });
      show(x ? vTask(s, id, 'Перенёс: ') : vTasks(s, 'Этой задачи уже нет.\n\n'));
    }
  }
}
