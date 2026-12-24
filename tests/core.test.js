const fs=require('fs'),vm=require('vm'),A=require('assert');
let clock=Date.UTC(2026,11,24,9,0);class FD extends Date{constructor(...a){a.length?super(...a):super(clock)}static now(){return clock}}
// имитация Google Apps Script
const logs=[],cells={},cache={};const P={TOKEN:'t',SITE:'https://x.github.io/v'};let sent=[],ups=[],calls=[],liveVer=0,hook='',hookInfo={};
const mkSheet=(cells,name)=>({getName:()=>name,setName(n){name=n;return this},copyTo(){const c=mkSheet(JSON.parse(JSON.stringify(cells)),'?');sheets.push(c);return c},getLastRow:()=>Math.max(0,...Object.keys(cells).map(Number)),getMaxRows:()=>9,getMaxColumns:()=>9,deleteRow(r){const n=Math.max(...Object.keys(cells).map(Number));for(let i=r;i<n;i++)cells[i]=cells[i+1];delete cells[n]},
 getRange(r,c,h=1,w=1){const o={setNumberFormat:()=>o,setValue(v){return o.setValues([[v]])},setValues(v){v.forEach((x,i)=>x.forEach((y,j)=>{(cells[r+i]??=[])[c+j]=String(y)}));return o},getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>cells[r+i]?.[c+j]??'')),getDisplayValues(){return o.getValues()}};return o}});const sheets=[];const sh=mkSheet(cells,'Лист1');sheets.push(sh);
