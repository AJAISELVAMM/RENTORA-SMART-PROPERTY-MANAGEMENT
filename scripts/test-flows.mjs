import { chromium } from 'playwright';
const base='http://127.0.0.1:5173';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const allErrors=[];
async function newPage(label){
 const ctx=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await ctx.newPage();
 page.on('pageerror',e=>allErrors.push(label+' PAGEERROR: '+e.message));
 page.on('console',m=>{if(m.type()==='error')allErrors.push(label+' CONSOLE: '+m.text().slice(0,500))});
 await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:`Sign in with demo ${label} account`}).click();
 await page.waitForURL(/dashboard/); await page.waitForTimeout(800);
 return {ctx,page};
}
function log(...a){console.log(...a)}

// ADMIN INTERACTIONS
{
 const {ctx,page}=await newPage('Admin');
 await page.goto(base+'/admin/users',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(700);
 await page.locator('tbody tr').filter({hasText:'Vikram Sethuram'}).getByRole('button',{name:/View/}).click();
 await page.waitForTimeout(400);
 await page.getByRole('button',{name:'Verify user'}).click();
 await page.waitForTimeout(500);
 log('ADMIN verify toast?', await page.getByText('User verified').count());
 await page.keyboard.press('Escape');
 await page.goto(base+'/admin/properties',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(700);
 await page.getByRole('tab',{name:/Pending Approval/}).click(); await page.waitForTimeout(400);
 const rev = page.getByRole('button',{name:/^View /}).first();
 await rev.click(); await page.waitForTimeout(500);
 const approveCount = await page.getByRole('button',{name:/Approve listing/}).count();
 log('ADMIN pending drawer approve buttons', approveCount);
 if (approveCount) { await page.getByRole('button',{name:/Approve listing/}).click(); await page.waitForTimeout(500); log('ADMIN approve toast?', await page.getByText('Listing approved').count()); }
 await ctx.close();
}

// OWNER ADD PROPERTY
{
 const {ctx,page}=await newPage('Property Owner');
 await page.goto(base+'/owner/properties/new',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(1200);
 await page.getByLabel('Property title').fill('Test 2 BHK Home in Besant Nagar');
 await page.getByLabel('Property category').selectOption('Residential');
 await page.getByLabel('Property type').selectOption('Apartment');
 await page.getByLabel('Description').fill('A well-lit sample apartment close to the beach with covered parking, lift access and a secure entrance. This listing is for automated testing.');
 await page.getByLabel('Area (sq.ft)').fill('1100');
 await page.getByLabel('Monthly rent (₹)').fill('26000');
 await page.getByLabel('Security deposit (₹)').fill('104000');
 await page.getByLabel('Maintenance charges (₹/month)').fill('1500');
 await page.getByLabel('Address').fill('12 Test Street, Besant Nagar');
 await page.getByLabel('City').fill('Chennai');
 await page.getByLabel('Pincode').fill('600090');
 await page.getByLabel('Landmark').fill('Near the beach');
 await page.locator('input[type=file][multiple]').first().setInputFiles('public/images/living-1.jpg');
 await page.waitForTimeout(2500);
 log('OWNER photo upload queue visible', await page.getByText('Cover photo required').count());
 await page.getByRole('button',{name:'Submit for approval'}).first().click();
 await page.waitForTimeout(1800);
 log('OWNER after create URL', page.url());
 log('OWNER created property visible', await page.getByText('Test 2 BHK Home in Besant Nagar').count());
 log('OWNER form errors', await page.locator('.field-error').allTextContents());
 await ctx.close();
}

// OWNER PAYMENTS + AGREEMENTS
{
 const {ctx,page}=await newPage('Property Owner');
 await page.goto(base+'/owner/payments',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
 const approveBtn=page.getByRole('button',{name:'Approve payment'}).first();
 log('OWNER approve buttons', await page.getByRole('button',{name:'Approve payment'}).count());
 if (await approveBtn.count()) { await approveBtn.click(); await page.waitForTimeout(600); log('OWNER approve payment toast?', await page.getByText('Payment confirmed').count()); }
 await page.goto(base+'/owner/agreements?new=1',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(1100);
 log('AGREEMENT property value', await page.locator('#propertyId').inputValue());
 log('AGREEMENT tenant value', await page.locator('#tenantId').inputValue());
 log('AGREEMENT rent value', await page.getByLabel('Monthly rent (₹)').inputValue());
 await page.getByRole('button',{name:/Send to tenant/}).click();
 await page.waitForTimeout(1000);
 log('AGREEMENT toast?', await page.getByText('Agreement sent').count());
 log('AGREEMENT field errors', await page.locator('.field-error').allTextContents());
 await ctx.close();
}

// TENANT FAVOURITE + PAYMENT + MAINTENANCE
{
 const {ctx,page}=await newPage('Tenant');
 await page.goto(base+'/user/discover',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
 await page.getByRole('button',{name:'Save property'}).first().click(); await page.waitForTimeout(500);
 log('TENANT save toast?', await page.getByText('Saved to your shortlist').count());
 await page.goto(base+'/user/payments',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
 await page.getByRole('button',{name:/Submit payment/}).first().click(); await page.waitForTimeout(400);
 await page.getByLabel('UPI transaction reference').fill('UPI-TEST-20261212');
 await page.getByRole('button',{name:/Submit for verification/}).click(); await page.waitForTimeout(900);
 log('TENANT payment toast?', await page.getByText('Payment submitted').count());
 await page.goto(base+'/user/maintenance',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(900);
 await page.getByRole('button',{name:/Raise request/}).first().click(); await page.waitForTimeout(450);
 await page.getByLabel('Category').selectOption('AC');
 await page.getByLabel('Issue title').fill('AC remote not working');
 await page.getByLabel('Describe the issue').fill('The air conditioner remote has stopped responding even after changing batteries. Please arrange a replacement remote.');
 await page.getByRole('button',{name:'Submit complaint'}).click(); await page.waitForTimeout(900);
 log('TENANT maintenance toast?', await page.getByText('Maintenance request submitted').count());
 await ctx.close();
}

// REGISTRATION
{
 const ctx=await browser.newContext({viewport:{width:1440,height:1000}}); const page=await ctx.newPage();
 page.on('pageerror',e=>allErrors.push('REGISTER PAGEERROR: '+e.message));
 page.on('console',m=>{if(m.type()==='error')allErrors.push('REGISTER CONSOLE: '+m.text().slice(0,300))});
 await page.goto(base+'/register',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(500);
 await page.getByRole('button',{name:'Create free account'}).click(); await page.waitForTimeout(350);
 log('REGISTER errors', await page.locator('.field-error').allTextContents());
 await page.locator('#name').fill('Test Buyer');
 await page.locator('#email').fill(`test.buyer.${Date.now()}@example.com`);
 await page.locator('#phone').fill('9876543210');
 await page.locator('#password').fill('TestPass123');
 await page.locator('#confirmPassword').fill('TestPass123');
 await page.getByRole('button',{name:'Buyer'}).click();
 await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Create free account'}).click();
 await page.waitForTimeout(1300);
 log('REGISTER after submit URL', page.url());
 await ctx.close();
}

console.log('\nALL ERRORS:', allErrors.length ? allErrors : 'none');
await browser.close();
