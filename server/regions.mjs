// Nationwide scalable region registry: Country -> MacroRegion -> Province -> City
// Backed by 471 verified official cities across all 31 provinces of China (server/china-cities.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW_CITIES = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'china-cities.json'), 'utf8')
);

// Custom curated multi-hub probes for Beijing (preserves full 14-hub metro precision)
const CUSTOM_HUBS = {
  beijing: [
    { id: 'bj-haidian', name: '中关村/海淀', lat: 39.984, lon: 116.316 },
    { id: 'bj-chaoyang', name: '国贸/CBD', lat: 39.9087, lon: 116.4586 },
    { id: 'bj-wangjing', name: '望京/酒仙桥', lat: 39.9968, lon: 116.4806 },
    { id: 'bj-xicheng', name: '西单/金融街', lat: 39.9139, lon: 116.366 },
    { id: 'bj-dongcheng', name: '东直门/三里屯', lat: 39.9415, lon: 116.4342 },
    { id: 'bj-fengtai', name: '丰台/北京南站', lat: 39.865, lon: 116.3788 },
    { id: 'bj-weststation', name: '北京西站/丽泽', lat: 39.8949, lon: 116.3212 },
    { id: 'bj-tongzhou', name: '通州副中心', lat: 39.9024, lon: 116.6564 },
    { id: 'bj-yizhuang', name: '亦庄开发区', lat: 39.7955, lon: 116.5082 },
    { id: 'bj-changping', name: '回龙观/昌平', lat: 40.0706, lon: 116.3346 },
    { id: 'bj-shunyi', name: '首都机场/顺义', lat: 40.0799, lon: 116.6031 },
    { id: 'bj-daxing', name: '大兴国际机场', lat: 39.5098, lon: 116.4105 },
  ],
};

export const MACRO_REGIONS = [
  { id: 'municipalities', name: '直辖市', provinces: ['北京', '上海', '天津', '重庆'] },
  { id: 'east', name: '华东', provinces: ['江苏', '浙江', '山东', '福建', '安徽', '江西'] },
  { id: 'south', name: '华南', provinces: ['广东', '海南', '广西'] },
  { id: 'southwest', name: '西南', provinces: ['四川', '云南', '贵州', '西藏'] },
  { id: 'north', name: '华北', provinces: ['河北', '山西', '内蒙古'] },
  { id: 'central', name: '华中', provinces: ['湖北', '湖南', '河南'] },
  { id: 'northwest', name: '西北', provinces: ['陕西', '新疆', '青海', '甘肃', '宁夏'] },
  { id: 'northeast', name: '东北', provinces: ['辽宁', '吉林', '黑龙江'] },
];

export const PROVINCE_ORDER = MACRO_REGIONS.flatMap((r) => r.provinces);

export const CITIES = RAW_CITIES.map((c) => ({
  ...c,
  hubs: CUSTOM_HUBS[c.id] || [],
  ehiMaxStores: c.id === 'beijing' ? 12 : c.tier === 1 ? 5 : 3,
}));

export const CITIES_BY_ID = new Map(CITIES.map((c) => [c.id, c]));
export const CITIES_BY_NAME = new Map(CITIES.map((c) => [c.name, c]));

const byProv = (provNames) =>
  CITIES.filter((c) => provNames.includes(c.province)).map((c) => c.id);

const byNames = (names) =>
  names.map((n) => CITIES_BY_NAME.get(n)?.id).filter(Boolean);

export const CORE_WARMUP_CITY_IDS = CITIES.filter((c) => c.tier <= 2).map((c) => c.id);

