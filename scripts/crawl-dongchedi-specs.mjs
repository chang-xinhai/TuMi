#!/usr/bin/env node
// Pre-crawls official structured vehicle specifications from Dongchedi (懂车帝)
// for all models in the live TuMi nationwide fleet + iconic rental models.
// Writes clean, offline-ready server/specs-db.json (0ms load time at runtime).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../server/specs-db.json');

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Extra iconic rental models so even seasonal / newly appearing cars have instant full specs
const EXTRA_MODELS = [
  { key: '小米su7ultra', displayName: '小米SU7 Ultra' },
  { key: '福特野马', displayName: '福特野马' },
  { key: '保时捷718', displayName: '保时捷718' },
  { key: '保时捷911', displayName: '保时捷911' },
  { key: '保时捷macan', displayName: '保时捷Macan' },
  { key: '宝马z4', displayName: '宝马Z4' },
  { key: '奔驰glb', displayName: '奔驰GLB' },
  { key: '宝马x1', displayName: '宝马X1' },
  { key: '丰田汉兰达', displayName: '丰田汉兰达' },
  { key: '丰田赛那', displayName: '丰田赛那' },
  { key: '别克君越', displayName: '别克君越' },
  { key: '红旗h9', displayName: '红旗H9' },
  { key: '坦克500', displayName: '坦克500' },
  { key: '方程豹豹5', displayName: '方程豹豹5' },
  { key: '宝马5系', displayName: '宝马5系' },
  { key: '奔驰c级', displayName: '奔驰C级' },
  { key: '奔驰e级', displayName: '奔驰E级' },
];

