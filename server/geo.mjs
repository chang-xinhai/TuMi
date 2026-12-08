// Reliable 3-tier geolocation & Chinese/global place search for TuMi
// Uses China-direct IP lookup (whois.pconline.com.cn) to avoid overseas proxy mis-location,
// plus Nominatim search with automatic WGS-84 -> GCJ-02 alignment.

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

function outOfChina(lat, lon) {
  return lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;
}
function transformLat(x, y) {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}
function transformLon(x, y) {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
}
export function wgs84ToGcj02(lat, lon) {
  if (outOfChina(lat, lon)) return [lat, lon];
  let dLat = transformLat(lon - 105.0, lat - 35.0);
  let dLon = transformLon(lon - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLon = (dLon * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return [lat + dLat, lon + dLon];
}

// Fast built-in GCJ-02 centers for Beijing / Tianjin / Hebei districts
const DISTRICT_COORDS = {
  '海淀区': { lat: 39.9593, lon: 116.2981 },
  '朝阳区': { lat: 39.9215, lon: 116.4431 },
  '东城区': { lat: 39.9284, lon: 116.4164 },
  '西城区': { lat: 39.9123, lon: 116.3659 },
  '丰台区': { lat: 39.8585, lon: 116.2870 },
  '石景山区': { lat: 39.9066, lon: 116.2229 },
  '通州区': { lat: 39.9099, lon: 116.6564 },
  '顺义区': { lat: 40.1301, lon: 116.6547 },
  '昌平区': { lat: 40.2207, lon: 116.2312 },
  '大兴区': { lat: 39.7269, lon: 116.3414 },
  '房山区': { lat: 39.7477, lon: 116.1433 },
  '门头沟区': { lat: 39.9404, lon: 116.1014 },
  '怀柔区': { lat: 40.3160, lon: 116.6317 },
  '平谷区': { lat: 40.1406, lon: 117.1213 },
  '密云区': { lat: 40.3762, lon: 116.8430 },
  '延庆区': { lat: 40.4567, lon: 115.9749 },
  '和平区': { lat: 39.1171, lon: 117.2146 },
  '河西区': { lat: 39.1096, lon: 117.2233 },
  '南开区': { lat: 39.1382, lon: 117.1507 },
  '河东区': { lat: 39.1283, lon: 117.2516 },
  '河北区': { lat: 39.1480, lon: 117.1969 },
  '红桥区': { lat: 39.1673, lon: 117.1515 },
  '滨海新区': { lat: 39.0033, lon: 117.7107 },
  '北京市': { lat: 39.9087, lon: 116.3975 },
  '天津市': { lat: 39.1256, lon: 117.1902 },
  '石家庄市': { lat: 38.0428, lon: 114.5149 },
  '廊坊市': { lat: 39.5380, lon: 116.6838 },
  '保定市': { lat: 38.8740, lon: 115.4646 },
  '唐山市': { lat: 39.6309, lon: 118.1802 },
  '秦皇岛市': { lat: 39.9354, lon: 119.6005 },
  '张家口市': { lat: 40.7675, lon: 114.8863 },
  '承德市': { lat: 40.9515, lon: 117.9634 },
  '沧州市': { lat: 38.3045, lon: 116.8388 },
  '邯郸市': { lat: 36.6256, lon: 114.5390 },
  '邢台市': { lat: 37.0706, lon: 114.5048 },
  '衡水市': { lat: 37.7389, lon: 115.6702 },
};

export async function searchPlaces(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const url =
      'https://nominatim.openstreetmap.org/search?format=json&limit=6&addressdetails=1&q=' +
      encodeURIComponent(q);
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TuMiCarApp/1.0 (local-personal-tool)',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const items = await res.json();
    return (Array.isArray(items) ? items : [])
      .map((item) => {
        const wLat = Number(item.lat);
        const wLon = Number(item.lon);
        if (!Number.isFinite(wLat) || !Number.isFinite(wLon)) return null;
        const [lat, lon] = wgs84ToGcj02(wLat, wLon);
        const parts = String(item.display_name || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          name: item.name || parts[0] || q,
          displayName: parts.slice(0, 3).join(' · '),
          lat,
          lon,
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function locateByIp() {
  // 1. Prefer China-direct IP lookup (pconline) so domestic users behind overseas proxies get their REAL city/district
  try {
    const res = await fetch('https://whois.pconline.com.cn/ipJson.jsp?json=true', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const buf = await res.arrayBuffer();
      const text = new TextDecoder('gbk').decode(buf).trim();
      const json = JSON.parse(text);
      const city = String(json.city || '').trim();
      const region = String(json.region || '').trim();
      const pro = String(json.pro || '').trim();

      if (city || region) {
        let coords = DISTRICT_COORDS[region] || DISTRICT_COORDS[city] || null;
        if (!coords) {
          const results = await searchPlaces(`${pro} ${city} ${region}`.trim());
          if (results[0]) coords = { lat: results[0].lat, lon: results[0].lon };
        }
        if (coords) {
          const cleanCity = city.replace(/市$/, '');
          const label = region ? `${cleanCity} · ${region}` : cleanCity || pro;
          return {
            ok: true,
            source: 'china-ip',
            lat: coords.lat,
            lon: coords.lon,
            city: cleanCity,
            district: region,
            label,
          };
        }
      }
    }
  } catch {}

  // 2. Fallback for global / non-China users
  try {
    const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const json = await res.json();
      if (json.success && Number.isFinite(json.latitude) && Number.isFinite(json.longitude)) {
        const [lat, lon] = wgs84ToGcj02(json.latitude, json.longitude);
        return {
          ok: true,
          source: 'global-ip',
          lat,
          lon,
          city: json.city || '',
          district: json.region || '',
          label: [json.city, json.region].filter(Boolean).join(' · ') || '当前网络位置',
        };
      }
    }
  } catch {}

  return { ok: false, error: '无法通过网络解析当前位置，请使用地址搜索或手动点选地图' };
}
