import { chromium } from 'playwright';
const base='http://127.0.0.1:5173';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
async function login(page,label){
  await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:`Sign in with demo ${label} account`}).click();
  await page.waitForURL(/dashboard/); await page.waitForTimeout(1200);
}
const ctx=await browser.newContext({viewport:{width:1440,height:1000}}); const page=await ctx.newPage();
const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await login(page,'Admin');
await page.waitForTimeout(1800);
await page.screenshot({path:'screenshots/admin-dashboard-full.png',fullPage:true});
await page.goto(base+'/admin/users',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
console.log('users h1', await page.locator('h1').first().textContent());
await page.screenshot({path:'screenshots/admin-users.png',fullPage:false});
await page.locator('tbody tr').first().getByRole('button',{name:/View/}).click();
await page.waitForTimeout(500);
await page.screenshot({path:'screenshots/admin-user-drawer.png',fullPage:false});
await page.keyboard.press('Escape');
await page.goto(base+'/admin/properties?open=p-015',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
await page.screenshot({path:'screenshots/admin-property-drawer.png',fullPage:false});
console.log('ERRORS',errs.slice(0,10));
await ctx.close();

// owner screenshots
const octx=await browser.newContext({viewport:{width:1440,height:1000}}); const op=await octx.newPage();
await login(op,'Property Owner');
await op.goto(base+'/owner/documents',{waitUntil:'domcontentloaded'}); await op.waitForTimeout(900);
await op.screenshot({path:'screenshots/owner-documents-2.png',fullPage:false});
await op.goto(base+'/owner/agreements?new=1',{waitUntil:'domcontentloaded'}); await op.waitForTimeout(900);
await op.screenshot({path:'screenshots/owner-agreement-modal.png',fullPage:false});
await octx.close();

// tenant screenshots mobile
const tctx=await browser.newContext({viewport:{width:390,height:844}}); const tp=await tctx.newPage();
await login(tp,'Tenant');
await tp.goto(base+'/user/dashboard',{waitUntil:'domcontentloaded'}); await tp.waitForTimeout(1000);
await tp.screenshot({path:'screenshots/tenant-dashboard-mobile.png',fullPage:true});
await tp.goto(base+'/user/discover',{waitUntil:'domcontentloaded'}); await tp.waitForTimeout(900);
console.log('tenant mobile overflow', await tp.evaluate(()=>({doc:document.documentElement.scrollWidth, vw:innerWidth})));
await tp.screenshot({path:'screenshots/tenant-discover-mobile.png',fullPage:false});
await tctx.close();
await browser.close();
