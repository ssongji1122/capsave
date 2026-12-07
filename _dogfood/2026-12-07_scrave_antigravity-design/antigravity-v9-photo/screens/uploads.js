// 사용자가 ＋로 넣은 사진·링크를 이 기기에만 저장합니다(시안용, localStorage).
// 사진은 긴 변 MAX_SIDE로 줄인 JPEG로 저장하고, 최근 MAX_KEEP개만 남깁니다.
(function () {
  const KEY = 'scrave-uploads';
  const MAX_SIDE = 1000;
  const MAX_KEEP = 8;
  const QUALITY = 0.8;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const save = list => {
    // 저장 공간이 모자라면 오래된 것부터 뺍니다
    let l = list.slice(0, MAX_KEEP);
    while (l.length) { try { localStorage.setItem(KEY, JSON.stringify(l)); break; } catch (e) { l = l.slice(0, -1); } }
    window.dispatchEvent(new Event('uploads-changed'));
  };
  const today = () => { const d = new Date(); return String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); };
  const shrink = src => new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/jpeg', QUALITY));
    };
    img.onerror = no;
    img.src = src;
  });
  const fileToSrc = file => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(file); });
  // 붙여 넣은 글을 화면에 그대로 끼워 넣지 않도록 HTML 특수문자를 바꿉니다
  window.escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 링크는 http·https만 엽니다
  window.safeUrl = s => { try { const x = new URL(s); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  window.getUploads = load;
  window.getUpload = id => load().find(u => u.id === id);
  // 사진 파일 또는 이미지 주소를 넣고 새 항목을 돌려줍니다
  window.addUploadImage = async fileOrUrl => {
    const raw = typeof fileOrUrl === 'string' ? fileOrUrl : await fileToSrc(fileOrUrl);
    const src = await shrink(raw);
    const item = { id: 'u' + Date.now().toString(36), kind: 'image', src, date: today() };
    save([item, ...load()]);
    return item;
  };
  window.addUploadText = text => {
    const item = { id: 'u' + Date.now().toString(36), kind: /^https?:/.test(text.trim()) ? 'link' : 'text', text: text.trim(), date: today() };
    save([item, ...load()]);
    return item;
  };
})();
