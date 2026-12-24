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
  let run = 0, best = 0;
  if (!s.set.start) return { run, best };
  for (let n = dnum(s.set.start), t = dnum(today); n <= t; n++) {
    const k = dstr(n);
    if (counts(s, k)) { run++; best = Math.max(best, run); }
    else if (!isSick(s, k) && !isFrozen(s, k) && n < t) run = 0;
  }
  return { run, best };
}
const freezesLeft = (s, k) => Math.max(0, FREEZES - Object.keys(s.frz).filter(d => d.slice(0, 7) === k.slice(0, 7)).length);
// Последний пропуск, из-за которого прервалась серия: какие дни заморозить и какая серия вернётся
function broken(s, today) {
  if (!s.set.start) return null;
  const start = dnum(s.set.start), miss = [], bad = n => { const k = dstr(n); return !counts(s, k) && !isSick(s, k) && !isFrozen(s, k); };
  let n = dnum(today) - 1;
  while (n >= start && !bad(n)) n--;
  while (n >= start && !counts(s, dstr(n))) { if (bad(n)) miss.push(dstr(n)); n--; }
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
const COL = { key: 0, chat: 1, m: 2, e: 3, lastM: 4, lastE: 5, state: 6 }, CHUNK = 45000, PARTS = 10, MAX_USERS = 100;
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

// --- Сайт присылает данные и получает объединённые ---
function doPost(e) {
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (!/^k[0-9a-f]{32}$/.test(q.k || '') || !q.state || typeof q.state !== 'object') out = { err: 'bad' };
    else out = locked(() => {
      const row = users().findIndex(u => u[COL.key] === q.k) + 1; if (!row) return { err: 'nokey' };
      const s = merge(readState(row), q.state); writeState(row, s);
      return { state: s };
    });
  } catch (x) { out = { err: 'fail' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// --- Раз в минуту: ответы и напоминания ---
function tick() {
  const P = props(), r = tg('getUpdates', { offset: +(P.getProperty('OFFSET') || 0), timeout: 0, allowed_updates: ['message', 'callback_query'] });
  if (r.ok) for (const u of r.result) { P.setProperty('OFFSET', String(u.update_id + 1)); try { onUpdate(u); } catch (e) { console.error(e); } }
  users().forEach((u, i) => { try { remind(u, i + 1); } catch (e) { console.error(e); } });
}
const now = () => new Date(Date.now() + 3 * 36e5); // московское время в полях UTC
const mins = t => { const a = t.split(':').map(Number); return a[0] * 60 + a[1]; };
const link = k => props().getProperty('SITE').replace(/\/?$/, '/') + '#k=' + k;
const keys = (k, s, day) => { const sick = isSick(s, day), rows = [[{ text: 'Открыть сайт', url: link(k) }]]; if (s.set.start) rows.push(sick ? [{ text: 'Выздоровел(а)', callback_data: 'well' }] : [{ text: 'Всё сделано', callback_data: 'all' }, { text: 'Я болею', callback_data: 'sick' }]); const b = broken(s, day); if (b && b.can) rows.push([{ text: 'Восстановить серию', callback_data: 'ice' }]); return { inline_keyboard: rows }; };

function status(s, day) {
  const h = health(s, day), t = tempo(s, day), c = score(s, day), d = n => n + ' ' + plural(n, 'день', 'дня', 'дней');
  if (!s.set.start) return 'Открой сайт и выбери привычки, с них всё начнётся.';
  if (h.sick) return `Болеешь ${h.sick}-й день. Отдыхай, серия в темпе (${d(t.run)}) подождёт.`;
  const b = broken(s, day), ice = b && b.can ? `\n\nСерия прервалась. Заморозка вернёт ${d(b.run)}, нужно заморозок: ${b.miss.length}.` : '';
  const left = habitsOn(s, day).filter(x => x.per === 7 && !isDone(s, day, x.id)).map(x => '• ' + x.name);
  return `В темпе: ${d(t.run)}\nБез болезни: ${d(h.run)}` + (!c.n ? '' : `\nСегодня: ${c.done} из ${c.n}` + (c.ok ? ', день засчитан' : `, до темпа ещё ${c.need - c.done}`)) + (left.length ? '\n\nОсталось:\n' + left.join('\n') : '') + ice;
}
function remind(u, row) {
  if (!u[COL.chat]) return;
  const h = now(), at = h.getUTCHours() * 60 + h.getUTCMinutes(), date = mskDay(Date.now());
  for (const [t, last, evening] of [[COL.m, COL.lastM, false], [COL.e, COL.lastE, true]]) {
    if (!u[t] || u[last] === date || at < mins(u[t]) || at > mins(u[t]) + 120) continue;
    const s = readState(row);
    // Вечером не беспокоим, если день уже засчитан, человек болеет или ежедневных привычек нет
    if (!(evening && (score(s, date).ok || !score(s, date).n || isSick(s, date)))) {
      const r = tg('sendMessage', { chat_id: u[COL.chat], text: (evening ? 'Ещё можно успеть, день закроется в 00:00 по Москве.\n\n' : 'Доброе утро' + (s.set.name ? ', ' + s.set.name : '') + '!\n\n') + status(s, date), reply_markup: keys(u[COL.key], s, date) });
      if (!r.ok && r.error_code !== 403) continue; // сбой связи: попробуем через минуту
    }
    sheet().getRange(row, last + 1).setNumberFormat('@').setValue(date);
  }
}
function onUpdate(up) {
  const cb = up.callback_query, msg = cb ? cb.message : up.message;
  if (!msg || msg.chat.type !== 'private') return;
  const chat = String(msg.chat.id), say = (text, kb) => tg('sendMessage', { chat_id: chat, text, reply_markup: kb });
  let u = users().find(x => x[COL.chat] === chat);
  const cmd = cb ? cb.data : (msg.text || '').split(/[\s@]/)[0];
  if (cb) tg('answerCallbackQuery', { callback_query_id: cb.id });
  if (!u) {
    if (cmd !== '/start') return say('Нажми /start, и я пришлю твою личную ссылку.');
    u = locked(() => {
      if (users().length >= MAX_USERS) return null;
      const k = 'k' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).slice(0, 16).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
      const sh = sheet(), row = sh.getLastRow() + 1; sh.getRange(row, 1, 1, 6).setNumberFormat('@').setValues([[k, chat, '', '', '', '']]); return [k, chat, '', '', '', ''];
    });
    if (!u) return say('Пока мест больше нет.');
  }
  const k = u[COL.key], day = mskDay(Date.now());
  if (cmd === '/start') return say('Привет! Это «В темпе»: отмечаем привычки и считаем дни в темпе и без болезни.\n\nНиже твоя личная ссылка. Не пересылай её: по ней видно твои отметки. Данные хранятся у владельца бота, удалить их можно командой /delete.\n\nЯ отвечаю в течение минуты, это нормально.', { inline_keyboard: [[{ text: 'Открыть сайт', url: link(k) }]] });
  if (cmd === '/delete') return say('Удалить все твои данные у бота? На сайте в телефоне они останутся.', { inline_keyboard: [[{ text: 'Да, удалить', callback_data: 'wipe' }]] });
  if (cmd === 'wipe') { locked(() => { const row = users().findIndex(x => x[COL.chat] === chat) + 1; if (row) sheet().deleteRow(row); }); return say('Удалил. Захочешь вернуться, нажми /start.'); }
  if (cmd === '/stop') { change(chat, s => { s.set = Object.assign({}, s.set, { m: '', e: '', u: Date.now() }); }); return say('Напоминания выключены. Включить можно на сайте, в настройках.'); }
  // Кнопки действуют на тот день, когда пришло сообщение
  const m = now(), sent = cb && msg.date ? mskDay(msg.date * 1000) : day;
  // Бот отвечает с задержкой до минуты, поэтому нажатие около полуночи засчитываем до 00:03
  const day0 = dnum(day) - dnum(sent) === 1 && m.getUTCHours() === 0 && m.getUTCMinutes() < 3 ? sent : day;
  if (cmd === 'all' && sent !== day0) return say('Тот день уже закрыт. Вот сегодняшний:\n\n' + status(change(chat, () => {}), day), keys(k, change(chat, () => {}), day));
  const s = change(chat, s => { if (!s.set.start) return; if (cmd === 'all') habitsOn(s, day0).filter(h => h.per === 7 && !isDone(s, day0, h.id)).forEach(h => mark(s, day0, h.id, true)); if (cmd === 'sick') setSick(s, day, true); if (cmd === 'well') setSick(s, day, false); if (cmd === 'ice') restore(s, day); });
  say(cmd === 'all' && day0 !== day ? 'Отметил ' + day0.split('-').reverse().join('.') + '.\n\n' + status(s, day) : status(s, day), keys(k, s, day));
}