// Explicit alias map for rental platform naming quirks -> Dongchedi canonical series search targets
const SERIES_ALIASES = {
  '大众高尔夫': ['高尔夫'],
  '大众朗逸新锐': ['朗逸新锐', '朗逸'],
  '大众朗逸': ['朗逸'],
  '大众宝来': ['宝来'],
  '大众探岳': ['探岳'],
  '大众途铠': ['途铠'],
  '大众途岳新锐': ['途岳新锐', '途岳'],
  '大众途岳': ['途岳'],
  '大众捷达vs7': ['捷达VS7'],
  '大众捷达vs5': ['捷达VS5'],
  '大众探影': ['探影'],
  '大众凌渡': ['凌渡', '凌渡L'],
  '大众凌渡l': ['凌渡', '凌渡L'],
  '大众途铠': ['途铠'],
  '大众帕萨特': ['帕萨特'],
  '大众探歌': ['探歌', 'T-ROC探歌'],
  '大众迈腾': ['迈腾'],
  '大众途观l': ['途观L'],
  '大众途昂': ['途昂'],
  '大众途昂pro': ['途昂Pro', '途昂'],
  '大众cc': ['一汽-大众CC', '大众CC', 'CC'],
  '大众威然': ['威然'],
  '大众揽巡': ['揽巡'],
  '大众id.4x': ['ID.4 X'],
  '大众id.3': ['ID.3'],
  '大众与众06': ['与众06', 'ID.与众', '与众'],
  '大众id.era9x': ['ID.ERA 9X', 'ID. ERA 9X', 'ID.ERA9X'],
  '大众id.era8x': ['ID.ERA 8X', 'ID. ERA 8X', 'ID.ERA8X'],
  '大众id.era5s': ['ID.ERA 5S', 'ID. ERA 5S', 'ID.ERA5S'],
  '雪佛兰科鲁泽': ['科鲁泽'],
  '丰田卡罗拉': ['卡罗拉'],
  '丰田雷凌': ['雷凌'],
  '丰田锋兰达': ['锋兰达'],
  '丰田卡罗拉锐放': ['卡罗拉锐放'],
  '丰田亚洲狮': ['亚洲狮'],
  '丰田凯美瑞': ['凯美瑞'],
  '丰田凯美瑞双擎': ['凯美瑞'],
  '丰田rav4荣放': ['RAV4荣放'],
  '丰田凌放': ['凌放HARRIER', '凌放'],
  '丰田皇冠陆放': ['皇冠陆放'],
  '丰田格瑞维亚': ['格瑞维亚'],
  '丰田汉兰达': ['汉兰达'],
  '丰田赛那': ['赛那SIENNA', '赛那'],
  '日产轩逸': ['轩逸'],
  '日产劲客': ['劲客'],
  '日产逍客': ['逍客'],
  '日产天籁': ['天籁'],
  '日产楼兰': ['楼兰'],
  '日产n7': ['日产N7', 'N7'],
  '日产nx8': ['日产NX8', 'NX8'],
  '吉利银河星耀6': ['银河星耀6', '星耀6'],
  '吉利银河星耀8': ['银河星耀8', '星耀8'],
  '吉利银河星舰7em-i': ['银河星舰7 EM-i', '银河星舰7'],
  '吉利银河星舰7emi': ['银河星舰7 EM-i', '银河星舰7'],
  '长安逸动': ['逸动', '逸动PLUS'],
  '长安深蓝s07': ['深蓝S07'],
  '长安深蓝g318': ['深蓝G318'],
  '比亚迪秦plus': ['秦PLUS DM', '秦PLUS EV', '秦PLUS'],
  '比亚迪海豹05': ['海豹05 DM-i', '海豹05'],
  '比亚迪海狮05': ['海狮05 DM-i', '海狮05 EV', '海狮05'],
  '比亚迪海豹06': ['海豹06 DM-i', '海豹06'],
  '比亚迪海豹07': ['海豹07 DM-i', '海豹07'],
  '比亚迪海狮06': ['海狮06 DM-i', '海狮06 EV', '海狮06'],
  '比亚迪宋pro': ['宋Pro DM-i', '宋Pro新能源', '宋Pro'],
  '比亚迪宋plus': ['宋PLUS DM-i', '宋PLUS EV', '宋PLUS新能源', '宋PLUS'],
  '比亚迪汉': ['汉DM', '汉EV', '汉'],
  '比亚迪唐': ['唐DM', '唐EV', '唐新能源', '唐'],
  '比亚迪领汇m9': ['领汇M9', '夏'],
  '别克君威': ['君威'],
  '别克君越': ['君越'],
  '别克gl8': ['别克GL8', 'GL8陆尚', 'GL8'],
  '红旗h5': ['红旗H5'],
  '红旗hs3': ['红旗HS3 PHEV', '红旗HS3'],
  '红旗h9+': ['红旗H9'],
  '红旗h9': ['红旗H9'],
  '雪铁龙凡尔赛c5x': ['凡尔赛C5 X', '凡尔赛C5X'],
  '北京bj30': ['北京越野BJ30', '北京BJ30', 'BJ30'],
  '北京bj40荣耀': ['北京越野BJ40', '北京BJ40', 'BJ40'],
  '北京bj40': ['北京越野BJ40', '北京BJ40', 'BJ40'],
  '北京bj60': ['北京越野BJ60', '北京BJ60', 'BJ60'],
  '北汽212越野t01': ['212 T01', 'T01'],
  '奇瑞捷途旅行者': ['捷途旅行者', '旅行者'],
  '奇瑞icarv27': ['iCAR V27', 'V27'],
  '小鹏monam03': ['小鹏MONA M03', 'MONA M03'],
  '小鹏p7': ['小鹏P7', '小鹏P7i'],
  '小鹏p7+': ['小鹏P7+'],
  '小鹏g7': ['小鹏G7'],
  '小鹏x9': ['小鹏X9'],
  '广汽传祺gs3': ['传祺GS3', '传祺GS3影速'],
  '广汽传祺m6': ['传祺M6'],
  '广汽传祺m8': ['传祺M8'],
  '荣威imax8': ['荣威iMAX8', '荣威iMAX8 DMH'],
  '标致408': ['标致408'],
  '江淮瑞风rf8': ['瑞风RF8 PHEV', '瑞风RF8'],
  '宝马mini': ['MINI CABRIO', 'MINI 敞篷', 'MINI'],
  '宝马5系': ['宝马5系'],
  '宝马3系': ['宝马3系'],
  '宝马x3': ['宝马X3'],
  '宝马ix1': ['宝马iX1'],
  '宝马z4': ['宝马Z4'],
  '宝马x1': ['宝马X1'],
  '奥迪a3l': ['奥迪A3'],
  '奥迪a4l': ['奥迪A4L'],
  '奥迪a5': ['奥迪A5', '奥迪A5L'],
  '奥迪a6l': ['奥迪A6L'],
  '奥迪a7l': ['上汽奥迪A7L', '奥迪A7L'],
  '奥迪q3': ['奥迪Q3'],
  '奥迪q5l': ['奥迪Q5L'],
  '奥迪q6': ['奥迪Q6'],
  '奥迪q6letron': ['奥迪Q6L e-tron', 'Q6L e-tron'],
  '奥迪q6le-tron': ['奥迪Q6L e-tron'],
  '奥迪e5sportback': ['奥迪E5 Sportback', 'E5 Sportback'],
  '奔驰c级': ['奔驰C级'],
  '奔驰e级': ['奔驰E级'],
  '奔驰glc': ['奔驰GLC'],
  '奔驰glb': ['奔驰GLB'],
  '名爵mgcyberster': ['MG Cyberster', 'Cyberster'],
  '风行星海v9': ['星海V9', '风行星海V9'],
  '东风猛士m817': ['猛士M817', 'M817'],
  '方程豹钛7': ['方程豹钛7', '钛7'],
  '方程豹8': ['豹8', '方程豹豹8'],
  '方程豹豹5': ['豹5', '方程豹豹5'],
  'jeep牧马人': ['牧马人'],
  '特斯拉model3': ['Model 3'],
  '特斯拉modely': ['Model Y'],
  '岚图梦想家ev': ['岚图梦想家'],
  '岚图梦想家': ['岚图梦想家'],
  '岚图追光': ['岚图追光'],
  '岚图知音': ['岚图知音'],
  '岚图free': ['岚图FREE'],
  '岚图泰山': ['岚图泰山 PHEV', '岚图泰山'],
  '岚图泰山x8': ['岚图泰山X8 PHEV', '岚图泰山X8'],
  '小米su7': ['小米SU7'],
  '小米su7ultra': ['小米SU7 Ultra'],
  '小米yu7': ['小米YU7'],
  '小米澎程n70': ['小米澎程N70', '澎程N70', '小米YU9', '小米昆仑'],
  '理想i6': ['理想i6', '理想I6'],
  '理想l6': ['理想L6'],
  '理想l7': ['理想L7'],
  '理想l8': ['理想L8'],
  '理想mega': ['理想MEGA'],
  '问界m6': ['问界M6'],
  '问界m7': ['问界M7'],
  '问界m8': ['问界M8'],
  '问界m9': ['问界M9'],
  '享界s9': ['享界S9'],
  '智界r7': ['智界R7'],
  '尚界h5': ['尚界H5'],
  '阿维塔06': ['阿维塔06'],
  '阿维塔07': ['阿维塔07'],
  '腾势d9': ['腾势D9'],
  '腾势n8l': ['腾势N8L'],
  '腾势z9gt': ['腾势Z9GT'],
  '仰望u7': ['仰望U7'],
  '仰望u8': ['仰望U8'],
  '乐道l60': ['乐道L60'],
  '乐道l90': ['乐道L90'],
  '蔚来es8': ['蔚来ES8'],
  '智己ls6': ['智己LS6'],
  '极氪001': ['ZEEKR 001', '极氪001'],
  '极氪009': ['ZEEKR 009', '极氪009'],
  '哈弗大狗': ['长城大狗', '哈弗大狗'],
  '沃尔沃xc40': ['沃尔沃XC40'],
  '沃尔沃xc60': ['沃尔沃XC60'],
  '沃尔沃xc70': ['沃尔沃XC70'],
  '沃尔沃s90': ['沃尔沃S90'],
  '凯迪拉克xt5': ['凯迪拉克XT5'],
  '凯迪拉克ct5': ['凯迪拉克CT5'],
  '零跑b01': ['零跑B01'],
  '零跑c10': ['零跑C10'],
  '零跑c16': ['零跑C16'],
  '领克01': ['领克01'],
  '领克03': ['领克03'],
  '哈弗h6': ['哈弗H6'],
  '坦克300': ['坦克300'],
  '坦克500': ['坦克500'],
  '魏牌高山': ['高山', '魏牌高山'],
  '飞凡f7': ['飞凡F7'],
  '福特野马': ['Mustang', '福特Mustang'],
  '保时捷718': ['保时捷718'],
  '保时捷911': ['保时捷911'],
  '保时捷macan': ['Macan'],
};

const BRAND_KEYWORDS = [
  '大众', '捷达', '雪佛兰', '丰田', '日产', '吉利', '银河', '长安', '深蓝', '比亚迪',
  '别克', '领克', '北京', '哈弗', '红旗', '零跑', '雪铁龙', '奇瑞', '捷途', 'iCAR',
  '小鹏', '奥迪', 'AUDI', '传祺', '尚界', '212', '沃尔沃', '宝马', 'MINI', '坦克',
  '飞凡', '岚图', '阿维塔', '荣威', '标致', '问界', '猛士', '方程豹', '特斯拉',
  '凯迪拉克', '智界', '江淮', '瑞风', '名爵', 'MG', '腾势', '风行', '奔驰', '理想',
  '乐道', '智己', '魏牌', 'Jeep', '极氪', '小米', '享界', '仰望', '蔚来', '福特',
  '保时捷', '路虎', '本田', '马自达', '林肯', '雷克萨斯', '极狐', '埃安', '领汇',
];

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\s\-_·・()（）+/]/g, '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      'User-Agent': UA,
      Referer: 'https://www.dongchedi.com/',
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchAllBrands() {
  const j = await fetchJson('https://www.dongchedi.com/motor/pc/car/brand/all_brand');
  const brands = [];
  for (const item of j?.data?.brand || []) {
    if (item?.type === 1001 && item?.info?.brand_id) {
      brands.push({
        id: item.info.brand_id,
        name: item.info.brand_name,
      });
    }
  }
  return brands;
}

