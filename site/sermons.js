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

async function readFolders(ids) {
  const files = [];
  let page = "";
  do {
    const p = new URLSearchParams({
      key: C.apiKey, pageSize: "1000", supportsAllDrives: "true", includeItemsFromAllDrives: "true",
      q: `(${ids.map(id => `'${id}' in parents`).join(" or ")}) and trashed = false and (mimeType contains 'video/' or mimeType contains 'audio/')`,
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

// 관리자 페이지에서 직접 추가한 말씀
function parseAdded(v) {
  const [y, mo, d] = v.date.split("-").map(Number);
  const yt = v.link.match(/^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
  const gd = v.link.match(/^https?:\/\/drive\.google\.com\/(?:file\/d\/|open\?(?:[^#]*&)?id=)([\w-]+)/i);
  return {
    id: v.id, added: v, link: v.link, title: v.title, speaker: "",
    pic: yt ? `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg` : gd ? drivePic(gd[1]) : "",
    date: `${y}년 ${mo}월 ${d}일`, time: +new Date(y, mo - 1, d)
  };
}

// 드라이브 말씀과 추가한 말씀을 합쳐 화면에 나올 순서로 돌려준다. order는 저장된 ID 순서다.
function arrange(c, files, added, order) {
  const all = files.map(f => parse(f, c.title));
  // 같은 말씀의 영상과 음성이 함께 있으면 영상만 보여 준다.
  const items = all.filter(v => !v.audio || !all.some(x => !x.audio && x.date === v.date && x.title === v.title))
    .concat(added.filter(v => v.category === c.title).map(parseAdded))
    .sort((a, b) => b.time - a.time || a.title.localeCompare(b.title, "ko", { numeric: true }));
  if (!order) return items;
  const pos = new Map(order.map((id, i) => [id, i]));
  const out = items.filter(v => pos.has(v.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id));
  // 순서를 저장한 뒤 새로 올라온 말씀은 그보다 오래된 말씀 바로 앞에 넣는다. 가장 새 말씀이면 맨 앞이 된다.
  for (const v of items) if (!pos.has(v.id)) {
    const i = out.findIndex(x => x.time < v.time);
    out.splice(i < 0 ? out.length : i, 0, v);
  }
  return out;
}
