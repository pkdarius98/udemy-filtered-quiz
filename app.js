(() => {
let DATA = [];
const $app = document.getElementById('app');
const $crumb = document.getElementById('crumb');
const LS = 'udemy-quiz-v1';
const UNTAGGED = { key: '_none', name: 'Chưa phân loại', description: '', color: '#888' };

// ---------- storage: history[certId][questionId] = {c: lastCorrect, n: attempts, ok: correctCount}
let store = {};
try { store = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) {}
store.hist = store.hist || {}; store.runs = store.runs || {}; store.prefs = store.prefs || {}; store.cols = store.cols || {};
const save = () => localStorage.setItem(LS, JSON.stringify(store));

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clean = h => String(h).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/ on\w+="[^"]*"/gi, '');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const L = i => String.fromCharCode(65 + i);
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

let view = { page: 'home' };
let Q = null; // active quiz session
let timer = null;
let stopResize = null;

function certOf(id) { return DATA.find(c => c.id === id); }
function tagsOf(cert) {
  const hasNone = cert.exams.some(e => e.questions.some(q => !q.tags.length));
  return hasNone ? [...cert.tags, UNTAGGED] : cert.tags;
}
function tagOf(cert, key) { return tagsOf(cert).find(t => t.key === key) || UNTAGGED; }
function qTags(q) { return q.tags.length ? q.tags : ['_none']; }
function hist(cert, id) { return (store.hist[cert.id] || {})[id]; }
function record(cert, id, ok) {
  const h = store.hist[cert.id] = store.hist[cert.id] || {};
  const r = h[id] = h[id] || { n: 0, ok: 0, c: false };
  r.n++; if (ok) r.ok++; r.c = ok; save();
}
function badge(cert, q) {
  return qTags(q).map(k => { const t = tagOf(cert, k); return `<span class="tagbadge" style="--c:${t.color}">${esc(t.name)}</span>`; }).join('');
}

// ---------- routing
function go(v) { clearInterval(timer); timer = null; view = v; render(); window.scrollTo(0, 0); }
document.getElementById('home').onclick = e => { e.preventDefault(); if (Q && !Q.done && !confirm('Thoát bài đang làm?')) return; Q = null; go({ page: 'home' }); };

const LETTERS = 'abcdefghij';
const getJSON = async (url, optional) => {
  const r = await fetch(url);
  if (!r.ok) { if (optional) return null; throw new Error(url + ' → HTTP ' + r.status); }
  return r.json();
};
async function loadCert(cert) {
  if (cert.exams) return;
  const tagmap = (await getJSON(cert.id + '/tags.json', true)) || {};
  const keys = new Set(cert.tags.map(t => t.key));
  const names = cert.examNames || {};
  cert.exams = await Promise.all(cert.files.map(async f => {
    const data = await getJSON(cert.id + '/' + encodeURIComponent(f));
    const stem = f.replace(/\.[^.]+$/, '');
    return { id: stem, name: names[stem] || 'Đề ' + stem, questions: data.results.map(q => {
      let t = tagmap[String(q.id)] || []; if (typeof t === 'string') t = [t];
      return { id: q.id, type: q.assessment_type === 'multi-select' ? 'multi' : 'single', q: q.prompt.question, a: q.prompt.answers,
        c: q.correct_response.map(x => LETTERS.indexOf(x)), e: q.prompt.explanation || '', sec: q.section || '', tags: t.filter(k => keys.has(k)) };
    }) };
  }));
}
async function init() {
  $app.innerHTML = '<div class="card">Đang tải…</div>';
  try {
    const ids = await getJSON('certs.json');
    DATA = await Promise.all(ids.map(async id => {
      const c = await getJSON(id + '/config.json');
      return { id, name: c.name || id, title: c.title || '', description: c.description || '', tags: c.tags || [], files: c.files || [], examNames: c.exams || {}, exams: null };
    }));
    render();
  } catch (e) {
    $app.innerHTML = '<div class="card"><b>Không tải được dữ liệu.</b><p>' + esc(e.message) + '</p><p class="mute">Trang cần được phục vụ qua http(s) (vd GitHub Pages); mở trực tiếp bằng file:// sẽ bị trình duyệt chặn.</p></div>';
  }
}

async function render() {
  if (stopResize) stopResize();
  $crumb.textContent = '';
  const isFull = view.page === 'quiz' || view.page === 'result';
  $app.classList.toggle('wide', isFull);
  document.body.classList.toggle('quiz-mode', isFull);
  if (view.page === 'home') return renderHome();
  const cert = certOf(view.cert);
  $crumb.textContent = '› ' + cert.name;
  if (view.page === 'cert') {
    if (!cert.exams) { $app.innerHTML = '<div class="card">Đang tải đề…</div>'; try { await loadCert(cert); } catch (e) { $app.innerHTML = '<div class="card">Lỗi tải đề: ' + esc(e.message) + '</div>'; return; } }
    return renderCert(cert);
  }
  if (view.page === 'quiz') return renderQuiz(cert);
  if (view.page === 'result') return renderResult(cert);
}

// ---------- home
function renderHome() {
  if (!DATA.length) { $app.innerHTML = '<div class="card">Chưa có dữ liệu. Chạy <code>python build.py</code>.</div>'; return; }
  $app.innerHTML = '<h1>Chọn chứng chỉ</h1><p class="mute">Chọn một chứng chỉ để ôn theo đề hoặc theo loại kiến thức.</p><div class="grid">' +
    DATA.map(c => {
      const done = Object.keys(store.hist[c.id] || {}).length;
      return `<div class="card click" data-id="${esc(c.id)}"><h2 style="margin-top:0">${esc(c.name)}</h2>
        <div class="mute">${esc(c.title)}</div><div style="margin-top:8px">${c.files.length} đề · ${c.tags.length} nhóm kiến thức</div>
        <div class="mute" style="font-size:12px;margin-top:6px">Đã làm ${done} câu</div></div>`;
    }).join('') + '</div>';
  $app.querySelectorAll('.click').forEach(el => el.onclick = () => go({ page: 'cert', cert: el.dataset.id }));
}

// ---------- cert page (select exams + tags)
function renderCert(cert) {
  const tags = tagsOf(cert);
  const p = store.prefs[cert.id] = Object.assign({ tags: [], exams: cert.exams.map(e => e.id), count: 0, shuffle: true, mode: 'practice', filter: 'all' }, store.prefs[cert.id]);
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
    $('#tagdesc').innerHTML = sel.length ? sel.map(t => `<div><b>${esc(t.name)}</b>: ${esc(t.description)}</div>`).join('') : '<div>Không chọn nhóm nào = ôn tất cả các nhóm.</div>';
    $('#exams').innerHTML = cert.exams.map(e => {
      const hs = e.questions.map(q => hist(cert, q.id)).filter(Boolean);
      const okc = hs.filter(h => h.c).length;
      const inTag = p.tags.length ? e.questions.filter(q => qTags(q).some(k => p.tags.includes(k))).length : e.questions.length;
      return `<div class="card exam"><label><input type="checkbox" data-e="${esc(e.id)}" ${p.exams.includes(e.id) ? 'checked' : ''}><div><b>${esc(e.name)}</b>
        <div class="mute" style="font-size:12.5px">${inTag}/${e.questions.length} câu thuộc nhóm đã chọn · làm ${hs.length}, đúng ${okc}</div>
        <div class="progress"><i style="width:${hs.length / e.questions.length * 100}%"></i></div></div></label></div>`;
    }).join('');
    $app.querySelectorAll('[data-e]').forEach(cb => cb.onchange = () => { p.exams = [...$app.querySelectorAll('[data-e]')].filter(x => x.checked).map(x => x.dataset.e); save(); sync(); });
    $('#mode').value = p.mode; $('#filter').value = p.filter; $('#count').value = p.count; $('#shuffle').checked = p.shuffle;
    const n = pool().length, use = p.count > 0 ? Math.min(p.count, n) : n;
    $('#start').textContent = `Bắt đầu (${use} câu)`; $('#start').disabled = !use;
    $('#info').textContent = n ? '' : 'Không có câu nào khớp bộ lọc.';
  }
  $app.querySelectorAll('.chip').forEach(c => c.onclick = () => { const k = c.dataset.k; p.tags = p.tags.includes(k) ? p.tags.filter(x => x !== k) : [...p.tags, k]; save(); sync(); });
  $('#tagAll').onclick = () => { p.tags = tags.map(t => t.key); save(); sync(); };
  $('#tagNone').onclick = () => { p.tags = []; save(); sync(); };
  $('#exAll').onclick = () => { p.exams = cert.exams.map(e => e.id); save(); sync(); };
  $('#exNone').onclick = () => { p.exams = []; save(); sync(); };
  $('#mode').onchange = e => { p.mode = e.target.value; save(); };
  $('#filter').onchange = e => { p.filter = e.target.value; save(); sync(); };
  $('#count').onchange = e => { p.count = Math.max(0, +e.target.value || 0); save(); sync(); };
  $('#shuffle').onchange = e => { p.shuffle = e.target.checked; save(); };
  $('#reset').onclick = () => { if (confirm('Xoá toàn bộ lịch sử làm bài của chứng chỉ này?')) { delete store.hist[cert.id]; save(); sync(); } };
  $('#start').onclick = () => {
    let items = pool().map(x => x.q);
    if (p.shuffle) items = shuffle(items);
    if (p.count > 0) items = items.slice(0, p.count);
    Q = newSession(cert.id, p.mode, items);
    go({ page: 'quiz', cert: cert.id });
  };
  sync();
}

