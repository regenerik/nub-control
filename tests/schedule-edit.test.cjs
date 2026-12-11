const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Editar reemplaza controles futuros y conserva pendientes y completados',()=>{
 const {c,db,call}=fixture(),config={type:'Servicios',period:'day',days:[5],start:'10:00',end:'18:00',count:1,window:15,fixed:['16:30'],barbers:['b'],each:true,active:true};
 call('a','schedule',config);const schedule=db.list('schedule')[0];c.generate_(db,'2026-12-11',()=>0);
 assert.equal(db.list('slot')[0].time,'16:30');call('a','schedule',{...config,id:schedule.id,fixed:['16:47']});c.generate_(db,'2026-12-11',()=>0,'10:15');
 assert.equal(db.list('slot').filter(s=>s.status!=='Cancelado').length,1);assert.equal(db.list('slot').find(s=>!s.status).time,'16:47');
 c.nowLocal_=()=>'2026-12-11T17:00';call('a','deleteSchedule',{id:schedule.id});
 assert.equal(db.list('slot').find(s=>s.time==='16:47').status,'');assert.equal(call('a','view',{month:'2026-12'}).schedules.length,0);
});
test('Eliminar cancela controles futuros y conserva terminados',()=>{
 const {db,call}=fixture();db.put('schedule','s',{active:true});db.put('slot','future',{schedule:'s',date:'2026-12-11',time:'11:00',status:''});db.put('slot','done',{schedule:'s',date:'2026-12-11',time:'10:00',status:'Completado'});
 call('a','deleteSchedule',{id:'s'});assert.equal(db.get('slot','future').status,'Cancelado');assert.equal(db.get('slot','done').status,'Completado');assert.throws(()=>call('r','deleteSchedule',{id:'s'}));
});
