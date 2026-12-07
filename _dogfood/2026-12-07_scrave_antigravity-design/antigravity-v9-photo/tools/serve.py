# 시안 미리보기 서버. 휴대폰 홈 화면 앱이 옛 파일을 붙잡지 않게 캐시를 끄고 내보냅니다.
# 실행: python3 tools/serve.py 3100   (이 폴더의 상위 = 시안 폴더를 내보냅니다)
import http.server, os, sys
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 3100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class NoCache(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

http.server.ThreadingHTTPServer(('0.0.0.0', PORT), NoCache).serve_forever()
