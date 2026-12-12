import type {
  BriarInterviewSession,
  ClosetItem,
  EmailApprovalStatus,
  OwnerId,
  PrimaryView,
} from '../types';
import type { OwnerColorPalette } from './best-colors';

export type OutfitOccasion = 'Work' | 'Weekend' | 'Golf' | 'Date Night' | 'Bellport';

export interface SavedOutfit {
  id: string;
  name: string;
  occasion: OutfitOccasion;
  slots: Record<string, string | null>;
  styling?: Record<string, string>;
  fit: 'slim' | 'tailored' | 'relaxed';
  createdAt: string;
  updatedAt?: string;
}

export interface TripDailyForecast {
  date: string;
  highC: number;
  lowC: number;
  condition: 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'snow';
  label: string;
}

export type TripFormalityVibe =
  | 'Mixed'
  | 'Relaxed'
  | 'Smart Casual'
  | 'Business / Formal'
  | 'Active / Golf';

export type TripClimateChoice = 'Auto' | 'Warm' | 'Mild' | 'Cold';

export type TripOutfitCategory =
  | 'casual'
  | 'smart-casual'
  | 'formal'
  | 'swim'
  | 'active';

export type TripOutfitCounts = Partial<Record<TripOutfitCategory, number>>;

export interface TripPlannedOutfit {
  id: string;
  label: string;
  dayIndex?: number;
  category?: TripOutfitCategory;
  itemIds: string[];
  note?: string;
}

