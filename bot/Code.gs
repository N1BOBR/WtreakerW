// Общая логика сайта и бота: даты, серии, слияние данных с разных устройств.
const GOAL = 0.7; // доля ежедневных привычек, с которой день считается «в темпе»
const dnum = k => { const a = k.split('-').map(Number); return Date.UTC(a[0], a[1] - 1, a[2]) / 864e5; };
const dstr = n => new Date(n * 864e5).toISOString().slice(0, 10);
const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const FREEZES = 2; // заморозок на календарный месяц
// День для всех меняется в 00:00 по Москве
const mskDay = ms => new Date(ms + 3 * 36e5).toISOString().slice(0, 10);
const emptyState = () => ({ habits: {}, days: {}, sick: {}, frz: {}, set: { u: 0 } });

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
  for (const c of ['habits', 'sick', 'frz']) for (const id in b[c]) {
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
const COL = { key: 0, chat: 1, m: 2, e: 3, lastM: 4, lastE: 5, state: 6, login: 16, pass: 17, sent: 18 }, CHUNK = 45000, PARTS = 10, MAX_USERS = 100;
const props = () => PropertiesService.getScriptProperties();
const sheet = () => SpreadsheetApp.openById(props().getProperty('SHEET')).getSheets()[0];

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
  tg('setMyCommands', { commands: [{ command: 'start', description: 'Личная ссылка на сайт' }, { command: 'today', description: 'Как идёт день' }, { command: 'stop', description: 'Выключить напоминания' }, { command: 'delete', description: 'Удалить мои данные' }] });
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

function tg(method, body) {
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + props().getProperty('TOKEN') + '/' + method, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
  try { return JSON.parse(r.getContentText()); } catch (e) { return { ok: false, description: 'HTTP ' + r.getResponseCode() }; }
}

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
function change(chat, f) { return locked(() => { const row = users().findIndex(u => u[COL.chat] === String(chat)) + 1; if (!row) return null; const s = Object.assign(emptyState(), readState(row)); f(s); writeState(row, s); return s; }); }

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
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.op) out = locked(() => auth(q));
    else if (!/^k[0-9a-f]{32}$/.test(q.k || '') || !q.state || typeof q.state !== 'object') out = { err: 'bad' };
    else out = locked(() => {
      const all = users(), row = all.findIndex(u => u[COL.key] === q.k) + 1; if (!row) return { err: 'nokey' };
      const s = merge(readState(row), q.state); writeState(row, s);
      return { state: s, login: accounts()[row - 1][0], tg: !!all[row - 1][COL.chat] };
    });
  } catch (x) { out = { err: 'fail' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// --- Раз в минуту: ответы и напоминания ---
function tick() {
  const P = props(), r = tg('getUpdates', { offset: +(P.getProperty('OFFSET') || 0), timeout: 0, allowed_updates: ['message', 'callback_query'] });
  if (r.ok) for (const u of r.result) { P.setProperty('OFFSET', String(u.update_id + 1)); try { onUpdate(u); } catch (e) { console.error(e); } }
  const sh = sheet(), n = sh.getLastRow(), all = n ? sh.getRange(1, 1, n, COL.sent + 1).getDisplayValues() : [], st = n ? sh.getRange(1, COL.state + 1, n, PARTS).getValues() : [];
  all.forEach((u, i) => { for (const f of [() => remind(u, i + 1), () => remindHabits(u, i + 1, st[i].join(''))]) try { f(); } catch (e) { console.error(e); } });
  try { backup(); } catch (e) { console.error(e); }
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
const now = () => new Date(Date.now() + 3 * 36e5); // московское время в полях UTC
const mins = t => { const a = t.split(':').map(Number); return a[0] * 60 + a[1]; };
const link = k => props().getProperty('SITE').replace(/\/?$/, '/') + '#k=' + k;
const keys = (k, s, day) => { const sick = isSick(s, day), rows = [[{ text: 'Открыть сайт', url: link(k) }]]; if (s.set.start) rows.push(sick ? [{ text: 'Выздоровел(а)', callback_data: 'well' }] : [{ text: 'Всё сделано', callback_data: 'all' }, { text: 'Я болею', callback_data: 'sick' }]); const b = broken(s, day); if (b && b.can) rows.push([{ text: 'Восстановить серию', callback_data: 'ice' }]); return { inline_keyboard: rows }; };

function status(s, day) {
  const h = health(s, day), t = tempo(s, day), c = score(s, day), d = n => n + ' ' + plural(n, 'день', 'дня', 'дней');
  if (!s.set.start) return 'Открой сайт и выбери привычки, с них всё начнётся.';
  if (h.sick) return `Болеешь ${h.sick}-й день. Отдыхай, серия в темпе (${d(t.run)}) подождёт.`;
  const b = broken(s, day), ice = b && b.can ? `\n\nСерия прервалась. Заморозка вернёт ${d(b.run)}, нужно заморозок: ${b.miss.length}.` : '';
  const left = habitsOn(s, day).filter(x => x.per === 7 && !isDone(s, day, x.id)).map(x => '• ' + x.name + (x.at && x.at.length ? ', ' + x.at.join(' и ') : ''));
  return `В темпе: ${d(t.run)}\nБез болезни: ${d(h.run)}` + (!c.n ? '' : `\nСегодня: ${c.done} из ${c.n}` + (c.ok ? ', день засчитан' : `, до темпа ещё ${c.need - c.done}`)) + (left.length ? '\n\nОсталось:\n' + left.join('\n') : '') + ice;
}
function remind(u, row) {
  if (!u[COL.chat]) return;
  const h = now(), at = h.getUTCHours() * 60 + h.getUTCMinutes(), date = mskDay(Date.now());
  for (const [t, last, evening] of [[COL.m, COL.lastM, false], [COL.e, COL.lastE, true]]) {
    const mark = date + ' ' + u[t]; // поменяли время, значит напомним и сегодня
    if (!u[t] || u[last] === mark || at < mins(u[t]) || at > mins(u[t]) + 120) continue;
    const s = readState(row);
    // Вечером не беспокоим, если день уже засчитан, человек болеет или ежедневных привычек нет
    if (!(evening && (score(s, date).ok || !score(s, date).n || isSick(s, date)))) {
      const r = tg('sendMessage', { chat_id: u[COL.chat], text: (evening ? 'Ещё можно успеть, день закроется в 00:00 по Москве.\n\n' : 'Доброе утро' + (s.set.name ? ', ' + s.set.name : '') + '!\n\n') + status(s, date), reply_markup: keys(u[COL.key], s, date) });
      if (!r.ok && r.error_code !== 403) continue; // сбой связи: попробуем через минуту
    }
    sheet().getRange(row, last + 1).setNumberFormat('@').setValue(mark);
  }
}
// --- Своё время у привычек. В столбце sent помним, что сегодня уже прислали (s) и что отложили (z) ---
const sentOf = (u, date) => { try { const j = JSON.parse(u[COL.sent] || '{}'); if (j.d === date) return j; } catch (e) {} return { d: date, s: {}, z: {} }; };
const saveSent = (row, j) => sheet().getRange(row, COL.sent + 1).setNumberFormat('@').setValue(JSON.stringify(j));
function remindHabits(u, row, text) {
  if (!u[COL.chat] || text.indexOf('"at":["') < 0) return;
  const s = JSON.parse(text), date = mskDay(Date.now()), h = now(), at = h.getUTCHours() * 60 + h.getUTCMinutes(), wd = (h.getUTCDay() + 6) % 7 + 1;
  if (!s.set.start || s.set.off || isSick(s, date)) return;
  const j = sentOf(u, date), due = [];
  for (const x of habitsOn(s, date)) {
    if (isDone(s, date, x.id) || x.id.length > 40 || (x.per < 7 && weekCount(s, date, x.id) >= x.per)) continue;
    const today = !(x.wd && x.wd.length) || x.wd.indexOf(wd) >= 0;
    const times = (Array.isArray(x.at) ? x.at : []).filter(t => today && /^\d\d:\d\d$/.test(t) && at >= mins(t) && at <= mins(t) + 60 && !j.s[x.id + '@' + t]);
    if (times.length || at >= j.z[x.id]) due.push({ x, times });
  }
  if (!due.length) return;
  const one = due.length === 1, r = tg('sendMessage', { chat_id: u[COL.chat], text: 'Пора: ' + (one ? '' : '\n• ') + due.map(({ x }) => x.name + (x.note ? ` (${x.note})` : '')).join('\n• '),
    reply_markup: { inline_keyboard: due.map(({ x }) => [{ text: one ? 'Сделано' : 'Сделано: ' + x.name, callback_data: 'h:' + x.id }, { text: one ? 'Через 30 минут' : 'Позже', callback_data: 'z:' + x.id }]) } });
  if (!r.ok && r.error_code !== 403) return; // сбой связи: попробуем через минуту
  due.forEach(({ x, times }) => { times.forEach(t => j.s[x.id + '@' + t] = 1); delete j.z[x.id]; });
  saveSent(row, j);
}
function onUpdate(up) {
  const cb = up.callback_query, msg = cb ? cb.message : up.message;
  if (!msg || msg.chat.type !== 'private') return;
  const chat = String(msg.chat.id), say = (text, kb) => tg('sendMessage', { chat_id: chat, text, reply_markup: kb });
  let u = users().find(x => x[COL.chat] === chat);
  const cmd = cb ? cb.data : (msg.text || '').split(/[\s@]/)[0];
  if (cb) tg('answerCallbackQuery', { callback_query_id: cb.id });
  // Сайт открыл бота кнопкой «Открыть бота»: связываем Telegram с уже созданным аккаунтом
  const code = !cb && cmd === '/start' ? (/^\/start (k[0-9a-f]{32})$/.exec(msg.text) || [])[1] : null;
  if (code && !(u && u[COL.key] === code)) {
    const no = locked(() => {
      const all = users(), r = all.findIndex(x => x[COL.key] === code), mine = all.findIndex(x => x[COL.chat] === chat);
      if (r < 0) return null;
      if (all[r][COL.chat]) return 'Этот аккаунт уже подключён к другому Telegram.';
      if (mine >= 0 && (readState(mine + 1).set.start || accounts()[mine][0])) return 'К этому Telegram уже подключён другой аккаунт. Если он не нужен, удали его командой /delete и попробуй снова.';
      sheet().getRange(r + 1, COL.chat + 1).setNumberFormat('@').setValue(chat);
      if (mine >= 0) sheet().deleteRow(mine + 1);
      return null;
    });
    if (no) return say(no);
    u = users().find(x => x[COL.chat] === chat);
  }
  if (!u) {
    if (cmd !== '/start') return say('Нажми /start, и я пришлю твою личную ссылку.');
    u = locked(() => newRow(chat));
    if (!u) return say('Пока мест больше нет.');
  }
  const k = u[COL.key], day = mskDay(Date.now());
  if (cmd === '/start') return say('Привет! Это «В темпе»: отмечаем привычки и считаем дни в темпе и без болезни.\n\nНиже твоя личная ссылка. Не пересылай её: по ней видно твои отметки. Данные хранятся у владельца бота, удалить их можно командой /delete.\n\nЯ отвечаю в течение минуты, это нормально.', { inline_keyboard: [[{ text: 'Открыть сайт', url: link(k) }]] });
  if (cmd === '/delete') return say('Удалить все твои данные у бота? На сайте в телефоне они останутся.', { inline_keyboard: [[{ text: 'Да, удалить', callback_data: 'wipe' }]] });
  if (cmd === 'wipe') { locked(() => { const row = users().findIndex(x => x[COL.chat] === chat) + 1; if (row) sheet().deleteRow(row); forget(u[COL.key]); }); return say('Удалил. Захочешь вернуться, нажми /start.'); }
  if (cmd === '/stop') { change(chat, s => { s.set = Object.assign({}, s.set, { m: '', e: '', off: true, u: Date.now() }); }); return say('Напоминания выключены. Включить можно на сайте, в настройках.'); }
  // Кнопки действуют на тот день, когда пришло сообщение
  const m = now(), sent = cb && msg.date ? mskDay(msg.date * 1000) : day;
  // Бот отвечает с задержкой до минуты, поэтому нажатие около полуночи засчитываем до 00:03
  const day0 = dnum(day) - dnum(sent) === 1 && m.getUTCHours() === 0 && m.getUTCMinutes() < 3 ? sent : day;
  const hid = /^[hz]:/.test(cmd) && cb ? cmd.slice(2) : '';
  if (hid && cmd[0] === 'z') {
    if (sent !== day) return say('Тот день уже закрыт, напомню завтра.');
    const t = m.getUTCHours() * 60 + m.getUTCMinutes() + 30; if (t >= 1440) return say('До полуночи меньше 30 минут, лучше сделать сейчас.');
    locked(() => { const all = sheet().getRange(1, 1, sheet().getLastRow(), COL.sent + 1).getDisplayValues(), i = all.findIndex(x => x[COL.chat] === chat); if (i < 0) return; const j = sentOf(all[i], day); j.z[hid] = t; saveSent(i + 1, j); });
    return say('Хорошо, напомню в ' + [Math.floor(t / 60), t % 60].map(x => ('0' + x).slice(-2)).join(':') + '.');
  }
  if ((cmd === 'all' || hid) && sent !== day0) return say('Тот день уже закрыт. Вот сегодняшний:\n\n' + status(change(chat, () => {}), day), keys(k, change(chat, () => {}), day));
  const s = change(chat, s => { if (!s.set.start) return; if (cmd === 'all') habitsOn(s, day0).filter(h => h.per === 7 && !isDone(s, day0, h.id)).forEach(h => mark(s, day0, h.id, true)); if (hid && habitsOn(s, day0).some(h => h.id === hid) && !isDone(s, day0, hid)) mark(s, day0, hid, true); if (cmd === 'sick') setSick(s, day, true); if (cmd === 'well') setSick(s, day, false); if (cmd === 'ice') restore(s, day); });
  say((cmd === 'all' || hid) && day0 !== day ? 'Отметил ' + day0.split('-').reverse().join('.') + '.\n\n' + status(s, day) : status(s, day), keys(k, s, day));
}
