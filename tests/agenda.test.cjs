const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Control vencido se puede completar y conserva la fecha original en la agenda',()=>{
 const {c,db,call}=fixture();db.put('slot','late',{date:'2026-12-10',time:'10:00',until:'10:15',barber:'b',type:'Servicios',status:''});
 call('r','report',{slot:'late',requestId:'late-report',time:'10:15',answers:{estado:'En horario'}});
 assert.equal(db.get('slot','late').status,'Completado');assert.equal(db.get('report','late-report').date,'2026-12-11');
});
test('Ausencia conserva el control y crea una reposición para el siguiente día habilitado',()=>{
 const {db,call}=fixture();db.put('schedule','s',{days:[1,2,3,4,5],fixed:[]});
 db.put('slot','late',{schedule:'s',date:'2026-12-11',time:'10:00',until:'10:15',barber:'b',type:'Servicios',status:''});
 call('r','postpone',{id:'late',reason:'Vacaciones',notes:'Está de vacaciones'});
 const original=db.get('slot','late'),replacement=db.list('slot').find(x=>x.replaces==='late');
 assert.equal(original.status,'Reprogramado');assert.equal(replacement.date,'2026-12-14');assert.throws(()=>call('r','postpone',{id:'late',reason:'Otro',notes:'duplicado'}));
});
test('Oculta la hora aleatoria anticipada para recepción',()=>{
 const {db,call}=fixture();db.put('slot','future',{date:'2026-12-11',time:'11:00',until:'11:15',barber:'b',type:'Servicios',randomTime:true});
 const slot=call('r','view',{month:'2026-12'}).slots.find(s=>s.id==='future');assert.equal(slot.time,'');assert.equal(slot.randomTime,true);
});