export interface PackingTrip {
  id: string;
  name: string;
  nights: number;
  days?: number;
  outfitsNeeded?: number;
  outfitCounts?: TripOutfitCounts;
  location?: string;
  startDate?: string;
  endDate?: string;
  forecast?: TripDailyForecast[];
  forecastSource?: 'live' | 'seasonal';
  vibe?: TripFormalityVibe;
  climateOverride?: TripClimateChoice;
  pinnedIds?: string[];
  assistantPrompt?: string;
  lastSummary?: string;
  outfits?: TripPlannedOutfit[];
  itemIds: string[];
  packedIds: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface OwnerOverlayState {
  itemPatches: Record<string, Partial<ClosetItem>>;
  deletedIds: string[];
  archivedIds: string[];
  archivedStamps?: Record<string, { archived: boolean; updatedAt: string }>;
  deletedOutfitIds?: string[];
  deletedTripIds?: string[];
  emailStatuses: Record<string, EmailApprovalStatus>;
  savedOutfits: SavedOutfit[];
  rejectedOutfitSignatures: string[];
  trips: PackingTrip[];
  paletteOverride: OwnerColorPalette | null;
  activeSlots: Record<string, string | null>;
  slotStyling?: Record<string, string>;
  glassesOn?: boolean;
  ponytailOn?: boolean;
  interviewSessions?: BriarInterviewSession[];
  fit: 'slim' | 'tailored' | 'relaxed';
  notes: string;
  updatedAt?: string;
}

export interface PersistentAppOverlay {
  schemaVersion: 1;
  headOnMigratedV8?: boolean;
  tripsCleanedV9?: boolean;
  outfitBuilderFirstV10?: boolean;
  emptyAvatarDefaultV11?: boolean;
  starterOutfitsSeededV12?: boolean;
  packingListDemoSeededV53?: boolean;
  briarCapsuleSeededV57?: boolean;
  briarCapsuleSeededV58?: boolean;
  activeOwner: OwnerId;
  activeView: PrimaryView;
  privacyBlur: boolean;
  darkMode: boolean;
  updatedAt: string;
  owners: Record<OwnerId, OwnerOverlayState>;
}

const LS_KEY = 'vc_persistent_overlay_v1';
const IDB_NAME = 'VirtualClosetUserDB';
const IDB_STORE = 'owner_media_v1';
const SUGGESTED_TRIP_IDS = new Set([
  'trip-bellport',
  'trip-golf',
  'trip-work',
  'briar-trip-bellport',
]);

export const EMPTY_ACTIVE_SLOTS: Record<string, string | null> = {
  top: null,
  outer: null,
  bottom: null,
  shoes: null,
  eyewear: null,
  belt: null,
  watch: null,
  neckwear: null,
  hat: null,
  gloves: null,
};

function emptyOwnerOverlay(
  defaultSlots: Record<string, string | null>,
  defaultTrips: PackingTrip[],
): OwnerOverlayState {
  return {
    itemPatches: {},
    deletedIds: [],
    archivedIds: [],
    emailStatuses: {},
    savedOutfits: [],
    rejectedOutfitSignatures: [],
    trips: defaultTrips,
    paletteOverride: null,
    activeSlots: defaultSlots,
    slotStyling: {},
    glassesOn: false,
    ponytailOn: false,
    interviewSessions: [],
    fit: 'tailored',
    notes: '',
  };
}

const DEFAULT_STARTER_OUTFITS: Record<OwnerId, SavedOutfit[]> = {
  briar: [
    {
      id: 'starter-briar-work-blazer',
      name: 'Navy Blazer + Sézane Knit + Chelsea Boots',
      occasion: 'Work',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9273',
        outer: 'briar-9377',
        bottom: 'briar-9143',
        shoes: 'briar-9522',
      },
      styling: {},
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:00.000Z',
    },
    {
      id: 'starter-briar-weekend-rose',
      name: 'Dusty Rose Cardigan + Striped Trousers',
      occasion: 'Weekend',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9272',
        outer: 'briar-9341',
        bottom: 'briar-9142',
        shoes: 'briar-9516',
      },
      styling: {},
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:01.000Z',
    },
    {
      id: 'starter-briar-moto-knot',
      name: 'Floral Midi + Moto Jacket (Knotted Scarf)',
      occasion: 'Date Night',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9418',
        outer: 'briar-9372',
        neckwear: 'briar-9567',
        shoes: 'briar-9526',
      },
      styling: { neckwear: 'classic-knot' },
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:02.000Z',
    },
    {
      id: 'starter-briar-moto-drape',
      name: 'Floral Midi + Moto Jacket (Draped Scarf)',
      occasion: 'Date Night',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'briar-9418',
        outer: 'briar-9372',
        neckwear: 'briar-9567',
        shoes: 'briar-9526',
      },
      styling: { neckwear: 'loose-drape' },
      fit: 'tailored',
      createdAt: '2026-12-04T00:00:03.000Z',
    },
  ],
  robbie: [
    {
      id: 'starter-robbie-corduroy',
      name: 'Brown Corduroy Coat + Blue Gingham + Slim Jeans',
      occasion: 'Date Night',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        top: 'drive-8934',
        outer: 'drive-8876',
        bottom: 'drive-8840',
        shoes: 'drive-9039',
      },
      styling: {},
      fit: 'slim',
      createdAt: '2026-12-04T00:00:00.000Z',
    },
    {
      id: 'starter-robbie-olive-merino',
      name: 'Olive Merino Crewneck + Tan Chinos',
      occasion: 'Weekend',
      slots: {
        ...EMPTY_ACTIVE_SLOTS,
        outer: 'drive-9111',
        bottom: 'drive-8768',
        shoes: 'drive-9040',
      },
      styling: {},
      fit: 'slim',
      createdAt: '2026-12-04T00:00:01.000Z',
    },
  ],
};

