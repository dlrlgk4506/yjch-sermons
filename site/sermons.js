"use strict";
// 말씀 페이지와 관리자 페이지가 함께 쓰는 코드
const C = window.SERMON_CONFIG;
const drivePic = id => `https://drive.google.com/thumbnail?id=${id}&sz=w640`;

function el(tag, cls, ...kids) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids);
  return n;
}

const FOLDER_TYPE = "mimeType = 'application/vnd.google-apps.folder'", MEDIA_TYPE = "(mimeType contains 'video/' or mimeType contains 'audio/')";
async function readFolders(ids, type = MEDIA_TYPE) {
  const files = [];
  let page = "";
  do {
    const p = new URLSearchParams({
      key: C.apiKey, pageSize: "1000", supportsAllDrives: "true", includeItemsFromAllDrives: "true",
      q: `(${ids.map(id => `'${id}' in parents`).join(" or ")}) and trashed = false and ${type}`,
      fields: "nextPageToken,files(id,name,mimeType,createdTime)"
    });
    if (page) p.set("pageToken", page);
    const r = await fetch("https://www.googleapis.com/drive/v3/files?" + p, {
      referrerPolicy: "no-referrer-when-downgrade" // 키의 웹사이트 제한이 전체 주소로 걸려 있어도 통과하게 한다.
    });
    if (!r.ok) throw new Error("Drive API " + r.status);
    const d = await r.json();
    files.push(...d.files);
    page = d.nextPageToken || "";
  } while (page);
  return files;
}

// 한 종류의 드라이브 내용. files는 바로 보이는 말씀, groups는 하위 폴더와 그 안의 말씀이다.
const inDrive = c => c.folders.length > 0 || !!c.groupFolder;
async function readDrive(c) {
  const top = [...c.folders, ...(c.groupFolder ? [c.groupFolder] : [])];
  const [files, groups] = await Promise.all([
    top.length ? readFolders(top) : [],
    c.groupFolder ? readFolders([c.groupFolder], FOLDER_TYPE).then(a => Promise.all(a.map(async g => ({ ...g, files: await readFolders([g.id]) })))) : []
  ]);
  return { files, groups };
}

// 관리자 페이지에서 정한 종류 순서. 다른 순서와 같은 시트 탭에 이 이름으로 저장한다. 저장한 뒤 새로 생긴 종류는 맨 뒤에 놓는다.
const PLACE = "종류 순서";
function placed(order) {
  const at = c => { const i = (order[PLACE] || []).indexOf(c.id); return i < 0 ? 1e9 : i; };
  return [...C.categories].sort((a, b) => at(a) - at(b));
}

// 저장소에서 받은 내용. 예전 형식에 없는 칸은 비워 둔다.
const normal = d => ({ v: d.v || 1, added: d.added || [], order: d.order || {}, folders: d.folders || [], pics: d.pics || {} });

// 관리자 페이지에서 바꾼 섬네일. 한꺼번에 모아 받고, 받은 사진은 브라우저에 저장해 둔다.
let fetchPics = keys => fetch(`${C.store}?pics=${keys.join(",")}`, { signal: AbortSignal.timeout(30000) }).then(r => r.json()).then(d => d.images || {});
const picJobs = new Map();
let picQueue = [];
function askPic(key) {
  return new Promise((ok, no) => {
    if (!picQueue.length) setTimeout(() => {
      const all = picQueue;
      picQueue = [];
      for (let i = 0; i < all.length; i += 20) {
        const part = all.slice(i, i + 20);
        fetchPics(part.map(x => x.key)).then(d => part.forEach(x => d[x.key] ? x.ok(d[x.key]) : x.no(new Error("사진 없음"))), e => part.forEach(x => x.no(e)));
      }
    }, 30);
    picQueue.push({ key, ok, no });
  });
}
async function loadPic(key) {
  let box = null;
  const url = `${location.origin}/yjch-pic/${key}`;
  try { box = await caches.open("yjch-pics"); const hit = await box.match(url); if (hit) return await hit.text(); } catch { /* 저장이 막힌 브라우저 */ }
  const data = await askPic(key);
  if (box) box.put(url, new Response(data)).catch(() => {});
  return data;
}
function getPic(key) {
  if (!picJobs.has(key)) picJobs.set(key, loadPic(key).catch(e => { picJobs.delete(key); throw e; }));
  return picJobs.get(key);
}
const jpeg = data => "data:image/jpeg;base64," + data;
// 말씀의 섬네일을 box에 넣는다. 바꾼 사진을 받지 못하면 원래 섬네일을 보여 준다.
function showPic(box, v) {
  const add = src => {
    if (!src) return;
    const img = new Image();
    img.alt = ""; img.loading = "lazy";
    img.onerror = () => img.remove();
    img.src = src;
    box.prepend(img);
  };
  if (v.custom) getPic(v.custom).then(d => add(jpeg(d)), e => { console.error(e); add(v.pic); });
  else add(v.pic);
}

