import type { OwnerId } from '../types';
import type { TripDailyForecast } from './persistence';

interface ClimateProfile {
  match: string[];
  label: string;
  /** Monthly mean [highC, lowC] for Jan (0) .. Dec (11) */
  months: Array<[number, number]>;
}

const CLIMATE_ATLAS: ClimateProfile[] = [
  {
    match: ['bellport', 'hampton', 'montauk', 'sag harbor', 'north fork', 'long island', 'fire island'],
    label: 'Bellport, NY',
    months: [[4,-3],[5,-2],[9,1],[14,6],[20,11],[25,16],[28,19],[27,19],[24,15],[18,9],[12,4],[7,0]],
  },
  {
    match: ['new york', 'nyc', 'manhattan', 'brooklyn', 'westchester', 'connecticut', 'greenwich'],
    label: 'New York, NY',
    months: [[4,-2],[6,-1],[10,2],[16,7],[22,13],[27,18],[30,21],[29,20],[25,16],[18,10],[12,5],[7,0]],
  },
  {
    match: ['boston', 'nantucket', 'martha', 'cape cod', 'maine', 'portland me', 'vermont', 'newport'],
    label: 'New England Coast',
    months: [[3,-4],[4,-3],[8,0],[13,5],[19,10],[24,15],[27,18],[27,18],[22,14],[16,8],[11,3],[5,-1]],
  },
  {
    match: ['miami', 'palm beach', 'boca', 'naples fl', 'key west', 'fort lauderdale', 'florida'],
    label: 'South Florida',
    months: [[24,16],[25,17],[26,18],[28,20],[30,23],[31,25],[32,25],[32,26],[31,25],[29,23],[27,20],[25,17]],
  },
  {
    match: ['charleston', 'kiawah', 'savannah', 'hilton head', 'sea island', 'pinehurst', 'carolina'],
    label: 'Coastal Lowcountry',
    months: [[15,5],[17,6],[20,10],[24,13],[28,18],[31,22],[32,24],[31,23],[29,20],[25,14],[20,9],[16,6]],
  },
  {
    match: ['scottsdale', 'phoenix', 'sedona', 'tucson', 'arizona', 'palm springs', 'la quinta'],
    label: 'Desert Southwest',
    months: [[20,8],[22,9],[26,12],[30,15],[35,20],[40,25],[41,28],[40,27],[37,24],[31,18],[24,11],[19,7]],
  },
  {
    match: ['pebble beach', 'carmel', 'monterey', 'big sur', 'half moon', 'bandon'],
    label: 'Monterey Peninsula, CA',
    months: [[15,7],[15,7],[16,8],[16,8],[17,10],[18,11],[19,12],[20,12],[21,12],[20,10],[17,8],[15,7]],
  },
  {
    match: ['san francisco', 'napa', 'sonoma', 'marin', 'bay area', 'silicon valley'],
    label: 'San Francisco Bay, CA',
    months: [[14,8],[16,9],[17,9],[18,10],[19,11],[21,12],[21,12],[22,13],[23,13],[21,12],[17,9],[14,8]],
  },
  {
    match: ['los angeles', 'santa monica', 'malibu', 'santa barbara', 'san diego', 'la jolla', 'california'],
    label: 'Southern California',
    months: [[20,10],[20,10],[21,11],[22,12],[23,14],[25,16],[27,18],[28,18],[27,17],[25,15],[22,12],[19,9]],
  },
  {
    match: ['aspen', 'vail', 'park city', 'jackson hole', 'deer valley', 'tahoe', 'telluride', 'denver'],
    label: 'Mountain West',
    months: [[0,-12],[2,-10],[6,-6],[11,-2],[17,2],[23,6],[26,9],[25,8],[21,4],[14,-2],[5,-8],[0,-12]],
  },
  {
    match: ['chicago', 'minneapolis', 'detroit', 'milwaukee', 'toronto', 'montreal'],
    label: 'Great Lakes / North',
    months: [[0,-7],[2,-5],[8,0],[14,5],[20,11],[26,16],[28,19],[27,18],[23,14],[16,8],[8,2],[2,-4]],
  },
  {
    match: ['austin', 'dallas', 'houston', 'nashville', 'atlanta', 'new orleans'],
    label: 'Southern US',
    months: [[16,5],[18,7],[22,11],[26,15],[30,19],[34,23],[36,24],[36,24],[32,21],[27,15],[21,10],[17,6]],
  },
  {
    match: ['hawaii', 'maui', 'honolulu', 'kauai', 'kona', 'cabo', 'cancun', 'tulum', 'bahamas', 'turks', 'st barths', 'bermuda', 'caribbean'],
    label: 'Tropical Resort',
    months: [[27,20],[27,20],[28,20],[28,21],[29,22],[30,23],[31,24],[31,24],[31,24],[30,23],[29,22],[28,21]],
  },
  {
    match: ['london', 'uk', 'england', 'oxford', 'cotswolds', 'dublin', 'ireland', 'edinburgh', 'scotland', 'st andrews'],
    label: 'United Kingdom & Ireland',
    months: [[8,3],[9,3],[12,4],[15,6],[18,9],[21,12],[23,14],[23,14],[20,12],[15,9],[11,5],[9,3]],
  },
  {
    match: ['paris', 'france', 'amsterdam', 'brussels', 'berlin', 'munich', 'zurich', 'geneva', 'vienna'],
    label: 'Western Europe',
    months: [[7,2],[8,2],[12,5],[16,7],[20,11],[23,14],[26,16],[25,16],[21,13],[16,9],[11,5],[8,3]],
  },
  {
    match: ['rome', 'italy', 'florence', 'milan', 'amalfi', 'positano', 'capri', 'como', 'nice', 'monaco', 'madrid', 'barcelona', 'lisbon', 'portugal', 'spain', 'athens', 'greece'],
    label: 'Mediterranean',
    months: [[13,4],[14,5],[17,7],[20,10],[24,14],[29,18],[32,21],[32,21],[27,17],[22,13],[17,8],[14,5]],
  },
  {
    match: ['tokyo', 'kyoto', 'japan', 'seoul'],
    label: 'Japan',
    months: [[10,2],[11,3],[14,6],[19,11],[24,15],[26,19],[30,23],[31,24],[27,20],[22,15],[17,9],[12,4]],
  },
  {
    match: ['sydney', 'melbourne', 'australia', 'auckland'],
    label: 'Australia / NZ',
    months: [[27,19],[27,19],[25,18],[23,15],[20,12],[18,9],[17,8],[19,9],[21,11],[23,14],[24,16],[26,18]],
  },
];

