const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('La lectura de caja del resumen ocurre después de liberar el bloqueo',()=>{
 const {c,db}=fixture();let inside=false,calls=0;db.commit=()=>{};db.put('cash','b',{cell:'K36'});
 c.db_=()=>db;c.locked_=fn=>{assert.equal(inside,false);inside=true;try{return fn()}finally{inside=false}};
 c.caja_=(snapshot,id)=>{assert.equal(inside,false);calls++;return {revenue:id==='b'?100000:null,error:null}};
 c.ContentService={MimeType:{JSON:'JSON'},createTextOutput:body=>({setMimeType:()=>body})};
 const req=JSON.stringify({action:'view',token:'b',data:{month:'2026-12'}});
 const result=JSON.parse(c.doPost({postData:{length:req.length,contents:req}}));
 assert.equal(result.ok,true);assert.equal(calls,1);assert.equal(result.data.results.length,1);assert.equal(result.data.results[0].plan.revenue,100000);assert.equal(result.data.results[0].payout,32000);
});
test('Liquidación administrativa usa mes actual, caja fuera del candado y cierres del barbero elegido',()=>{
 const {c,db,call}=fixture();let inside=false,calls=0;db.commit=()=>{};db.put('cash','b',{cell:'K36'});
 db.put('close','b/2026-11',{closed:true,summary:{rate:35,payout:35000,plan:{revenue:100000}}});
 db.put('close','c/2026-10',{closed:true,summary:{rate:40,payout:80000,plan:{revenue:200000}}});
 assert.throws(()=>call('b','adminSettlement',{barber:'c'}),/Acceso denegado/);
 c.db_=()=>db;c.locked_=fn=>{inside=true;try{return fn()}finally{inside=false}};
 c.caja_=(snapshot,id,month)=>{assert.equal(inside,false);assert.equal(id,'b');assert.equal(month,'2026-12');calls++;return {revenue:150000,error:null}};
 c.ContentService={MimeType:{JSON:'JSON'},createTextOutput:body=>({setMimeType:()=>body})};
 const req=JSON.stringify({action:'adminSettlement',token:'a',data:{barber:'b',month:'2026-01'}});
 const result=JSON.parse(c.doPost({postData:{length:req.length,contents:req}}));
 assert.equal(result.ok,true);assert.equal(calls,1);assert.equal(result.data.month,'2026-12');assert.equal(result.data.current.plan.revenue,150000);assert.equal(result.data.current.payout,48000);
 assert.equal(result.data.closed.length,1);assert.equal(result.data.closed[0].month,'2026-11');assert.equal(result.data.closed[0].payout,35000);
});
