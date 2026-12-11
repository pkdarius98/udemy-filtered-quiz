import {
  reloadStore, saveStore, record, esc, clean, L, fmt, getParam, certUrl, resultUrl,
  loadCertMeta, loadCert, badge, isOk, elapsedSec, saveSession, loadRawSession, hydrateSession, renderError
} from './common.js';
import { RESIZER, bindResizers, stopActiveResize } from './resizer.js';

const $app = document.getElementById('app');
const $crumb = document.getElementById('crumb');
let currentCert = null;
let Q = null;
let timer = null;

document.querySelector('header.top').addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a) return;
  if (Q && !Q.done && !confirm('Thoát bài đang làm?')) e.preventDefault();
});

function pauseQuiz(cert) {
  if (!Q || Q.done || Q.paused) return;
  clearInterval(timer);
  timer = null;
  Q.paused = true;
  Q.pausedAt = Date.now();
  saveSession(Q);
  renderQuiz(cert);
}

function resumeQuiz(cert) {
  if (!Q || Q.done || !Q.paused) return;
  Q.pausedMs += Date.now() - Q.pausedAt;
  Q.paused = false;
  Q.pausedAt = 0;
  saveSession(Q);
  renderQuiz(cert);
}

function confirmFinish(cert) {
  const un = Q.ans.filter(a => !a.length).length;
  if (confirm(un ? `Còn ${un} câu chưa trả lời. Kết thúc bài?` : 'Kết thúc và xem kết quả?')) finish(cert);
}

function finish(cert) {
  if (!Q || Q.done) return;
  clearInterval(timer);
  timer = null;
  Q.elapsed = elapsedSec(Q);
  Q.paused = false;
  Q.pausedAt = 0;
  Q.done = true;
  Q.ri = 0;
  Q.resFilter = 'all';
  Q.resOpen = true;
  Q.items.forEach((q, i) => {
    if (Q.ans[i].length) record(cert, q.id, isOk(Q, i), false);
    else if (Q.mode === 'exam') record(cert, q.id, false, false);
  });
  saveStore();
  saveSession(Q);
  location.replace(resultUrl(cert.id, Q.sid));
}

function renderFinished(cert) {
  clearInterval(timer);
  timer = null;
  stopActiveResize();
  renderError(
    $app,
    'Bài làm này đã kết thúc.',
    '<p class="mute">Bạn có thể xem lại kết quả hoặc quay về trang chứng chỉ để bắt đầu bài mới.</p>',
    `<a class="btn pri" href="${esc(resultUrl(cert.id, Q.sid))}">Xem kết quả</a><a class="btn" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a>`
  );
}

