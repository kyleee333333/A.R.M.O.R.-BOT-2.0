'use strict';
/*
 * RTSP -> MJPEG bridge for RTSP-only IP cameras such as the V380 Pro.
 * Browsers cannot play RTSP, so ffmpeg pulls the stream and re-encodes it as
 * JPEG frames, served as multipart MJPEG (the format the dashboard <img> uses).
 * All viewers share ONE ffmpeg process: it starts with the first viewer, stops
 * a few seconds after the last one leaves, and restarts itself if the camera drops.
 */
const { spawn } = require('child_process');

let FFMPEG = process.env.FFMPEG_PATH || '';
if (!FFMPEG) { try { FFMPEG = require('ffmpeg-static'); } catch { FFMPEG = 'ffmpeg'; } }

const BOUNDARY = 'armorframe';
const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);

function withCredentials(url, username, password) {
  if (!username && !password) return url;
  try {
    const u = new URL(url);
    if (u.username || u.password) return url; // already inside the URL
    u.username = username; u.password = password;
    return u.toString();
  } catch { return url; }
}

// Never show the camera password in logs or on /api/camera/status.
function redact(text) { return String(text).replace(/(\w+:\/\/)[^@\s/]*@/g, '$1***@'); }

function createRtspCamera({ url, username = '', password = '', fps = 10, width = 640 }) {
  const source = withCredentials(url, username, password);
  const safeSource = redact(source);
  const viewers = new Set();
  let proc = null, buffer = Buffer.alloc(0), lastFrame = null, lastFrameAt = 0;
  let restartTimer = null, stopTimer = null, backoff = 2000, lastError = '';

  function start() {
    if (proc) return;
    const args = ['-loglevel', 'error', '-rtsp_transport', 'tcp', '-timeout', '5000000', '-i', source,
      '-an', '-vf', `fps=${fps},scale=${width}:-2`, '-q:v', '6', '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1'];
    proc = spawn(FFMPEG, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    buffer = Buffer.alloc(0);
    proc.stdout.on('data', onData);
    proc.stderr.on('data', (d) => { lastError = redact(d.toString().trim().split('\n').pop()); });
    proc.on('error', (err) => {
      lastError = err.code === 'ENOENT' ? 'ffmpeg not found. Run "npm install" (installs ffmpeg-static) or install ffmpeg.' : err.message;
      console.error('[camera]', lastError);
    });
    proc.on('close', (code) => {
      proc = null;
      if (code) console.error(`[camera] ffmpeg exited (${code}): ${lastError}`);
      if (viewers.size > 0 && !restartTimer) {
        restartTimer = setTimeout(() => { restartTimer = null; start(); }, backoff);
        backoff = Math.min(backoff * 2, 30000);
      }
    });
    console.log('[camera] RTSP stream from', safeSource);
  }

  function stop() {
    clearTimeout(restartTimer); restartTimer = null;
    if (proc) { proc.kill('SIGKILL'); proc = null; }
  }

  function onData(chunk) {
    buffer = Buffer.concat([buffer, chunk]);
    let s = buffer.indexOf(SOI);
    while (s !== -1) {
      const e = buffer.indexOf(EOI, s + 2);
      if (e === -1) break;
      broadcast(Buffer.from(buffer.subarray(s, e + 2)));
      buffer = buffer.subarray(e + 2);
      s = buffer.indexOf(SOI);
    }
    if (buffer.length > 5 * 1024 * 1024) buffer = Buffer.alloc(0);
  }

  function writeFrame(res, frame) {
    if (res.writableNeedDrain) return; // slow viewer: drop this frame
    res.write(`--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
    res.write(frame); res.write('\r\n');
  }

  function broadcast(frame) {
    lastFrame = frame; lastFrameAt = Date.now(); backoff = 2000; lastError = '';
    for (const res of viewers) writeFrame(res, frame);
  }

  function stream(req, res) {
    res.writeHead(200, {
      'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Connection: 'close'
    });
    viewers.add(res);
    clearTimeout(stopTimer);
    if (lastFrame && Date.now() - lastFrameAt < 3000) writeFrame(res, lastFrame); // instant first picture
    start();
    req.on('close', () => {
      viewers.delete(res);
      if (viewers.size === 0) stopTimer = setTimeout(() => { if (viewers.size === 0) stop(); }, 5000);
    });
  }

  function snapshot(req, res) {
    if (!lastFrame || Date.now() - lastFrameAt > 10000) {
      return res.status(503).json({ ok: false, error: 'No recent camera frame. Open the live view first.', detail: lastError || null });
    }
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }).send(lastFrame);
  }

  function status() {
    return { mode: 'rtsp', running: Boolean(proc), viewers: viewers.size,
      online: Boolean(lastFrame) && Date.now() - lastFrameAt < 5000,
      lastFrameAt: lastFrameAt ? new Date(lastFrameAt).toISOString() : null, error: lastError || null };
  }

  process.on('exit', stop);
  return { stream, snapshot, status, stop };
}

module.exports = { createRtspCamera };
