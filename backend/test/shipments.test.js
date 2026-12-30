// Read-only contract checks against a running stack with the project seed data.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const base = process.env.API_ORIGIN || 'http://127.0.0.1:5000';

async function list(query = '', expectedStatus = 200) {
  const response = await fetch(base + '/api/v1/shipments' + query);
  assert.equal(response.status, expectedStatus, query);
  assert.match(response.headers.get('content-type'), /application\/json/);
  return response.json();
}

test('the default page has a bounded size and only table fields', async () => {
  const result = await list();
  assert.deepEqual(Object.keys(result).sort(), ['items', 'limit', 'page', 'total']);
  assert.equal(result.page, 1);
  assert.equal(result.limit, 25);
  assert.ok(result.total > result.limit);
  assert.equal(result.items.length, result.limit);
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item).sort(),
      ['_id', 'priority', 'status', 'trackingNumber', 'updatedAt', 'weightKg']);
  }
});

test('status totals, stable order and page boundaries', async () => {
  let sum = 0;
  for (const status of ['pending', 'in_transit', 'delivered', 'cancelled']) {
    const first = await list('?status=' + status + '&limit=10');
    const second = await list('?status=' + status + '&page=2&limit=10');
    const combined = await list('?status=' + status + '&limit=20');
    assert.equal(second.total, first.total);
    assert.equal(second.page, 2);
    assert.equal(second.limit, 10);
    assert.equal(second.items.length, 10);
    assert.deepEqual([...first.items, ...second.items], combined.items);
    assert.ok(combined.items.every(item => item.status === status));
    const ids = combined.items.map(item => item._id);
    assert.deepEqual(ids, [...new Set(ids)].sort());
    const beyond = await list('?status=' + status + '&limit=10&page=' + (Math.ceil(first.total / 10) + 1));
    assert.deepEqual(beyond.items, []);
    assert.equal(beyond.total, first.total);
    sum += first.total;
  }
  assert.equal(sum, (await list()).total);
});

test('malformed queries return JSON errors', async () => {
  for (const query of ['page=0', 'page=-1', 'page=abc', 'page=1.5', 'limit=',
    'limit=101', 'limit=-5', 'limit=25abc', 'page=1&page=2', 'status=lost',
    'status=pending&status=delivered', 'status[x]=pending', 'page=9007199254740991']) {
    const body = await list('?' + query, 400);
    assert.equal(typeof body.error, 'string', query);
    assert.ok(body.error.length > 0);
  }
});
