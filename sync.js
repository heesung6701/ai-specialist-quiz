// 퀴즈 진행(쿠키 qz:*)을 Supabase에 ID별로 동기화한다. publish_quiz.py가 사이트 루트에 복사한다.
// 서버: Edge Function tools/supabase/functions/progress (k=쿠키 키, v=쿠키 값, t=마지막 변경 ms). 키마다 t가 큰 쪽이 이긴다.
// ponytail: 인증 없음(사용자 요청). ID만 알면 누구나 읽고 쓴다.
(() => {
  // 헤더 없이 보낸다 (text/plain 단순 요청이라 CORS preflight 없음 → 탭 닫을 때 keepalive도 됨)
  const FN = 'https://ztxzzkoywxetnelyngik.supabase.co/functions/v1/progress';
  const root = new URL('.', document.currentScript.src).pathname;
  const ck = () => Object.fromEntries(document.cookie.split('; ').filter(c => c.startsWith('qz%3A'))
    .map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
  let uid = localStorage.getItem('qz-uid') || '', T = JSON.parse(localStorage.getItem('qz-t') || '{}'), snap = ck(), msg;
  const saveT = () => localStorage.setItem('qz-t', JSON.stringify(T));
  const say = t => { if (msg) msg.textContent = t; };

  function push(rows) {
    if (!uid || !rows.length) return Promise.resolve();
    return fetch(FN, {
      method: 'POST', keepalive: true,
      body: JSON.stringify({ uid, rows: rows.map(([k, v, t]) => ({ k, v, t })) })
    }).then(r => say(r.ok ? '저장됨' : '저장 실패 ' + r.status), () => say('저장 실패 (오프라인?)'));
  }

  // 이 기기에서 바뀐 쿠키를 찾아 올린다
  function tick() {
    const c = ck(), rows = [];
    for (const k in c) if (c[k] !== snap[k]) { T[k] = Date.now(); rows.push([k, c[k], T[k]]); }
    snap = c;
    if (rows.length) { saveT(); push(rows); }
  }

  // 서버 것을 받아 합친다. 서버가 더 새로우면 쿠키를 덮고 새로고침, 이 기기가 더 새로우면 올린다
  async function pull() {
    if (!uid) return;
    tick();
    say('불러오는 중…');
    let R;
    try {
      const r = await fetch(FN + '?uid=' + encodeURIComponent(uid));
      if (!r.ok) return say('불러오기 실패 ' + r.status);
      R = Object.fromEntries((await r.json()).map(x => [x.k, x]));
    } catch (e) { return say('불러오기 실패 (오프라인?)'); }
    const c = ck(), up = [];
    let changed = false;
    for (const k of new Set([...Object.keys(c), ...Object.keys(R)])) {
      const r = R[k], lt = T[k] || 0;
      if (r && r.t >= lt) {
        if (c[k] !== r.v) {
          document.cookie = k + '=' + r.v + ';path=' + root + ';max-age=31536000;SameSite=Lax';
          if (ck()[k] === r.v) changed = true;  // 실제로 써졌을 때만 (새로고침 반복 방지)
        }
        T[k] = r.t;
      } else if (k in c) { T[k] = lt || Date.now(); up.push([k, c[k], T[k]]); }
    }
    saveT();
    snap = ck();
    await push(up);
    if (changed) location.reload(); else say('동기화됨');
  }

  const box = document.getElementById('sync');
  if (box) {
    box.innerHTML = '<label>내 ID <input size="10" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="아이디 입력"></label>'
      + ' <button type="button">저장·불러오기</button> <small></small>';
    const inp = box.querySelector('input');
    msg = box.querySelector('small');
    inp.value = uid;
    say(uid ? '' : 'ID를 넣으면 다른 기기에서도 이어 풀 수 있다');
    box.querySelector('button').onclick = () => inp.onchange();
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    inp.onchange = () => {
      if (inp.value.trim() === uid && uid) return pull();
      uid = inp.value.trim();
      localStorage.setItem('qz-uid', uid);
      T = {};  // 다른 ID로 바꾸면 서버 쪽을 우선한다 (이 기기에만 있는 진행은 올라간다)
      saveT();
      uid ? pull() : say('');
    };
  }
  setInterval(tick, 1500);
  addEventListener('pagehide', tick);
  document.addEventListener('visibilitychange', () => document.hidden ? tick() : pull());
  pull();
})();
