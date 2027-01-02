const assert = require("assert"), store = require("./fake_store.js");
const s = store(), item = { category: "특별집회", date: "2026-05-03", title: "=1+1", link: "https://youtu.be/abcdefghijk" };
const EMPTY = { ok: true, v: 2, added: [], order: {}, folders: [], pics: {} };
assert.deepEqual(s.get(), EMPTY);
for (const user of ["", "other@gmail.com", "x@yjjbch.org.example.com", "x@notyjjbch.org"]) {
  s.who.user = user;
  for (const action of ["save", "delete", "order", "read", "folder", "deleteFolder", "pic", "pics"]) assert.equal(s.post({ action, item }).code, "auth");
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
// 폴더
d = s.post({ action: "folder", item: { category: "전도집회", name: "1월 대전도집회 홍길동P" } });
const fold = d.folders[0].id;
assert.match(d.folders[0].date, /^\d{4}-\d\d-\d\d$/);
d = s.post({ action: "folder", item: { category: "전도집회", name: "새 이름", id: fold } });
assert.deepEqual(d.folders.map(f => [f.id, f.name, f.category]), [[fold, "새 이름", "전도집회"]]);
assert.equal(s.post({ action: "folder", item: { category: "전도집회", name: " " } }).code, "input");
d = s.post({ action: "save", item: { ...item, category: "전도집회", folder: fold } });
const inside = d.added[0].id;
assert.equal(d.added[0].folder, fold);
assert.equal(s.post({ action: "save", item: { ...item, folder: "a b" } }).code, "input");
assert.equal(s.post({ action: "deleteFolder", id: fold }).code, "input");
assert.deepEqual(s.post({ action: "order", category: fold, ids: [inside] }).order, { [fold]: [inside] });
// 섬네일: 드라이브 말씀, 추가한 말씀, 폴더 모두 ID로 저장한다.
const jpg = "/9j/" + "A".repeat(40000);
for (const bad of ["abc", "/9j/<script>", "/9j/" + "A".repeat(45000)]) assert.equal(s.post({ action: "pic", id: inside, data: bad }).code, "input");
d = s.post({ action: "pic", id: inside, data: jpg });
const key = d.pics[inside];
assert.equal(s.get().pics[inside], key);
assert.ok(!JSON.stringify(s.get()).includes("/9j/")); // 목록에는 사진을 넣지 않는다.
assert.equal(s.pics(key + ",none").images[key], jpg);
assert.equal(s.pics(key).images[key], jpg); // 임시 저장본
assert.deepEqual(s.post({ action: "pics", keys: [key] }).images, { [key]: jpg });
assert.notEqual(s.post({ action: "pic", id: inside, data: jpg + "B" }).pics[inside], key);
s.post({ action: "pic", id: fold, data: jpg });
assert.deepEqual(Object.keys(s.post({ action: "delete", id: inside }).pics), [fold]);
d = s.post({ action: "deleteFolder", id: fold });
assert.deepEqual([d.folders, d.pics, d.order], [[], {}, {}]);
// 폴더 칸이 없던 예전 시트를 그대로 읽고, 다음 저장부터 새 칸을 쓴다.
const old = store();
old.get();
old.sheets["추가한 말씀"].d.splice(0, 9, ["ID", "종류", "날짜", "제목", "링크"], ["add-1", "수요말씀", "2026-01-04", "제목", "https://youtu.be/abcdefghijk"]);
assert.deepEqual(old.post({ action: "read" }).added, [{ id: "add-1", category: "수요말씀", date: "2026-01-04", title: "제목", link: "https://youtu.be/abcdefghijk", folder: "" }]);
assert.equal(old.sheets["추가한 말씀"].d[0][5], "폴더 ID");
const code = require("fs").readFileSync(require("path").join(__dirname, "../apps-script/Code.gs"), "utf8");
// 로그인 확인을 거치지 않고 웹에서 부를 수 있는 함수가 없어야 한다.
assert.deepEqual([...code.matchAll(/^(?:async )?function\s+(\w+)/gm)].map(m => m[1]).filter(n => !n.endsWith("_")), ["doGet", "admin"]);
console.log("통과");
