# 양주교회 말씀 페이지

`site/` 폴더가 GitHub Pages로 배포됩니다. `main`에 올리면 자동으로 배포됩니다.

종류별 목록의 순서와 드라이브 폴더는 `site/config.js`에서 바꿉니다.

구글 드라이브 API 키는 저장소에 넣지 않습니다. Settings > Secrets and variables > Actions의 `DRIVE_API_KEY`에 넣으면 배포할 때 `site/config.js`에 들어갑니다. 페이지 방문자는 이 키를 볼 수 있으므로, 키는 Google Drive API와 페이지 주소로만 제한해 두어야 합니다.
