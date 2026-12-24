{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PRE = [['wake', 'Встать вовремя'], ['sleep', 'Лечь вовремя'], ['move', 'Зарядка'], ['back', 'Упражнения на осанку'], ['mat', 'Коврик с иголками'], ['cold', 'Холодный душ'], ['vit', 'Витамины'], ['bed', 'Заправить кровать'], ['walk', 'Прогулка'], ['water', 'Пить воду'], ['read', 'Почитать'], ['gym', 'Зал', 3]];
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

// Сцена: солнце поднимается вместе с отметками, над горизонтом оно ровно тогда, когда день «в темпе»
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { a = hex(a); b = hex(b); return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t))})`; };
const PAL = [[0, ['#141c4a', '#35418a', '#8a5f9e', '#39407f', '#262e66', '#1a2150']], [.5, ['#253a86', '#8f5fa8', '#ff9468', '#5d4a8c', '#3d3a78', '#272a5e']], [.72, ['#2c58b0', '#8b93d8', '#ffc27a', '#6f7fc0', '#3f6a8c', '#2b4f6a']], [1, ['#1c66c4', '#5aa9ec', '#ffe6ae', '#7fa9dc', '#3f9079', '#2a6f5c']]];
const ILL = ['#36476f', '#64779f', '#a3b2cf', '#6d7da3', '#4c5d85', '#374669'];
let p = 0, ill = 0, raf;
function paint() {
  let i = 0; while (i < PAL.length - 2 && p > PAL[i + 1][0]) i++;
  const [a, A] = PAL[i], [b, B] = PAL[i + 1], t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  const c = A.map((x, j) => { const m = hex(x).map((v, q) => v + (hex(B[j])[q] - v) * t), l = hex(ILL[j]); return `rgb(${m.map((v, q) => Math.round(v + (l[q] - v) * ill))})`; });
  ['c0', 'c1', 'c2'].forEach((e, j) => $(e).setAttribute('stop-color', c[j]));
  ['m1', 'm2', 'm3'].forEach((e, j) => $(e).setAttribute('fill', c[j + 3])); $('trees').setAttribute('fill', c[5]);
  const y = p < .7 ? 440 - p / .7 * 130 : 310 - (p - .7) / .3 * 135;
  $('sun').setAttribute('transform', `translate(520 ${y})`); $('sun').style.opacity = 1 - ill * .85;
  $('stars').style.opacity = Math.max(0, 1 - p * 1.6) * (1 - ill); $('win').style.opacity = Math.max(.25, 1 - p * .8);
}
function scene(tp, ti) {
  cancelAnimationFrame(raf); const p0 = p, i0 = ill, t0 = performance.now(), len = calm ? 1 : 1100;
  const f = n => { const t = Math.min(1, (n - t0) / len), e = 1 - Math.pow(1 - t, 3); p = p0 + (tp - p0) * e; ill = i0 + (ti - i0) * e; paint(); if (t < 1) raf = requestAnimationFrame(f); };
  raf = requestAnimationFrame(f);
}
{ let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  $('stars').innerHTML = Array.from({ length: 46 }, () => `<circle cx="${rnd() * 800 | 0}" cy="${rnd() * 270 | 0}" r="${(1 + rnd() * 1.6).toFixed(1)}" style="animation-delay:-${(rnd() * 7).toFixed(1)}s"/>`).join('');
  $('rays').innerHTML = Array.from({ length: 12 }, (_, i) => `<line y1="-62" y2="-78" transform="rotate(${i * 30})"/>`).join('');
  $('rain').innerHTML = Array.from({ length: 44 }, () => { const x = rnd() * 800 | 0, y = rnd() * 400 | 0; return `<line x1="${x}" y1="${y}" x2="${x - 6}" y2="${y + 18}" style="animation-delay:-${(rnd() * 1.3).toFixed(2)}s"/>`; }).join(''); }

// Искры из точки: отметка, день в темпе, заморозка
function burst(el, n, far, cls = '') {
  if (calm || !el || !el.animate) return; const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i'), a = i / n * 6.283 + Math.random() * .5, d = far * (.6 + Math.random() * .6); s.className = 'spark ' + cls;
    s.style.left = r.left + r.width / 2 + 'px'; s.style.top = r.top + r.height / 2 + 'px'; document.body.append(s);
    s.animate([{ transform: `rotate(${a}rad) translateX(${r.width * .3}px) scaleX(.4)`, opacity: 1 }, { transform: `rotate(${a}rad) translateX(${d}px) scaleX(1)`, opacity: 1, offset: .6 }, { transform: `rotate(${a}rad) translateX(${d * 1.15}px) scaleX(.1)`, opacity: 0 }], { duration: 500 + Math.random() * 300, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => s.remove();
  }
}
// Число серии набегает при открытии
let cnt;
function countUp(el, to) {
  cancelAnimationFrame(cnt); if (calm || to < 2 || document.hidden) { el.textContent = to; return; }
  const t0 = performance.now(), f = n => { const t = Math.min(1, Math.max(0, (n - t0) / 900)); el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3))); if (t < 1) cnt = requestAnimationFrame(f); }; el.textContent = 0; cnt = requestAnimationFrame(f);
}
if (!calm) addEventListener('scroll', () => { if (scrollY < 600) $('hero').style.setProperty('--s', scrollY); }, { passive: true });
const days = n => plural(n, 'день', 'дня', 'дней'), weeks = n => plural(n, 'неделя', 'недели', 'недель');
const ICO = { sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.500"/><path d="M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2.100 2.100M17.300 17.300l2.100 2.100M19.400 4.600l-2.100 2.100M6.700 17.300l-2.100 2.100"/></svg>', heart: '<svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 2.500 12 2.500 8.300a4.900 4.900 0 019.500-1.500 4.900 4.900 0 019.500 1.500c0 3.700-2.500 7.200-9.500 12.200z"/></svg>', bell: '<svg viewBox="0 0 24 24"><path d="M7 12h10M4.500 8v8M7.500 6v12M16.500 6v12M19.500 8v8M2 10.500v3M22 10.500v3"/></svg>' };
let tilesWas = '';
function drawRuns(te, he) {
  const tile = (cls, ico, name, n, unit, sub, extra = '') => `<div class="tile ${cls}">${ico}<h3>${esc(name)}</h3><p class="n"><b>${n}</b> ${unit}</p>${extra}<p class="s">${sub}</p></div>`;
  const rec = (n, u) => n ? `Рекорд: ${n} ${u}` : 'Всё впереди', L = habitsOn(S, T);
  let h = tile('t-sun', ICO.sun, 'В темпе', te.run, days(te.run) + ' подряд', rec(te.best, days(te.best)))
    + (he.sick ? tile('t-ill', ICO.heart, 'Болею', he.sick, days(he.sick), 'Серии на паузе. Отдыхай') : tile('t-ok', ICO.heart, 'Без болезни', he.run, days(he.run), rec(he.best, days(he.best))));
  for (const x of L.filter(x => x.per < 7)) { const r = habitRun(S, x.id, T), w = weekCount(S, T, x.id);
    h += tile('t-gym', ICO.bell, x.name, r.run, weeks(r.run) + ' подряд', `${w} из ${x.per} на этой неделе. Всего ${r.total} ${plural(r.total, 'раз', 'раза', 'раз')}`, `<div class="ws">${Array.from({ length: x.per }, (_, i) => `<i class="${i < w ? 'on' : ''}"></i>`).join('')}</div>`); }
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
  $('st').textContent = !L.length ? 'Добавь первую привычку, и солнце начнёт подниматься.' : sickD ? 'День болезни. Отмечать ничего не обязательно, серия не сгорит.' : isFrozen(S, D) ? 'День заморожен, серия сохранена.' : D < T ? `День закрыт. Сделано ${sc.done} из ${sc.n}.` : !sc.n ? 'Недельные цели видно в списке. Для серии добавь хотя бы одну ежедневную привычку.' : sc.done === sc.n ? 'Всё сделано. Отличный день.' : sc.ok ? `День в темпе. Сделано ${sc.done} из ${sc.n}.` : `Сделано ${sc.done} из ${sc.n}. До темпа ещё ${left}, успей до 00:00 по Москве.`;
  // Полоска дня: солнышко стоит там, где день становится «в темпе»
  $('bar').hidden = !sc.n; if ($('segs').children.length !== sc.n) $('segs').innerHTML = '<i></i>'.repeat(sc.n);
  [...$('segs').children].forEach((e, i) => e.classList.toggle('on', i < sc.done)); $('goal').style.left = sc.n ? sc.need / sc.n * 100 + '%' : 0; $('bar').classList.toggle('done', sc.ok);
  $('b-add').hidden = D < T; drawRuns(te, he);
  const foc = document.activeElement?.dataset?.h;
  if ($('list').dataset.ids !== L.map(h => h.id + h.name + h.note + h.per).join('|')) {
    $('list').dataset.ids = L.map(h => h.id + h.name + h.note + h.per).join('|');
    $('list').innerHTML = L.map((h, i) => `<button class="h" style="--i:${i}" data-h="${esc(h.id)}"><span class="o"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span><b>${esc(h.name)}</b><small></small></span></button>`).join('');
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
  $('cal').innerHTML = '<span></span>'.repeat(pad) + Array.from({ length: len }, (_, i) => {
    const k = dstr(first + i), q = score(S, k), off = k > T || k < (S.set.start || T), s = !off && isSick(S, k);
    const c = off ? '' : s ? 'sick' : q.ok ? 'ok' : isFrozen(S, k) ? 'ice' : q.done ? 'half' : '', l = s ? 'болезнь' : q.ok ? 'в темпе' : isFrozen(S, k) ? 'заморозка' : `${q.done} из ${q.n}`;
    return `<button data-d="${k}" class="${c}${k === D ? ' sel' : ''}" style="--v:${q.n ? q.done / q.n * 100 : 0}%" ${off ? 'disabled' : ''} aria-label="${fmt(k, { day: 'numeric', month: 'long' })}, ${l}">${i + 1}</button>`; }).join('');
  const v = !sc.n ? 0 : sc.ok ? .7 + .3 * (sc.n === sc.need ? 1 : (sc.done - sc.need) / (sc.n - sc.need)) : sc.done / sc.need * .62;
  $('hero').classList.toggle('up', sc.ok && !sickD); $('hero').classList.toggle('ill', sickD); scene(v, sickD ? 1 : 0);
  if (wasUp === D + false && sc.ok && !sickD) { burst($('goal'), 16, 70); if (!calm) $('wave').animate([{ r: '50px', opacity: .9 }, { r: '420px', opacity: 0 }], { duration: 1500, easing: 'cubic-bezier(.1,.6,.3,1)' }); toast(D === T ? 'Солнце встало. День в темпе!' : 'Этот день теперь в темпе.'); }
  wasUp = D + sc.ok;
}

$('list').onclick = e => { const b = e.target.closest('[data-h]'); if (!b) return; if (D !== today()) { roll(); return toast('День закрыт, он закончился в 00:00 по Москве.'); } const id = b.dataset.h, on = !isDone(S, D, id); mark(S, D, id, on); if (on) { navigator.vibrate?.(12); burst(b.querySelector('.o'), 10, 44); } commit(); };
$('cal').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; D = b.dataset.d; render(); $('dt').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); };
$('b-now').onclick = () => { D = T; month = T.slice(0, 7); render(); };
const shift = n => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); render(); };
$('b-pm').onclick = () => shift(-1); $('b-nm').onclick = () => shift(1);
$('b-sick').onclick = () => { roll(); const on = !health(S, T).sick; setSick(S, T, on); D = T; commit(); toast(on ? 'Поправляйся. Серия в темпе подождёт.' : 'С возвращением! Продолжаем серию.'); };
$('b-ice').onclick = () => { if (restore(S, today())) { burst($('b-ice'), 22, 150, 'cold'); commit(); toast('Серия снова с тобой.'); } };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());

// Первый запуск
$('pre').innerHTML = PRE.map(([id, n]) => `<button type="button" data-p="${id}" aria-pressed="false">${n}</button>`).join('');
$('pre').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const id = b.dataset.p; pick.has(id) ? pick.delete(id) : pick.add(id); b.setAttribute('aria-pressed', pick.has(id)); $('b-go').disabled = !pick.size; };
$('d-first').oncancel = e => e.preventDefault();
$('f-first').onsubmit = () => { const u = Date.now(); T = today(); let i = 0; for (const [id, name, per] of PRE) if (pick.has(id)) S.habits[id] = { name, note: '', per: per || 7, order: i++, from: T, u }; S.set = { ...S.set, name: $('i-name').value.trim(), start: T, healthy: T, m: '08:30', e: '21:00', u }; D = T; commit(); };

// Список привычек
function drawList() {
  const L = habitsOn(S, T);
  $('hl').innerHTML = L.map(h => `<div><span>${esc(h.name)}</span><button data-e="${esc(h.id)}">Изменить</button><button data-r="${esc(h.id)}" aria-label="Убрать: ${esc(h.name)}">Убрать</button></div>`).join('') + Object.keys(S.habits).filter(id => S.habits[id].to === T).map(id => `<div class="gone"><span>${esc(S.habits[id].name)}</span><button data-b="${esc(id)}">Вернуть</button></div>`).join('') || '<p>Пока пусто.</p>';
  const have = new Set(L.map(h => h.name)), sug = PRE.filter(p => !have.has(p[1])); $('sugw').hidden = !sug.length;
  $('sug').innerHTML = sug.map(([id, n]) => `<button type="button" data-s="${id}">+ ${n}</button>`).join('');
}
function editForm(id) { editId = id; const h = id ? S.habits[id] : { name: '', note: '', per: 7 }; $('ht').textContent = id ? 'Изменить привычку' : 'Своя привычка'; $('i-h').value = h.name; $('i-n').value = h.note; $('i-p').value = h.per; $('b-hs').textContent = id ? 'Сохранить' : 'Добавить'; }
$('b-list').onclick = () => { drawList(); editForm(null); $('d-list').showModal(); };
$('b-add').onclick = () => { $('b-list').onclick(); $('sugw').scrollIntoView({ block: 'start' }); };
const addHabit = d => { const u = Date.now(); S.habits['h' + u.toString(36)] = { ...d, u, order: Math.max(-1, ...Object.values(S.habits).map(h => h.order)) + 1, from: T }; if (!S.set.start) S.set = { m: '08:30', e: '21:00', ...S.set, start: T, healthy: T, u }; };
const back = id => { const { to, ...h } = S.habits[id]; S.habits[id] = { ...h, u: Date.now() }; };
$('sug').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; roll(); const [, name, per] = PRE.find(p => p[0] === b.dataset.s), old = Object.keys(S.habits).find(i => S.habits[i].to === T && S.habits[i].name === name);
  old ? back(old) : addHabit({ name, note: '', per: per || 7 }); burst(b, 10, 60); commit(); drawList(); toast(`«${name}» теперь в списке.`); };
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
paint(); render();
(async () => { await sync(); if (!S.set.start) $('d-first').showModal(); })();
if ('serviceWorker' in navigator && location.hostname.endsWith('github.io')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
