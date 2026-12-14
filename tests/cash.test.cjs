const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('Caja transforma 32% en bruto y aplica comisión y asegurado',()=>{
 const {c,db,call}=fixture();db.put('cash','b',{cell:'K36',guarantee:40000});
 let captured;c.SpreadsheetApp={openById:id=>({getSheets:()=>[],getSheetByName:name=>({getRange:cell=>{captured=[id,name,cell];return {getValue:()=>32000,getDisplayValue:()=>'32000'};}})})};
 let result=c.summary_(db,'b','2026-12');assert.equal(result.plan.revenue,100000);assert.equal(result.payout,32000);assert.equal(result.total,40000);assert.equal(captured[1],'DICIEMBRE26');
 call('a','rule',{month:'2026-12',rules:{...c.rules,base:36}});result=c.summary_(db,'b','2026-12');assert.equal(result.payout,32000);
 call('a','cashSource',{year:'2027',spreadsheet:'abcd12345678901234567890',tabs:Array.from({length:12},(_,i)=>'Mes '+(i+1))});
 assert.equal(c.summary_(db,'b','2027-02').plan.revenue,100000);assert.equal(captured[1],'Mes 2');
});
test('Una caja sin acceso muestra error y no reutiliza facturación anterior',()=>{
 const {c,db}=fixture();db.put('cash','b',{cell:'I36'});db.put('plan','b/2026-12',{days:20,revenue:500});c.SpreadsheetApp={openById:()=>{throw Error('403')}};
 const result=c.summary_(db,'b','2026-12');assert.equal(result.plan.revenue,null);assert.match(result.cashError,/permisos/);
});

test('Detecta pestañas por mes y año del archivo configurado',()=>{
 const {c,db,call}=fixture();db.put('cash','b',{cell:'I36'});
 let selected;const sheet={getName:()=> 'ENERO27',getRange:()=>({getValue:()=>32000,getDisplayValue:()=>'32000'})};
 c.SpreadsheetApp={openById:id=>{selected=id;return {getSheets:()=>[sheet],getSheetByName:()=>null}}};
 call('a','cashSource',{year:'2027',spreadsheet:'abcd12345678901234567890'});
 assert.equal(c.summary_(db,'b','2027-01').plan.revenue,100000);assert.equal(selected,'abcd12345678901234567890');
 assert.equal(c.summary_(db,'b','2027-02').plan.revenue,null);
});
