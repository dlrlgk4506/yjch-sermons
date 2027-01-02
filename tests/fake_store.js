// apps-script/Code.gs를 가짜 구글 서비스 위에서 그대로 실행한다.
const fs = require("fs"), vm = require("vm"), path = require("path"), crypto = require("crypto");
module.exports = (user = "test@yjjbch.org") => {
  const who = { user }, sheets = {}, cache = new Map();
  const cell = x => String(x).replace(/^'/, "");
  const make = () => {
    const d = [];
    return {
      d, setFrozenRows() {}, appendRow: r => { d.push(r.map(cell)); }, deleteRow: n => { d.splice(n - 1, 1); },
      getLastRow: () => d.length, getLastColumn: () => d[0].length,
      getRange: (r, c, n, w) => ({
        getDisplayValues: () => d.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + w)),
        getValues: () => d.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + w)),
        setValues: v => v.forEach((x, i) => { x.forEach((y, j) => { d[r - 1 + i][c - 1 + j] = cell(y); }); })
      })
    };
  };
  const g = vm.createContext({
    console: { error() {} },
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = make()) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, getAll: ks => Object.fromEntries(ks.filter(k => cache.has(k)).map(k => [k, cache.get(k)])), put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => who.user }) },
    HtmlService: { createHtmlOutput: t => ({ t, setTitle() { return this; }, addMetaTag() { return this; } }) },
    Utilities: { getUuid: () => crypto.randomUUID() },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../apps-script/Code.gs"), "utf8"), g);
  return { who, sheets, pics: k => JSON.parse(g.doGet({ parameter: { pics: k } })), page: () => g.doGet({ parameter: { page: "admin" } }).t, get: () => JSON.parse(g.doGet({ parameter: {} })), post: q => JSON.parse(JSON.stringify(g.admin(q))) };
};
