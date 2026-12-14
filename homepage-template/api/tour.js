// ===== 관광정보 중계 (Vercel 서버 함수) =====
// 주소 예: https://내주소.vercel.app/api/tour?lDongRegnCd=41&contentTypeId=12&pageNo=1
// 키는 Vercel 환경변수 TOUR_API_KEY 에만 있고, 브라우저로는 절대 보내지 않음.
// (이 파일은 고칠 필요 없음)

const URL_BASE = 'https://apis.data.go.kr/B551011/KorService2/areaBasedList2';
const ALLOWED = ['lDongRegnCd', 'contentTypeId', 'pageNo', 'numOfRows', 'arrange'];   // 받아줄 항목만

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const key = (process.env.TOUR_API_KEY || '').trim();
    if (!key) return res.status(500).json({ error: 'Vercel 에 TOUR_API_KEY 가 없어요. 넣은 뒤 Redeploy 하세요.' });

    const input = new URL(req.url, 'http://x').searchParams;
    const qs = new URLSearchParams({ MobileOS: 'ETC', MobileApp: 'MyHome', _type: 'json', numOfRows: '12', pageNo: '1', arrange: 'Q' });
    ALLOWED.forEach(name => {
        const v = input.get(name);
        if (v && /^[A-Za-z0-9]{1,10}$/.test(v)) qs.set(name, v);
    });
    const serviceKey = key.includes('%') ? key : encodeURIComponent(key);   // 인코딩/디코딩 키 둘 다 OK

    try {
        const r = await fetch(URL_BASE + '?serviceKey=' + serviceKey + '&' + qs, { signal: AbortSignal.timeout(9000) });
        res.setHeader('Cache-Control', 's-maxage=600');   // 같은 요청은 10분 재사용 (하루 호출 수 아끼기)
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.status(r.status).send(await r.text());
    } catch (e) {
        res.status(502).json({ error: '관광정보 API 에 연결하지 못했어요.' });
    }
};
