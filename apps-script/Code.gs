/**
 * 양주교회 말씀 관리자 저장소
 * 구글 시트의 확장 프로그램 > Apps Script에 붙여넣고 웹 앱으로 배포합니다.
 * 관리자 페이지는 교회 구글 계정(DOMAIN)으로 로그인한 사람만 쓸 수 있습니다.
 *
 * 아래 줄은 이 스크립트가 붙어 있는 시트 하나만 다루도록 권한을 줄입니다. 지우지 마세요.
 * @OnlyCurrentDoc
 */
const SITE = "https://dlrlgk4506.github.io/yjch-sermons/";
const ADDED = { name: "추가한 말씀", head: ["ID", "종류", "날짜", "제목", "링크", "폴더 ID"] };
const ORDER = { name: "순서", head: ["종류", "말씀 ID 순서"] };
const FOLDER = { name: "폴더", head: ["ID", "종류", "폴더 이름", "만든 날"] };
const PIC = { name: "섬네일", head: ["말씀 ID", "사진 ID", "사진"] };
const DOMAIN = "@yjjbch.org"; // 관리자 페이지를 쓸 수 있는 교회 계정

// 주소 뒤에 ?page=admin이 있으면 관리자 페이지, 없으면 말씀 페이지가 읽는 공개 목록
function doGet(e) {
  if (e && e.parameter && e.parameter.page === "admin") return adminPage_();
  if (e && e.parameter && e.parameter.pics) return json_({ ok: true, images: images_(e.parameter.pics.split(",")) });
  const cache = CacheService.getScriptCache();
  let t = cache.get("public");
  if (!t) {
    t = JSON.stringify(Object.assign({ ok: true }, readAll_()));
    try { cache.put("public", t, 60); } catch (err) { /* 너무 크면 저장하지 않는다 */ }
  }
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.JSON);
}
function json_(v) { return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON); }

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
  if (q.action === "pics") return { images: images_(Array.isArray(q.keys) ? q.keys : []) };
  if (q.action === "save") saveSermon_(q.item || {});
  else if (q.action === "delete") deleteSermon_(text_(q.id, 60));
  else if (q.action === "order") saveOrder_(text_(q.category, 60), q.ids); // 종류 이름 또는 폴더 ID
  else if (q.action === "folder") saveFolder_(q.item || {});
  else if (q.action === "deleteFolder") deleteFolder_(text_(q.id, 60));
  else if (q.action === "pic") savePic_(text_(q.id, 60), String(q.data || ""));
  else if (q.action !== "read") throw fail_("input", "알 수 없는 요청입니다.");
  if (q.action !== "read") { SpreadsheetApp.flush(); CacheService.getScriptCache().remove("public"); }
  return readAll_();
}

function saveSermon_(v) {
  const category = text_(v.category, 30), title = text_(v.title, 200), link = text_(v.link, 1000), date = day_(v.date), folder = text_(v.folder, 60);
  if (!category || !title) throw fail_("input", "종류와 제목을 넣어 주세요.");
  if (!date) throw fail_("input", "날짜를 확인해 주세요.");
  if (!isLink_(link)) throw fail_("input", "링크는 https:// 로 시작하는 주소여야 합니다.");
  if (folder && !isId_(folder)) throw fail_("input", "폴더를 확인해 주세요.");
  const sh = sheet_(ADDED), id = text_(v.id, 60);
  if (!id) { sh.appendRow(plain_(["add-" + Utilities.getUuid(), category, date, title, link, folder])); return; }
  sh.getRange(rowOf_(sh, id), 1, 1, 6).setValues([plain_([id, category, date, title, link, folder])]);
}

function deleteSermon_(id) {
  const sh = sheet_(ADDED);
  sh.deleteRow(rowOf_(sh, id));
  savePic_(id, "");
}

function saveFolder_(v) {
  const category = text_(v.category, 30), name = text_(v.name, 100), id = text_(v.id, 60);
  if (!category || !name) throw fail_("input", "폴더 이름을 넣어 주세요.");
  const sh = sheet_(FOLDER);
  if (!id) { sh.appendRow(plain_(["fold-" + Utilities.getUuid(), category, name, new Date().toISOString().slice(0, 10)])); return; }
  sh.getRange(rowOf_(sh, id), 3, 1, 1).setValues([plain_([name])]);
}

function deleteFolder_(id) {
  const sh = sheet_(FOLDER), n = rowOf_(sh, id);
  if (rows_(sheet_(ADDED)).some(r => r[5] === id)) throw fail_("input", "폴더 안의 말씀을 먼저 삭제하거나 다른 폴더로 옮겨 주세요.");
  sh.deleteRow(n);
  saveOrder_(id, []);
  savePic_(id, "");
}

