# Shipment list performance

The baseline is commit `1958e98` on `main`. All measurements used local Docker containers. The deployed site received no test traffic. The API and React stage limited responses to one page while still loading the full collection in Node.js. The final stage moved filtering, projection and pagination into MongoDB.

## API measurements

Median elapsed milliseconds to read the full response body. Each measurement included one warm-up request that the table excludes. The default request has no query string. The filtered request uses `?status=in_transit&page=2&limit=25` in every stage.

| Shipments | Request | Concurrent requests | Baseline | API and React | Final |
| ---: | --- | ---: | ---: | ---: | ---: |
| 15,000 | Default | 1 | 98.29 | 49.54 | 5.09 |
| 15,000 | Default | 4 | 351.12 | 174.11 | 9.18 |
| 15,000 | Filtered | 1 | 65.30 | 59.65 | 2.90 |
| 100,000 | Default | 1 | 806.46 | 507.03 | 14.94 |
| 100,000 | Default | 4 | 2,800.07 | 1,716.49 | 19.53 |
| 100,000 | Filtered | 1 | 382.37 | 415.96 | 4.69 |

The 15,000-shipment tests used 20 requests per scenario through the frontend proxy. The 100,000-shipment tests used eight requests per scenario directly against an isolated backend with the same code. The isolated MongoDB 7 instance used temporary in-memory storage and the original seed generator with only the shipment count increased. Compare stages within each row. This short benchmark does not predict production tail latency.

| Default response | Baseline body | API and React body | Final body |
| ---: | ---: | ---: | ---: |
| 15,000 shipments | 6,155,598 bytes | 3,997 bytes | 3,997 bytes |
| 100,000 shipments | 41,037,050 bytes | 3,998 bytes | 3,998 bytes |

The smaller default response is intentional. The original request returned every shipment, and React rendered up to 1,000. The dashboard now requests and displays 25. The filtered test compares 25 matching rows in every stage. Its body shrank from 10,340 to 4,040 bytes on the 15,000-shipment dataset because the API selects only the table fields.

## Browser measurements

Median milliseconds from clicking Shipments on the loaded Home screen to the first table rows, or clicking Next to the first changed row. Headless Chrome used a new browser context per run against the 15,000-shipment stack. The check waited one animation frame after detecting rows. Network shaping applied after the Home screen loaded with zero added latency.

| Action | Runs | Baseline | API and React | Final |
| --- | ---: | ---: | ---: | ---: |
| Open Shipments, unrestricted | 5 | 202 | 104 | 42 |
| Open Shipments, 10 Mbps | 3 | 5,109 | 113 | 41 |
| Next, unrestricted | 5 | 67 | 83 | 33 |
| Next, 10 Mbps | 3 | 64 | 100 | 32 |

Next originally used data already in the browser. It now requests one page, so real network round-trip time will affect it. The browser keeps the old page visible during a page change. A changed filter resets to page 1 and clears rows for the previous status. The controls remain mounted, and a failed request offers Retry.

## API contract and database work

`GET /api/v1/shipments` accepts optional `page` (default 1), `limit` (default 25, maximum 100) and `status` (pending, in_transit, delivered or cancelled). Omit status for all shipments. Unknown or repeated parameters, invalid statuses and malformed numbers return HTTP 400 with a JSON error before database access. A valid page past the end returns HTTP 200 with an empty items array and the matching total.

The response keeps `total`, `page`, `limit` and `items`. Each row contains `_id`, `trackingNumber`, `status`, `weightKg`, `priority` and `updatedAt`. Clients that previously relied on a full export or extra document fields need to account for this change.

The original query had no explicit order. Ascending `_id` makes pagination deterministic on unchanged data and preserves the observed seed order. MongoDB uses the built-in `_id_` index for all statuses and `{ status: 1, _id: 1 }` for a single status. The server ensures the listing index exists before listening. Fresh seeds enforce the model's unique tracking number. Existing volumes retain their original tracking-number index, which can be nonunique. Do not rerun the destructive seed script to upgrade them.

MongoDB execution plans showed a full scan of 15,000 documents for the original service. In both final datasets, the first page examined 25 keys and 25 documents with or without a filter. The page and exact count run concurrently. Two costs remain.

- Page 101 with 25 rows examined 2,525 index keys and fetched 25 documents. Deep offsets still require scanning skipped keys.
- The exact unfiltered count examined 15,001 or 100,001 index keys and zero documents. Filtered counts examined 3,751 or 25,001 keys. Totals and rows are independent reads, so concurrent writes can change results between them.

Each completed request logs HTTP status, path, response size and `totalMs`. Successful list calls include validated query parameters, returned rows, `pageMs`, `countMs` and elapsed `dbMs` for both operations together. The query times overlap. Server timing excludes browser rendering and the rest of the client round trip.

## Repeat the checks

With the seeded local stack running, use Node 20 or newer from the repository root.

```sh
node sample_queries.js 3000
API_ORIGIN=http://127.0.0.1:3000 npm --prefix backend run test:api
curl -i 'http://localhost:3000/api/v1/shipments?status=in_transit&page=2&limit=25'
curl -i 'http://localhost:3000/api/v1/shipments?page=abc'
```

For a separate, already seeded large test stack, run `node sample_queries.js PORT large` using its local backend port. Never initialize the larger dataset on an existing application volume.

The read-only API tests passed on both datasets. Browser checks covered page changes, filter resets, stable table mounting, a delayed request superseded by a new filter, a simulated failure followed by retry and an empty result. The health endpoint continued to return HTTP 200.
