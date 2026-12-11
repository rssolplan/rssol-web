import test from "node:test";
import assert from "node:assert/strict";
import { attendancePendingKey, AttendanceContextChanged, createAttendanceSync } from "../src/services/attendanceSync.js";

class Storage {
  values = new Map();
  get length() { return this.values.size; }
  key(index) { return [...this.values.keys()][index] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

const scope = { userId: 7, storeId: 11 };
const error = (status, message = "request failed") => Object.assign(new Error(message), { response: { status, data: { message } } });
const envelope = (id = 1, overrides = {}) => ({
  requestId: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
  storeId: 11, action: "CHECK_IN", source: "WEB", clientObservedAt: "2026-12-09T04:00:00.000Z", ...overrides,
});
const snapshot = (storeId = 11, overrides = {}) => ({
  attendanceId: 20, storeId, userStoreId: 30, workDate: "2026-12-09", status: "BEFORE_WORK",
  isCheckedIn: false, isCheckedOut: false, checkInTime: null, checkOutTime: null,
  workStartTime: "2026-12-09T09:00:00", workEndTime: "2026-12-09T18:00:00", ...overrides,
});
const receipt = (body, overrides = {}) => ({ ...body, outcome: "APPLIED", httpStatus: 200,
  serverReceivedAt: "2026-12-09T04:00:01Z", attendance: snapshot(body.storeId), ...overrides });

function fixture() {
  const storage = new Storage();
  const receipts = new Map();
  const calls = [];
  let version = 0;
  let sequence = 1;
  let clock = new Date("2026-12-09T04:00:00Z");
  let ledger = snapshot();
  let online = true;
  const api = {
    async get(url, config) {
      calls.push({ method: "GET", url, config });
      if (url.startsWith("attendance/requests/")) {
        const value = receipts.get(url.split("/").at(-1));
        if (!value) throw error(404);
        return { data: value };
      }
      if (url === "attendance/today") return { data: { ...ledger, storeId: config.params.storeId } };
      if (url === "attendance/records") return { data: [{ ...ledger, storeId: config.params.storeId }] };
      throw new Error("Unexpected URL");
    },
    async post(url, body) {
      calls.push({ method: "POST", url, body: { ...body } });
      assert.equal(JSON.parse(storage.getItem(attendancePendingKey(scope))).envelope.requestId, body.requestId);
      ledger = snapshot(body.storeId, { isCheckedIn: true, status: "WORKING", checkInTime: "2026-12-09T13:00:01" });
      const result = receipt(body, { attendance: ledger });
      receipts.set(body.requestId, result);
      return { data: result };
    },
  };
  const options = { api, storage, getVersion: () => version, isOnline: () => online, now: () => clock, createId: () => envelope(sequence++).requestId,
    prepareLocation: async () => "00000000-0000-4000-8000-000000000999" };
  return {
    api, storage, receipts, calls, options,
    sync: createAttendanceSync(options),
    setVersion: (value) => { version = value; }, setClock: (value) => { clock = new Date(value); },
    setOnline: (value) => { online = value; }, setLedger: (value) => { ledger = value; },
  };
}

test("online command is persisted before dispatch and the fresh server ledger is displayed", async () => {
  const f = fixture();
  const result = await f.sync.submit(scope, "CHECK_IN");
  assert.equal(result.attendance.isCheckedIn, true);
  assert.equal(result.pending, null);
  assert.equal(f.calls.filter((call) => call.method === "POST").length, 1);
  assert.deepEqual(f.calls.find((call) => call.url === "attendance/records").config.params,
    { storeId: 11, startDate: "2026-12-03", endDate: "2026-12-09" });
  assert.equal([...f.storage.values.values()].some((value) => value.includes("accessToken")), false);
});

test("a committed command with a lost response is recovered by receipt without a second POST", async () => {
  const f = fixture();
  const post = f.api.post;
  f.api.post = async (...args) => { await post(...args); throw new Error("response lost"); };
  const result = await f.sync.submit(scope, "CHECK_IN");
  assert.equal(result.pending, null);
  assert.equal(result.attendance.isCheckedIn, true);
  assert.equal(f.calls.filter((call) => call.method === "POST").length, 1);
  assert.equal(f.calls.filter((call) => call.url.startsWith("attendance/requests/")).length, 1);
});

test("concurrent taps share the same in-flight operation", async () => {
  const f = fixture();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const post = f.api.post;
  f.api.post = async (...args) => { await gate; return post(...args); };
  const first = f.sync.submit(scope, "CHECK_IN");
  const second = f.sync.submit(scope, "CHECK_IN");
  assert.equal(first, second);
  release();
  await first;
  assert.equal(f.calls.filter((call) => call.method === "POST").length, 1);
});

test("restart and reconnect only query an unconfirmed request; 404 is never treated as completion", async () => {
  const f = fixture();
  f.api.post = async () => { throw new Error("network unavailable before commit"); };
  const initial = await f.sync.submit(scope, "CHECK_IN");
  assert.ok(initial.pending);
  const restarted = createAttendanceSync(f.options);
  const result = await restarted.refresh(scope);
  assert.ok(result.pending);
  assert.equal(result.attendance.isCheckedIn, false);
  assert.equal(result.canRequestNow, true);
  assert.equal(f.calls.some((call) => call.method === "POST"), false);
});

test("D10 explicit online press creates a new ID/time and preserves the unconfirmed original", async () => {
  const f = fixture();
  const post = f.api.post;
  f.api.post = async () => { throw new Error("not delivered"); };
  const first = await f.sync.submit(scope, "CHECK_IN");
  f.setClock("2026-12-09T05:30:00Z");
  f.api.post = post;
  const current = await f.sync.requestNow(scope);
  const sent = f.calls.find((call) => call.method === "POST").body;
  assert.notEqual(sent.requestId, first.pending.requestId);
  assert.equal(sent.clientObservedAt, "2026-12-09T05:30:00.000Z");
  const previous = JSON.parse(f.storage.getItem(`${attendancePendingKey(scope)}:unconfirmed:${first.pending.requestId}`));
  assert.deepEqual(previous.envelope, first.pending);
  assert.equal(current.pending, null);
  assert.deepEqual(current.unconfirmed, [first.pending]);
});

test("a saved rejected receipt resolves pending but does not display a successful attendance", async () => {
  const f = fixture();
  f.api.post = async (url, body) => {
    f.receipts.set(body.requestId, receipt(body, { outcome: "REJECTED", httpStatus: 409, code: "NO_SCHEDULE", message: "등록된 근무표가 없습니다." }));
    throw error(409);
  };
  const result = await f.sync.submit(scope, "CHECK_IN");
  assert.equal(result.receipt.outcome, "REJECTED");
  assert.equal(result.pending, null);
  assert.equal(result.attendance.isCheckedIn, false);
  assert.equal(result.message, "등록된 근무표가 없습니다.");
});

test("a later server change wins over a recovered receipt snapshot", async () => {
  const f = fixture();
  const saved = envelope();
  f.storage.setItem(attendancePendingKey(scope), JSON.stringify({ version: 1, envelope: saved }));
  f.receipts.set(saved.requestId, receipt(saved, { attendance: snapshot(11, { isCheckedIn: true }) }));
  f.setLedger(snapshot(11, { isCheckedIn: true, isCheckedOut: true, status: "FINISHED", checkInTime: "2026-12-09T12:00:00", checkOutTime: "2026-12-09T19:00:00" }));
  const result = await f.sync.refresh(scope);
  assert.equal(result.attendance.checkInTime, "2026-12-09T12:00:00");
  assert.equal(result.attendance.isCheckedOut, true);
  assert.equal(result.pending, null);
});

test("other accounts and stores cannot see or replay a previous scope's pending envelope", async () => {
  const f = fixture();
  f.storage.setItem(attendancePendingKey(scope), JSON.stringify({ version: 1, envelope: envelope() }));
  const other = { userId: 8, storeId: 12 };
  const result = await f.sync.refresh(other);
  assert.equal(result.pending, null);
  assert.equal(result.attendance.storeId, 12);
  assert.ok(f.sync.getPending(scope));
  assert.equal(f.calls.some((call) => call.url.startsWith("attendance/requests/")), false);
});

test("an old context's delayed response cannot clear its outbox or update a replacement session", async () => {
  const f = fixture();
  let release;
  const post = f.api.post;
  f.api.post = async (...args) => { await new Promise((resolve) => { release = resolve; }); return post(...args); };
  const pending = f.sync.submit(scope, "CHECK_IN");
  await new Promise((resolve) => setImmediate(resolve));
  f.setVersion(1);
  release();
  await assert.rejects(pending, AttendanceContextChanged);
  assert.ok(f.sync.getPending(scope));
  const restored = await f.sync.refresh(scope);
  assert.equal(restored.pending, null);
  assert.equal(restored.attendance.isCheckedIn, true);
});

test("unavailable persistence prevents transmission instead of risking an untracked duplicate", async () => {
  const f = fixture();
  f.storage.setItem = () => { throw new Error("storage unavailable"); };
  await assert.rejects(f.sync.submit(scope, "CHECK_IN"), /storage unavailable/);
  assert.equal(f.calls.length, 0);
});

test("offline taps create no command and do not claim a completed record", async () => {
  const f = fixture();
  f.setOnline(false);
  await assert.rejects(f.sync.submit(scope, "CHECK_IN"), /오프라인 근태를 확정하지 않았습니다/);
  assert.equal(f.storage.values.size, 0);
  assert.equal(f.calls.length, 0);
});

test("a mismatched receipt is not accepted and does not delete the pending envelope", async () => {
  const f = fixture();
  const saved = envelope();
  f.storage.setItem(attendancePendingKey(scope), JSON.stringify({ version: 1, envelope: saved }));
  f.receipts.set(saved.requestId, receipt(saved, { action: "CHECK_OUT" }));
  const result = await f.sync.refresh(scope);
  assert.ok(result.pending);
  assert.equal(result.canRequestNow, false);
  assert.match(result.message, /일치하지 않습니다/);
});

test("an acknowledgement cannot erase a newer pending request written by another tab", async () => {
  const f = fixture();
  const post = f.api.post;
  f.api.post = async (...args) => {
    const response = await post(...args);
    f.storage.setItem(attendancePendingKey(scope), JSON.stringify({ version: 1, envelope: envelope(99, { action: "CHECK_OUT" }) }));
    return response;
  };
  const result = await f.sync.submit(scope, "CHECK_IN");
  assert.equal(result.pending.requestId, envelope(99).requestId);
  assert.equal(result.pending.action, "CHECK_OUT");
});

test("malformed saved outbox blocks new commands without deleting existing data", async () => {
  const f = fixture();
  f.storage.setItem(attendancePendingKey(scope), "not-json");
  await assert.rejects(f.sync.submit(scope, "CHECK_IN"), /저장된 전송 대기 기록/);
  assert.equal(f.storage.getItem(attendancePendingKey(scope)), "not-json");
  assert.equal(f.calls.length, 0);
});
