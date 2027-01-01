"""페이지와 같은 조건으로 드라이브 API를 불러 키가 작동하는지 확인한다.

로그가 공개되므로 키, 응답 원문, 파일 이름은 출력하지 않는다.
"""
import json, os, re, sys, urllib.error, urllib.parse, urllib.request

PAGE = "https://dlrlgk4506.github.io/yjch-sermons/"
FOLDER_TYPE = "application/vnd.google-apps.folder"
KEY = "".join(os.environ.get("DRIVE_API_KEY", "").split())
CONFIG = open(os.path.join(os.path.dirname(__file__), "..", "site", "config.js"), encoding="utf-8").read()
ROOT = re.search(r'folderId:\s*"([\w-]+)"', CONFIG).group(1)


def get(url, referer):
    """(HTTP 상태, 내용, 오류 사유)를 돌려준다."""
    headers = {"X-Goog-Api-Key": KEY}
    if referer:
        headers["Referer"] = referer
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
            return r.status, json.load(r), ""
    except urllib.error.HTTPError as e:
        try:
            err = json.load(e)["error"]
            reasons = [d["reason"] for d in err.get("details", []) + err.get("errors", []) if d.get("reason")]
        except (ValueError, KeyError, TypeError):
            reasons = []
        return e.code, None, reasons[0] if reasons else "알 수 없음"


def list_url(folder):
    return "https://www.googleapis.com/drive/v3/files?" + urllib.parse.urlencode({
        "q": f"'{folder}' in parents and trashed = false", "pageSize": 1000,
        "supportsAllDrives": "true", "includeItemsFromAllDrives": "true",
        "fields": "files(id,name,mimeType)"})


def main():
    if not KEY:
        sys.exit("실패: DRIVE_API_KEY가 없습니다.")
    status, data, reason = get(list_url(ROOT), PAGE)
    if status != 200:
        sys.exit(f"실패: 페이지 주소에서 부른 요청이 거부됨 (HTTP {status}, {reason})")
    files = data["files"]
    folders = [f for f in files if f["mimeType"] == FOLDER_TYPE]
    print(f"성공: 말씀 폴더 읽음 (하위 폴더 {len(folders)}개, 파일 {len(files) - len(folders)}개)")
    if not files:
        sys.exit("실패: 폴더가 비어 보입니다. 폴더 공개 설정을 확인하세요.")
    for i, f in enumerate(folders, 1):
        status, data, reason = get(list_url(f["id"]), PAGE)
        if status != 200:
            sys.exit(f"실패: 하위 폴더 {i} (HTTP {status}, {reason})")
        print(f"성공: 하위 폴더 {i} 읽음 ({len(data['files'])}개)")

    status, _, reason = get(list_url(ROOT), "https://example.com/")
    print("웹사이트 제한:", "걸려 있음" if reason == "API_KEY_HTTP_REFERRER_BLOCKED" else f"확인 필요 (HTTP {status} {reason})")
    status, _, reason = get("https://www.googleapis.com/youtube/v3/videos?part=id&id=x", PAGE)
    print("API 제한:", "걸려 있음" if reason == "API_KEY_SERVICE_BLOCKED" else f"확인 필요 (HTTP {status} {reason})")


if __name__ == "__main__":
    main()
