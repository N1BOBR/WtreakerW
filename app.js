{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PRE = [['wake', 'Встать вовремя'], ['sleep', 'Лечь вовремя'], ['move', 'Зарядка'], ['back', 'Упражнения на осанку'], ['mat', 'Массажный коврик'], ['cold', 'Холодный душ'], ['vit', 'Витамины'], ['bed', 'Заправить кровать'], ['walk', 'Прогулка'], ['water', 'Пить воду'], ['read', 'Почитать'], ['gym', 'Зал', 3]];
// Тонкие значки для готовых привычек
const ICO = {
  wake: 'M12 21a8 8 0 100-16 8 8 0 000 16zM12 9v4l2.5 2M4 4.500L6.5 3M20 4.500L17.5 3', sleep: 'M20 14.500A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.500z', move: 'M12 6.500a2 2 0 100-4 2 2 0 000 4zM4 7l8 3.500L20 7M12 10.500V15M12 15l-4 6.500M12 15l4 6.5',
  back: 'M10 6a2 2 0 100-4 2 2 0 000 4zM10 8.500c3 2 3 5 1 7.500h6v5.500M11 16H5', mat: 'M3 8h18v9H3zM7 11.200v.1M12 11.200v.1M17 11.200v.1M7 14v.1M12 14v.1M17 14v.1', cold: 'M5 21V7a4 4 0 018 0M9 10a4 4 0 018 0zM10 14v1.500M13 14v3M16 14v1.500M10 19v1.500M16 19v1.5',
  vit: 'M4.5 13.500l9-9a4.2 4.2 0 016 6l-9 9a4.2 4.2 0 01-6-6zM9 9l6 6', bed: 'M3 19V6M3 16h18M21 19v-5a3 3 0 00-3-3h-7v5M7 12.500a1.5 1.5 0 100-3 1.5 1.5 0 000 3z', walk: 'M13 5.500a1.7 1.7 0 100-3.4 1.7 1.7 0 000 3.400zM12.5 8l-1.5 6 3.5 3 1 4.500M11 14l-1.5 4L7 21.500M12.5 8L8.5 10v3.500M12.5 8l2.5 3.5 3 1',
  water: 'M6 3h12l-1.5 18h-9zM6.7 11c2-1.5 3.5 1.5 5.3 0s3.3 1.5 5.3 0', read: 'M12 6.500C10 5 7 4.5 3.5 4.500v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14c-3.5 0-6.5.5-8.5 2zM12 6.500v14', gym: 'M7.5 12h9M4.5 8v8M7.5 6v12M16.5 6v12M19.5 8v8M2 10.500v3M22 10.500v3' };
const icon = id => ICO[id] ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[id]}"/></svg>` : '', iconOf = name => icon((PRE.find(p => p[1] === name) || [])[0]);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Хранение на устройстве
const load = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e) { return false; } };
let S = emptyState();
const stored = () => { try { return merge(emptyState(), JSON.parse(load('vtempe') || '{}')); } catch (e) { return emptyState(); } };
S = stored();
// Личная ссылка из бота: #k=ключ
const hk = /^#k=(k[0-9a-f]{32})$/.exec(location.hash);
const olds = () => { try { return JSON.parse(load('vtempe-old') || '[]'); } catch (e) { return []; } };
if (hk) {
  const was = load('vtempe-key');
  // Другая ссылка: данные не смешиваем, прежние откладываем и отправим по прежней ссылке
  if (was && was !== hk[1]) { save('vtempe-old', JSON.stringify([...olds(), { k: was, s: S }])); S = emptyState(); save('vtempe', null); }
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
let tilesWas = '';
function drawRuns(te, he) {
  const tile = (cls, name, n, unit, sub, extra = '') => `<div class="tile ${cls}"><h3>${esc(name)}</h3><p class="n"><b>${n}</b> ${unit}</p>${extra}<p class="s">${sub}</p></div>`;
  const rec = (n, u) => n ? `Рекорд: ${n} ${u}` : 'Всё впереди', L = habitsOn(S, T);
  let h = tile('t-sun', 'В темпе', te.run, days(te.run) + ' подряд', rec(te.best, days(te.best)))
    + (he.sick ? tile('t-ill', 'Болею', he.sick, days(he.sick), 'Серии на паузе. Отдыхай') : tile('t-ok', 'Без болезни', he.run, days(he.run), rec(he.best, days(he.best))));
  for (const x of L.filter(x => x.per < 7)) { const r = habitRun(S, x.id, T), w = weekCount(S, T, x.id);
    h += tile('t-gym', x.name, r.run, weeks(r.run) + ' подряд', `${w} из ${x.per} на этой неделе. Всего ${r.total} ${plural(r.total, 'раз', 'раза', 'раз')}`, `<div class="ws">${Array.from({ length: x.per }, (_, i) => `<i class="${i < w ? 'on' : ''}"></i>`).join('')}</div>`); }
  const rows = L.filter(x => x.per === 7).map(x => { const r = habitRun(S, x.id, T);
    const dots = Array.from({ length: 7 }, (_, i) => { const k = dstr(dnum(T) - 6 + i); return `<i class="${k < x.from ? 'no' : isSick(S, k) ? 'sick' : isDone(S, k, x.id) ? 'on' : isFrozen(S, k) ? 'ice' : ''}"></i>`; }).join('');
    return `<div class="hr"><span><b>${esc(x.name)}</b><small>${rec(r.best, days(r.best))}</small></span><span class="tr" aria-hidden="true">${dots}</span><span class="hn"><b>${r.run}</b> ${days(r.run)}</span></div>`; }).join('');
  if (tilesWas !== h + rows) { tilesWas = h + rows; $('tiles').innerHTML = h; $('hruns').innerHTML = rows; }
  $('runs').hidden = !S.set.start;
}

let shown = null;
function render() {
  const n = today(); if (n !== T) { if (D === T) { D = n; month = n.slice(0, 7); } T = n; } if (D > T) D = T; // наступил новый день
  const sc = score(S, D), te = tempo(S, T), he = health(S, T), sickD = isSick(S, D), L = habitsOn(S, D);
  const hr = new Date(Date.now() + 3 * 36e5).getUTCHours(), hi = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер'; $('hello').textContent = S.set.name ? hi + ', ' + S.set.name : 'В темпе';
  if (shown === null) countUp($('run'), te.run); else if (shown !== te.run) { cancelAnimationFrame(cnt); $('run').textContent = te.run; } $('runl').textContent = plural(te.run, 'день', 'дня', 'дней') + ' в темпе';
  if (shown !== null && te.run > shown) { $('run').classList.remove('pop'); void $('run').offsetWidth; $('run').classList.add('pop'); } shown = te.run;
  $('hp').textContent = he.sick ? `Болею ${he.sick}-й день, серия в темпе ждёт` : `${he.run} ${plural(he.run, 'день', 'дня', 'дней')} без болезни`;
  $('dt').textContent = D === T ? 'Сегодня, ' + fmt(D, { day: 'numeric', month: 'long' }) : cap(fmt(D, { weekday: 'long', day: 'numeric', month: 'long' }));
  $('b-now').hidden = D === T;
  const left = sc.need - sc.done;
  $('st').textContent = !L.length ? 'Добавь первую привычку, с неё начнётся серия.' : sickD ? 'День болезни. Отмечать ничего не обязательно, серия не сгорит.' : isFrozen(S, D) ? 'День заморожен, серия сохранена.' : D < T ? `День закрыт. Сделано ${sc.done} из ${sc.n}.` : !sc.n ? 'Недельные цели видно в списке. Для серии добавь хотя бы одну ежедневную привычку.' : sc.done === sc.n ? 'Всё сделано. Отличный день.' : sc.ok ? `День в темпе. Сделано ${sc.done} из ${sc.n}.` : `Сделано ${sc.done} из ${sc.n}. До темпа ещё ${left}, успей до 00:00 по Москве.`;
  // Полоска дня: метка стоит там, где день становится «в темпе»
  $('bar').hidden = !sc.n; if ($('segs').children.length !== sc.n) $('segs').innerHTML = '<i></i>'.repeat(sc.n);
  [...$('segs').children].forEach((e, i) => e.classList.toggle('on', i < sc.done)); $('goal').style.left = sc.n ? sc.need / sc.n * 100 + '%' : 0; $('bar').classList.toggle('done', sc.ok);
  $('b-add').hidden = D < T; drawRuns(te, he);
  const foc = document.activeElement?.dataset?.h;
  if ($('list').dataset.ids !== L.map(h => h.id + h.name + h.note + h.per).join('|')) {
    $('list').dataset.ids = L.map(h => h.id + h.name + h.note + h.per).join('|');
    $('list').innerHTML = L.map((h, i) => `<button class="h" style="--i:${i}" data-h="${esc(h.id)}"><span class="o"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span><b>${esc(h.name)}</b><small></small></span>${iconOf(h.name)}</button>`).join('');
  }
  [...$('list').children].forEach((e, i) => { const h = L[i]; e.setAttribute('aria-pressed', isDone(S, D, h.id)); e.disabled = D < T; const w = weekCount(S, D, h.id); e.querySelector('small').textContent = [h.note, h.per < 7 ? `${w} из ${h.per} за неделю` : D === T && (e.r = habitRun(S, h.id, T).run) > 1 ? `${e.r} ${days(e.r)} подряд` : ''].filter(Boolean).join(', '); });
  if (foc) [...$('list').children].find(e => e.dataset.h === foc)?.focus({ preventScroll: true });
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
  $('wk').textContent = `На этой неделе в темпе: ${good} ${days(good)}`; $('week').hidden = $('wk').hidden = !S.set.start;
  drawRibbon();
  if (wasUp === D + false && sc.ok && !sickD) { beat(); toast(D === T ? 'Готово, день в темпе.' : 'Этот день теперь в темпе.'); }
  wasUp = D + sc.ok;
}

$('list').onclick = e => { const b = e.target.closest('[data-h]'); if (!b) return; if (D !== today()) { roll(); return toast('День закрыт, он закончился в 00:00 по Москве.'); } const id = b.dataset.h, on = !isDone(S, D, id); mark(S, D, id, on); if (on) navigator.vibrate?.(12); commit(); };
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
function editForm(id) { editId = id; const h = id ? S.habits[id] : { name: '', note: '', per: 7 }; $('ht').textContent = id ? 'Изменить привычку' : 'Своя привычка'; $('i-h').value = h.name; $('i-n').value = h.note; $('i-p').value = h.per; $('b-hs').textContent = id ? 'Сохранить' : 'Добавить'; }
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
$('f-h').onsubmit = e => { e.preventDefault(); roll(); const name = $('i-h').value.trim(); if (!name) return; const d = { name, note: $('i-n').value.trim(), per: +$('i-p').value };
  if (editId) editHabit(S, T, editId, d); else addHabit(d);
  commit(); drawList(); editForm(null); };

// Настройки
const times = '<option value="">Не напоминать</option>' + Array.from({ length: 37 }, (_, i) => { const t = String(5 + (i >> 1)).padStart(2, '0') + (i % 2 ? ':30' : ':00'); return `<option>${t}</option>`; }).join('');
$('s-m').innerHTML = $('s-e').innerHTML = times;
$('b-set').onclick = () => { $('s-name').value = S.set.name || ''; $('s-h').value = S.set.healthy || T; $('s-h').max = T; $('s-m').value = S.set.m || ''; $('s-e').value = S.set.e || '';
  const on = CONFIG.api && CONFIG.bot; $('tga').hidden = !on; $('tga').href = 'https://t.me/' + CONFIG.bot + (key ? '?start=' + key : ''); $('tgt').hidden = !(on && acc.tg); drawAcc();
  $('tgp').textContent = !on ? 'Бот пока не подключён.' : acc.tg ? 'Бот подключён. Выбери, когда напоминать.' : key ? 'Открой бота и нажми «Старт», тогда он сможет напоминать.' : 'Открой бота и нажми «Старт». Он пришлёт личную ссылку, она свяжет сайт с Telegram.'; $('d-set').showModal(); };
$('b-ss').onclick = () => { const h = $('s-h').value; S.set = { ...S.set, name: $('s-name').value.trim(), healthy: h && h <= T ? h : S.set.healthy, m: $('s-m').value, e: $('s-e').value, u: Date.now() }; $('d-set').close(); commit(); };

// Аккаунт: имя и пароль дают ключ к своим данным, дальше всё как с личной ссылкой
function drawAcc() { $('acc').hidden = !CONFIG.api; $('b-in').textContent = acc.login ? 'Сменить имя или пароль' : key ? 'Задать имя и пароль' : 'Войти или создать аккаунт'; $('b-out').hidden = !key; $('act2').textContent = acc.login ? `Имя для входа: ${acc.login}` : key ? 'Придумай имя и пароль, чтобы войти на другом телефоне или компьютере.' : 'Сейчас данные только на этом устройстве. С аккаунтом они будут и на телефоне, и на компьютере.'; }
document.querySelectorAll('[data-acc]').forEach(b => { b.onclick = () => { $('a-n').value = S.set.name || ''; $('a-p').value = ''; $('acm').textContent = ''; $('act').textContent = key ? 'Имя и пароль' : 'Вход'; document.querySelector('#f-acc [value=login]').hidden = !!key; document.querySelector('#f-acc [value=reg]').textContent = key ? 'Сохранить' : 'Создать аккаунт'; $('d-acc').showModal(); }; });
document.querySelector('#d-first [data-acc]').hidden = !CONFIG.api;
const ERR = { name: 'В имени можно буквы, цифры и пробел, от 2 знаков.', pass: 'Пароль нужен от 6 знаков.', wrong: 'Имя или пароль не подходят.', wait: 'Слишком много попыток. Подожди немного и попробуй снова.', taken: 'Это имя уже занято. Добавь к нему что-нибудь, например год.', full: 'Мест больше нет.' };
$('f-acc').onsubmit = async e => {
  e.preventDefault(); const op = key ? 'reg' : e.submitter?.value || 'login', bs = $('f-acc').querySelectorAll('button'); bs.forEach(b => b.disabled = true); $('acm').textContent = 'Секунду…';
  let r = {}; try { r = await ask({ op, n: $('a-n').value, p: $('a-p').value, k: key || undefined }); } catch (x) {} bs.forEach(b => b.disabled = false);
  if (!r.k) { $('acm').textContent = ERR[r.err] || 'Не получилось. Проверь интернет и попробуй ещё раз.'; return; }
  if (op === 'login' && S.set.start && !confirm(`На этом устройстве уже есть отметки${S.set.name ? ' (' + S.set.name + ')' : ''}. Они твои? Нажми «ОК», чтобы добавить их в свой аккаунт.`)) { save('vtempe-backup', JSON.stringify(S)); S = emptyState(); save('vtempe', null); }
  key = r.k; save('vtempe-key', key); $('d-acc').close(); if ($('d-set').open) $('d-set').close(); render(); toast(op === 'reg' ? 'Готово. Запомни имя и пароль.' : 'Вход выполнен.'); await sync(); if (!S.set.start && !$('d-first').open) $('d-first').showModal(); };
$('b-out').onclick = async () => {
  if (!acc.login && !confirm('Имя и пароль не заданы. Вернуться можно будет только по личной ссылке из бота. Выйти?')) return;
  $('b-out').disabled = true; let r = {}; try { r = await post(key, S); } catch (x) {} $('b-out').disabled = false;
  if (!r.state) return toast('Выйти пока нельзя: последние отметки не отправлены. Проверь интернет.');
  S = emptyState(); ['vtempe', 'vtempe-acc', 'vtempe-key'].forEach(k => save(k, null)); location.reload(); };
$('b-exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'v-tempe-' + T + '.json'; a.click(); };
$('b-imp').onclick = () => $('s-file').click();
$('s-file').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.habits || !j.days) throw 0; S = merge(S, j); $('d-set').close(); $('d-first').open && $('d-first').close(); commit(); toast('Копия загружена.'); } catch (x) { toast('Это не похоже на копию «В темпе».'); } e.target.value = ''; };

function roll() { if (today() !== T) render(); }
setInterval(roll, 5000);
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
