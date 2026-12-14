// ===== 경기도 버스 중계 (Vercel 서버 함수) =====
// 정류장 찾기:  https://내주소.vercel.app/api/bus?op=stations&keyword=수원역
// 도착 정보:    https://내주소.vercel.app/api/bus?op=arrivals&stationId=200000311
// 키는 Vercel 환경변수 BUS_API_KEY 에만 있음. (이 파일은 고칠 필요 없음)

const BASE = 'https://apis.data.go.kr/6410000';
const OPS = {
    stations: { path: '/busstationservice/v2/getBusStationListv2', param: 'keyword', check: /^.{1,30}$/ },
    arrivals: { path: '/busarrivalservice/v2/getBusArrivalListv2', param: 'stationId', check: /^\d{6,12}$/ }
};

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const key = (process.env.BUS_API_KEY || '').trim();
    if (!key) return res.status(500).json({ error: 'Vercel 에 BUS_API_KEY 가 없어요. 넣은 뒤 Redeploy 하세요.' });

    const input = new URL(req.url, 'http://x').searchParams;
    const op = OPS[input.get('op')];
    if (!op) return res.status(400).json({ error: 'op 는 stations 또는 arrivals 만 돼요.' });
    const value = (input.get(op.param) || '').trim();
    if (!op.check.test(value)) return res.status(400).json({ error: op.param + ' 값을 확인해 주세요.' });

    const serviceKey = key.includes('%') ? key : encodeURIComponent(key);
    const qs = new URLSearchParams({ format: 'json', [op.param]: value });

    try {
        const r = await fetch(BASE + op.path + '?serviceKey=' + serviceKey + '&' + qs, { signal: AbortSignal.timeout(9000) });
        // 도착 정보는 계속 바뀌니까 짧게(20초), 정류장 목록은 길게(1일) 재사용
        res.setHeader('Cache-Control', input.get('op') === 'arrivals' ? 's-maxage=20' : 's-maxage=86400');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.status(r.status).send(await r.text());
    } catch (e) {
        res.status(502).json({ error: '버스 API 에 연결하지 못했어요.' });
    }
};
