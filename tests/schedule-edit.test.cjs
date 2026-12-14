const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Editar reemplaza controles futuros y conserva pendientes y completados',()=>{
 const {c,db,call}=fixture(),config={type:'Servicios',period:'day',days:[5],start:'10:00',end:'18:00',count:1,window:15,fixed:['16:30'],barbers:['b'],each:true,active:true};
 call('a','schedule',config);const schedule=db.list('schedule')[0];c.generate_(db,'2026-12-11',()=>0);
 assert.equal(db.list('slot')[0].time,'16:30');call('a','schedule',{...config,id:schedule.id,fixed:['16:47']});c.generate_(db,'2026-12-11',()=>0,'10:15');
 assert.equal(db.list('slot').filter(s=>s.status!=='Cancelado').length,1);assert.equal(db.list('slot').find(s=>!s.status).time,'16:47');
 c.nowLocal_=()=>'2026-12-11T17:00';call('a','deleteSchedule',{id:schedule.id});
 assert.equal(db.list('slot').find(s=>s.time==='16:47').status,'Cancelado');assert.equal(call('a','view',{month:'2026-12'}).schedules.length,0);
});
test('Eliminar cancela controles futuros y conserva terminados',()=>{
 const {db,call}=fixture();db.put('schedule','s',{active:true});db.put('slot','future',{schedule:'s',date:'2026-12-11',time:'11:00',status:''});db.put('slot','done',{schedule:'s',date:'2026-12-11',time:'10:00',status:'Completado'});
 call('a','deleteSchedule',{id:'s'});assert.equal(db.get('slot','future').status,'Cancelado');assert.equal(db.get('slot','done').status,'Completado');assert.throws(()=>call('r','deleteSchedule',{id:'s'}));
});

test('Eliminar quita vencidos y pendientes del contador sin alterar controles de otras programaciones',()=>{
 const {db,call}=fixture();db.put('schedule','s',{active:true});db.put('schedule','other',{active:true});
 for(const [id,schedule,date,time,status] of [['late','s','2026-12-10','10:00',''],['due','s','2026-12-11','10:10',''],['future','s','2026-12-11','12:00',''],['done','s','2026-12-10','12:00','Completado'],['otherlate','other','2026-12-10','12:00','']])db.put('slot',id,{schedule,date,time,until:'10:30',status,barber:'b',type:'Servicios'});
 call('a','deleteSchedule',{id:'s'});
 const slots=call('r','view',{month:'2026-12'}).slots;
 assert.equal(slots.filter(s=>['Pendiente','Vencido'].includes(s.status)).length,1);
 for(const id of ['late','due','future'])assert.equal(db.get('slot',id).status,'Cancelado');
 assert.equal(db.get('slot','done').status,'Completado');assert.equal(db.get('slot','otherlate').status,'');
});

test('Eliminar programación conserva reportes favorables y desfavorables para la comisión',()=>{
 const {db,c,call}=fixture();db.put('schedule','s',{active:true,type:'Servicios',period:'month',count:4,days:[1,2,3,4,5],barbers:['b'],each:true});
 for(const [id,estado] of [['good','En horario'],['bad','Atrasado']])db.put('report',id,{barber:'b',type:'Servicios',date:'2026-12-10',status:'Completado',answers:{estado}});
 db.put('slot','goodslot',{schedule:'s',status:'Completado',barber:'b',type:'Servicios',date:'2026-12-10',time:'10:00'});
 db.put('slot','pending',{schedule:'s',status:'',barber:'b',type:'Servicios',date:'2026-12-11',time:'10:00',until:'10:10'});
 call('a','deleteSchedule',{id:'s'});
 const summary=c.summary_(db,'b','2026-12');const service=summary.stats.find(s=>s.type==='Servicios');
 assert.equal(service.positive,1);assert.equal(service.negative,1);assert.equal(service.target,2);
 assert.equal(db.get('slot','goodslot').status,'Completado');assert.equal(db.get('slot','pending').status,'Cancelado');
});

test('La agenda corrige controles pendientes de programaciones eliminadas anteriormente',()=>{
 const {db,call}=fixture();db.put('schedule','s',{active:false,deleted:true});db.put('slot','late',{schedule:'s',date:'2026-12-10',time:'10:00',until:'10:15',barber:'b',type:'Servicios',status:''});
 const result=call('r','view',{month:'2026-12'});assert.equal(db.get('slot','late').status,'Cancelado');assert.equal(result.slots.filter(s=>['Pendiente','Vencido'].includes(s.status)).length,0);
});
