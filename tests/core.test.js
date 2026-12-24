const fs=require('fs'),vm=require('vm'),A=require('assert');
let clock=Date.UTC(2026,11,24,9,0);class FD extends Date{constructor(...a){a.length?super(...a):super(clock)}static now(){return clock}}
// имитация Google Apps Script
const logs=[],cells={},cache={};const P={TOKEN:'t',SITE:'https://x.github.io/v'};let sent=[],ups=[];
const mkSheet=(cells,name)=>({getName:()=>name,setName(n){name=n;return this},copyTo(){const c=mkSheet(JSON.parse(JSON.stringify(cells)),'?');sheets.push(c);return c},getLastRow:()=>Math.max(0,...Object.keys(cells).map(Number)),getMaxRows:()=>9,getMaxColumns:()=>9,deleteRow(r){const n=Math.max(...Object.keys(cells).map(Number));for(let i=r;i<n;i++)cells[i]=cells[i+1];delete cells[n]},
 getRange(r,c,h=1,w=1){const o={setNumberFormat:()=>o,setValue(v){return o.setValues([[v]])},setValues(v){v.forEach((x,i)=>x.forEach((y,j)=>{(cells[r+i]??=[])[c+j]=String(y)}));return o},getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>cells[r+i]?.[c+j]??'')),getDisplayValues(){return o.getValues()}};return o}});const sheets=[];const sh=mkSheet(cells,'Лист1');sheets.push(sh);
const X={Date:FD,console,JSON,Math,Object,
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>P[k]??null,setProperty:(k,v)=>P[k]=v})},
 SpreadsheetApp:{create:()=>({getSheets:()=>sheets,getId:()=>'id'}),openById:()=>({getSheets:()=>sheets.slice(),deleteSheet:s=>sheets.splice(sheets.indexOf(s),1)}),flush(){}},
 ScriptApp:{getProjectTriggers:()=>[],newTrigger:()=>({timeBased:()=>({everyMinutes:()=>({create(){}})})})},Logger:{log:t=>logs.push(t)},
 CacheService:{getScriptCache:()=>({get:k=>cache[k]??null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 ContentService:{MimeType:{},createTextOutput:t=>({setMimeType:()=>t})},
 Utilities:{getUuid:()=>'u'+Math.random(),DigestAlgorithm:{},Charset:{UTF_8:'u'},computeDigest:(a,s)=>[...require('crypto').createHash('sha256').update(s).digest()].map(b=>b>127?b-256:b)},
 UrlFetchApp:{fetch(u,o){const m=u.split('/').pop(),b=JSON.parse(o.payload);let r={ok:true,result:{username:'b'}};if(m=='getUpdates'){r.result=ups.filter(x=>x.update_id>=b.offset)}if(m=='sendMessage')sent.push(b);return{getContentText:()=>JSON.stringify(r),getResponseCode:()=>200}}}};
vm.createContext(X);vm.runInContext(fs.readFileSync('bot/Code.gs','utf8')+';globalThis.E={emptyState,mark,tempo,health,setSick,broken,restore,freezesLeft,merge,score,mskDay,editHabit,habitsOn,habitRun}',X);const E=X.E;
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
// копии раз в 12 часов
sheets.length=1;P.COPY='0';const t0=clock;X.tick();X.tick();A.equal(sheets.length,2);A.match(sheets[1].getName(),/^Копия 2026-12-24 \d\d-\d\d$/);clock+=11*36e5;X.tick();A.equal(sheets.length,2);
for(let i=0;i<16;i++){clock+=12*36e5+1;X.tick()}A.equal(sheets.length,15);
const kk=cells[Object.keys(cells).find(r=>cells[r][2]==='5')][1];A(sheets.slice(1).every(s=>s.getRange(1,1,s.getLastRow(),1).getDisplayValues().some(r=>r[0]===kk)));ups=[cb(30,'wipe',clock)];X.tick();A.equal(post(kk,s).err,'nokey');A(sheets.every(s=>!s.getRange(1,1,Math.max(1,s.getLastRow()),1).getDisplayValues().some(r=>r[0]===kk)));clock=t0;
console.log('all ok');
