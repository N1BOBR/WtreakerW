{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PRE = [['wake', 'Встать вовремя'], ['sleep', 'Лечь вовремя'], ['move', 'Зарядка'], ['back', 'Упражнения на осанку'], ['mat', 'Массажный коврик'], ['cold', 'Холодный душ'], ['vit', 'Витамины'], ['bed', 'Заправить кровать'], ['walk', 'Прогулка'], ['water', 'Пить воду'], ['read', 'Почитать'], ['gym', 'Зал', 3]];
// Тонкие значки для готовых привычек
const ICO = {
  wake: 'M12 21a8 8 0 100-16 8 8 0 000 16zM12 9v4l2.5 2M4 4.500L6.5 3M20 4.500L17.5 3', sleep: 'M20 14.500A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.500z', move: 'M12 6.500a2 2 0 100-4 2 2 0 000 4zM4 7l8 3.500L20 7M12 10.500V15M12 15l-4 6.500M12 15l4 6.5',
  back: 'M10 6a2 2 0 100-4 2 2 0 000 4zM10 8.500c3 2 3 5 1 7.500h6v5.500M11 16H5', mat: 'M3 8h18v9H3zM7 11.200v.1M12 11.200v.1M17 11.200v.1M7 14v.1M12 14v.1M17 14v.1', cold: 'M5 21V7a4 4 0 018 0M9 10a4 4 0 018 0zM10 14v1.500M13 14v3M16 14v1.500M10 19v1.500M16 19v1.5',
  vit: 'M4.5 13.500l9-9a4.2 4.2 0 016 6l-9 9a4.2 4.2 0 01-6-6zM9 9l6 6', bed: 'M3 19V6M3 16h18M21 19v-5a3 3 0 00-3-3h-7v5M7 12.500a1.5 1.5 0 100-3 1.5 1.5 0 000 3z', walk: 'M13 5.500a1.7 1.7 0 100-3.4 1.7 1.7 0 000 3.400zM12.5 8l-1.5 6 3.5 3 1 4.500M11 14l-1.5 4L7 21.500M12.5 8L8.5 10v3.500M12.5 8l2.5 3.5 3 1',
  water: 'M6 3h12l-1.5 18h-9zM6.7 11c2-1.5 3.5 1.5 5.3 0s3.3 1.5 5.3 0', read: 'M12 6.500C10 5 7 4.5 3.5 4.500v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14c-3.5 0-6.5.5-8.5 2zM12 6.500v14', gym: 'M7.5 12h9M4.5 8v8M7.5 6v12M16.5 6v12M19.5 8v8M2 10.500v3M22 10.500v3' };
const icon = id => ICO[id] ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[id]}"/></svg>` : '', INFO = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.6v.1"/></svg>', iconOf = name => icon((PRE.find(p => p[1] === name) || [])[0]);
const dayNames = w => wdText({ wd: w });
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Хранение на устройстве
const load = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e) { return false; } };
let S = emptyState();
// Копия на устройстве раз в 12 часов. Если основная запись пропала или испортилась, берём копию
const copies = () => { try { return JSON.parse(load('vtempe-copy') || '[]'); } catch (e) { return []; } };
const stored = () => { try { const t = load('vtempe'); if (t) return merge(emptyState(), JSON.parse(t)); } catch (e) {} try { return merge(emptyState(), (copies()[0] || {}).s || {}); } catch (e) { return emptyState(); } };
const backup = () => { const c = copies(); if (S.set.start && !(c[0] && Date.now() - c[0].t < 12 * 36e5)) save('vtempe-copy', JSON.stringify([{ t: Date.now(), s: S }, ...c].slice(0, 2))); };
S = stored();
// Личная ссылка из бота: #k=ключ
const hk = /^#k=(k[0-9a-f]{32})$/.exec(location.hash);
const olds = () => { try { return JSON.parse(load('vtempe-old') || '[]'); } catch (e) { return []; } };
if (hk) {
  const was = load('vtempe-key');
  // Другая ссылка: данные не смешиваем, прежние откладываем и отправим по прежней ссылке
  if (was && was !== hk[1]) { save('vtempe-old', JSON.stringify([...olds(), { k: was, s: S }])); S = emptyState(); save('vtempe', null); save('vtempe-copy', null); }
  save('vtempe-key', hk[1]); history.replaceState(null, '', location.pathname);
}
let key = hk ? hk[1] : load('vtempe-key');
let acc = {}; try { if (key && !hk) acc = JSON.parse(load('vtempe-acc') || '{}'); } catch (e) {} // имя для входа и связь с Telegram

const today = () => mskDay(Date.now());
const fmt = (k, o) => new Date(dnum(k) * 864e5).toLocaleDateString('ru-RU', { timeZone: 'UTC', ...o });
const cap = s => s[0].toUpperCase() + s.slice(1);
let T = today(), D = T, month = T.slice(0, 7), pick = new Set(), editId = null, tt, syncT, wasUp = null;
// Окна лежат поверх страницы, поэтому сообщение переносим в открытое окно
const toast = m => { ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append($('toast')); void $('toast').offsetWidth; $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 3500); };
function commit() { S = merge(S, stored()); if (!save('vtempe', JSON.stringify(S))) toast('Браузер не даёт сохранить данные. Открой сайт не в приватном окне.'); render(); clearTimeout(syncT); syncT = setTimeout(sync, 1500); }

// Синхронизация с ботом. Без сети просто ждём следующего раза
let busy = false, again = false;
const post = (k, state) => ask({ k, state });
async function ask(q) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try { return await (await fetch(CONFIG.api, { method: 'POST', body: JSON.stringify(q), signal: c.signal })).json(); } finally { clearTimeout(t); }
}
async function sync() {
  if (!key || !CONFIG.api) return; if (busy) { again = true; return; } busy = true;
  try {
    const r = await post(key, S), before = JSON.stringify(S);
    if (r.err === 'nokey') { key = null; acc = {}; save('vtempe-key', null); toast('Аккаунт удалён или ссылка устарела. Данные на устройстве на месте.'); }
    else if (r.state) {
      S = merge(S, r.state); acc = { login: r.login, tg: r.tg }; save('vtempe-acc', JSON.stringify(acc));
      for (const o of olds()) {
        const q = await post(o.k, o.s); if (!q.state && q.err !== 'nokey') continue;
        // Прежняя ссылка удалена командой /delete, а новая ещё пустая: это тот же человек
        if (q.err === 'nokey') { if (!S.set.start) { S = merge(S, o.s); again = true; } else save('vtempe-backup', JSON.stringify(o.s)); }
        save('vtempe-old', JSON.stringify(olds().filter(x => x.k !== o.k)));
      }
      if (S.set.start && $('d-first').open) $('d-first').close();
      if (JSON.stringify(S) !== before) { save('vtempe', JSON.stringify(S)); render(); }
    }
  } catch (e) {} finally { busy = false; if (again) { again = false; clearTimeout(syncT); syncT = setTimeout(sync, 300); } }
}

