"use strict";
// Apps Script가 여는 관리자 화면. 구글 로그인 확인과 저장은 apps-script/Code.gs가 한다.
const SITE = "https://dlrlgk4506.github.io/yjch-sermons/";
document.body.insertAdjacentHTML("afterbegin", `
<header><h1>말씀 관리</h1><a href="https://dlrlgk4506.github.io/yjch-sermons/" target="_blank" rel="noopener">말씀 페이지</a></header>
<main>
  <div id="gate" class="denied"><p role="status">불러오고 있습니다.</p></div>
  <div id="work" hidden>
    <div class="tabs" role="group" aria-label="말씀 종류"></div>
    <p class="warn" id="old" hidden>폴더 만들기, 섬네일 변경, 음성 추가는 구글 시트의 Apps Script 코드를 새 버전으로 바꾼 뒤부터 쓸 수 있습니다.</p>
    <div class="path" id="path" hidden><button id="back">목록으로</button><h2 id="inside"></h2></div>
    <div class="tools"><button id="addfolder" class="main">폴더 만들기</button><button id="add" class="main">말씀 추가</button><button id="reset">최신순으로 되돌리기</button><button id="places">종류 순서 바꾸기</button></div>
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
    <label id="where">폴더<select name="folder"></select></label>
    <label>날짜<input type="date" name="date" required max="2099-12-31"></label>
    <label>제목<input name="title" maxlength="200" required></label>
    <label>링크<input type="url" name="link" maxlength="1000" placeholder="https://" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="https:// 로 시작하는 주소" required></label>
    <p class="err" role="alert" hidden></p>
    <div class="end"><button type="button" id="close">취소</button><button class="main">저장</button></div>
  </form>
</dialog>
<dialog id="fbox" aria-labelledby="fboxname">
  <form id="fedit">
    <h2 id="fboxname"></h2>
    <label>폴더 이름<input name="name" maxlength="100" placeholder="예: 1월 대전도집회 홍길동P" required></label>
    <p class="note">이름 끝의 P는 목사, E는 전도사로 나옵니다. 말씀을 넣기 전까지는 말씀 페이지에 나오지 않습니다.</p>
    <p class="err" role="alert" hidden></p>
    <div class="end"><button type="button" id="fclose">취소</button><button class="main">저장</button></div>
  </form>
</dialog>
<dialog id="cbox" aria-labelledby="cboxname">
  <form id="cedit">
    <h2 id="cboxname">종류 순서 바꾸기</h2>
    <p class="note">말씀 페이지에 위에서부터 이 순서로 나옵니다.</p>
    <ol id="clist"></ol>
    <p class="err" role="alert" hidden></p>
    <div class="end"><button type="button" id="cclose">취소</button><button class="main">저장</button></div>
  </form>
</dialog>
<dialog id="sbox" aria-labelledby="sboxname">
  <form id="sedit">
    <h2 id="sboxname">음성(mp3) 추가</h2>
    <p id="swhat"></p>
    <p class="note" id="snote"></p>
    <label>음성 링크<input type="url" name="link" maxlength="1000" placeholder="https://" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="https:// 로 시작하는 주소" required></label>
    <p class="err" role="alert" hidden></p>
    <div class="end"><button type="button" id="sdel" class="red">음성 삭제</button><button type="button" id="sclose">취소</button><button class="main">저장</button></div>
  </form>
</dialog>
<dialog id="pbox" aria-labelledby="pboxname">
  <form id="pedit">
    <h2 id="pboxname">섬네일 변경</h2>
    <p id="pwhat"></p>
    <div class="frame" id="pview"></div>
    <p class="note" id="pnote"></p>
    <label class="file">사진 고르기<input type="file" accept="image/jpeg,image/png,image/webp"></label>
    <p class="err" role="alert" hidden></p>
    <div class="end"><button type="button" id="porig">원래 섬네일로</button><button type="button" id="pclose">취소</button><button class="main">저장</button></div>
  </form>
</dialog>
<dialog id="ask"><form method="dialog"><p></p><div class="end"><button value="no">취소</button><button value="yes" class="main">확인</button></div></form></dialog>
`);

