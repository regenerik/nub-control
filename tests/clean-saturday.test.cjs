const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('El sábado usa su franja y los registros existentes conservan la franja original',()=>{
 const {db,c,call}=fixture();
 call('a','schedule',{type:'Limpieza',days:[5,6],count:1,window:15,start:'10:00',end:'18:00',period:'day',fixed:['16:00'],saturday:{start:'09:00',end:'13:00',fixed:['10:00']},barbers:['b'],each:true,active:true});
 c.generate_(db,'2026-12-11',()=>0);c.generate_(db,'2026-12-12',()=>0);
 assert.equal(db.list('slot').find(s=>s.date==='2026-12-11').time,'16:00');assert.equal(db.list('slot').find(s=>s.date==='2026-12-12').time,'10:00');
});
test('La hora de envío proviene del servidor y se mantiene al corregir',()=>{
 const {db,call}=fixture();const input={requestId:'reloj',type:'Servicios',barber:'b',date:'2026-12-11',time:'09:00',answers:{estado:'En horario'},submittedAt:'2000-01-01'};
 call('r','report',input);const report=db.get('report','reloj');assert.equal(report.time,'09:00');assert.notEqual(report.submittedAt,'2000-01-01');
 call('a','report',{...input,id:'reloj',time:'09:05',reason:'Corrección'});assert.equal(db.get('report','reloj').submittedAt,report.submittedAt);
});
