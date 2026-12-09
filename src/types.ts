export type PlatformId = 'zuche' | 'ehi';

export interface PlatformStatus {
  status: 'idle' | 'ready' | 'partial' | 'needs-login' | 'error';
  message: string;
  updatedAt: string | null;
  storeCount: number;
  pricedStoreCount: number;
  offerCount: number;
  loggedIn?: boolean;
}

export interface ScanProgress {
  running: boolean;
  phase: string;
  completed: number;
  total: number;
  message: string;
  startedAt: string | null;
}

export interface BackgroundSyncStatus {
  running: boolean;
  activeWorkers: number;
  p0Count: number;
  p1Count: number;
  p2Count: number;
  inFlightCount: number;
  syncingSelected: number;
}

export interface BrowserSessionInfo {
  chromeAvailable: boolean;
  profileExists: boolean;
  windowOpen: boolean;
  loggedIn?: boolean;
}

export interface MacroRegion {
  id: string;
  name: string;
  provinces: string[];
}

export interface RegionPreset {
  id: string;
  label: string;
  sub: string;
  cityIds: string[];
}

export interface CitySummary {
  id: string;
  name: string;
  enName?: string;
  province: string;
  country: string;
  tier?: number;
  hot?: boolean;
  center: { lat: number; lon: number };
  hubCount: number;
  synced: boolean;
  updatedAt: string | null;
  storeCount: number;
  pricedStoreCount: number;
  offerCount: number;
}

export interface Offer {
  id: string;
  platform: PlatformId;
  cityId: string;
  cityName: string;
  province: string;
  zucheCityId?: string | null;
  storeId: string;
  modelId: string;
  modelName: string;
  normalizedKey: string;
  modelDesc: string;
  nativeGroups: string[];
  dailyPrice: number;
  packagePrice: number;
  totalRentPrice: number;
  rentalDays: number;
  priceDelta: number;
  lowestSeen: number;
  historyCount: number;
  imageUrl: string | null;
  bookable: boolean;
  selfService: boolean;
  storeName: string;
  storeAddress: string;
  district: string;
  lat: number;
  lon: number;
  hours: string;
  is24h: boolean;
  bookingUrl: string;
  pickupWebsite?: number | null;
  pickupAppropriate?: number | null;
  chainFlag?: boolean;
  memberPriced?: boolean;
  category: string;
  bodyStyle: string;
  energyType: string;
  seats: number | null;
  isNewEnergy: boolean;
  isSedan: boolean;
  isSuv: boolean;
  isLuxury: boolean;
  isMpv: boolean;
  isSports: boolean;
  isOffroad: boolean;
  isSpecialty: boolean;
  isJingPlate: boolean;
  isNonJingPlate: boolean;
}

export interface GeoPlace {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lon: number;
}

export interface VehicleModel {
  key: string;
  displayName: string;
  rawNames: string[];
  imageUrl: string | null;
  sampleDesc: string;
  guidePrice?: string | null;
  dcarScore?: number | null;
  specHighlight?: string | null;
  category: string;
  bodyStyle: string;
  energyType: string;
  seats: number | null;
  isNewEnergy: boolean;
  isSedan: boolean;
  isSuv: boolean;
  isLuxury: boolean;
  isMpv: boolean;
  isSports: boolean;
  isOffroad: boolean;
  isSpecialty: boolean;
  hasJingPlate: boolean;
  has24h: boolean;
  hasSelfService: boolean;
  platforms: PlatformId[];
  cities: string[];
  cityIds?: string[];
  staticFile?: string;
  districts: string[];
  storeCount: number;
  offerCount: number;
  minDailyPrice: number;
  maxDailyPrice: number;
  avgDailyPrice: number;
  priceSpread: number;
  minTotalPrice: number;
  nearestKm?: number;
  bestTotalCost?: number;
  bestTotalStoreName?: string;
  cheapestStore: {
    platform: PlatformId;
    cityId: string;
    cityName: string;
    storeId: string;
    storeName: string;
    district: string;
    lat: number;
    lon: number;
  };
  offers: Offer[];
}

export interface StoreSummary {
  platform: PlatformId;
  cityId: string;
  cityName: string;
  province: string;
  storeId: string;
  name: string;
  address: string;
  district: string;
  lat: number;
  lon: number;
  hours: string;
  is24h: boolean;
  selfService: boolean;
  bookingUrl: string;
  pricedModelCount: number;
  minDailyPrice: number | null;
  maxDailyPrice: number | null;
  cheapestModelName: string | null;
  categories?: string[];
  sampleModels?: string;
}

export interface DealCard {
  id: string;
  badge: string;
  accent: 'emerald' | 'amber' | 'blue' | 'rose';
  modelKey: string;
  title: string;
  subtitle: string;
  guidePrice?: string | null;
  specHighlight?: string | null;
  dailyPrice: number;
  imageUrl: string | null;
  platform: PlatformId;
}

export interface AnchorPoint {
  id: string;
  name: string;
  cityId?: string;
  lat: number;
  lon: number;
}

export interface CarSpecTrim {
  carId?: string;
  name: string;
  price: string;
  dealerPrice?: string;
  tags?: string[];
}

export interface CarSpecSection {
  title: string;
  items: [string, string][];
}

export interface CarSpecsResponse {
  key: string;
  displayName: string;
  seriesId: string | null;
  seriesName?: string;
  brandName?: string;
  subBrandName?: string;
  trimName?: string;
  dcarScore?: number | null;
  officialPrice?: string;
  dealerPrice?: string;
  level?: string;
  energy?: string;
  bodyStruct?: string;
  doors?: number | null;
  seats?: number | null;
  bodyStructureType?: string;
  dongchediUrl: string;
  dongchedi3DUrl: string;
  dongchediParamUrl?: string;
  dongchediSearchUrl: string;
  specs: {
    guidePrice?: string;
    dealerPrice?: string;
    dimensions?: string;
    wheelbase?: string;
    drive?: string;
    accel?: string;
    power?: string;
    torque?: string;
    range?: string;
    gearbox?: string;
    suspension?: string;
    dcarScore?: number | null;
  } | null;
  trims?: CarSpecTrim[];
  sections?: CarSpecSection[];
  source?: string;
}

export interface RadarResponse {
  meta: {
    selectedCityIds: string[];
    syncedCityCount?: number;
    totalRegisteredCities?: number;
    pickupTime: string;
    returnTime: string;
    rentalDays: number;
    updatedAt: string | null;
    backgroundSync?: BackgroundSyncStatus;
    platforms: Record<PlatformId, PlatformStatus>;
    ehiSession: BrowserSessionInfo;
    zucheSession: BrowserSessionInfo;
    scanProgress: ScanProgress;
    counts: {
      totalStores: number;
      pricedStores: number;
      uniqueModels: number;
      totalOffers: number;
    };
  };
  macroRegions?: MacroRegion[];
  provinces: string[];
  presets?: RegionPreset[];
  cities: CitySummary[];
  anchors: AnchorPoint[];
  deals: DealCard[];
  models: VehicleModel[];
  stores: StoreSummary[];
}

export type ViewMode = 'models' | 'map';
export type ThemeMode = 'dark' | 'light';
export type CategoryFilter =
  | 'all'
  | 'ev'
  | 'sedan'
  | 'suv'
  | 'luxury'
  | 'mpv'
  | 'sports'
  | 'offroad'
  | 'specialty';
export type SortOption = 'price' | 'totalCost' | 'distance' | 'spread' | 'stores';
export type MapBasemap = 'amap' | 'carto';
