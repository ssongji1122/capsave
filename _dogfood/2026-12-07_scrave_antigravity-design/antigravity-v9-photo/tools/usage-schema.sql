-- 하루 분석 호출 수(functions/api/analyze.js). 한 문장으로 더하고 상한을 확인해 동시 요청에도 넘지 않습니다.
CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, n INTEGER NOT NULL);