function renderQuiz(cert, { scrollToExp = false } = {}) {
  clearInterval(timer);
  timer = null;
  stopActiveResize();
  document.body.classList.add('quiz-mode');
  $app.classList.add('wide');

  const prevBody = $app.querySelector('.q-body');
  const sameQuestion = prevBody && +prevBody.dataset.qi === Q.i;
  const prevBodyScroll = sameQuestion ? prevBody.scrollTop : 0;
  const prevWinScroll = sameQuestion ? window.scrollY : 0;
  const prevMap = $app.querySelector('.map');
  const prevMapScroll = prevMap ? prevMap.scrollTop : 0;
  const answered = Q.ans.filter(a => a.length).length;

  if (Q.paused) {
    const el = elapsedSec(Q);
    const timeText = Q.limit ? '⏱ Còn lại ' + fmt(Math.max(0, Q.limit - el)) : '⏱ ' + fmt(el);
    $app.innerHTML = `<div class="pause-screen" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div class="card pause-box">
        <div class="pause-icon" aria-hidden="true">⏸</div>
        <h2 id="pause-title">Đang tạm dừng</h2>
        <p class="mute">Nội dung câu hỏi đã được ẩn và đồng hồ đã dừng.</p>
        <div class="pause-meta">Câu ${Q.i + 1}/${Q.items.length} · Đã trả lời ${answered}/${Q.items.length} · ${timeText}</div>
        <div class="pause-actions">
          <button class="pri" id="resume" type="button">▶ Tiếp tục làm bài</button>
          <button id="finish" type="button">Nộp bài / Kết thúc</button>
        </div>
      </div>
    </div>`;
    $app.querySelector('#resume').onclick = () => resumeQuiz(cert);
    $app.querySelector('#finish').onclick = () => confirmFinish(cert);
    return;
  }

  const i = Q.i;
  const q = Q.items[i];
  const exam = Q.mode === 'exam';
  const locked = !exam && Q.checked[i];
  const multi = q.type === 'multi';
  const status = j => exam ? (Q.ans[j].length ? 'done' : '') : (Q.checked[j] ? (isOk(Q, j) ? 'ok' : 'bad') : '');
  const expPanel = exam ? '' : `<aside class="card quiz-exp">
    <div class="side-head"><span>Giải thích</span>${locked ? `<span class="verdict ${isOk(Q, i) ? 'ok' : 'bad'}">${isOk(Q, i) ? '✔ Chính xác' : '✘ Chưa đúng'}</span>` : ''}</div>
    ${locked
      ? `${!isOk(Q, i) ? `<div class="verdict bad exp-ans">Đáp án đúng: ${q.c.slice().sort().map(L).join(', ')}</div>` : ''}<div class="exp-body">${q.e ? `<div class="exp">${clean(q.e)}</div>` : '<p class="mute exp-empty">Không có giải thích cho câu này.</p>'}</div>`
      : '<p class="mute exp-empty">Chọn đáp án và bấm <b>Kiểm tra đáp án</b> để xem kết quả và giải thích.</p>'}
  </aside>`;

  $app.innerHTML = `<div class="quiz-layout${exam ? ' no-exp' : ''}">
    <aside class="card quiz-side">
      <div class="side-head"><span>Danh sách câu</span><span class="mute">${answered}/${Q.items.length}</span></div>
      <div class="map">${Q.items.map((_, j) => `<b class="${status(j)} ${j === i ? 'cur' : ''} ${Q.flag[j] ? 'flag' : ''}" data-j="${j}">${j + 1}</b>`).join('')}</div>
    </aside>
    ${RESIZER('left')}
    <div class="card quiz-main">
      <div class="qbar"><span>Câu ${i + 1}/${Q.items.length} · ${esc(q.sec)}</span><span class="qbar-r"><span id="clock"></span><button id="pause" class="sm" type="button">⏸ Tạm dừng</button></span></div>
      <div class="q-body" data-qi="${i}">
        <div style="margin-bottom:8px">${badge(cert, q)}</div>
        <div class="qtext">${clean(q.q)}</div>
        <p class="mute" style="margin:10px 0 0">${multi ? `Chọn ${q.c.length} đáp án đúng.` : 'Chọn 1 đáp án.'}</p>
        <div id="answers">${q.a.map((a, k) => {
          const sel = Q.ans[i].includes(k);
          let cls = sel ? 'sel' : '';
          if (locked) cls = q.c.includes(k) ? 'ok' : (sel ? 'bad' : '');
          return `<div class="ans ${cls} ${locked ? 'locked' : ''}" data-k="${k}"><input type="${multi ? 'checkbox' : 'radio'}" ${sel ? 'checked' : ''} ${locked ? 'disabled' : ''}><b>${L(k)}.</b><div class="t">${clean(a)}</div></div>`;
        }).join('')}</div>
      </div>
      <div class="nav">
        <button id="prev" ${i === 0 ? 'disabled' : ''}>‹ Trước</button>
        ${!exam && !locked ? '<button class="pri" id="check">Kiểm tra đáp án</button>' : ''}
        <button id="next" ${i === Q.items.length - 1 ? 'disabled' : ''}>Tiếp ›</button>
        <button id="flag">${Q.flag[i] ? '⚑ Bỏ đánh dấu' : '⚐ Đánh dấu xem lại'}</button>
        <span class="sp"></span><button id="finish">Nộp bài / Kết thúc</button>
      </div>
    </div>
    ${exam ? '' : RESIZER('right')}
    ${expPanel}
  </div>`;

  const $ = s => $app.querySelector(s);
  if (!locked) {
    $app.querySelectorAll('.ans').forEach(el => el.onclick = () => {
      const k = +el.dataset.k;
      const cur = Q.ans[i];
      if (multi) Q.ans[i] = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k];
      else Q.ans[i] = [k];
      saveSession(Q);
      renderQuiz(cert);
    });
  }
  $('#prev').onclick = () => { Q.i--; saveSession(Q); renderQuiz(cert); };
  $('#next').onclick = () => { Q.i++; saveSession(Q); renderQuiz(cert); };
  $('#flag').onclick = () => { Q.flag[i] = !Q.flag[i]; saveSession(Q); renderQuiz(cert); };
  const chk = $('#check');
  if (chk) {
    chk.onclick = () => {
      if (!Q.ans[i].length) return alert('Hãy chọn đáp án trước.');
      Q.checked[i] = true;
      saveSession(Q);
      renderQuiz(cert, { scrollToExp: true });
    };
  }
  $app.querySelectorAll('.map b').forEach(b => b.onclick = () => {
    Q.i = +b.dataset.j;
    saveSession(Q);
    renderQuiz(cert);
  });

  const qBody = $('.q-body');
  if (qBody && prevBodyScroll) qBody.scrollTop = prevBodyScroll;
  const mapEl = $('.map');
  if (mapEl && prevMapScroll) mapEl.scrollTop = prevMapScroll;
  const curBtn = $('.map b.cur');
  if (mapEl && curBtn) {
    const mr = mapEl.getBoundingClientRect();
    const br = curBtn.getBoundingClientRect();
    if (br.top < mr.top) mapEl.scrollTop -= mr.top - br.top;
    else if (br.bottom > mr.bottom) mapEl.scrollTop += br.bottom - mr.bottom;
  }
  if (sameQuestion && prevWinScroll) window.scrollTo(0, prevWinScroll);
  if (scrollToExp) {
    const expEl = $('.quiz-exp');
    if (expEl && document.documentElement.scrollHeight > window.innerHeight) {
      expEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  bindResizers($('.quiz-layout'));
  $('#pause').onclick = () => pauseQuiz(cert);
  $('#finish').onclick = () => confirmFinish(cert);

  const clock = $('#clock');
  const tick = () => {
    const el = elapsedSec(Q);
    if (Q.limit) {
      const left = Q.limit - el;
      if (left <= 0) {
        clearInterval(timer);
        timer = null;
        alert('Hết giờ!');
        return finish(cert);
      }
      clock.textContent = '⏱ ' + fmt(left);
    } else {
      clock.textContent = '⏱ ' + fmt(el);
    }
  };
  tick();
  if (!Q.done) timer = setInterval(tick, 1000);
}

async function init() {
  const certId = getParam('cert');
  const sid = getParam('s');
  $app.innerHTML = '<div class="card">Đang tải bài làm…</div>';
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
    document.title = 'Làm bài – ' + cert.name + ' – Ôn thi chứng chỉ';
    $crumb.innerHTML = `› <a href="${esc(certUrl(cert.id))}">${esc(cert.name)}</a>`;

    const raw = loadRawSession(sid);
    if (!raw || raw.cert !== cert.id) {
      renderError(
        $app,
        'Không tìm thấy phiên làm bài.',
        '<p class="mute">Phiên làm bài không tồn tại hoặc đã bị xoá khỏi trình duyệt.</p>',
        `<a class="btn pri" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a><a class="btn" href="index.html">Trang chủ</a>`
      );
      return;
    }

    await loadCert(cert, raw.itemIds);
    Q = hydrateSession(raw, cert);
    if (!Q) {
      renderError(
        $app,
        'Không tìm thấy phiên làm bài.',
        '<p class="mute">Phiên làm bài không hợp lệ hoặc câu hỏi không còn tồn tại.</p>',
        `<a class="btn pri" href="${esc(certUrl(cert.id))}">Về trang chứng chỉ</a><a class="btn" href="index.html">Trang chủ</a>`
      );
      return;
    }
    currentCert = cert;
    if (Q.done) renderFinished(cert);
    else renderQuiz(cert);
  } catch (e) {
    renderError(
      $app,
      'Lỗi tải bài làm.',
      '<p>' + esc(e.message) + '</p>',
      '<a class="btn" href="index.html">Về trang chủ</a>'
    );
  }
}

window.addEventListener('pagehide', () => {
  clearInterval(timer);
  timer = null;
  stopActiveResize();
  if (Q && !Q.done) saveSession(Q);
});

window.addEventListener('pageshow', e => {
  if (!e.persisted || !currentCert) return;
  reloadStore();
  const raw = loadRawSession(getParam('s'));
  const next = raw && raw.cert === currentCert.id ? hydrateSession(raw, currentCert) : null;
  if (!next) {
    Q = null;
    renderError(
      $app,
      'Không tìm thấy phiên làm bài.',
      '',
      `<a class="btn pri" href="${esc(certUrl(currentCert.id))}">Về trang chứng chỉ</a>`
    );
    return;
  }
  Q = next;
  if (Q.done) renderFinished(currentCert);
  else renderQuiz(currentCert);
});

init();