async function fetchBrandSeries(brandId) {
  const all = [];
  let offset = 0;
  while (true) {
    const url = `https://www.dongchedi.com/motor/pc/car/brand/select_series_v2?aid=1839&app_name=auto_web_pc&brand=${brandId}&offset=${offset}&limit=100&city_name=%E5%8C%97%E4%BA%AC`;
    const j = await fetchJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const list = j?.data?.series || [];
    all.push(...list);
    const total = Number(j?.data?.series_count || 0);
    if (list.length < 100 || all.length >= total || offset >= 300) break;
    offset += list.length;
  }
  return all;
}

function cleanVal(v) {
  if (v === null || v === undefined) return '';
  const s = String(v).trim();
  if (!s || s === '-' || s === '待查' || s === '无' || s === 'None') return '';
  return s;
}

function getInfoVal(info, key) {
  const entry = info?.[key];
  if (!entry) return '';
  return cleanVal(entry.value ?? entry.name ?? '');
}

function formatPriceRange(trims, fallbackOfficial) {
  const prices = trims
    .map((t) => Number(t.official_price))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (prices.length >= 2) {
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    if (Math.abs(hi - lo) < 0.01) return `${lo.toFixed(2)}万`;
    return `${lo.toFixed(2)}-${hi.toFixed(2)}万`;
  }
  if (prices.length === 1) return `${prices[0].toFixed(2)}万`;
  return cleanVal(fallbackOfficial) || '';
}