// 파일 이름에서 날짜, 제목, 강사를 읽는다.
//   정리 후: "0104 주일말씀 교회와 성도에게 주신 사명 박수휘P.mp4"
//   정리 전: "2026-01-11 10-57-56.mp4" (제목이 없으면 종류 이름을 쓴다)
function parse(file, category) {
  let s = file.name.normalize("NFC").replace(/\.?(mp4|mov|m4v|mkv|avi|mp3|m4a|wav)$/i, "").trim();
  const made = new Date(file.createdTime);
  let y, mo = 0, d = 0, m, speaker = "";
  if (m = s.match(/^(\d{4})-(\d\d)-(\d\d)(?:[ _]\d\d-\d\d-\d\d)?[ _]*/)) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if (m = s.match(/^(\d{4})\. ?(\d{1,2})\. ?(\d{1,2})(?!\d)\.?(?: ?(?:오전|오후) ?\d+[_:]\d+(?:[_:]\d+)?)?[ _]*/)) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if (m = s.match(/^(0[1-9]|1[0-2])([0-2]\d|3[01])(?=\s)\s*/)) [mo, d] = [+m[1], +m[2]];
  if (m) s = s.slice(m[0].length);
  else if (m = s.match(/^(\d{1,2})월/)) mo = +m[1];
  // 이름에 연도가 없으면 올린 날보다 늦지 않은 가장 가까운 해로 본다.
  if (!y) y = made.getFullYear() - (mo && new Date(made.getFullYear(), mo - 1, d || 1) - made > 864e5 ? 1 : 0);
  if (m = s.match(/(?:^|[\s_])([가-힣]{2,4})([PE])(?=$|[\s_])/)) {
    speaker = m[1] + (m[2] === "P" ? " 목사" : " 전도사");
    s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
  }
  s = s.replace(/_/g, " ").replace(/^\s*(양주교회)?주일말씀(?=\s|$)/, "").replace(/생명의말씀선교회.*$/, "").trim();
  return {
    id: file.id, link: `https://drive.google.com/file/d/${file.id}/view`, pic: drivePic(file.id), audio: file.mimeType.startsWith("audio/"), title: s || category, speaker,
    date: !mo ? "" : d ? `${y}년 ${mo}월 ${d}일` : `${y}년 ${mo}월`,
    time: mo ? +new Date(y, mo - 1, d || 1) : +made
  };
}

