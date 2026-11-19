import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createPricingHandler} from './pricing-api.mjs';
import {pricingSeed} from './pricing-seed.mjs';

test('course status and previous general are editable while current general is calculated', async () => {
  const db = {data: pricingSeed(), async write() {}};
  const handler = createPricingHandler(db);
  const server = createServer(async (req, res) => {if (!await handler(req, res)) {res.writeHead(404); res.end();}});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method, body) => {
    const response = await fetch(`${base}${path}`, {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    return {status: response.status, data: await response.json()};
  };
  try {
    const bootstrap = await (await fetch(`${base}/pricing/bootstrap`)).json();
    const course = bootstrap.courses.find(item => item.id === 'marketing');
    const status = await call('/pricing/courses/marketing', 'PATCH', {revision: course.revision, status: 'published'});
    assert.equal(status.status, 200);
    assert.equal(status.data.status, 'published');
    const offer = bootstrap.courses.find(item => item.id === 'marketing').offers.find(item => item.id === 'marketing-12');
    const previous = await call('/pricing/offers/marketing-12', 'PATCH', {...offer, previousGeneral: 800});
    assert.equal(previous.status, 200);
    assert.equal(previous.data.previousGeneral, 800);
    assert.equal(previous.data.general, 800);
    assert.equal((await (await fetch(`${base}/pricing/offers/marketing-12`)).json()).general, 800);
  } finally {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
});