const ROBBIE_IMPORTED_PACKING_LIST_TRIP: PackingTrip = {
  id: 'trip-imported-7day-example',
  name: '7-Day Warm Weather Trip',
  days: 7,
  nights: 6,
  outfitsNeeded: 13,
  climateOverride: 'Warm',
  vibe: 'Mixed',
  pinnedIds: [],
  lastSummary:
    'Built from your uploaded packing list (22 pieces · skipped Underwear x7): Sandals, Vivaia sneakers, Baseball hat, Sunglasses, Polos ×3, T-shirts ×3, Shorts ×5, Bathing suits ×3, Long pants ×2, Light sweater, Light sweatshirt. Tap ⇄ on any tile to swap it.',
  itemIds: [
    'drive-9069',
    'vivaia-urban-mesh-white',
    'drive-9023',
    'drive-9035',
    'drive-8763',
    'drive-8958',
    'drive-8764',
    'drive-8817',
    'drive-8811',
    'drive-8809',
    'drive-8770',
    'drive-8771',
    'drive-8984',
    'drive-8982',
    'drive-8976',
    'drive-8985',
    'drive-8997',
    'drive-8989',
    'drive-8768',
    'drive-8769',
    'drive-9111',
    'drive-9011',
  ],
  packedIds: [],
  outfits: [
    {
      id: 'imp-demo-1-day',
      dayIndex: 1,
      category: 'casual',
      label: 'Day 1 · Daytime',
      itemIds: ['drive-8763', 'drive-8771', 'vivaia-urban-mesh-white', 'drive-9035', 'drive-9023'],
      note: 'Beige Knit Polo + Navy Chino Shorts',
    },
    {
      id: 'imp-demo-1-swim',
      dayIndex: 1,
      category: 'swim',
      label: 'Pool / Beach #1',
      itemIds: ['drive-8985', 'drive-8817', 'drive-9035'],
      note: 'Navy White Striped Swim Trunks · Barefoot',
    },
    {
      id: 'imp-demo-2-day',
      dayIndex: 2,
      category: 'casual',
      label: 'Day 2 · Daytime',
      itemIds: ['drive-8958', 'drive-8770', 'vivaia-urban-mesh-white', 'drive-9035'],
      note: 'Vintage Blue Polo + Tan Chino Shorts',
    },
    {
      id: 'imp-demo-2-eve',
      dayIndex: 2,
      category: 'smart-casual',
      label: 'Evening / Dinner #1',
      itemIds: ['drive-8817', 'drive-9111', 'drive-8768', 'vivaia-urban-mesh-white'],
      note: 'Italian Merino Light Sweater + Tan Chinos',
    },
    {
      id: 'imp-demo-3-day',
      dayIndex: 3,
      category: 'casual',
      label: 'Day 3 · Daytime',
      itemIds: ['drive-8817', 'drive-8982', 'vivaia-urban-mesh-white', 'drive-9035', 'drive-9023'],
      note: 'White Crewneck T-Shirt + Olive Technical Shorts',
    },
    {
      id: 'imp-demo-3-swim',
      dayIndex: 3,
      category: 'swim',
      label: 'Pool / Beach #2',
      itemIds: ['drive-8997', 'drive-8811', 'drive-9035'],
      note: 'Mint Green Performance Swim Trunks · Barefoot',
    },
    {
      id: 'imp-demo-4-day',
      dayIndex: 4,
      category: 'casual',
      label: 'Day 4 · Daytime',
      itemIds: ['drive-8764', 'drive-8976', 'vivaia-urban-mesh-white', 'drive-9035'],
      note: 'Olive Green Polo + White Pineapple Shorts',
    },
    {
      id: 'imp-demo-4-eve',
      dayIndex: 4,
      category: 'smart-casual',
      label: 'Evening / Dinner #2',
      itemIds: ['drive-8809', 'drive-9011', 'drive-8769', 'vivaia-urban-mesh-white'],
      note: 'Navy Light Sweatshirt + Grey Chinos',
    },
    {
      id: 'imp-demo-5-day',
      dayIndex: 5,
      category: 'casual',
      label: 'Day 5 · Daytime',
      itemIds: ['drive-8811', 'drive-8984', 'vivaia-urban-mesh-white', 'drive-9035', 'drive-9023'],
      note: 'Heather Grey T-Shirt + Slate Blue Chino Shorts',
    },
    {
      id: 'imp-demo-5-swim',
      dayIndex: 5,
      category: 'swim',
      label: 'Pool / Beach #3',
      itemIds: ['drive-8989', 'drive-8817', 'drive-9035'],
      note: 'Pink Palm Leaf Swim Trunks · Barefoot',
    },
    {
      id: 'imp-demo-6-day',
      dayIndex: 6,
      category: 'casual',
      label: 'Day 6 · Daytime',
      itemIds: ['drive-8809', 'drive-8770', 'vivaia-urban-mesh-white', 'drive-9035'],
      note: 'Light Blue T-Shirt + Tan Chino Shorts',
    },
    {
      id: 'imp-demo-6-eve',
      dayIndex: 6,
      category: 'smart-casual',
      label: 'Evening / Dinner #3',
      itemIds: ['drive-8958', 'drive-9111', 'drive-8769', 'vivaia-urban-mesh-white'],
      note: 'Vintage Blue Polo + Italian Merino Sweater + Grey Chinos',
    },
    {
      id: 'imp-demo-7-day',
      dayIndex: 7,
      category: 'smart-casual',
      label: 'Day 7 · Travel / Departure',
      itemIds: ['drive-8763', 'drive-9011', 'drive-8768', 'vivaia-urban-mesh-white', 'drive-9023'],
      note: 'Beige Polo + Navy Sweatshirt + Tan Chinos',
    },
  ],
  createdAt: '2026-12-12T17:20:00.000Z',
  updatedAt: '2026-12-12T17:20:00.000Z',
};

