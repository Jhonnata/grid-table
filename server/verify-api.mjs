import assert from 'node:assert/strict';
import {writeFile, mkdir} from 'node:fs/promises';
import {request} from 'node:http';

const api = process.env.GRID_API_URL || 'http://localhost:3000';
const runId = `audit-${crypto.randomUUID()}`;
const activityIds = [];
let courseId;
let tasks = [];
try {
  const external = await fetch(`${api}/courses?_page=1&_per_page=1`, {headers: {Origin: 'https://outside.example'}});
  assert.equal(external.status, 403, 'External browser origins must be denied');
  // Fetch can normalize/replace Host; use a raw HTTP request for this check.
  const rebindingStatus = await new Promise((resolve, reject) => {
    const req = request(`${api}/courses?_page=1&_per_page=1`, {headers: {Host: 'outside.example'}}, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal(rebindingStatus, 403, 'Unexpected Host must be denied');
  const local = await fetch(`${api}/courses?_page=1&_per_page=1`, {headers: {Origin: 'http://localhost:4300'}});
  assert.equal(local.status, 200);
  const created = await fetch(`${api}/courses`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: runId})});
  assert.equal(created.status, 201);
  courseId = (await created.json()).id;
  tasks = Array.from({length: 20}, (_, i) => [
    fetch(`${api}/courses/${courseId}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({[`auditField${i}`]: i})}).then(async response => {assert.ok(response.ok); await response.arrayBuffer();}),
    fetch(`${api}/gridActivities`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({tableKey: runId, rowId: courseId, parentRowId: '', author: 'Auditoria', text: `Gravação ${i}`, createdAt: new Date().toISOString()})}).then(async response => {
      assert.equal(response.status, 201);
      activityIds.push((await response.json()).id);
    }),
  ]).flat();
  await Promise.all(tasks);
  const row = await (await fetch(`${api}/courses/${courseId}`)).json();
  for (let i = 0; i < 20; i++) assert.equal(row[`auditField${i}`], i);
  const history = await (await fetch(`${api}/gridActivities?tableKey=${encodeURIComponent(runId)}`)).json();
  assert.equal(history.length, 20);
  const result = {result: 'PASS', externalOrigin: external.status, externalHost: rebindingStatus, localOrigin: local.status, concurrentWrites: 40, persistedFields: 20, persistedActivities: history.length};
  await mkdir('tmp/grid-table-validation', {recursive: true});
  await writeFile('tmp/grid-table-validation/api-security-concurrency.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await Promise.allSettled(tasks);
  for (const id of activityIds) await fetch(`${api}/gridActivities/${id}`, {method: 'DELETE'});
  if (courseId) await fetch(`${api}/courses/${courseId}`, {method: 'DELETE'});
}
