import test from "node:test";
import assert from "node:assert/strict";
import {monthWeeks,addDays,occurrences,assignTimedLanes,assignAllDayLanes,timedConflictIds,timedConflictPairs,overlapWith,validateEvent} from "../calendar.js";
const e=(id,startDate,endDate,startTime="09:00",endTime="10:00",extra={})=>({id,title:id,startDate,endDate,startTime,endTime,repeat:"none",allDay:false,priority:"normal",...extra});
test("el mes incluye todas sus fechas y siete columnas",()=>{const w=monthWeeks("2027-01-11",1);assert.equal(w[0][0],"2026-12-28");assert.equal(w.at(-1).at(-1),"2027-01-31");assert.ok(w.every(x=>x.length===7))});
test("sumar días atraviesa meses correctamente",()=>assert.equal(addDays("2027-01-31",1),"2027-02-01"));
test("evento de día completo abarcará cuatro fechas inclusivas",()=>{let out=occurrences([e("a","2027-01-11","2027-01-14","09:00","10:00",{allDay:true,priority:"high"})],"2027-01-11","2027-01-17");let {lanes}=assignAllDayLanes(out,["2027-01-11","2027-01-12","2027-01-13","2027-01-14","2027-01-15","2027-01-16","2027-01-17"]);assert.equal(lanes[0][0].from,0);assert.equal(lanes[0][0].to,3)});
test("los tres carriles de prioridad no se superponen y cuentan excedentes",()=>{let input=["low","normal","high","normal"].map((p,i)=>e(String(i),"2027-01-11","2027-01-14","09:00","10:00",{allDay:true,priority:p}));let {lanes,overflow}=assignAllDayLanes(input,["2027-01-11","2027-01-12","2027-01-13","2027-01-14","2027-01-15","2027-01-16","2027-01-17"]);assert.equal(lanes[0][0].priority,"high");assert.equal(lanes[1][0].priority,"normal");assert.equal(lanes[2][0].priority,"normal");assert.equal(overflow[0],1);assert.equal(overflow[4],0)});
test("coincidencias horarias usan carriles separados",()=>{let a=e("a","2027-01-11","2027-01-11","10:00","12:00"),b=e("b","2027-01-11","2027-01-11","11:00","13:00"),c=e("c","2027-01-11","2027-01-11","13:00","14:00");let z=assignTimedLanes([a,b,c],"2027-01-11");assert.equal(z[0].laneCount,2);assert.equal(z[1].lane,1);assert.equal(z[2].laneCount,1);assert.equal(overlapWith(b,c),false);assert.equal(overlapWith(a,b),true)});
test("evento nocturno ocupa dos días sin duplicar su identidad",()=>{let a=e("a","2027-01-11","2027-01-12","23:00","02:00");let b=assignTimedLanes([a],"2027-01-12");assert.equal(b[0].minuteStart,0);assert.equal(b[0].minuteEnd,120)});
test("recurrencia semanal, excepciones y fecha de fin",()=>{let a=e("r","2027-01-04","2027-01-04","09:00","10:00",{repeat:"weekly",until:"2027-01-25",exceptions:["2027-01-11"]});let o=occurrences([a],"2027-01-01","2027-02-10");assert.deepEqual(o.map(x=>x.startDate),["2027-01-04","2027-01-18","2027-01-25"])});
test("valida fin posterior al inicio",()=>{assert.ok(validateEvent(e("a","2027-01-11","2027-01-11","12:00","11:00")));assert.equal(validateEvent(e("a","2027-01-11","2027-01-12","23:00","01:00")),"")});

test("avisos de coincidencia se limitan al periodo y excluyen día completo y citas consecutivas",()=>{
 const a=e("a","2027-01-11","2027-01-11","10:00","12:00"),b=e("b","2027-01-11","2027-01-11","11:00","13:00"),c=e("c","2027-01-11","2027-01-11","13:00","14:00");
 const all=e("all","2027-01-11","2027-01-14","00:00","23:59",{allDay:true});
 const x=e("x","2027-01-12","2027-01-13","23:00","02:00"),y=e("y","2027-01-13","2027-01-13","01:30","03:00");
 const items=[a,b,c,all,x,y];assert.deepEqual([...timedConflictIds(items,"2027-01-11","2027-01-11")].sort(),["a","b"]);
 assert.equal(timedConflictIds(items,"2027-01-12","2027-01-12").size,0);
 assert.deepEqual([...timedConflictIds(items,"2027-01-13","2027-01-13")].sort(),["x","y"]);
});

test("pares de coincidencia identifican ambos eventos y su intersección exacta",()=>{
 const a=e("a","2027-01-11","2027-01-11","10:00","12:00"),b=e("b","2027-01-11","2027-01-11","11:00","13:00"),c=e("c","2027-01-11","2027-01-11","11:30","11:45"),d=e("d","2027-01-11","2027-01-11","13:00","14:00");
 const res=timedConflictPairs([a,b,c,d],"2027-01-11","2027-01-11");
 assert.equal(res.length,3);assert.deepEqual(res.map(p=>[p.first.id,p.second.id,p.start,p.end]),[["a","b",660,720],["a","c",690,705],["b","c",690,705]]);
 const night=e("n","2027-01-11","2027-01-12","23:00","02:00"),midnight=e("m","2027-01-12","2027-01-12","01:30","03:00");
 const [pair]=timedConflictPairs([night,midnight],"2027-01-12","2027-01-12");
 assert.equal(pair.start,90);assert.equal(pair.end,120);assert.equal(pair.first.id,"n");assert.equal(pair.second.id,"m");
});

test("barras mensuales: una fiesta de un día no desplaza toda la semana",async()=>{
 const {assignMonthlyAllDayLanes}=await import("../calendar.js");
 const week=Array.from({length:7},(_,i)=>addDays("2027-01-11",i));
 const long=e("long",week[0],week[6],"00:00","23:59",{allDay:true,priority:"low"});
 const short=e("short",week[3],week[3],"00:00","23:59",{allDay:true,priority:"normal"});
 const {lanes}=assignMonthlyAllDayLanes([long,short],week);
 assert.deepEqual(lanes[0].map(x=>[x.id,x.from,x.to]),[["long",0,2],["short",3,3],["long",4,6]]);
 assert.deepEqual(lanes[1].map(x=>[x.id,x.from,x.to]),[["long",3,3]]);
});
test("posibles duplicados se identifican en calendarios distintos sin borrar ni fusionar",async()=>{
 const {duplicateIds}=await import("../calendar.js");
 const a={...e("a","2027-01-11","2027-01-11","08:00","09:00"),title:"Clase de teoría",calendarId:"one"};
 const b={...a,id:"b",calendarId:"two",title:"Clase de teoria"};
 const c={...a,id:"c",calendarId:"three",title:"Otra cita"};
 assert.deepEqual([...duplicateIds([a,b,c])].sort(),["a","b"]);
});