// Лента ритма: столбик на каждый из последних 28 дней, высота это доля дел, линия это порог темпа
const DAYS = 28; let ribbon = '';
function drawRibbon() {
  const a = dnum(T) - DAYS + 1, st = S.set.start || T;
  const L = Array.from({ length: DAYS }, (_, i) => { const k = dstr(a + i), q = score(S, k), off = k < st, h = q.n && !off ? q.done / q.n : 0;
    return [off ? 'off' : isSick(S, k) ? 'sick' : q.ok ? 'ok' : isFrozen(S, k) ? 'ice' : '', Math.max(isSick(S, k) || isFrozen(S, k) ? .3 : .05, h)]; });
  if (ribbon !== T + st) { ribbon = T + st; $('ribbon').innerHTML = L.map((_, i) => `<i style="--i:${i}"><b></b></i>`).join('') + `<u style="bottom:${GOAL * 100}%"></u>`; void $('ribbon').offsetWidth; }
  [...$('ribbon').children].slice(0, DAYS).forEach((e, i) => { e.className = L[i][0] + (i === DAYS - 1 ? ' now' : ''); e.firstChild.style.height = L[i][1] * 100 + '%'; });
}
// День засчитан или серия вернулась: по ленте проходит волна
const beat = () => { if (!calm) [...$('ribbon').children].slice(0, DAYS).forEach((e, i) => e.animate([{ transform: 'none' }, { transform: 'translateY(-10px)' }, { transform: 'none' }], { duration: 420, delay: i * 22, easing: 'ease-in-out' })); };
// Число серии набегает при открытии
let cnt;
function countUp(el, to) {
  cancelAnimationFrame(cnt); if (calm || to < 2 || document.hidden) { el.textContent = to; return; }
  const t0 = performance.now(), f = n => { const t = Math.min(1, Math.max(0, (n - t0) / 900)); el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3))); if (t < 1) cnt = requestAnimationFrame(f); }; el.textContent = 0; cnt = requestAnimationFrame(f);
}
const days = n => plural(n, 'день', 'дня', 'дней'), weeks = n => plural(n, 'неделя', 'недели', 'недель');
// Круг серии: 24 деления это часы текущих суток серии, у недельной привычки деления это разы за неделю
const minute = () => Math.floor(Date.now() / 6e4);
const ring = (n, all, on, unit, live) => `<div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<circle cx="60" cy="60" r="53" pathLength="${all * 10}" stroke-dasharray="${all > 12 ? 7 : 9} ${all * 10}" transform="rotate(${i / all * 360 - 90} 60 60)" class="${i < on ? 'on' : live && i === on ? 'cur' : ''}" style="--i:${i}"/>`).join('')}</svg><p><b class="${n > 999 ? 'xs' : n > 99 ? 'sm' : ''}">${n}</b>${unit}</p></div>`;
// Момент по Москве из даты и времени и обратно
const toMs = (k, t) => dnum(k) * 864e5 + (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : 0) * 6e4 - 3 * 36e5, msTime = ms => new Date(ms + 3 * 36e5).toISOString().slice(11, 16);
const since = (k, t) => k ? 'с ' + fmt(k, { day: 'numeric', month: 'long', ...(k.slice(0, 4) === T.slice(0, 4) ? {} : { year: 'numeric' }) }).replace(' г.', '') + (t ? ', ' + t : '') : 'ещё не началась';
// Указанное время действует, пока серия начинается с той же даты
const timeOf = (from, own, t) => from && from === own && t && t !== '00:00' ? t : '';
let tilesWas = '', minWas = -1;
function drawRuns(te = tempo(S, T), he = health(S, T)) {
  minWas = minute(); const now = Date.now(), rec = (n, u) => n ? `Рекорд: ${n} ${u}` : 'Всё впереди', L = habitsOn(S, T), hours = ms => Math.floor(Math.max(0, now - ms) / 36e5) % 24;
  const card = (cls, ses, name, circle, a, b) => `<button class="ses ${cls}" ${ses ? `data-ses="${esc(ses)}"` : 'disabled'}><span class="nm">${esc(name)}</span>${circle}<span class="tx"><strong>${a}</strong><span>${b}</span>${ses ? '<u>Изменить</u>' : ''}</span></button>`;
  const clock = (cls, ses, name, n, from, t, tail) => { const ms = from ? toMs(from, t) : toMs(T), H = hours(ms); return card(cls, ses, name, ring(!n && from && t ? H : n, 24, H, !n && from && t ? plural(H, 'час', 'часа', 'часов') : days(n), 1), `${H}/24 ч ${Math.floor(Math.max(0, now - ms) / 6e4) % 60} мин`, cap(since(from, t)) + '<br>' + tail); };
  const hf = dstr(dnum(T) - he.run + 1), hn = healthNow(S, T, now);
  let h = clock('s-tempo', '*tempo', 'В темпе', te.run, te.from, timeOf(te.from, S.set.since, S.set.sinceT), rec(te.best, days(te.best)))
    + (he.sick ? clock('s-ill', '', 'Болею', he.sick, dstr(dnum(T) - he.sick + 1), '', 'Серии на паузе') : clock('s-ok', '*health', 'Без болезни', hn.days, hf, timeOf(hf, S.set.healthy, S.set.healthyT), rec(hn.best, days(hn.best))));
  const own = seriesOf(S);
  for (const x of own) { const n = Math.max(0, Math.floor((now - x.t) / 864e5)), b = Math.max(n, Math.floor((x.best || 0) / 864e5)); h += clock('s-own', x.id, x.name, n, mskDay(x.t), msTime(x.t), rec(b, days(b))); }
  h += `<button class="ses s-add${own.length % 2 ? '' : ' full'}" data-ses="*new"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span class="nm">Добавить серию</span></button>`;
  for (const x of L.filter(x => x.per < 7)) { const r = habitRun(S, x.id, T), w = weekCount(S, T, x.id);
    h += card('s-week', x.id, x.name, ring(r.run, x.per, w, weeks(r.run)), `${w} из ${x.per} на этой неделе`, `${wdText(x) ? wdText(x) + '<br>' : ''}${cap(since(r.from, timeOf(r.from, x.since, x.sinceT)))}<br>${r.total ? `${r.best ? rec(r.best, weeks(r.best)) + ', в' : 'В'}сего ${r.total} ${plural(r.total, 'раз', 'раза', 'раз')}` : 'Всё впереди'}`); }
  const rows = L.filter(x => x.per === 7).map(x => { const r = habitRun(S, x.id, T);
    const dots = Array.from({ length: 7 }, (_, i) => { const k = dstr(dnum(T) - 6 + i); return `<i class="${k < x.from ? 'no' : isSick(S, k) ? 'sick' : isDone(S, k, x.id) ? 'on' : isFrozen(S, k) ? 'ice' : ''}"></i>`; }).join('');
    return `<button class="hr" data-ses="${esc(x.id)}"><span><b>${esc(x.name)}</b><small>${r.run ? cap(since(r.from, timeOf(r.from, x.since, x.sinceT))) : rec(r.best, days(r.best))}</small></span><span class="tr" aria-hidden="true">${dots}</span><span class="hn"><b>${r.run}</b> ${days(r.run)}</span></button>`; }).join('');
  if (tilesWas !== h + rows) { const f = document.activeElement?.dataset?.ses; $('runs').classList.toggle('first', !tilesWas); tilesWas = h + rows; $('tiles').innerHTML = h; $('hruns').innerHTML = rows; if (f) [...$('runs').querySelectorAll('[data-ses]')].find(e => e.dataset.ses === f)?.focus({ preventScroll: true }); }
  $('runs').hidden = !S.set.start;
}
// Начало серии можно поправить, записанные дни при этом не меняются
let ses = null;
$('runs').onclick = e => { const b = e.target.closest('[data-ses]'); if (!b) return; roll(); ses = b.dataset.ses; const h = S.habits[ses], mine = ses === '*new' || h?.kind === 'ser', now = Date.now();
  let name, own = '', from, t = '';
  if (mine) { name = h ? h.name : 'Новая серия'; from = mskDay(h ? h.t : now); t = msTime(h ? h.t : now); }
  else if (ses === '*tempo') { name = 'В темпе'; own = S.set.start; from = tempo(S, T).from || S.set.since; t = timeOf(from, S.set.since, S.set.sinceT); }
  else if (ses === '*health') { name = 'Без болезни'; from = dstr(dnum(T) - health(S, T).run + 1); t = timeOf(from, S.set.healthy, S.set.healthyT); }
  else { name = h.name; own = h.from; from = habitRun(S, ses, T).from || h.since; t = timeOf(from, h.since, h.sinceT); }
  $('ses').textContent = name; $('sesw').hidden = !mine; $('i-sn').required = mine; $('i-sn').value = h && mine ? h.name : ''; $('b-re').hidden = $('b-del').hidden = !(mine && h);
  $('sesp').textContent = mine ? 'Счётчик идёт сам, отмечать ничего не нужно. Если серия прервалась, нажми «Начать заново».' : 'Если серия началась раньше, чем появился сайт, поставь настоящую дату и время.';
  $('i-ses').max = T; $('i-ses').value = from || T; $('i-set').value = t || '00:00';
  $('sesn').textContent = 'Время московское. ' + (mine ? '' : own ? `Дни на сайте записаны с ${fmt(own, { day: 'numeric', month: 'long' })}, они не меняются: если там есть пропуск, серия считается после него.` : 'Если на сайте была отмечена болезнь, дни считаются после неё.'); $('d-ses').showModal(); };
$('f-ses').onsubmit = e => { e.preventDefault(); roll(); const v = $('i-ses').value, tm = $('i-set').value.slice(0, 5), u = Date.now(), name = $('i-sn').value.trim(); if (!v || v < '1900-01-01' || toMs(v, tm) > u) return toast('Это время ещё не наступило. Выбери более раннее.');
  if (ses === '*new' || S.habits[ses]?.kind === 'ser') { if (!name) return toast('Напиши название серии.');
    if (ses === '*new') S.habits['r' + u.toString(36)] = { name, kind: 'ser', t: toMs(v, tm), made: u, best: 0, note: '', per: 7, order: 0, from: SER, u }; else S.habits[ses] = { ...S.habits[ses], name, t: toMs(v, tm), u }; }
  else if (ses === '*tempo') S.set = { ...S.set, since: v, sinceT: tm, u }; else if (ses === '*health') S.set = { ...S.set, healthy: v, healthyT: tm, u }; else S.habits[ses] = { ...S.habits[ses], since: v, sinceT: tm, u };
  $('d-ses').close(); commit(); toast(ses === '*new' ? 'Серия пошла.' : 'Начало серии сохранено.'); };
$('b-re').onclick = () => { const h = S.habits[ses], u = Date.now(); if (!confirm(`Начать «${h.name}» заново с этой минуты? Рекорд сохранится.`)) return; S.habits[ses] = { ...h, best: Math.max(h.best || 0, u - h.t), t: u, u }; $('d-ses').close(); commit(); toast('Начинаем заново. Рекорд на месте.'); };
$('b-del').onclick = () => { const h = S.habits[ses]; if (!confirm(`Удалить серию «${h.name}»?`)) return; S.habits[ses] = { ...h, del: true, u: Date.now() }; $('d-ses').close(); commit(); toast('Серия удалена.'); };

// Блок «Сейчас / Дальше»: одно дело, которое пора сделать
function drawNext() {
  const el = $('next'), A = D === T && S.set.start && !isSick(S, T) ? agenda(S, T, Date.now()) : null, x = A && (A.now || A.next), free = A && !A.list.some(x => !x.task) && habitsOn(S, T).some(h => suggest(h).length); let h = '';
  if (x) { const late = x === A.now && A.next ? `<small>Потом: ${esc(A.next.name)} в ${msTime(A.next.t)}</small>` : ''; h = `<p><span>${x === A.now ? 'Сейчас' : 'Дальше'}, ${mskDay(x.t) === T ? '' : 'с прошлых дней, '}${msTime(x.t)}</span><b>${esc(x.name)}</b>${late}</p><div><button class="go" data-n="done">Сделано</button><button data-n="how">${x.task ? 'Изменить' : 'Как делать'}</button></div>`; }
  else if (free) h = '<p><b>Разложить дела по часам?</b><small>Скажи, когда встаёшь и ложишься, а время посчитается само.</small></p><div><button class="go" data-n="plan">Составить распорядок</button></div>';
  el.hidden = !h; if (el.dataset.v !== h) { el.dataset.v = h; el.innerHTML = h; }
  el.onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; if (b.dataset.n === 'plan') return openPlan(); if (b.dataset.n === 'how') return x.task ? taskForm(x.id) : openHow(x.id);
    roll(); if (T !== D || (!x.task && isDone(S, T, x.id))) return render(); x.task ? putTask(x.id, { done: Date.now() }) : mark(S, T, x.id, true); navigator.vibrate?.(12); commit(); };
}
// Когда и как делать привычку
let how = null;
function openHow(id) {
  how = id; const h = S.habits[id]; if (!h) return; const g = guideOf(h), at = atOf(h), tip = suggest(h, S.set.wake, S.set.bed);
  $('hwt').textContent = h.name;
  $('hw').innerHTML = `<dl><dt>Когда</dt><dd>${at.length ? at.join(', ') : tip.length ? 'Время не выбрано. Советую ' + tip.join(', ') : 'Время не выбрано'}</dd><dt>Как часто</dt><dd>${freqText(h)}</dd>${h.note ? `<dt>Заметка</dt><dd>${esc(h.note)}</dd>` : ''}</dl>`
    + (g.how.length ? `<h3>Как делать</h3><ol>${g.how.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '<p>Запиши шаги для себя: нажми «Изменить» и заполни поле «Как делать».</p>') + (g.min ? `<p class="min"><b>Если нет сил</b>${esc(g.min)}</p>` : '') + (g.care ? `<p class="care"><b>Важно</b>${esc(g.care)}</p>` : '');
  $('b-hdone').hidden = D !== T || !habitsOn(S, T).some(x => x.id === id); $('b-hdone').textContent = isDone(S, T, id) ? 'Снять отметку' : 'Сделано'; $('b-htime').hidden = at.length || !tip.length; $('b-htime').textContent = 'Напоминать в ' + tip.join(', '); $('d-how').showModal(); $('d-how').scrollTop = 0;
}
$('b-hdone').onclick = () => { roll(); mark(S, T, how, !isDone(S, T, how)); $('d-how').close(); commit(); };
const setTimes = (id, at) => { const h = S.habits[id]; editHabit(S, T, id, { per: h.per, at, wd: at.length && h.per < 7 && !(h.wd && h.wd.length) ? PER_DAYS[h.per] : h.wd || [] }); if (at.length && S.set.off) S.set = { ...S.set, off: false, u: Date.now() }; };
const tgNote = () => CONFIG.bot && acc.tg ? 'В это время бот напомнит в Telegram.' : 'Чтобы приходили напоминания, подключи бота в настройках.';
$('b-htime').onclick = () => { setTimes(how, suggest(S.habits[how], S.set.wake, S.set.bed)); $('d-how').close(); commit(); toast('Время поставлено. ' + tgNote()); };
$('b-hedit').onclick = () => { const id = how; $('d-how').close(); $('b-list').onclick(); editForm(id); $('ht').scrollIntoView({ block: 'start' }); };
// Распорядок: время всех привычек на одном экране. own: человек поправил сам, такое не пересчитываем
let plan = [];
function drawPlan() {
  $('pl').innerHTML = plan.map((p, i) => `<div><label for="pt${i}">${esc(p.h.name)}<small>${p.at.length > 1 ? p.at.join(', ') : ''}${p.h.per < 7 && p.at.length ? dayNames(p.h.wd && p.h.wd.length ? p.h.wd : PER_DAYS[p.h.per]) : ''}</small></label>${p.at.length > 1 ? `<button type="button" id="pt${i}" data-c="${i}">Убрать</button>` : `<input type="time" id="pt${i}" data-i="${i}" value="${p.at[0] || ''}">`}</div>`).join('');
}
const openPlan = () => { roll(); $('i-wake').value = S.set.wake || WAKE; $('i-bed').value = S.set.bed || BED; plan = planned(S, T).map(h => { const at = atOf(h); return { h, own: at.length > 0, at: at.length ? at : suggest(h, S.set.wake, S.set.bed) }; }); drawPlan(); $('pln').textContent = 'Время московское. ' + tgNote(); $('d-plan').showModal(); };
$('b-plan').onclick = openPlan;
$('i-wake').onchange = $('i-bed').onchange = () => { const w = $('i-wake').value, b = $('i-bed').value; if (!w || !b) return; plan.forEach(p => { if (!p.own) p.at = suggest(p.h, w.slice(0, 5), b.slice(0, 5)); }); drawPlan(); };
$('pl').onchange = e => { const i = e.target.dataset.i; if (i === undefined) return; plan[i].own = true; plan[i].at = e.target.value ? [e.target.value.slice(0, 5)] : []; };
$('pl').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; plan[b.dataset.c].own = true; plan[b.dataset.c].at = []; drawPlan(); };
$('f-plan').onsubmit = e => { e.preventDefault(); roll(); S.set = { ...S.set, wake: $('i-wake').value.slice(0, 5), bed: $('i-bed').value.slice(0, 5), u: Date.now() }; plan.forEach(p => { const h = S.habits[p.h.id]; if (h && !(h.to && h.to <= T) && atOf(h).join() !== p.at.join()) setTimes(p.h.id, p.at); }); $('d-plan').close(); commit(); toast('Распорядок сохранён.'); };

