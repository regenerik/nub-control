const {test,expect}=require('@playwright/test');const {fixture}=require('../fixture.cjs');
test('Liquidación muestra el mes actual y los cierres del barbero elegido',async({page})=>{
 const {c,db}=fixture();
 await page.addInitScript(()=>sessionStorage.setItem('nub.session','a'));
 await page.route('https://api.example.test/test',async route=>{
  const request=JSON.parse(route.request().postData());let data;
  if(request.action==='adminSettlement'){
   const first=request.data.barber==='b';
   data={barber:request.data.barber,month:'2026-12',current:{plan:{revenue:first?100000:200000},rate:first?35:32,payout:first?35000:64000},closed:[{month:first?'2026-11':'2026-10',revenue:first?50000:60000,rate:32,payout:first?16000:19200}]};
  }else data=c.dispatch_(db,request);
  await route.fulfill({json:{ok:true,data}});
 });
 await page.goto('/');await page.getByLabel('Período').fill('2026-11');
 await page.getByRole('button',{name:'Administración',exact:true}).click();
 await page.getByRole('button',{name:'Liquidación',exact:true}).click();
 await expect(page.getByRole('heading',{name:/Estado mes actual · diciembre de 2026/})).toBeVisible();
 await expect(page.getByText('noviembre de 2026',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Operación')).toHaveCount(0);
 await page.getByLabel('Barbero').selectOption('c');
 await expect(page.getByText('octubre de 2026',{exact:true})).toBeVisible();
 await expect(page.getByText('noviembre de 2026',{exact:true})).toHaveCount(0);
 await expect(page.getByText('64.000,00',{exact:false})).toBeVisible();
});
