// 아래 고정 메뉴를 모든 화면에 같은 모양으로 넣습니다. 화면마다 따로 있던 메뉴는 이것으로 바꿉니다.
(function () {
  if (document.body.dataset.nav === 'public') return;
  const shell = document.querySelector('.app-shell') || document.body;
  const file = (location.pathname.split('/').pop() || '').slice(0, 2);
  // 메뉴는 홈 · 추가 · 마이 세 칸입니다. 지도와 가이드는 홈의 「갈 곳」에서 들어갑니다.
  const GROUP = { home: ['01', '02', '04', '05', '06', '07', '08', '15'], add: ['03', '11', '12', '13'], my: ['09', '14'] };
  const ITEMS = [
    ['home', '01-vault-mobile.html', '홈'],
    ['add', '03-add-and-analyze.html', '<span aria-hidden="true">+</span>', '캡처 추가'],
    ['my', '09-settings-and-account.html', '마이'],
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
  // ＋는 화면을 옮기지 않고 추가 창을 엽니다: 자동 스크린샷 토글, 사진·파일 고르기, 붙여넣기
  const READ_MS = 1400;
  const AUTO_KEY = 'scrave-auto-screenshot';
  const back = document.createElement('div');
  back.className = 'add-backdrop';
  back.innerHTML = '<div class="add-sheet" role="dialog" aria-modal="true" aria-label="캡처 추가">'
    + '<div class="add-row"><span>스크린샷 자동으로 가져오기</span><button type="button" class="add-switch" role="switch" aria-checked="false" aria-label="스크린샷 자동으로 가져오기"><i></i></button></div>'
    + '<div class="add-actions"><button type="button" class="add-big" data-add="pick"><b>사진·파일</b><span>사진함이나 파일에서 고르기</span></button><button type="button" class="add-big line" data-add="paste"><b>붙여넣기</b><span>복사한 링크나 이미지</span></button></div>'
    + '<input type="file" accept="image/*,.pdf" multiple hidden />'
    + '<input type="text" class="add-paste" placeholder="링크나 이미지를 여기에 붙여 넣으세요" aria-label="붙여넣기" />'
    + '<div class="add-status" role="status" aria-live="polite"></div>'
    + '<button type="button" class="add-close">닫기</button></div>';
  document.body.appendChild(back);
  const sw = back.querySelector('.add-switch'), picker = back.querySelector('input[type=file]'), paste = back.querySelector('.add-paste'), status = back.querySelector('.add-status');
  const setAuto = on => { sw.setAttribute('aria-checked', String(on)); try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch (e) {} };
  try { setAuto(localStorage.getItem(AUTO_KEY) === '1'); } catch (e) {}
  const open = () => { status.classList.remove('show'); paste.classList.remove('show'); paste.value = ''; back.classList.add('open'); };
  const close = () => back.classList.remove('open');
  // 넣은 것을 읽는 동안과 끝난 뒤를 같은 창에서 알려 줍니다
  const read = what => {
    status.textContent = what + ' 읽고 있어요';
    status.classList.add('show');
    setTimeout(() => { status.innerHTML = '<span>읽어서 보관함에 넣었어요</span><a href="02-capture-detail.html">보기</a>'; }, READ_MS);
  };
  sw.addEventListener('click', () => setAuto(sw.getAttribute('aria-checked') !== 'true'));
  back.querySelector('[data-add="pick"]').addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => { if (picker.files.length) read('사진 ' + picker.files.length + '장을'); picker.value = ''; });
  back.querySelector('[data-add="paste"]').addEventListener('click', async () => {
    try { const text = await navigator.clipboard.readText(); if (text) { read(/^https?:/.test(text) ? '링크를' : '붙여 넣은 내용을'); return; } } catch (e) {}
    paste.classList.add('show'); paste.focus();
  });
  paste.addEventListener('paste', e => { const hasImage = [...(e.clipboardData ? e.clipboardData.items : [])].some(i => i.type.startsWith('image/')); setTimeout(() => read(hasImage ? '이미지를' : /^https?:/.test(paste.value) ? '링크를' : '붙여 넣은 내용을'), 0); });
  paste.addEventListener('keydown', e => { if (e.key === 'Enter' && paste.value.trim()) read(/^https?:/.test(paste.value) ? '링크를' : '붙여 넣은 내용을'); });
  back.querySelector('.add-close').addEventListener('click', close);
  back.addEventListener('click', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // 아래 메뉴의 ＋와 화면 안의 「캡처 추가」 링크 모두 같은 창을 엽니다
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="03-add-and-analyze"]');
    if (!a || window.innerWidth >= 1024) return;
    e.preventDefault(); open();
  });
})();
