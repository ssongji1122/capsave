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

  // ＋는 Claude의 첨부 창처럼 작은 창을 엽니다. 최근 사진을 누르면 바로 넣고, 아래 칸에 붙여 넣으면 바로 넣습니다.
  const READ_MS = 1400;
  const AUTO_KEY = 'scrave-auto-screenshot';
  const RECENT = ['cafe-01', 'jeju-stay', 'recipe', 'earphones', 'bookstore', 'cafe-02'];
  const back = document.createElement('div');
  back.className = 'add-backdrop';
  back.innerHTML = '<div class="add-sheet" role="dialog" aria-modal="true" aria-label="캡처 추가">'
    + '<div class="add-photos" aria-label="최근 사진">'
    + '<button type="button" class="add-thumb add-all" aria-label="사진·파일 전체에서 고르기">' + ICON.plus + '</button>'
    + RECENT.map(n => '<button type="button" class="add-thumb" style="background-image:url(../photos/' + n + '.jpg)" aria-label="최근 사진 넣기"></button>').join('')
    + '</div>'
    + '<form class="add-input"><input type="text" placeholder="링크나 이미지를 붙여 넣으세요" aria-label="붙여넣기" /><button type="submit" aria-label="넣기">↑</button></form>'
    + '<div class="add-foot"><span class="add-status" role="status" aria-live="polite"></span>'
    + '<label class="add-auto"><span>스크린샷 자동</span><button type="button" class="add-switch" role="switch" aria-checked="false" aria-label="스크린샷 자동으로 가져오기"><i></i></button></label></div>'
    + '<input type="file" accept="image/*" multiple hidden />'
    + '</div>';
  document.body.appendChild(back);
  const sw = back.querySelector('.add-switch'), picker = back.querySelector('input[type=file]'), form = back.querySelector('.add-input'), field = form.querySelector('input'), status = back.querySelector('.add-status');
  const setAuto = on => { sw.setAttribute('aria-checked', String(on)); try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch (e) {} };
  try { setAuto(localStorage.getItem(AUTO_KEY) === '1'); } catch (e) {}
  const open = () => { status.textContent = ''; field.value = ''; back.classList.add('open'); };
  const close = () => back.classList.remove('open');
  // 넣는 즉시 저장하고, 같은 줄에 「보기」를 띄웁니다
  const done = item => { status.innerHTML = '보관함에 넣었어요 <a href="02-capture-detail.html#' + item.id + '">보기</a>'; };
  // 실패 이유를 짧게 알려 줍니다
  const fail = e => { const why = e && e.message === 'storage' ? '저장 공간이 모자라요' : e && e.message === 'decode' ? '이 사진 형식을 읽지 못했어요' : '다시 시도해 주세요'; status.textContent = '넣지 못했어요. ' + why; };
  const putImage = src => { status.textContent = '사진 넣는 중'; addUploadImage(src).then(done, fail); };
  const putText = text => { status.textContent = '넣는 중'; try { done(addUploadText(text)); } catch (e) { fail(e); } };
  sw.addEventListener('click', e => { e.preventDefault(); setAuto(sw.getAttribute('aria-checked') !== 'true'); });
  back.querySelectorAll('.add-thumb:not(.add-all)').forEach(t => t.addEventListener('click', () => putImage(t.style.backgroundImage.slice(5, -2))));
  back.querySelector('.add-all').addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; if (!files.length) return; status.textContent = '사진 ' + files.length + '장 넣는 중'; addUploadImages(files).then(list => done(list[0]), fail); });
  field.addEventListener('paste', e => {
    const img = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.type.startsWith('image/'));
    if (img) { e.preventDefault(); putImage(img.getAsFile()); return; }
    setTimeout(() => { if (field.value.trim()) { putText(field.value); field.value = ''; } }, 0);
  });
  form.addEventListener('submit', e => { e.preventDefault(); if (field.value.trim()) { putText(field.value); field.value = ''; } });
  back.addEventListener('click', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // 아래 메뉴의 ＋와 화면 안의 「캡처 추가」 링크 모두 같은 창을 엽니다
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="03-add-and-analyze"]');
    if (!a || window.innerWidth >= 1024) return;
    e.preventDefault(); open();
  });
})();
