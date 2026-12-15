const {test,expect}=require('@playwright/test');const {fixture}=require('../fixture.cjs');
test('Eliminar programación limpia la agenda y actualiza el contador',async({page})=>{
 const {c,db}=fixture();
 db.put('schedule','s',{type:'Servicios',count:1,period:'month',days:[1,2,3,4,5],each:true,barbers:['b'],active:true,start:'10:00',end:'18:00',window:15,fixed:[]});
 db.put('slot','late',{schedule:'s',barber:'b',date:'2026-12-10',time:'10:00',until:'10:15',type:'Servicios',status:''});
 db.put('slot','other',{schedule:'other',barber:'c',date:'2026-12-10',time:'11:00',until:'11:15',type:'Limpieza',status:''});
 await page.addInitScript(()=>sessionStorage.setItem('nub.session','a'));
 await page.route('https://api.example.test/test',async route=>{let json;try{json={ok:true,data:c.dispatch_(db,JSON.parse(route.request().postData()))};}catch(e){json={ok:false,error:e.message}}await route.fulfill({json})});
 await page.goto('/');await page.getByLabel('Período').fill('2026-12');
 await expect(page.getByRole('button',{name:'Controles · 2'})).toBeVisible();
 await page.getByRole('button',{name:'Administración',exact:true}).click();await page.getByRole('button',{name:'Programación',exact:true}).click();
 await page.getByRole('button',{name:'Eliminar',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();
 await expect(page.getByRole('button',{name:'Controles · 1'})).toBeVisible();await page.getByRole('button',{name:'Controles · 1'}).click();
 await expect(page.getByText('Servicio en horario · b')).toHaveCount(0);await expect(page.getByText('Limpieza · c')).toBeVisible();
});
