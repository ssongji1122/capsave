// 지도 화면에 실제 네이버 지도와 구글 지도를 넣습니다.
// 키는 저장소에 올리지 않는 ../map-keys.local.js 에서 읽습니다(window.MAP_KEYS = { naver, google }).
// 키가 없거나 거절되면 운영 앱과 같이 기본 지도로 돌아갑니다. 구글은 키가 없어도 임베드 지도로 보여 줍니다.
(function () {
  const canvas = document.getElementById('map-canvas');
  if (!canvas) return;
  const COORDS = { 1: [37.5446, 127.0561], 5: [37.5359, 127.0018], 7: [37.5627, 126.9236], 6: [37.4492, 126.4510], 2: [33.4625, 126.3104] };
  const NAMES = { 1: '01 성수 오르빗', 5: '05 한남', 7: '07 연남 하루', 6: '06 인천', 2: '02 제주 모래결' };
  const SEOUL = [1, 5, 7];
  const NAVER_SDK = 'https://openapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=';
  const AUTH_WAIT_MS = 2000;
  const box = { naver: mk('naver'), google: mk('google') };
  const made = {};
  const failed = new Set();
  let keys = {};
  let current = 'default';

  function mk(name) {
    const d = document.createElement('div');
    d.className = 'live-map';
    d.id = 'live-map-' + name;
    d.setAttribute('aria-label', (name === 'naver' ? '네이버' : '구글') + ' 지도');
    d.hidden = true;
    canvas.insertBefore(d, canvas.firstChild);
    return d;
  }
  function loadScript(src) {
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  function say(msg) { if (typeof showToast === 'function') showToast(msg); }
  function pick(id) { const pin = document.querySelector('.pin[data-id="' + id + '"]'); if (pin) pin.click(); }
  function show(name) {
    current = name;
    Object.entries(box).forEach(([k, el]) => { el.hidden = k !== name; });
    canvas.classList.toggle('live-on', name !== 'default');
    // 실제 지도가 보일 때는 경유 추천 창을 접어 지도와 핀을 가리지 않게 합니다
    const panel = document.getElementById('detour-panel');
    if (name !== 'default' && panel && panel.classList.contains('open') && typeof toggleDetour === 'function') toggleDetour();
  }
  function fallback(name, why) {
    failed.add(name);
    if (current !== name) return;
    show('default');
    const tab = document.querySelector('[data-prov="default"]');
    document.querySelectorAll('[data-prov]').forEach(b => { b.classList.toggle('active', b === tab); b.setAttribute('aria-selected', String(b === tab)); });
    canvas.className = 'map-canvas';
    say(why);
  }

  async function naver() {
    if (made.naver) return;
    if (!keys.naver) throw new Error('no-key');
    window.navermap_authFailure = () => fallback('naver', '네이버 지도를 불러오지 못해 기본 지도로 보여 드려요');
    if (!(window.naver && window.naver.maps)) await loadScript(NAVER_SDK + encodeURIComponent(keys.naver));
    const N = window.naver.maps;
    const map = new N.Map(box.naver, { center: new N.LatLng(37.546, 126.99), zoom: 12, scaleControl: false, mapDataControl: false, logoControlOptions: { position: N.Position.BOTTOM_RIGHT } });
    const bounds = new N.LatLngBounds();
    Object.entries(COORDS).forEach(([id, [lat, lng]]) => {
      const pos = new N.LatLng(lat, lng);
      if (SEOUL.includes(+id)) bounds.extend(pos);
      const m = new N.Marker({ position: pos, map, title: NAMES[id], icon: { content: '<button type="button" class="live-pin">' + NAMES[id] + '</button>', anchor: new N.Point(0, 44) } });
      N.Event.addListener(m, 'click', () => pick(id));
    });
    map.fitBounds(bounds, { top: 80, right: 60, bottom: 60, left: 60 });
    made.naver = map;
  }
  async function google() {
    if (made.google) return;
    if (!keys.google) {
      box.google.innerHTML = '<iframe title="구글 지도" src="https://www.google.com/maps?q=37.5446,127.0561&z=12&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>';
      made.google = true;
      return;
    }
    window.gm_authFailure = () => { made.google = null; box.google.innerHTML = ''; keys.google = ''; google(); };
    await loadScript('https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(keys.google));
    const G = window.google.maps;
    const map = new G.Map(box.google, { center: { lat: 37.546, lng: 126.99 }, zoom: 12, disableDefaultUI: true, zoomControl: true, clickableIcons: false });
    const bounds = new G.LatLngBounds();
    Object.entries(COORDS).forEach(([id, [lat, lng]]) => {
      if (SEOUL.includes(+id)) bounds.extend({ lat, lng });
      const m = new G.Marker({ position: { lat, lng }, map, title: NAMES[id], label: { text: NAMES[id].slice(0, 2), fontSize: '12px' } });
      m.addListener('click', () => pick(id));
    });
    map.fitBounds(bounds, 80);
    made.google = map;
  }

  async function choose(name) {
    if (name === 'default') { show('default'); return; }
    if (failed.has(name)) { show(name); fallback(name, (name === 'naver' ? '네이버' : '구글') + ' 지도를 불러오지 못해 기본 지도로 보여 드려요'); return; }
    show(name);
    try { await (name === 'naver' ? naver() : google()); }
    catch (e) { fallback(name, name === 'naver' ? '네이버 지도는 키가 등록된 주소에서만 보여요. 기본 지도로 보여 드려요' : '구글 지도를 불러오지 못해 기본 지도로 보여 드려요'); }
  }

  loadScript('../map-keys.local.js').catch(() => {}).then(() => {
    keys = window.MAP_KEYS || {};
    document.querySelectorAll('[data-prov]').forEach(b => b.addEventListener('click', () => choose(b.dataset.prov)));
    // 네이버 탭은 키 인증이 통과한 뒤에만 보여 줍니다. 눌러도 실패하는 선택지를 두지 않습니다.
    const naverTab = document.querySelector('[data-prov="naver"]');
    if (naverTab) {
      naverTab.style.display = 'none';
      if (keys.naver) {
        let rejected = false;
        window.navermap_authFailure = () => { rejected = true; failed.add('naver'); };
        loadScript(NAVER_SDK + encodeURIComponent(keys.naver)).then(() => {
          // 인증 결과는 지도를 하나 만들어야 돌아오므로, 화면 밖에 작은 지도를 만들어 확인합니다
          // 인증이 실패하면 네이버가 이 상자의 스타일을 바꾸므로, 화면 밖에 고정한 바깥 상자 안에 넣어 화면 흐름을 밀지 않게 합니다
          const holder = document.createElement('div');
          holder.style.cssText = 'position:fixed;left:-300px;top:0;width:100px;height:100px;overflow:hidden;pointer-events:none;';
          holder.setAttribute('aria-hidden', 'true');
          const probe = document.createElement('div');
          probe.style.cssText = 'width:100px;height:100px;';
          holder.appendChild(probe);
          document.body.appendChild(holder);
          new window.naver.maps.Map(probe, { center: new window.naver.maps.LatLng(37.546, 126.99), zoom: 12 });
          setTimeout(() => { holder.remove(); if (!rejected) naverTab.style.display = ''; }, AUTH_WAIT_MS);
        }).catch(() => {});
      }
    }
    const want = new URLSearchParams(location.search).get('map');
    if (want) { const b = document.querySelector('[data-prov="' + want + '"]'); if (b) b.click(); }
  });
})();
