// Offline checks for the cloud check-in sync module (assets/checkin-sync.js).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const CS = require(fileURLToPath(new URL("../assets/checkin-sync.js", import.meta.url)));
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const fileBody = (days) => b64(JSON.stringify({ days }));

/* ---------- parse / serialize ---------- */
assert.deepEqual(CS.parseFile('{"days":[{"date":"2026-12-24","level":"full"},{"date":"2026-12-20","level":"min"}]}'),
  { "2026-12-24": "full", "2026-12-20": "min" });
assert.deepEqual(CS.parseFile(JSON.stringify({ days: [
  { date: "2026-12-24", level: "full" }, { date: "2026-12-24", level: "min" },
  { date: "2026-13-01", level: "full" }, { date: "2026-12-23", level: "none" },
  { date: "2026-12-22", level: "full" }, { date: "bad", level: "min" }, null,
] })), { "2026-12-24": "full", "2026-12-22": "full" }, "invalid rows dropped, max level keeps");
assert.deepEqual(CS.parseFile("not json"), {});
assert.deepEqual(CS.parseFile("{}"), {});
assert.equal(CS.serialize({ "2026-12-24": "full", "2026-12-22": "min" }),
  '{"note":"study-plan check-ins (private): dates and levels only","days":[{"date":"2026-12-22","level":"min"},{"date":"2026-12-24","level":"full"}]}');
assert.deepEqual(CS.parseFile(CS.serialize({ "2026-12-24": "min" })), { "2026-12-24": "min" });
assert.equal(CS.same({ a: "x" }, {}), true, "invalid keys ignored on both sides");

/* ---------- merge ---------- */
assert.deepEqual(CS.mergeMaps({ "2026-12-24": "min" }, { "2026-12-24": "full", "2026-12-23": "min" }),
  { "2026-12-24": "full", "2026-12-23": "min" });

/* ---------- reconcile ---------- */
// First connect: union of local and cloud, higher level wins, push if cloud lacks anything.
let r = CS.reconcile({ "2026-12-24": "full" }, { "2026-12-20": "min" }, null);
assert.deepEqual(r.days, { "2026-12-24": "full", "2026-12-20": "min" });
assert.equal(r.push, true);
r = CS.reconcile({ "2026-12-24": "full" }, { "2026-12-24": "full" }, null);
assert.equal(r.push, false, "already identical");

// Steady state, nothing changed.
const base = { "2026-12-24": "full" };
r = CS.reconcile({ ...base }, { ...base }, base);
assert.deepEqual(r.days, base); assert.equal(r.push, false);

// Local marks a new day -> push.
r = CS.reconcile({ "2026-12-24": "full", "2026-12-25": "min" }, { "2026-12-24": "full" }, base);
assert.deepEqual(r.days, { "2026-12-24": "full", "2026-12-25": "min" }); assert.equal(r.push, true);

// Local upgrades min -> full -> push.
r = CS.reconcile({ "2026-12-24": "full" }, { "2026-12-24": "min" }, { "2026-12-24": "min" });
assert.deepEqual(r.days, { "2026-12-24": "full" }); assert.equal(r.push, true);

// Local undo -> removal propagates to cloud.
r = CS.reconcile({}, { "2026-12-24": "full" }, base);
assert.deepEqual(r.days, {}); assert.equal(r.push, true);

// Undo from another device: local unchanged, cloud lacks it -> local drops it, no push.
r = CS.reconcile({ "2026-12-24": "full" }, {}, base);
assert.deepEqual(r.days, {}); assert.equal(r.push, false);

// Another device adds a day: local unchanged -> local gains it, no push.
r = CS.reconcile({ "2026-12-24": "full" }, { "2026-12-24": "full", "2026-12-23": "min" }, base);
assert.deepEqual(r.days, { "2026-12-24": "full", "2026-12-23": "min" }); assert.equal(r.push, false);

// Both sides changed the same day -> local wins and pushes.
r = CS.reconcile({ "2026-12-24": "min" }, { "2026-12-24": "full" }, { "2026-12-24": "full" });
assert.deepEqual(r.days, { "2026-12-24": "min" }); assert.equal(r.push, true);

/* ---------- HTTP client with mocked fetch ---------- */
function response(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}
const calls = [];
const okEnv = (remoteDays, sha = "sha1") => (url, init) => {
  calls.push({ url, init });
  if (init && init.method === "PUT") return Promise.resolve(response(200, { content: { sha: "sha2" } }));
  return Promise.resolve(response(200, { content: b64(JSON.stringify({ days: remoteDays })), sha }));
};