// ---------- column resizer
const COL_MIN = { side: 160, main: 360, exp: 240 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const RESIZER = side => `<div class="col-resizer" data-side="${side}" role="separator" aria-orientation="vertical" title="Kéo để đổi độ rộng (nhấp đúp để đặt lại)"></div>`;
function applyCols(layout) {
  if (!layout) return;
  const hasExp = !layout.classList.contains('no-exp');
  const totalW = layout.getBoundingClientRect ? layout.getBoundingClientRect().width : 0;
  const handles = hasExp ? 24 : 12;
  let side = Number.isFinite(store.cols.side) ? store.cols.side : null;
  let exp = hasExp && Number.isFinite(store.cols.exp) ? store.cols.exp : null;
  if (totalW > 0) {
    const avail = totalW - handles - COL_MIN.main;
    if (hasExp) {
      const defSide = side ?? 248;
      const defExp = exp ?? Math.round(totalW * 0.36);
      if (side != null) side = Math.round(clamp(side, COL_MIN.side, Math.max(COL_MIN.side, avail - (exp != null ? COL_MIN.exp : Math.min(defExp, Math.max(COL_MIN.exp, avail - COL_MIN.side))))));
      if (exp != null) {
        const usedSide = side ?? Math.min(defSide, Math.max(COL_MIN.side, avail - COL_MIN.exp));
        exp = Math.round(clamp(exp, COL_MIN.exp, Math.max(COL_MIN.exp, avail - usedSide)));
      }
      if (side != null && exp != null && side + exp > avail) {
        exp = Math.max(COL_MIN.exp, Math.round(avail - side));
        if (side + exp > avail) side = Math.max(COL_MIN.side, Math.round(avail - exp));
      }
    } else if (side != null) {
      side = Math.round(clamp(side, COL_MIN.side, Math.max(COL_MIN.side, avail)));
    }
  }
  if (side != null) layout.style.setProperty('--side-w', side + 'px'); else layout.style.removeProperty('--side-w');
  if (exp != null) layout.style.setProperty('--exp-w', exp + 'px'); else layout.style.removeProperty('--exp-w');
}
function bindResizers(layout) {
  if (!layout) return;
  applyCols(layout);
  layout.querySelectorAll('.col-resizer').forEach(bar => {
    const which = bar.dataset.side;
    bar.ondblclick = () => {
      if (which === 'left') delete store.cols.side; else delete store.cols.exp;
      save();
      applyCols(layout);
    };
    bar.onpointerdown = e => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      if (stopResize) stopResize();
      const hasExp = !layout.classList.contains('no-exp');
      const totalW = layout.getBoundingClientRect().width;
      const sideEl = layout.querySelector('.quiz-side');
      const expEl = layout.querySelector('.quiz-exp');
      const startX = e.clientX;
      const startSide = sideEl.getBoundingClientRect().width;
      const startExp = expEl ? expEl.getBoundingClientRect().width : 0;
      const handles = hasExp ? 24 : 12;
      bar.classList.add('dragging');
      document.body.classList.add('resizing');
      if (bar.setPointerCapture && e.pointerId != null) { try { bar.setPointerCapture(e.pointerId); } catch (_) {} }
      const onMove = ev => {
        const dx = ev.clientX - startX;
        if (which === 'left') {
          const maxSide = Math.max(COL_MIN.side, totalW - handles - COL_MIN.main - startExp);
          const next = Math.round(clamp(startSide + dx, COL_MIN.side, maxSide));
          store.cols.side = next;
          layout.style.setProperty('--side-w', next + 'px');
        } else {
          const maxExp = Math.max(COL_MIN.exp, totalW - handles - COL_MIN.main - startSide);
          const next = Math.round(clamp(startExp - dx, COL_MIN.exp, maxExp));
          store.cols.exp = next;
          layout.style.setProperty('--exp-w', next + 'px');
        }
      };
      const onUp = () => {
        stopResize = null;
        bar.classList.remove('dragging');
        document.body.classList.remove('resizing');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        save();
      };
      stopResize = onUp;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };
  });
}
if (window.addEventListener) window.addEventListener('resize', () => applyCols($app.querySelector('.quiz-layout')));

