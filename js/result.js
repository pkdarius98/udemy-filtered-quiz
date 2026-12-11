import {
  reloadStore, esc, clean, shuffle, L, fmt, getParam, certUrl, quizUrl,
  loadCertMeta, loadCert, tagOf, qTags, badge, isOk, newSession, saveSession,
  loadRawSession, hydrateSession, renderError
} from './common.js';
import { RESIZER, bindResizers, stopActiveResize } from './resizer.js';

const $app = document.getElementById('app');
const $crumb = document.getElementById('crumb');
let currentCert = null;
let Q = null;

function renderResult(cert) {
  stopActiveResize();
  document.body.classList.add('quiz-mode');
  $app.classList.add('wide');

  if (Q.ri == null) Q.ri = 0;
  if (!Q.resFilter) Q.resFilter = 'all';
  if (Q.resOpen == null) Q.resOpen = true;

  const prevBody = $app.querySelector('.q-body');
  const prevBodyScroll = (prevBody && +prevBody.dataset.qi === Q.ri) ? prevBody.scrollTop : 0;
  const prevMap = $app.querySelector('.map');
  const prevMapScroll = prevMap ? prevMap.scrollTop : 0;

  const total = Q.items.length;
  const ok = Q.items.filter((_, j) => isOk(Q, j)).length;
  const pct = Math.round(ok / total * 100);
  const byTag = {};
  Q.items.forEach((q, j) => qTags(q).forEach(k => {
    const b = byTag[k] = byTag[k] || { n: 0, ok: 0 };
    b.n++;
    if (isOk(Q, j)) b.ok++;
  }));

  const allIdx = Q.items.map((_, j) => j);
  const wrongIdx = allIdx.filter(j => !isOk(Q, j));
  const flagIdx = allIdx.filter(j => Q.flag[j]);
  let list = Q.resFilter === 'wrong' ? wrongIdx : (Q.resFilter === 'flag' ? flagIdx : allIdx);
  if (!list.length) {
    Q.resFilter = 'all';
    list = allIdx;
  }
  if (!list.includes(Q.ri)) Q.ri = list[0] || 0;

  const pos = list.indexOf(Q.ri);
  const i = Q.ri;
  const q = Q.items[i];
  const okQ = isOk(Q, i);
  const answeredQ = Q.ans[i].length > 0;
  const verdictText = answeredQ ? (okQ ? '✔ Chính xác' : '✘ Chưa đúng') : '— Bỏ trống';

  $app.innerHTML = `<section class="card res-bar">
    <div class="res-top">
      <div class="res-stat">
        <span class="res-score" style="color:${pct >= 72 ? 'var(--ok)' : 'var(--bad)'}">${pct}%</span>
        <div>
          <b>${pct >= 72 ? 'Đạt' : 'Chưa đạt'}</b>
          <div class="mute" style="font-size:13px">${ok}/${total} câu đúng · ⏱ ${fmt(Q.elapsed)}</div>
        </div>
      </div>
      <div class="res-actions">
        <button id="toggleStats" class="sm" type="button">${Q.resOpen ? '📊 Ẩn theo nhóm ▴' : '📊 Theo loại kiến thức ▾'}</button>
        <button class="pri sm" id="retry" type="button" ${wrongIdx.length ? '' : 'disabled'}>Làm lại ${wrongIdx.length} câu sai</button>
        <a class="btn sm" id="back" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a>
      </div>
    </div>
    ${Q.resOpen ? `<div class="res-tags">${Object.entries(byTag).map(([k, b]) => {
      const t = tagOf(cert, k);
      const r = Math.round(b.ok / b.n * 100);
      return `<div class="res-tag">
        <div class="res-tag-h"><span class="tagbadge" style="--c:${t.color}">${esc(t.name)}</span><span class="res-tag-v">${b.ok}/${b.n} (${r}%)</span></div>
        <div class="bar"><i style="width:${r}%;background:${t.color}"></i></div>
      </div>`;
    }).join('')}</div>` : ''}
  </section>
  <div class="quiz-layout">
    <aside class="card quiz-side">
      <div class="side-head"><span>Danh sách câu</span><span class="mute">${list.length}/${total}</span></div>
      <div class="map-filter">
        <button class="fbtn${Q.resFilter === 'all' ? ' on' : ''}" data-f="all" type="button">Tất cả (${total})</button>
        <button class="fbtn${Q.resFilter === 'wrong' ? ' on' : ''}" data-f="wrong" type="button" ${wrongIdx.length ? '' : 'disabled'}>Sai (${wrongIdx.length})</button>
        ${flagIdx.length ? `<button class="fbtn${Q.resFilter === 'flag' ? ' on' : ''}" data-f="flag" type="button">⚑ (${flagIdx.length})</button>` : ''}
      </div>
      <div class="map">${list.map(j => `<b class="${isOk(Q, j) ? 'ok' : 'bad'} ${j === i ? 'cur' : ''} ${Q.flag[j] ? 'flag' : ''}" data-j="${j}">${j + 1}</b>`).join('')}</div>
    </aside>
    ${RESIZER('left')}
    <div class="card quiz-main">
      <div class="qbar"><span>Câu ${i + 1}/${total}${q.sec ? ' · ' + esc(q.sec) : ''}</span><b class="verdict ${okQ ? 'ok' : 'bad'}" style="margin:0">${verdictText}</b></div>
      <div class="q-body" data-qi="${i}">
        <div style="margin-bottom:8px">${badge(cert, q)}</div>
        <div class="qtext">${clean(q.q)}</div>
        <div id="answers">${q.a.map((a, k) => `<div class="ans locked ${q.c.includes(k) ? 'ok' : (Q.ans[i].includes(k) ? 'bad' : '')}"><b>${L(k)}.</b><div class="t">${clean(a)}</div>${Q.ans[i].includes(k) ? '<span class="mute">(bạn chọn)</span>' : ''}</div>`).join('')}</div>
      </div>
      <div class="nav">
        <button id="prev" ${pos <= 0 ? 'disabled' : ''}>‹ Trước</button>
        <button id="next" ${pos >= list.length - 1 ? 'disabled' : ''}>Tiếp ›</button>
        <span class="sp"></span>
        <span class="mute" style="font-size:13px">${Q.resFilter === 'all' ? `Câu ${i + 1}/${total}` : `${pos + 1}/${list.length} (${Q.resFilter === 'wrong' ? 'câu sai' : 'đã đánh dấu'})`}</span>
      </div>
    </div>
    ${RESIZER('right')}
    <aside class="card quiz-exp">
      <div class="side-head"><span>Giải thích</span><span class="verdict ${okQ ? 'ok' : 'bad'}">${verdictText}</span></div>
      ${!okQ ? `<div class="verdict bad exp-ans">Đáp án đúng: ${q.c.slice().sort().map(L).join(', ')}</div>` : ''}
      <div class="exp-body">${q.e ? `<div class="exp">${clean(q.e)}</div>` : '<p class="mute exp-empty">Không có giải thích cho câu này.</p>'}</div>
    </aside>
  </div>`;

  const $ = s => $app.querySelector(s);
  $('#toggleStats').onclick = () => { Q.resOpen = !Q.resOpen; saveSession(Q); renderResult(cert); };
  $('#retry').onclick = () => {
    const items = shuffle(wrongIdx.map(j => Q.items[j]));
    const nextQ = newSession(cert.id, 'practice', items);
    if (!saveSession(nextQ)) return alert('Không lưu được phiên làm bài vào trình duyệt.');
    location.href = quizUrl(cert.id, nextQ.sid);
  };
  $('#prev').onclick = () => {
    if (pos > 0) {
      Q.ri = list[pos - 1];
      saveSession(Q);
      renderResult(cert);
    }
  };
  $('#next').onclick = () => {
    if (pos < list.length - 1) {
      Q.ri = list[pos + 1];
      saveSession(Q);
      renderResult(cert);
    }
  };
  $app.querySelectorAll('.map-filter .fbtn').forEach(btn => btn.onclick = () => {
    Q.resFilter = btn.dataset.f;
    saveSession(Q);
    renderResult(cert);
  });
  $app.querySelectorAll('.map b').forEach(b => b.onclick = () => {
    Q.ri = +b.dataset.j;
    saveSession(Q);
    renderResult(cert);
  });

  const qBody = $('.q-body');
  if (qBody && prevBodyScroll) qBody.scrollTop = prevBodyScroll;
  const mapEl = $('.map');
  if (mapEl && prevMapScroll) mapEl.scrollTop = prevMapScroll;
  const curBtn = $('.map b.cur');
  if (curBtn && curBtn.scrollIntoView) curBtn.scrollIntoView({ block: 'nearest' });

  bindResizers($('.quiz-layout'));
}