// Разовые задачи: общие с ботом, он и напоминает
let task = null;
const when = t => { const k = mskDay(t), d = dnum(k) - dnum(T); return (d === 0 ? 'сегодня' : d === 1 ? 'завтра' : d === -1 ? 'вчера' : fmt(k, { day: 'numeric', month: 'long' })) + ' в ' + msTime(t); };
function drawTasks() {
  $('tk').hidden = !S.set.start || D < T; const now = Date.now(), L = tasksOf(S).filter(a => !a.done || mskDay(a.done) === T).sort((a, b) => !!a.done - !!b.done || a.t - b.t);
  const h = L.map(a => `<div class="task${a.done ? ' done' : a.t < now ? ' late' : ''}"><button class="o" data-td="${esc(a.id)}" aria-pressed="${!!a.done}" aria-label="${a.done ? 'Снять отметку' : 'Сделано'}: ${esc(a.x)}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button><button class="tt" data-te="${esc(a.id)}"><b>${esc(a.x)}</b><small>${a.done ? 'Сделано' : a.t < now ? 'Срок прошёл: ' + when(a.t) : cap(when(a.t))}</small></button></div>`).join('');
  if ($('tl').dataset.v !== h) { const f = document.activeElement?.dataset?.td; $('tl').dataset.v = h; $('tl').innerHTML = h; if (f) [...$('tl').querySelectorAll('[data-td]')].find(e => e.dataset.td === f)?.focus({ preventScroll: true }); }
}
const putTask = (id, d) => { const a = S.tasks[id] || {}; S.tasks[id] = { ...a, ...d, u: Math.max(Date.now(), (a.u || 0) + 1) }; };
// За сколько минут напомнить: в срок бот пишет всегда
let lds = [], quiet = false;
const LDS = [[5, '5 минут'], [10, '10 минут'], [30, '30 минут'], [60, '1 час'], [1440, '1 день']], ldName = l => (LDS.find(x => x[0] === l) || [])[1] || (l % 1440 ? l % 60 ? l + ' мин' : l / 60 + ' ч' : l / 1440 + ' дн');
function drawLeads() {
  const all = [...LDS.map(x => x[0]), ...lds.filter(l => !LDS.some(x => x[0] === l))];
  $('lds').innerHTML = '<p>Напомнить в срок и ещё за:</p>' + all.map(l => `<button type="button" data-l="${l}" aria-pressed="${!quiet && lds.includes(l)}">${ldName(l)}</button>`).join('') + `<button type="button" data-l="0" aria-pressed="${quiet}">Не напоминать</button>`;
  $('tkn').textContent = 'Время московское. ' + (CONFIG.bot && acc.tg ? '' : 'Чтобы приходили напоминания, подключи бота в настройках.');
}
$('lds').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; const l = +b.dataset.l; if (!l) quiet = !quiet; else if (quiet) { quiet = false; lds = [l]; } else lds = lds.includes(l) ? lds.filter(x => x !== l) : [...lds, l].sort((a, b) => b - a).slice(0, 4); drawLeads(); };
const taskForm = id => { task = id; const a = id ? S.tasks[id] : null, t = a ? a.t : Math.ceil((Date.now() + 15 * 6e4) / 9e5) * 9e5; $('tkt').textContent = a ? 'Задача' : 'Новая задача'; $('i-tx').value = a ? a.x : ''; $('i-td').value = mskDay(t); $('i-tt').value = msTime(t); $('b-tdel').hidden = !a;
  quiet = !!a?.q; lds = Array.isArray(a?.r) ? [...a.r] : a?.w ? [] : [5]; drawLeads(); $('d-task').showModal(); };
