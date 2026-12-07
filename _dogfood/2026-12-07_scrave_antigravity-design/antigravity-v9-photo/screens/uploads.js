// 사용자가 ＋로 넣은 사진·링크를 이 기기에만 저장합니다(시안용, localStorage).
// 새로 넣으면 이전에 넣은 것은 지우고 이번에 넣은 것만 남깁니다.
// 사진은 긴 변 MAX_SIDE로 줄인 JPEG로 저장합니다. 휴대폰 원본(HEIC·대용량)도 바로 줄여서 읽습니다.
(function () {
  const KEY = 'scrave-uploads-v2';
  // 예전 저장 이름에 남은 사진은 지웁니다
  try { localStorage.removeItem('scrave-uploads'); } catch (e) { /* 무시 */ }
  const MAX_SIDE = 1000;
  const QUALITY = 0.8;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  // 저장이 실제로 됐는지 다시 읽어 확인합니다. 공간이 모자라면 장수를 줄여 다시 시도합니다.
  const save = list => {
    let l = list.slice();
    while (l.length) {
      try {
        localStorage.setItem(KEY, JSON.stringify(l));
        if (load()[0] && load()[0].id === l[0].id) { window.dispatchEvent(new Event('uploads-changed')); return l; }
      } catch (e) { /* 공간 부족 */ }
      l = l.slice(0, -1);
    }
    throw new Error('storage');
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
  // 사진 여러 장(파일 또는 이미지 주소)을 넣고, 이전 것을 지운 뒤 새 목록을 돌려줍니다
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
  // 분석: 시안 서버(/api/analyze)가 Claude로 사진을 읽어 제목·분류·요약·값·장소를 돌려줍니다.
  // 막대는 보통 걸리는 시간(EXPECT_MS)에 맞춰 90%까지 차고, 결과가 오면 100%가 됩니다.
  const EXPECT_MS = 12000;
  const HOLD = 0.9;
  const TICK_MS = 250;
  const RESUME_MS = 10 * 60 * 1000;
  const inflight = new Set();
  const patch = (id, fields) => {
    const list = load(); const i = list.findIndex(u => u.id === id); if (i < 0) return;
    Object.assign(list[i], fields);
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* 무시 */ }
    window.dispatchEvent(new Event('uploads-changed'));
  };
  const ERR_TEXT = { limit: '오늘 분석 횟수를 다 썼어요', 'no-key': '분석 서버가 꺼져 있어요', network: '분석 서버에 닿지 못했어요' };
  window.analyzeUpload = async u => {
    if (u.kind !== 'image' || u.analysis || inflight.has(u.id)) return;
    inflight.add(u.id);
    try {
      const r = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: u.src }) });
      const j = await r.json().catch(() => ({ error: 'network' }));
      if (!r.ok) throw new Error(j.error || 'network');
      patch(u.id, { analysis: j, analysisError: null });
    } catch (e) {
      patch(u.id, { analysisError: ERR_TEXT[e.message] || '분석하지 못했어요' });
      reportUploadError('analyze', e);
    } finally { inflight.delete(u.id); }
  };
  // 다른 화면으로 옮겨 가 요청이 끊긴 항목은 다시 보냅니다(넣은 지 10분 안)
  setTimeout(() => load().forEach(u => { if (u.kind === 'image' && !u.analysis && !u.analysisError && Date.now() - (u.at || 0) < RESUME_MS) analyzeUpload(u); }), 1500);
  const startedAt = u => u.at || Date.now();
  window.uploadProgress = u => u.kind !== 'image' || u.analysis || u.analysisError ? 1 : Math.min(HOLD, (Date.now() - startedAt(u)) / EXPECT_MS);
  const label = u => u.analysisError ? u.analysisError : u.analysis ? u.analysis.category : u.kind !== 'image' ? (u.kind === 'link' ? '링크' : '메모') : '분석 중 ' + Math.floor(uploadProgress(u) * 100) + '%';
  // 막대와 글자를 함께 그립니다. data-up이 붙은 곳은 아래 타이머가 계속 고칩니다
  window.progressBar = u => '<span class="an-bar' + (uploadProgress(u) >= 1 ? ' done' : '') + '" data-up="' + u.id + '" role="progressbar" aria-label="분석 진행" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.floor(uploadProgress(u) * 100) + '"><i style="width:' + (uploadProgress(u) * 100).toFixed(1) + '%"></i></span>';
  window.progressText = u => '<span data-up-text="' + u.id + '">' + window.escHtml(label(u)) + '</span>';
  setInterval(() => {
    const els = document.querySelectorAll('[data-up],[data-up-text]');
    if (!els.length) return;
    const byId = Object.fromEntries(load().map(u => [u.id, u]));
    els.forEach(el => {
      const u = byId[el.dataset.up || el.dataset.upText]; if (!u) return;
      const p = uploadProgress(u);
      if (el.dataset.upText) { el.textContent = label(u); return; }
      el.firstChild.style.width = (p * 100).toFixed(1) + '%';
      el.setAttribute('aria-valuenow', String(Math.floor(p * 100)));
      el.classList.toggle('done', p >= 1);
    });
  }, TICK_MS);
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
