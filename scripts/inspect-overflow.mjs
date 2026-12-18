import { chromium } from 'playwright';
const base = 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors=[];
page.on('pageerror', e=>errors.push(e.message));
page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()) });
await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: 'Sign in with demo Property Owner account' }).click();
await page.waitForURL(/dashboard/); await page.waitForTimeout(700);
for (const route of ['/owner/documents','/owner/dashboard','/owner/properties','/owner/payments','/owner/maintenance','/owner/finance']) {
  await page.goto(base + route, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(700);
  const overflow = await page.evaluate(() => {
    const vw = window.innerWidth;
    const items = [...document.querySelectorAll('*')].filter(el => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return r.width > 0 && (r.right > vw + 1 || r.left < -1) && style.position !== 'fixed';
    }).slice(0, 15).map(el => ({
      tag: el.tagName, cls: (el.className && typeof el.className === 'string') ? el.className.slice(0,120) : '', text: (el.textContent||'').trim().slice(0,80), right: Math.round(el.getBoundingClientRect().right), width: Math.round(el.getBoundingClientRect().width), sw: el.scrollWidth, cw: el.clientWidth
    }));
    return { doc: document.documentElement.scrollWidth, vw, items };
  });
  console.log('\n', route, 'doc=', overflow.doc, 'vw=', overflow.vw);
  console.log(JSON.stringify(overflow.items, null, 1));
  await page.screenshot({ path: `screenshots/owner${route.replaceAll('/','-')}-desktop.png`, fullPage: false });
}
console.log('ERRORS', errors.slice(0,5));
await browser.close();