$('b-task').onclick = () => taskForm(null);
$('tl').onclick = e => { const d = e.target.closest('[data-td]'), b = e.target.closest('[data-te]'); if (b) return taskForm(b.dataset.te); if (!d) return; const a = S.tasks[d.dataset.td]; putTask(d.dataset.td, { done: a.done ? 0 : Date.now() }); if (!a.done) navigator.vibrate?.(12); commit(); };
$('f-task').onsubmit = e => { e.preventDefault(); const x = $('i-tx').value.trim(), t = toMs($('i-td').value, $('i-tt').value.slice(0, 5)), old = task && S.tasks[task]; if (!x) return; if (!(t > Date.now()) && !(old && old.t === t)) return toast('Это время уже прошло. Выбери более позднее.');
  if (!old && tasksOf(S).filter(a => !a.done).length >= 50) return toast('Задач уже 50. Сначала закрой лишние.');
  putTask(task || 't' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), { x, t, r: lds, q: quiet ? 1 : 0, w: 0, ...(old && old.t === t ? {} : { done: 0 }) }); $('d-task').close(); commit(); toast(old ? 'Задача сохранена.' : 'Задача записана.'); };
$('b-tdel').onclick = () => { putTask(task, { del: true }); $('d-task').close(); commit(); toast('Задача удалена.'); };
// Итоги месяца под календарём
function drawMonth() {
  const m = monthStats(S, month, T), row = (n, l, w) => `<div><b>${n}</b><span>${l}</span>${w === undefined ? '' : `<i><u style="width:${w}%"></u></i>`}</div>`, pc = (a, b) => b ? Math.round(a / b * 100) : 0;
  $('ms').innerHTML = !S.set.start ? '' : '<h3>Итоги месяца</h3><div class="ms">' + row(`${m.ok} из ${m.days}`, 'дней в темпе', pc(m.ok, m.days)) + row(pc(m.done, m.all) + '%', `отметок: ${m.done} из ${m.all}`, pc(m.done, m.all)) + row(m.tasks, plural(m.tasks, 'задача сделана', 'задачи сделано', 'задач сделано')) + (m.sick ? row(m.sick, plural(m.sick, 'день болезни', 'дня болезни', 'дней болезни')) : '') + '</div>';
}

