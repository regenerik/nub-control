const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Los cuatro bonos siguen las cantidades mensuales programadas por barbero',()=>{
 const {c,db}=fixture(),counts={Limpieza:4,Ingresos:2,Servicios:6,Reseñas:1};
 for(const [type,count] of Object.entries(counts))db.put('schedule',type,{type,count,period:'month',days:[1,2,3,4,5,6],each:true,barbers:['b'],active:true});
 const clean=Object.fromEntries(c.clean.map(k=>[k,'Cumple']));
 const answers={Limpieza:{...clean,critica:'No'},Ingresos:{resultado:'Cumple'},Servicios:{estado:'En horario'},Reseñas:{valida:'Sí'}};
 for(const [type,count] of Object.entries(counts))for(let i=0;i<count;i++)db.put('report',type+i,{barber:'b',date:'2026-12-10',type,status:'Completado',answers:answers[type]});
 assert.equal(c.summary_(db,'b','2026-12').rate,40);
 db.put('report','Servicios0',{barber:'b',date:'2026-12-10',type:'Servicios',status:'Completado',answers:{estado:'Atrasado'}});
 assert.equal(c.summary_(db,'b','2026-12').rate,39);
 assert.equal(c.summary_(db,'c','2026-12').rate,32);
});
test('Categorías con controles pendientes o sin programación no otorgan el bono',()=>{
 const {c}=fixture(),r=c.result_([{type:'Reseñas',status:'Completado',answers:{valida:'Sí'}}],c.rules,{}, {Ingresos:1,Servicios:1,Limpieza:1,Reseñas:2});
 assert.equal(r.rate,32);assert.equal(r.stats[3].target,2);assert.equal(r.covered,false);
});
