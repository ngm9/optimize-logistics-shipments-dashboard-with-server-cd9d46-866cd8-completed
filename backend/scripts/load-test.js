// Read-only localhost benchmark for the project's seed generator. See PERFORMANCE.md.
const http = require('node:http');
const { performance } = require('node:perf_hooks');

const port = Number(process.argv[2]);
const size = Number(process.argv[3]);
if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isSafeInteger(size) || size < 1000 || size % 4) {
  throw Error('Usage: node backend/scripts/load-test.js LOCAL_API_PORT SEED_COUNT (multiple of four, >= 1000)');
}

const statuses = ['pending', 'in_transit', 'delivered', 'cancelled'];
const limit = 25;
const agent = new http.Agent({ keepAlive: true, maxSockets: 100, maxFreeSockets: 100 });

function request(page, status) {
  const path = '/api/v1/shipments?page=' + page + '&limit=' + limit + (status ? '&status=' + status : '');
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, agent, path, signal: AbortSignal.timeout(10000) }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(Error('HTTP ' + res.statusCode));
        try {
          const data = JSON.parse(body);
          const total = status ? size / 4 : size;
          if (data.page !== page || data.limit !== limit || data.total !== total || data.items.length !== limit) {
            throw Error('Unexpected page');
          }
          // The seed assigns tracking numbers sequentially and cycles the four statuses.
          const first = (page - 1) * limit;
          data.items.forEach((row, i) => {
            const n = status ? (first + i) * 4 + statuses.indexOf(status) : first + i;
            if (row.trackingNumber !== 'TRK-' + (100000 + n) || row.status !== statuses[n % 4]) {
              throw Error('Unexpected shipment');
            }
          });
          resolve();
        } catch (err) { reject(err); }
      });
    });
    req.on('error', reject);
  });
}

async function stage(users, seconds, warmup) {
  const start = performance.now();
  const startedAt = new Date().toISOString();
  const cpu = process.cpuUsage();
  const times = [];
  const errors = {};
  let seq = 0;
  async function user() {
    while (performance.now() - start < seconds * 1000) {
      const id = seq++;
      const page = 1 + (Math.floor(id / 2) % 10);
      const status = id % 2 ? statuses[(Math.floor(id / 2) + Math.floor(id / 20)) % 4] : '';
      const then = performance.now();
      try {
        await request(page, status);
        times.push(performance.now() - then);
      } catch (err) {
        errors[err.message] = (errors[err.message] || 0) + 1;
        if (seq - times.length > users + 20) throw Error('Too many failures: ' + JSON.stringify(errors));
      }
    }
  }
  await Promise.all(Array.from({ length: users }, user));
  const endedAt = new Date().toISOString();
  const elapsed = (performance.now() - start) / 1000;
  const usage = process.cpuUsage(cpu);
  times.sort((a,b) => a-b);
  const quantile = q => +times[Math.ceil(q * times.length) - 1]?.toFixed(2);
  console.log(JSON.stringify({ size, users, warmup, startedAt, endedAt, seconds: +elapsed.toFixed(3),
    attempts: seq, success: times.length, errors, rps: +(times.length / elapsed).toFixed(2),
    p50: quantile(.5), p95: quantile(.95), p99: quantile(.99), max: quantile(1),
    clientCores: +((usage.user + usage.system) / (elapsed * 1e6)).toFixed(3) }));
}

async function main() {
  await request(1, '');
  await request(2, 'delivered');
  for (const users of [10, 50, 100]) {
    await stage(users, 5, true);
    await stage(users, 60, false);
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => agent.destroy());