let shown = null;
function render() {
  const n = today(); if (n !== T) { if (D === T) { D = n; month = n.slice(0, 7); } T = n; } if (D > T) D = T; // наступил новый день
  const sc = score(S, D), te = tempo(S, T), he = health(S, T), sickD = isSick(S, D), L = planned(S, D);
  const hr = new Date(Date.now() + 3 * 36e5).getUTCHours(), hi = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер'; $('hello').textContent = S.set.name ? hi + ', ' + S.set.name : 'В темпе';
  if (shown === null) countUp($('run'), te.run); else if (shown !== te.run) { cancelAnimationFrame(cnt); $('run').textContent = te.run; } $('runl').textContent = plural(te.run, 'день', 'дня', 'дней') + ' в темпе';
  if (shown !== null && te.run > shown) { $('run').classList.remove('pop'); void $('run').offsetWidth; $('run').classList.add('pop'); } shown = te.run;
  $('hp').textContent = he.sick ? `Болею ${he.sick}-й день, серия в темпе ждёт` : `${healthNow(S, T, Date.now()).text} без болезни`;
  $('dt').textContent = D === T ? 'Сегодня, ' + fmt(D, { day: 'numeric', month: 'long' }) : cap(fmt(D, { weekday: 'long', day: 'numeric', month: 'long' }));
  $('b-now').hidden = D === T;
  const left = sc.need - sc.done;
  $('st').textContent = !L.length ? 'Добавь первую привычку, с неё начнётся серия.' : sickD ? 'День болезни. Отмечать ничего не обязательно, серия не сгорит.' : isFrozen(S, D) ? 'День заморожен, серия сохранена.' : D < T ? `День закрыт. Сделано ${sc.done} из ${sc.n}.` : !sc.n ? 'Недельные цели видно в списке. Для серии добавь хотя бы одну ежедневную привычку.' : sc.done === sc.n ? 'Всё сделано. Отличный день.' : sc.ok ? `День в темпе. Сделано ${sc.done} из ${sc.n}.` : `Сделано ${sc.done} из ${sc.n}. До темпа ещё ${left}, успей до 00:00 по Москве.`;
  // Полоска дня: метка стоит там, где день становится «в темпе»
  $('bar').hidden = !sc.n; if ($('segs').children.length !== sc.n) $('segs').innerHTML = '<i></i>'.repeat(sc.n);
  [...$('segs').children].forEach((e, i) => e.classList.toggle('on', i < sc.done)); $('goal').style.left = sc.n ? sc.need / sc.n * 100 + '%' : 0; $('bar').classList.toggle('done', sc.ok);
  $('b-add').hidden = D < T; drawRuns(te, he); drawTasks(); drawMonth(); drawNext();
  const foc = document.activeElement?.dataset?.h;
  const ids = L.map(h => [h.id, h.name, h.note, h.per, offDay(h, D) ? 'x' : partOf(h)].join()).join('|');
  if ($('list').dataset.ids !== ids) {
    $('list').dataset.ids = ids; const grp = h => offDay(h, D) ? 'x' : partOf(h), G = [...new Set(L.map(grp))];
    const row = h => { const i = L.indexOf(h); return `<div class="hw"><button class="h" style="--i:${i}" data-h="${esc(h.id)}"><span class="o"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span><b>${esc(h.name)}</b><small></small></span></button><button class="how" data-how="${esc(h.id)}" aria-label="Когда и как делать: ${esc(h.name)}">${iconOf(h.name) || INFO}<span>Как</span></button></div>`; };
    $('list').innerHTML = G.map(q => (G.length > 1 || q === 'x' ? `<h3 class="part">${q === 'x' ? 'Сегодня отдых' : DAYPARTS.find(x => x[0] === q)[1]}</h3>` : '') + `<div class="box${q === 'x' ? ' rest' : ''}">${L.filter(h => grp(h) === q).map(row).join('')}</div>`).join('');
  }
  [...$('list').querySelectorAll('.h')].forEach((e, i) => { const h = L[i]; e.setAttribute('aria-pressed', isDone(S, D, h.id)); e.disabled = D < T; const w = weekCount(S, D, h.id); e.querySelector('small').textContent = [h.note, D === T && atOf(h).length ? 'в ' + timesText(atOf(h)) : '', offDay(h, D) ? 'следующий раз: ' + nextDay(h, D).toLowerCase() : wdText(h), h.per < 7 ? `${w} из ${h.per} за неделю` : D === T && (e.r = habitRun(S, h.id, T).run) > 1 ? `${e.r} ${days(e.r)} подряд` : ''].filter(Boolean).join(', '); });
  if (foc) [...$('list').querySelectorAll('.h')].find(e => e.dataset.h === foc)?.focus({ preventScroll: true });
  $('b-sick').textContent = he.sick ? 'Выздоровел(а)' : 'Я болею'; $('b-sick').hidden = !S.set.start;
  // Заморозки
  const br = broken(S, T), fl = freezesLeft(S, T);
  $('ice').hidden = !br || !br.can;
  if (br && br.can) { $('icet').textContent = `Серия прервалась ${fmt(br.miss[br.miss.length - 1], { day: 'numeric', month: 'long' })}. Заморозка вернёт ${br.run} ${plural(br.run, 'день', 'дня', 'дней')}.`; $('b-ice').textContent = br.miss.length > 1 ? `Восстановить за ${br.miss.length} заморозки` : 'Восстановить за 1 заморозку'; }
  $('fl').innerHTML = Array.from({ length: FREEZES }, (_, i) => `<svg class="fz${i < fl ? '' : ' used'}" viewBox="0 0 24 24" aria-hidden="true"><use href="#snow"/></svg>`).join('') + `<span>Осталось заморозок в этом месяце: ${fl}&nbsp;из&nbsp;${FREEZES}</span>`;
  // Календарь
  const first = dnum(month + '-01'), pad = (new Date(first * 864e5).getUTCDay() + 6) % 7, [y, m] = month.split('-').map(Number), len = new Date(Date.UTC(y, m, 0)).getUTCDate();
  $('mt').textContent = cap(new Date(first * 864e5).toLocaleDateString('ru-RU', { month: 'long', timeZone: 'UTC' })) + ' ' + y;
  $('b-nm').disabled = month >= T.slice(0, 7); $('b-pm').disabled = month <= (S.set.start || T).slice(0, 7);
  const cell = (k, i, wd = '') => {
    const q = score(S, k), off = k > T || k < (S.set.start || T), s = !off && isSick(S, k);
    const c = off ? '' : s ? 'sick' : q.ok ? 'ok' : isFrozen(S, k) ? 'ice' : q.done ? 'half' : '', l = s ? 'болезнь' : q.ok ? 'в темпе' : isFrozen(S, k) ? 'заморозка' : `${q.done} из ${q.n}`;
    return `<button data-d="${k}" class="${c}${k === D ? ' sel' : ''}" style="--v:${q.n ? q.done / q.n * 100 : 0}%" ${off ? 'disabled' : ''} aria-label="${fmt(k, { day: 'numeric', month: 'long' })}, ${l}">${wd}${i}</button>`; };
  $('cal').innerHTML = '<span></span>'.repeat(pad) + Array.from({ length: len }, (_, i) => cell(dstr(first + i), i + 1)).join('');
  // Неделя
  const mon = dnum(T) - (new Date(dnum(T) * 864e5).getUTCDay() + 6) % 7, W = Array.from({ length: 7 }, (_, i) => dstr(mon + i)), good = W.filter(k => k <= T && counts(S, k)).length;
  $('week').innerHTML = W.map((k, i) => cell(k, +k.slice(8), `<small>${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][i]}</small>`)).join('');
  $('wk').textContent = `На этой неделе в темпе: ${good} ${days(good)}`; $('week').parentNode.hidden = !S.set.start;
  drawRibbon();
  if (wasUp === D + false && sc.ok && !sickD) { beat(); toast(D === T ? 'Готово, день в темпе.' : 'Этот день теперь в темпе.'); }
  wasUp = D + sc.ok;
}

