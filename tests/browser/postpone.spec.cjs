const {test,expect}=require('@playwright/test');const {fixture}=require('../fixture.cjs');
test('El administrador reprograma un control sin clientes desde su tarjeta',async({page})=>{
 const {c,db}=fixture();
 db.put('schedule','s',{type:'Servicios',days:[1,6],start:'10:00',end:'18:00',window:15,fixed:[],active:true,barbers:['b'],each:true,period:'month',count:1});
 db.put('slot','original',{schedule:'s',date:'2026-12-11',time:'09:00',until:'09:15',barber:'b',type:'Servicios',status:''});
 await page.addInitScript(()=>sessionStorage.setItem('nub.session','a'));
 await page.route('https://api.example.test/test',async route=>{let json;try{json={ok:true,data:c.dispatch_(db,JSON.parse(route.request().postData()))};}catch(e){json={ok:false,error:e.message}}await route.fulfill({json})});
 await page.goto('/');await page.getByLabel('Período').fill('2026-12');
 const card=page.locator('article').filter({hasText:'Servicio en horario · b'});
 await expect(card.getByRole('button',{name:'Cancelar',exact:true})).toHaveCount(0);
 const postpone=card.locator('details').filter({hasText:'No se puede evaluar ahora porque…'});
 await postpone.getByText('No se puede evaluar ahora porque…').click();
 await postpone.getByLabel('Motivo').selectOption({label:'Tiempo de servicio - hoy no tenía clientes'});
 await postpone.getByRole('button',{name:'Reprogramar',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Cambio guardado');
 expect(db.get('slot','original').status).toBe('Reprogramado');
 expect(db.list('slot').filter(x=>x.replaces==='original')).toHaveLength(1);
});