// 사진은 화면에서 작게 줄인 JPEG을 base64 글자로 받아 시트 한 칸(최대 5만 자)에 넣는다. data가 비어 있으면 원래 섬네일로 돌아간다.
function savePic_(id, data) {
  if (!isId_(id)) throw fail_("input", "말씀을 확인해 주세요.");
  if (data && (data.length > 45000 || !/^\/9j\/[A-Za-z0-9+\/]+=*$/.test(data))) throw fail_("input", "이 사진은 저장할 수 없습니다. 다른 사진을 골라 주세요.");
  const sh = sheet_(PIC), i = rows_(sh, 2).findIndex(r => r[0] === id);
  if (!data) { if (i >= 0) sh.deleteRow(i + 2); return; }
  const row = plain_([id, Utilities.getUuid(), data]);
  if (i >= 0) sh.getRange(i + 2, 1, 1, 3).setValues([row]);
  else sh.appendRow(row);
}

// 사진 ID로 사진을 찾는다. 사진을 바꾸면 사진 ID도 바뀌므로 오래 저장해 두어도 된다.
function images_(keys) {
  keys = keys.filter(isId_).slice(0, 20);
  const cache = CacheService.getScriptCache(), had = cache.getAll(keys.map(k => "pic-" + k)), out = {};
  let sh, rows;
  keys.forEach(k => {
    let data = had["pic-" + k];
    if (!data) {
      if (!sh) { sh = sheet_(PIC); rows = rows_(sh, 2); }
      const i = rows.findIndex(r => r[1] === k);
      if (i < 0) return;
      data = String(sh.getRange(i + 2, 3, 1, 1).getValues()[0][0]);
      try { cache.put("pic-" + k, data, 21600); } catch (err) { /* 저장하지 못하면 다음에 시트에서 다시 읽는다 */ }
    }
    out[k] = data;
  });
  return out;
}

// ids가 비어 있으면 저장한 순서를 지워 최신순으로 돌아간다.
function saveOrder_(category, ids) {
  if (!category || !Array.isArray(ids) || ids.length > 1000 || !ids.every(isId_)) throw fail_("input", "순서를 저장할 수 없습니다.");
  const sh = sheet_(ORDER), i = rows_(sh).findIndex(r => r[0] === category);
  if (!ids.length) { if (i >= 0) sh.deleteRow(i + 2); return; }
  const row = plain_([category, ids.join(",")]);
  if (i >= 0) sh.getRange(i + 2, 1, 1, 2).setValues([row]);
  else sh.appendRow(row);
}

function readAll_() {
  const added = rows_(sheet_(ADDED))
    .map(r => ({ id: r[0], category: r[1].trim(), date: day_(r[2]), title: r[3].trim(), link: r[4].trim(), folder: (r[5] || "").trim() }))
    .filter(v => v.id && v.category && v.title && v.date && isLink_(v.link));
  const order = {};
  rows_(sheet_(ORDER)).forEach(r => { if (r[0] && r[1]) order[r[0]] = r[1].split(","); });
  const folders = rows_(sheet_(FOLDER)).map(r => ({ id: r[0], category: r[1].trim(), name: r[2].trim(), date: day_(r[3]) })).filter(v => v.id && v.category && v.name);
  const pics = {};
  rows_(sheet_(PIC), 2).forEach(r => { if (r[0] && r[1]) pics[r[0]] = r[1]; });
  // v는 화면이 이 코드가 폴더와 섬네일을 저장할 수 있는지 확인하는 번호다.
  return { v: 2, added: added, order: order, folders: folders, pics: pics };
}

function sheet_(s) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sh = book.getSheetByName(s.name);
  if (!sh) {
    sh = book.insertSheet(s.name);
    sh.appendRow(s.head);
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < s.head.length) sh.getRange(1, 1, 1, s.head.length).setValues([s.head]); // 예전 시트에 새 칸을 더한다.
  return sh;
}
function rows_(sh, width) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, width || sh.getLastColumn()).getDisplayValues() : [];
}
function rowOf_(sh, id) {
  const i = rows_(sh).findIndex(r => r[0] === id);
  if (i < 0) throw fail_("input", "이미 지워진 항목입니다. 페이지를 새로 열어 주세요.");
  return i + 2;
}
// 앞에 작은따옴표를 붙이면 시트가 수식이나 날짜로 바꾸지 않고 글자 그대로 저장한다.
function plain_(a) { return a.map(x => "'" + x); }
function text_(x, max) { return String(x == null ? "" : x).trim().slice(0, max); }
function isId_(x) { return /^[\w-]{1,60}$/.test(x); }
function isLink_(x) { return /^https?:\/\/[^\s"'<>]+$/i.test(x); }
// 시트에서 직접 고친 "2026. 1. 4" 같은 날짜도 2026-01-04로 맞춘다.
function day_(x) {
  const m = String(x || "").match(/^\s*(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? d.toISOString().slice(0, 10) : "";
}
function fail_(code, message) { const e = new Error(message); e.code = code; return e; }