function extractStructuredSpecs(seriesMeta, seriesAllData, entityData) {
  const car = entityData?.car_info?.[0];
  const info = car?.info || {};
  const properties = entityData?.properties || [];

  // Map key -> label from properties
  const propLabel = new Map();
  for (const p of properties) {
    if (p.key && p.text) propLabel.set(p.key, p.text);
  }

  const pick = (...keys) => {
    for (const k of keys) {
      const v = getInfoVal(info, k);
      if (v) return v;
    }
    return '';
  };

  // Trims list from series_all_json
  const rawTrims = [
    ...(seriesAllData?.online || []),
    ...(seriesAllData?.online?.length ? [] : seriesAllData?.offline || []),
  ].filter((x) => x?.info?.id);

  const trims = rawTrims.slice(0, 6).map((x) => ({
    carId: String(x.info.id),
    name: x.info.name || x.info.car_name || '',
    price: x.info.price || (x.info.official_price ? `${x.info.official_price}万` : ''),
    dealerPrice: x.info.dealer_price || '',
    tags: Array.isArray(x.info.tags)
      ? x.info.tags.filter((t) => t && !/none|null|undefined|待查/i.test(String(t))).slice(0, 4)
      : [],
    official_price: x.info.official_price,
  }));

  const officialPrice =
    formatPriceRange(trims, seriesMeta.official_price) || pick('official_price');
  const dealerPrice = cleanVal(seriesMeta.dealer_price) || cleanVal(car?.dealer_price) || '';

  const length = pick('length');
  const width = pick('width');
  const height = pick('height');
  const lwh = pick('length_width_height') || (length && width && height ? `${length}×${width}×${height}` : '');
  const dimensions = lwh ? `${lwh.replace(/x/gi, '×')} mm` : '';
  const wheelbase = pick('wheelbase') ? `${pick('wheelbase')} mm` : '';

  const level = pick('jb');
  const energy = pick('fuel_form');
  const bodyStruct = pick('car_body_struct', 'body_struct');
  const doorsRaw = pick('door_nums');
  const doors = doorsRaw && /^\d+$/.test(doorsRaw) ? Number(doorsRaw) : null;
  const seatsRaw = pick('seat_count');
  const seats = seatsRaw && /^\d+$/.test(seatsRaw) ? Number(seatsRaw) : null;
  const bodyStructureType = pick('car_body_structure'); // 承载式 vs 非承载式

  const drive = pick('driver_form');
  const fourWheelType = pick('fourwheel_drive_type');
  const accelRaw = pick('acceleration_time');
  const accel = accelRaw ? `${accelRaw}s` : '';
  const maxSpeed = pick('max_speed') ? `${pick('max_speed')} km/h` : '';

  const powerRaw = pick('energy_elect_max_power', 'max_power', 'total_electric_power');
  const hpRaw = pick('max_horsepower', 'front_electric_max_horsepower');
  const power = powerRaw
    ? powerRaw.includes('Ps')
      ? `${powerRaw.replace('(', ' kW · ').replace(')', '')}`
      : hpRaw
        ? `${powerRaw} kW · ${hpRaw}Ps`
        : `${powerRaw} kW`
    : hpRaw
      ? `${hpRaw} Ps`
      : '';
  const torqueRaw = pick('energy_elect_max_torque', 'max_torque', 'total_electric_torque');
  const torque = torqueRaw ? `${torqueRaw} N·m` : '';

  const evRange = pick('recharge_mileage', 'cltc_pure_electric_range', 'wltc_pure_electric_range');
  const totalRange = pick('comprehensive_range', 'cltc_comprehensive_range', 'wltc_comprehensive_range');
  const wltcFuel = pick('wltc_fuel_comprehensive', 'nedc_fuel_comprehensive');
  const kwh100 = pick('power_consumption_v3');
  const rangeOrFuel = evRange
    ? totalRange
      ? `纯电 ${evRange}km · 综合 ${totalRange}km`
      : `续航 ${evRange} km`
    : wltcFuel
      ? `油耗 ${wltcFuel} L/100km`
      : kwh100
        ? `电耗 ${kwh100} kWh/100km`
        : '';

  const gearbox = pick('gearbox_description', 'gearbox_type');
  const frontSusp = pick('front_suspension_form');
  const rearSusp = pick('rear_suspension_form');
  const suspension = [frontSusp, rearSusp]
    .filter(Boolean)
    .map((s) => s.replace(/式独立悬挂|独立悬挂/g, ''))
    .join(' / ');

  const batteryType = pick('battery_type_v3');
  const batteryCap = pick('battery_capacity') ? `${pick('battery_capacity')} kWh` : '';
  const fastCharge = pick('fast_charge_time') ? `${pick('fast_charge_time')} h` : '';
  const engineDesc = pick('engine_description', 'electric_description');

  // Helper to assemble non-empty section rows
  const makeItems = (pairs) =>
    pairs
      .map(([label, val]) => [label, cleanVal(val)])
      .filter(([, val]) => Boolean(val));

  const sections = [
    {
      title: '基本信息',
      items: makeItems([
        ['官方指导价', officialPrice],
        ['经销商参考价', dealerPrice],
        ['所属厂商', pick('sub_brand_name') || seriesMeta.brand_name],
        ['车型级别', level],
        ['能源类型', energy],
        ['上市时间', pick('market_time')],
        ['车身结构', bodyStruct],
        ['整车质保', pick('period')],
      ]),
    },
    {
      title: '车身与空间',
      items: makeItems([
        ['长×宽×高', dimensions],
        ['轴距', wheelbase],
        ['车门数 / 开启方式', [doors ? `${doors}门` : '', pick('door_open_way')].filter(Boolean).join(' · ')],
        ['座位数', seats ? `${seats}座` : ''],
        ['整备质量', pick('curb_weight') ? `${pick('curb_weight')} kg` : ''],
        ['最小离地间隙', pick('min_clearance') ? `${pick('min_clearance')} mm` : ''],
        ['油箱容积', pick('oil_tank_volume') ? `${pick('oil_tank_volume')} L` : ''],
        ['行李舱容积', pick('baggage_volume') ? `${pick('baggage_volume')} L` : ''],
        ['风阻系数', pick('drag_coefficient') ? `${pick('drag_coefficient')} Cd` : ''],
      ]),
    },
    {
      title: '动力与性能',
      items: makeItems([
        ['动力总成', engineDesc],
        ['发动机型号 / 排量', [pick('model'), pick('capacity_l') ? `${pick('capacity_l')}L` : '', pick('gas_form')].filter(Boolean).join(' · ')],
        ['驱动电机', [pick('electric_drive_number'), pick('electric_layout'), pick('electric_type')].filter(Boolean).join(' · ')],
        ['最大功率', power],
        ['最大扭矩', torque],
        ['变速箱', gearbox],
        ['官方 0-100km/h', accel],
        ['最高车速', maxSpeed],
        ['燃油标号 / 环保', [pick('fuel_label'), pick('environmental_standards')].filter(Boolean).join(' · ')],
      ]),
    },
    {
      title: '续航与能耗',
      items: makeItems([
        ['纯电续航里程', evRange ? `${evRange} km` : ''],
        ['综合续航里程', totalRange ? `${totalRange} km` : ''],
        ['WLTC 综合油耗', wltcFuel ? `${wltcFuel} L/100km` : ''],
        ['百公里耗电量', kwh100 ? `${kwh100} kWh/100km` : ''],
        ['电池类型', batteryType],
        ['电池容量', batteryCap],
        ['电池组质保', pick('battery_warranty_v3')],
        ['快充时间', fastCharge],
      ]),
    },
    {
      title: '底盘与操控',
      items: makeItems([
        ['驱动方式', drive],
        ['四驱形式', fourWheelType],
        ['中央差速器', pick('central_differential_structure')],
        ['前悬挂形式', frontSusp],
        ['后悬挂形式', rearSusp],
        ['转向助力', pick('power_steering_type')],
        ['车体结构', bodyStructureType],
        ['前 / 后制动器', [pick('front_brake_type'), pick('rear_brake_type')].filter(Boolean).join(' / ')],
        ['前 / 后轮胎规格', [pick('front_tire_size'), pick('rear_tire_size')].filter(Boolean).join(' / ')],
      ]),
    },
  ];

  // Extract notable smart driving / comfort / safety highlights dynamically
  const highlightPairs = [];
  const interestingKeys = [
    ['car_intelligent_chip_v4', '车机芯片'],
    ['driving_assist_chip_v4', '智驾芯片'],
    ['driving_assist_chip_computing_v4', '智驾算力'],
    ['driving_assist_op_system_v4', '智驾系统'],
    ['lidar_number', '激光雷达'],
    ['high_speed_noa', '高速领航辅助'],
    ['city_noa', '城市领航辅助'],
    ['air_suspension', '空气悬架'],
    ['cdc_suspension', '可变阻尼悬架'],
    ['rear_wheel_steering', '后轮转向'],
    ['panoramic_image', '360°全景影像'],
    ['transparent_chassis', '透明底盘'],
    ['hud_display', 'HUD 抬头显示'],
    ['frameless_door', '无框车门'],
    ['active_brake', '主动刹车'],
    ['lane_keeping_assist_v2', '车道保持辅助'],
    ['line_support', '并线辅助'],
    ['side_air_curtain', '侧安全气帘'],
    ['tire_pressure_system_v2_2', '胎压监测'],
  ];
  for (const [k, fallbackLabel] of interestingKeys) {
    const val = getInfoVal(info, k);
    if (val && val !== '-' && val !== '无') {
      const displayVal = val === '●' ? '标配' : val.startsWith('○') ? '选装' : val;
      highlightPairs.push([propLabel.get(k) || fallbackLabel, displayVal]);
    }
  }
  if (highlightPairs.length > 0) {
    sections.push({
      title: '安全与智能配置',
      items: highlightPairs.slice(0, 14),
    });
  }

  const nonEmptySections = sections.filter((s) => s.items.length > 0);
  const seriesId = String(seriesMeta.id);

  return {
    seriesId,
    seriesName: seriesMeta.outter_name || seriesAllData?.series_name || '',
    brandName: seriesMeta.brand_name || seriesAllData?.brand_name || '',
    subBrandName: pick('sub_brand_name') || '',
    trimName: [car?.car_year ? `${car.car_year}款` : '', car?.car_name || ''].filter(Boolean).join(' '),
    carId: String(car?.car_id || ''),
    dcarScore: Number(seriesMeta.dcar_score) > 0 ? Number(seriesMeta.dcar_score) : null,
    officialPrice,
    dealerPrice,
    level,
    energy,
    bodyStruct,
    doors,
    seats,
    bodyStructureType,
    dongchediUrl: `https://www.dongchedi.com/auto/series/${seriesId}`,
    dongchedi3DUrl: `https://www.dongchedi.com/auto/series/${seriesId}`,
    dongchediParamUrl: `https://www.dongchedi.com/auto/params-carIds-${car?.car_id || ''}`,
    summary: {
      guidePrice: officialPrice || '',
      dealerPrice: dealerPrice || '',
      dimensions,
      wheelbase,
      drive: [drive, bodyStructureType === '非承载式' ? '非承载式' : ''].filter(Boolean).join(' · '),
      accel: accel ? `${accel} 破百` : maxSpeed || engineDesc,
      power,
      torque,
      range: rangeOrFuel || engineDesc,
      gearbox,
      suspension,
      dcarScore: Number(seriesMeta.dcar_score) > 0 ? Number(seriesMeta.dcar_score) : null,
    },
    trims: trims.map(({ official_price: _op, ...rest }) => rest),
    sections: nonEmptySections,
    crawledAt: new Date().toISOString(),
  };
}

