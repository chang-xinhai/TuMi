// Car specs & Dongchedi (懂车帝) 3D 360° viewer link resolver with permanent local cache
import { loadSpecsCache, saveSpecsCache } from './store.mjs';

let specsCache = loadSpecsCache();

// Curated reference specs & Dongchedi series metadata for popular rental models
// (instant zero-latency specs; automatically enriched via Dongchedi public sug API & cached locally)
const BUILTIN_SPECS = {
  '小米yu7': { guidePrice: '25.35-32.99万', dimensions: '4999×1996×1600 mm', wheelbase: '3000 mm', drive: '后驱 / 双电机四驱', accel: '3.23s 破百', range: '760-835 km (CLTC)' },
  '小米su7': { guidePrice: '21.59-29.99万', dimensions: '4997×1963×1455 mm', wheelbase: '3000 mm', drive: '后驱 / 双电机四驱', accel: '2.78-5.28s 破百', range: '700-830 km (CLTC)' },
  '小米su7ultra': { guidePrice: '52.99万', dimensions: '5070×1970×1465 mm', wheelbase: '3000 mm', drive: '三电机四驱 1548马力', accel: '1.98s 破百', range: '630 km (CLTC)' },
  '坦克300': { guidePrice: '19.98-33.00万', dimensions: '4760×1930×1903 mm', wheelbase: '2750 mm', drive: '非承载式 · 分时四驱/三把锁', accel: '9.5s 破百', range: '2.0T / 227马力' },
  'jeep牧马人': { guidePrice: '49.99-57.99万', dimensions: '4882×1894×1838 mm', wheelbase: '3008 mm', drive: '非承载式 · 全时/分时四驱', accel: '2.0T 266马力', range: '硬派越野标杆' },
  '北京bj40': { guidePrice: '13.98-26.99万', dimensions: '4790×1940×1895 mm', wheelbase: '2760 mm', drive: '非承载式 · 四驱', accel: '2.0T 245马力', range: '硬派越野' },
  '宝马3系': { guidePrice: '31.99-39.99万', dimensions: '4838×1827×1454 mm', wheelbase: '2961 mm', drive: '前置后驱', accel: '6.3-7.9s 破百', range: '2.0T B48 涡轮增压' },
  '宝马5系': { guidePrice: '43.99-52.59万', dimensions: '5175×1900×1520 mm', wheelbase: '3105 mm', drive: '前置后驱', accel: '6.5-8.2s 破百', range: '2.0T + 48V 轻混' },
  '宝马x3': { guidePrice: '34.99-44.99万', dimensions: '4865×1920×1664 mm', wheelbase: '2975 mm', drive: 'xDrive 适时四驱', accel: '6.6-8.9s 破百', range: '2.0T 涡轮增压' },
  '奔驰c260l': { guidePrice: '33.48-38.06万', dimensions: '4882×1820×1461 mm', wheelbase: '2954 mm', drive: '前置后驱', accel: '7.8s 破百', range: '1.5T + 48V 轻混' },
  '奔驰e260l': { guidePrice: '44.72-59.98万', dimensions: '5092×1880×1493 mm', wheelbase: '3094 mm', drive: '前置后驱', accel: '7.7s 破百', range: '2.0T + 48V 轻混' },
  '奔驰glc': { guidePrice: '42.78-53.13万', dimensions: '4826×1890×1714 mm', wheelbase: '2977 mm', drive: '4MATIC 全时四驱', accel: '6.5-8.2s 破百', range: '2.0T + 48V 轻混' },
  '奥迪a5': { guidePrice: '37.98-49.88万', dimensions: '4705×1846×1359 mm', wheelbase: '2766 mm', drive: '软顶敞篷 · 前驱/quattro', accel: '6.0-7.5s 破百', range: '2.0T 涡轮增压' },
  '奥迪a7l': { guidePrice: '41.87-66.62万', dimensions: '5076×1908×1429 mm', wheelbase: '3026 mm', drive: '无框轿跑 · 前驱/quattro', accel: '5.6-7.5s 破百', range: '2.0T / 3.0T V6' },
  '奥迪q6': { guidePrice: '46.76-61.56万', dimensions: '5099×2014×1784 mm', wheelbase: '2980 mm', drive: 'quattro 智能四驱', accel: '7.6s 破百', range: '2.0T 6/7座大空间' },
  '特斯拉model3': { guidePrice: '23.19-33.59万', dimensions: '4720×1848×1442 mm', wheelbase: '2875 mm', drive: '后驱 / 双电机四驱', accel: '3.1-6.1s 破百', range: '606-713 km (CLTC)' },
  '特斯拉modely': { guidePrice: '24.99-35.49万', dimensions: '4797×1920×1624 mm', wheelbase: '2890 mm', drive: '后驱 / 双电机四驱', accel: '3.7-5.9s 破百', range: '593-719 km (CLTC)' },
  '问界m7': { guidePrice: '24.98-32.98万', dimensions: '5020×1945×1760 mm', wheelbase: '2820 mm', drive: '增程 · 后驱/四驱', accel: '4.8-7.8s 破百', range: '综合 1250-1300 km' },
  '问界m9': { guidePrice: '46.98-56.98万', dimensions: '5230×1999×1800 mm', wheelbase: '3110 mm', drive: '双电机四驱 · 空气悬架', accel: '4.3-4.9s 破百', range: '综合 1362-1402 km' },
  '理想l6': { guidePrice: '24.98-27.98万', dimensions: '4925×1960×1735 mm', wheelbase: '2920 mm', drive: '增程双电机四驱', accel: '5.4s 破百', range: '综合 1390 km' },
  '理想l7': { guidePrice: '30.18-35.98万', dimensions: '5050×1995×1750 mm', wheelbase: '3005 mm', drive: '增程四驱 · 魔毯空悬', accel: '5.3s 破百', range: '综合 1360-1421 km' },
  '理想l8': { guidePrice: '32.18-37.98万', dimensions: '5080×1995×1800 mm', wheelbase: '3005 mm', drive: '增程四驱 · 6座旗舰', accel: '5.3s 破百', range: '综合 1360-1415 km' },
  '腾势d9': { guidePrice: '33.98-46.98万', dimensions: '5250×1960×1920 mm', wheelbase: '3110 mm', drive: 'DM-i 混动 / 纯电', accel: '6.9-9.5s 破百', range: '综合 1050 km' },
  '腾势z9gt': { guidePrice: '33.48-41.48万', dimensions: '5180×1990×1500 mm', wheelbase: '3125 mm', drive: '易三方三电机 · 猎装GT', accel: '3.4-3.6s 破百', range: '综合 1100 km' },
  '极氪009': { guidePrice: '43.90-78.90万', dimensions: '5217×2024×1812 mm', wheelbase: '3205 mm', drive: '纯电四驱 · 双腔空悬', accel: '3.9-4.5s 破百', range: '702-900 km (CLTC)' },
  '别克gl8': { guidePrice: '23.29-47.39万', dimensions: '5219×1878×1807 mm', wheelbase: '3088 mm', drive: '前置前驱 · 商务标杆', accel: '2.0T + 48V / 插混', range: '7座大空间' },
  '岚图梦想家': { guidePrice: '32.99-44.99万', dimensions: '5315×1985×1820 mm', wheelbase: '3200 mm', drive: 'PHEV 四驱 · 空气悬架', accel: '5.9s 破百', range: '综合 1411 km' },
  '蔚来es8': { guidePrice: '49.80-59.80万', dimensions: '5099×1989×1750 mm', wheelbase: '3070 mm', drive: '双电机四驱 · 支持换电', accel: '4.1s 破百', range: '465-605 km (CLTC)' },
  '乐道l60': { guidePrice: '20.69-25.59万', dimensions: '4828×1930×1616 mm', wheelbase: '2950 mm', drive: '900V 高压 · 支持换电', accel: '4.6-5.5s 破百', range: '555-730 km (CLTC)' },
  '智己ls6': { guidePrice: '23.99-30.29万', dimensions: '4910×1988×1669 mm', wheelbase: '2960 mm', drive: '灵蜥数字底盘 · 后轮转向', accel: '3.48-6.4s 破百', range: '625-802 km (CLTC)' },
  '大众帕萨特': { guidePrice: '16.45-23.99万', dimensions: '4948×1836×1469 mm', wheelbase: '2871 mm', drive: '前置前驱', accel: '7.6-8.4s 破百', range: '1.4T / 2.0T 涡轮增压' },
  '大众朗逸': { guidePrice: '7.99-15.19万', dimensions: '4678×1806×1474 mm', wheelbase: '2688 mm', drive: '前置前驱', accel: '省油耐用代步', range: '1.5L / 1.5T' },
  '比亚迪秦plus': { guidePrice: '7.98-14.28万', dimensions: '4765×1837×1495 mm', wheelbase: '2718 mm', drive: 'DM-i 插混 / 纯电', accel: '7.3-7.9s 破百', range: '综合 1200+ km' },
  '奥迪a3l': { guidePrice: '16.59-20.99万', dimensions: '4606×1814×1432 mm', wheelbase: '2730 mm', drive: '前置前驱 · 豪华紧凑', accel: '8.6s 破百', range: '1.5T EVO2 涡轮' },
  '奥迪a4l': { guidePrice: '28.98-40.08万', dimensions: '4858×1847×1439 mm', wheelbase: '2908 mm', drive: '前置前驱 / quattro', accel: '6.0-8.3s 破百', range: '2.0T 涡轮增压' },
  '奥迪a6l': { guidePrice: '42.79-65.68万', dimensions: '5038×1886×1475 mm', wheelbase: '3024 mm', drive: '行政豪华 · quattro', accel: '5.6-8.3s 破百', range: '2.0T / 3.0T V6' },
  '奥迪q5l': { guidePrice: '34.98-48.88万', dimensions: '4770×1893×1667 mm', wheelbase: '2907 mm', drive: 'quattro 智能四驱', accel: '6.9-9.0s 破百', range: '2.0T 涡轮增压' },
  '凯迪拉克ct5': { guidePrice: '28.97-34.17万', dimensions: '4930×1883×1453 mm', wheelbase: '2947 mm', drive: '前置后驱 · MRC电磁悬架', accel: '7.3s 破百', range: '2.0T 237马力' },
  '沃尔沃xc60': { guidePrice: '39.69-45.89万', dimensions: '4708×1902×1660 mm', wheelbase: '2865 mm', drive: '全时四驱 · 北欧安全', accel: '7.1s 破百', range: '2.0T + 48V 轻混' },
  '福特野马': { guidePrice: '38.98-72.50万', dimensions: '4810×1916×1392 mm', wheelbase: '2720 mm', drive: '前置后驱 · 美式跑车', accel: '5.3s 破百', range: '2.3T / 5.0L V8' },
  '保时捷macan': { guidePrice: '57.80-85.80万', dimensions: '4726×1922×1621 mm', wheelbase: '2807 mm', drive: '全时四驱 · PDK双离合', accel: '4.5-6.4s 破百', range: '2.0T / 2.9T V6' },
  '极氪001': { guidePrice: '25.90-32.90万', dimensions: '4977×1999×1545 mm', wheelbase: '3005 mm', drive: '猎装轿跑 · 800V双腔空悬', accel: '3.3-5.9s 破百', range: '675-750 km (CLTC)' },
  '红旗h9': { guidePrice: '32.98-53.98万', dimensions: '5137×1904×1498 mm', wheelbase: '3060 mm', drive: '前置后驱 · 旗舰行政', accel: '6.4-7.8s 破百', range: '2.0T / 3.0T V6' },
  '丰田汉兰达': { guidePrice: '24.98-32.58万', dimensions: '4965×1930×1750 mm', wheelbase: '2850 mm', drive: '双擎混动 · 大7座SUV', accel: '综合油耗 5.8L', range: '自驾长途标杆' },
  '丰田赛那': { guidePrice: '29.98-41.08万', dimensions: '5165×1995×1765 mm', wheelbase: '3060 mm', drive: '2.5L 双擎混动', accel: '大7座旗舰MPV', range: '一箱油 1000+ km' },
  '北京bj40荣耀': { guidePrice: '13.98-15.58万', dimensions: '4630×1925×1871 mm', wheelbase: '2745 mm', drive: '非承载式 · 分时四驱', accel: '2.0T 224马力', range: '硬派方盒子越野' },
  '奔驰glb': { guidePrice: '31.19-36.79万', dimensions: '4638×1834×1692 mm', wheelbase: '2829 mm', drive: '5/7座豪华SUV', accel: '8.6-9.4s 破百', range: '1.3T / 2.0T' },
  '宝马x1': { guidePrice: '28.89-34.99万', dimensions: '4616×1845×1641 mm', wheelbase: '2802 mm', drive: '豪华大空间SUV', accel: '7.7-9.2s 破百', range: '1.5T / 2.0T' },
  '大众迈腾': { guidePrice: '17.49-24.69万', dimensions: '4990×1854×1487 mm', wheelbase: '2871 mm', drive: '德系稳重驾控', accel: '7.4-8.9s 破百', range: '1.5T / 2.0T' },
  '别克君越': { guidePrice: '17.99-23.99万', dimensions: '4996×1866×1472 mm', wheelbase: '2905 mm', drive: '越级行政轿车', accel: '7.2s 破百', range: '2.0T 237马力' },
  '领克03': { guidePrice: '12.78-16.68万', dimensions: '4684×1843×1460 mm', wheelbase: '2730 mm', drive: '运动操控轿车', accel: '6.9s 破百', range: '2.0T 254马力' },
};

