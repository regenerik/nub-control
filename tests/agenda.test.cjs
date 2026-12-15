const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Control vencido se puede completar y conserva la fecha original en la agenda',()=>{
 const {c,db,call}=fixture();db.put('slot','late',{date:'2026-12-10',time:'10:00',until:'10:15',barber:'b',type:'Servicios',status:''});
 call('r','report',{slot:'late',requestId:'late-report',time:'10:15',answers:{estado:'En horario'}});
 assert.equal(db.get('slot','late').status,'Completado');assert.equal(db.get('report','late-report').date,'2026-12-11');
});
test('Ausencia conserva el control y crea una reposición para el siguiente día habilitado',()=>{
 const {db,call}=fixture();db.put('schedule','s',{days:[1,2,3,4,5],start:'10:00',end:'18:00',window:15,fixed:[]});
 db.put('slot','late',{schedule:'s',date:'2026-12-11',time:'10:00',until:'10:15',barber:'b',type:'Servicios',status:''});
 call('r','postpone',{id:'late',reason:'Vacaciones',notes:'Está de vacaciones'});
 const original=db.get('slot','late'),replacement=db.list('slot').find(x=>x.replaces==='late');
 assert.equal(original.status,'Reprogramado');assert.equal(replacement.date,'2026-12-14');assert.throws(()=>call('r','postpone',{id:'late',reason:'Otro',notes:'duplicado'}));
});
test('Reposición usa el horario del sábado y evita controles superpuestos',()=>{
 const {c,db,call}=fixture();c.nowLocal_=()=> '2026-12-11T20:00';
 db.put('schedule','s',{days:[6],start:'11:30',end:'20:00',window:15,fixed:[],saturday:{start:'10:30',end:'11:00',fixed:['10:30','10:45']}});
 db.put('slot','late',{schedule:'s',date:'2026-12-11',time:'19:30',until:'19:45',barber:'b',type:'Servicios',status:''});
 db.put('slot','occupied',{date:'2026-12-12',time:'10:30',until:'10:45',barber:'b',type:'Limpieza',status:''});
 call('r','postpone',{id:'late',reason:'Otro',notes:'Ausente'});
 const replacement=db.list('slot').find(x=>x.replaces==='late');
 assert.equal(replacement.date,'2026-12-12');assert.equal(replacement.time,'10:45');assert.equal(replacement.until,'11:00');
});
test('Sin fecha en el mismo mes no modifica el control original',()=>{
 const {c,db,call}=fixture();c.nowLocal_=()=> '2026-12-31T12:00';
 db.put('schedule','s',{days:[1,2,3,4,5,6],start:'10:00',end:'18:00',window:15,fixed:[]});
 db.put('slot','late',{schedule:'s',date:'2026-12-31',time:'10:00',until:'10:15',barber:'b',type:'Servicios',status:''});
 assert.throws(()=>call('r','postpone',{id:'late',reason:'Otro',notes:'Ausente'}),/mismo mes/);
 assert.equal(db.get('slot','late').status,'');assert.equal(db.list('slot').length,1);
});
test('Oculta la hora aleatoria anticipada para recepción',()=>{
 const {db,call}=fixture();db.put('slot','future',{date:'2026-12-11',time:'11:00',until:'11:15',barber:'b',type:'Servicios',randomTime:true});
 const slot=call('r','view',{month:'2026-12'}).slots.find(s=>s.id==='future');assert.equal(slot.time,'');assert.equal(slot.randomTime,true);
});
test('Sin clientes reprograma un control grupal en día y franja válidos sin duplicar cupo',()=>{
 const {c,db,call}=fixture();c.nowLocal_=()=> '2026-12-11T12:00';
 db.put('schedule','group',{days:[1,6],start:'11:30',end:'20:00',window:15,fixed:[],saturday:{start:'10:30',end:'11:00',fixed:[]},each:false,period:'month',count:1});
 db.put('slot','original',{schedule:'group',date:'2026-12-11',time:'11:30',until:'11:45',barber:'b',type:'Servicios',status:''});
 call('a','postpone',{id:'original',reason:'Tiempo de servicio - hoy no tenía clientes',notes:''});
 const original=db.get('slot','original'),replacement=db.list('slot').find(x=>x.replaces==='original');
 assert.equal(original.status,'Reprogramado');assert.equal(replacement.date,'2026-12-12');assert.equal(replacement.barber,'b');
 assert.ok(replacement.time>='10:30'&&replacement.until<='11:00');
 assert.equal(c.quantityToday_(db.get('schedule','group'),'2026-12-14',[db.get('user','b'),db.get('user','c')],db,()=>0),0);
});
test('Otro exige descripción y no crea reposición si no hay lugar',()=>{
 const {c,db,call}=fixture();c.nowLocal_=()=> '2026-12-31T12:00';
 db.put('schedule','s',{days:[1,2,3,4,5,6],start:'10:00',end:'18:00',window:15,fixed:[]});
 db.put('slot','original',{schedule:'s',date:'2026-12-31',time:'10:00',until:'10:15',barber:'b',type:'Limpieza',status:''});
 assert.throws(()=>call('a','postpone',{id:'original',reason:'Otro',notes:''}),/Texto inválido/);
 assert.throws(()=>call('a','postpone',{id:'original',reason:'Limpieza - hoy no tenía clientes',notes:''}),/mismo mes/);
 assert.equal(db.get('slot','original').status,'');assert.equal(db.list('slot').length,1);
});
