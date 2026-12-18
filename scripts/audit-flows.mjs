import { chromium } from 'playwright';
const base = 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });

const routes = {
  admin: ['/admin/dashboard','/admin/users','/admin/properties','/admin/enquiries','/admin/payments','/admin/analytics','/admin/storage','/admin/settings'],
  owner: ['/owner/dashboard','/owner/properties','/owner/properties/new','/owner/properties/p-001','/owner/properties/p-001/edit','/owner/tenants','/owner/enquiries','/owner/payments','/owner/maintenance','/owner/maintenance?view=ai','/owner/inspections','/owner/documents','/owner/agreements','/owner/agreements?new=1','/owner/finance','/owner/settings'],
  tenant: ['/user/dashboard','/user/discover','/user/properties/p-002','/user/my-property','/user/enquiries','/user/payments','/user/maintenance','/user/documents','/user/settings','/user/saved','/user/payments'],
  buyer: ['/user/dashboard','/user/discover','/user/properties/p-006','/user/my-property','/user/enquiries','/user/saved','/user/documents','/user/settings','/user/payments','/user/maintenance'],
};
const labels = { admin: 'Admin', owner: 'Property Owner', tenant: 'Tenant', buyer: 'Buyer' };

for (const [role, list] of Object.entries(routes)) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('CONSOLE: ' + msg.text()); });
  page.on('pageerror', (err) => errors.push('PAGEERROR: ' + err.message));
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: `Sign in with demo ${labels[role]} account` }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForTimeout(1000);
  console.log(`\n=== ${role.toUpperCase()} logged in at ${page.url()} ===`);
  for (const route of list) {
    const before = errors.length;
    await page.goto(base + route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(role === 'owner' && route.includes('/properties/new') ? 900 : 550);
    const info = await page.evaluate(() => ({
      title: document.title,
      h1: document.querySelector('h1')?.textContent?.trim().slice(0, 100),
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      hasErrorPage: document.body.innerText.includes('Something went wrong') || document.body.innerText.includes('Unexpected Application Error'),
    }));
    console.log(`${route} | ${page.url().replace(base, '')} | H1="${info.h1}" | overflow=${info.scrollW > info.innerW} | newErrors=${errors.length - before}`);
    if (info.hasErrorPage) console.log('  !! ERROR PAGE TEXT PRESENT');
  }
  if (errors.length) console.log('ERRORS:', errors.slice(0, 20));
  else console.log('NO CONSOLE/PAGE ERRORS');
  await context.close();
}

// public routes
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
for (const route of ['/','/properties','/properties/p-002','/about','/contact','/login','/register','/this-does-not-exist']) {
  await page.goto(base + route, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  console.log(`public ${route} | ${await page.title()} | h1=${(await page.locator('h1').first().textContent().catch(()=>''))?.slice(0,80)}`);
}
console.log('PUBLIC ERRORS:', errors.slice(0,10));
await context.close();
await browser.close();
