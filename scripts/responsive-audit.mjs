import { chromium } from 'playwright';
const base='http://127.0.0.1:5173';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const configs=[
 {label:'Admin', routes:['/admin/dashboard','/admin/users','/admin/properties','/admin/enquiries','/admin/payments','/admin/analytics','/admin/storage','/admin/settings']},
 {label:'Property Owner', routes:['/owner/dashboard','/owner/properties','/owner/properties/new','/owner/tenants','/owner/payments','/owner/maintenance','/owner/documents','/owner/finance','/owner/settings']},
 {label:'Tenant', routes:['/user/dashboard','/user/discover','/user/my-property','/user/enquiries','/user/payments','/user/maintenance','/user/documents','/user/settings']},
];
for (const width of [390,768,1024]) {
 console.log(`\n===== WIDTH ${width} =====`);
 for (const {label,routes} of configs) {
  const ctx=await browser.newContext({viewport:{width,height:900}}); const page=await ctx.newPage();
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:`Sign in with demo ${label} account`}).click(); await page.waitForURL(/dashboard/); await page.waitForTimeout(500);
  let overflow=[];
  for (const route of routes) {
   await page.goto(base+route,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(350);
   const d=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,vw:innerWidth}));
   if(d.doc>d.vw+1) overflow.push(`${route}(${d.doc}/${d.vw})`);
  }
  console.log(label, overflow.length?('OVERFLOW '+overflow.join(', ')):'no page overflow', errors.length?('ERRORS '+errors.slice(0,2)):'');
  if(width===390 && label!=='Admin'){
    await page.goto(base+(label==='Tenant'?'/user/payments':'/owner/properties'),{waitUntil:'domcontentloaded'}); await page.waitForTimeout(500);
    await page.screenshot({path:`screenshots/mobile-${label.replace(' ','-')}-key.png`,fullPage:false});
  }
  await ctx.close();
 }
}
await browser.close();
