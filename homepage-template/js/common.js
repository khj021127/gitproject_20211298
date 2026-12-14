// ===== 모든 페이지 공통: 헤더/푸터 그리기, 저장소, 작은 도우미 함수 =====
// 데이터는 전부 브라우저 localStorage 에 저장됨 (서버 없음).

// ✏️ 여기만 바꾸면 모든 페이지의 이름이 바뀜
const SITE = {
    name: '홍길동',
    since: 2026,
    // ✏️ 연락 버튼: 아이디만 적으면 됨 (빈칸이면 버튼이 "준비 중"으로 보임)
    email: '',        // 예: 'me@example.com'
    github: '',       // 예: 'myid'   → https://github.com/myid
    instagram: '',    // 예: 'my_id'  → https://instagram.com/my_id

    // ✏️ Vercel 주소 (생활 정보 페이지의 영화·관광지·버스용). 끝에 / 없이
    //    예: 'https://my-home.vercel.app'
    //    비워 두면: Vercel 에서 열 때는 자동으로 됨 / GitHub Pages·내 컴퓨터에서 열면 날씨만 나옴
    api: ''
};

const NAV = [
    ['index.html', '홈'],
    ['about.html', '소개'],
    ['myinfo.html', '내 정보'],
    ['diary.html', '일기'],
    ['books.html', '기록장'],
    ['todo.html', '할 일'],
    ['info.html', '생활 정보'],
    ['guestbook.html', '방명록']
];

// 저장소: 키 앞에 hp_ 를 붙여서 다른 사이트 데이터와 안 섞이게
const store = {
    get(key, fallback) {
        try {
            const v = JSON.parse(localStorage.getItem('hp_' + key));
            return v === null ? fallback : v;
        } catch (e) {
            return fallback;
        }
    },
    set(key, value) {
        localStorage.setItem('hp_' + key, JSON.stringify(value));
    }
};

// 내 정보 페이지에서 이름을 저장했으면 그 이름을 사이트 전체에 사용
(function () {
    const me = store.get('myinfo', {});
    if (me.name) SITE.name = me.name;
    ['email', 'github', 'instagram'].forEach(k => { if (me[k]) SITE[k] = me[k]; });
})();

// '@myid', 'github.com/myid', 'https://instagram.com/myid/' 처럼 적어도 아이디만 뽑기
function cleanId(v) {
    v = String(v || '').trim().replace(/\/+$/, '');
    v = v.split('/').pop().replace(/^@/, '').split('?')[0];
    return /^[A-Za-z0-9._-]{1,39}$/.test(v) ? v : '';
}

// 이메일 · GitHub · 인스타 버튼 (홈, 소개, 내 정보에서 사용)
function contactButtons() {
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(SITE.email || '') ? SITE.email : '';
    const gh = cleanId(SITE.github), ig = cleanId(SITE.instagram);
    const btn = (ok, href, label, newTab) => ok
        ? `<a class="btn small contact_btn" href="${esc(href)}"${newTab ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`
        : `<a class="btn ghost small contact_btn off" href="myinfo.html" title="내 정보에서 입력하면 연결돼요">${label} <span>준비 중</span></a>`;
    return `<div class="contact_row">
        ${btn(email, 'mailto:' + email, '📧 이메일', false)}
        ${btn(gh, 'https://github.com/' + gh, '🐙 GitHub', true)}
        ${btn(ig, 'https://www.instagram.com/' + ig + '/', '📷 Instagram', true)}
    </div>`;
}

// 사용자가 입력한 글을 화면에 넣을 때 HTML 로 해석되지 않게
function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function fmtDate(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

// 오늘 0시 기준으로 날짜 차이 계산 (D-day 용)
function daysUntil(dateStr) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr + 'T00:00:00');
    return Math.round((target - today) / 86400000);
}

function ddayLabel(n) {
    return n === 0 ? 'D-DAY' : n > 0 ? 'D-' + n : 'D+' + (-n);
}

function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) {
        el = document.createElement('div');
        el.className = 'toast';
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 1800);
}

// 헤더와 푸터를 모든 페이지에 똑같이 넣기
(function renderLayout() {
    const here = location.pathname.split('/').pop() || 'index.html';
    const links = NAV.map(([href, label]) =>
        `<a href="${href}"${href === here ? ' class="active"' : ''}>${label}</a>`).join('');

    document.body.insertAdjacentHTML('afterbegin', `
        <header class="site_header">
            <div class="header_inner">
                <a class="brand" href="index.html">${esc(SITE.name)}<span>의 작은 집</span></a>
                <nav class="site_nav">${links}</nav>
            </div>
        </header>`);
    document.body.insertAdjacentHTML('beforeend', `
        <footer class="site_footer">© ${SITE.since} ${esc(SITE.name)} · 이 사이트의 기록은 내 브라우저에만 저장돼요</footer>`);

    if (!document.title.includes(SITE.name)) document.title += ' | ' + SITE.name;
})();
