// ARMOR BOT telemetry deployment update
import { getStore } from "@netlify/blobs";

const KEY = "latest";
const ONLINE_WINDOW_MS = 10000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });

function numberIn(value, min, max) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

function boolOrNull(value) {
  if (value === null || value === undefined) return null;
  if (value === true || value === 1 || value === "true") return true;
  if (value === false || value === 0 || value === "false") return false;
  return null;
}

function normalize(payload) {
  const water = payload.water || {};
  const power = payload.power || {};
  const stability = payload.stability || {};
  const quality = payload.waterQuality || {};
  const gps = payload.gps || {};
  const camera = payload.camera || {};
  const diagnostics = payload.diagnostics || {};

  return {
    stationId: String(payload.stationId || "ARMOR-01").slice(0, 80),
    timestamp: new Date().toISOString(),
    water: {
      depthM: numberIn(water.depthM, 0, 8),
      lowWet: boolOrNull(water.lowWet),
      mediumWet: boolOrNull(water.mediumWet),
      highWet: boolOrNull(water.highWet),
    },
    power: {
      batteryPercent: numberIn(power.batteryPercent, 0, 100),
      batteryVoltage: numberIn(power.batteryVoltage, 0, 100),
      solarWatts: numberIn(power.solarWatts, 0, 10000),
      chargeState: power.chargeState == null ? null : String(power.chargeState).slice(0, 40),
    },
    stability: {
      pitchDeg: numberIn(stability.pitchDeg, -90, 90),
      rollDeg: numberIn(stability.rollDeg, -90, 90),
    },
    waterQuality: {
      ph: numberIn(quality.ph, 0, 14),
      dissolvedOxygenMgL: numberIn(quality.dissolvedOxygenMgL, 0, 30),
      turbidityNtu: numberIn(quality.turbidityNtu, 0, 4000),
    },
    gps: {
      latitude: numberIn(gps.latitude, -90, 90),
      longitude: numberIn(gps.longitude, -180, 180),
      satellites: numberIn(gps.satellites, 0, 99),
      rssiDbm: numberIn(gps.rssiDbm, -200, 0),
      snrDb: numberIn(gps.snrDb, -50, 50),
      radio: gps.radio == null ? null : String(gps.radio).slice(0, 80),
    },
    camera: { online: camera.online === true },
    diagnostics: {
      temperatureC: numberIn(diagnostics.temperatureC, -50, 100),
      waterDistanceCm: numberIn(diagnostics.waterDistanceCm, 0, 1000),
      floatSwitchActive: boolOrNull(diagnostics.floatSwitchActive),
      rainCount: numberIn(diagnostics.rainCount, 0, 1000000000),
      dissolvedOxygenVoltage: numberIn(diagnostics.dissolvedOxygenVoltage, 0, 5),
      phVoltage: numberIn(diagnostics.phVoltage, 0, 5),
      turbidityVoltage: numberIn(diagnostics.turbidityVoltage, 0, 5),
    },
  };
}

function statusFor(telemetry) {
  const water = telemetry.water;
  const hasDepth = water.depthM !== null;
  const hasFloat = [water.lowWet, water.mediumWet, water.highWet].some(v => v !== null);
  if (!hasDepth && !hasFloat) return "waiting";
  if ((hasDepth && water.depthM >= 5.6) || water.highWet === true) return "critical";
  if ((hasDepth && water.depthM >= 3.2) || water.mediumWet === true) return "warning";
  return "normal";
}

export default async (request) => {
  // Initialize Blobs inside the function so Netlify runtime credentials are available.
  const store = getStore({ name: "armor-bot-telemetry", consistency: "strong" });
  if (request.method === "GET") {
    try {
      const saved = await store.get(KEY, { type: "json", consistency: "strong" });
      if (!saved || !saved.receivedAt || Date.now() - saved.receivedAt > ONLINE_WINDOW_MS) {
        return json({ type: "status", demo: false, deviceOnline: false, serverTime: new Date().toISOString() });
      }

      const status = statusFor(saved.telemetry);
      return json({
        type: "telemetry",
        demo: false,
        deviceOnline: true,
        telemetry: saved.telemetry,
        status,
        alarm: { visual: status === "warning" || status === "critical", acoustic: status === "critical" },
        serverTime: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Telemetry read failed:", error);
      return json({ ok: false, error: "Could not read telemetry storage." }, 500);
    }
  }

  if (request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405);
  }

  const expectedKey = process.env.DEVICE_API_KEY;
  if (!expectedKey) {
    return json({ ok: false, error: "Device API key is not configured on Netlify." }, 503);
  }
  if (request.headers.get("x-api-key") !== expectedKey) {
    return json({ ok: false, error: "Unauthorized device request." }, 401);
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ ok: false, error: "Send telemetry as application/json." }, 415);
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON request body." }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json({ ok: false, error: "The request body must be a JSON object." }, 400);
  }

  const telemetry = normalize(payload);
  try {
    const receivedAt = Date.now();
    await store.setJSON(KEY, { telemetry, receivedAt });
    const status = statusFor(telemetry);
    return json({
      ok: true,
      receivedAt: new Date(receivedAt).toISOString(),
      status,
      alarm: { visual: status === "warning" || status === "critical", acoustic: status === "critical" },
    });
  } catch (error) {
    console.error("Telemetry write failed:", error);
    return json({ ok: false, error: "Could not save telemetry." }, 500);
  }
};

export const config = { path: "/api/telemetry" };