const BRIAR_COMPACT_CAPSULE_TRIP: PackingTrip = {
  id: 'briar-trip-compact-capsule',
  name: 'Compact Capsule Suitcase (12 Items)',
  days: 7,
  nights: 6,
  outfitsNeeded: 14,
  climateOverride: 'Warm',
  vibe: 'Mixed',
  pinnedIds: [],
  lastSummary:
    'Built strictly from your uploaded photos for maximum outfits in minimum suitcase space (12 flat-folding pieces — only 9–10 in the bag if you wear the Olive Trousers + Sézane White Top + Reiss Linen Shirt on the flight): 5 tops, 4 bottoms, and 3 sleek sleeveless dresses = 30+ distinct looks. Tap ⇄ on any tile to swap.',
  itemIds: [
    'briar-9273',
    'briar-9403',
    'briar-9636',
    'briar-9451',
    'briar-9478',
    'briar-9171',
    'briar-9637',
    'briar-9144',
    'briar-9445',
    'briar-9630',
    'briar-9631',
    'briar-9632',
  ],
  packedIds: [],
  outfits: [
    {
      id: 'briar-cap-d1-travel',
      dayIndex: 1,
      category: 'casual',
      label: 'Day 1 · Travel & Flight',
      itemIds: ['briar-9273', 'briar-9403', 'briar-9445'],
      note: 'Wear on the plane to save bag space: Sézane White Ribbed Top + Reiss White Linen Shirt (open layer) + Olive Utility Trousers',
    },
    {
      id: 'briar-cap-d1-eve',
      dayIndex: 1,
      category: 'smart-casual',
      label: 'Day 1 · Evening Dinner',
      itemIds: ['briar-9630'],
      note: 'Abstract Watercolor Sleeveless Midi Dress — packs tiny & stays wrinkle-free',
    },
    {
      id: 'briar-cap-d2-day',
      dayIndex: 2,
      category: 'casual',
      label: 'Day 2 · Daytime',
      itemIds: ['briar-9636', 'briar-9171'],
      note: 'Uniqlo Dark Olive Sleeveless Top + White Utility Cuffed Shorts',
    },
    {
      id: 'briar-cap-d2-eve',
      dayIndex: 2,
      category: 'smart-casual',
      label: 'Day 2 · Evening',
      itemIds: ['briar-9273', 'briar-9637'],
      note: 'Sézane White Ribbed Button-Front Top + Coral & White Striped Wrap Midi Skirt',
    },
    {
      id: 'briar-cap-d3-day',
      dayIndex: 3,
      category: 'casual',
      label: 'Day 3 · Sunny / Beach Day',
      itemIds: ['briar-9631'],
      note: 'White Fish Print Spaghetti-Strap Mini Dress (throw Reiss White Linen Shirt open over it for sun/breeze)',
    },
    {
      id: 'briar-cap-d3-eve',
      dayIndex: 3,
      category: 'smart-casual',
      label: 'Day 3 · Evening',
      itemIds: ['briar-9478', 'briar-9144'],
      note: 'Terracotta Linen Tailored Vest + Off-White Embroidered Drawstring Pants',
    },
    {
      id: 'briar-cap-d4-day',
      dayIndex: 4,
      category: 'casual',
      label: 'Day 4 · City Sightseeing',
      itemIds: ['briar-9451', 'briar-9171'],
      note: 'Alex Mill Navy Ruffled Linen Blouse + White Utility Cuffed Shorts',
    },
    {
      id: 'briar-cap-d4-eve',
      dayIndex: 4,
      category: 'smart-casual',
      label: 'Day 4 · Evening',
      itemIds: ['briar-9636', 'briar-9144'],
      note: 'Uniqlo Dark Olive Sleeveless Top + Off-White Embroidered Drawstring Pants',
    },
    {
      id: 'briar-cap-d5-day',
      dayIndex: 5,
      category: 'casual',
      label: 'Day 5 · Daytime',
      itemIds: ['briar-9403', 'briar-9637'],
      note: 'Reiss White Linen Button-Down Shirt (tucked or knotted) + Coral & White Striped Wrap Midi Skirt',
    },
    {
      id: 'briar-cap-d5-eve',
      dayIndex: 5,
      category: 'smart-casual',
      label: 'Day 5 · Dinner / Drinks',
      itemIds: ['briar-9632'],
      note: 'Multicolor Snake Print Sleeveless Shift Dress',
    },
    {
      id: 'briar-cap-d6-day',
      dayIndex: 6,
      category: 'casual',
      label: 'Day 6 · Daytime',
      itemIds: ['briar-9478', 'briar-9171'],
      note: 'Terracotta Linen Tailored Vest (solo) + White Utility Cuffed Shorts',
    },
    {
      id: 'briar-cap-d6-eve',
      dayIndex: 6,
      category: 'smart-casual',
      label: 'Day 6 · Evening',
      itemIds: ['briar-9451', 'briar-9144'],
      note: 'Alex Mill Navy Ruffled Linen Blouse + Off-White Embroidered Drawstring Pants',
    },
    {
      id: 'briar-cap-d7-day',
      dayIndex: 7,
      category: 'casual',
      label: 'Day 7 · Daytime',
      itemIds: ['briar-9636', 'briar-9637'],
      note: 'Uniqlo Dark Olive Sleeveless Top + Coral & White Striped Wrap Midi Skirt',
    },
    {
      id: 'briar-cap-d7-eve',
      dayIndex: 7,
      category: 'smart-casual',
      label: 'Day 7 · Evening / Cool Night',
      itemIds: ['briar-9273', 'briar-9478', 'briar-9445'],
      note: 'Terracotta Linen Vest layered over Sézane White Top + Olive Green Utility Trousers',
    },
  ],
  createdAt: '2026-12-12T22:55:00.000Z',
  updatedAt: '2026-12-12T22:55:00.000Z',
};