const $ = id => document.getElementById(id), edit = $("edit"), box = $("box");
let saved = null, now = C.categories[0], inside = "", editing = ""; // inside는 열어 둔 폴더의 ID
const drive = {}, draft = {}; // 종류별 드라이브 내용, 종류 이름이나 폴더 ID별 저장 전 순서
const NONE = { files: [], groups: [] };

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
  try { saved = normal(await call(q)); } finally { document.body.inert = false; }
}
async function call(q) {
  const d = await new Promise((ok, no) => google.script.run.withSuccessHandler(ok).withFailureHandler(no).admin(q))
    .catch(e => { console.error(e); throw new Error("저장소에 연결하지 못했습니다. 잠시 뒤 다시 해 주세요."); });
  if (!d.ok) throw Object.assign(new Error(d.message), { code: d.code });
  return d;
}
fetchPics = keys => call({ action: "pics", keys }).then(d => d.images);

// 드라이브 API 키는 말씀 페이지 주소에서만 쓸 수 있어서, 그 주소의 drive.html을 숨겨 열고 목록을 받는다.
function driveList() {
  const f = el("iframe");
  f.hidden = true; f.src = SITE + "drive.html";
  addEventListener("message", e => {
    if (e.source !== f.contentWindow || e.origin !== new URL(SITE).origin) return;
    drive[e.data.title] = e.data.files ? { files: e.data.files, groups: e.data.groups || [], state: "ok" } : { ...NONE, state: "fail" };
    if (saved) draw();
  });
  document.body.append(f);
}

const items = c => arrange(c, drive[c.title] || NONE, { ...saved, order: { ...saved.order, ...draft } });
const folders = c => items(c).filter(v => v.items);
// 종류 이름이나 폴더 ID로 그 안의 목록을 찾는다.
function listOf(key) {
  const c = C.categories.find(c => c.title === key);
  if (c) return items(c);
  for (const g of C.categories) if (g.groupFolder) { const f = folders(g).find(v => v.id === key); if (f) return f.items; }
  return [];
}

function draw() {
  document.querySelector(".tabs").replaceChildren(...placed(saved.order).map(c => {
    const b = el("button", "", c.title);
    b.setAttribute("aria-pressed", c === now);
    b.onclick = () => { now = c; inside = ""; draw(); };
    return b;
  }));
  $("bar").hidden = !Object.keys(draft).length;
  const c = now, folder = inside && folders(c).find(v => v.id === inside), key = folder ? inside : c.title, fresh = saved.v >= 2;
  if (!folder) inside = "";
  $("old").hidden = fresh;
  $("path").hidden = !folder;
  $("inside").textContent = folder ? folder.name : "";
  $("addfolder").hidden = !c.groupFolder || !!folder || !fresh;
  $("add").hidden = !!c.groupFolder && !fresh;
  $("add").className = $("addfolder").hidden ? "main" : "";
  const basic = folder ? "일차순" : "최신순";
  $("reset").textContent = `${basic}으로 되돌리기`;
  const state = inDrive(c) ? drive[c.title]?.state || "load" : "ok", all = folder ? folder.items : items(c), ready = state === "ok" && (!folder || fresh);
  $("note").textContent = state === "load" ? "드라이브 목록을 불러오고 있습니다." : state === "fail" ? "드라이브 목록을 불러오지 못해 순서를 바꿀 수 없습니다. 페이지를 새로 열어 주세요." :
    !all.length ? "아직 말씀이 없습니다." : draft[key] || saved.order[key] ? `${all.length}개, 직접 정한 순서` : `${all.length}개, ${basic}`;
  $("reset").disabled = !ready || !(draft[key] || saved.order[key]);
  $("list").replaceChildren(...all.map((v, i) => row(key, all, v, i, ready)));
}

// 위로, 아래로 버튼. total이 0이면 둘 다 누를 수 없다.
function steps(title, i, total, move) {
  return [[-1, "up", "위로", "M4 12.5l6-6 6 6"], [1, "down", "아래로", "M4 7.5l6 6 6-6"]].map(([by, act, name, path]) => {
    const b = el("button", "step");
    b.type = "button"; b.dataset.act = act; b.setAttribute("aria-label", `${title} ${name}`);
    b.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    b.disabled = i + by < 0 || i + by >= total; b.onclick = () => move(i + by, act);
    return b;
  });
}

