const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const requests=[];
  const historyResponses=[];
  page.on('response',response=>{if(response.request().method()==='POST'&&new URL(response.url()).pathname==='/gridActivities'&&response.ok()) historyResponses.push(response.json().then(item=>`${new URL(response.url()).origin}/gridActivities/${item.id}`))});
  page.on('request',request=>{if(request.url().includes('localhost:3000')) requests.push(`${request.method()} ${request.url()}`)});
  try{
    const navigationStart=performance.now();
    await page.goto(process.env.GRID_DEMO_URL||'http://localhost:4300/?api=json-server',{waitUntil:'domcontentloaded'});
    const grid=page.locator('grid-table[data-demo="remote"]');
    await grid.locator('cdk-row.ngt-data-row').first().waitFor();
    const interactiveMs=performance.now()-navigationStart;
    const domRows=await grid.locator('cdk-row.ngt-data-row').count();
    const domCells=await grid.locator('cdk-row.ngt-data-row cdk-cell').count();
    const editStart=performance.now();
    const name=grid.locator('cdk-row.ngt-data-row .cdk-column-name grid-text-cell').first();
    await name.dblclick();
    const originalName=await name.locator('input').inputValue();
    await name.locator('input').fill(`Benchmark ${Date.now()}`);
    const responsePromise=page.waitForResponse(response=>response.request().method()==='PATCH'&&/\/courses\/[^/]+$/.test(new URL(response.url()).pathname));
    const [response]=await Promise.all([responsePromise,name.locator('input').press('Enter')]);
    assert.ok(response.ok(),`PATCH failed: ${response.status()}`);
    const editRoundTripMs=performance.now()-editStart;
    const metrics={interactiveMs,editRoundTripMs,domRows,domCells,apiRequests:requests.length,uniqueRequests:new Set(requests).size};
    assert.ok(domRows<=20,JSON.stringify(metrics));
    assert.ok(interactiveMs<10000,JSON.stringify(metrics));
    assert.ok(editRoundTripMs<5000,JSON.stringify(metrics));
    const restored=await page.request.patch(response.url(),{data:{name:originalName}});
    assert.ok(restored.ok(),'Restore benchmark row');
    console.log(JSON.stringify({result:'PASS',metrics,requests},null,2));
  }finally{
    for(const url of await Promise.all(historyResponses)) await page.request.delete(url);
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
