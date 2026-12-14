const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Cambio de año congela la comisión y reinicia el mes siguiente',()=>{
 const {c,db}=fixture();c.rollover_(db,'2026-12-31T23:55');
 const clean=Object.fromEntries(c.clean.map(k=>[k,'Cumple']));
 for(const [type,answers] of Object.entries({Ingresos:{resultado:'Cumple'},Servicios:{estado:'En horario'},Limpieza:{...clean,critica:'No'},Reseñas:{valida:'Sí'}})){
  db.put('schedule',type,{type,count:1,period:'month',days:[1,2,3,4,5,6],each:true,barbers:['b'],active:true});
  db.put('report',type,{barber:'b',date:'2026-12-31',type,status:'Completado',answers});
 }
 c.nowLocal_=()=> '2027-01-01T00:05';c.rollover_(db,'2027-01-01T00:05');
 assert.equal(db.get('close','b/2026-12').summary.rate,40);assert.equal(c.summary_(db,'b','2027-01').rate,32);
 db.put('report','later',{barber:'b',date:'2027-01-01',type:'Ingresos',status:'Completado',answers:{resultado:'No cumple'}});
 assert.equal(c.summary_(db,'b','2026-12').rate,40);assert.equal(c.summary_(db,'b','2027-01').rate,32);
 c.rollover_(db,'2027-01-01T01:00');assert.equal(db.list('close').filter(x=>x.id==='b/2026-12').length,1);
});
test('La semana se reinicia al comenzar otro mes',()=>{
 const {c,db}=fixture(),rule={id:'weekly',period:'week',count:2,days:[0,1,2,3,4,5,6],each:true};
 db.put('slot','dec',{schedule:'weekly',date:'2026-12-31',barber:'b',status:''});
 assert.equal(c.quantityToday_(rule,'2027-01-01',[{id:'b'}],db,()=>0),1);
});
