// 화면 공용 선 아이콘. 1.5px 선, 각진 끝, 글자색을 따릅니다. window.ICON.home 처럼 씁니다.
(function () {
  const svg = d => '<svg class="ico" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">' + d + '</svg>';
  window.ICON = {
    home: svg('<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-6h4v6"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    my: svg('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>'),
    back: svg('<path d="M15 5 8 12l7 7"/>'),
    share: svg('<path d="M12 4v11"/><path d="m8 8 4-4 4 4"/><path d="M6 12v8h12v-8"/>'),
    trash: svg('<path d="M5 7h14"/><path d="M10 7V4.5h4V7"/><path d="M7 7l1 13h8l1-13"/><path d="M10.5 11v5.5M13.5 11v5.5"/>'),
    route: svg('<path d="M12 3 20 12l-8 9-8-9z"/><path d="M9.5 14v-2.5h5"/><path d="m12.5 9.5 2 2-2 2"/>'),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    map: svg('<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>'),
    expand: svg('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'),
  };
  // 길찾기 앱. 아이콘은 App Store 공개 아이콘을 96px로 줄인 사본입니다(app-icons/, 2026-12-08)
  window.NAV_APPS = [
    { id: 'naver', name: '네이버 지도' },
    { id: 'kakao', name: '카카오맵' },
    { id: 'tmap', name: 'T map' },
    { id: 'google', name: 'Google 지도' },
  ];
  window.appIcon = id => '<img class="app-ico" src="../app-icons/' + id + '.png" alt="" width="28" height="28" />';
})();
