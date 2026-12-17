// 넓은 화면(1024px 이상)에서 쓰는 데스크톱 틀: 위쪽 메뉴를 넣고, 화면 본문을 왼쪽 포스터와 오른쪽 내용으로 나눕니다.
(function () {
  const shell = document.querySelector('.app-shell');
  if (!shell) return;
  const file = location.pathname.split('/').pop();
  const isPublic = document.body.dataset.nav === 'public';
  const MAIN = [['01-vault-desktop.html', '보관함'], ['04-map-and-place.html', '지도'], ['08-places-collection.html', '모아보기'], ['05-guide-draft-and-share.html', '동선 가이드']];
  const SIDE = [['07-search-results.html', '검색'], ['09-settings-and-account.html', '설정'], ['03-add-and-analyze.html', '캡처 추가']];
  const GROUP = { '02-capture-detail.html': '01-vault-desktop.html', '06-empty-state.html': '01-vault-desktop.html', '15-texts-collection.html': '08-places-collection.html', '11-link-save.html': '03-add-and-analyze.html', '12-batch-result.html': '03-add-and-analyze.html', '13-import-captures.html': '03-add-and-analyze.html', '14-guest-to-account.html': '09-settings-and-account.html' };
  const current = GROUP[file] || file;
  const link = ([href, name]) => `<a href="${href}" class="desk-nav-link${href === current ? ' active' : ''}"${href === current ? ' aria-current="page"' : ''}>${name}</a>`;
  const nav = document.createElement('header');
  nav.className = 'desk-nav field-stage';
  nav.innerHTML = isPublic
    ? `<nav class="desk-nav-group" aria-label="주요 이동"><a href="10-landing-and-login.html" class="desk-nav-link">my craves</a></nav><div class="desk-nav-group"><a href="10-landing-and-login.html#login" class="desk-nav-link">로그인</a><a href="03-add-and-analyze.html" class="desk-nav-link strong">체험하기</a></div>`
    : `<nav class="desk-nav-group" aria-label="주요 이동">${MAIN.map(link).join('')}</nav><div class="desk-nav-group">${SIDE.map(link).join('')}</div>`;
  shell.insertBefore(nav, shell.firstChild);

  // 본문 나누기: 앞쪽 요소(사진·제목·안내)는 왼쪽, 나머지는 오른쪽
  const HEAD = '.wordmark-head, .photo-plate, .photo-fill, .kicker, .page-title, .lead, [data-desk="head"]';
  const RULES = [
    ['.view', el => !el.matches(HEAD) && !(el.matches('.ed-head') && el.querySelector('h1'))],
    ['#detail-content', el => el.matches('section.ed-sec')],
    ['.panel', el => el.matches('.ed-block, .scan-frame, .result-group, .saved-poster')],
    ['#view-draft', el => el.id === 'draft-stops'],
    ['#view-share', el => el.matches('article')],
    ['#view-list', el => el.matches('article')],
    ['#panel-place', el => el.id === 'place-list'],
    ['main.viewport[data-desk-split]', el => el.matches('section.ed-sec, .chip-row, #text-list')]
  ];
  function split(box, isRight) {
    if (box.querySelector(':scope > .desk-left')) return;
    const kids = [...box.children];
    const at = kids.findIndex(isRight);
    if (at <= 0) { box.classList.add('desk-flow'); return; }
    const left = document.createElement('div'); left.className = 'desk-left';
    const right = document.createElement('div'); right.className = 'desk-right';
    kids.slice(0, at).forEach(k => left.appendChild(k));
    kids.slice(at).forEach(k => right.appendChild(k));
    box.append(left, right);
    box.classList.add('desk-split');
  }
  function run() {
    RULES.forEach(([sel, fn]) => document.querySelectorAll(sel).forEach(box => split(box, fn)));
  }
  run();
  // 화면이 내용을 다시 그리면(상세 화면 등) 다시 나눕니다
  let busy = false;
  new MutationObserver(() => {
    if (busy) return;
    busy = true;
    run();
    Promise.resolve().then(() => { busy = false; });
  }).observe(shell, { childList: true, subtree: true });
})();