$('list').onclick = e => { const w = e.target.closest('[data-how]'); if (w) return openHow(w.dataset.how); const b = e.target.closest('[data-h]'); if (!b) return; if (D !== today()) { roll(); return toast('День закрыт, он закончился в 00:00 по Москве.'); } const id = b.dataset.h, on = !isDone(S, D, id); mark(S, D, id, on); if (on) navigator.vibrate?.(12); commit(); };
$('week').onclick = $('cal').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; D = b.dataset.d; render(); $('dt').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); };
$('b-now').onclick = () => { D = T; month = T.slice(0, 7); render(); };
const shift = n => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); render(); };
$('b-pm').onclick = () => shift(-1); $('b-nm').onclick = () => shift(1);
$('b-sick').onclick = () => { roll(); const on = !health(S, T).sick; setSick(S, T, on); D = T; commit(); toast(on ? 'Поправляйся. Серия в темпе подождёт.' : 'С возвращением! Продолжаем серию.'); };
$('b-ice').onclick = () => { if (restore(S, today())) { commit(); beat(); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); toast('Серия снова с тобой.'); } };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());

// Первый запуск
$('pre').innerHTML = PRE.map(([id, n]) => `<button type="button" data-p="${id}" aria-pressed="false">${icon(id)}${n}</button>`).join('');
$('pre').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const id = b.dataset.p; pick.has(id) ? pick.delete(id) : pick.add(id); b.setAttribute('aria-pressed', pick.has(id)); $('b-go').disabled = !pick.size; };
$('d-first').oncancel = e => e.preventDefault();
$('f-first').onsubmit = () => { const u = Date.now(); T = today(); let i = 0; for (const [id, name, per] of PRE) if (pick.has(id)) S.habits[id] = { name, note: '', per: per || 7, order: i++, from: T, u }; S.set = { ...S.set, name: $('i-name').value.trim(), start: T, healthy: T, m: '08:30', e: '21:00', u }; D = T; commit(); };

