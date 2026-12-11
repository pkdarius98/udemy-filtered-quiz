import { store, reloadStore, esc, certUrl, loadCertList, renderError } from './common.js';

const $app = document.getElementById('app');
let DATA = null;

function renderHome() {
  if (!DATA.length) {
    $app.innerHTML = '<div class="card">Chưa có dữ liệu trong <code>certs.json</code>.</div>';
    return;
  }
  $app.innerHTML = '<h1>Chọn chứng chỉ</h1><p class="mute">Chọn một chứng chỉ để ôn theo đề hoặc theo loại kiến thức.</p><div class="grid">' +
    DATA.map(c => {
      const done = Object.keys(store.hist[c.id] || {}).length;
      return `<a class="card click" href="${esc(certUrl(c.id))}"><h2 style="margin-top:0">${esc(c.name)}</h2>
        <div class="mute">${esc(c.title)}</div><div style="margin-top:8px">${c.files.length} đề · ${c.tags.length} nhóm kiến thức</div>
        <div class="mute" style="font-size:12px;margin-top:6px">Đã làm ${done} câu</div></a>`;
    }).join('') + '</div>';
}

async function init() {
  $app.innerHTML = '<div class="card">Đang tải…</div>';
  try {
    DATA = await loadCertList();
    renderHome();
  } catch (e) {
    renderError(
      $app,
      'Không tải được dữ liệu.',
      '<p>' + esc(e.message) + '</p><p class="mute">Trang cần được phục vụ qua http(s) (vd GitHub Pages); mở trực tiếp bằng file:// sẽ bị trình duyệt chặn.</p>'
    );
  }
}

window.addEventListener('pageshow', e => {
  if (e.persisted && DATA) {
    reloadStore();
    renderHome();
  }
});

init();
