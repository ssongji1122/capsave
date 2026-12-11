// 10~17번 화면 공용: 미리보기 틀 표시, 알림, 상태 전환
if (window.self !== window.top) document.body.classList.add('in-iframe');

function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function showView(name) {
  const target = document.getElementById('view-' + name);
  if (!target) return;
  document.querySelectorAll('.view').forEach(v => { v.hidden = v !== target; v.classList.toggle('active', !v.hidden); });
  document.querySelectorAll('.mode-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === name)));
  const shell = document.querySelector('.app-shell');
  if (target.dataset.field) {
    [...shell.classList].filter(c => c.startsWith('field-')).forEach(c => shell.classList.remove(c));
    shell.classList.add(target.dataset.field);
  }
  window.scrollTo(0, 0);
}

document.querySelectorAll('.mode-tab').forEach(b => { b.onclick = () => showView(b.dataset.view); });
document.querySelectorAll('[data-go]').forEach(b => { b.addEventListener('click', () => showView(b.dataset.go)); });
document.querySelectorAll('[data-toast]').forEach(b => { b.addEventListener('click', () => toast(b.dataset.toast)); });
if (location.hash && document.getElementById('view-' + location.hash.slice(1))) showView(location.hash.slice(1));
