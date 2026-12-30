const morgan = require('morgan');

module.exports = morgan((tokens, req, res) => {
  const { query, rows, timings } = res.locals;
  const totalMs = Number(tokens['total-time'](req, res));
  return JSON.stringify({
    method: req.method,
    path: req.originalUrl.split('?')[0],
    statusCode: res.statusCode,
    query,
    rows,
    bytes: Number(res.getHeader('content-length') || 0),
    ...timings,
    totalMs
  });
});
