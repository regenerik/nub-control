const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Historial muestra cierres propios y carga controles del mes solicitado',()=>{
 const {db,call}=fixture();
 db.put('close','b/2026-11',{closed:true,summary:{rate:35,payout:35000,plan:{revenue:100000}}});
 db.put('close','c/2026-10',{closed:true,summary:{rate:40,payout:80000,plan:{revenue:200000}}});
 db.put('report','own',{barber:'b',date:'2026-11-04',time:'12:00',type:'Servicios',status:'Completado',answers:{estado:'En horario'},notes:'Bien'});
 db.put('report','other',{barber:'c',date:'2026-11-04',time:'12:00',type:'Servicios',status:'Completado',answers:{estado:'Atrasado'}});
 db.put('report','invalid',{barber:'b',date:'2026-11-05',time:'12:00',type:'Servicios',status:'Invalidado',answers:{estado:'Atrasado'}});
 const months=call('b','barberHistory');assert.equal(months.length,1);assert.equal(months[0].month,'2026-11');assert.equal(months[0].revenue,100000);assert.equal(months[0].payout,35000);assert.equal(months[0].rate,35);
 const rows=call('b','barberHistoryDetails',{month:'2026-11'});assert.equal(rows.length,1);assert.equal(rows[0].id,'own');
 assert.throws(()=>call('b','barberHistoryDetails',{month:'2026-12'}),/mes anterior/);
 assert.throws(()=>call('r','barberHistory'),/Acceso denegado/);
});
test('Mes anterior sin cierre no inventa importes ni porcentaje',()=>{
 const {db,call}=fixture();db.put('report','old',{barber:'b',date:'2026-10-02',time:'11:00',type:'Servicios',status:'Completado',answers:{estado:'Atrasado'}});
 const [month]=call('b','barberHistory');assert.equal(month.month,'2026-10');assert.equal(month.closed,false);assert.equal(month.revenue,null);assert.equal(month.rate,null);
});
