import {
  store, reloadStore, saveStore, hist, esc, shuffle, getParam, quizUrl,
  loadCertMeta, loadCertIndex, tagsOf, tagOf, qTags, newSession, saveSession, renderError
} from './common.js';

const $app = document.getElementById('app');
const $crumb = document.getElementById('crumb');
let currentCert = null;

function renderCert(cert) {
  const tags = tagsOf(cert);
  const p = store.prefs[cert.id] = Object.assign(
    { tags: [], exams: cert.exams.map(e => e.id), count: 0, shuffle: true, mode: 'practice', filter: 'all' },
    store.prefs[cert.id]
  );
  const allQ = cert.exams.flatMap(e => e.questions.map(q => ({ q, exam: e })));
  const tagCount = k => allQ.filter(x => qTags(x.q).includes(k)).length;

  function pool() {
    return allQ.filter(({ q, exam }) => {
      if (!p.exams.includes(exam.id)) return false;
      if (p.tags.length && !qTags(q).some(k => p.tags.includes(k))) return false;
      const h = hist(cert, q.id);
      if (p.filter === 'new' && h) return false;
      if (p.filter === 'wrong' && !(h && !h.c)) return false;
      if (p.filter === 'notmastered' && h && h.c) return false;
      return true;
    });
  }

  $app.innerHTML = `<h1>${esc(cert.title || cert.name)}</h1><p class="mute">${esc(cert.description)}</p>
  <h2>1. Chọn loại kiến thức <button class="link" id="tagAll">Chọn tất cả</button> · <button class="link" id="tagNone">Bỏ chọn (= tất cả)</button></h2>
  <div class="chips">${tags.map(t => `<span class="chip" data-k="${t.key}" style="--c:${t.color}">${esc(t.name)}<small>${tagCount(t.key)}</small></span>`).join('')}</div>
  <div id="tagdesc" class="tagdesc"></div>
  <h2>2. Chọn đề <button class="link" id="exAll">Chọn tất cả</button> · <button class="link" id="exNone">Bỏ chọn</button></h2>
  <div class="grid" id="exams"></div>
  <h2>3. Tuỳ chọn</h2>
  <div class="card"><div class="sel-opts">
    <label>Chế độ: <select id="mode"><option value="practice">Luyện tập (xem đáp án ngay)</option><option value="exam">Thi thử (chấm cuối bài, có giờ)</option></select></label>
    <label>Lọc: <select id="filter"><option value="all">Tất cả câu</option><option value="new">Chưa làm</option><option value="wrong">Làm sai lần gần nhất</option><option value="notmastered">Chưa làm hoặc sai</option></select></label>
    <label>Số câu: <input type="number" id="count" min="0" style="width:80px"> <span class="mute">(0 = tất cả)</span></label>
    <label><input type="checkbox" id="shuffle"> Xáo trộn thứ tự câu</label>
  </div><div class="row"><button class="pri" id="start"></button><span id="info" class="mute"></span><button id="reset" class="link" style="margin-left:auto">Xoá lịch sử chứng chỉ này</button></div></div>`;

  const $ = s => $app.querySelector(s);
  function sync() {
    $app.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', p.tags.includes(c.dataset.k)));
    const sel = p.tags.map(k => tagOf(cert, k)).filter(Boolean);
    $('#tagdesc').innerHTML = sel.length
      ? sel.map(t => `<div><b>${esc(t.name)}</b>: ${esc(t.description)}</div>`).join('')
      : '<div>Không chọn nhóm nào = ôn tất cả các nhóm.</div>';
    $('#exams').innerHTML = cert.exams.map(e => {
      const hs = e.questions.map(q => hist(cert, q.id)).filter(Boolean);
      const okc = hs.filter(h => h.c).length;
      const inTag = p.tags.length ? e.questions.filter(q => qTags(q).some(k => p.tags.includes(k))).length : e.questions.length;
      return `<div class="card exam"><label><input type="checkbox" data-e="${esc(e.id)}" ${p.exams.includes(e.id) ? 'checked' : ''}><div><b>${esc(e.name)}</b>
        <div class="mute" style="font-size:12.5px">${inTag}/${e.questions.length} câu thuộc nhóm đã chọn · làm ${hs.length}, đúng ${okc}</div>
        <div class="progress"><i style="width:${hs.length / e.questions.length * 100}%"></i></div></div></label></div>`;
    }).join('');
    $app.querySelectorAll('[data-e]').forEach(cb => cb.onchange = () => {
      p.exams = [...$app.querySelectorAll('[data-e]')].filter(x => x.checked).map(x => x.dataset.e);
      saveStore();
      sync();
    });
    $('#mode').value = p.mode;
    $('#filter').value = p.filter;
    $('#count').value = p.count;
    $('#shuffle').checked = p.shuffle;
    const n = pool().length;
    const use = p.count > 0 ? Math.min(p.count, n) : n;
    $('#start').textContent = `Bắt đầu (${use} câu)`;
    $('#start').disabled = !use;
    $('#info').textContent = n ? '' : 'Không có câu nào khớp bộ lọc.';
  }

  $app.querySelectorAll('.chip').forEach(c => c.onclick = () => {
    const k = c.dataset.k;
    p.tags = p.tags.includes(k) ? p.tags.filter(x => x !== k) : [...p.tags, k];
    saveStore();
    sync();
  });
  $('#tagAll').onclick = () => { p.tags = tags.map(t => t.key); saveStore(); sync(); };
  $('#tagNone').onclick = () => { p.tags = []; saveStore(); sync(); };
  $('#exAll').onclick = () => { p.exams = cert.exams.map(e => e.id); saveStore(); sync(); };
  $('#exNone').onclick = () => { p.exams = []; saveStore(); sync(); };
  $('#mode').onchange = e => { p.mode = e.target.value; saveStore(); };
  $('#filter').onchange = e => { p.filter = e.target.value; saveStore(); sync(); };
  $('#count').onchange = e => { p.count = Math.max(0, +e.target.value || 0); saveStore(); sync(); };
  $('#shuffle').onchange = e => { p.shuffle = e.target.checked; saveStore(); };
  $('#reset').onclick = () => {
    if (confirm('Xoá toàn bộ lịch sử làm bài của chứng chỉ này?')) {
      delete store.hist[cert.id];
      saveStore();
      sync();
    }
  };
  $('#start').onclick = () => {
    let items = pool().map(x => x.q);
    if (p.shuffle) items = shuffle(items);
    if (p.count > 0) items = items.slice(0, p.count);
    const session = newSession(cert.id, p.mode, items);
    if (!saveSession(session)) return alert('Không lưu được phiên làm bài vào trình duyệt.');
    location.href = quizUrl(cert.id, session.sid);
  };
  sync();
}

async function init() {
  const certId = getParam('cert');
  $app.innerHTML = '<div class="card">Đang tải đề…</div>';
  try {
    const cert = await loadCertMeta(certId);
    if (!cert) {
      renderError(
        $app,
        'Không tìm thấy chứng chỉ.',
        '<p class="mute">Chứng chỉ không tồn tại hoặc đường dẫn không hợp lệ.</p>',
        '<a class="btn pri" href="index.html">Về trang chủ</a>'
      );
      return;
    }
    document.title = cert.name + ' – Ôn thi chứng chỉ';
    $crumb.textContent = '› ' + cert.name;
    await loadCertIndex(cert);
    currentCert = cert;
    renderCert(cert);
  } catch (e) {
    renderError(
      $app,
      'Lỗi tải đề.',
      '<p>' + esc(e.message) + '</p>',
      '<a class="btn" href="index.html">Về trang chủ</a>'
    );
  }
}

window.addEventListener('pageshow', e => {
  if (e.persisted && currentCert && currentCert.exams) {
    reloadStore();
    renderCert(currentCert);
  }
});

init();