// Neither an offline browser nor a stale remote can bring back retired check-ins.
const resetCalls = okEnv([{date:'2026-12-30',level:'full'},{date:'2026-12-31',level:'min'}]);
const reset = await CS.sync({token:'test',repo:'r',start:'2026-12-31',local:{'2026-12-29':'full'},base:null,fetchImpl:resetCalls});
assert.deepEqual(reset.days,{'2026-12-31':'min'});
assert.deepEqual(CS.parseFile(Buffer.from(JSON.parse(calls.at(-1).init.body).content,'base64').toString()),reset.days);

// pull decodes base64 and sends auth headers.
calls.length = 0;
let got = await CS.pull({ token: "test-token-xyz", repo: "Elysiasd/study-plan-checkins", fetchImpl: okEnv([{ date: "2026-12-24", level: "full" }]) });
assert.deepEqual(got.days, { "2026-12-24": "full" });
assert.equal(got.sha, "sha1");
assert.equal(calls[0].init.headers.Authorization, "Bearer test-token-xyz");
assert.ok(calls[0].url.startsWith("https://api.github.com/repos/Elysiasd/study-plan-checkins/contents/checkins.json?ref=main"));
assert.ok(!calls[0].url.includes("test-token-xyz"), "token never in URL");

// pull of a missing file is an empty store, not an error.
got = await CS.pull({ token: "t", repo: "r", fetchImpl: async () => response(404, {}) });
assert.deepEqual(got, { days: {}, sha: null });

// pull errors are mapped to helpful messages.
await assert.rejects(CS.pull({ token: "t", repo: "r", fetchImpl: async () => response(401, {}) }), /令牌无效/);
await assert.rejects(CS.pull({ token: "t", repo: "r", fetchImpl: async () => response(403, {}) }), /权限/);

// put sends base64 JSON body, sha and message; never the token in plain content.
calls.length = 0;
let wrote = await CS.put({ token: "t", repo: "r", days: { "2026-12-24": "full" }, sha: "sha1", message: "sync x", fetchImpl: okEnv([]) });
assert.equal(wrote.sha, "sha2");
const putBody = JSON.parse(calls[0].init.body);
assert.equal(putBody.sha, "sha1");
assert.equal(putBody.message, "sync x");
assert.equal(Buffer.from(putBody.content, "base64").toString("utf8"), CS.serialize({ "2026-12-24": "full" }));

// put of a brand-new file omits sha.
calls.length = 0;
await CS.put({ token: "t", repo: "r", days: {}, fetchImpl: okEnv([]) });
assert.equal("sha" in JSON.parse(calls[0].init.body), false);

// concurrent-write conflict is flagged and retried by sync().
let puts = 0;
const conflictThenOk = (url, init) => {
  if (init && init.method === "PUT") {
    puts++;
    if (puts === 1) return Promise.resolve(response(409, {}));
    return Promise.resolve(response(200, { content: { sha: "sha9" } }));
  }
  return Promise.resolve(response(200, { content: fileBody([{ date: "2026-12-24", level: "full" }]), sha: "s" + puts }));
};
let synced = await CS.sync({ token: "t", repo: "r", local: { "2026-12-24": "full", "2026-12-25": "min" }, base: {}, fetchImpl: conflictThenOk, message: "m" });
assert.equal(synced.attempts, 2);
assert.equal(synced.pushed, true);
assert.equal(synced.sha, "sha9");
assert.deepEqual(synced.days, { "2026-12-24": "full", "2026-12-25": "min" });

// sync with nothing to push does not call PUT.
let putCalls = 0;
const noPush = (url, init) => { if (init && init.method === "PUT") putCalls++; return Promise.resolve(response(200, { content: fileBody([{ date: "2026-12-24", level: "full" }]), sha: "s" })); };
synced = await CS.sync({ token: "t", repo: "r", local: { "2026-12-24": "full" }, base: { "2026-12-24": "full" }, fetchImpl: noPush });
assert.equal(synced.pushed, false); assert.equal(putCalls, 0);
assert.deepEqual(synced.days, { "2026-12-24": "full" });

// index.html wires the module before app.js.
const html = fs.readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const syncPos = html.indexOf("assets/checkin-sync.js"), appPos = html.indexOf("assets/app.js");
assert.ok(syncPos > 0 && appPos > syncPos, "checkin-sync.js must load before app.js");
const app = fs.readFileSync(fileURLToPath(new URL("../assets/app.js", import.meta.url)), "utf8");
assert.ok(app.includes("CheckinSync"), "app.js uses CheckinSync");
assert.ok(!/github_pat_[A-Za-z0-9_]{20,}/.test(html + app), "no token hardcoded");

console.log("OK checkin-sync");
