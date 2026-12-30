// Local benchmark with Node 20+. Start the stack first.
//   node sample_queries.js 3000
//   node sample_queries.js <isolated-backend-port> large
//
// Manual checks via the frontend proxy:
// curl 'http://localhost:3000/api/v1/shipments?status=in_transit&page=2&limit=25'
// curl -i 'http://localhost:3000/api/v1/shipments?page=abc'
// curl -i 'http://localhost:3000/api/v1/shipments?limit=101'
// curl 'http://localhost:3000/api/v1/shipments?page=99999&limit=25'
const base = 'http://127.0.0.1:' + (Number(process.argv[2] || 3000)) + '/api/v1/shipments';
const large = process.argv[3] === 'large';

async function measure(query, concurrency, samples) {
  async function request() {
    const start = performance.now();
    const response = await fetch(base + query, {signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('HTTP ' + response.status);
    const bytes = (await response.arrayBuffer()).byteLength;
    return {bytes, ms: performance.now() - start};
  }

  await request();
  const results = [];
  while (results.length < samples) {
    results.push(...await Promise.all(Array.from({length: concurrency}, request)));
  }
  const times = results.map(r => r.ms).sort((a,b) => a-b);
  const median = (times[samples/2 - 1] + times[samples/2])/2;
  console.log(JSON.stringify({query, concurrency, samples, bytes: results[0].bytes,
    median: +median.toFixed(2), p95: +times[Math.ceil(samples*.95)-1].toFixed(2)}));
}

(async () => {
  console.log(base);
  const samples = large ? 8 : 20;
  await measure('', 1, samples);
  await measure('', 4, samples);
  await measure('?status=in_transit&page=2&limit=25', 1, samples);
})();
