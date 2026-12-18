import { chromium } from 'playwright';
const base='http://127.0.0.1:5173';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1440,height:1000}}); const page=await ctx.newPage();
const errors=[]; page.on('pageerror',e=>errors.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error') errors.push('CONSOLE '+m.text().slice(0,400))});
async function login(label){ await page.goto(base+'/login',{waitUntil:'domcontentloaded'}); await page.getByRole('button',{name:`Sign in with demo ${label} account`}).click(); await page.waitForURL(/dashboard/); await page.waitForTimeout(700); }
async function logout(){ await page.getByRole('button',{name:'Open account menu'}).click(); await page.getByRole('banner').getByRole('button',{name:'Sign out'}).click(); await page.waitForURL(/login/); await page.waitForTimeout(400); }
await login('Property Owner');
await page.goto(base+'/owner/agreements?new=1',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(1200);
await page.getByLabel('Monthly rent (₹)').fill('25000');
await page.getByRole('button',{name:/Send to tenant/}).click(); await page.waitForTimeout(1200);
console.log('owner created agreement drawer?', await page.getByText('Agreement details').count());
await page.keyboard.press('Escape');
await logout();
await login('Tenant');
await page.goto(base+'/user/documents',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
const pendingCard = page.locator('article').filter({hasText:'Pending Tenant Review'}).first();
console.log('tenant pending card', await pendingCard.count());
await pendingCard.getByRole('button',{name:/Review/}).click(); await page.waitForTimeout(500);
console.log('accept buttons', await page.getByRole('button',{name:'Accept terms'}).count());
await page.getByRole('button',{name:'Accept terms'}).click(); await page.waitForTimeout(300);
await page.getByRole('button',{name:'Accept terms'}).last().click(); await page.waitForTimeout(900);
console.log('accepted?', await page.getByText('Terms accepted').count());
// after accept, signature button should show
console.log('record signature available', await page.getByRole('button',{name:/Record demo signature/}).count());
if(await page.getByRole('button',{name:/Record demo signature/}).count()){
  await page.getByRole('button',{name:/Record demo signature/}).click(); await page.waitForTimeout(300);
  await page.getByRole('button',{name:/Record demo signature/}).last().click(); await page.waitForTimeout(900);
  console.log('signature toast', await page.getByText('Signature recorded in demo').count());
}
// notification mark all
await page.goto(base+'/user/dashboard',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(700);
await page.getByRole('button',{name:/Notifications/}).click(); await page.waitForTimeout(400);
console.log('bell panel open', await page.getByText('Mark all read').count());
const unreadBefore = await page.locator('button[aria-label^="Notifications"] span').first().textContent().catch(()=>null);
await page.getByRole('button',{name:'Mark all read'}).click(); await page.waitForTimeout(500);
console.log('marked read', await page.getByText('You\'re all caught up').count());
// mobile overflow sweep
await page.setViewportSize({width:390,height:844});
for (const route of ['/user/dashboard','/user/discover','/user/my-property','/user/enquiries','/user/payments','/user/maintenance','/user/documents','/user/settings']) {
  await page.goto(base+route,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(500);
  const dims = await page.evaluate(()=>({doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,vw:innerWidth,visibleOverflow:[...document.querySelectorAll('main *')].filter(el=>{const r=el.getBoundingClientRect();const s=getComputedStyle(el);return s.opacity!=='0'&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.right>innerWidth+2&&!el.closest('.table-shell')&&!el.closest('.no-scrollbar')}).slice(0,3).map(el=>el.tagName+' '+String(el.className).slice(0,70))}));
  console.log('MOBILE',route,dims);
}
// unauthorized role check
await page.goto(base+'/owner/dashboard',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(500);
console.log('unauthorized URL', page.url());
console.log('ERRORS', errors.length?errors:'none');
await browser.close();
