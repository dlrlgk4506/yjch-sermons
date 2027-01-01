"""페이지와 같은 조건으로 드라이브 API를 불러 키가 작동하는지 확인한다.

로그가 공개되므로 키, 응답 원문, 파일 이름은 출력하지 않는다.
"""
import json, os, re, sys, urllib.error, urllib.parse, urllib.request

PAGE = "https://dlrlgk4506.github.io/"  # 브라우저는 다른 사이트를 부를 때 주소의 앞부분만 보낸다
KEY = "".join(os.environ.get("DRIVE_API_KEY", "").split())
CONFIG = open(os.path.join(os.path.dirname(__file__), "..", "site", "config.js"), encoding="utf-8").read()
FOLDERS = re.findall(r'"([\w-]{25,})"', CONFIG)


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
    if not FOLDERS:
        sys.exit("실패: config.js에 폴더가 없습니다.")
    # 사파리처럼 앞부분만 보내는 브라우저와 전체 주소를 보내는 브라우저를 모두 확인한다.
    for name, ref in [("주소 앞부분", PAGE), ("전체 주소", PAGE + "yjch-sermons/"), ("같은 사이트의 다른 경로", PAGE + "other/")]:
        status, _, reason = get(list_url(FOLDERS[0]), ref)
        print(f"{name}: HTTP {status} {reason}")
    for i, folder in enumerate(FOLDERS, 1):
        status, data, reason = get(list_url(folder), PAGE)
        if status != 200:
            sys.exit(f"실패: 폴더 {i} (HTTP {status}, {reason})")
        if not data["files"]:
            sys.exit(f"실패: 폴더 {i}가 비어 보입니다. 폴더 공개 설정을 확인하세요.")
        print(f"성공: 폴더 {i} 읽음 ({len(data['files'])}개)")

    # 위와 같은 요청을 다른 사이트 주소로 보낸다. 거부되면 웹사이트 제한이 작동하는 것이다.
    status, _, reason = get(list_url(FOLDERS[0]), "https://example.com/")
    print("웹사이트 제한:", f"작동함 (다른 주소의 요청은 HTTP {status} {reason})" if status == 403 else f"확인 필요 (HTTP {status} {reason})")


if __name__ == "__main__":
    main()
