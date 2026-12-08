// Scalable Country -> Province/Region -> City Registry
// Every city is an independent pluggable unit so scaling to all of China or global markets
// only requires adding city definitions here.

export const CITIES = [
  // ==================== 北京 ====================
  {
    id: 'beijing',
    name: '北京',
    province: '北京',
    country: 'CN',
    zucheCityId: '1',
    ehiCityId: 5,
    center: { lat: 39.9087, lon: 116.3975 },
    ehiMaxStores: 14,
    hubs: [
      { id: 'bj-station', name: '北京站 / 国贸', lat: 39.9048, lon: 116.4307 },
      { id: 'bj-south', name: '北京南站', lat: 39.8650, lon: 116.3788 },
      { id: 'bj-west', name: '北京西站', lat: 39.8949, lon: 116.3212 },
      { id: 'pek', name: '首都国际机场', lat: 40.0799, lon: 116.6031 },
      { id: 'pkx', name: '大兴国际机场', lat: 39.5098, lon: 116.4105 },
      { id: 'zgc', name: '中关村 / 五道口', lat: 39.9840, lon: 116.3060 },
      { id: 'wangjing', name: '望京 / 酒仙桥', lat: 39.9980, lon: 116.4700 },
      { id: 'sanlitun', name: '三里屯 / 亮马桥', lat: 39.9370, lon: 116.4550 },
      { id: 'joycity', name: '朝阳大悦城 / 双桥', lat: 39.9240, lon: 116.5190 },
      { id: 'xizhimen', name: '西直门 / 金融街', lat: 39.9400, lon: 116.3550 },
      { id: 'shijingshan', name: '石景山 / 五棵松', lat: 39.9070, lon: 116.2220 },
      { id: 'yizhuang', name: '亦庄 / 荣京东街', lat: 39.7930, lon: 116.5060 },
      { id: 'tongzhou', name: '通州 / 城市副中心', lat: 39.9025, lon: 116.6564 },
      { id: 'changping', name: '回龙观 / 清河高铁', lat: 40.0680, lon: 116.3350 },
    ],
  },

  // ==================== 天津 ====================
  {
    id: 'tianjin',
    name: '天津',
    province: '天津',
    country: 'CN',
    zucheCityId: '2',
    ehiCityId: 79,
    center: { lat: 39.1256, lon: 117.1902 },
    ehiMaxStores: 6,
    hubs: [
      { id: 'tj-station', name: '天津站 / 意风区', lat: 39.1355, lon: 117.2098 },
      { id: 'tj-west', name: '天津西站', lat: 39.1583, lon: 117.1636 },
      { id: 'tj-south', name: '天津南站', lat: 39.0570, lon: 117.0642 },
      { id: 'tsn', name: '滨海国际机场', lat: 39.1244, lon: 117.3462 },
      { id: 'tj-binhai', name: '滨海新区 / 于家堡', lat: 39.0060, lon: 117.6695 },
      { id: 'tj-nankai', name: '南开 / 梅江', lat: 39.0830, lon: 117.1980 },
    ],
  },

  // ==================== 河北（11个地级市） ====================
  {
    id: 'shijiazhuang',
    name: '石家庄',
    province: '河北',
    country: 'CN',
    zucheCityId: '33',
    ehiCityId: 34,
    center: { lat: 38.0428, lon: 114.5149 },
    ehiMaxStores: 4,
    hubs: [
      { id: 'sjz-station', name: '石家庄站', lat: 38.0094, lon: 114.4847 },
      { id: 'sjz-center', name: '市中心 / 裕华', lat: 38.0428, lon: 114.5149 },
      { id: 'sjz-airport', name: '正定国际机场', lat: 38.2807, lon: 114.6973 },
    ],
  },
  {
    id: 'langfang',
    name: '廊坊',
    province: '河北',
    country: 'CN',
    zucheCityId: '38',
    ehiCityId: 114,
    center: { lat: 39.5380, lon: 116.6838 },
    ehiMaxStores: 2,
    hubs: [
      { id: 'lf-station', name: '廊坊高铁站', lat: 39.5094, lon: 116.7064 },
      { id: 'lf-yanjiao', name: '燕郊 / 三河', lat: 39.9610, lon: 116.8170 },
    ],
  },
  {
    id: 'baoding',
    name: '保定',
    province: '河北',
    country: 'CN',
    zucheCityId: '377',
    ehiCityId: 32,
    center: { lat: 38.8740, lon: 115.4646 },
    ehiMaxStores: 2,
    hubs: [
      { id: 'bd-east', name: '保定东站', lat: 38.8672, lon: 115.5818 },
      { id: 'bd-center', name: '保定站 / 市区', lat: 38.8647, lon: 115.4774 },
    ],
  },
  {
    id: 'tangshan',
    name: '唐山',
    province: '河北',
    country: 'CN',
    zucheCityId: '40',
    ehiCityId: 35,
    center: { lat: 39.6309, lon: 118.1802 },
    ehiMaxStores: 2,
    hubs: [
      { id: 'ts-station', name: '唐山站 / 市中心', lat: 39.6263, lon: 118.1211 },
    ],
  },
  {
    id: 'qinhuangdao',
    name: '秦皇岛',
    province: '河北',
    country: 'CN',
    zucheCityId: '400',
    ehiCityId: 233,
    center: { lat: 39.9354, lon: 119.6005 },
    ehiMaxStores: 2,
    hubs: [
      { id: 'qhd-station', name: '秦皇岛站', lat: 39.9628, lon: 119.5897 },
      { id: 'qhd-bdh', name: '北戴河站', lat: 39.8390, lon: 119.4422 },
    ],
  },
  {
    id: 'zhangjiakou',
    name: '张家口',
    province: '河北',
    country: 'CN',
    zucheCityId: '37',
    ehiCityId: 167,
    center: { lat: 40.7675, lon: 114.8863 },
    ehiMaxStores: 2,
    hubs: [
      { id: 'zjk-station', name: '张家口站', lat: 40.7634, lon: 114.8920 },
      { id: 'zjk-chongli', name: '崇礼 / 太子城', lat: 40.9160, lon: 115.4420 },
    ],
  },
  {
    id: 'chengde',
    name: '承德',
    province: '河北',
    country: 'CN',
    zucheCityId: '34',
    ehiCityId: 218,
    center: { lat: 40.9515, lon: 117.9634 },
    ehiMaxStores: 2,
    hubs: [
      { id: 'cd-south', name: '承德南站 / 市区', lat: 40.9165, lon: 117.9490 },
    ],
  },
  {
    id: 'cangzhou',
    name: '沧州',
    province: '河北',
    country: 'CN',
    zucheCityId: '627',
    ehiCityId: 138,
    center: { lat: 38.3045, lon: 116.8388 },
    ehiMaxStores: 1,
    hubs: [
      { id: 'cz-west', name: '沧州西站 / 市区', lat: 38.3133, lon: 116.7747 },
    ],
  },
  {
    id: 'handan',
    name: '邯郸',
    province: '河北',
    country: 'CN',
    zucheCityId: '35',
    ehiCityId: 109,
    center: { lat: 36.6256, lon: 114.5390 },
    ehiMaxStores: 1,
    hubs: [
      { id: 'hd-east', name: '邯郸东站 / 市区', lat: 36.6094, lon: 114.5582 },
    ],
  },
  {
    id: 'xingtai',
    name: '邢台',
    province: '河北',
    country: 'CN',
    zucheCityId: '43',
    ehiCityId: 176,
    center: { lat: 37.0706, lon: 114.5048 },
    ehiMaxStores: 1,
    hubs: [
      { id: 'xt-east', name: '邢台东站 / 市区', lat: 37.0684, lon: 114.5680 },
    ],
  },
  {
    id: 'hengshui',
    name: '衡水',
    province: '河北',
    country: 'CN',
    zucheCityId: '634',
    ehiCityId: 248,
    center: { lat: 37.7389, lon: 115.6702 },
    ehiMaxStores: 1,
    hubs: [
      { id: 'hs-north', name: '衡水北站 / 市区', lat: 37.7810, lon: 115.6670 },
    ],
  },
];