// 종류 순서
let places = [];
function drawPlaces() {
  $("clist").replaceChildren(...places.map((c, i) => el("li", "", el("div", "what", c.title), el("div", "acts", ...steps(c.title, i, places.length, (to, act) => {
    places.splice(to, 0, ...places.splice(i, 1));
    drawPlaces();
    const r = $("clist").children[to];
    (r.querySelector(`[data-act=${act}]:enabled`) || r.querySelector(".step:enabled")).focus();
  })))));
}
$("places").onclick = () => { places = placed(saved.order); error($("cedit"), ""); drawPlaces(); $("cbox").showModal(); };
$("cclose").onclick = () => $("cbox").close();
$("cedit").onsubmit = async e => {
  e.preventDefault(); error($("cedit"), "");
  try {
    await send({ action: "order", category: PLACE, ids: places.map(c => c.id) });
    $("cbox").close(); draw(); toast("종류 순서를 저장했습니다.");
  } catch (x) { error($("cedit"), x.message); }
};

function row(key, all, v, i, ready) {
  const a = el(v.items ? "button" : "a", v.items ? "open" : "", v.items ? v.name : v.title);
  if (v.items) a.onclick = () => { inside = v.id; draw(); scrollTo(0, 0); $("back").focus({ preventScroll: true }); };
  else { a.href = v.link; a.target = "_blank"; a.rel = "noopener"; }
  const pic = el("button", "frame", ...(saved.v >= 2 ? [el("span", "", "변경")] : []));
  pic.setAttribute("aria-label", `${v.name || v.title} 섬네일 변경`); pic.disabled = saved.v < 2;
  showPic(pic, v); pic.onclick = () => openPic(v);
  const what = el("div", "what", el("div", "note", [v.date, v.speaker, v.items && `말씀 ${v.items.length}개`, v.sound && "음성 있음", (v.added || v.own) && "직접 추가"].filter(Boolean).join(" · ")), a);
  const acts = el("div", "acts");
  const move = (to, act) => {
    const ids = all.map(x => x.id);
    ids.splice(to, 0, ...ids.splice(i, 1));
    draft[key] = ids;
    draw();
    const r = $("list").children[to], b = r.querySelector(`[data-act=${act}]`);
    (b.disabled ? r.querySelector("select") : b).focus();
  };
  if (!v.items && saved.v >= 2) {
    const b = el("button", "", v.ownSound ? "음성 수정" : "음성 추가");
    b.onclick = () => openSoundBox(v);
    acts.append(b);
  }
  if (v.added) {
    const e = el("button", "", "수정"), d = el("button", "red", "삭제");
    e.onclick = () => openBox(v.added);
    d.onclick = async () => {
      if (!await ask(`"${v.title}" 말씀을 삭제할까요?`)) return;
      try { if (v.ownSound) await send({ action: "delete", id: v.ownSound.id }); await send({ action: "delete", id: v.id }); toast("삭제했습니다."); draw(); } catch (x) { toast(x.message); }
    };
    acts.append(e, d);
  }
  if (v.own) {
    const e = el("button", "", "이름 수정"), d = el("button", "red", "삭제");
    e.onclick = () => openFolderBox(v.own);
    d.onclick = async () => {
      if (!await ask(`"${v.name}" 폴더를 삭제할까요?`)) return;
      try { await send({ action: "deleteFolder", id: v.id }); delete draft[v.id]; toast("삭제했습니다."); draw(); } catch (x) { toast(x.message); }
    };
    acts.append(e, d);
  }
  const pick = el("select");
  pick.dataset.act = "pick"; pick.setAttribute("aria-label", `${v.title} 순서`);
  pick.append(...all.map((_, n) => new Option(n + 1, n, false, n === i)));
  pick.disabled = !ready; pick.onchange = () => move(+pick.value, "pick");
  acts.append(pick, ...steps(v.title, i, ready ? all.length : 0, move));
  return el("li", "", pic, what, acts);
}