// Список привычек
function drawList() {
  const L = habitsOn(S, T);
  $('hl').innerHTML = L.map(h => `<div><span>${esc(h.name)}</span><button data-e="${esc(h.id)}">Изменить</button><button data-r="${esc(h.id)}" aria-label="Убрать: ${esc(h.name)}">Убрать</button></div>`).join('') + Object.keys(S.habits).filter(id => S.habits[id].to === T).map(id => `<div class="gone"><span>${esc(S.habits[id].name)}</span><button data-b="${esc(id)}">Вернуть</button></div>`).join('') || '<p>Пока пусто.</p>';
  const have = new Set(L.map(h => h.name)), sug = PRE.filter(p => !have.has(p[1])); $('sugw').hidden = !sug.length;
  $('sug').innerHTML = sug.map(([id, n]) => `<button type="button" data-s="${id}" aria-label="Добавить: ${n}">${icon(id)}${n}</button>`).join('');
}
// Время напоминаний привычки: можно несколько в день и только в выбранные дни
let ats = [], wds = [];
const byDays = () => $('i-p').value === 'd';
function drawTimes() {
  $('ts').innerHTML = ats.map(t => `<button type="button" data-t="${t}" aria-label="Убрать время ${t}">${t}<span>×</span></button>`).join(''); $('ts').hidden = !ats.length;
  $('wds').innerHTML = DAYS_RU.map((n, i) => `<button type="button" data-w="${i + 1}" aria-pressed="${wds.includes(i + 1)}">${n}</button>`).join(''); $('wdb').hidden = !byDays();
  $('wdn').textContent = !wds.length ? 'Выбери дни.' : wds.length === 7 ? 'Все дни недели, это ежедневная привычка.' : `${wds.length} ${plural(wds.length, 'раз', 'раза', 'раз')} в неделю. В остальные дни отдых, серия не прервётся.`;
  $('tn').textContent = !(CONFIG.bot && acc.tg) ? 'Чтобы напоминания приходили, сначала подключи бота в настройках.' : ats.length ? 'Время московское. Если уже отмечено или ты болеешь, бот промолчит.' : 'Выбери время, и бот напишет.';
}
const addTime = () => { const t = $('i-t').value; if (/^\d\d:\d\d$/.test(t) && !ats.includes(t) && ats.length < 6) ats = [...ats, t].sort(); $('i-t').value = ''; drawTimes(); };
$('b-t').onclick = () => { if (!$('i-t').value) { $('i-t').focus(); return toast('Сначала выбери время.'); } addTime(); };
$('ts').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { ats = ats.filter(t => t !== b.dataset.t); drawTimes(); } };
$('wds').onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; const n = +b.dataset.w; wds = wds.includes(n) ? wds.filter(x => x !== n) : [...wds, n].sort(); drawTimes(); };
$('i-p').onchange = () => { if (byDays() && !wds.length) wds = [1, 3, 5]; drawTimes(); };
function editForm(id) { editId = id; const h = id ? S.habits[id] : { name: '', note: '', per: 7 }; $('ht').textContent = id ? 'Изменить привычку' : 'Своя привычка'; $('i-h').value = h.name; $('i-n').value = h.note; $('i-w').value = h.part || ''; $('i-how').value = h.how || ''; $('i-how').placeholder = guideOf(h).how.length && !h.how ? 'Сейчас готовая подсказка. Напиши свои шаги, если хочешь' : 'Например: постелить коврик'; $('i-p').value = wdText(h) ? 'd' : h.per; ats = [...(h.at || [])]; wds = [...(h.wd || [])]; $('i-t').value = ''; drawTimes(); $('b-hs').textContent = id ? 'Сохранить' : 'Добавить'; }
$('b-list').onclick = () => { drawList(); editForm(null); $('d-list').showModal(); };
$('b-add').onclick = () => { $('b-list').onclick(); $('sugw').scrollIntoView({ block: 'start' }); };
const addHabit = d => { const u = Date.now(); S.habits['h' + u.toString(36)] = { ...d, u, order: Math.max(-1, ...Object.values(S.habits).map(h => h.order)) + 1, from: T }; if (!S.set.start) S.set = { m: '08:30', e: '21:00', ...S.set, start: T, healthy: T, u }; };
const back = id => { const { to, ...h } = S.habits[id]; S.habits[id] = { ...h, u: Date.now() }; };
$('sug').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; roll(); const [, name, per] = PRE.find(p => p[0] === b.dataset.s), old = Object.keys(S.habits).find(i => S.habits[i].to === T && S.habits[i].name === name);
  old ? back(old) : addHabit({ name, note: '', per: per || 7 }); commit(); drawList(); toast(`«${name}» теперь в списке.`); };
$('hl').onclick = e => { const a = e.target.closest('[data-e]'), r = e.target.closest('[data-r]'), k = e.target.closest('[data-b]');
  if (k) { roll(); if (S.habits[k.dataset.b].to === T) back(k.dataset.b); commit(); drawList(); }
  if (a) { editForm(a.dataset.e); $('i-h').focus(); }
  if (r) { roll(); const h = S.habits[r.dataset.r]; S.habits[r.dataset.r] = { ...h, to: T, u: Date.now() }; editForm(null); commit(); drawList(); toast(`«${h.name}» убрана. Сегодня её ещё можно вернуть.`); } };
$('f-h').onsubmit = e => { e.preventDefault(); roll(); const name = $('i-h').value.trim(); if (!name) return; if (byDays() && !wds.length) return toast('Выбери хотя бы один день недели.'); if ($('i-t').value) addTime(); const on = byDays() && wds.length < 7; const d = { name, note: $('i-n').value.trim(), per: byDays() ? wds.length : +$('i-p').value, at: ats, wd: on ? wds : [], part: $('i-w').value, how: $('i-how').value.trim() };
  if (ats.length && S.set.off) S.set = { ...S.set, off: false, u: Date.now() };
  if (editId) editHabit(S, T, editId, d); else addHabit(d);
  commit(); drawList(); editForm(null); };

