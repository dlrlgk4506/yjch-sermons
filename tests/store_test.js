const assert = require("assert"), store = require("./fake_store.js");
const s = store(), item = { category: "특별집회", date: "2026-05-03", title: "=1+1", link: "https://youtu.be/abcdefghijk" };
assert.deepEqual(s.get(), { ok: true, added: [], order: {} });
for (const user of ["", "other@gmail.com", "x@yjjbch.org.example.com", "x@notyjjbch.org"]) {
  s.who.user = user;
  for (const action of ["save", "delete", "order", "read"]) assert.equal(s.post({ action, item }).code, "auth");
}
s.who.user = "Test@yjjbch.org";
let d = s.post({ action: "save", item });
assert.equal(d.added[0].title, "=1+1");
assert.equal(s.get().added.length, 1); // 공개 목록의 임시 저장본이 지워졌는지
const id = d.added[0].id;
for (const bad of [{ link: "javascript:alert(1)" }, { date: "2026-02-30" }, { title: " " }]) assert.equal(s.post({ action: "save", item: { ...item, ...bad } }).code, "input");
d = s.post({ action: "save", item: { ...item, id, title: "새 제목" } });
assert.deepEqual(d.added.map(v => v.title), ["새 제목"]);
assert.deepEqual(s.post({ action: "order", category: "특별집회", ids: [id, "abc"] }).order, { 특별집회: [id, "abc"] });
assert.equal(s.post({ action: "order", category: "특별집회", ids: ["a,b"] }).code, "input");
assert.deepEqual(s.post({ action: "order", category: "특별집회", ids: [] }).order, {});
s.sheets["추가한 말씀"].d[1][2] = "2026. 5. 3";
assert.equal(s.post({ action: "read" }).added[0].date, "2026-05-03");
assert.deepEqual(s.post({ action: "delete", id }).added, []);
assert.equal(s.post({ action: "delete", id }).code, "input");
assert.equal(s.post().code, "input");
const code = require("fs").readFileSync(require("path").join(__dirname, "../apps-script/Code.gs"), "utf8");
// 로그인 확인을 거치지 않고 웹에서 부를 수 있는 함수가 없어야 한다.
assert.deepEqual([...code.matchAll(/^(?:async )?function\s+(\w+)/gm)].map(m => m[1]).filter(n => !n.endsWith("_")), ["doGet", "admin"]);
console.log("통과");
