// ===== 영화정보 중계 (Vercel 서버 함수) — 영화진흥위원회(KOBIS) 일별 박스오피스 =====
// 주소 예: https://내주소.vercel.app/api/movie?date=20261210   (date 없으면 어제)
// 키는 Vercel 환경변수 MOVIE_API_KEY 에만 있음. (이 파일은 고칠 필요 없음)

const URL_BASE = 'https://www.kobis.or.kr/kobisopenapi/webservice/rest/boxoffice/searchDailyBoxOfficeList.json';

function yesterdayKST() {
    const d = new Date(Date.now() + 9 * 3600000 - 86400000);   // 한국 시간 기준 어제
    return d.toISOString().slice(0, 10).replace(/-/g, '');
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const key = (process.env.MOVIE_API_KEY || '').trim();
    if (!key) return res.status(500).json({ error: 'Vercel 에 MOVIE_API_KEY 가 없어요. 넣은 뒤 Redeploy 하세요.' });

    const date = new URL(req.url, 'http://x').searchParams.get('date');
    const targetDt = /^\d{8}$/.test(date || '') ? date : yesterdayKST();

    try {
        const r = await fetch(URL_BASE + '?key=' + encodeURIComponent(key) + '&targetDt=' + targetDt, { signal: AbortSignal.timeout(9000) });
        res.setHeader('Cache-Control', 's-maxage=3600');   // 하루 한 번 바뀌는 정보라 1시간 재사용
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.status(r.status).send(await r.text());
    } catch (e) {
        res.status(502).json({ error: '영화 API 에 연결하지 못했어요.' });
    }
};