// ---------- quiz
function newSession(certId, mode, items) {
  return {
    cert: certId, mode, items, i: 0,
    ans: items.map(() => []),
    checked: items.map(() => false),
    flag: items.map(() => false),
    start: Date.now(),
    limit: mode === 'exam' ? Math.round(items.length * 1.5) * 60 : 0,
    paused: false, pausedAt: 0, pausedMs: 0,
    done: false
  };
}
function elapsedSec(q) {
  const now = q.paused ? q.pausedAt : Date.now();
  return Math.max(0, Math.floor((now - q.start - q.pausedMs) / 1000));
}
function pauseQuiz(cert) {
  if (!Q || Q.done || Q.paused) return;
  clearInterval(timer); timer = null;
  Q.paused = true;
  Q.pausedAt = Date.now();
  renderQuiz(cert);
}
function resumeQuiz(cert) {
  if (!Q || Q.done || !Q.paused) return;
  Q.pausedMs += Date.now() - Q.pausedAt;
  Q.paused = false;
  Q.pausedAt = 0;
  renderQuiz(cert);
}
function confirmFinish(cert) {
  const un = Q.ans.filter(a => !a.length).length;
  if (confirm(un ? `Còn ${un} câu chưa trả lời. Kết thúc bài?` : 'Kết thúc và xem kết quả?')) finish(cert);
}
function isOk(i) { return same(Q.ans[i], Q.items[i].c); }
function renderQuiz(cert) {
  clearInterval(timer); timer = null;
  if (stopResize) stopResize();
  const prevBody = $app.querySelector('.q-body');
  const prevBodyScroll = (prevBody && +prevBody.dataset.qi === Q.i) ? prevBody.scrollTop : 0;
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
  const i = Q.i, q = Q.items[i], exam = Q.mode === 'exam';
  const locked = !exam && Q.checked[i];
  const multi = q.type === 'multi';
  const status = j => exam ? (Q.ans[j].length ? 'done' : '') : (Q.checked[j] ? (isOk(j) ? 'ok' : 'bad') : '');
  const expPanel = exam ? '' : `<aside class="card quiz-exp">
    <div class="side-head"><span>Giải thích</span>${locked ? `<span class="verdict ${isOk(i) ? 'ok' : 'bad'}">${isOk(i) ? '✔ Chính xác' : '✘ Chưa đúng'}</span>` : ''}</div>
    ${locked
      ? `${!isOk(i) ? `<div class="verdict bad exp-ans">Đáp án đúng: ${q.c.slice().sort().map(L).join(', ')}</div>` : ''}<div class="exp-body">${q.e ? `<div class="exp">${clean(q.e)}</div>` : '<p class="mute exp-empty">Không có giải thích cho câu này.</p>'}</div>`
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
          const sel = Q.ans[i].includes(k); let cls = sel ? 'sel' : '';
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
  if (!locked) $app.querySelectorAll('.ans').forEach(el => el.onclick = () => {
    const k = +el.dataset.k, cur = Q.ans[i];
    if (multi) Q.ans[i] = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]; else Q.ans[i] = [k];
    renderQuiz(cert);
  });
  $('#prev').onclick = () => { Q.i--; renderQuiz(cert); };
  $('#next').onclick = () => { Q.i++; renderQuiz(cert); };
  $('#flag').onclick = () => { Q.flag[i] = !Q.flag[i]; renderQuiz(cert); };
  const chk = $('#check'); if (chk) chk.onclick = () => {
    if (!Q.ans[i].length) return alert('Hãy chọn đáp án trước.');
    Q.checked[i] = true; renderQuiz(cert);
  };
  $app.querySelectorAll('.map b').forEach(b => b.onclick = () => { Q.i = +b.dataset.j; renderQuiz(cert); });
  const qBody = $('.q-body');
  if (qBody && prevBodyScroll) qBody.scrollTop = prevBodyScroll;
  const mapEl = $('.map');
  if (mapEl && prevMapScroll) mapEl.scrollTop = prevMapScroll;
  const curBtn = $('.map b.cur');
  if (curBtn && curBtn.scrollIntoView) curBtn.scrollIntoView({ block: 'nearest' });
  bindResizers($('.quiz-layout'));
  $('#pause').onclick = () => pauseQuiz(cert);
  $('#finish').onclick = () => confirmFinish(cert);
  const clock = $('#clock');
  const tick = () => {
    const el = elapsedSec(Q);
    if (Q.limit) { const left = Q.limit - el; if (left <= 0) { clearInterval(timer); timer = null; alert('Hết giờ!'); return finish(cert); } clock.textContent = '⏱ ' + fmt(left); }
    else clock.textContent = '⏱ ' + fmt(el);
  };
  tick();
  if (!Q.done) timer = setInterval(tick, 1000);
}
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function finish(cert) {
  clearInterval(timer); timer = null;
  Q.done = true; Q.elapsed = elapsedSec(Q); Q.paused = false; Q.pausedAt = 0;
  Q.ri = 0; Q.resFilter = 'all'; Q.resOpen = true;
  Q.items.forEach((q, i) => { if (Q.ans[i].length) record(cert, q.id, isOk(i)); else if (Q.mode === 'exam') record(cert, q.id, false); });
  go({ page: 'result', cert: cert.id });
}

// ---------- result
function renderResult(cert) {
  if (stopResize) stopResize();
  if (Q.ri == null) Q.ri = 0;
  if (!Q.resFilter) Q.resFilter = 'all';
  if (Q.resOpen == null) Q.resOpen = true;
  const prevBody = $app.querySelector('.q-body');
  const prevBodyScroll = (prevBody && +prevBody.dataset.qi === Q.ri) ? prevBody.scrollTop : 0;
  const prevMap = $app.querySelector('.map');
  const prevMapScroll = prevMap ? prevMap.scrollTop : 0;

  const total = Q.items.length, ok = Q.items.filter((_, j) => isOk(j)).length;
  const pct = Math.round(ok / total * 100);
  const byTag = {};
  Q.items.forEach((q, j) => qTags(q).forEach(k => { const b = byTag[k] = byTag[k] || { n: 0, ok: 0 }; b.n++; if (isOk(j)) b.ok++; }));
  const allIdx = Q.items.map((_, j) => j);
  const wrongIdx = allIdx.filter(j => !isOk(j));
  const flagIdx = allIdx.filter(j => Q.flag[j]);
  let list = Q.resFilter === 'wrong' ? wrongIdx : (Q.resFilter === 'flag' ? flagIdx : allIdx);
  if (!list.length) { Q.resFilter = 'all'; list = allIdx; }
  if (!list.includes(Q.ri)) Q.ri = list[0] || 0;
  const pos = list.indexOf(Q.ri);
  const i = Q.ri, q = Q.items[i], okQ = isOk(i), answeredQ = Q.ans[i].length > 0;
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
        <button id="back" class="sm" type="button">Về trang chứng chỉ</button>
      </div>
    </div>
    ${Q.resOpen ? `<div class="res-tags">${Object.entries(byTag).map(([k, b]) => {
      const t = tagOf(cert, k), r = Math.round(b.ok / b.n * 100);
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
      <div class="map">${list.map(j => `<b class="${isOk(j) ? 'ok' : 'bad'} ${j === i ? 'cur' : ''} ${Q.flag[j] ? 'flag' : ''}" data-j="${j}">${j + 1}</b>`).join('')}</div>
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
  $('#toggleStats').onclick = () => { Q.resOpen = !Q.resOpen; renderResult(cert); };
  $('#back').onclick = () => { Q = null; go({ page: 'cert', cert: cert.id }); };
  $('#retry').onclick = () => {
    const items = shuffle(wrongIdx.map(j => Q.items[j]));
    Q = newSession(cert.id, 'practice', items);
    go({ page: 'quiz', cert: cert.id });
  };
  $('#prev').onclick = () => { if (pos > 0) { Q.ri = list[pos - 1]; renderResult(cert); } };
  $('#next').onclick = () => { if (pos < list.length - 1) { Q.ri = list[pos + 1]; renderResult(cert); } };
  $app.querySelectorAll('.map-filter .fbtn').forEach(btn => btn.onclick = () => { Q.resFilter = btn.dataset.f; renderResult(cert); });
  $app.querySelectorAll('.map b').forEach(b => b.onclick = () => { Q.ri = +b.dataset.j; renderResult(cert); });
  const qBody = $('.q-body');
  if (qBody && prevBodyScroll) qBody.scrollTop = prevBodyScroll;
  const mapEl = $('.map');
  if (mapEl && prevMapScroll) mapEl.scrollTop = prevMapScroll;
  const curBtn = $('.map b.cur');
  if (curBtn && curBtn.scrollIntoView) curBtn.scrollIntoView({ block: 'nearest' });
  bindResizers($('.quiz-layout'));
}

init();
})();
