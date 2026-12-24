// Общая логика сайта и бота: даты, серии, слияние данных с разных устройств.
const GOAL = 0.7; // доля ежедневных привычек, с которой день считается «в темпе»
const dnum = k => { const a = k.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]) / 864e5; };
const dstr = n => new Date(n * 864e5).toISOString().slice(0, 10);
const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const FREEZES = 2; // заморозок на календарный месяц
// День для всех меняется в 00:00 по Москве
const mskDay = ms => new Date(ms + 3 * 36e5).toISOString().slice(0, 10);
const emptyState = () => ({ habits: {}, days: {}, sick: {}, frz: {}, set: { u: 0 } });

const habitsOn = (s, k) => Object.keys(s.habits).map(id => Object.assign({ id }, s.habits[id]))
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
// Серия «в темпе»: дни болезни и заморозки её не увеличивают и не сбрасывают, сегодняшний день ещё не проигран
function tempo(s, today) {
  let run = 0, best = 0;
  if (!s.set.start) return { run, best };
  for (let n = dnum(s.set.start), t = dnum(today); n <= t; n++) {
    const k = dstr(n);
    if (score(s, k).ok) { run++; best = Math.max(best, run); }
    else if (!isSick(s, k) && !isFrozen(s, k) && n < t) run = 0;
  }
  return { run, best };
}
const freezesLeft = (s, k) => Math.max(0, FREEZES - Object.keys(s.frz).filter(d => d.slice(0, 7) === k.slice(0, 7)).length);
// Последний пропуск, из-за которого прервалась серия: какие дни заморозить и какая серия вернётся
function broken(s, today) {
  if (!s.set.start) return null;
  const start = dnum(s.set.start), miss = [], bad = n => { const k = dstr(n); return !score(s, k).ok && !isSick(s, k) && !isFrozen(s, k); };
  let n = dnum(today) - 1;
  while (n >= start && !bad(n)) n--;
  while (n >= start && !score(s, dstr(n)).ok) { if (bad(n)) miss.push(dstr(n)); n--; }
  if (!miss.length || n < start) return null;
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
function weekCount(s, k, id) {
  const n = dnum(k), mon = n - (new Date(n * 864e5).getUTCDay() + 6) % 7;
  let c = 0; for (let i = 0; i < 7; i++) if (isDone(s, dstr(mon + i), id)) c++;
  return c;
}
function mark(s, k, id, on) {
  const d = s.days[k] = s.days[k] || {}, t = Math.max(Math.floor(Date.now() / 1000), Math.abs(d[id] || 0) + 1);
  d[id] = on ? t : -t;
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
// Слияние: побеждает более свежая запись, отметки сравниваются по одной
function merge(a, b) {
  const r = JSON.parse(JSON.stringify(Object.assign(emptyState(), a))); b = Object.assign(emptyState(), b);
  for (const c of ['habits', 'sick', 'frz']) for (const id in b[c]) if (!r[c][id] || (b[c][id].u || 0) > (r[c][id].u || 0)) r[c][id] = b[c][id];
  for (const k in b.days) { const d = r.days[k] = r.days[k] || {}; for (const id in b.days[k]) if (Math.abs(b.days[k][id]) > Math.abs(d[id] || 0)) d[id] = b.days[k][id]; }
  if ((b.set.u || 0) > (r.set.u || 0)) r.set = b.set;
  return r;
}