// Настройки
const times = '<option value="">Не напоминать</option>' + Array.from({ length: 37 }, (_, i) => { const t = String(5 + (i >> 1)).padStart(2, '0') + (i % 2 ? ':30' : ':00'); return `<option>${t}</option>`; }).join('');
$('s-m').innerHTML = $('s-e').innerHTML = times;
$('b-set').onclick = () => { $('s-name').value = S.set.name || ''; $('s-h').value = S.set.healthy || T; $('s-h').max = T; $('s-m').value = S.set.m || ''; $('s-e').value = S.set.e || ''; for (const [i, v] of [['s-m', S.set.m], ['s-e', S.set.e]]) if (v && $(i).value !== v) { $(i).add(new Option(v, v)); $(i).value = v; }
  const on = CONFIG.api && CONFIG.bot; $('tga').hidden = !on; $('tga').href = 'https://t.me/' + CONFIG.bot + (key ? '?start=' + key : ''); $('tgt').hidden = !(on && acc.tg); drawAcc(); backup(); const c = copies()[0]; $('cpy').textContent = c ? `Копия сохраняется сама каждые 12 часов. Последняя: ${new Date(c.t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.` : '';
  $('tgp').textContent = !on ? 'Бот пока не подключён.' : acc.tg ? 'Бот подключён. Выбери, когда напоминать.' : key ? 'Открой бота и нажми «Старт», тогда он сможет напоминать.' : 'Открой бота и нажми «Старт». Он пришлёт личную ссылку, она свяжет сайт с Telegram.'; $('d-set').showModal(); };
$('b-ss').onclick = () => { const h = $('s-h').value; S.set = { ...S.set, name: $('s-name').value.trim(), healthy: h && h <= T ? h : S.set.healthy, m: $('s-m').value, e: $('s-e').value, off: false, u: Date.now() }; $('d-set').close(); commit(); };

// Аккаунт: имя и пароль дают ключ к своим данным, дальше всё как с личной ссылкой
function drawAcc() { $('acc').hidden = !CONFIG.api; $('b-in').textContent = acc.login ? 'Сменить имя или пароль' : key ? 'Задать имя и пароль' : 'Войти или создать аккаунт'; $('b-out').hidden = !key; $('act2').textContent = acc.login ? `Имя для входа: ${acc.login}` : key ? 'Придумай имя и пароль, чтобы войти на другом телефоне или компьютере.' : 'Сейчас данные только на этом устройстве. С аккаунтом они будут и на телефоне, и на компьютере.'; }
document.querySelectorAll('[data-acc]').forEach(b => { b.onclick = () => { $('a-n').value = S.set.name || ''; $('a-p').value = ''; $('acm').textContent = ''; $('act').textContent = key ? 'Имя и пароль' : 'Вход'; document.querySelector('#f-acc [value=login]').hidden = !!key; document.querySelector('#f-acc [value=reg]').textContent = key ? 'Сохранить' : 'Создать аккаунт'; $('d-acc').showModal(); }; });
document.querySelector('#d-first [data-acc]').hidden = !CONFIG.api;
const ERR = { name: 'В имени можно буквы, цифры и пробел, от 2 знаков.', pass: 'Пароль нужен от 6 знаков.', wrong: 'Имя или пароль не подходят.', wait: 'Слишком много попыток. Подожди немного и попробуй снова.', taken: 'Это имя уже занято. Добавь к нему что-нибудь, например год.', full: 'Мест больше нет.' };
$('f-acc').onsubmit = async e => {
  e.preventDefault(); const op = key ? 'reg' : e.submitter?.value || 'login', bs = $('f-acc').querySelectorAll('button'); bs.forEach(b => b.disabled = true); $('acm').textContent = 'Секунду…';
  let r = {}; try { r = await ask({ op, n: $('a-n').value, p: $('a-p').value, k: key || undefined }); } catch (x) {} bs.forEach(b => b.disabled = false);
  if (!r.k) { $('acm').textContent = ERR[r.err] || 'Не получилось. Проверь интернет и попробуй ещё раз.'; return; }
  if (op === 'login' && S.set.start && !confirm(`На этом устройстве уже есть отметки${S.set.name ? ' (' + S.set.name + ')' : ''}. Они твои? Нажми «ОК», чтобы добавить их в свой аккаунт.`)) { save('vtempe-backup', JSON.stringify(S)); S = emptyState(); save('vtempe', null); save('vtempe-copy', null); }
  key = r.k; save('vtempe-key', key); $('d-acc').close(); if ($('d-set').open) $('d-set').close(); render(); toast(op === 'reg' ? 'Готово. Запомни имя и пароль.' : 'Вход выполнен.'); await sync(); if (!S.set.start && !$('d-first').open) $('d-first').showModal(); };
$('b-out').onclick = async () => {
  if (!acc.login && !confirm('Имя и пароль не заданы. Вернуться можно будет только по личной ссылке из бота. Выйти?')) return;
  $('b-out').disabled = true; let r = {}; try { r = await post(key, S); } catch (x) {} $('b-out').disabled = false;
  if (!r.state) return toast('Выйти пока нельзя: последние отметки не отправлены. Проверь интернет.');
  S = emptyState(); ['vtempe', 'vtempe-copy', 'vtempe-acc', 'vtempe-key'].forEach(k => save(k, null)); location.reload(); };
$('b-exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'v-tempe-' + T + '.json'; a.click(); };
$('b-imp').onclick = () => $('s-file').click();
$('s-file').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.habits || !j.days) throw 0; S = merge(S, j); $('d-set').close(); $('d-first').open && $('d-first').close(); commit(); toast('Копия загружена.'); } catch (x) { toast('Это не похоже на копию «В темпе».'); } e.target.value = ''; };

function roll() { if (today() !== T) render(); }
setInterval(() => { roll(); backup(); if (minute() !== minWas) { drawRuns(); drawTasks(); drawNext(); const he = healthNow(S, T, Date.now()); if (!he.sick) $('hp').textContent = he.text + ' без болезни'; } }, 5000);
setInterval(() => { if (!document.hidden) sync(); }, 60000); // открытый сайт сам подтягивает отметки с другого устройства
addEventListener('online', sync);
// Сайт открыт в двух вкладках или личную ссылку вставили в уже открытую
addEventListener('storage', e => { if (e.key === 'vtempe' && e.newValue) { S = merge(S, stored()); render(); } if (e.key === 'vtempe-key') location.reload(); });
addEventListener('hashchange', () => { if (/^#k=k[0-9a-f]{32}$/.test(location.hash)) location.reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { roll(); sync(); } });
render();
(async () => { await sync(); if (!S.set.start) $('d-first').showModal(); })();
if ('serviceWorker' in navigator && location.hostname.endsWith('github.io')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
