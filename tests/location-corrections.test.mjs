import test from "node:test";
import assert from "node:assert/strict";
import { checkObservation, createLocationPreparer, LocationFailure, observationFromPosition, observeBrowserLocation, requirePassedLocationCheck } from "../src/services/locationSecurity.js";
import { attendancePendingKey, createAttendanceSync } from "../src/services/attendanceSync.js";
import { createCorrectionClient } from "../src/services/correctionClient.js";
import { buildStoreLocationUpdate, locationAddressMatches, locationDraftFromCoordinates } from "../src/services/storeLocationDraft.js";
import { correctionPendingKey, createCorrectionOutbox } from "../src/services/correctionOutbox.js";

const time = Date.parse("2026-12-09T04:00:00Z");
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const scope = { userId: 7, storeId: 11 };
const policy = { requiresLocationCheck: true, radiusMeters: 100, maxAccuracyMeters: 50, maxAgeSeconds: 30 };
const observation = overrides => ({ latitude: 37.5, longitude: 127, accuracyMeters: 10, observedAt: new Date(time).toISOString(), ...overrides });
const point = overrides => ({ storeId: 11, configured: true, version: 2, policy, ...overrides });
const passed = overrides => ({ storeId: 11, checkId: id(100), passed: true, locationVersion: 2, expiresAt: new Date(time + 30000).toISOString(), ...overrides });
const ledger = overrides => ({ storeId: 11, attendanceId: null, workDate: "2026-12-09", status: "BEFORE_WORK", isCheckedIn: false, isCheckedOut: false, ...overrides });
const body = overrides => ({ requestId: id(1), storeId: 11, action: "CHECK_IN", source: "WEB", clientObservedAt: new Date(time).toISOString(), ...overrides });

test("store coordinate candidate always requires fresh confirmation and strips unrelated fields", () => {
  assert.deepEqual(locationDraftFromCoordinates({ latitude: 37.5, longitude: 127, confirmed: true, name: "candidate", category: "cafe", url: "not-used" }),
    { latitude: "37.5", longitude: "127", confirmed: false });
  assert.deepEqual(locationDraftFromCoordinates(null), { latitude: "", longitude: "", confirmed: false });
});

test("manual and device coordinate candidates use the same store request builder", () => {
  const common = { address: "saved address", savedAddress: "saved address", expectedVersion: 0 };
  const manual = { latitude: "37.5", longitude: "127", confirmed: true };
  const device = { ...locationDraftFromCoordinates(observation()), confirmed: true };
  const expected = { address: "saved address", latitude: 37.5, longitude: 127, confirmed: true, expectedVersion: 0 };
  assert.deepEqual(buildStoreLocationUpdate({ ...common, ...manual }), expected);
  assert.deepEqual(buildStoreLocationUpdate({ ...common, ...device }), expected);
});

test("changed or empty address cannot reuse confirmed store coordinates", () => {
  assert.equal(locationAddressMatches("changed", "saved"), false);
  assert.equal(locationAddressMatches("", ""), false);
  assert.throws(() => buildStoreLocationUpdate({ address: "changed", savedAddress: "saved", latitude: 37.5, longitude: 127, confirmed: true, expectedVersion: 2 }), /주소를 먼저 저장/);
});

