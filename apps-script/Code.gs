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
  if (e && e.parameter && e.parameter.page === "admin") return adminPage();
  const cache = CacheService.getScriptCache();
  let t = cache.get("public");
  if (!t) {
    t = JSON.stringify(Object.assign({ ok: true }, readAll()));
    try { cache.put("public", t, 60); } catch (err) { /* 너무 크면 저장하지 않는다 */ }
  }
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.JSON);
}

// 화면 코드는 말씀 페이지 저장소의 site/admin.js에 있다. 화면만 고칠 때는 다시 배포하지 않아도 된다.
function adminPage() {
  return HtmlService.createHtmlOutput(
    `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><link rel="stylesheet" href="${SITE}admin.css"></head><body>` +
    ["config.js", "sermons.js", "admin.js"].map(f => `<script src="${SITE}${f}"></script>`).join("") + "</body></html>"
  ).setTitle("말씀 관리").addMetaTag("viewport", "width=device-width, initial-scale=1");
}

// 관리자 페이지의 모든 요청. 요청마다 로그인한 구글 계정을 확인한다.
function admin(q) {
  let lock;
  try {
    checkAdmin();
    lock = LockService.getScriptLock();
    lock.waitLock(15000);
    return Object.assign({ ok: true }, handle(q || {}));
  } catch (err) {
    if (!err.code) console.error(err);
    return { ok: false, code: err.code || "error", message: err.code ? err.message : "저장소에서 오류가 났습니다. 잠시 뒤 다시 해 주세요." };
  } finally {
    if (lock) lock.releaseLock();
  }
}

// getEffectiveUser는 배포한 사람을 돌려줄 수 있으므로 여기서 쓰면 안 된다.
function checkAdmin() {
  const me = Session.getActiveUser().getEmail().trim().toLowerCase();
  if (!me) throw fail("auth", "구글 계정을 확인하지 못했습니다. 교회 계정으로 로그인해 주세요.");
  if (!me.endsWith(DOMAIN)) throw fail("auth", me + " 계정으로는 들어올 수 없습니다. 교회 계정으로 로그인해 주세요.");
}

function handle(q) {
  if (q.action === "save") saveSermon(q.item || {});
  else if (q.action === "delete") deleteSermon(text(q.id, 60));
  else if (q.action === "order") saveOrder(text(q.category, 30), q.ids);
  else if (q.action !== "read") throw fail("input", "알 수 없는 요청입니다.");
  if (q.action !== "read") { SpreadsheetApp.flush(); CacheService.getScriptCache().remove("public"); }
  return readAll();
}

function saveSermon(v) {
  const category = text(v.category, 30), title = text(v.title, 200), link = text(v.link, 1000), date = day(v.date);
  if (!category || !title) throw fail("input", "종류와 제목을 넣어 주세요.");
  if (!date) throw fail("input", "날짜를 확인해 주세요.");
  if (!isLink(link)) throw fail("input", "링크는 https:// 로 시작하는 주소여야 합니다.");
  const sh = sheet(ADDED), id = text(v.id, 60);
  if (!id) { sh.appendRow(plain(["add-" + Utilities.getUuid(), category, date, title, link])); return; }
  sh.getRange(rowOf(sh, id), 1, 1, 5).setValues([plain([id, category, date, title, link])]);
}

function deleteSermon(id) {
  const sh = sheet(ADDED);
  sh.deleteRow(rowOf(sh, id));
}

// ids가 비어 있으면 저장한 순서를 지워 최신순으로 돌아간다.
function saveOrder(category, ids) {
  if (!category || !Array.isArray(ids) || ids.length > 1000 || !ids.every(x => /^[\w-]{1,60}$/.test(x))) throw fail("input", "순서를 저장할 수 없습니다.");
  const sh = sheet(ORDER), i = rows(sh).findIndex(r => r[0] === category);
  if (!ids.length) { if (i >= 0) sh.deleteRow(i + 2); return; }
  const row = plain([category, ids.join(",")]);
  if (i >= 0) sh.getRange(i + 2, 1, 1, 2).setValues([row]);
  else sh.appendRow(row);
}

function readAll() {
  const added = rows(sheet(ADDED))
    .map(r => ({ id: r[0], category: r[1].trim(), date: day(r[2]), title: r[3].trim(), link: r[4].trim() }))
    .filter(v => v.id && v.category && v.title && v.date && isLink(v.link));
  const order = {};
  rows(sheet(ORDER)).forEach(r => { if (r[0] && r[1]) order[r[0]] = r[1].split(","); });
  return { added: added, order: order };
}

function sheet(s) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sh = book.getSheetByName(s.name);
  if (!sh) {
    sh = book.insertSheet(s.name);
    sh.appendRow(s.head);
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows(sh) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, sh.getLastColumn()).getDisplayValues() : [];
}
function rowOf(sh, id) {
  const i = rows(sh).findIndex(r => r[0] === id);
  if (i < 0) throw fail("input", "이미 지워진 말씀입니다. 페이지를 새로 열어 주세요.");
  return i + 2;
}
// 앞에 작은따옴표를 붙이면 시트가 수식이나 날짜로 바꾸지 않고 글자 그대로 저장한다.
function plain(a) { return a.map(x => "'" + x); }
function text(x, max) { return String(x == null ? "" : x).trim().slice(0, max); }
function isLink(x) { return /^https?:\/\/[^\s"'<>]+$/i.test(x); }
// 시트에서 직접 고친 "2026. 1. 4" 같은 날짜도 2026-01-04로 맞춘다.
function day(x) {
  const m = String(x || "").match(/^\s*(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? d.toISOString().slice(0, 10) : "";
}
function fail(code, message) { const e = new Error(message); e.code = code; return e; }
