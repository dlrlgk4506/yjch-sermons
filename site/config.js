// 이 파일에는 키를 직접 넣지 마세요. 배포할 때 GitHub Secrets의 DRIVE_API_KEY 값이 자동으로 들어갑니다.
window.SERMON_CONFIG = {
  apiKey: "__DRIVE_API_KEY__",

  // Apps Script 웹 앱 주소입니다. store는 말씀 페이지가 읽는 공개 배포, admin은 구글 로그인이 필요한 관리자 배포입니다.
  // store를 비워 두면 드라이브 목록만 최신순으로 나옵니다.
  store: "https://script.google.com/macros/s/AKfycbyEBLxaqihwxUE7qxDbzmVqOZkXS2eXm02MEr4tf6z5zutZsWp_Xi1ig3faxMqQALbDrQ/exec",
  admin: "https://script.google.com/a/macros/yjjbch.org/s/AKfycbwrrICYngfJRmwvH-xQAM5f5pEQwijcxYIx4wvwnGnLfmnXjgJ6Ycjubu-sw8ON-ADVwQ/exec?page=admin",

  // 화면에 나오는 기본 순서입니다. 관리자 페이지에서 종류 순서를 저장하면 그 순서가 먼저입니다. id는 순서를 저장할 때 쓰므로 바꾸지 마세요.
  // folders에 구글 드라이브 폴더 ID를 넣으면 그 안의 영상과 음성이 최신순으로 나옵니다.
  // 여러 개는 쉼표로 이어 넣습니다. 비워 두면 검은 예시 화면 하나가 나옵니다.
  categories: [
    { id: "sunday", title: "주일말씀", folders: ["19vCvicQ5q6ZcF0499IhOLJOSBuKZhpy6"] },
    { id: "wednesday", title: "수요말씀", folders: [] },
    { id: "life", title: "생활말씀", folders: [] },
    // groupFolder는 그 안의 하위 폴더 하나가 카드 하나가 됩니다. 누르면 폴더 안의 말씀이 펼쳐집니다.
    { id: "gospel", title: "전도집회", folders: [], groupFolder: "1TZ8ESlZvT7pNlkS2nVPA2Mz7LObv3adJ" },
    { id: "event", title: "행사", folders: [] }
  ]
};
