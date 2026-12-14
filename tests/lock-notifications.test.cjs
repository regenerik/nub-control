const test=require('node:test'),assert=require('node:assert/strict'),{fixture}=require('./fixture.cjs');
test('El envío push no mantiene bloqueadas las operaciones y no se repite tras éxito',()=>{
 const {c,db}=fixture();let inside=false,sends=0;
 c.db_=()=>db;db.commit=()=>{};c.locked_=f=>{assert.equal(inside,false);inside=true;try{return f()}finally{inside=false}};
 db.put('device','phone',{active:true,user:'r',version:1,subscription:{endpoint:'example'}});
 db.put('slot','slot',{barber:'b',date:'2026-12-11',time:'10:00',until:'10:30',type:'Servicios',status:''});
 c.sendPush_=()=>{assert.equal(inside,false);sends++;return 201};c.tick_();c.tick_();assert.equal(sends,1);assert.ok(db.get('notice','slot/phone').sent);
});
test('Un envío fallido se puede reintentar en la siguiente ejecución',()=>{
 const {c,db}=fixture();c.db_=()=>db;db.commit=()=>{};c.locked_=f=>f();let sends=0;
 db.put('device','phone',{active:true,user:'r',version:1,subscription:{endpoint:'example'}});
 db.put('slot','slot',{barber:'b',date:'2026-12-11',time:'10:00',until:'10:30',type:'Servicios',status:''});
 c.sendPush_=()=>++sends===1?500:201;c.tick_();assert.equal(db.get('notice','slot/phone').leaseUntil,0);c.tick_();assert.equal(sends,2);assert.ok(db.get('notice','slot/phone').sent);
});
