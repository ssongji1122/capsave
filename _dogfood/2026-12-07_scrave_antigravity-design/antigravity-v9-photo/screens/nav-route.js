// 길찾기 공용: 상세 화면과 지도 화면이 같이 씁니다.
// 처음 한 번 고른 지도 앱을 기억하고, 그 앱의 길찾기 주소로 넘깁니다. 앱이 열리지 않으면 웹 지도로 엽니다.
(function () {
  const NAV_KEY = 'scrave-nav-app';
  const APP_WAIT_MS = 1500;
  // 예시 장소의 좌표(지도 핀 번호 기준)
  window.STOP_COORDS = { 1: [37.5446, 127.0561], 2: [33.4625, 126.3104], 5: [37.5359, 127.0018], 6: [37.4492, 126.4510], 7: [37.5627, 126.9236] };
  window.navApp = () => { try { return localStorage.getItem(NAV_KEY); } catch (e) { return null; } };
  window.saveNavApp = id => { try { localStorage.setItem(NAV_KEY, id); } catch (e) { /* 무시 */ } };
  // 도착지만 넘기면 출발지는 앱이 지금 위치로 잡습니다
  window.routeLinks = (id, name, lat, lng) => {
    const n = encodeURIComponent(name);
    return {
      naver: { app: `nmap://route/public?dlat=${lat}&dlng=${lng}&dname=${n}&appname=scrave.design`, web: `https://map.naver.com/p/directions/-/${lng},${lat},${n}/-/transit` },
      kakao: { app: `kakaomap://route?ep=${lat},${lng}&by=PUBLICTRANSIT`, web: `https://map.kakao.com/link/to/${n},${lat},${lng}` },
      tmap: { app: `tmap://route?goalname=${n}&goalx=${lng}&goaly=${lat}`, web: `https://map.naver.com/p/directions/-/${lng},${lat},${n}/-/car` },
      google: { app: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=transit`, web: '' },
    }[id];
  };
  // 앱이 열리면 화면이 뒤로 숨습니다. 숨지 않으면 앱이 없는 것으로 보고 웹 지도를 엽니다
  window.openRouteAt = (id, name, lat, lng) => {
    const l = routeLinks(id, name, lat, lng);
    if (l.web) {
      const t = setTimeout(() => { if (document.visibilityState === 'visible') location.href = l.web; }, APP_WAIT_MS);
      document.addEventListener('visibilitychange', () => clearTimeout(t), { once: true });
    }
    location.href = l.app;
  };
})();