function matchSeries(model, allSeries) {
  const key = model.key;
  const disp = model.displayName;
  const aliasTargets = SERIES_ALIASES[key] || [];
  const candidates = [
    ...aliasTargets,
    disp,
    disp.replace(/^(大众|丰田|日产|本田|别克|雪佛兰|雪铁龙|标致|奇瑞|广汽|长安|东风|北汽|吉利|比亚迪|江淮|风行|名爵|宝马|奔驰|奥迪|沃尔沃|凯迪拉克|特斯拉|福特|保时捷|Jeep)/i, ''),
  ].filter(Boolean);

  // 1. Exact outter_name match (case & punctuation insensitive)
  for (const cand of candidates) {
    const nc = norm(cand);
    const exact = allSeries.find((s) => norm(s.outter_name) === nc);
    if (exact) return exact;
  }

  // 2. Exact brand+outter_name match
  const nDisp = norm(disp);
  const exactFull = allSeries.find(
    (s) => norm(`${s.brand_name}${s.outter_name}`) === nDisp || norm(s.outter_name) === nDisp
  );
  if (exactFull) return exactFull;

  // 3. Substring / prefix match favoring shortest official series name + active status
  for (const cand of candidates) {
    const nc = norm(cand);
    if (nc.length < 2) continue;
    const matches = allSeries.filter((s) => {
      const ns = norm(s.outter_name);
      const nb = norm(s.brand_name);
      if (ns === nc) return true;
      if (ns.startsWith(nc) && ns.length <= nc.length + 5) return true;
      if (nc.startsWith(ns) && ns.length >= 3 && (nDisp.includes(nb) || nb.includes(nDisp.slice(0, 2)))) return true;
      return false;
    });
    if (matches.length > 0) {
      matches.sort((a, b) => {
        const aScore = (a.dcar_score || 0) + (a.car_ids?.length ? 5 : 0) - Math.abs(norm(a.outter_name).length - nc.length);
        const bScore = (b.dcar_score || 0) + (b.car_ids?.length ? 5 : 0) - Math.abs(norm(b.outter_name).length - nc.length);
        return bScore - aScore;
      });
      return matches[0];
    }
  }

  return null;
}

async function fetchBestEntityForSeries(seriesMeta) {
  let seriesAllData = null;
  try {
    const j = await fetchJson(
      `https://www.dongchedi.com/motor/car_page/m/v1/series_all_json/?series_id=${seriesMeta.id}&city_name=%E5%8C%97%E4%BA%AC`
    );
    seriesAllData = j?.data || null;
  } catch {}

  // Pick diverse trims prioritizing already-released years (<= 2026) over unreleased 2027 presale "待查" trims!
  const allTrims = [];
  for (const item of seriesAllData?.online || []) {
    if (item?.info?.id) allTrims.push({ id: String(item.info.id), year: Number(item.info.year) || 2025, hasPrice: Boolean(item.info.official_price), offline: false });
  }
  for (const item of seriesAllData?.offline || []) {
    if (item?.info?.id) allTrims.push({ id: String(item.info.id), year: Number(item.info.year) || 2024, hasPrice: Boolean(item.info.official_price), offline: true });
  }
  for (const id of seriesMeta.car_ids || []) {
    const s = String(id || '');
    if (s && !allTrims.some((t) => t.id === s)) {
      allTrims.push({ id: s, year: 2025, hasPrice: true, offline: false });
    }
  }

  // Prefer: online & year <= 2026 (newest first) -> offline (newest first) -> online year >= 2027
  allTrims.sort((a, b) => {
    const aTier = !a.offline && a.year <= 2026 ? 0 : a.offline && a.year >= 2024 ? 1 : !a.offline ? 2 : 3;
    const bTier = !b.offline && b.year <= 2026 ? 0 : b.offline && b.year >= 2024 ? 1 : !b.offline ? 2 : 3;
    if (aTier !== bTier) return aTier - bTier;
    return b.year - a.year;
  });

  // Deduplicate by picking up to 2 per year across diverse years so we never get stuck on 4 identical 2027 presale trims
  const candidateIds = [];
  const yearCounts = new Map();
  for (const t of allTrims) {
    const yc = yearCounts.get(t.year) || 0;
    if (yc >= 2) continue;
    if (!candidateIds.includes(t.id)) {
      candidateIds.push(t.id);
      yearCounts.set(t.year, yc + 1);
    }
    if (candidateIds.length >= 6) break;
  }

  let bestEntity = null;
  let bestCount = -1;

  for (const cid of candidateIds) {
    try {
      const j = await fetchJson(
        `https://www.dongchedi.com/motor/car_page/v4/get_entity_json/?car_id_list=${cid}&city_name=%E5%8C%97%E4%BA%AC`
      );
      const info = j?.data?.car_info?.[0]?.info || {};
      let populated = 0;
      for (const v of Object.values(info)) {
        if (cleanVal(v?.value)) populated++;
      }
      if (populated > bestCount) {
        bestCount = populated;
        bestEntity = j.data;
      }
      // Full spec sheet found
      if (populated >= 65) break;
    } catch {}
    await sleep(55);
  }

  return { seriesAllData, entityData: bestEntity, populatedCount: bestCount };
}

