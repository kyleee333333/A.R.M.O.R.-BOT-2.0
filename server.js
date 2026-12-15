'use strict';

const express = require('express');
const path = require('path');
const http = require('http');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const MAX_DEPTH_M = 8;

app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

let latest = null;
let lastDeviceAt = 0;

function statusFor(t) {
  const w = t.water || {};
  const hasDepth = w.depthM !== null && w.depthM !== undefined;
  const hasFloat = [w.lowWet, w.mediumWet, w.highWet].some(v => v !== null && v !== undefined);
  if (!hasDepth && !hasFloat) return 'waiting';
  if ((hasDepth && Number(w.depthM) >= MAX_DEPTH_M * 0.7) || w.highWet === true) return 'critical';
  if ((hasDepth && Number(w.depthM) >= MAX_DEPTH_M * 0.4) || w.mediumWet === true) return 'warning';
  return 'normal';
}

function currentFrame() {
  if (!latest || Date.now() - lastDeviceAt > 15000) {
    return { type: 'status', demo: false, deviceOnline: false, serverTime: new Date().toISOString() };
  }
  const status = statusFor(latest);
  return {
    type: 'telemetry',
    demo: false,
    deviceOnline: true,
    status,
    telemetry: latest,
    alarm: { visual: status === 'warning' || status === 'critical', acoustic: status === 'critical' },
    serverTime: new Date().toISOString()
  };
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, deviceOnline: Boolean(latest && Date.now() - lastDeviceAt <= 15000) });
});

app.get('/api/telemetry', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(currentFrame());
});

app.post('/api/telemetry', (req, res) => {
  if (!req.is('application/json')) {
    return res.status(415).json({ ok: false, error: 'Send application/json.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ ok: false, error: 'JSON object required.' });
  }
  latest = { ...req.body, timestamp: req.body.timestamp || new Date().toISOString() };
  lastDeviceAt = Date.now();
  const status = statusFor(latest);
  console.log('ESP32 telemetry received:', JSON.stringify(latest));
  res.json({
    ok: true,
    status,
    alarm: { visual: status === 'warning' || status === 'critical', acoustic: status === 'critical' },
    receivedAt: new Date(lastDeviceAt).toISOString()
  });
});


app.use('/cctv', (req, res) => {
  const upstreamPath = req.originalUrl.replace(/^\/cctv/, '') || '/';
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: 8888,
    path: upstreamPath,
    method: req.method,
    headers: { accept: req.headers.accept || '*/*' }
  }, upstreamRes => {
    res.status(upstreamRes.statusCode || 502);
    ['content-type', 'cache-control', 'content-length', 'last-modified', 'etag'].forEach(name => {
      if (upstreamRes.headers[name]) res.setHeader(name, upstreamRes.headers[name]);
    });
    upstreamRes.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).type('text/plain').send('MediaMTX is unavailable. Start the VLC relay and MediaMTX.');
  });
  upstream.end();
});

app.get('/api/camera', (req, res) => {
  res.status(503).type('text/plain').send('Camera stream is not configured on this local server.');
});

app.use(express.static(ROOT, {
  index: 'index.html',
  dotfiles: 'deny',
  setHeaders: res => res.setHeader('Cache-Control', 'no-cache')
}));

app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  res.sendFile(path.join(ROOT, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('================================');
  console.log('A.R.M.O.R. BOT 2.0 LOCAL SERVER');
  console.log('================================');
  console.log('Dashboard: http://localhost:' + PORT);
  const os = require('os');
  const interfaces = os.networkInterfaces();
  const lanAddress = Object.values(interfaces).flat().find(info => info && info.family === 'IPv4' && !info.internal)?.address;
  console.log('Network:   ' + (lanAddress ? 'http://' + lanAddress + ':' + PORT : 'LAN address unavailable'));
  console.log('ESP32 POST endpoint: /api/telemetry');
  console.log('No cloud service or API key required on your local Wi-Fi.');
});