const X={Date:FD,console,JSON,Math,Object,
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>P[k]??null,setProperty:(k,v)=>P[k]=v,deleteProperty:k=>delete P[k]})},
 SpreadsheetApp:{create:()=>({getSheets:()=>sheets,getId:()=>'id'}),openById:()=>({getSheets:()=>sheets.slice(),deleteSheet:s=>sheets.splice(sheets.indexOf(s),1)}),flush(){}},
 ScriptApp:{getProjectTriggers:()=>[],newTrigger:()=>({timeBased:()=>({everyMinutes:()=>({create(){}})})})},Logger:{log:t=>logs.push(t)},
 CacheService:{getScriptCache:()=>({get:k=>cache[k]??null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 ContentService:{MimeType:{},createTextOutput:t=>({setMimeType:()=>t})},
 Utilities:{getUuid:()=>'u'+Math.random(),DigestAlgorithm:{},Charset:{UTF_8:'u'},computeDigest:(a,s)=>[...require('crypto').createHash('sha256').update(s).digest()].map(b=>b>127?b-256:b)},
 HtmlService:{createHtmlOutput:t=>t},
 UrlFetchApp:{fetchAll(L){return L.map(o=>this.fetch(o.url,o))},fetch(u,o){if(!u.includes('api.telegram')){const t=u.includes('config.js')?"api: 'https://script.google.com/macros/s/AB-c/exec'":JSON.stringify({ver:liveVer});return{getContentText:()=>t,getResponseCode:()=>200}}const m=u.split('/').pop(),b=JSON.parse(o.payload);calls.push(m);if(m=='setWebhook')hook=b.url;if(m=='deleteWebhook')hook='';let r={ok:true,result:{username:'b'}};if(m=='getUpdates'){r.result=ups.filter(x=>x.update_id>=b.offset)}if(m=='getWebhookInfo')r.result={url:hook,...hookInfo};if(m=='sendMessage'||m=='editMessageText')sent.push(b);return{getContentText:()=>JSON.stringify(r),getResponseCode:()=>200}}}};
vm.createContext(X);vm.runInContext(fs.readFileSync('bot/Code.gs','utf8')+';globalThis.E={emptyState,mark,tempo,health,setSick,broken,restore,freezesLeft,merge,score,mskDay,healthNow,parseTask,editHabit,freqText,offDay,nextDay,suggest,planned,agenda,partOf,guideOf,GUIDE,seriesOf,passed,habitsOn,habitRun}',X);const E=X.E;
const H=n=>Object.fromEntries(Array.from({length:n},(_,i)=>['h'+i,{name:'Дело'+i,note:'',per:7,order:i,from:'2026-11-20',u:1}]));
const mk=(days)=>{const s=E.emptyState();s.habits=H(4);s.set={start:'2026-11-20',healthy:'2026-11-20',u:1,m:'08:30',e:'21:00',name:'Мама'};for(const d of days)for(const i of[0,1,2])E.mark(s,d,'h'+i,true);return s};
const R=(a,b)=>{const r=[];for(let t=Date.parse(a);t<=Date.parse(b);t+=864e5)r.push(new Date(t).toISOString().slice(0,10));return r};
const T='2026-12-24';
A.equal(E.mskDay(Date.UTC(2026,11,24,20,59,59)),T);A.equal(E.mskDay(Date.UTC(2026,11,24,21,0,0)),'2026-12-25');
let s=mk(R('2026-12-10','2026-12-23'));A.equal(E.tempo(s,T).run,14);A.equal(E.score(s,'2026-12-23').need,3);
A.equal(E.tempo(s,'2026-12-25').run,0);let b=E.broken(s,'2026-12-25');A.deepEqual([b.run,b.can,b.miss.length],[14,true,1]);
A(E.restore(s,'2026-12-25'));A.equal(E.tempo(s,'2026-12-25').run,14);A.equal(E.freezesLeft(s,'2026-12-25'),1);A.equal(E.freezesLeft(s,'2027-01-01'),2);
s=mk(R('2026-12-10','2026-12-20'));A.equal(E.broken(s,T).can,false);A(!E.restore(s,T)); // 3 дня пропуска
s=mk(R('2026-12-10','2026-12-21'));E.setSick(s,'2026-12-22',true);A.equal(E.tempo(s,T).run,12);A.equal(E.health(s,T).sick,3);E.setSick(s,T,false);A.deepEqual({...E.health(s,T)},{sick:0,run:1,best:32});A.equal(E.tempo(s,'2026-12-25').run,0);
let a=mk([T]),c=JSON.parse(JSON.stringify(a));E.mark(a,T,'h0',false);E.mark(c,T,'h3',true);let m=E.merge(a,c);A(m.days[T].h0<0&&m.days[T].h3>0);
// болезнь ставит серию на паузу, даже если дела сделаны
s=mk(R('2026-12-10','2026-12-23'));s.sick.a={from:'2026-12-20',to:'2026-12-21',u:1};A.equal(E.tempo(s,T).run,12);A.equal(E.broken(s,T),null);
// новая частота не меняет прошлые дни
s=mk(R('2026-12-10','2026-12-23'));E.editHabit(s,T,'h3',{per:3});E.editHabit(s,T,'h3',{per:2});A.equal(E.score(s,'2026-12-23').n,4);A.equal(E.score(s,T).n,3);A.equal(s.habits.h3.was.length,1);
E.editHabit(s,'2026-12-25','h3',{per:7});A.deepEqual(['2026-12-23',T,'2026-12-25'].map(k=>E.habitsOn(s,k)[3].per),[7,2,7]);
// второе устройство начало с нуля: серия и дни без болезни не теряются
s=mk(R('2026-12-10','2026-12-23'));s.set.healthy='2025-01-01';a=E.emptyState();a.habits.h0={name:'Дело0',note:'',per:7,order:0,from:T,u:9};a.set={start:T,healthy:T,name:'Мама',u:9};
for(const m of[E.merge(s,a),E.merge(a,s)]){A.equal(E.tempo(m,T).run,14);A.equal(m.set.start,'2026-11-20');A.equal(m.set.healthy,'2025-01-01');A.equal(m.habits.h0.from,'2026-11-20')}
// серии отдельных привычек: дни, пауза на болезнь, недели для зала
s=mk(R('2026-12-10','2026-12-23'));A.deepEqual({...E.habitRun(s,'h0',T)},{run:14,best:14,total:14,from:'2026-12-10'});A.equal(E.habitRun(s,'h3',T).run,0);A.equal(E.habitRun(s,'h0','2026-12-25').run,0);
s.sick.a={from:'2026-12-24',to:'2026-12-24',u:1};A.equal(E.habitRun(s,'h0','2026-12-25').run,14);
s=mk([]);s.habits.gym={name:'Зал',per:3,order:9,from:'2026-12-01',u:1};for(const d of['01','03','05','07','09','11','14','16','18','22'])E.mark(s,'2026-12-'+d,'gym',true);
A.deepEqual({...E.habitRun(s,'gym',T)},{run:3,best:3,total:10,from:'2026-12-01'});A.equal(E.habitRun(s,'gym','2026-12-28').run,0);s.sick.a={from:'2026-12-23',to:'2026-12-27',u:1};A.equal(E.habitRun(s,'gym','2026-12-28').run,3);
// своё начало серии: дни до сайта засчитываются, пропуски на сайте остаются пропусками
s=mk(R('2026-11-20','2026-12-23'));A.deepEqual({...E.tempo(s,T)},{run:34,best:34,from:'2026-11-20'});s.set.since='2026-11-10';A.deepEqual({...E.tempo(s,T)},{run:44,best:44,from:'2026-11-10'});
s.set.since='2026-12-20';A.deepEqual({...E.tempo(s,T)},{run:4,best:30,from:'2026-12-20'});
s=mk(R('2026-12-10','2026-12-23'));s.set.since='2026-11-10';A.equal(E.tempo(s,T).run,14);
s=mk(R('2026-11-21','2026-11-22'));s.set.since='2026-11-10';b=E.broken(s,'2026-11-23');A.deepEqual([b.run,b.can],[12,true]);
s=mk(R('2026-11-20','2026-12-23'));s.habits.h0.since='2026-11-10';A.equal(E.habitRun(s,'h0',T).run,44);
s.habits.gym={name:'Зал',per:1,order:9,from:'2026-12-14',since:'2026-11-30',u:1};E.mark(s,'2026-12-14','gym',true);A.equal(E.habitRun(s,'gym',T).run,3);
// свои серии не попадают в дела и темп, но синхронизируются
s=mk([T]);s.habits.r1={name:'Без сладкого',kind:'ser',t:1,made:1,best:0,per:7,order:0,from:'9999-12-31',u:1};A.equal(E.score(s,T).n,4);m=E.merge(E.emptyState(),s);A.equal(E.seriesOf(m)[0].name,'Без сладкого');A.equal(E.passed(4*864e5+3*36e5+12*6e4),'4 дня 3 ч 12 мин');A.equal(E.passed(5*6e4),'5 мин');
// распорядок: время от подъёма и сна, порядок дел, «сейчас» и «дальше»
A.deepEqual([...E.suggest({name:'зарядка'},'06:30','23:00')],['06:45']);A.deepEqual([...E.suggest({name:'Лечь вовремя'},'06:30','00:10')],['23:55']);A.deepEqual([...E.suggest({name:'Пить воду'})],['09:00','13:00','17:00']);A.equal(E.suggest({name:'Своё'}).length,0);
A(E.GUIDE.length===12&&E.GUIDE.every(g=>g.how.length>1&&g.t.length&&'mde'.includes(g.p)));A.equal(E.guideOf({name:'Зарядка',how:'раз\n\nдва'}).how.length,2);A.equal(E.partOf({name:'Зарядка',at:['19:00']}),'e');A.equal(E.partOf({name:'Своё'}),'a');A.equal(E.partOf({name:'Зарядка',part:'d'}),'d');
s=E.emptyState();s.set={start:T,u:1};const hq=(name,at,order,x)=>({name,per:7,order,from:T,u:1,at,...x});s.habits={a:hq('Лечь вовремя',['22:30'],0),b:hq('Своё',[],1),c:hq('Зарядка',['07:15'],2),d:hq('Витамины',['08:00','20:00'],3),e:hq('Зал',['18:00'],4,{per:3,wd:[1]})};s.tasks={t1:{x:'Врач',t:Date.UTC(2026,11,24,9),u:1}};
A.deepEqual(E.planned(s,T).map(h=>h.id),['c','d','a','b','e']);b=E.agenda(s,T,Date.UTC(2026,11,24,10));A.deepEqual([b.now.id,b.next.id,b.list.length],['t1','d',5]); // четверг, зала сегодня нет
A.equal(E.freqText({per:3,wd:[1,3,5]}),'По дням: Пн, Ср, Пт');A.equal(E.freqText({per:3,wd:[]}),'3 раза в неделю, дни любые');A.equal(E.offDay({per:3,wd:[1,3,5]},T),true);A.equal(E.nextDay({per:1,wd:[1]},T),'Пн');A.equal(E.offDay({per:3,wd:[]},T),false);
// дни без болезни от точного времени: полные сутки
s=mk([]);s.set={start:T,healthy:T,healthyT:'10:00',u:1};const hn=(d,h,m=0)=>E.healthNow(s,'2026-12-'+d,Date.UTC(2026,11,d,h-3,m));A.deepEqual([hn(24,23).text,hn(24,23).days,hn(24,10,20).text],['13 часов',0,'20 мин']);A.equal(hn(25,9,59).text,'23 часа');A.deepEqual([hn(25,10).text,hn(25,10).best],['1 день',1]);s.set.healthyT='';A.equal(hn(24,23).text,'1 день');
// начало Code.gs это копия core.js
A(fs.readFileSync('bot/Code.gs','utf8').startsWith(fs.readFileSync('core.js','utf8')),'Code.gs не совпадает с core.js');
// бот
X.setup();const msg=(id,t)=>({update_id:id,message:{text:t,date:clock/1000,chat:{id:5,type:'private'}}}),cb=(id,d,date)=>({update_id:id,callback_query:{id:'q',data:d,message:{date:date/1000,chat:{id:5,type:'private'}}}});
ups=[msg(1,'/start')];X.tick();const url=sent.at(-1).reply_markup.inline_keyboard[0][0].url;A.match(url,/^https:\/\/x\.github\.io\/v\/#k=k[0-9a-f]{32}$/);const k=url.split('#k=')[1];
const post=(k,state)=>JSON.parse(X.doPost({postData:{contents:JSON.stringify({k,state})}}));
A.equal(post('k'+'0'.repeat(32),E.emptyState()).err,'nokey');s=mk(R('2026-12-10','2026-12-23'));A.equal(Object.keys(post(k,s).state.days).length,14);
{const z=mk([T]);z.habits.h0.name="=😀'+x";z.set.m='=1+1';z.set.u=0;const n=E.emptyState();n.habits.q={name:"=😀'+x",note:'',per:3,order:9,from:T,to:T,u:1};const st=post(k,n).state;A.equal(st.habits.q.name,"=😀'+x");A(!/[=😀]/.test(cells[1].slice(7).join('')))}
sent=[];X.tick();A.equal(sent.length,0);clock=Date.UTC(2026,11,24,18,0);X.tick();X.tick();A.equal(sent.length,1);A.match(sent[0].text,/Сегодня: 0 из 4, до темпа ещё 3/);
ups=[cb(2,'all',clock)];X.tick();A.match(sent.at(-1).text,/15 дней[\s\S]*засчитан/);
const t24=clock;clock=Date.UTC(2026,11,25,21,1);ups=[cb(3,'all',clock-36e5)];X.tick();A.match(sent.at(-1).text,/Отметил 25/); // нажали около полуночи
clock=Date.UTC(2026,11,27,9);ups=[cb(4,'all',t24)];X.tick();A.match(sent.at(-1).text,/уже закрыт[\s\S]*вернёт 16 дней/);
ups=[cb(5,'ice',clock)];X.tick();A.match(sent.at(-1).text,/В темпе: 16/);
ups=[msg(6,'/stop')];X.tick();ups=[cb(7,'wipe',clock)];X.tick();A.equal(post(k,s).err,'nokey');
// вход по имени и паролю
const ask=q=>JSON.parse(X.doPost({postData:{contents:JSON.stringify(q)}}));
const r1=ask({op:'reg',n:'Мама',p:'ромашка1'}),r2=ask({op:'reg',n:'Анна',p:'ромашка2'});A.match(r1.k,/^k[0-9a-f]{32}$/);A.notEqual(r1.k,r2.k);
A.equal(ask({op:'reg',n:' мама ',p:'другой123'}).err,'taken');A.equal(ask({op:'reg',n:'=1+1',p:'ромашка1'}).err,'name');A.equal(ask({op:'reg',n:'Папа',p:'123'}).err,'pass');
A.equal(ask({op:'login',n:'МАМА',p:'ромашка1'}).k,r1.k);A.equal(ask({op:'login',n:'мама',p:'ромашка2'}).err,'wrong');A.equal(ask({op:'login',n:'нетакого',p:'ромашка2'}).err,'wrong');
post(r1.k,mk([T]));A.deepEqual(post(r2.k,E.emptyState()).state.habits,{});A.equal(post(r1.k,E.emptyState()).login,'мама');A(!JSON.stringify(cells).includes('ромашка'));
ups=[msg(8,'/start '+r1.k)];X.tick();A(sent.at(-1).reply_markup.inline_keyboard[0][0].url.endsWith(r1.k));A.equal(post(r1.k,E.emptyState()).tg,true);
ups=[msg(9,'/start '+r2.k)];X.tick();A.match(sent.at(-1).text,/уже подключён другой/);A.equal(post(r2.k,E.emptyState()).tg,false);
for(let i=0;i<9;i++)ask({op:'login',n:'мама',p:'неверный'});A.equal(ask({op:'login',n:'мама',p:'ромашка1'}).err,'wait');
// бот подключается к аккаунту сайта и переносит свои задачи
{const r=ask({op:'reg',n:'Сайт',p:'ромашка9'});post(r.k,mk([T]));const M=(i,t)=>({update_id:i,message:{text:t,date:clock/1000,chat:{id:77,type:'private'}}});ups=[M(11,'/start')];X.tick();ups=[M(12,'завтра в 10 с бота')];X.tick();sent=[];ups=[M(13,'сегодня')];X.tick();A.match(sent.at(-1).text,/он со мной не связан/);
ups=[M(14,'/start '+r.k)];X.tick();const z=post(r.k,E.emptyState());A(z.tg&&Object.values(z.state.tasks).some(a=>a.x==='С бота')&&z.state.set.start==='2026-11-20');ups=[M(15,'/delete')];X.tick();ups=[{update_id:16,callback_query:{id:'q',data:'wipe',message:{date:clock/1000,chat:{id:77,type:'private'}}}}];X.tick()}
// тестовые ссылки
const before=JSON.stringify(cells);logs.length=0;X.testLinks();const L1=logs.splice(0);A.equal(new Set(L1).size,5);X.testLinks();A.deepEqual(logs.splice(0),L1);
const tk=L1.map(l=>l.split('#k=')[1]);post(tk[0],mk([T]));A.deepEqual(post(tk[1],E.emptyState()).state.habits,{});A.equal(ask({op:'login',n:'тест 1',p:'ромашка1'}).err,'wrong');
X.deleteTestLinks();A.equal(JSON.stringify(cells),before);
// своё время у привычек
ups=[cb(19,'wipe',clock)];X.tick();ups=[msg(20,'/start')];sent=[];X.tick();{const k5=sent.at(-1).reply_markup.inline_keyboard[0][0].url.split('#k=')[1];clock=Date.UTC(2026,11,28,5,59); // понедельник, 08:59 по Москве
const st=E.emptyState();st.set={start:'2026-12-28',healthy:'2026-12-28',m:'',e:'',u:clock};const hb=(name,per,at,wd,order)=>({name,note:'',per,at,wd,order,from:'2026-12-28',u:1});
st.habits={v:hb('Витамины',7,['09:00','21:00'],[],0),g:hb('Зал',3,['09:00'],[2,4],1),w:hb('Вода',7,['09:00'],[1],2)};post(k5,st);
const go=(min)=>{clock+=min*6e4;ups=ups.filter(()=>false);sent=[];X.tick();return sent};
A.equal(go(0).length,0);let r=go(1);A.equal(r.length,1);A.equal(r[0].text,'Пора: \n• Витамины\n• Вода');A.equal(go(1).length,0);
sent=[];ups=[cb(21,'z:v',clock)];X.tick();A.match(sent[0].text,/напомню в 09:31/);sent=[];ups=[cb(22,'h:w',clock)];X.tick();A.match(sent[0].text,/Сегодня: 1 из 2/);A(post(k5,E.emptyState()).state.days['2026-12-28'].w>0);
A.equal(go(29).length,0);r=go(1);A.equal(r[0].text,'Пора: Витамины');A.equal(r[0].reply_markup.inline_keyboard[0][0].callback_data,'h:v');A.equal(go(1).length,0);
clock=Date.UTC(2026,11,28,18,0);A.equal(go(0).length,1);ups=[msg(23,'/stop')];X.tick();clock=Date.UTC(2026,11,29,6,0);A.equal(go(0).length,0);
const on=E.emptyState();on.set={start:'2026-12-28',m:'',e:'',off:false,u:clock+1};post(k5,on);r=go(0);A.match(r[0].text,/Витамины\n• Зал$/);
const ill=E.emptyState();ill.sick.a={from:'2026-12-30',to:'',u:1};post(k5,ill);clock=Date.UTC(2026,11,30,6,0);A.equal(go(0).length,0);clock=t24}
// задачи текстом. Сейчас четверг, 24 декабря 2026, 21:30 по Москве
{const N=Date.UTC(2026,11,24,18,30),at=(t)=>{const r=E.parseTask(t,N);return r&&(r.err||new Date(r.t+3*36e5).toISOString().slice(0,16)+' '+r.x)};
for(const [t,want] of [
['завтра в 18:30 позвонить врачу','2026-12-25T18:30 Позвонить врачу'],['Поставь задачу на 22:15 выключить духовку','2026-12-24T22:15 Выключить духовку'],
['поставь задачу позвонить маме в 9','2026-12-25T09:00 Позвонить маме'],['напомни мне в 7 вечера полить цветы','2026-12-25T19:00 Полить цветы'],
['через 20 минут снять бельё','2026-12-24T21:50 Снять бельё'],['через час чай','2026-12-24T22:30 Чай'],['через полчаса чай','2026-12-24T22:00 Чай'],['через 2 часа и 15 минут чай','2026-12-24T23:45 Чай'],
['в пятницу в 10 к врачу','2026-12-25T10:00 К врачу'],['в четверг в 10:00 к врачу','2026-12-31T10:00 К врачу'],['31 декабря в 23:00 шампанское','2026-12-31T23:00 Шампанское'],['5 января в 12 ч гости','2027-01-05T12:00 Гости'],
['28.12 в 14.30 стоматолог','2026-12-28T14:30 Стоматолог'],['купить еды на 2 человека завтра в 18:00','2026-12-25T18:00 Купить еды на 2 человека'],['послезавтра в 8 утра анализы','2026-12-26T08:00 Анализы'],['сделай уроки в 23:00','2026-12-24T23:00 Сделай уроки'],
['сегодня в 10 чай','past'],['завтра позвонить','time'],['напомни позвонить','time'],['в 25:00 чай','clock'],['31.02 в 10:00 чай','date'],['каждый день в 9 таблетки','repeat'],['привет',null],['через 3 дня в 10:00 отчёт','2026-12-27T10:00 Отчёт']]) A.equal(at(t),want,t);
clock=N;const last=()=>sent.at(-1),run=()=>{sent=[];X.tick();ups=[];return sent};ups=[{update_id:24,message:{text:'сегодня в 22:00 таблетка',date:N/1000,chat:{id:5,type:'private'}}}];run();A.match(last().text,/^Записал: Таблетка\nСегодня в 22:00\. Напомню за 5 минут/);
clock=N+24*6e4;A.equal(run().length,0);clock=N+25*6e4;A.equal(run()[0].text,'Скоро, в 22:00: Таблетка');A.equal(run().length,0);clock=N+30*6e4;const g=run();A.equal(g[0].text,'Пора: Таблетка');const pid=g[0].reply_markup.inline_keyboard[0][1].callback_data;A.equal(run().length,0);
ups=[cb(25,pid,clock)];run();A.match(last().text,/напомню в 22:30/);clock+=29*6e4;A.equal(run().length,0);clock+=6e4;const d=run()[0];ups=[msg(26,'/tasks')];run();A.match(last().text,/1\. Таблетка/);ups=[cb(27,d.reply_markup.inline_keyboard[0][0].callback_data,clock)];run();A.equal(last().text,'Готово: Таблетка');
ups=[msg(28,'через 3 минуты чай')];run();A.match(last().text,/Напомню в срок/);clock+=3*6e4;A.equal(run()[0].text,'Пора: Чай');clock=t24}
// разговор с ботом. Четверг, 24 декабря, 12:00
{clock=Date.UTC(2026,11,24,9);let id=100;ups=[cb(id++,'wipe',clock)];X.tick();ups=[msg(id++,'/start')];X.tick();const k6=sent.at(-1).reply_markup.inline_keyboard[0][0].url.split('#k=')[1];
const S6=()=>post(k6,E.emptyState()).state,say=t=>{clock+=1000;sent=[];ups=[msg(id++,t)];X.tick();return sent.at(-1)},btn=(m,re)=>{const b=m.reply_markup.inline_keyboard.flat().find(b=>re.test(b.text));A(b,re+' нет в '+JSON.stringify(m));return press(b.callback_data)},press=d=>{clock+=1000;sent=[];ups=[cb(id++,d,clock)];X.tick();return sent.at(-1)},has=(m,re)=>(A.match(m.text,re),m);
const task=re=>Object.values(S6().tasks).find(a=>re.test(a.x)),msk=t=>new Date(t+3*36e5).toISOString().slice(5,16),hab=re=>Object.values(S6().habits).find(a=>re.test(a.name));
has(say('добавь привычку Зарядка в 9:00'),/Добавил привычку[\s\S]*Зарядка, каждый день[\s\S]*09:00/);say('добавь привычку Витамины');say('добавь привычку Зал 3 раза в неделю');has(say('каждый понедельник в 10 планёрка'),/Планёрка, по дням: Пн[\s\S]*10:00/);has(say('пить таблетки каждый день в 8:30'),/Пить таблетки, каждый день/);
A.equal(hab(/Зал/).per,3);{let z=press('H:'+Object.entries(S6().habits).find(([i,a])=>/Зал/.test(a.name))[0]);has(z,/3 раза в неделю, дни любые/);z=btn(z,/Пн/);z=btn(z,/Ср/);has(btn(z,/Пт/),/по дням: Пн, Ср, Пт/);A.deepEqual([hab(/Зал/).wd,hab(/Зал/).per],[[1,3,5],3]);has(say('сегодня'),/Сегодня отдых: Планёрка \(пн\), Зал \(завтра\)/)}A.deepEqual([hab(/План/).wd,hab(/План/).per],[[1],1]);
has(say('сделал зарядку'),/Отметил: Зарядка[\s\S]*Сегодня: 1 из 3/);has(say('выпила витамины'),/Отметил: Витамины/);has(say('сходил в зал'),/Отметил: Зал/);has(say('сделал зарядку'),/Уже отмечено: Зарядка/);has(say('сними зарядку'),/Снял отметку: Зарядка/);has(say('Всё сделано'),/Сегодня: 3 из 3, день засчитан/);
let m=say('Сегодня');m=btn(m,/✅ Зарядка/);A(m.reply_markup.inline_keyboard.flat().some(b=>b.text.startsWith('⬜️ Зарядка')));btn(m,/⬜️ Зарядка/);
has(say('завтра в 18:30 позвонить врачу'),/^Записал: Позвонить врачу\nЗавтра в 18:30/);has(say('перенеси врача на 19:00'),/Перенёс: Позвонить врачу\nЗавтра в 19:00/);m=has(say('перенеси врача'),/На какое время/);has(say('завтра в 10'),/Завтра в 10:00/);
m=say('мои задачи');m=btn(m,/1\. Позвонить/);m=btn(m,/\+1 час/);A.equal(msk(task(/врач/).t),'12-25T11:00');m=btn(m,/\+1 день/);A.equal(msk(task(/врач/).t),'12-26T11:00');btn(m,/Другое время/);has(say('12:30'),/26 декабря в 12:30/);m=press('t:'+Object.keys(S6().tasks)[0]);btn(m,/Изменить текст/);has(say('Стоматолог'),/Исправил: Стоматолог/);
has(say('напомни купить хлеб'),/«Купить хлеб»\. Во сколько/);has(btn(sent.at(-1),/18:00/),/Записал: Купить хлеб\nСегодня в 18:00/);has(say('завтра забрать посылку'),/«Забрать посылку», завтра/);has(say('15:20'),/Забрать посылку\nЗавтра в 15:20/);
has(say('купил хлеб'),/Готово: Купить хлеб/);has(btn(sent.at(-1),/Вернуть/),/Сегодня в 18:00/);has(say('удали задачу хлеб'),/Удалил: Купить хлеб/);has(say('нужно полить цветы'),/Записать задачу «Полить цветы»/);has(say('в 7 вечера встреча с Олей'),/Записал: Встреча с Олей\nСегодня в 19:00/);say('полить цветы');has(say('давай в 8 вечера'),/Записал: Полить цветы\nСегодня в 20:00/);say('завтра такси');has(say('в 6'),/Такси\nЗавтра в 06:00/);has(say('я очень устал'),/Бывает/);has(say('ты кто'),/Я бот/);has(say('почему небо синее'),/Не понял/);
m=has(say('Напоминания'),/Утром, список дел: 08:30[\s\S]*Зарядка: 09:00/);m=btn(m,/Утром/);has(btn(m,/07:30/),/список дел: 07:30/);A.equal(S6().set.m,'07:30');m=btn(sent.at(-1),/Вечером/);btn(m,/Другое время/);has(say('20.15'),/Вечером[^\n]*20:15/);m=btn(sent.at(-1),/Витамины/);m=btn(m,/\+ 12:00/);m=btn(m,/Другое время/);has(say('9 и 21:30'),/09:00, 12:00, 21:30/);m=btn(sent.at(-1),/Убрать 12:00/);m=btn(m,/✅ Вс/);A.deepEqual([hab(/Вит/).at,hab(/Вит/).wd],[['09:00','21:30'],[1,2,3,4,5,6]]);m=btn(m,/Убрать привычку/);A(hab(/Вит/).to);btn(m,/Вернуть/);A(!hab(/Вит/).to);
has(say('статистика'),/В темпе: 1 день[\s\S]*Этот месяц:\nДней в темпе: 1 из 1\nОтметок: 2 из 2 \(100%\)/);has(say('как дела?'),/рекорд/);has(say('что осталось?'),/Сегодня: 2 из 2/);has(say('что у меня завтра?'),/Распорядок на завтра/);has(say('привет'),/^Привет/);has(say('спасибо!'),/Пожалуйста/);has(say('что ты умеешь'),/Пиши обычными/);
m=has(say('Распорядок'),/Распорядок на сегодня/);m=btn(m,/Расставить/);has(m,/Советую так[\s\S]*Зал, Пн, Ср, Пт/);has(btn(m,/Поставить/),/Готово[\s\S]*Распорядок/);A.deepEqual([hab(/Зал/).at,hab(/Зал/).wd],[['18:30'],[1,3,5]]);has(say('как делать зарядку?'),/Когда: 09:00[\s\S]*1\. Плечи[\s\S]*Если нет сил[\s\S]*Важно/);has(say('что сейчас делать?'),/^(Сейчас|Дальше)/);has(say('как дела'),/рекорд/);
// весь день одним сообщением
m=has(say('вот мой день: в 13:30 обед, в 14 созвон напомни за час и за 10 минут, с 15 до 16 врач, вечером в 7 позвонить маме, выпить таблетку в 21:15 без напоминания, купить соль'),/Понял так:\n\nСегодня, 24 декабря\n13:30  Обед\n14:00  Созвон, напомню за час и за 10 минут\n15:00  Врач \(до 16:00\)\n19:00  Позвонить маме\n21:15  Выпить таблетку, без напоминания\n\nБез времени: Купить соль/);
has(say('врач в 16:30'),/Поправил[\s\S]*16:30  Врач/);has(say('убери обед'),/^Убрал[\s\S]*Сегодня, 24 декабря\n14:00/);m=has(say('соль в 18'),/18:00  Соль/);A(!/Без времени/.test(m.text));has(say('магазин в 17:20 напомни за полчаса'),/17:20  Магазин, напомню за 30 минут/);has(say('на завтра'),/Завтра, 25 декабря/);m=btn(sent.at(-1),/На сегодня/);has(m,/Сегодня, 24/);
has(btn(m,/^Записать/),/Записал, задач: 6\.[\s\S]*Распорядок на сегодня[\s\S]*14:00  Созвон/);A.deepEqual([task(/Созвон/).r,task(/таблетку/).q,task(/маме/).r],[[60,10],1,undefined]);has(say('ок'),/Хорошо/);
// напоминания с разным запасом
{const at=(h,mi)=>Date.UTC(2026,11,24,h-3,mi),c0=clock,go=t=>{clock=t;sent=[];ups=[];X.tick();return sent.map(x=>x.text).filter(x=>/Созвон|Магазин|таблетку/.test(x))};A.deepEqual(go(at(12,59)),[]);A.deepEqual(go(at(13,1)),['Скоро, в 14:00: Созвон']);A.deepEqual(go(at(13,30)),[]);A.deepEqual(go(at(13,50)),['Скоро, в 14:00: Созвон']);A.deepEqual(go(at(14,0)),['Пора: Созвон']);A.deepEqual(go(at(14,1)),[]);A.deepEqual(go(at(16,50)),['Скоро, в 17:20: Магазин']);A.deepEqual(go(at(17,20)),['Пора: Магазин']);A.deepEqual(go(at(21,20)),[]);clock=c0}
m=has(say('завтра в 15 нотариус, напомни за день и за час'),/Записал: Нотариус\nЗавтра в 15:00\. Напомню за день, за час и в срок|Записал: Нотариус\nЗавтра в 15:00/);A.deepEqual(task(/Нотариус/).r,[1440,60]);m=btn(m,/Изменить/);m=btn(m,/Когда напоминать/);btn(m,/За 30 минут/);A.deepEqual(task(/Нотариус/).r,[1440,60,30]);btn(sent.at(-1),/Не напоминать/);A.equal(task(/Нотариус/).q,1);
has(say('напомни в 22 и в 23 выпить воды'),/22:00  Выпить воды\n23:00  Выпить воды/);say('отмена');has(say('вот мой день'),/Расскажи свой день/);m=has(say('в 9 зарядка, в 22 чистка зубов'),/09:00  Зарядка, привычка/);m=btn(m,/Каждый день/);has(m,/Каждый день\n09:00  Зарядка, привычка\n22:00  Чистка зубов/);has(say('да'),/Записал, привычек: 2/);A.deepEqual(hab(/Чистка/).at,['22:00']);say('убери привычку чистка');press('hd:'+Object.entries(S6().habits).find(([i,a])=>/Чистка/.test(a.name))[0]);
say('сними зарядку');say('сними витамины');has(say('сделал зарядку и выпил витамины'),/Отметил: (Зарядка, Витамины|Витамины, Зарядка)/);
// живая речь
say('добавь привычку Растяжка в 9:00');const at1=re=>hab(re).at.join();has(say('поменяй время растяжки на 8:00'),/Поменял время/);A.equal(at1(/Раст/),'08:00');has(say('напоминай про растяжку в 20:30'),/Поправил/);A.equal(at1(/Раст/),'08:00,20:30');has(say('не напоминай про растяжку'),/Больше не напоминаю/);A.equal(at1(/Раст/),'');
say('завтра в 16 окулист');has(say('ошибка, не в 16 а в 17'),/Перенёс: Окулист\nЗавтра в 17:00/);has(say('окулиста перенеси на послезавтра в 12'),/26 декабря в 12:00/);has(say('перенеси окулиста на 13:00'),/26 декабря в 13:00/);has(say('когда окулист?'),/Окулист: 26 декабря в 13:00/);has(say('завтра'),/Распорядок на завтра/);A(!/С прошлых дней/.test(sent.at(-1).text));has(say('окулист'),/^Окулист\n26/);say('удали окулиста');
has(say('йога по вторникам и четвергам в 19:00'),/Йога, по дням: Вт, Чт[\s\S]*19:00/);has(say('напоминай разминку каждые 3 часа'),/09:00, 12:00, 15:00, 18:00, 21:00/);has(say('по будням в 7:15 гимнастика'),/Гимнастика, по дням: Пн, Вт, Ср, Чт, Пт[\s\S]*07:15/);
has(say('напомни через 5 минут'),/О чём напомнить/);has(say('выключить плиту'),/Записал: Выключить плиту\nСегодня/);has(say('напомни вечером полить цветы'),/Полить цветы\nСегодня в 19:00/);has(say('5 января в 10 утра к зубному'),/К зубному\n5 января 2027 в 10:00/);
has(say('не курю с 20 декабря'),/«Не курю»: уже 4 дня/);has(say('сколько дней я не курю'),/^Не курю: 4 дня/);has(btn(say('я сорвался'),/Не курю/),/начали заново/);A(Object.values(S6().habits).find(h=>h.name==='Не курю').best>4*864e5-9e5);has(say('сколько дней я не болею'),/^Без болезни/);A.equal(S6().sick&&Object.keys(S6().sick).length,0);
has(say('я сделал все кроме зала'),/Отметил всё/);has(say('что я сегодня сделал'),/Сегодня сделано: /);has(say('спокойной ночи'),/Спокойной ночи/);has(say('завтра не работаю'),/Не понял/);
{const c0=clock,one=x=>{say(x);return sent[0]};clock=Date.UTC(2026,11,24,20,12);has(one('я не болею уже 13 часов'),/Записал\. Без болезни: 13 часов, начало: сегодня в 10:1\d/);A.equal(S6().set.healthy,'2026-12-24');has(one('сколько я не болею'),/^Без болезни: 13 часов/);has(one('не болею с 20 декабря в 10:00'),/Без болезни: 4 дня, начало: 20 декабря в 10:00/);has(one('не болею с 10 утра'),/13 часов, начало: сегодня в 10:00/);has(one('не болею 5 дней'),/Без болезни: 5 дней/);has(one('не болею'),/так держать/);clock=c0;}
has(say('удали все задачи'),/Удалить все задачи/);
for(const x of['растяжка','йога','разминк','гимнастика'])press('hd:'+Object.entries(S6().habits).find(([i,a])=>a.name.toLowerCase().startsWith(x)&&!a.to)[0]);
has(say('я заболел'),/Поправляйся[\s\S]*Болеешь 1-й/);has(say('я выздоровел'),/возвращением/);has(say('не сделал зарядку'),/Ничего страшного/);say('отмена');has(say('вчера.. 32 в 25:99'),/не бывает/);for(const t of['?','😀','123','в','на 5','...','через','31 февраля','я','каждый','удали','перенеси','добавь привычку','сделал','не','в 5 5 5','a'.repeat(3000),'<b>x</b> & "','/abc','привычка','напомни']){const r=say(t);A(r&&r.text&&!/не так|undefined|null|NaN/.test(r.text),t+' -> '+(r&&r.text))}say('отмена');
// задача с сайта приходит боту, итоги видны
{const z=S6();z.tasks.s1={x:'С сайта',t:clock+3*6e4,u:clock+9e5};post(k6,z);clock+=3*6e4;sent=[];ups=[];X.tick();A.equal(sent.at(-1).text,'Пора: С сайта');has(btn(sent.at(-1),/Сделано/),/Готово: С сайта/);A(task(/С сайта/).done>0)}
// быстрый режим: включается вместе с опубликованной версией, повторы не дублируются, при сбое выключается
P.HOOKT='0';liveVer=vm.runInContext('VER',X);clock+=11*6e4;ups=[];X.tick();A.match(hook,/AB-c\/exec\?hook=[0-9a-f]{40}$/);calls=[];X.tick();A(!calls.includes('getUpdates'));
const hk=(up,k=hook.split('hook=')[1])=>X.doPost({parameter:{hook:k},postData:{contents:JSON.stringify(up)}});sent=[];const u1=msg(id++,'статистика');A.equal(hk(u1),'ok');hk(u1);A.equal(sent.length,1);hk(msg(id++,'статистика'),'0'.repeat(40));A.equal(sent.length,1);
hookInfo={url:'https://old/exec?hook=1'};clock+=11*6e4;X.tick();A.match(hook,/AB-c\/exec\?hook=/);A(calls.includes('deleteWebhook'));hookInfo={pending_update_count:2,last_error_date:clock/1000+660};clock+=11*6e4;X.tick();A.equal(hook,'');A(calls.includes('getUpdates'));hookInfo={};liveVer=0;clock=t24}
// без изменений синхронизация не занимает таблицу
{const L=X.LockService.getScriptLock;let n=0;X.LockService.getScriptLock=()=>{n++;return L()};const q=post(r2.k,E.emptyState()).state;n=0;post(r2.k,q);post(r2.k,E.emptyState());A.equal(n,0);q.set={...q.set,name:'Аня',u:clock+1};A.equal(post(r2.k,q).state.set.name,'Аня');A.equal(n,1);X.LockService.getScriptLock=L}
// копии раз в 12 часов
sheets.length=1;P.COPY='0';const t0=clock;X.tick();X.tick();A.equal(sheets.length,2);A.match(sheets[1].getName(),/^Копия 2026-12-24 \d\d-\d\d$/);clock+=11*36e5;X.tick();A.equal(sheets.length,2);
for(let i=0;i<16;i++){clock+=12*36e5+1;X.tick()}A.equal(sheets.length,15);
const kk=cells[Object.keys(cells).find(r=>cells[r][2]==='5')][1];A(sheets.slice(1).every(s=>s.getRange(1,1,s.getLastRow(),1).getDisplayValues().some(r=>r[0]===kk)));ups=[cb(30,'wipe',clock)];X.tick();A.equal(post(kk,s).err,'nokey');A(sheets.every(s=>!s.getRange(1,1,Math.max(1,s.getLastRow()),1).getDisplayValues().some(r=>r[0]===kk)));clock=t0;
console.log('all ok');
