// 사용자가 ＋로 넣은 사진·링크를 이 기기에만 저장합니다(시안용, localStorage).
// 먼저 저장한 캡처도 함께 보관합니다.
// 사진은 긴 변 MAX_SIDE로 줄인 JPEG로 저장합니다. 휴대폰 원본(HEIC·대용량)도 바로 줄여서 읽습니다.
(function () {
  const KEY = 'scrave-uploads-v2';
  const MAX_SIDE = 1000;
  const QUALITY = 0.8;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const save = entries => {
    const list = [...entries, ...load()];
    try { localStorage.setItem(KEY, JSON.stringify(list)); }
    catch { throw new Error('storage'); }
    window.dispatchEvent(new Event('uploads-changed'));
    return entries;
  };
  const today = () => { const d = new Date(); return String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); };
  const newId = i => 'u' + Date.now().toString(36) + (i || 0);
  const draw = (source, w, h) => {
    const r = Math.min(1, MAX_SIDE / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
    c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', QUALITY);
  };
  const viaImg = src => new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => { try { ok(draw(img, img.naturalWidth, img.naturalHeight)); } catch (e) { no(e); } };
    img.onerror = () => no(new Error('decode'));
    img.src = src;
  });
  // 파일은 데이터 주소로 통째로 읽지 않고 바로 디코딩해 메모리를 아낍니다
  const shrinkFile = async file => {
    if (window.createImageBitmap) {
      try { const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); const out = draw(bmp, bmp.width, bmp.height); bmp.close && bmp.close(); return out; } catch (e) { /* 아래 방법으로 */ }
    }
    const url = URL.createObjectURL(file);
    try { return await viaImg(url); } finally { URL.revokeObjectURL(url); }
  };
  // 붙여 넣은 글을 화면에 그대로 끼워 넣지 않도록 HTML 특수문자를 바꿉니다
  window.escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 링크는 http·https만 엽니다
  window.safeUrl = s => { try { const x = new URL(s); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  window.getUploads = load;
  window.getUpload = id => load().find(u => u.id === id);
  // 사진 여러 장(파일 또는 이미지 주소)을 넣고, 추가한 목록을 돌려줍니다
  window.addUploadImages = async items => {
    const made = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const src = typeof it === 'string' ? await viaImg(it) : await shrinkFile(it);
      made.push({ id: newId(i), kind: 'image', src, date: today() });
    }
    return save(made);
  };
  // 넣은 항목을 지웁니다(상세 화면의 삭제)
  window.removeUpload = id => {
    const rest = load().filter(u => u.id !== id);
    try { localStorage.setItem(KEY, JSON.stringify(rest)); } catch (e) { /* 무시 */ }
    window.dispatchEvent(new Event('uploads-changed'));
  };
  // 첨부 창에서 쓰는 두 단계: 사진을 줄여 미리 만들고(prepareImage), ↑을 누르면 한꺼번에 저장합니다(saveUploads)
  window.prepareImage = it => typeof it === 'string' ? viaImg(it) : shrinkFile(it);
  window.saveUploads = entries => {
    const at = Date.now();
    const saved = save(entries.map((e, i) => Object.assign({ id: newId(i), date: today(), at }, e)));
    saved.forEach(u => window.analyzeUpload && window.analyzeUpload(u));
    return saved;
  };
  // 결과와 가져오기 화면의 예시도 일반 캡처와 같은 목록에 보관합니다.
  const EXAMPLES = {
    orbit: ['성수 로스터리 오르빗', '갈 곳', '12.07', 'photo-cafe-01'],
    stay: ['제주 애월 스테이 모래결', '여행', '12.06', 'photo-jeju-stay'],
    ear: ['무선 이어폰 S-400', '물건', '12.05', 'photo-earphones'],
    ai: ['실무용 AI 리서치 툴 6종', '궁금한 정보', '11.24', '']
  };
  window.saveExamples = keys => save(keys.map((sample, index) => {
    const [title, category, date, photoClass] = EXAMPLES[sample];
    return {id:newId(index), kind:'sample', sample, text:title, date, photoClass, analysis:{title,category}};
  }));
  // 분석: 시안 서버(/api/analyze)가 Claude로 사진을 읽어 제목·분류·요약·값·장소를 돌려줍니다.
  const inflight = new Set();
  const patch = (id, fields) => {
    const list = load(); const i = list.findIndex(u => u.id === id); if (i < 0) return;
    Object.assign(list[i], fields);
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* 무시 */ }
    window.dispatchEvent(new Event('uploads-changed'));
  };
  const ERR_TEXT = { limit: '오늘 분석 횟수를 다 썼어요', 'no-key': '분석 서버가 꺼져 있어요', login: '분석 암호가 맞지 않아요', network: '분석 서버에 닿지 못했어요' };
  const CODE_KEY = 'scrave-analyze-code';
  const CODE_ASK_WINDOW_MS = 2000;
  const readCode = () => { try { return localStorage.getItem(CODE_KEY) || ''; } catch (e) { return ''; } };
  // 여러 장을 한꺼번에 넣어도 암호는 한 번만 묻습니다
  let asking = null;
  const askCode = () => {
    if (asking !== null) return asking;
    const v = (window.prompt('분석 암호를 입력하세요. 이 기기에 기억해 다음부터는 묻지 않습니다.') || '').trim();
    asking = !!v;
    if (v) { try { localStorage.setItem(CODE_KEY, v); } catch (e) { /* 기억하지 못해도 이번 요청에는 씁니다 */ } }
    setTimeout(() => { asking = null; }, CODE_ASK_WINDOW_MS);
    return asking;
  };
  window.analyzeUpload = async u => {
    if (u.kind !== 'image' || u.analysis || inflight.has(u.id)) return;
    inflight.add(u.id);
    if (u.analysisError) patch(u.id, {analysisError:null, errorCode:null});
    try {
      // 온라인 시안은 분석에 암호가 필요합니다. 처음 한 번 묻고 이 기기에 기억합니다(로컬 서버는 암호를 보지 않습니다)
      const send = () => fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Scrave-Code': readCode() }, body: JSON.stringify({ image: u.src }) });
      let r = await send();
      if (r.status === 403 && askCode()) r = await send();
      const j = await r.json().catch(() => ({ error: 'network' }));
      if (!r.ok || j.error) throw new Error(r.status === 401 ? 'login' : j.error || 'network');
      patch(u.id, { analysis: j, analysisError: null });
    } catch (e) {
      patch(u.id, { errorCode: e.message, analysisError: ERR_TEXT[e.message] || '분석하지 못했어요' });
      reportUploadError('analyze', e);
    } finally { inflight.delete(u.id); }
  };
  // 아직 결과가 없는 사진(다른 화면으로 옮겨 가 요청이 끊겼거나, 분석 기능이 생기기 전에 넣은 것)은 화면을 열 때 다시 보냅니다
  setTimeout(() => load().forEach(u => { if (u.kind === 'image' && !u.analysis && !u.analysisError) analyzeUpload(u); }), 1500);
  const pending = u => u.kind === 'image' && !u.analysis && !u.analysisError;
  window.progressBar = u => pending(u)
    ? '<span class="an-bar" role="progressbar" aria-label="읽는 중"><i></i></span>' : '';
  window.progressText = u => escHtml(u.analysisError || u.analysis?.category ||
    (pending(u) ? '읽는 중' : u.kind === 'link' ? '링크' : '메모'));
  window.recoveryControl = u => {
    if (!u.analysisError) return '';
    if (u.errorCode === 'login' || u.analysisError === ERR_TEXT.login)
      return '<button class="recovery" data-retry="' + escHtml(u.id) + '" data-ask-code>암호 입력</button>';
    return '<button class="recovery" data-retry="' + escHtml(u.id) + '">다시 시도</button>';
  };
  document.addEventListener('click', event => {
    const retry = event.target.closest('[data-retry]');
    const record = retry && getUpload(retry.dataset.retry);
    if (record && retry.hasAttribute('data-ask-code') && !askCode()) return;
    if (record) analyzeUpload(record);
  });
  // 휴대폰에서 실패하면 이유를 미리보기 서버 기록에 남깁니다(같은 와이파이의 시안 서버에서만)
  window.reportUploadError = (where, e) => {
    try { if (/^(127\.|192\.168\.|localhost)/.test(location.hostname)) fetch('/__log?' + encodeURIComponent(where + ' ' + (e && (e.name + ':' + e.message) || e) + ' ua=' + navigator.userAgent.slice(0, 80)), { cache: 'no-store' }).catch(() => {}); } catch (x) { /* 무시 */ }
  };
  window.addUploadImage = async fileOrUrl => (await window.addUploadImages([fileOrUrl]))[0];
  window.addUploadText = text => {
    const item = { id: newId(), kind: /^https?:/.test(text.trim()) ? 'link' : 'text', text: text.trim(), date: today() };
    return save([item])[0];
  };
})();
