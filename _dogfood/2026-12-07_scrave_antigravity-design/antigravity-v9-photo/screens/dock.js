// 아래 고정 메뉴를 모든 화면에 같은 모양으로 넣습니다. 화면마다 따로 있던 메뉴는 이것으로 바꿉니다.
(function () {
  if (document.body.dataset.nav === 'public') return;
  const shell = document.querySelector('.app-shell') || document.body;
  const file = (location.pathname.split('/').pop() || '').slice(0, 2);
  // 메뉴는 홈 · 추가 · 마이 세 칸입니다. 지도와 가이드는 홈의 「갈 곳」에서 들어갑니다.
  const GROUP = { home: ['01', '02', '04', '05', '06', '07', '08', '15'], add: ['03', '11', '12', '13'], my: ['09', '14'] };
  const ITEMS = [
    ['home', '01-vault-mobile.html', ICON.home, '홈'],
    ['add', '03-add-and-analyze.html', ICON.plus, '캡처 추가'],
    ['my', '09-settings-and-account.html', ICON.my, '마이'],
  ];
  const had = !!shell.querySelector('.bottom-dock');
  shell.querySelectorAll('.bottom-dock').forEach(n => n.remove());
  const nav = document.createElement('nav');
  nav.className = 'bottom-dock app-dock';
  nav.setAttribute('aria-label', '주요 이동');
  nav.innerHTML = ITEMS.map(([k, href, label, aria]) => {
    const on = GROUP[k].includes(file);
    return '<a href="' + href + '" class="dock-link' + (k === 'add' ? ' dock-add' : '') + (on ? ' active' : '') + '"' + (on ? ' aria-current="page"' : '') + (aria ? ' aria-label="' + aria + '"' : '') + '>' + label + '</a>';
  }).join('');
  shell.appendChild(nav);
  document.body.classList.add('has-dock');

  // 화면 맨 아래에 붙어 있던 작업 막대와 알림은 메뉴 바로 위로 올립니다
  shell.querySelectorAll('*').forEach(el => {
    if (el === nav || nav.contains(el)) return;
    const cs = getComputedStyle(el);
    if ((cs.position === 'absolute' || cs.position === 'fixed') && cs.bottom === '0px' && cs.top !== '0px') el.classList.add('above-dock');
  });
  // 메뉴가 없던 화면은 스크롤 영역 아래 여백을 메뉴 높이만큼 늘립니다
  if (!had) {
    const scrollers = [...shell.querySelectorAll('main, .viewport, .view, .view-panel')].filter(el => /auto|scroll/.test(getComputedStyle(el).overflowY));
    (scrollers.length ? scrollers : [shell]).forEach(el => { el.style.setProperty('--pb0', getComputedStyle(el).paddingBottom); el.classList.add('dock-pad'); });
  }
  // 「← 홈」 같은 글자 뒤로 가기는 아이콘으로 바꿉니다 (back-icon)
  document.querySelectorAll('a.top-link, button.top-link').forEach(el => {
    const t = el.textContent.trim();
    if (!t.startsWith('←')) return;
    el.setAttribute('aria-label', t.replace('←', '').trim() + '으로');
    el.classList.add('icon-btn');
    el.innerHTML = ICON.back;
  });
  // 머리 오른쪽의 화면 이름 표기(예: 「마이」)는 아래 메뉴와 겹쳐 뺍니다
  document.querySelectorAll('.top-bar > span:only-of-type').forEach(el => { if (el.textContent.trim() === '마이') el.remove(); });

  // ＋는 Claude의 입력창처럼 작은 창을 엽니다. 사진을 고르거나 붙여 넣으면 위에 미리보기가 붙고(X로 뺄 수 있음), ↑을 누르면 보관함에 넣습니다.
  const AUTO_KEY = 'scrave-auto-screenshot';
  const back = document.createElement('div');
  back.className = 'add-backdrop';
  back.innerHTML = '<div class="add-sheet" role="dialog" aria-modal="true" aria-label="캡처 추가">'
    + '<div class="add-chips" hidden></div>'
    + '<form class="add-input"><button type="button" class="add-all" aria-label="사진 고르기">' + ICON.plus + '</button><input type="text" placeholder="링크나 이미지를 붙여 넣으세요" aria-label="붙여넣기" /><button type="submit" aria-label="보관함에 넣기">↑</button></form>'
    + '<div class="add-foot"><span class="add-status" role="status" aria-live="polite"></span>'
    + '<label class="add-auto"><span>스크린샷 자동</span><button type="button" class="add-switch" role="switch" aria-checked="false" aria-label="스크린샷 자동으로 가져오기"><i></i></button></label></div>'
    + '<input type="file" accept="image/*" multiple hidden />'
    + '</div>';
  document.body.appendChild(back);
  const sw = back.querySelector('.add-switch'), picker = back.querySelector('input[type=file]'), form = back.querySelector('.add-input'), field = form.querySelector('input'), status = back.querySelector('.add-status'), chips = back.querySelector('.add-chips');
  const pageSwitch = document.getElementById('auto-import-switch');
  const setAuto = on => {
    sw.setAttribute('aria-checked', String(on));
    if (pageSwitch) {
      pageSwitch.setAttribute('aria-checked', String(on));
      pageSwitch.textContent = on ? '켜짐' : '꺼짐';
    }
    try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch {}
  };
  pageSwitch?.addEventListener('click', () => setAuto(pageSwitch.getAttribute('aria-checked') !== 'true'));
  try { setAuto(localStorage.getItem(AUTO_KEY) === '1'); } catch (e) {}
  // 아직 저장하지 않은 첨부(이 창 안에만 있음)
  let pending = [];
  const drawChips = () => {
    chips.hidden = !pending.length;
    chips.innerHTML = pending.map((src, i) => '<span class="add-chip" style="background-image:url(\'' + src + '\')"><button type="button" class="add-chip-x" data-i="' + i + '" aria-label="이 사진 빼기">' + ICON.close + '</button></span>').join('');
  };
  chips.addEventListener('click', e => { const x = e.target.closest('.add-chip-x'); if (!x) return; pending.splice(+x.dataset.i, 1); drawChips(); });
  // 넣은 사진을 지우면 그 사진으로 가는 「보기」 안내도 지웁니다
  window.addEventListener('uploads-changed', () => {
    const a = status.querySelector('a[href*="#"]'); if (!a) return;
    const id = a.getAttribute('href').split('#')[1];
    if (!getUpload(id)) status.textContent = '';
  });
  let opener;
  back.inert = true;
  const open = trigger => {
    opener = trigger;
    back.inert = false;
    status.textContent = ''; field.value = ''; pending = []; drawChips(); back.classList.add('open'); field.focus(); };
  const close = () => {
    if (!back.classList.contains('open')) return;
    back.classList.remove('open');
    back.inert = true;
    opener?.focus();
  };
  const why = e => e && e.message === 'storage' ? '저장 공간이 모자라요' : e && e.message === 'decode' ? '이 사진 형식을 읽지 못했어요' : '다시 시도해 주세요';
  // 사진을 줄여 첨부 줄에 붙입니다
  const attach = list => {
    if (!list.length) return;
    status.textContent = '사진 ' + list.length + '장 불러오는 중';
    list.reduce((p, f) => p.then(() => prepareImage(f).then(src => { pending.push(src); drawChips(); })), Promise.resolve())
      .then(() => { status.textContent = ''; }, e => { reportUploadError('attach', e); status.textContent = '사진을 불러오지 못했어요. ' + why(e); });
  };
  // ↑: 첨부한 사진과 입력한 링크·글을 보관함에 넣습니다
  const send = () => {
    const text = field.value.trim();
    const entries = pending.map(src => ({ kind: 'image', src }));
    if (text) entries.push({ kind: /^https?:/.test(text) ? 'link' : 'text', text });
    if (!entries.length) { status.textContent = '사진을 고르거나 링크를 붙여 넣으세요'; return; }
    try {
      const saved = saveUploads(entries);
      pending = []; field.value = ''; drawChips();
      status.innerHTML = '보관함에 넣었어요 <a href="02-capture-detail.html#' + saved[0].id + '">보기</a>';
    } catch (e) { reportUploadError('save', e); status.textContent = '넣지 못했어요. ' + why(e); }
  };
  sw.addEventListener('click', e => { e.preventDefault(); setAuto(sw.getAttribute('aria-checked') !== 'true'); });
  back.querySelector('.add-all').addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; attach(files); });
  field.addEventListener('paste', e => {
    const imgs = [...(e.clipboardData ? e.clipboardData.items : [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
    if (imgs.length) { e.preventDefault(); attach(imgs); }
  });
  form.addEventListener('submit', e => { e.preventDefault(); send(); });
  back.addEventListener('click', e => { if (e.target === back) close(); });
  back.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const targets = [...back.querySelectorAll('button:not(:disabled), input:not([hidden]), a[href]')].filter(el => el.getClientRects().length);
    const edge = e.shiftKey ? targets[0] : targets.at(-1);
    if (document.activeElement === edge) {
      e.preventDefault();
      (e.shiftKey ? targets.at(-1) : targets[0]).focus();
    }
  });
  // 아래 메뉴의 ＋와 화면 안의 「캡처 추가」 링크 모두 같은 창을 엽니다
  document.addEventListener('click', e => {
    const pickerButton = e.target.closest('[data-pick-photos]');
    if (pickerButton) { open(pickerButton); picker.click(); return; }
    const a = e.target.closest('a[href^="03-add-and-analyze"]');
    if (!a || window.innerWidth >= 1024) return;
    e.preventDefault(); open(a);
  });
})();