function wmoToCondition(code: number, highC: number): {
  condition: TripDailyForecast['condition'];
  label: string;
} {
  if (code >= 71 && code <= 77) return { condition: 'snow', label: 'Snow' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
    return { condition: 'rain', label: 'Showers' };
  }
  if (code === 3 || (code >= 45 && code <= 48)) {
    return { condition: 'cloudy', label: 'Overcast' };
  }
  if (code === 1 || code === 2) {
    return { condition: 'partly-cloudy', label: 'Partly Cloudy' };
  }
  if (highC <= 2) return { condition: 'snow', label: 'Crisp & Cold' };
  return { condition: 'sunny', label: 'Sunny' };
}

function parseIsoLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDateRange(startIso: string, endIso: string, maxDays = 14): string[] {
  const s = parseIsoLocal(startIso);
  const e = parseIsoLocal(endIso) ?? s;
  if (!s || !e) return [];
  const start = s <= e ? s : e;
  const end = s <= e ? e : s;
  const out: string[] = [];
  const cur = new Date(start.getTime());
  while (cur <= end && out.length < maxDays) {
    out.push(toIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function estimateClimatology(location: string, dates: string[]): TripDailyForecast[] {
  const q = location.trim().toLowerCase();
  const matched =
    CLIMATE_ATLAS.find((p) => p.match.some((kw) => q.includes(kw))) ?? CLIMATE_ATLAS[1];

  return dates.map((iso, idx) => {
    const dt = parseIsoLocal(iso) ?? new Date();
    const mIdx = dt.getMonth();
    const nextIdx = (mIdx + 1) % 12;
    const frac = (dt.getDate() - 1) / 30;
    const baseHigh = matched.months[mIdx][0] * (1 - frac) + matched.months[nextIdx][0] * frac;
    const baseLow = matched.months[mIdx][1] * (1 - frac) + matched.months[nextIdx][1] * frac;

    const h = hashSeed(`${q}_${iso}_${idx}`);
    const wave = Math.sin(idx * 1.35 + (h % 7)) * 1.8 + (((h >> 3) % 5) - 2) * 0.4;
    const highC = Math.round((baseHigh + wave) * 10) / 10;
    const lowC = Math.round((baseLow + wave * 0.7) * 10) / 10;

    const mod = h % 10;
    const condition: TripDailyForecast['condition'] =
      highC <= 1 && mod < 3
        ? 'snow'
        : mod === 0 || mod === 5
          ? 'rain'
          : mod <= 4
            ? 'partly-cloudy'
            : mod === 8
              ? 'cloudy'
              : 'sunny';

    const label =
      condition === 'snow'
        ? 'Snow Showers'
        : condition === 'rain'
          ? 'Passing Showers'
          : condition === 'cloudy'
            ? 'Mostly Cloudy'
            : condition === 'partly-cloudy'
              ? 'Partly Sunny'
              : 'Sunny';

    return { date: iso, highC, lowC, condition, label };
  });
}

export interface CityDestinationOption {
  label: string;
  subtitle: string;
  keywords?: string;
  lat?: number;
  lon?: number;
  featured?: boolean;
}

const US_STATE_ABBR: Record<string, string> = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA',
  Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA',
  Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA',
  Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD',
  Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO',
  Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ',
  'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH',
  Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC',
  'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT',
  Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY',
  'District of Columbia': 'DC',
};

export const CURATED_DESTINATIONS: CityDestinationOption[] = [
  // Featured quick-select destinations (shown immediately on dropdown open)
  { label: 'Bellport, NY', subtitle: 'Long Island · United States', keywords: 'hamptons south shore isp', lat: 40.7557, lon: -72.9393, featured: true },
  { label: 'New York, NY', subtitle: 'New York · United States', keywords: 'nyc manhattan brooklyn jfk lga ewr', lat: 40.7128, lon: -74.006, featured: true },
  { label: 'London, United Kingdom', subtitle: 'England · United Kingdom', keywords: 'uk lhr lgw', lat: 51.5074, lon: -0.1278, featured: true },
  { label: 'Miami, FL', subtitle: 'South Florida · United States', keywords: 'miami beach south beach mia', lat: 25.7617, lon: -80.1918, featured: true },
  { label: 'Palm Beach, FL', subtitle: 'Florida · United States', keywords: 'west palm boca pbi', lat: 26.7056, lon: -80.0364, featured: true },
  { label: 'Charleston, SC', subtitle: 'Lowcountry · United States', keywords: 'kiawah chs', lat: 32.7765, lon: -79.9311, featured: true },
  { label: 'Scottsdale, AZ', subtitle: 'Desert Southwest · United States', keywords: 'phoenix phx golf', lat: 33.4942, lon: -111.9261, featured: true },
  { label: 'Boston, MA', subtitle: 'New England · United States', keywords: 'bos cambridge', lat: 42.3601, lon: -71.0589, featured: true },
  { label: 'Nantucket, MA', subtitle: 'Cape & Islands · United States', keywords: 'ack cape cod', lat: 41.2835, lon: -70.0995, featured: true },
  { label: 'San Francisco, CA', subtitle: 'Bay Area · United States', keywords: 'sfo marin', lat: 37.7749, lon: -122.4194, featured: true },
  { label: 'Pebble Beach, CA', subtitle: 'Monterey Peninsula · United States', keywords: 'carmel monterey golf mry', lat: 36.5668, lon: -121.9486, featured: true },
  { label: 'Los Angeles, CA', subtitle: 'Southern California · United States', keywords: 'lax santa monica malibu beverly hills', lat: 34.0522, lon: -118.2437, featured: true },
  { label: 'Aspen, CO', subtitle: 'Rocky Mountains · United States', keywords: 'ase ski snowmass', lat: 39.1911, lon: -106.8175, featured: true },
  { label: 'Chicago, IL', subtitle: 'Illinois · United States', keywords: 'ord mdw', lat: 41.8781, lon: -87.6298, featured: true },
  { label: 'Austin, TX', subtitle: 'Texas · United States', keywords: 'aus', lat: 30.2672, lon: -97.7431, featured: true },
  { label: 'Paris, France', subtitle: 'Île-de-France · France', keywords: 'cdg ory', lat: 48.8566, lon: 2.3522, featured: true },
  { label: 'Rome, Italy', subtitle: 'Lazio · Italy', keywords: 'fco italia', lat: 41.9028, lon: 12.4964, featured: true },
  { label: 'Barcelona, Spain', subtitle: 'Catalonia · Spain', keywords: 'bcn', lat: 41.3874, lon: 2.1686, featured: true },
  { label: 'Toronto, Canada', subtitle: 'Ontario · Canada', keywords: 'yyz', lat: 43.6532, lon: -79.3832, featured: true },
  { label: 'Tokyo, Japan', subtitle: 'Kanto · Japan', keywords: 'hnd nrt', lat: 35.6762, lon: 139.6503, featured: true },

  // Additional Northeast, Hamptons, Upstate & New England
  { label: 'Sag Harbor, NY', subtitle: 'The Hamptons · United States', keywords: 'hamptons east end', lat: 40.9979, lon: -72.2926 },
  { label: 'East Hampton, NY', subtitle: 'The Hamptons · United States', keywords: 'hamptons wainscott amagansett', lat: 40.9634, lon: -72.1848 },
  { label: 'Southampton, NY', subtitle: 'The Hamptons · United States', keywords: 'hamptons bridgehampton water mill', lat: 40.8843, lon: -72.3895 },
  { label: 'Montauk, NY', subtitle: 'The Hamptons · United States', keywords: 'hamptons mtk', lat: 41.0359, lon: -71.9545 },
  { label: 'Greenport, NY', subtitle: 'North Fork · United States', keywords: 'north fork long island', lat: 41.1034, lon: -72.3593 },
  { label: 'New Paltz, NY', subtitle: 'Hudson Valley · United States', keywords: 'mohonk hudson valley catskills', lat: 41.7476, lon: -74.0868 },
  { label: 'Hudson, NY', subtitle: 'Hudson Valley · United States', keywords: 'upstate rhinebeck', lat: 42.2529, lon: -73.791 },
  { label: 'Lake Placid, NY', subtitle: 'Adirondacks · United States', keywords: 'adirondacks upstate', lat: 44.2795, lon: -73.9799 },
  { label: 'Greenwich, CT', subtitle: 'Connecticut · United States', keywords: 'fairfield westchester', lat: 41.0262, lon: -73.6282 },
  { label: 'Newport, RI', subtitle: 'Rhode Island · United States', keywords: 'new england coast', lat: 41.4901, lon: -71.3128 },
  { label: 'Martha’s Vineyard, MA', subtitle: 'Cape & Islands · United States', keywords: 'mvy edgartown', lat: 41.3805, lon: -70.6455 },
  { label: 'Chatham, MA', subtitle: 'Cape Cod · United States', keywords: 'cape cod hyannis', lat: 41.6821, lon: -69.9598 },
  { label: 'Portland, ME', subtitle: 'Maine · United States', keywords: 'pwm kennebunkport', lat: 43.6591, lon: -70.2568 },
  { label: 'Stowe, VT', subtitle: 'Vermont · United States', keywords: 'burlington woodstock ski', lat: 44.4654, lon: -72.6874 },
  { label: 'Philadelphia, PA', subtitle: 'Pennsylvania · United States', keywords: 'phl', lat: 39.9526, lon: -75.1652 },
  { label: 'Washington, DC', subtitle: 'District of Columbia · United States', keywords: 'dca iad', lat: 38.9072, lon: -77.0369 },

  // Southeast, Florida & Golf Destinations
  { label: 'Naples, FL', subtitle: 'Gulf Coast · United States', keywords: 'rsw marco island', lat: 26.142, lon: -81.7948 },
  { label: 'Key West, FL', subtitle: 'Florida Keys · United States', keywords: 'eyw', lat: 24.5551, lon: -81.78 },
  { label: 'Orlando, FL', subtitle: 'Florida · United States', keywords: 'mco', lat: 28.5383, lon: -81.3792 },
  { label: 'Tampa, FL', subtitle: 'Florida · United States', keywords: 'tpa st petersburg sarasota', lat: 27.9506, lon: -82.4572 },
  { label: 'Kiawah Island, SC', subtitle: 'South Carolina · United States', keywords: 'ocean course golf charleston', lat: 32.6082, lon: -80.0848 },
  { label: 'Hilton Head, SC', subtitle: 'South Carolina · United States', keywords: 'harbour town golf savannah', lat: 32.2163, lon: -80.7526 },
  { label: 'Savannah, GA', subtitle: 'Georgia · United States', keywords: 'sav sea island', lat: 32.0809, lon: -81.0912 },
  { label: 'Atlanta, GA', subtitle: 'Georgia · United States', keywords: 'atl augusta', lat: 33.749, lon: -84.388 },
  { label: 'Pinehurst, NC', subtitle: 'North Carolina · United States', keywords: 'golf southern pines', lat: 35.1954, lon: -79.4695 },
  { label: 'Asheville, NC', subtitle: 'Blue Ridge · United States', keywords: 'roaring gap blue ridge mountains', lat: 35.5951, lon: -82.5515 },
  { label: 'Nashville, TN', subtitle: 'Tennessee · United States', keywords: 'bna', lat: 36.1627, lon: -86.7816 },
  { label: 'New Orleans, LA', subtitle: 'Louisiana · United States', keywords: 'msy', lat: 29.9511, lon: -90.0715 },

  // Texas, Midwest & Mountain West
  { label: 'Dallas, TX', subtitle: 'Texas · United States', keywords: 'dfw dal', lat: 32.7767, lon: -96.797 },
  { label: 'Houston, TX', subtitle: 'Texas · United States', keywords: 'iah hou', lat: 29.7604, lon: -95.3698 },
  { label: 'Minneapolis, MN', subtitle: 'Minnesota · United States', keywords: 'msp', lat: 44.9778, lon: -93.265 },
  { label: 'Denver, CO', subtitle: 'Colorado · United States', keywords: 'den boulder', lat: 39.7392, lon: -104.9903 },
  { label: 'Vail, CO', subtitle: 'Rocky Mountains · United States', keywords: 'beaver creek ski', lat: 39.6403, lon: -106.3742 },
  { label: 'Telluride, CO', subtitle: 'Rocky Mountains · United States', keywords: 'ski colorado', lat: 37.9375, lon: -107.8123 },
  { label: 'Park City, UT', subtitle: 'Wasatch Range · United States', keywords: 'slc deer valley salt lake ski', lat: 40.6461, lon: -111.498 },
  { label: 'Jackson Hole, WY', subtitle: 'Grand Tetons · United States', keywords: 'jac wyoming ski', lat: 43.4799, lon: -110.7624 },
  { label: 'Sun Valley, ID', subtitle: 'Idaho · United States', keywords: 'ketchum ski', lat: 43.6971, lon: -114.3517 },
  { label: 'Sedona, AZ', subtitle: 'Red Rock Country · United States', keywords: 'arizona flagstaff', lat: 34.8697, lon: -111.761 },
  { label: 'Las Vegas, NV', subtitle: 'Nevada · United States', keywords: 'las', lat: 36.1699, lon: -115.1398 },

  // West Coast & Hawaii
  { label: 'Napa Valley, CA', subtitle: 'Wine Country · United States', keywords: 'sonoma healdsburg st helena', lat: 38.2975, lon: -122.2869 },
  { label: 'Lake Tahoe, CA', subtitle: 'Sierra Nevada · United States', keywords: 'truckee ski', lat: 39.0968, lon: -120.0324 },
  { label: 'Santa Barbara, CA', subtitle: 'Central Coast · United States', keywords: 'montecito sba', lat: 34.4208, lon: -119.6982 },
  { label: 'Palm Springs, CA', subtitle: 'Coachella Valley · United States', keywords: 'psp la quinta desert golf', lat: 33.8303, lon: -116.5453 },
  { label: 'San Diego, CA', subtitle: 'Southern California · United States', keywords: 'san la jolla coronado torrey pines', lat: 32.7157, lon: -117.1611 },
  { label: 'Bandon, OR', subtitle: 'Oregon Coast · United States', keywords: 'bandon dunes golf', lat: 43.119, lon: -124.4084 },
  { label: 'Portland, OR', subtitle: 'Oregon · United States', keywords: 'pdx', lat: 45.5152, lon: -122.6784 },
  { label: 'Seattle, WA', subtitle: 'Washington · United States', keywords: 'sea', lat: 47.6062, lon: -122.3321 },
  { label: 'Maui, HI', subtitle: 'Hawaii · United States', keywords: 'ogg wailea kapalua lahaina', lat: 20.7984, lon: -156.3319 },
  { label: 'Honolulu, HI', subtitle: 'Oahu · United States', keywords: 'hnl waikiki', lat: 21.3069, lon: -157.8583 },
  { label: 'Kauai, HI', subtitle: 'Hawaii · United States', keywords: 'lih hanalei poipu', lat: 22.0964, lon: -159.5261 },

  // Canada, Mexico & Caribbean
  { label: 'Vancouver, Canada', subtitle: 'British Columbia · Canada', keywords: 'yvr whistler', lat: 49.2827, lon: -123.1207 },
  { label: 'Montreal, Canada', subtitle: 'Quebec · Canada', keywords: 'yul', lat: 45.5017, lon: -73.5673 },
  { label: 'Banff, Canada', subtitle: 'Alberta · Canada', keywords: 'calgary yyc canadian rockies', lat: 51.1784, lon: -115.5708 },
  { label: 'Cabo San Lucas, Mexico', subtitle: 'Baja California Sur · Mexico', keywords: 'los cabos sjd', lat: 22.8905, lon: -109.9167 },
  { label: 'Mexico City, Mexico', subtitle: 'CDMX · Mexico', keywords: 'mex cdmx', lat: 19.4326, lon: -99.1332 },
  { label: 'Cancun, Mexico', subtitle: 'Riviera Maya · Mexico', keywords: 'cun tulum mayakoba', lat: 21.1619, lon: -86.8515 },
  { label: 'Nassau, Bahamas', subtitle: 'New Providence · Bahamas', keywords: 'nas caribbean', lat: 25.0443, lon: -77.3504 },
  { label: 'Providenciales, Turks & Caicos', subtitle: 'Turks & Caicos Islands', keywords: 'pls grace bay caribbean', lat: 21.7738, lon: -72.2659 },
  { label: 'Gustavia, St. Barts', subtitle: 'Saint Barthélemy · Caribbean', keywords: 'st barths sbh', lat: 17.8962, lon: -62.8498 },
  { label: 'Hamilton, Bermuda', subtitle: 'Bermuda', keywords: 'bda golf', lat: 32.2949, lon: -64.7814 },

  // Europe, UK & International
  { label: 'Edinburgh, Scotland', subtitle: 'Scotland · United Kingdom', keywords: 'edi st andrews golf uk', lat: 55.9533, lon: -3.1883 },
  { label: 'St Andrews, Scotland', subtitle: 'Fife · United Kingdom', keywords: 'old course golf scotland', lat: 56.3398, lon: -2.7967 },
  { label: 'Dublin, Ireland', subtitle: 'Leinster · Ireland', keywords: 'dub', lat: 53.3498, lon: -6.2603 },
  { label: 'Nice, France', subtitle: 'French Riviera · France', keywords: 'nce cannes antibes monaco cote dazur', lat: 43.7102, lon: 7.262 },
  { label: 'Milan, Italy', subtitle: 'Lombardy · Italy', keywords: 'mxp lin lake como', lat: 45.4642, lon: 9.19 },
  { label: 'Florence, Italy', subtitle: 'Tuscany · Italy', keywords: 'flr tuscany', lat: 43.7696, lon: 11.2558 },
  { label: 'Amalfi, Italy', subtitle: 'Campania · Italy', keywords: 'positano capri sorrento naples', lat: 40.634, lon: 14.6027 },
  { label: 'Madrid, Spain', subtitle: 'Community of Madrid · Spain', keywords: 'mad', lat: 40.4168, lon: -3.7038 },
  { label: 'Lisbon, Portugal', subtitle: 'Estremadura · Portugal', keywords: 'lis cascais algarve', lat: 38.7223, lon: -9.1393 },
  { label: 'Amsterdam, Netherlands', subtitle: 'North Holland · Netherlands', keywords: 'ams', lat: 52.3676, lon: 4.9041 },
  { label: 'Zurich, Switzerland', subtitle: 'Zurich · Switzerland', keywords: 'zrh geneva alps', lat: 47.3769, lon: 8.5417 },
  { label: 'Munich, Germany', subtitle: 'Bavaria · Germany', keywords: 'muc berlin', lat: 48.1351, lon: 11.582 },
  { label: 'Athens, Greece', subtitle: 'Attica · Greece', keywords: 'ath santorini mykonos', lat: 37.9838, lon: 23.7275 },
  { label: 'Kyoto, Japan', subtitle: 'Kansai · Japan', keywords: 'osaka kix', lat: 35.0116, lon: 135.7681 },
  { label: 'Sydney, Australia', subtitle: 'New South Wales · Australia', keywords: 'syd melbourne', lat: -33.8688, lon: 151.2093 },
];

const CITY_COORDS_CACHE = new Map<string, { lat: number; lon: number }>(
  CURATED_DESTINATIONS.filter((d) => d.lat !== undefined && d.lon !== undefined).map((d) => [
    d.label.toLowerCase(),
    { lat: d.lat!, lon: d.lon! },
  ]),
);

export function rememberCityCoords(label: string, lat?: number, lon?: number): void {
  if (!label.trim() || lat === undefined || lon === undefined) return;
  CITY_COORDS_CACHE.set(label.trim().toLowerCase(), { lat, lon });
}

export function getLocalCitySuggestions(
  query: string,
  extraSavedLocations: string[] = [],
  limit = 12,
): CityDestinationOption[] {
  const q = query.trim().toLowerCase();
  const seen = new Set<string>();
  const out: CityDestinationOption[] = [];

  if (!q) {
    for (const raw of extraSavedLocations) {
      const clean = raw.trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      const curated = CURATED_DESTINATIONS.find((c) => c.label.toLowerCase() === key);
      out.push(
        curated ?? {
          label: clean,
          subtitle: 'Recent trip destination',
        },
      );
    }
    for (const item of CURATED_DESTINATIONS) {
      if (!item.featured) continue;
      const key = item.label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= limit) break;
    }
    return out;
  }

  const scored: Array<{ opt: CityDestinationOption; score: number }> = [];
  for (const opt of CURATED_DESTINATIONS) {
    const lbl = opt.label.toLowerCase();
    const cityOnly = lbl.split(',')[0].trim();
    const sub = opt.subtitle.toLowerCase();
    const kw = (opt.keywords ?? '').toLowerCase();

    let score = 0;
    if (cityOnly === q || lbl === q) score = 120;
    else if (cityOnly.startsWith(q)) score = 100;
    else if (lbl.startsWith(q)) score = 92;
    else if (cityOnly.split(/[\s-]+/).some((w) => w.startsWith(q))) score = 84;
    else if (lbl.includes(q)) score = 72;
    else if (kw.split(/\s+/).some((w) => w.startsWith(q))) score = 66;
    else if (sub.includes(q)) score = 54;

    if (score > 0) {
      if (opt.featured) score += 2;
      scored.push({ opt, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.opt.label.localeCompare(b.opt.label));
  for (const s of scored) {
    const key = s.opt.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s.opt);
    if (out.length >= limit) break;
  }
  return out;
}

export async function searchWorldwideCities(
  query: string,
  signal?: AbortSignal,
): Promise<CityDestinationOption[]> {
  const cleanCity = query.split(',')[0].trim();
  if (cleanCity.length < 2) return [];
  const qualifier = query.includes(',') ? query.split(',').slice(1).join(' ').trim().toLowerCase() : '';

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=10&language=en&format=json`,
      { signal },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        country_code?: string;
        latitude: number;
        longitude: number;
      }>;
    };

    const seen = new Set<string>();
    const results: CityDestinationOption[] = [];
    for (const r of data.results ?? []) {
      const isUS = r.country_code === 'US' || r.country === 'United States';
      const stAbbr = r.admin1 ? US_STATE_ABBR[r.admin1] : undefined;
      const label = isUS && stAbbr
        ? `${r.name}, ${stAbbr}`
        : r.country
          ? `${r.name}, ${r.country}`
          : r.name;
      const subtitle = [r.admin1, r.country].filter(Boolean).join(' · ') || 'Worldwide destination';

      if (qualifier) {
        const hay = `${label} ${subtitle} ${r.country_code ?? ''}`.toLowerCase();
        if (!hay.includes(qualifier)) continue;
      }

      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      rememberCityCoords(label, r.latitude, r.longitude);
      results.push({
        label,
        subtitle,
        lat: r.latitude,
        lon: r.longitude,
      });
      if (results.length >= 8) break;
    }
    return results;
  } catch {
    return [];
  }
}

export async function fetchOrEstimateTripWeather(
  location: string,
  startDate: string,
  endDate: string,
): Promise<{
  days: TripDailyForecast[];
  source: 'live' | 'seasonal';
}> {
  const dates = buildDateRange(startDate, endDate, 14);
  if (!location.trim() || dates.length === 0) {
    return { days: [], source: 'seasonal' };
  }

  // Check if dates are within the 15-day live weather forecast window
  const now = new Date();
  const minLive = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const maxLive = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 15);
  const firstDt = parseIsoLocal(dates[0]);
  const lastDt = parseIsoLocal(dates[dates.length - 1]);

  if (firstDt && lastDt && firstDt >= minLive && lastDt <= maxLive) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 2600);
    try {
      const normKey = location.trim().toLowerCase();
      let coords = CITY_COORDS_CACHE.get(normKey);
      if (!coords) {
        const localHit = CURATED_DESTINATIONS.find(
          (c) =>
            c.label.toLowerCase() === normKey ||
            c.label.split(',')[0].trim().toLowerCase() === normKey,
        );
        if (localHit?.lat !== undefined && localHit?.lon !== undefined) {
          coords = { lat: localHit.lat, lon: localHit.lon };
        }
      }
      if (!coords) {
        const found = await searchWorldwideCities(location, ctrl.signal);
        if (found[0]?.lat !== undefined && found[0]?.lon !== undefined) {
          coords = { lat: found[0].lat, lon: found[0].lon };
        }
      }

      if (coords) {
        const wxUrl =
          `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
          `&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto` +
          `&start_date=${dates[0]}&end_date=${dates[dates.length - 1]}`;
        const wxRes = await fetch(wxUrl, { signal: ctrl.signal });
        if (wxRes.ok) {
          const wxJson = (await wxRes.json()) as {
            daily?: {
              time?: string[];
              temperature_2m_max?: number[];
              temperature_2m_min?: number[];
              weathercode?: number[];
            };
          };
          const times = wxJson.daily?.time ?? [];
          const highs = wxJson.daily?.temperature_2m_max ?? [];
          const lows = wxJson.daily?.temperature_2m_min ?? [];
          const codes = wxJson.daily?.weathercode ?? [];
          if (times.length > 0) {
            window.clearTimeout(timer);
            const liveDays: TripDailyForecast[] = times.map((t, i) => {
              const hc = highs[i] ?? 18;
              const lc = lows[i] ?? 10;
              const mapped = wmoToCondition(codes[i] ?? 0, hc);
              return {
                date: t,
                highC: hc,
                lowC: lc,
                condition: mapped.condition,
                label: mapped.label,
              };
            });
            return { days: liveDays, source: 'live' };
          }
        }
      }
    } catch {
      // Fall through cleanly to seasonal climatology if offline or CSP-restricted
    } finally {
      window.clearTimeout(timer);
    }
  }

  return {
    days: estimateClimatology(location, dates),
    source: 'seasonal',
  };
}

/**
 * Formats temperature in °C for Briar and °F for Robbie!
 */
export function convertTempForOwner(celsius: number, owner: OwnerId): number {
  return owner === 'briar' ? Math.round(celsius) : Math.round((celsius * 9) / 5 + 32);
}

export function ownerTempUnit(owner: OwnerId): '°C' | '°F' {
  return owner === 'briar' ? '°C' : '°F';
}

export function formatShortForecastDay(iso: string): string {
  const d = parseIsoLocal(iso);
  if (!d) return iso;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
