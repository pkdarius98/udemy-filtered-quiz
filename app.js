(() => {
let DATA = [];
const $app = document.getElementById('app');
const $crumb = document.getElementById('crumb');
const LS = 'udemy-quiz-v1';
const UNTAGGED = { key: '_none', name: 'Chưa phân loại', description: '', color: '#888' };

// ---------- storage: history[certId][questionId] = {c: lastCorrect, n: attempts, ok: correctCount}
let store = {};
try { store = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) {}
store.hist = store.hist || {}; store.runs = store.runs || {}; store.prefs = store.prefs || {};
const save = () => localStorage.setItem(LS, JSON.stringify(store));

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clean = h => String(h).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/ on\w+="[^"]*"/gi, '');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const L = i => String.fromCharCode(65 + i);
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

let view = { page: 'home' };
let Q = null; // active quiz session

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
function go(v) { view = v; render(); window.scrollTo(0, 0); }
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
  $crumb.textContent = '';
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
    Q = { cert: cert.id, mode: p.mode, items, i: 0, ans: items.map(() => []), checked: items.map(() => false), flag: items.map(() => false),
      start: Date.now(), limit: p.mode === 'exam' ? Math.round(items.length * 1.5) * 60 : 0, done: false };
    go({ page: 'quiz', cert: cert.id });
  };
  sync();
}

// ---------- quiz
let timer = null;
function isOk(i) { return same(Q.ans[i], Q.items[i].c); }
function renderQuiz(cert) {
  clearInterval(timer);
  const i = Q.i, q = Q.items[i], exam = Q.mode === 'exam';
  const locked = !exam && Q.checked[i];
  const multi = q.type === 'multi';
  const status = j => exam ? (Q.ans[j].length ? 'done' : '') : (Q.checked[j] ? (isOk(j) ? 'ok' : 'bad') : '');
  $app.innerHTML = `<div class="card">
    <div class="qbar"><span>Câu ${i + 1}/${Q.items.length} · ${esc(q.sec)}</span><span id="clock"></span></div>
    <div style="margin-bottom:8px">${badge(cert, q)}</div>
    <div class="qtext">${clean(q.q)}</div>
    <p class="mute" style="margin:10px 0 0">${multi ? `Chọn ${q.c.length} đáp án đúng.` : 'Chọn 1 đáp án.'}</p>
    <div id="answers">${q.a.map((a, k) => {
      const sel = Q.ans[i].includes(k); let cls = sel ? 'sel' : '';
      if (locked) cls = q.c.includes(k) ? 'ok' : (sel ? 'bad' : '');
      return `<div class="ans ${cls} ${locked ? 'locked' : ''}" data-k="${k}"><input type="${multi ? 'checkbox' : 'radio'}" ${sel ? 'checked' : ''} ${locked ? 'disabled' : ''}><b>${L(k)}.</b><div class="t">${clean(a)}</div></div>`;
    }).join('')}</div>
    ${locked ? `<div class="verdict ${isOk(i) ? 'ok' : 'bad'}">${isOk(i) ? '✔ Chính xác' : '✘ Chưa đúng — đáp án đúng: ' + q.c.slice().sort().map(L).join(', ')}</div><div class="exp">${clean(q.e)}</div>` : ''}
    <div class="nav">
      <button id="prev" ${i === 0 ? 'disabled' : ''}>‹ Trước</button>
      ${!exam && !locked ? '<button class="pri" id="check">Kiểm tra đáp án</button>' : ''}
      <button id="next" ${i === Q.items.length - 1 ? 'disabled' : ''}>Tiếp ›</button>
      <button id="flag">${Q.flag[i] ? '⚑ Bỏ đánh dấu' : '⚐ Đánh dấu xem lại'}</button>
      <span class="sp"></span><button id="finish">Nộp bài / Kết thúc</button>
    </div>
    <div class="map">${Q.items.map((_, j) => `<b class="${status(j)} ${j === i ? 'cur' : ''} ${Q.flag[j] ? 'flag' : ''}" data-j="${j}">${j + 1}</b>`).join('')}</div></div>`;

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
  $('#finish').onclick = () => {
    const un = Q.ans.filter(a => !a.length).length;
    if (confirm(un ? `Còn ${un} câu chưa trả lời. Kết thúc bài?` : 'Kết thúc và xem kết quả?')) finish(cert);
  };
  const clock = $('#clock');
  const tick = () => {
    const el = Math.floor((Date.now() - Q.start) / 1000);
    if (Q.limit) { const left = Q.limit - el; if (left <= 0) { clearInterval(timer); alert('Hết giờ!'); return finish(cert); } clock.textContent = '⏱ ' + fmt(left); }
    else clock.textContent = '⏱ ' + fmt(el);
  };
  tick(); timer = setInterval(tick, 1000);
}
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function finish(cert) {
  clearInterval(timer);
  Q.done = true; Q.elapsed = Math.floor((Date.now() - Q.start) / 1000);
  Q.items.forEach((q, i) => { if (Q.ans[i].length) record(cert, q.id, isOk(i)); else if (Q.mode === 'exam') record(cert, q.id, false); });
  go({ page: 'result', cert: cert.id });
}