async function init() {
  const certId = getParam('cert');
  const sid = getParam('s');
  $app.innerHTML = '<div class="card">Đang tải kết quả…</div>';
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
    document.title = 'Kết quả – ' + cert.name + ' – Ôn thi chứng chỉ';
    $crumb.innerHTML = `› <a href="${esc(certUrl(cert.id))}">${esc(cert.name)}</a> › Kết quả`;

    const raw = loadRawSession(sid);
    if (!raw || raw.cert !== cert.id) {
      renderError(
        $app,
        'Không tìm thấy kết quả bài làm.',
        '<p class="mute">Kết quả không tồn tại hoặc đã bị xoá khỏi trình duyệt.</p>',
        `<a class="btn pri" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a><a class="btn" href="index.html">Trang chủ</a>`
      );
      return;
    }
    if (!raw.done) {
      renderError(
        $app,
        'Bài làm này chưa kết thúc.',
        '<p class="mute">Hãy hoàn thành và nộp bài để xem kết quả.</p>',
        `<a class="btn pri" href="${esc(quizUrl(cert.id, raw.sid))}">Tiếp tục làm bài</a><a class="btn" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a>`
      );
      return;
    }

    await loadCert(cert, raw.itemIds);
    Q = hydrateSession(raw, cert);
    if (!Q) {
      renderError(
        $app,
        'Không tìm thấy kết quả bài làm.',
        '<p class="mute">Kết quả không hợp lệ hoặc câu hỏi không còn tồn tại.</p>',
        `<a class="btn pri" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a><a class="btn" href="index.html">Trang chủ</a>`
      );
      return;
    }
    currentCert = cert;
    renderResult(cert);
  } catch (e) {
    renderError(
      $app,
      'Lỗi tải kết quả.',
      '<p>' + esc(e.message) + '</p>',
      '<a class="btn" href="index.html">Về trang chủ</a>'
    );
  }
}

window.addEventListener('pagehide', () => stopActiveResize());

window.addEventListener('pageshow', e => {
  if (!e.persisted || !currentCert) return;
  reloadStore();
  const raw = loadRawSession(getParam('s'));
  const next = raw && raw.cert === currentCert.id && raw.done ? hydrateSession(raw, currentCert) : null;
  if (!next) return;
  Q = next;
  renderResult(currentCert);
});

init();