export const CITIES_BY_ID = new Map(CITIES.map((c) => [c.id, c]));

export const PROVINCE_ORDER = ['北京', '天津', '河北'];

export const QUICK_ANCHORS = [
  { id: 'bj-haidian', name: '北京 · 中关村 / 海淀', cityId: 'beijing', lat: 39.9840, lon: 116.3060 },
  { id: 'bj-guomao', name: '北京 · 国贸 CBD', cityId: 'beijing', lat: 39.9090, lon: 116.4610 },
  { id: 'bj-wangjing', name: '北京 · 望京 SOHO', cityId: 'beijing', lat: 39.9965, lon: 116.4807 },
  { id: 'bj-tiananmen', name: '北京 · 市中心', cityId: 'beijing', lat: 39.9087, lon: 116.3975 },
  { id: 'bj-south', name: '北京 · 北京南站', cityId: 'beijing', lat: 39.8650, lon: 116.3788 },
  { id: 'bj-pek', name: '北京 · 首都机场', cityId: 'beijing', lat: 40.0799, lon: 116.6031 },
  { id: 'bj-pkx', name: '北京 · 大兴机场', cityId: 'beijing', lat: 39.5098, lon: 116.4105 },
  { id: 'tj-station', name: '天津 · 天津站', cityId: 'tianjin', lat: 39.1355, lon: 117.2098 },
  { id: 'tj-binhai', name: '天津 · 滨海机场', cityId: 'tianjin', lat: 39.1244, lon: 117.3462 },
  { id: 'hb-sjz', name: '河北 · 石家庄站', cityId: 'shijiazhuang', lat: 38.0094, lon: 114.4847 },
  { id: 'hb-lf', name: '河北 · 廊坊高铁站', cityId: 'langfang', lat: 39.5094, lon: 116.7064 },
  { id: 'hb-bd', name: '河北 · 保定东站', cityId: 'baoding', lat: 38.8672, lon: 115.5818 },
  { id: 'hb-qhd', name: '河北 · 秦皇岛 / 北戴河', cityId: 'qinhuangdao', lat: 39.9354, lon: 119.6005 },
  { id: 'hb-zjk', name: '河北 · 张家口 / 崇礼', cityId: 'zhangjiakou', lat: 40.7675, lon: 114.8863 },
];

export function findNearestCity(lat, lon) {
  let best = CITIES[0];
  let bestScore = Infinity;
  for (const c of CITIES) {
    const d = (c.center.lat - lat) ** 2 + (c.center.lon - lon) ** 2;
    if (d < bestScore) {
      bestScore = d;
      best = c;
    }
  }
  return best;
}