// 말씀에 음성 붙이기
let soundFor = null;
function openSoundBox(v) {
  soundFor = v;
  $("sedit").reset(); error($("sedit"), "");
  $("sboxname").textContent = v.ownSound ? "음성(mp3) 수정" : "음성(mp3) 추가";
  $("swhat").textContent = v.title;
  $("snote").textContent = v.sound && !v.ownSound ? "드라이브에 있는 같은 이름의 음성이 이미 연결되어 있습니다. 링크를 저장하면 그 음성 대신 나옵니다." :
    "구글 드라이브에 올린 mp3의 공유 링크를 넣어 주세요. 링크가 있는 사람은 누구나 볼 수 있게 공유되어 있어야 합니다.";
  $("sedit").elements.link.value = v.ownSound ? v.ownSound.link : "";
  $("sdel").hidden = !v.ownSound;
  $("sbox").showModal();
}
async function saveSound(q, done) {
  error($("sedit"), "");
  try { await send(q); $("sbox").close(); draw(); toast(done); } catch (x) { error($("sedit"), x.message); }
}
$("sedit").onsubmit = e => {
  e.preventDefault();
  const v = soundFor, d = new Date(v.time), two = n => String(n).padStart(2, "0");
  saveSound({ action: "save", item: { id: v.ownSound?.id || "", category: SOUND, folder: v.id, title: v.title, link: $("sedit").elements.link.value,
    date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` } }, "음성을 저장했습니다.");
};
$("sdel").onclick = () => saveSound({ action: "delete", id: soundFor.ownSound.id }, "음성을 삭제했습니다.");
$("sclose").onclick = () => $("sbox").close();

// 폴더를 쓰는 종류에서만 폴더를 고르게 한다.
function fillFolders(id) {
  const f = edit.elements, c = C.categories.find(c => c.title === f.category.value), on = !!c.groupFolder;
  $("where").hidden = !on; f.folder.disabled = !on; f.folder.required = on;
  f.folder.replaceChildren(new Option("폴더를 골라 주세요", ""), ...(on ? folders(c).map(v => new Option(v.name, v.id)) : []));
  f.folder.value = id || "";
  if (f.folder.selectedIndex < 0) f.folder.value = "";
}

function openFolderBox(f) {
  editing = f ? f.id : "";
  $("fboxname").textContent = f ? "폴더 이름 수정" : "폴더 만들기";
  $("fedit").reset(); error($("fedit"), "");
  if (f) $("fedit").elements.name.value = f.name;
  $("fbox").showModal();
}

// 섬네일 변경. 고른 사진은 가운데를 16:9로 잘라 시트 한 칸에 들어가는 크기로 줄인다.
let picFor = null, picData = "";
function openPic(v) {
  picFor = v; picData = "";
  $("pedit").reset(); error($("pedit"), "");
  $("pwhat").textContent = v.name || v.title;
  $("pnote").textContent = v.items ? "따로 정하지 않으면 첫 번째 말씀의 섬네일이 나옵니다." : "사진은 가운데를 기준으로 가로로 긴 모양(16:9)에 맞춰 잘립니다.";
  $("pview").replaceChildren(); showPic($("pview"), v);
  $("porig").hidden = !saved.pics[v.id];
  $("pedit").querySelector(".main").disabled = true;
  $("pbox").showModal();
}
async function shrink(file) {
  const img = new Image(), url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode().catch(() => { throw new Error("이 파일은 사진으로 열 수 없습니다. JPG나 PNG 사진을 골라 주세요."); });
    const w = img.naturalWidth, h = img.naturalHeight, cw = Math.min(w, h * 16 / 9), ch = cw * 9 / 16;
    for (const width of [640, 560, 480, 400, 320]) for (const quality of [.85, .75, .65]) {
      const k = document.createElement("canvas"), g = k.getContext("2d");
      k.width = width; k.height = width * 9 / 16;
      g.fillStyle = "#fff"; g.fillRect(0, 0, k.width, k.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(img, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, k.width, k.height);
      const data = k.toDataURL("image/jpeg", quality).split(",")[1];
      if (data.length <= 45000) return data;
    }
    throw new Error("이 사진은 저장할 수 없습니다. 다른 사진을 골라 주세요.");
  } finally { URL.revokeObjectURL(url); }
}
$("pedit").querySelector("input").onchange = async e => {
  const file = e.target.files[0], v = picFor;
  if (!file) return;
  const b = $("pedit").querySelector(".main");
  error($("pedit"), ""); picData = ""; b.disabled = true;
  try {
    const data = await shrink(file);
    if (v !== picFor || e.target.files[0] !== file) return; // 그사이 다른 사진을 골랐다.
    picData = data; b.disabled = false;
    $("pview").replaceChildren(); showPic($("pview"), { pic: jpeg(data) });
  } catch (x) { error($("pedit"), x.message); }
};
async function savePic(data, done) {
  error($("pedit"), "");
  try {
    await send({ action: "pic", id: picFor.id, data });
    if (data) picJobs.set(saved.pics[picFor.id], Promise.resolve(data));
    $("pbox").close(); draw(); toast(done);
  } catch (x) { error($("pedit"), x.message); }
}
$("pedit").onsubmit = e => { e.preventDefault(); if (picData) savePic(picData, "섬네일을 바꿨습니다."); };
$("porig").onclick = () => savePic("", "원래 섬네일로 되돌렸습니다.");
$("pclose").onclick = () => $("pbox").close();

function openBox(v) {
  editing = v ? v.id : "";
  $("boxname").textContent = v ? "말씀 수정" : "말씀 추가";
  edit.reset(); error(edit, "");
  const f = edit.elements;
  f.category.value = v ? v.category : now.title;
  if (v) { f.date.value = v.date; f.title.value = v.title; f.link.value = v.link; }
  fillFolders(v ? v.folder : inside);
  box.showModal();
}

edit.onsubmit = async e => {
  e.preventDefault(); error(edit, "");
  const b = edit.querySelector(".main"), v = Object.fromEntries(new FormData(edit));
  b.textContent = "저장하고 있습니다";
  try {
    await send({ action: "save", item: { ...v, id: editing } });
    now = C.categories.find(c => c.title === v.category) || now; inside = v.folder || "";
    box.close(); draw(); toast("저장했습니다.");
  } catch (x) { error(edit, x.message); }
  b.textContent = "저장";
};
$("fedit").onsubmit = async e => {
  e.preventDefault(); error($("fedit"), "");
  const before = new Set(saved.folders.map(f => f.id)), isNew = !editing;
  try {
    await send({ action: "folder", item: { id: editing, category: now.title, name: $("fedit").elements.name.value } });
    if (isNew) inside = saved.folders.find(f => !before.has(f.id))?.id || ""; // 만든 폴더를 바로 연다.
    $("fbox").close(); draw(); toast(isNew ? "폴더를 만들었습니다. 이제 말씀을 추가해 주세요." : "저장했습니다.");
  } catch (x) { error($("fedit"), x.message); }
};
$("fclose").onclick = () => $("fbox").close();
$("addfolder").onclick = () => openFolderBox();
$("back").onclick = () => { inside = ""; draw(); };
edit.elements.category.onchange = () => fillFolders("");
$("add").onclick = () => openBox();
$("close").onclick = () => box.close();
$("undo").onclick = () => { for (const k in draft) delete draft[k]; draw(); };
$("keep").onclick = async () => {
  try {
    for (const k of Object.keys(draft)) {
      await send({ action: "order", category: k, ids: listOf(k).map(v => v.id) });
      delete draft[k];
    }
    toast("순서를 저장했습니다.");
  } catch (x) { toast(x.message); }
  draw();
};
$("reset").onclick = async () => {
  const key = inside || now.title, basic = inside ? "일차순" : "최신순";
  if (!await ask(`${inside ? $("inside").textContent : now.title} 순서를 ${basic}으로 되돌릴까요?`)) return;
  try {
    if (saved.order[key]) await send({ action: "order", category: key, ids: [] });
    delete draft[key]; draw(); toast(`${basic}으로 되돌렸습니다.`);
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