test("store location save requires nonempty bounded coordinates, confirmation and current version", () => {
  const common = { address: "saved", savedAddress: "saved", latitude: "0", longitude: "0", confirmed: true, expectedVersion: 2 };
  assert.equal(buildStoreLocationUpdate(common).latitude, 0);
  for (const override of [{ latitude: "" }, { longitude: " " }, { latitude: "91" }, { longitude: "181" }, { confirmed: false }, { expectedVersion: -1 }, { expectedVersion: null }])
    assert.throws(() => buildStoreLocationUpdate({ ...common, ...override }));
});
class Storage {
  values = new Map();
  get length() { return this.values.size; }
  key(index) { return [...this.values.keys()][index] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test("fresh browser observation requests no cached position and retains only required fields", async () => {
  let options;
  const result = await observeBrowserLocation({ geolocation: { getCurrentPosition(success, failure, config) {
    options = config; success({ coords: { latitude: 37.5, longitude: 127, accuracy: 20, altitude: 200, speed: 5 }, timestamp: time });
  } } });
  assert.deepEqual(options, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  assert.deepEqual(result, observation({ accuracyMeters: 20 }));
});

for (const [code, expected] of [[1, "LOCATION_DENIED"], [2, "LOCATION_UNAVAILABLE"], [3, "LOCATION_TIMEOUT"]]) {
  test(`browser location error ${code} is actionable and does not expose raw error details`, async () => {
    const secretDetail = "private coordinate detail";
    await assert.rejects(observeBrowserLocation({ geolocation: { getCurrentPosition(success, failure) { failure({ code, message: secretDetail }); } } }), error => {
      assert.equal(error.code, expected); assert.equal(error.message.includes(secretDetail), false); return true;
    });
  });
}

test("unsupported and insecure environments fail without requesting location", async () => {
  await assert.rejects(observeBrowserLocation(), error => error.code === "LOCATION_UNSUPPORTED");
  let called = false;
  await assert.rejects(observeBrowserLocation({ secure: false, geolocation: { getCurrentPosition() { called = true; } } }), error => error.code === "LOCATION_INSECURE");
  assert.equal(called, false);
});

test("missing coordinates, impossible ranges, missing accuracy and missing observation time are rejected", () => {
  for (const value of [null, { coords: { latitude: 91, longitude: 0, accuracy: 1 }, timestamp: time },
    { coords: { latitude: 0, longitude: 181, accuracy: 1 }, timestamp: time },
    { coords: { latitude: 0, longitude: 0 }, timestamp: time },
    { coords: { latitude: 0, longitude: 0, accuracy: 1 } }]) assert.throws(() => observationFromPosition(value), LocationFailure);
});

test("selected D09 accuracy and age boundaries are inclusive; poor, old and future readings fail", () => {
  assert.doesNotThrow(() => checkObservation(observation({ accuracyMeters: 50, observedAt: new Date(time - 30000).toISOString() }), policy, time));
  assert.throws(() => checkObservation(observation({ accuracyMeters: 50.01 }), policy, time), error => error.code === "LOCATION_INACCURATE");
  assert.throws(() => checkObservation(observation({ observedAt: new Date(time - 30001).toISOString() }), policy, time), error => error.code === "LOCATION_STALE");
  assert.throws(() => checkObservation(observation({ observedAt: new Date(time + 1).toISOString() }), policy, time), error => error.code === "LOCATION_STALE");
});

test("unconfigured store fails before location permission and sends no location", async () => {
  let calls = 0;
  const prepare = createLocationPreparer({ api: { get: async () => ({ data: point({ configured: false, message: "주소를 확인해 주세요." }) }), post: async () => { calls++; } },
    observe: async () => { calls++; return observation(); }, now: () => time });
  await assert.rejects(prepare(scope, () => {}), /주소를 확인/);
  assert.equal(calls, 0);
});

test("location policy missing or inaccurate reading prevents location and attendance POSTs", async () => {
  for (const [settings, reading] of [[point({ policy: null }), observation()], [point(), observation({ accuracyMeters: 51 })]]) {
    let posts = 0;
    const prepare = createLocationPreparer({ api: { get: async () => ({ data: settings }), post: async () => { posts++; } }, observe: async () => reading, now: () => time });
    await assert.rejects(prepare(scope, () => {}), LocationFailure);
    assert.equal(posts, 0);
  }
});

test("server outside-range result is a failure even when client coordinates appear valid", async () => {
  const prepare = createLocationPreparer({ api: { get: async () => ({ data: point() }), post: async () => ({ data: passed({ passed: false, code: "LOCATION_OUTSIDE_RADIUS", message: "매장 반경을 벗어났습니다." }) }) }, observe: async () => observation(), now: () => time });
  await assert.rejects(prepare(scope, () => {}), error => error.code === "LOCATION_OUTSIDE_RADIUS");
});

test("wrong store, changed store version, malformed or expired check cannot authorize a command", async () => {
  for (const result of [passed({ storeId: 12 }), passed({ checkId: "bad" }), passed({ expiresAt: new Date(time).toISOString() })])
    assert.throws(() => requirePassedLocationCheck(result, 11, time), LocationFailure);
  const prepare = createLocationPreparer({ api: { get: async () => ({ data: point() }), post: async () => ({ data: passed({ locationVersion: 3 }) }) }, observe: async () => observation(), now: () => time });
  await assert.rejects(prepare(scope, () => {}), error => error.code === "STORE_LOCATION_CHANGED");
});

test("only location check ID enters command and persistent outbox; precise employee location stays transient", async () => {
  const storage = new Storage(), sent = [];
  const api = {
    get: async url => ({ data: url.startsWith("stores/") ? point() : url === "attendance/records" ? [] : ledger() }),
    post: async (url, request) => {
      sent.push({ url, request });
      return { data: url === "attendance/location-checks" ? passed() : { ...request, outcome: "APPLIED", serverReceivedAt: new Date(time).toISOString() } };
    },
  };
  const sync = createAttendanceSync({ api, storage, getVersion: () => 0, isOnline: () => true, now: () => new Date(time), createId: () => id(1),
    prepareLocation: createLocationPreparer({ api, observe: async () => observation(), now: () => time }) });
  await sync.submit(scope, "CHECK_IN");
  assert.equal(sent[0].url, "attendance/location-checks");
  assert.equal(sent[1].request.locationCheckId, id(100));
  assert.equal("latitude" in sent[1].request, false);
  for (const saved of storage.values.values()) for (const field of ["latitude", "longitude", "accuracyMeters", "37.5", "observedAt"])
    assert.equal(saved.includes(field), false);
});

test("location observation completed after account change cannot POST raw coordinates or an attendance", async () => {
  let version = 0, release, posts = 0;
  const storage = new Storage();
  const api = { get: async () => ({ data: point() }), post: async () => { posts++; return { data: passed() }; } };
  const prepare = createLocationPreparer({ api, observe: async () => new Promise(resolve => { release = () => resolve(observation()); }), now: () => time });
  const sync = createAttendanceSync({ api, storage, getVersion: () => version, isOnline: () => true, now: () => new Date(time), createId: () => id(1), prepareLocation: prepare });
  const task = sync.submit(scope, "CHECK_IN");
  await new Promise(resolve => setImmediate(resolve)); version = 1; release();
  await assert.rejects(task, /매장 또는 로그인/);
  assert.equal(posts, 0); assert.equal(storage.length, 0);
});

test("receipt recovery performs no new GPS collection and failed fresh check preserves original pending", async () => {
  const storage = new Storage(), old = body();
  storage.setItem(attendancePendingKey(scope), JSON.stringify({ version: 1, envelope: old }));
  let observations = 0;
  const api = { get: async url => {
    if (url.startsWith("attendance/requests/")) throw Object.assign(Error("missing"), { response: { status: 404 } });
    return { data: url === "attendance/records" ? [] : ledger() };
  } };
  const sync = createAttendanceSync({ api, storage, getVersion: () => 0, isOnline: () => true, now: () => new Date(time), createId: () => id(2),
    prepareLocation: async () => { observations++; throw new LocationFailure("LOCATION_DENIED", "위치 권한을 확인해 주세요."); } });
  const restored = await sync.refresh(scope);
  assert.equal(restored.canRequestNow, true); assert.equal(observations, 0);
  await assert.rejects(sync.requestNow(scope), /위치 권한/);
  assert.equal(observations, 1); assert.deepEqual(sync.getPending(scope), old);
});

test("missing or invalid location preparer fails closed without persistent command or POST", async () => {
  for (const prepareLocation of [undefined, async () => undefined, async () => "bad-id"]) {
    const storage = new Storage(); let posted = false;
    const sync = createAttendanceSync({ api: { post: async () => { posted = true; } }, storage, getVersion: () => 0, isOnline: () => true,
      now: () => new Date(time), createId: () => id(1), prepareLocation });
    await assert.rejects(sync.submit(scope, "CHECK_OUT"), /위치 확인/);
    assert.equal(storage.length, 0); assert.equal(posted, false);
  }
});

test("correction request preserves local server time strings and base revision, with caller-supplied stable UUID", async () => {
  let sent;
  const client = createCorrectionClient({ api: { post: async (url, request) => { sent = request; return { data: { id: 3, ...request } }; } }, getVersion: () => 0, createId: () => id(3) });
  const proposal = { requestId: id(1), workDate: "2026-12-09", baseRevision: "original-revision", proposedCheckInTime: "2026-12-09T23:58:59", proposedCheckOutTime: "2026-12-10T02:00:00", reason: "누락 정정" };
  await client.create(scope, proposal);
  assert.deepEqual(sent, { ...proposal, storeId: 11 });
  assert.equal("latitude" in sent, false);
});

test("foreign correction list/detail/context is rejected and stale failure stays a failure", async () => {
  const client = createCorrectionClient({ api: { get: async url => ({ data: url === "attendance/corrections" ? [{ storeId: 12 }] : { storeId: 12 } }),
    post: async () => { throw Object.assign(Error("원본 변경"), { response: { status: 409 } }); } }, getVersion: () => 0, createId: () => id(1) });
  await assert.rejects(client.list(scope, "REVIEW"), /매장/);
  await assert.rejects(client.detail(scope, 1), /매장/);
  await assert.rejects(client.context(scope, "2026-12-09"), /매장/);
  await assert.rejects(client.create(scope, {}), /원본 변경/);
});

test("review taps share one request and late correction response cannot cross a session change", async () => {
  let release, calls = 0, version = 0;
  const client = createCorrectionClient({ api: { post: async () => { calls++; await new Promise(resolve => { release = resolve; }); return { data: { storeId: 11, id: 5, status: "APPROVED" } }; } }, getVersion: () => version, createId: () => id(1) });
  const first = client.review(scope, 5, { decision: "APPROVE", reason: "확인" });
  const second = client.review(scope, 5, { decision: "APPROVE", reason: "확인" });
  assert.equal(first, second); assert.equal(calls, 1);
  version = 1; release(); await assert.rejects(first, /로그인 또는 매장/);
});

test("leaving then remounting a screen permanently cancels the old GPS operation without blocking the new GET", async () => {
  let active = true, release, posts = 0;
  const api = { get: async url => ({ data: url.startsWith("stores/") ? point() : url === "attendance/records" ? [] : ledger() }), post: async () => { posts++; return { data: passed() }; } };
  const prepare = createLocationPreparer({ api, observe: async () => new Promise(resolve => { release = () => resolve(observation()); }), now: () => time });
  const sync = createAttendanceSync({ api, storage: new Storage(), getVersion: () => 0, isOnline: () => true, now: () => new Date(time), createId: () => id(1), prepareLocation: prepare });
  const old = sync.submit(scope, "CHECK_IN", () => { if (!active) throw Error("screen left"); });
  await new Promise(resolve => setImmediate(resolve)); active = false;
  const fresh = await sync.refresh(scope, () => {});
  assert.equal(fresh.attendance.status, "BEFORE_WORK");
  release(); await assert.rejects(old, /screen left/);
  assert.equal(posts, 0);
});

const correctionProposal = () => ({ requestId: id(1), workDate: "2026-12-09", baseRevision: "f".repeat(64), proposedCheckInTime: "2026-12-09T09:00:00", proposedCheckOutTime: null, reason: "출근 누락" });

test("correction pending survives a new client and remains isolated by account/store without GPS or credentials", () => {
  const storage = new Storage(), outbox = createCorrectionOutbox(storage), request = correctionProposal();
  outbox.save(scope, { body: { ...request, latitude: 37.5, accessToken: "must-not-copy" } });
  const restored = createCorrectionOutbox(storage);
  assert.deepEqual(restored.read(scope).body, request);
  assert.equal(restored.read({ userId: 8, storeId: 11 }), null);
  assert.equal(restored.read({ userId: 7, storeId: 12 }), null);
  const stored = storage.getItem(correctionPendingKey(scope));
  assert.equal(stored.includes("latitude"), false); assert.equal(stored.includes("accessToken"), false);
});

test("pending correction body cannot be silently replaced; matching ack cannot delete a different newer request", () => {
  const storage = new Storage(), outbox = createCorrectionOutbox(storage), request = correctionProposal();
  outbox.save(scope, { body: request });
  assert.throws(() => outbox.save(scope, { body: { ...request, requestId: id(2) } }), /기존 정정/);
  assert.throws(() => outbox.save(scope, { body: { ...request, reason: "다른 내용" } }), /내용을 바꾸지/);
  outbox.complete(scope, id(2)); assert.ok(outbox.read(scope));
  outbox.save(scope, { body: request, acceptedId: 10 });
  assert.equal(outbox.read(scope).acceptedId, 10);
  outbox.complete(scope, id(1)); assert.equal(outbox.read(scope), null);
});

test("malformed pending correction preserves its original and blocks use", () => {
  const storage = new Storage(), outbox = createCorrectionOutbox(storage);
  storage.setItem(correctionPendingKey(scope), "not-json");
  assert.throws(() => outbox.read(scope), /원본은 보존/);
  assert.equal(storage.getItem(correctionPendingKey(scope)), "not-json");
});