export function lookupBuiltinSpec(normalizedKey, displayName) {
  const candidates = [
    String(normalizedKey || '').toLowerCase().trim(),
    String(displayName || '').toLowerCase().replace(/\s+/g, '').trim(),
  ].filter(Boolean);
  for (const k of candidates) {
    if (BUILTIN_SPECS[k]) return BUILTIN_SPECS[k];
  }
  for (const [bk, val] of Object.entries(BUILTIN_SPECS)) {
    if (candidates.some((c) => c.startsWith(bk) || bk.startsWith(c) && c.length >= 4)) {
      return val;
    }
  }
  return null;
}

async function queryDongchediSuggest(modelName) {
  try {
    const url =
      'https://www.dongchedi.com/motor/searchapi/search_sug_pc/?keyword=' +
      encodeURIComponent(modelName) +
      '&format=json';
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://www.dongchedi.com/',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const list = json?.data || json?.sug_list || [];
    for (const item of Array.isArray(list) ? list : []) {
      const sid = item?.series_id || item?.concern_id || item?.id;
      if (sid && Number(sid) > 0) {
        return {
          seriesId: String(sid),
          seriesName: item?.series_name || item?.name || modelName,
        };
      }
    }
  } catch {}
  return null;
}

export async function resolveCarSpecs(normalizedKey, displayName) {
  const key = String(normalizedKey || displayName || '').toLowerCase().trim();
  const cleanName = String(displayName || '').trim();
  const searchUrl = `https://www.dongchedi.com/search?keyword=${encodeURIComponent(cleanName)}`;

  if (specsCache[key]) {
    return specsCache[key];
  }

  const builtin = BUILTIN_SPECS[key] || null;
  const dcd = await queryDongchediSuggest(cleanName);

  const entry = {
    key,
    displayName: cleanName,
    seriesId: dcd?.seriesId || null,
    dongchediUrl: dcd?.seriesId
      ? `https://www.dongchedi.com/auto/series/${dcd.seriesId}`
      : searchUrl,
    dongchedi3DUrl: dcd?.seriesId
      ? `https://www.dongchedi.com/auto/series/${dcd.seriesId}/360`
      : searchUrl,
    dongchediSearchUrl: searchUrl,
    specs: builtin || null,
    cachedAt: new Date().toISOString(),
  };

  specsCache[key] = entry;
  saveSpecsCache(specsCache);
  return entry;
}
