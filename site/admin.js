"use strict";
// Apps Script가 여는 관리자 화면. 구글 로그인 확인과 저장은 apps-script/Code.gs가 한다.
const SITE = "https://dlrlgk4506.github.io/yjch-sermons/";
document.body.insertAdjacentHTML("afterbegin", `
<header><h1>말씀 관리</h1><a href="https://dlrlgk4506.github.io/yjch-sermons/" target="_blank" rel="noopener">말씀 페이지</a></header>
<main>
  <div id="gate" class="denied"><p role="status">불러오고 있습니다.</p></div>
  <div id="work" hidden>
    <div class="tabs" role="group" aria-label="말씀 종류"></div>
    <div class="tools"><button id="add" class="main">말씀 추가</button><button id="reset">최신순으로 되돌리기</button></div>
    <p class="note" id="note" role="status"></p>
    <ol id="list"></ol>
  </div>
</main>
<div class="bar" id="bar" hidden><p>바꾼 순서가 아직 저장되지 않았습니다.</p><button id="undo">취소</button><button id="keep" class="main">순서 저장</button></div>
<div id="toast" role="status" hidden></div>
<dialog id="box" aria-labelledby="boxname">
  <form id="edit">
    <h2 id="boxname"></h2>
    <label>종류<select name="category"></select></label>
    <label>날짜<input type="date" name="date" required max="2099-12-31"></label>
    <label>제목<input name="title" maxlength="200" required></label>
    <label>링크<input type="url" name="link" maxlength="1000" placeholder="https://" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="https:// 로 시작하는 주소" required></label>
    <p class="err" role="alert" hidden></p>
    <div class="end"><button type="button" id="close">취소</button><button class="main">저장</button></div>
  </form>
</dialog>
<dialog id="ask"><form method="dialog"><p></p><div class="end"><button value="no">취소</button><button value="yes" class="main">확인</button></div></form></dialog>
`);

const $ = id => document.getElementById(id), edit = $("edit"), box = $("box");
let saved = null, now = C.categories[0], editing = "";
const drive = {}, draft = {}; // 종류별 드라이브 파일, 종류별 저장 전 순서

const error = (form, text) => { const p = form.querySelector(".err"); p.textContent = text; p.hidden = !text; };
let timer;
function toast(text) { $("toast").textContent = text; $("toast").hidden = false; clearTimeout(timer); timer = setTimeout(() => { $("toast").hidden = true; }, 4000); }

function ask(text) {
  const d = $("ask");
  d.querySelector("p").textContent = text;
  d.returnValue = "";
  d.showModal();
  return new Promise(r => { d.onclose = () => r(d.returnValue === "yes"); });
}

// 요청하는 동안 화면을 막아 두 번 눌리지 않게 한다.
async function send(q) {
  document.body.inert = true;
  try {
    const d = await new Promise((ok, no) => google.script.run.withSuccessHandler(ok).withFailureHandler(no).admin(q))
      .catch(e => { console.error(e); throw new Error("저장소에 연결하지 못했습니다. 잠시 뒤 다시 해 주세요."); });
    if (!d.ok) throw Object.assign(new Error(d.message), { code: d.code });
    saved = { added: d.added, order: d.order };
  } finally { document.body.inert = false; }
}

// 드라이브 API 키는 말씀 페이지 주소에서만 쓸 수 있어서, 그 주소의 drive.html을 숨겨 열고 목록을 받는다.
function driveList() {
  const f = el("iframe");
  f.hidden = true; f.src = SITE + "drive.html";
  addEventListener("message", e => {
    if (e.source !== f.contentWindow || e.origin !== new URL(SITE).origin) return;
    drive[e.data.title] = e.data.files ? { files: e.data.files, state: "ok" } : { files: [], state: "fail" };
    if (saved) draw();
  });
  document.body.append(f);
}

const items = c => arrange(c, drive[c.title]?.files || [], saved.added, draft[c.title] || saved.order[c.title]);

function draw() {
  document.querySelector(".tabs").replaceChildren(...C.categories.map(c => {
    const b = el("button", "", c.title);
    b.setAttribute("aria-pressed", c === now);
    b.onclick = () => { now = c; draw(); };
    return b;
  }));
  $("bar").hidden = !Object.keys(draft).length;
  const c = now;
  const state = c.folders.length ? drive[c.title]?.state || "load" : "ok", all = items(c), ready = state === "ok";
  $("note").textContent = state === "load" ? "드라이브 목록을 불러오고 있습니다." : state === "fail" ? "드라이브 목록을 불러오지 못해 순서를 바꿀 수 없습니다. 페이지를 새로 열어 주세요." :
    !all.length ? "아직 말씀이 없습니다." : draft[c.title] || saved.order[c.title] ? `${all.length}개, 직접 정한 순서` : `${all.length}개, 최신순`;
  $("reset").disabled = !ready || !(draft[c.title] || saved.order[c.title]);
  $("list").replaceChildren(...all.map((v, i) => row(c, all, v, i, ready)));
}

