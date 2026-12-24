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
