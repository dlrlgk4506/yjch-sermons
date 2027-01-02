/**
 * 양주교회 말씀 관리자 저장소
 * 구글 시트의 확장 프로그램 > Apps Script에 붙여넣고 웹 앱으로 배포합니다.
 * 관리자 페이지는 교회 구글 계정(DOMAIN)으로 로그인한 사람만 쓸 수 있습니다.
 *
 * 아래 줄은 이 스크립트가 붙어 있는 시트 하나만 다루도록 권한을 줄입니다. 지우지 마세요.
 * @OnlyCurrentDoc
 */
const SITE = "https://dlrlgk4506.github.io/yjch-sermons/";
const ADDED = { name: "추가한 말씀", head: ["ID", "종류", "날짜", "제목", "링크"] };
const ORDER = { name: "순서", head: ["종류", "말씀 ID 순서"] };
const DOMAIN = "@yjjbch.org"; // 관리자 페이지를 쓸 수 있는 교회 계정

// 주소 뒤에 ?page=admin이 있으면 관리자 페이지, 없으면 말씀 페이지가 읽는 공개 목록
function doGet(e) {
  if (e && e.parameter && e.parameter.page === "admin") return adminPage_();
  const cache = CacheService.getScriptCache();
  let t = cache.get("public");
  if (!t) {
    t = JSON.stringify(Object.assign({ ok: true }, readAll_()));
    try { cache.put("public", t, 60); } catch (err) { /* 너무 크면 저장하지 않는다 */ }
  }
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.JSON);
}

// 화면 코드는 말씀 페이지 저장소의 site/admin.js에 있다. 화면만 고칠 때는 다시 배포하지 않아도 된다.
function adminPage_() {
  return HtmlService.createHtmlOutput(
    `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><link rel="stylesheet" href="${SITE}admin.css"></head><body>` +
    ["config.js", "sermons.js", "admin.js"].map(f => `<script src="${SITE}${f}"></script>`).join("") + "</body></html>"
  ).setTitle("말씀 관리").addMetaTag("viewport", "width=device-width, initial-scale=1");
}

// 이름 끝에 _가 없는 함수는 웹 페이지에서 누구나 부를 수 있다. doGet과 admin 말고는 모두 _를 붙여야 한다.
// 관리자 페이지의 모든 요청. 요청마다 로그인한 구글 계정을 확인한다.
function admin(q) {
  let lock;
  try {
    checkAdmin_();
    lock = LockService.getScriptLock();
    lock.waitLock(15000);
    return Object.assign({ ok: true }, handle_(q || {}));
  } catch (err) {
    if (!err.code) console.error(err);
    return { ok: false, code: err.code || "error", message: err.code ? err.message : "저장소에서 오류가 났습니다. 잠시 뒤 다시 해 주세요." };
  } finally {
    if (lock) lock.releaseLock();
  }
}

// getEffectiveUser는 배포한 사람을 돌려줄 수 있으므로 여기서 쓰면 안 된다.
function checkAdmin_() {
  const me = Session.getActiveUser().getEmail().trim().toLowerCase();
  if (!me) throw fail_("auth", "구글 계정을 확인하지 못했습니다. 교회 계정으로 로그인해 주세요.");
  if (!me.endsWith(DOMAIN)) throw fail_("auth", me + " 계정으로는 들어올 수 없습니다. 교회 계정으로 로그인해 주세요.");
}

function handle_(q) {
  if (q.action === "save") saveSermon_(q.item || {});
  else if (q.action === "delete") deleteSermon_(text_(q.id, 60));
  else if (q.action === "order") saveOrder_(text_(q.category, 30), q.ids);
  else if (q.action !== "read") throw fail_("input", "알 수 없는 요청입니다.");
  if (q.action !== "read") { SpreadsheetApp.flush(); CacheService.getScriptCache().remove("public"); }
  return readAll_();
}

function saveSermon_(v) {
  const category = text_(v.category, 30), title = text_(v.title, 200), link = text_(v.link, 1000), date = day_(v.date);
  if (!category || !title) throw fail_("input", "종류와 제목을 넣어 주세요.");
  if (!date) throw fail_("input", "날짜를 확인해 주세요.");
  if (!isLink_(link)) throw fail_("input", "링크는 https:// 로 시작하는 주소여야 합니다.");
  const sh = sheet_(ADDED), id = text_(v.id, 60);
  if (!id) { sh.appendRow(plain_(["add-" + Utilities.getUuid(), category, date, title, link])); return; }
  sh.getRange(rowOf_(sh, id), 1, 1, 5).setValues([plain_([id, category, date, title, link])]);
}

function deleteSermon_(id) {
  const sh = sheet_(ADDED);
  sh.deleteRow(rowOf_(sh, id));
}

// ids가 비어 있으면 저장한 순서를 지워 최신순으로 돌아간다.
function saveOrder_(category, ids) {
  if (!category || !Array.isArray(ids) || ids.length > 1000 || !ids.every(x => /^[\w-]{1,60}$/.test(x))) throw fail_("input", "순서를 저장할 수 없습니다.");
  const sh = sheet_(ORDER), i = rows_(sh).findIndex(r => r[0] === category);
  if (!ids.length) { if (i >= 0) sh.deleteRow(i + 2); return; }
  const row = plain_([category, ids.join(",")]);
  if (i >= 0) sh.getRange(i + 2, 1, 1, 2).setValues([row]);
  else sh.appendRow(row);
}

function readAll_() {
  const added = rows_(sheet_(ADDED))
    .map(r => ({ id: r[0], category: r[1].trim(), date: day_(r[2]), title: r[3].trim(), link: r[4].trim() }))
    .filter(v => v.id && v.category && v.title && v.date && isLink_(v.link));
  const order = {};
  rows_(sheet_(ORDER)).forEach(r => { if (r[0] && r[1]) order[r[0]] = r[1].split(","); });
  return { added: added, order: order };
}

function sheet_(s) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sh = book.getSheetByName(s.name);
  if (!sh) {
    sh = book.insertSheet(s.name);
    sh.appendRow(s.head);
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows_(sh) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, sh.getLastColumn()).getDisplayValues() : [];
}
function rowOf_(sh, id) {
  const i = rows_(sh).findIndex(r => r[0] === id);
  if (i < 0) throw fail_("input", "이미 지워진 말씀입니다. 페이지를 새로 열어 주세요.");
  return i + 2;
}
// 앞에 작은따옴표를 붙이면 시트가 수식이나 날짜로 바꾸지 않고 글자 그대로 저장한다.
function plain_(a) { return a.map(x => "'" + x); }
function text_(x, max) { return String(x == null ? "" : x).trim().slice(0, max); }
function isLink_(x) { return /^https?:\/\/[^\s"'<>]+$/i.test(x); }
// 시트에서 직접 고친 "2026. 1. 4" 같은 날짜도 2026-01-04로 맞춘다.
function day_(x) {
  const m = String(x || "").match(/^\s*(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? d.toISOString().slice(0, 10) : "";
}
function fail_(code, message) { const e = new Error(message); e.code = code; return e; }
