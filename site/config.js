// 이 파일에는 키를 직접 넣지 마세요. 배포할 때 GitHub Secrets의 DRIVE_API_KEY 값이 자동으로 들어갑니다.
window.SERMON_CONFIG = {
  apiKey: "__DRIVE_API_KEY__",

  // 화면에 나오는 순서입니다. folders에 구글 드라이브 폴더 ID를 넣으면 그 안의 영상과 음성이 최신순으로 나옵니다.
  // 여러 개는 쉼표로 이어 넣습니다. 비워 두면 검은 예시 화면 하나가 나옵니다.
  categories: [
    { title: "주일말씀", folders: ["19vCvicQ5q6ZcF0499IhOLJOSBuKZhpy6"] },
    { title: "수요말씀", folders: [] },
    { title: "특별집회", folders: [] },
    { title: "생활말씀", folders: [] },
    { title: "행사", folders: [] }
  ]
};
