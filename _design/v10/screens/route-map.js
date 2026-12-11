// 가이드의 이동 순서를 실제 지도 위에 그립니다. 번호 핀이 순서대로 찍히고 그 사이를 선이 따라갑니다.
// 사용: <div data-route-map data-stops="1,5,7"> 안의 약식 그림은 지도를 못 불러올 때 그대로 남습니다.
// 선은 route-cache.js에 미리 받아 둔 도로 경로를 따라갑니다. 받아 둔 구간이 없으면 곧게 잇습니다.
(function () {
  const COORDS = { 1: [37.5446, 127.0561], 5: [37.5359, 127.0018], 7: [37.5627, 126.9236], 6: [37.4492, 126.4510], 2: [33.4625, 126.3104] };
  const SHORT = { 1: '성수', 5: '한남', 7: '연남', 6: '인천', 2: '제주' };
  const DRAW_MS = 2600;
  const STEPS_PER_LEG = 40;
  const TICK_MS = 20;
  const SINGLE_ZOOM = 15;
  let ready = null;

  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  // 팔레트 토큰을 지도 API가 받는 rgb 값으로 풉니다
  function token(el, name) {
    const probe = document.createElement('span'); probe.style.color = 'var(' + name + ')'; el.appendChild(probe);
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d');
    cx.fillStyle = getComputedStyle(probe).color; cx.fillRect(0, 0, 1, 1); probe.remove();
    const d = cx.getImageData(0, 0, 1, 1).data; return 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
  }
  function km(a, b) {
    const R = 6371, rad = x => x * Math.PI / 180, dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function api() {
    if (!ready) ready = loadScript('../map-keys.local.js').catch(() => {}).then(() => {
      const key = (window.MAP_KEYS || {}).google;
      if (!key) throw new Error('no-key');
      if (window.google && window.google.maps) return;
      return new Promise((ok, no) => { window.gm_authFailure = () => no(new Error('auth')); loadScript('https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&language=ko&region=KR').then(ok, no); });
    });
    return ready;
  }

  async function draw(box, ids, animate) {
    const pts = ids.map(id => COORDS[id]).filter(Boolean);
    if (!pts.length) return;
    try { await api(); } catch (e) { return; }
    const G = window.google.maps;
    let st = box._route;
    if (!st) {
      const holder = document.createElement('div'); holder.className = 'route-live';
      box.appendChild(holder); box.classList.add('route-on');
      const map = new G.Map(holder, { center: { lat: 37.546, lng: 126.99 }, zoom: 12, disableDefaultUI: true, gestureHandling: 'cooperative', clickableIcons: false });
      const again = document.createElement('button'); again.type = 'button'; again.className = 'route-again'; again.textContent = '경로 다시 보기';
      again.addEventListener('click', () => draw(box, box._ids, true));
      const legs = document.createElement('div'); legs.className = 'route-legs num-tab';
      box.appendChild(again); box.after(legs);
      st = box._route = { map, markers: [], line: null, timer: null, legs };
    }
    box._ids = ids;
    clearInterval(st.timer); st.markers.forEach(m => m.setMap(null)); st.markers = []; if (st.line) st.line.setMap(null);
    const ink = token(box, '--f-cta-bg'), paper = token(box, '--f-cta-fg');
    const bounds = new G.LatLngBounds(); pts.forEach(p => bounds.extend({ lat: p[0], lng: p[1] }));
    if (pts.length === 1) { st.map.setCenter({ lat: pts[0][0], lng: pts[0][1] }); st.map.setZoom(SINGLE_ZOOM); } else st.map.fitBounds(bounds, 36);
    st.line = new G.Polyline({ map: st.map, path: [], strokeColor: ink, strokeOpacity: 1, strokeWeight: 3,
      icons: [{ icon: { path: G.SymbolPath.FORWARD_CLOSED_ARROW, scale: 2.5, fillColor: ink, fillOpacity: 1, strokeWeight: 0 }, offset: '100%' }] });
    const pin = i => st.markers.push(new G.Marker({ map: st.map, position: { lat: pts[i][0], lng: pts[i][1] }, title: SHORT[ids[i]],
      icon: { path: 'M -15 -13 H 15 V 13 H -15 Z', fillColor: ink, fillOpacity: 1, strokeColor: paper, strokeWeight: 1, scale: 1, labelOrigin: new G.Point(0, 0) },
      label: { text: String(i + 1).padStart(2, '0'), color: paper, fontSize: '12px' }, zIndex: 10 + i }));
    const cache = window.ROUTE_LEGS || {};
    const full = [];
    const labels = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const leg = cache[ids[i] + '-' + ids[i + 1]];
      const name = String(i + 1).padStart(2, '0') + ' ' + SHORT[ids[i]] + ' → ' + String(i + 2).padStart(2, '0') + ' ' + SHORT[ids[i + 1]];
      if (leg) { leg.path.forEach(p => full.push({ lat: p[0], lng: p[1], leg: i })); labels.push(name + ' · 도로 ' + leg.km.toFixed(1) + 'km'); }
      else { for (let s = 0; s < STEPS_PER_LEG; s++) { const t = s / STEPS_PER_LEG; full.push({ lat: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, lng: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, leg: i }); } labels.push(name + ' · 직선 ' + km(pts[i], pts[i + 1]).toFixed(1) + 'km'); }
    }
    full.push({ lat: pts[pts.length - 1][0], lng: pts[pts.length - 1][1], leg: pts.length - 1 });
    st.legs.innerHTML = labels.map(t => '<span>' + t + '</span>').join('') + '<span>자동차 도로 기준 · 경로 데이터 © OpenStreetMap</span>';
    if (pts.length === 1) { st.legs.innerHTML = ''; st.line.setMap(null); box.classList.add('route-single'); pin(0); return; }
    if (!animate) { st.line.setPath(full); pts.forEach((_, i) => pin(i)); return; }
    const jump = Math.max(1, Math.ceil(full.length / (DRAW_MS / TICK_MS)));
    let n = 0, shown = 1; pin(0);
    st.timer = setInterval(() => {
      n = Math.min(full.length - 1, n + jump); st.line.setPath(full.slice(0, n + 1));
      while (shown < pts.length && (full[n].leg >= shown || n >= full.length - 1)) { pin(shown); shown++; }
      if (n >= full.length - 1) clearInterval(st.timer);
    }, TICK_MS);
  }

  // 화면이 스스로 재생하는 그림은 동작 줄이기 설정을 따르고, 「경로 다시 보기」를 누르면 설정과 상관없이 재생합니다
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.drawRoute = (box, ids, animate) => draw(box, ids, animate === undefined ? !calm : animate);
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !e.target._route) window.drawRoute(e.target, (e.target.dataset.stops || '').split(',').map(Number)); }), { threshold: 0.3 });
  // 화면이 내용을 다시 그린 뒤에도 부를 수 있습니다
  window.scanRouteMaps = () => document.querySelectorAll('[data-route-map]').forEach(b => { if (!b._watched) { b._watched = true; io.observe(b); } });
  window.scanRouteMaps();
})();
