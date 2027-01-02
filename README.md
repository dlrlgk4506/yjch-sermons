# 양주교회 말씀 페이지

`site/` 폴더가 GitHub Pages로 배포됩니다. `main`에 올리면 자동으로 배포됩니다.

종류별 목록의 순서와 드라이브 폴더는 `site/config.js`에서 바꿉니다. `groupFolder`에 폴더를 넣으면 그 안의 하위 폴더가 카드로 나오고, 누르면 안의 말씀이 펼쳐집니다.

구글 드라이브 API 키는 저장소에 넣지 않습니다. Settings > Secrets and variables > Actions의 `DRIVE_API_KEY`에 넣으면 배포할 때 `site/config.js`에 들어갑니다. 페이지 방문자는 이 키를 볼 수 있으므로, 키는 Google Drive API와 페이지 주소로만 제한해 두어야 합니다.

## 관리자 페이지

종류 순서와 말씀 순서를 바꾸고 드라이브 밖의 말씀을 추가하는 페이지입니다. 내용은 구글 시트에 저장되고, 시트에 붙인 `apps-script/Code.gs`가 구글 로그인 계정을 확인합니다. 교회 계정(yjjbch.org)으로 로그인한 사람만 쓸 수 있습니다.

- `site/admin.js`, `site/admin.css`: 화면. Apps Script가 이 주소에서 불러오므로 `main`에 올리면 바로 바뀝니다.
- 폴더를 만들어 그 안에 말씀을 넣고, 모든 말씀과 폴더의 섬네일을 바꿀 수 있습니다. 사진은 작게 줄여 시트의 "섬네일" 탭에 저장합니다.
- 말씀에 음성 링크를 붙일 수 있습니다. 시트의 "추가한 말씀" 탭에 종류 "음성"으로 저장하고, 폴더 ID 칸에 말씀의 ID를 넣습니다. 드라이브에 같은 이름의 영상과 음성이 있으면 저절로 붙습니다.
- `site/drive.html`: 드라이브 목록을 관리자 화면에 전달합니다.
- `site/admin.html`: 기억하기 쉬운 주소에서 관리자 페이지로 이동합니다.
- 배포 주소는 `site/config.js`의 `store`(공개 목록)와 `admin`(관리자, `?page=admin`을 붙임)에 넣습니다.

`Code.gs`를 고치면 Apps Script에도 붙여넣고, 배포 관리에서 기존 배포를 새 버전으로 바꿔야 주소가 그대로 유지됩니다.

시험: `node tests/store_test.js`
