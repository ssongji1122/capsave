// 시안의 일정은 캡처 목록의 기준일을 기준으로 표시합니다.
const REFERENCE_DATE = '2026-12-07';
const DAY_MS = 86400000;
const BASE_CAPTURE_COUNT = 8;
const captureCount = () => BASE_CAPTURE_COUNT + (window.getUploads?.().length || 0);
const daysUntil = date => date ? (Date.parse(date) - Date.parse(REFERENCE_DATE)) / DAY_MS : Infinity;
const dayLabel = date => {
  const days = daysUntil(date);
  return days === 0 ? 'D-day' : 'D' + (days > 0 ? '-' : '+') + String(Math.abs(days)).padStart(2, '0');
};

function refreshCounts() {
  const count = captureCount();
  document.querySelectorAll('[data-count]').forEach(el => {
    el.textContent = String(count + Number(el.dataset.count)).padStart(2, '0');
  });
  document.querySelectorAll('[data-count-bar]').forEach(el => { el.style.width = Math.min(count, 100) + '%'; });
}

async function clipboardWrite(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast(message);
  } catch {
    toast('클립보드에 담지 못했어요. 복사 권한을 확인해 주세요.');
  }
}
const shareGuide = () => clipboardWrite(new URL('16-shared-guide.html', location.href).href, '공유할 주소를 클립보드에 담았어요.');

function syncTabs(group) {
  group.querySelectorAll('[role="tab"]').forEach(tab => {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
  });
}
document.addEventListener('DOMContentLoaded', () => {
  refreshCounts();
  document.querySelectorAll('[data-day]').forEach(el => { el.textContent = dayLabel(el.dataset.day); });
  document.querySelectorAll('[role="tablist"]').forEach(group => {
    syncTabs(group);
    new MutationObserver(() => syncTabs(group)).observe(group, {subtree:true, attributes:true, attributeFilter:['aria-selected']});
    group.addEventListener('keydown', event => {
      const tabs = [...group.querySelectorAll('[role="tab"]:not([disabled])')];
      const index = tabs.indexOf(event.target);
      if (index < 0) return;
      const next = {ArrowRight:(index + 1) % tabs.length, ArrowDown:(index + 1) % tabs.length, ArrowUp:(index + tabs.length - 1) % tabs.length, ArrowLeft:(index + tabs.length - 1) % tabs.length, Home:0, End:tabs.length - 1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].focus();
      tabs[next].click();
    });
  });
});
window.addEventListener('uploads-changed', refreshCounts);
window.addEventListener('pageshow', refreshCounts);
window.addEventListener('storage', refreshCounts);