function normalizeOwnerState(
  base: OwnerOverlayState,
  incoming?: Partial<OwnerOverlayState>,
  resetToEmptyAvatar?: boolean,
  stripSuggestedTrips?: boolean,
  seedStartersForOwner?: OwnerId,
  seedImportedTripForRobbie?: boolean,
  seedCapsuleTripForBriar?: boolean,
): OwnerOverlayState {
  const merged = { ...base, ...(incoming ?? {}) };
  merged.archivedIds = Array.isArray(merged.archivedIds) ? merged.archivedIds : [];
  merged.rejectedOutfitSignatures = Array.isArray(merged.rejectedOutfitSignatures)
    ? Array.from(new Set(merged.rejectedOutfitSignatures))
    : [];
  merged.slotStyling = merged.slotStyling && typeof merged.slotStyling === 'object' ? merged.slotStyling : {};
  merged.glassesOn = Boolean(merged.glassesOn);
  merged.interviewSessions = Array.isArray(merged.interviewSessions) ? merged.interviewSessions : [];

  let rawTrips = Array.isArray(merged.trips) ? merged.trips : [];
  if (stripSuggestedTrips) {
    rawTrips = rawTrips.filter((t) => !SUGGESTED_TRIP_IDS.has(t.id));
  }
  merged.trips =
    rawTrips.length > 0
      ? rawTrips.map((t) => ({
          ...t,
          outfitsNeeded: Math.max(1, t.outfitsNeeded ?? (t.nights ?? 3) + 1),
          outfits: Array.isArray(t.outfits) ? t.outfits : [],
          itemIds: Array.from(new Set(Array.isArray(t.itemIds) ? t.itemIds : [])),
          packedIds: Array.isArray(t.packedIds) ? t.packedIds : [],
        }))
      : base.trips;

  if (seedImportedTripForRobbie) {
    const delTrips = new Set(merged.deletedTripIds ?? []);
    const hasDemo = merged.trips.some((t) => t.id === ROBBIE_IMPORTED_PACKING_LIST_TRIP.id);
    if (!hasDemo && !delTrips.has(ROBBIE_IMPORTED_PACKING_LIST_TRIP.id)) {
      merged.trips = [ROBBIE_IMPORTED_PACKING_LIST_TRIP, ...merged.trips];
    }
  }

  if (seedCapsuleTripForBriar) {
    const delTrips = new Set(merged.deletedTripIds ?? []);
    if (!delTrips.has(BRIAR_COMPACT_CAPSULE_TRIP.id)) {
      const others = merged.trips.filter((t) => t.id !== BRIAR_COMPACT_CAPSULE_TRIP.id);
      merged.trips = [BRIAR_COMPACT_CAPSULE_TRIP, ...others];
    }
  }

  merged.savedOutfits = Array.isArray(merged.savedOutfits)
    ? merged.savedOutfits.map((o) => ({
        ...o,
        occasion: o.occasion ?? 'Weekend',
      }))
    : [];

  if (seedStartersForOwner) {
    const deletedSet = new Set(merged.deletedOutfitIds ?? []);
    const existingIds = new Set(merged.savedOutfits.map((o) => o.id));
    const toAdd = DEFAULT_STARTER_OUTFITS[seedStartersForOwner].filter(
      (st) => !deletedSet.has(st.id) && !existingIds.has(st.id),
    );
    if (toAdd.length > 0) {
      merged.savedOutfits = [...merged.savedOutfits, ...toAdd];
    }
  }

  if (resetToEmptyAvatar) {
    merged.activeSlots = { ...EMPTY_ACTIVE_SLOTS };
  } else {
    merged.activeSlots = { ...EMPTY_ACTIVE_SLOTS, ...(merged.activeSlots ?? {}) };
  }
  return merged;
}