function row(c, all, v, i, ready) {
  const a = el("a", "", v.title);
  a.href = v.link; a.target = "_blank"; a.rel = "noopener";
  const what = el("div", "what", el("div", "note", [v.date, v.speaker, v.added && "직접 추가"].filter(Boolean).join(" · ")), a);
  const acts = el("div", "acts");
  const move = (to, act) => {
    const ids = all.map(x => x.id);
    ids.splice(to, 0, ...ids.splice(i, 1));
    draft[c.title] = ids;
    draw();
    const r = $("list").children[to], b = r.querySelector(`[data-act=${act}]`);
    (b.disabled ? r.querySelector("select") : b).focus();
  };
  if (v.added) {
    const e = el("button", "", "수정"), d = el("button", "red", "삭제");
    e.onclick = () => openBox(v.added);
    d.onclick = async () => {
      if (!await ask(`"${v.title}" 말씀을 삭제할까요?`)) return;
      try { await send({ action: "delete", id: v.id }); toast("삭제했습니다."); draw(); } catch (x) { toast(x.message); }
    };
    acts.append(e, d);
  }
  const pick = el("select");
  pick.dataset.act = "pick"; pick.setAttribute("aria-label", `${v.title} 순서`);
  pick.append(...all.map((_, n) => new Option(n + 1, n, false, n === i)));
  pick.disabled = !ready; pick.onchange = () => move(+pick.value, "pick");
  const step = (by, act, name, path) => {
    const b = el("button", "step");
    b.dataset.act = act; b.setAttribute("aria-label", `${v.title} ${name}`);
    b.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    b.disabled = !ready || !all[i + by]; b.onclick = () => move(i + by, act);
    return b;
  };
  acts.append(pick, step(-1, "up", "위로", "M4 12.5l6-6 6 6"), step(1, "down", "아래로", "M4 7.5l6 6 6-6"));
  return el("li", "", what, acts);
}

function openBox(v) {
  editing = v ? v.id : "";
  $("boxname").textContent = v ? "말씀 수정" : "말씀 추가";
  edit.reset(); error(edit, "");
  const f = edit.elements;
  f.category.value = v ? v.category : now.title;
  if (v) { f.date.value = v.date; f.title.value = v.title; f.link.value = v.link; }
  box.showModal();
}

edit.onsubmit = async e => {
  e.preventDefault(); error(edit, "");
  const b = edit.querySelector(".main"), v = Object.fromEntries(new FormData(edit));
  b.textContent = "저장하고 있습니다";
  try {
    await send({ action: "save", item: { ...v, id: editing } });
    now = C.categories.find(c => c.title === v.category) || now;
    box.close(); draw(); toast("저장했습니다.");
  } catch (x) { error(edit, x.message); }
  b.textContent = "저장";
};
$("add").onclick = () => openBox();
$("close").onclick = () => box.close();
$("undo").onclick = () => { for (const k in draft) delete draft[k]; draw(); };
$("keep").onclick = async () => {
  try {
    for (const k of Object.keys(draft)) {
      await send({ action: "order", category: k, ids: items(C.categories.find(c => c.title === k)).map(v => v.id) });
      delete draft[k];
    }
    toast("순서를 저장했습니다.");
  } catch (x) { toast(x.message); }
  draw();
};
$("reset").onclick = async () => {
  if (!await ask(`${now.title}을 최신순으로 되돌릴까요?`)) return;
  try {
    if (saved.order[now.title]) await send({ action: "order", category: now.title, ids: [] });
    delete draft[now.title]; draw(); toast("최신순으로 되돌렸습니다.");
  } catch (x) { toast(x.message); }
};
addEventListener("beforeunload", e => { if (Object.keys(draft).length) e.preventDefault(); });

edit.elements.category.append(...C.categories.map(c => new Option(c.title)));
driveList();
send({ action: "read" }).then(() => { $("gate").hidden = true; $("work").hidden = false; draw(); }, e => {
  const again = el("a", "", "다른 계정으로 로그인");
  again.href = "https://accounts.google.com/AccountChooser?continue=" + encodeURIComponent(C.admin); again.target = "_top";
  $("gate").replaceChildren(el("p", "err", e.message), ...(C.admin ? [again] : []));
});
