import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { buildOwnerRegistration, draftFromStoreCandidate, editStoreCandidateDraft, plainPlaceText, safeNaverReference } from "../src/services/storeCandidateDraft.js";
import { createOwnerRegistrationClient, createOwnerRegistrationOutbox } from "../src/services/ownerRegistrationClient.js";

const id = "00000000-0000-4000-8000-000000000001";
const details = { phoneNumber: "0212345678", businessRegistrationNumber: "1234567890", hireDate: "2026-12-09" };
const draft = () => draftFromStoreCandidate({ name: "상점", address: "서울시 중구", category: "음식점", latitude: 37.5, longitude: 127 });
const body = () => buildOwnerRegistration({ ...draft(), confirmed: true }, details);
const notFound = () => Object.assign(Error("not found"), { response: { status: 404 } });
const hashBody = async value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function client() {
  const saved = new Map(), calls = [];
  const outbox = createOwnerRegistrationOutbox({ getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) });
  const api = { async get(path) { calls.push(["get", path]); throw notFound(); }, async post(path, payload) { calls.push(["post", path, payload]); return { data: { requestId: payload.requestId, storeId: 20 } }; } };
  return { saved, calls, outbox, api, client: createOwnerRegistrationClient({ api, outbox, hashBody, createId: () => id }) };
}

test("candidate becomes an editable unconfirmed draft; HTML is converted to plain text", () => {
  assert.equal(plainPlaceText("<b>카페</b> &amp; &#xC11C;&#50872; &lt;script&gt;"), "카페 & 서울 <script>");
  const selected = draftFromStoreCandidate({ name: "<b>상점</b>", address: "주소", latitude: 0, longitude: 0 });
  assert.deepEqual(selected, { name: "상점", address: "주소", category: "", latitude: "0", longitude: "0", confirmed: false });
  const confirmed = { ...selected, confirmed: true };
  for (const field of ["address", "latitude", "longitude"]) assert.equal(editStoreCandidateDraft(confirmed, field, "1").confirmed, false);
  assert.equal(editStoreCandidateDraft(confirmed, "name", "새 이름").confirmed, true);
});

test("manual registration permits no coordinates and rejects partial or unconfirmed coordinates", () => {
  const manual = buildOwnerRegistration(draftFromStoreCandidate({ name: "직접 입력", address: "직접 주소" }), details);
  assert.equal(manual.locationConfirmed, false); assert.equal(manual.latitude, null); assert.equal(manual.longitude, null);
  assert.throws(() => buildOwnerRegistration(draft(), details), /좌표/);
  assert.throws(() => buildOwnerRegistration({ ...draft(), longitude: "", confirmed: true }, details), /좌표/);
  assert.throws(() => buildOwnerRegistration({ ...draft(), confirmed: true }, { ...details, businessRegistrationNumber: "abcdefghij" }), /사업자/);
});

test("only HTTPS Naver Maps share hosts become external references", () => {
  assert.equal(safeNaverReference("https://naver.me/abc"), "https://naver.me/abc");
  assert.equal(safeNaverReference("https://map.naver.com/p/search/카페")?.startsWith("https://map.naver.com/"), true);
  for (const link of ["javascript:alert(1)", "http://naver.me/a", "https://naver.me.evil.test/a", "https://evil.test@naver.me/a", "https://naver.me:444/a", "file:///private"]) assert.equal(safeNaverReference(link), null);
});

test("outbox persists only UUID/hash, scoped by account; a reload recovers a committed registration without POST", async () => {
  const s = client();
  s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); throw Error("response lost"); };
  await assert.rejects(s.client.submit(7, body()), /아직 확인/);
  const serialized = [...s.saved.values()][0];
  assert.deepEqual(Object.keys(JSON.parse(serialized)).sort(), ["hash", "requestId", "version"]);
  for (const privateValue of ["상점", "서울", "1234567890", "127", "37.5"]) assert.equal(serialized.includes(privateValue), false);
  assert.equal(s.outbox.read(8), null);
  s.api.get = async () => ({ data: { requestId: id, storeId: 20 } });
  const result = await s.client.recover(7);
  assert.equal(result.storeId, 20); assert.equal(s.saved.size, 0);
  assert.equal(s.calls.filter(call => call[0] === "post").length, 1);
});

test("unknown registration retries only on a new explicit call, with unchanged body and original UUID", async () => {
  const s = client();
  s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); throw Error("offline"); };
  await assert.rejects(s.client.submit(7, body()));
  assert.equal(await s.client.recover(7), null);
  assert.equal(s.calls.filter(call => call[0] === "post").length, 1);
  await assert.rejects(s.client.submit(7, { ...body(), name: "다른 매장" }), /입력이 다릅니다/);
  assert.equal(s.calls.filter(call => call[0] === "post").length, 1);
  s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); return { data: { requestId: payload.requestId, storeId: 20 } }; };
  await s.client.submit(7, body());
  const posts = s.calls.filter(call => call[0] === "post");
  assert.equal(posts.length, 2); assert.deepEqual(posts[1][2], posts[0][2]);
  assert.equal(s.calls.at(-2)[0], "get");
});

test("a stale account during hashing cannot persist or send a registration", async () => {
  const s = client(); let valid = true, release;
  const controlled = createOwnerRegistrationClient({ api: s.api, outbox: s.outbox, createId: () => id,
    hashBody: async value => { await new Promise(resolve => { release = resolve; }); return hashBody(value); } });
  const task = controlled.submit(7, body(), () => valid);
  valid = false; release(); await assert.rejects(task, /상태가 변경/);
  assert.equal(s.saved.size, 0); assert.equal(s.calls.length, 0);
});

test("definite validation rejection clears UUID; storage failure sends no request", async () => {
  const s = client();
  s.api.post = async () => { throw Object.assign(Error("invalid"), { response: { status: 400 } }); };
  await assert.rejects(s.client.submit(7, body()), /invalid/); assert.equal(s.saved.size, 0);
  const blocked = createOwnerRegistrationClient({ api: s.api, hashBody, createId: () => id,
    outbox: createOwnerRegistrationOutbox({ getItem: () => null, setItem: () => { throw Error("storage full"); } }) });
  await assert.rejects(blocked.submit(7, body()), /storage full/); assert.equal(s.calls.length, 0);
});
