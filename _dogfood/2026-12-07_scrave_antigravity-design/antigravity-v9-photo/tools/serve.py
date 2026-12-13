# 시안 미리보기 서버. 휴대폰 홈 화면 앱이 옛 파일을 붙잡지 않게 캐시를 끄고 내보냅니다.
# 실행: SCRAVE_ENV_FILE=<ANTHROPIC_API_KEY가 든 .env 경로> python3 tools/serve.py 3100
# POST /api/analyze 로 넣은 사진을 Claude에 보내 분석합니다. 키는 서버에서만 읽고 화면 코드에는 내보내지 않습니다.
import http.server, json, os, sys, threading

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 3100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL = 'claude-opus-5-5'
MAX_CALLS = 40            # 서버를 한 번 켤 때 분석 호출 상한(비용 상한)
MAX_BODY = 4 * 1024 * 1024  # 요청 크기 상한(사진은 화면에서 긴 변 1000px로 줄여 보냅니다)
MAX_TOKENS = 4000
CATEGORIES = ['갈 곳', '여행', '궁금한 정보', '물건', '기타']
PROMPT = (
    '사용자가 저장한 캡처 사진입니다. 사진에 실제로 보이는 내용만 정리하세요. '
    '보이지 않는 가격·주소·영업시간·예약번호는 만들지 말고 비워 두세요. '
    'title은 이 캡처를 다시 찾을 때 쓸 짧은 이름(20자 안), summary는 무엇인지 한두 문장(해요체), '
    'facts는 사진에 적힌 가격·시간·예약번호·연락처 같은 값, places는 사진에 이름이나 주소가 보이는 장소입니다.'
)
SCHEMA = {
    'type': 'object',
    'properties': {
        'title': {'type': 'string'},
        'category': {'type': 'string', 'enum': CATEGORIES},
        'summary': {'type': 'string'},
        'facts': {'type': 'array', 'items': {'type': 'object', 'properties': {'key': {'type': 'string'}, 'value': {'type': 'string'}}, 'required': ['key', 'value'], 'additionalProperties': False}},
        'places': {'type': 'array', 'items': {'type': 'object', 'properties': {'name': {'type': 'string'}, 'address': {'type': 'string'}}, 'required': ['name', 'address'], 'additionalProperties': False}},
    },
    'required': ['title', 'category', 'summary', 'facts', 'places'],
    'additionalProperties': False,
}

calls = 0
lock = threading.Lock()
_client = None


def api_key():
    if os.environ.get('ANTHROPIC_API_KEY'):
        return os.environ['ANTHROPIC_API_KEY']
    path = os.environ.get('SCRAVE_ENV_FILE')
    if path and os.path.isfile(path):
        for line in open(path, encoding='utf-8'):
            if line.startswith('ANTHROPIC_API_KEY='):
                return line.split('=', 1)[1].strip().strip('"').strip("'")
    return ''


def client():
    global _client
    if _client is None:
        import anthropic
        _client = anthropic.Anthropic(api_key=api_key())
    return _client


def analyze(data_url):
    head, b64 = data_url.split(',', 1)
    media = head.split(';')[0].split(':')[1] if ':' in head else 'image/jpeg'
    # 안전 분류기가 거절하면 서버가 다른 모델로 다시 돌립니다(fallbacks default)
    res = client().beta.messages.create(
        model=MODEL,
        betas=['server-side-fallback-2026-07-01'],
        fallbacks='default',
        max_tokens=MAX_TOKENS,
        output_config={'effort': 'low', 'format': {'type': 'json_schema', 'schema': SCHEMA}},
        messages=[{'role': 'user', 'content': [
            {'type': 'image', 'source': {'type': 'base64', 'media_type': media, 'data': b64}},
            {'type': 'text', 'text': PROMPT},
        ]}],
    )
    if res.stop_reason == 'refusal':
        raise RuntimeError('refusal')
    text = next(b.text for b in res.content if b.type == 'text')
    out = json.loads(text)
    u = res.usage
    print(f'[analyze] {calls}/{MAX_CALLS} in={u.input_tokens} out={u.output_tokens}', flush=True)
    return out


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    # 같은 와이파이의 다른 기기에도 열리므로, 화면이 읽는 지도 키(*.local.js) 말고는 *.local.* 파일을 내주지 않습니다
    def send_head(self):
        name = self.path.split('?', 1)[0].rsplit('/', 1)[-1]
        if '.local.' in name and not name.endswith('.local.js'):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def reply(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        global calls
        if self.path != '/api/analyze':
            return self.reply(404, {'error': 'not-found'})
        size = int(self.headers.get('Content-Length') or 0)
        if size <= 0 or size > MAX_BODY:
            return self.reply(413, {'error': 'too-large'})
        if not api_key():
            return self.reply(503, {'error': 'no-key'})
        with lock:
            if calls >= MAX_CALLS:
                return self.reply(429, {'error': 'limit'})
            calls += 1
        try:
            req = json.loads(self.rfile.read(size))
            return self.reply(200, analyze(req['image']))
        except Exception as e:  # 실패 이유 이름만 돌려주고, 키나 요청 본문은 남기지 않습니다
            print(f'[analyze] fail {type(e).__name__}', flush=True)
            return self.reply(502, {'error': type(e).__name__})


http.server.ThreadingHTTPServer(('0.0.0.0', PORT), Handler).serve_forever()
