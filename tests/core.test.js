const fs=require('fs'),vm=require('vm'),A=require('assert');
let clock=Date.UTC(2026,11,24,9,0);class FD extends Date{constructor(...a){a.length?super(...a):super(clock)}static now(){return clock}}
// имитация Google Apps Script
const cells={};const P={TOKEN:'t',SITE:'https://x.github.io/v'};let sent=[],ups=[];
const sh={getLastRow:()=>Math.max(0,...Object.keys(cells).map(Number)),getMaxRows:()=>9,getMaxColumns:()=>9,deleteRow(r){delete cells[r]},
 getRange(r,c,h=1,w=1){const o={setNumberFormat:()=>o,setValue(v){return o.setValues([[v]])},setValues(v){v.forEach((x,i)=>x.forEach((y,j)=>{(cells[r+i]??=[])[c+j]=String(y)}));return o},getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>cells[r+i]?.[c+j]??'')),getDisplayValues(){return o.getValues()}};return o}};
const X={Date:FD,console,JSON,Math,Object,
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>P[k]??null,setProperty:(k,v)=>P[k]=v})},
 SpreadsheetApp:{create:()=>({getSheets:()=>[sh],getId:()=>'id'}),openById:()=>({getSheets:()=>[sh]}),flush(){}},
 ScriptApp:{getProjectTriggers:()=>[],newTrigger:()=>({timeBased:()=>({everyMinutes:()=>({create(){}})})})},Logger:{log(){}},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 ContentService:{MimeType:{},createTextOutput:t=>({setMimeType:()=>t})},
 Utilities:{getUuid:()=>'u'+Math.random(),DigestAlgorithm:{},computeDigest:(a,s)=>[...require('crypto').createHash('sha256').update(s).digest()].map(b=>b>127?b-256:b)},
 UrlFetchApp:{fetch(u,o){const m=u.split('/').pop(),b=JSON.parse(o.payload);let r={ok:true,result:{username:'b'}};if(m=='getUpdates'){r.result=ups.filter(x=>x.update_id>=b.offset)}if(m=='sendMessage')sent.push(b);return{getContentText:()=>JSON.stringify(r),getResponseCode:()=>200}}}};
vm.createContext(X);vm.runInContext(fs.readFileSync('bot/Code.gs','utf8')+';globalThis.E={emptyState,mark,tempo,health,setSick,broken,restore,freezesLeft,merge,score,mskDay,editHabit,habitsOn}',X);const E=X.E;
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
console.log('all ok');