export function loadSyncOverlay(): PersistentAppOverlay {
  const robbieBase = emptyOwnerOverlay(
    { ...EMPTY_ACTIVE_SLOTS },
    [
      ROBBIE_IMPORTED_PACKING_LIST_TRIP,
      {
        id: 'suitcase-default',
        name: 'My Suitcase',
        nights: 3,
        outfitsNeeded: 4,
        outfits: [],
        itemIds: [],
        packedIds: [],
        createdAt: '2026-11-28T00:00:00.000Z',
      },
    ],
  );
  robbieBase.savedOutfits = [...DEFAULT_STARTER_OUTFITS.robbie];
  robbieBase.fit = 'slim';

  const briarBase = emptyOwnerOverlay(
    { ...EMPTY_ACTIVE_SLOTS },
    [
      BRIAR_COMPACT_CAPSULE_TRIP,
      {
        id: 'briar-suitcase-default',
        name: 'My Suitcase',
        nights: 3,
        outfitsNeeded: 4,
        outfits: [],
        itemIds: [],
        packedIds: [],
        createdAt: '2026-11-28T00:00:00.000Z',
      },
    ],
  );
  briarBase.savedOutfits = [...DEFAULT_STARTER_OUTFITS.briar];

  const fallback: PersistentAppOverlay = {
    schemaVersion: 1,
    headOnMigratedV8: true,
    tripsCleanedV9: true,
    outfitBuilderFirstV10: true,
    emptyAvatarDefaultV11: true,
    starterOutfitsSeededV12: true,
    packingListDemoSeededV53: true,
    briarCapsuleSeededV57: true,
    briarCapsuleSeededV58: true,
    activeOwner: 'robbie',
    activeView: 'tryon',
    privacyBlur: localStorage.getItem('vc_privacy_blur') === '1',
    darkMode: localStorage.getItem('vc_dark_mode') === '1',
    updatedAt: new Date().toISOString(),
    owners: {
      robbie: robbieBase,
      briar: briarBase,
    },
  };

  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistentAppOverlay>;
    const rawValidView =
      parsed.activeView === 'closet' ||
      parsed.activeView === 'tryon' ||
      parsed.activeView === 'colors' ||
      parsed.activeView === 'trips' ||
      parsed.activeView === 'upload' ||
      parsed.activeView === 'inbox'
        ? parsed.activeView
        : 'tryon';
    const validView = !parsed.outfitBuilderFirstV10 ? 'tryon' : rawValidView;
    const shouldResetAvatar = !parsed.emptyAvatarDefaultV11;
    const shouldStripSuggested = !parsed.tripsCleanedV9;
    const shouldSeedStarters = !parsed.starterOutfitsSeededV12;
    const shouldSeedPackingListDemo = !parsed.packingListDemoSeededV53;
    const shouldSeedBriarCapsule = !parsed.briarCapsuleSeededV58;
    return {
      ...fallback,
      ...parsed,
      headOnMigratedV8: true,
      tripsCleanedV9: true,
      outfitBuilderFirstV10: true,
      emptyAvatarDefaultV11: true,
      starterOutfitsSeededV12: true,
      packingListDemoSeededV53: true,
      briarCapsuleSeededV57: true,
      briarCapsuleSeededV58: true,
      activeView: validView,
      owners: {
        robbie: normalizeOwnerState(
          fallback.owners.robbie,
          parsed.owners?.robbie,
          shouldResetAvatar,
          shouldStripSuggested,
          shouldSeedStarters ? 'robbie' : undefined,
          shouldSeedPackingListDemo,
          false,
        ),
        briar: normalizeOwnerState(
          fallback.owners.briar,
          parsed.owners?.briar,
          shouldResetAvatar,
          shouldStripSuggested,
          shouldSeedStarters ? 'briar' : undefined,
          false,
          shouldSeedBriarCapsule,
        ),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveSyncOverlay(next: PersistentAppOverlay): void {
  try {
    const stamped: PersistentAppOverlay = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(LS_KEY, JSON.stringify(stamped));
  } catch {
    // ignore storage quota errors; IndexedDB backs up large items
  }
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadIdbValue<T>(key: string): Promise<T | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(key);
      r.onsuccess = () => resolve((r.result as T | undefined) ?? null);
      r.onerror = () => reject(r.error);
    });
  } catch {
    return null;
  }
}

