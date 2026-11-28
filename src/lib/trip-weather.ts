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
    const timer = window.setTimeout(() => ctrl.abort(), 2400);
    try {
      const cleanCity = location.split(',')[0].trim();
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=en&format=json`,
        { signal: ctrl.signal },
      );
      if (geoRes.ok) {
        const geoJson = (await geoRes.json()) as {
          results?: Array<{ latitude: number; longitude: number }>;
        };
        const hit = geoJson.results?.[0];
        if (hit) {
          const wxUrl =
            `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}` +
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