// ---------- result
function renderResult(cert) {
  const total = Q.items.length, ok = Q.items.filter((_, i) => isOk(i)).length;
  const pct = Math.round(ok / total * 100);
  const byTag = {};
  Q.items.forEach((q, i) => qTags(q).forEach(k => { const b = byTag[k] = byTag[k] || { n: 0, ok: 0 }; b.n++; if (isOk(i)) b.ok++; }));
  const wrongIdx = Q.items.map((_, i) => i).filter(i => !isOk(i));
  $app.innerHTML = `<div class="card"><h1>Kết quả</h1><div class="score" style="color:${pct >= 72 ? 'var(--ok)' : 'var(--bad)'}">${pct}%</div>
    <div>${ok}/${total} câu đúng · thời gian ${fmt(Q.elapsed)}</div>
    <h2>Theo loại kiến thức</h2><table>${Object.entries(byTag).map(([k, b]) => { const t = tagOf(cert, k), r = Math.round(b.ok / b.n * 100);
      return `<tr><td style="width:45%"><span class="tagbadge" style="--c:${t.color}">${esc(t.name)}</span></td><td>${b.ok}/${b.n}</td><td><div class="bar"><i style="width:${r}%;background:${t.color}"></i></div></td><td>${r}%</td></tr>`; }).join('')}</table>
    <div class="nav"><button class="pri" id="retry" ${wrongIdx.length ? '' : 'disabled'}>Làm lại ${wrongIdx.length} câu sai</button><button id="back">Về trang chứng chỉ</button></div></div>
    <h2>Xem lại từng câu</h2>
    ${Q.items.map((q, i) => `<div class="card"><div class="qbar"><span>Câu ${i + 1}</span><b style="color:var(--${isOk(i) ? 'ok' : 'bad'})">${Q.ans[i].length ? (isOk(i) ? '✔ Đúng' : '✘ Sai') : '— Bỏ trống'}</b></div>
      <div style="margin-bottom:8px">${badge(cert, q)}</div><div class="qtext">${clean(q.q)}</div>
      ${q.a.map((a, k) => `<div class="ans locked ${q.c.includes(k) ? 'ok' : (Q.ans[i].includes(k) ? 'bad' : '')}"><b>${L(k)}.</b><div class="t">${clean(a)}</div>${Q.ans[i].includes(k) ? '<span class="mute">(bạn chọn)</span>' : ''}</div>`).join('')}
      <details style="margin-top:8px"><summary class="link">Giải thích</summary><div class="exp">${clean(q.e)}</div></details></div>`).join('')}`;
  $app.querySelector('#back').onclick = () => { Q = null; go({ page: 'cert', cert: cert.id }); };
  $app.querySelector('#retry').onclick = () => {
    const items = shuffle(wrongIdx.map(i => Q.items[i]));
    Q = { cert: cert.id, mode: 'practice', items, i: 0, ans: items.map(() => []), checked: items.map(() => false), flag: items.map(() => false), start: Date.now(), limit: 0, done: false };
    go({ page: 'quiz', cert: cert.id });
  };
}

init();
})();