export async function saveIdbValue<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB unavailable
  }
}

export async function loadOwnerAddedItems(owner: OwnerId): Promise<ClosetItem[]> {
  const res = await loadIdbValue<ClosetItem[]>(`added_items_${owner}`);
  return Array.isArray(res) ? res : [];
}

export async function saveOwnerAddedItems(owner: OwnerId, items: ClosetItem[]): Promise<void> {
  await saveIdbValue(`added_items_${owner}`, items);
}

/**
 * Applies durable user patches & deletions onto base catalog items so edits
 * survive reloads AND future catalog/image updates.
 */
function normalizeLegacyCategory(item: ClosetItem): ClosetItem {
  const rawCat = item.category as string;
  if (rawCat !== 'Golf & Athletic') return item;
  const txt = `${item.subcategory ?? ''} ${item.name ?? ''}`.toLowerCase();
  const nextCat =
    txt.includes('short') ||
    txt.includes('trunk') ||
    txt.includes('swim') ||
    txt.includes('pant') ||
    txt.includes('trouser') ||
    txt.includes('chino')
      ? 'Bottoms'
      : txt.includes('quarter') || txt.includes('sweater') || txt.includes('hoodie')
        ? 'Sweaters & Knits'
        : txt.includes('jacket') || txt.includes('vest') || txt.includes('coat')
          ? 'Outerwear'
          : txt.includes('shoe') || txt.includes('sneaker')
            ? 'Shoes'
            : txt.includes('hat') || txt.includes('cap') || txt.includes('belt')
              ? 'Accessories'
              : 'Tops';
  return {
    ...item,
    category: nextCat,
    subcategory: item.subcategory === 'Golf Polo' ? 'Polo Shirt' : item.subcategory,
  };
}

export function mergeItemsWithOverlay(
  baseItems: ClosetItem[],
  addedItems: ClosetItem[],
  ownerState: OwnerOverlayState,
): ClosetItem[] {
  const delSet = new Set(ownerState.deletedIds);
  const baseIds = new Set(baseItems.map((b) => b.id));
  const uniqueAdded = addedItems
    .filter((a) => !delSet.has(a.id) && !baseIds.has(a.id))
    .map((a) =>
      normalizeLegacyCategory(
        ownerState.itemPatches[a.id] ? { ...a, ...ownerState.itemPatches[a.id] } : a,
      ),
    );

  const patchedBase = baseItems
    .filter((b) => !delSet.has(b.id))
    .map((b) =>
      normalizeLegacyCategory(
        ownerState.itemPatches[b.id] ? { ...b, ...ownerState.itemPatches[b.id] } : b,
      ),
    );

  return [...uniqueAdded, ...patchedBase];
}
