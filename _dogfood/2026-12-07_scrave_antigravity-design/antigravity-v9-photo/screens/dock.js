// 아래 고정 메뉴를 모든 화면에 같은 모양으로 넣습니다. 화면마다 따로 있던 메뉴는 이것으로 바꿉니다.
(function () {
  if (document.body.dataset.nav === 'public') return;
  const shell = document.querySelector('.app-shell') || document.body;
  const file = (location.pathname.split('/').pop() || '').slice(0, 2);
  const GROUP = { home: ['01', '02', '06', '07', '08', '15'], map: ['04'], add: ['03', '11', '12', '13'], guide: ['05'], my: ['09', '14'] };
  const ITEMS = [
    ['home', '01-vault-mobile.html', '홈'],
    ['map', '04-map-and-place.html', '지도'],
    ['add', '03-add-and-analyze.html', '<span aria-hidden="true">+</span>', '캡처 추가'],
    ['guide', '05-guide-draft-and-share.html#list', '가이드'],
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
})();