// 관리자 페이지에서 말씀에 붙인 음성. 추가한 말씀과 같은 시트 탭에 이 종류로 저장하고, 폴더 ID 칸에 말씀의 ID를 넣는다.
const SOUND = "음성";
const driveId = link => (link.match(/^https?:\/\/drive\.google\.com\/(?:file\/d\/|(?:open|uc)\?(?:[^#]*&)?id=)([\w-]+)/i) || [])[1] || "";
// 음성을 바로 내려받는 주소. 선교회 mp3는 선교회 사이트의 "음성 다운로드" 주소를 쓴다. 다른 사이트의 파일은 브라우저가 내려받지 않고 재생하므로 빈 값을 돌려준다.
function downloadLink(link, title) {
  if (driveId(link)) return `https://drive.google.com/uc?export=download&id=${driveId(link)}`;
  const m = link.match(/^https?:\/\/tv\.jbch\.org\/(mp3\/[\w/-]+\.mp3)$/i);
  const name = title.normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
  return m ? `https://tv.jbch.org/mp3/download.php?swPath=2&strUfile=${m[1]}&strOfile=${encodeURIComponent(name)}` : "";
}

// 관리자 페이지에서 직접 추가한 말씀
function parseAdded(v) {
  const [y, mo, d] = v.date.split("-").map(Number);
  const yt = v.link.match(/^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
  const gd = driveId(v.link);
  return {
    id: v.id, added: v, link: v.link, title: v.title, speaker: "",
    pic: yt ? `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg` : gd ? drivePic(gd) : "",
    date: `${y}년 ${mo}월 ${d}일`, time: +new Date(y, mo - 1, d)
  };
}

const byTitle = (a, b) => a.title.localeCompare(b.title, "ko", { numeric: true });
const newest = (a, b) => b.time - a.time || (b.made || 0) - (a.made || 0) || byTitle(a, b);
// 폴더 안에서는 1일차, 2일차 순서로 놓고, 일차가 없는 말씀은 그 뒤에 날짜순으로 놓는다.
const dayOf = v => +(v.title.match(/^(\d+)일차/)?.[1] ?? 1e9);
const byDay = (a, b) => dayOf(a) - dayOf(b) || (dayOf(a) < 1e9 ? 0 : a.time - b.time) || byTitle(a, b);

// 저장된 ID 순서(order)대로 놓는다. 순서를 저장한 뒤 새로 올라온 것은 기본 순서에서 그보다 뒤인 것 바로 앞에 넣는다.
function sortItems(items, order, cmp) {
  items.sort(cmp);
  if (!order) return items;
  const pos = new Map(order.map((id, i) => [id, i]));
  const out = items.filter(v => pos.has(v.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id));
  for (const v of items) if (!pos.has(v.id)) {
    const i = out.findIndex(x => cmp(v, x) < 0);
    out.splice(i < 0 ? out.length : i, 0, v);
  }
  return out;
}

// 드라이브 말씀과 추가한 말씀을 합쳐 화면에 나올 순서로 돌려준다.
// 폴더는 items에 그 안의 말씀이 들어 있다. custom은 바꾼 섬네일의 사진 ID다.
function arrange(c, drive, saved) {
  const mine = saved.added.filter(v => v.category === c.title);
  const list = (files, added) => {
    const all = files.map(f => parse(f, c.title));
    // 같은 말씀의 영상과 음성이 함께 있으면 영상만 보여 주고 음성은 sound로 붙인다. 관리자 페이지에서 붙인 음성이 먼저다.
    const same = (x, v) => x.audio !== v.audio && x.date === v.date && x.title === v.title;
    return all.filter(v => !v.audio || !all.some(x => same(x, v))).concat(added.map(parseAdded)).map(v => {
      const own = saved.added.find(x => x.category === SOUND && x.folder === v.id), twin = v.added || v.audio ? null : all.find(x => same(x, v));
      return { ...v, custom: saved.pics[v.id], ownSound: own, sound: own?.link || twin?.link || "" };
    });
  };
  const made = !c.groupFolder ? [] : saved.folders.filter(f => f.category === c.title).map(f => ({ id: f.id, name: f.name, createdTime: f.date, mimeType: "", files: [], own: f }));
  const groups = [...drive.groups, ...made].map(g => {
    const items = sortItems(list(g.files, mine.filter(v => v.folder === g.id)), saved.order[g.id], byDay), first = items[0];
    const { title, speaker, date, time } = parse(g, c.title);
    return { id: g.id, name: g.name, own: g.own, title, speaker, date, time, made: +new Date(g.createdTime), items, pic: first?.pic || "", custom: saved.pics[g.id] || first?.custom };
  });
  const known = new Set(groups.map(g => g.id));
  return sortItems([...groups, ...list(drive.files, mine.filter(v => !known.has(v.folder)))], saved.order[c.title], newest);
}