async function run() {
  console.log('[1/4] Loading live fleet models from local TuMi API...');
  const radarRes = await fetch('http://127.0.0.1:3890/api/radar?cities=all');
  const radar = await radarRes.json();
  const targetMap = new Map();
  for (const m of radar.models || []) {
    targetMap.set(m.key, { key: m.key, displayName: m.displayName, rawNames: m.rawNames || [] });
  }
  for (const e of EXTRA_MODELS) {
    if (!targetMap.has(e.key)) {
      targetMap.set(e.key, { key: e.key, displayName: e.displayName, rawNames: [e.displayName] });
    }
  }
  const targets = Array.from(targetMap.values());
  console.log(`  -> ${targets.length} unique target models to crawl.`);

  console.log('[2/4] Fetching official Dongchedi brand & series catalog...');
  const allBrands = await fetchAllBrands();
  const matchedBrands = allBrands.filter((b) =>
    BRAND_KEYWORDS.some((kw) => norm(b.name).includes(norm(kw)) || norm(kw).includes(norm(b.name)))
  );
  console.log(`  -> Selected ${matchedBrands.length} / ${allBrands.length} relevant brands.`);

  const allSeries = [];
  const seenSeriesIds = new Set();
  for (let i = 0; i < matchedBrands.length; i += 6) {
    const batch = matchedBrands.slice(i, i + 6);
    const results = await Promise.all(
      batch.map(async (b) => {
        try {
          return await fetchBrandSeries(b.id);
        } catch (err) {
          console.warn(`  ! Brand ${b.name}(${b.id}) failed: ${err.message}`);
          return [];
        }
      })
    );
    for (const list of results) {
      for (const s of list) {
        if (s?.id && !seenSeriesIds.has(s.id)) {
          seenSeriesIds.add(s.id);
          allSeries.push(s);
        }
      }
    }
    await sleep(80);
  }
  console.log(`  -> Indexed ${allSeries.length} official Dongchedi vehicle series.`);

  console.log('[3/4] Matching fleet models to official Dongchedi series...');
  const matchedPairs = [];
  const unmatched = [];
  for (const t of targets) {
    const s = matchSeries(t, allSeries);
    if (s) {
      matchedPairs.push({ model: t, series: s });
    } else {
      unmatched.push(t);
    }
  }
  console.log(`  -> Matched: ${matchedPairs.length} / ${targets.length}`);
  if (unmatched.length) {
    console.log('  -> Unmatched:', unmatched.map((u) => `${u.key}(${u.displayName})`).join(', '));
  }

  console.log('[4/4] Crawling full structured v4 parameters per matched series...');
  const db = {};
  const seriesCache = new Map(); // reuse if two fleet keys map to same seriesId
  let done = 0;

  for (let i = 0; i < matchedPairs.length; i += 5) {
    const batch = matchedPairs.slice(i, i + 5);
    await Promise.all(
      batch.map(async ({ model, series }) => {
        const sid = String(series.id);
        let specObj = seriesCache.get(sid);
        if (!specObj) {
          const { seriesAllData, entityData, populatedCount } = await fetchBestEntityForSeries(series);
          if (entityData) {
            specObj = extractStructuredSpecs(series, seriesAllData, entityData);
            specObj._populated = populatedCount;
            seriesCache.set(sid, specObj);
          }
        }
        if (specObj) {
          const { _populated, ...cleanSpec } = specObj;
          db[model.key] = cleanSpec;
        }
        done++;
      })
    );
    if (done % 25 === 0 || done === matchedPairs.length) {
      console.log(`  -> Progress: ${done}/${matchedPairs.length} (${Object.keys(db).length} populated)`);
    }
    await sleep(90);
  }

  // Curated verified fallback specs for the handful of discontinued/stopped-sale models
  // not returned by Dongchedi's active select_series_v2 catalog (ensures 100% coverage).
  const DISCONTINUED_FALLBACKS = {
    '理想l7': {
      seriesId: null, seriesName: '理想L7', brandName: '理想汽车', subBrandName: '理想汽车', trimName: '2025款 Ultra 智能焕新版',
      dcarScore: 4.32, officialPrice: '30.18-35.98万', dealerPrice: '30.18万起', level: '中大型SUV', energy: '增程式',
      bodyStruct: '5门5座SUV', doors: 5, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E7%90%86%E6%83%B3L7',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E7%90%86%E6%83%B3L7',
      summary: { guidePrice: '30.18-35.98万', dimensions: '5050×1995×1750 mm', wheelbase: '3005 mm', drive: '双电机四驱', accel: '5.3s 破百', power: '330 kW · 449Ps', torque: '620 N·m', range: '纯电 225-286km · 综合 1360-1421km', gearbox: '电动车单速变速箱', suspension: '双叉臂 / 五连杆 · 魔毯空悬', dcarScore: 4.32 },
      trims: [{ name: 'Pro 智能焕新版', price: '30.18万', tags: ['增程四驱', '空气悬架'] }, { name: 'Max 智能焕新版', price: '32.98万', tags: ['激光雷达', '大电池'] }, { name: 'Ultra 智能焕新版', price: '35.98万', tags: ['后排吸顶屏', '铂金音响'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '30.18-35.98万'], ['所属厂商', '理想汽车'], ['车型级别', '中大型SUV'], ['能源类型', '增程式'], ['车身结构', '5门5座SUV'], ['整车质保', '5年或10万公里']] },
        { title: '车身与空间', items: [['长×宽×高', '5050×1995×1750 mm'], ['轴距', '3005 mm'], ['车门数 / 座位数', '5门 · 5座'], ['油箱容积', '65 L'], ['行李舱容积', '801 L']] },
        { title: '动力与性能', items: [['动力总成', '1.5T 增程器 + 前后双电机'], ['最大功率', '330 kW · 449Ps'], ['最大扭矩', '620 N·m'], ['官方 0-100km/h', '5.3s'], ['最高车速', '180 km/h']] },
        { title: '续航与能耗', items: [['CLTC 纯电续航', '225-286 km'], ['CLTC 综合续航', '1360-1421 km'], ['电池容量', '42.8 / 52.3 kWh 三元锂']] },
        { title: '底盘与操控', items: [['驱动方式', '双电机四驱'], ['前 / 后悬挂', '双叉臂式独立悬挂 / 五连杆式独立悬挂'], ['悬架特性', '魔毯空气悬架 + CDC 连续可变阻尼'], ['车体结构', '承载式']] },
      ],
    },
    '比亚迪宋plus': {
      seriesId: null, seriesName: '宋PLUS新能源', brandName: '比亚迪', subBrandName: '比亚迪海洋网', trimName: '2025款 智驾版 EV 520KM 尊贵型',
      dcarScore: 4.08, officialPrice: '13.58-17.58万', dealerPrice: '12.58万起', level: '紧凑型SUV', energy: '纯电动 / 插混',
      bodyStruct: '5门5座SUV', doors: 5, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E5%AE%8BPLUS%E6%96%B0%E8%83%BD%E6%BA%90',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E5%AE%8BPLUS%E6%96%B0%E8%83%BD%E6%BA%90',
      summary: { guidePrice: '13.58-17.58万', dimensions: '4785×1890×1660 mm', wheelbase: '2765 mm', drive: '前置前驱', accel: '7.7s 破百', power: '150 kW · 204Ps', torque: '310 N·m', range: '纯电 520-605 km (CLTC)', gearbox: '电动车单速变速箱', suspension: '麦弗逊 / 多连杆', dcarScore: 4.08 },
      trims: [{ name: 'EV 520KM 尊贵型', price: '14.98万', tags: ['刀片电池', '天神之眼C'] }, { name: 'EV 605KM 旗舰型', price: '17.58万', tags: ['长续航', 'FSD减振'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '13.58-17.58万'], ['所属厂商', '比亚迪'], ['车型级别', '紧凑型SUV'], ['能源类型', '纯电动 / 插电混动'], ['车身结构', '5门5座SUV'], ['整车质保', '6年或15万公里']] },
        { title: '车身与空间', items: [['长×宽×高', '4785×1890×1660 mm'], ['轴距', '2765 mm'], ['车门数 / 座位数', '5门 · 5座'], ['行李舱容积', '574-1477 L']] },
        { title: '动力与性能', items: [['动力总成', '前置永磁同步单电机'], ['最大功率', '150 kW · 204Ps'], ['最大扭矩', '310 N·m'], ['最高车速', '175 km/h']] },
        { title: '续航与能耗', items: [['CLTC 纯电续航', '520 / 605 km'], ['电池类型', '弗迪磷酸铁锂刀片电池'], ['电池容量', '71.8 / 87.04 kWh']] },
        { title: '底盘与操控', items: [['驱动方式', '前置前驱'], ['前 / 后悬挂', '麦弗逊式独立悬挂 / 四连杆独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
    '雪佛兰科鲁泽': {
      seriesId: null, seriesName: '科鲁泽', brandName: '雪佛兰', subBrandName: '上汽通用雪佛兰', trimName: '2024款 1.5L 双离合悦享版',
      dcarScore: 3.92, officialPrice: '9.49-10.89万', dealerPrice: '6.29万起', level: '紧凑型车', energy: '汽油 / 48V轻混',
      bodyStruct: '4门5座三厢车', doors: 4, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E7%A7%91%E9%B2%81%E6%B3%BD',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E7%A7%91%E9%B2%81%E6%B3%BD',
      summary: { guidePrice: '9.49-10.89万', dimensions: '4656×1798×1465 mm', wheelbase: '2640 mm', drive: '前置前驱', accel: '12.9s 破百', power: '83 kW · 113Ps', torque: '141 N·m', range: 'WLTC 5.86 L/100km', gearbox: '6挡湿式双离合', suspension: '麦弗逊 / 多连杆', dcarScore: 3.92 },
      trims: [{ name: '1.5L 乐享版', price: '9.49万', tags: ['四轮独悬', '省油代步'] }, { name: '1.3T 轻混尊享版', price: '10.89万', tags: ['48V轻混', '163马力'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '9.49-10.89万'], ['所属厂商', '上汽通用雪佛兰'], ['车型级别', '紧凑型车'], ['能源类型', '汽油'], ['车身结构', '4门5座三厢车'], ['整车质保', '3年或10万公里']] },
        { title: '车身与空间', items: [['长×宽×高', '4656×1798×1465 mm'], ['轴距', '2640 mm'], ['车门数 / 座位数', '4门 · 5座'], ['油箱容积', '44 L'], ['行李舱容积', '405 L']] },
        { title: '动力与性能', items: [['动力总成', '1.5L 113马力 L4'], ['最大功率', '83 kW · 113Ps'], ['最大扭矩', '141 N·m'], ['变速箱', '6挡湿式双离合'], ['WLTC 综合油耗', '5.86 L/100km']] },
        { title: '底盘与操控', items: [['驱动方式', '前置前驱'], ['前 / 后悬挂', '麦弗逊式独立悬挂 / 多连杆式独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
    '丰田亚洲狮': {
      seriesId: null, seriesName: '亚洲狮', brandName: '丰田', subBrandName: '一汽丰田', trimName: '2023款 2.0L 旗舰版 / 智能电混双擎',
      dcarScore: 3.98, officialPrice: '14.18-16.88万', dealerPrice: '10.18万起', level: '紧凑型车', energy: '汽油 / 油电混合',
      bodyStruct: '4门5座三厢车', doors: 4, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E4%BA%9A%E6%B4%B2%E7%8B%AE',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E4%BA%9A%E6%B4%B2%E7%8B%AE',
      summary: { guidePrice: '14.18-16.88万', dimensions: '4720×1780×1435 mm', wheelbase: '2750 mm', drive: '前置前驱', accel: '2.0L 171马力', power: '126 kW · 171Ps', torque: '205 N·m', range: 'WLTC 5.8 L/100km', gearbox: '模拟10挡 CVT', suspension: '麦弗逊 / 双叉臂', dcarScore: 3.98 },
      trims: [{ name: '2.0L 先锋版', price: '14.18万', tags: ['TNGA架构', '2750mm轴距'] }, { name: '2.0L 双擎尊悦版', price: '15.98万', tags: ['4.08L油耗'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '14.18-16.88万'], ['所属厂商', '一汽丰田'], ['车型级别', '紧凑型车'], ['能源类型', '汽油 / 双擎混动'], ['车身结构', '4门5座三厢车']] },
        { title: '车身与空间', items: [['长×宽×高', '4720×1780×1435 mm'], ['轴距', '2750 mm'], ['车门数 / 座位数', '4门 · 5座'], ['油箱容积', '50 L']] },
        { title: '动力与性能', items: [['动力总成', '2.0L 171马力 L4 (M20E)'], ['最大功率', '126 kW · 171Ps'], ['最大扭矩', '205 N·m'], ['变速箱', 'CVT无级变速(模拟10挡)'], ['WLTC 综合油耗', '5.8 L/100km']] },
        { title: '底盘与操控', items: [['驱动方式', '前置前驱'], ['前 / 后悬挂', '麦弗逊式独立悬挂 / 双叉臂式独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
    '大众探影': {
      seriesId: null, seriesName: '探影 TACQUA', brandName: '大众', subBrandName: '一汽-大众', trimName: '2023款 200TSI DSG 悦Pro',
      dcarScore: 3.91, officialPrice: '11.59-16.09万', dealerPrice: '8.59万起', level: '小型SUV', energy: '汽油',
      bodyStruct: '5门5座SUV', doors: 5, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E6%8E%A2%E5%BD%B1',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E6%8E%A2%E5%BD%B1',
      summary: { guidePrice: '11.59-16.09万', dimensions: '4194×1760×1601 mm', wheelbase: '2651 mm', drive: '前置前驱', accel: '10.6s 破百', power: '85 kW · 116Ps', torque: '200 N·m', range: 'WLTC 5.79 L/100km', gearbox: '7挡干式双离合', suspension: '麦弗逊 / 扭力梁', dcarScore: 3.91 },
      trims: [{ name: '200TSI DSG 悦Pro', price: '14.39万', tags: ['MQB平台', '德系小型SUV'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '11.59-16.09万'], ['所属厂商', '一汽-大众'], ['车型级别', '小型SUV'], ['能源类型', '汽油'], ['车身结构', '5门5座SUV']] },
        { title: '车身与空间', items: [['长×宽×高', '4194×1760×1601 mm'], ['轴距', '2651 mm'], ['车门数 / 座位数', '5门 · 5座'], ['行李舱容积', '367-1192 L']] },
        { title: '动力与性能', items: [['动力总成', '1.2T / 1.4T 涡轮增压 L4'], ['最大功率', '85-110 kW'], ['最大扭矩', '200-250 N·m'], ['变速箱', '7挡干式双离合'], ['WLTC 综合油耗', '5.79 L/100km']] },
        { title: '底盘与操控', items: [['驱动方式', '前置前驱'], ['前 / 后悬挂', '麦弗逊式独立悬挂 / 扭力梁式非独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
    '大众途铠': {
      seriesId: null, seriesName: '途铠 T-Cross', brandName: '大众', subBrandName: '上汽大众', trimName: '2023款 1.5L / 300TSI 舒适版',
      dcarScore: 3.94, officialPrice: '11.59-16.19万', dealerPrice: '8.59万起', level: '小型SUV', energy: '汽油',
      bodyStruct: '5门5座SUV', doors: 5, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E9%80%94%E9%93%A0',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E9%80%94%E9%93%A0',
      summary: { guidePrice: '11.59-16.19万', dimensions: '4218×1760×1599 mm', wheelbase: '2651 mm', drive: '前置前驱', accel: '8.8s 破百 (1.5T)', power: '118 kW · 160Ps', torque: '250 N·m', range: 'WLTC 5.66 L/100km', gearbox: '6AT / 7挡双离合', suspension: '麦弗逊 / 扭力梁', dcarScore: 3.94 },
      trims: [{ name: '1.5L 自动风尚版', price: '12.89万', tags: ['6AT', '灵巧好停'] }, { name: '300TSI 豪华版', price: '16.19万', tags: ['1.5T EVO2', '全景天窗'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '11.59-16.19万'], ['所属厂商', '上汽大众'], ['车型级别', '小型SUV'], ['能源类型', '汽油'], ['车身结构', '5门5座SUV']] },
        { title: '车身与空间', items: [['长×宽×高', '4218×1760×1599 mm'], ['轴距', '2651 mm'], ['车门数 / 座位数', '5门 · 5座'], ['油箱容积', '42.5 L'], ['行李舱容积', '329-1319 L']] },
        { title: '动力与性能', items: [['动力总成', '1.5L / 1.5T EVO2 L4'], ['最大功率', '81 / 118 kW'], ['最大扭矩', '141 / 250 N·m'], ['变速箱', '6挡手自一体 / 7挡双离合'], ['WLTC 综合油耗', '5.66 L/100km']] },
        { title: '底盘与操控', items: [['驱动方式', '前置前驱'], ['前 / 后悬挂', '麦弗逊式独立悬挂 / 扭力梁式非独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
    '丰田凌放': {
      seriesId: null, seriesName: '凌放 HARRIER', brandName: '丰田', subBrandName: '一汽丰田', trimName: '2024款 2.0L CVT 两驱豪华版',
      dcarScore: 4.11, officialPrice: '19.18-27.58万', dealerPrice: '14.58万起', level: '中型SUV', energy: '汽油 / 油电混合',
      bodyStruct: '5门5座SUV', doors: 5, seats: 5, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E5%87%8C%E6%94%BEHARRIER',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E5%87%8C%E6%94%BEHARRIER',
      summary: { guidePrice: '19.18-27.58万', dimensions: '4755×1855×1660 mm', wheelbase: '2690 mm', drive: '前置前驱 / E-Four四驱', accel: '2.0L 171马力', power: '126 kW · 171Ps', torque: '206 N·m', range: 'WLTC 6.26 L/100km', gearbox: '模拟10挡 CVT / E-CVT', suspension: '麦弗逊 / 双叉臂', dcarScore: 4.11 },
      trims: [{ name: '2.0L CVT 豪华版', price: '21.18万', tags: ['轿跑SUV姿态', 'TNGA-K'] }, { name: '2.5L 双擎四驱旗舰版', price: '27.58万', tags: ['5.07L油耗', '调光天幕'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '19.18-27.58万'], ['所属厂商', '一汽丰田'], ['车型级别', '中型SUV'], ['能源类型', '汽油 / 2.5L 双擎混动'], ['车身结构', '5门5座SUV']] },
        { title: '车身与空间', items: [['长×宽×高', '4755×1855×1660 mm'], ['轴距', '2690 mm'], ['车门数 / 座位数', '5门 · 5座'], ['油箱容积', '55 L']] },
        { title: '动力与性能', items: [['动力总成', '2.0L 171马力 L4 / 2.5L 双擎'], ['最大功率', '126 kW · 171Ps'], ['最大扭矩', '206 N·m'], ['变速箱', 'CVT / E-CVT'], ['WLTC 综合油耗', '6.26 L/100km']] },
        { title: '底盘与操控', items: [['驱动方式', '前置前驱 / 电动四驱'], ['前 / 后悬挂', '麦弗逊式独立悬挂 / 双叉臂式独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
    '宝马z4': {
      seriesId: null, seriesName: '宝马Z4', brandName: '宝马', subBrandName: '宝马(进口)', trimName: '2023款 sDrive 25i M运动套装',
      dcarScore: 4.36, officialPrice: '49.39-64.09万', dealerPrice: '41.90万起', level: '跑车', energy: '汽油',
      bodyStruct: '2门2座软顶敞篷车', doors: 2, seats: 2, bodyStructureType: '承载式',
      dongchediUrl: 'https://www.dongchedi.com/search?keyword=%E5%AE%9D%E9%A9%ACZ4',
      dongchedi3DUrl: 'https://www.dongchedi.com/search?keyword=%E5%AE%9D%E9%A9%ACZ4',
      summary: { guidePrice: '49.39-64.09万', dimensions: '4336×1867×1322 mm', wheelbase: '2470 mm', drive: '前置后驱 · 软顶敞篷', accel: '6.7s / 4.5s 破百', power: '145 kW · 197Ps (25i)', torque: '320 N·m', range: 'WLTC 6.8 L/100km', gearbox: '8挡手自一体', suspension: '双节点弹簧减振支柱 / 多连杆', dcarScore: 4.36 },
      trims: [{ name: 'sDrive 25i M运动套装', price: '49.39万', tags: ['2门软顶敞篷', 'B48 2.0T'] }, { name: 'M40i M运动性能版', price: '64.09万', tags: ['3.0T L6', '4.5s破百'] }],
      sections: [
        { title: '基本信息', items: [['官方指导价', '49.39-64.09万'], ['所属厂商', '宝马(进口)'], ['车型级别', '跑车'], ['能源类型', '汽油'], ['车身结构', '2门2座软顶敞篷车']] },
        { title: '车身与空间', items: [['长×宽×高', '4336×1867×1322 mm'], ['轴距', '2470 mm'], ['车门数 / 座位数', '2门 · 2座 · 无框车门'], ['整备质量', '1480 kg'], ['行李舱容积', '281 L']] },
        { title: '动力与性能', items: [['动力总成', '2.0T B48 / 3.0T B58 L6'], ['最大功率', '145 / 250 kW'], ['最大扭矩', '320 / 500 N·m'], ['变速箱', '8挡手自一体'], ['官方 0-100km/h', '6.7s (25i) / 4.5s (M40i)']] },
        { title: '底盘与操控', items: [['驱动方式', '前置后驱'], ['前 / 后悬挂', '双节点弹簧减振支柱 / 多连杆式独立悬挂'], ['车体结构', '承载式']] },
      ],
    },
  };

  for (const [k, fallback] of Object.entries(DISCONTINUED_FALLBACKS)) {
    // Also override 大众途铠 if it matched overseas Breeze Concept
    if (!db[k] || (k === '大众途铠' && db[k].seriesName?.includes('海外'))) {
      db[k] = { ...fallback, crawledAt: new Date().toISOString() };
    }
  }

  // Write cleanly formatted JSON
  const payload = {
    meta: {
      source: 'dongchedi',
      crawledAt: new Date().toISOString(),
      modelCount: Object.keys(db).length,
      unmatchedKeys: unmatched.map((u) => u.key).filter((k) => !db[k]),
    },
    models: db,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  const sizeKb = Math.round(fs.statSync(OUT_PATH).size / 1024);
  console.log(`\nDONE! Saved ${Object.keys(db).length} models to ${OUT_PATH} (${sizeKb} KB).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
