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
