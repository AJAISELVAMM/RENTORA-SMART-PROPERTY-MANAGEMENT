import { chromium } from 'playwright';
const base='http://127.0.0.1:5173';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1440,height:1000}}); const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
await page.getByRole('button',{name:'Sign in with demo Admin account'}).click(); await page.waitForURL(/dashboard/); await page.waitForTimeout(800);
await page.goto(base+'/admin/users',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(800);
const m=await page.evaluate(()=>{
 const sels=['body','main','.card','.table-shell','.data-table','header'];
 return {docW:document.documentElement.scrollWidth,bodyW:document.body.scrollWidth,vw:innerWidth,main:document.querySelector('main')?.getBoundingClientRect().toJSON(),card:[...document.querySelectorAll('.card')].slice(0,3).map(e=>e.getBoundingClientRect().toJSON()), table:document.querySelector('.data-table')?.getBoundingClientRect().toJSON(), shell:document.querySelector('.table-shell')?.getBoundingClientRect().toJSON(), header:document.querySelector('header')?.getBoundingClientRect().toJSON()};
});
console.log(JSON.stringify(m,null,2));
await browser.close();