export const REGION_PRESETS = [
  {
    id: 'all',
    label: '全国',
    sub: `${CITIES.length} 城`,
    cityIds: CITIES.map((c) => c.id),
  },
  {
    id: 'hot',
    label: '热门 24 城',
    sub: '核心枢纽',
    cityIds: CITIES.filter((c) => c.tier === 1).map((c) => c.id),
  },
  {
    id: 'jingjinji',
    label: '京津冀',
    sub: '环京联动',
    cityIds: byProv(['北京', '天津', '河北']),
  },
  {
    id: 'yrd',
    label: '长三角',
    sub: '江浙沪',
    cityIds: byNames([
      '上海', '杭州', '南京', '苏州', '无锡', '宁波', '常州', '南通', '嘉兴', '温州', '绍兴', '扬州', '徐州', '合肥',
    ]),
  },
  {
    id: 'gba',
    label: '大湾区',
    sub: '广深珠佛',
    cityIds: byNames(['广州', '深圳', '珠海', '佛山', '东莞', '惠州', '中山', '江门', '肇庆']),
  },
  {
    id: 'chuanyu',
    label: '川渝',
    sub: '巴蜀自驾',
    cityIds: byProv(['四川', '重庆']),
  },
  {
    id: 'roadtrip',
    label: '自驾圣地',
    sub: '川滇青甘新琼',
    cityIds: byNames([
      '三亚', '海口', '丽江', '大理', '昆明', '西双版纳', '香格里拉', '拉萨', '林芝',
      '乌鲁木齐', '伊宁', '喀什', '阿勒泰', '西宁', '敦煌', '桂林', '青岛', '威海', '延吉', '长白山',
    ]),
  },
];

export const QUICK_ANCHORS = [
  { id: 'bj-haidian', cityId: 'beijing', name: '北京 · 中关村 / 海淀', lat: 39.984, lon: 116.316 },
  { id: 'bj-cbd', cityId: 'beijing', name: '北京 · 国贸 / CBD', lat: 39.9087, lon: 116.4586 },
  { id: 'bj-pek', cityId: 'beijing', name: '北京 · 首都机场', lat: 40.0799, lon: 116.6031 },
  { id: 'sh-hongqiao', cityId: 'shanghai', name: '上海 · 虹桥枢纽', lat: 31.1944, lon: 121.3208 },
  { id: 'sh-lujiazui', cityId: 'shanghai', name: '上海 · 陆家嘴', lat: 31.2397, lon: 121.4998 },
  { id: 'gz-tianhe', cityId: 'guangzhou', name: '广州 · 天河 / 珠江新城', lat: 23.1246, lon: 113.3212 },
  { id: 'sz-futian', cityId: 'shenzhen', name: '深圳 · 福田 / 深圳北', lat: 22.5431, lon: 114.0579 },
  { id: 'cd-chunxi', cityId: 'chengdu', name: '成都 · 春熙路 / 东站', lat: 30.6574, lon: 104.0815 },
  { id: 'hz-westlake', cityId: 'hangzhou', name: '杭州 · 西湖 / 东站', lat: 30.2741, lon: 120.1551 },
  { id: 'cq-jiefangbei', cityId: 'chongqing', name: '重庆 · 解放碑 / 江北机场', lat: 29.5572, lon: 106.577 },
  { id: 'xa-belltower', cityId: 'xian', name: '西安 · 钟楼 / 北站', lat: 34.2594, lon: 108.947 },
  { id: 'sy-phoenix', cityId: 'sanya', name: '三亚 · 凤凰机场 / 海棠湾', lat: 18.3029, lon: 109.4123 },
  { id: 'km-changshui', cityId: 'kunming', name: '昆明 · 长水机场 / 市区', lat: 25.0406, lon: 102.7123 },
  { id: 'ur-diwopu', cityId: 'wulumuqi', name: '乌鲁木齐 · 地窝堡机场', lat: 43.9071, lon: 87.4742 },
  { id: 'tj-station', cityId: 'tianjin', name: '天津 · 天津站', lat: 39.1353, lon: 117.21 },
];

export function matchCityByName(name) {
  if (!name) return null;
  const clean = String(name).replace(/市$/, '').trim();
  return (
    CITIES_BY_NAME.get(clean) ||
    CITIES.find((c) => clean.includes(c.name) || c.name.includes(clean)) ||
    null
  );
}

export function findNearestCity(lat, lon) {
  let best = CITIES_BY_ID.get('beijing') || CITIES[0];
  let bestD = Infinity;
  for (const c of CITIES) {
    const dLat = c.center.lat - lat;
    const dLon = c.center.lon - lon;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
