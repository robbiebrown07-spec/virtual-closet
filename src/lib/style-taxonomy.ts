import type { ClosetItem } from '../types';

export interface StyleDefinition {
  id: string;
  label: string;
  group: 'Classic & Tailored' | 'Coastal, Casual & Minimal' | 'Heritage, Academic & Alpine' | 'Active, Street & Expressive';
  description: string;
}

export interface MicroCategoryDefinition {
  id: string;
  label: string;
  group: 'Patterns, Weaves & Motifs' | 'Fabrics & Materials' | 'Garment Cuts & Silhouettes';
  description: string;
}

export interface CombinationStyleDefinition {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const STYLE_DEFINITIONS: StyleDefinition[] = [
  // Classic & Tailored
  {
    id: 'preppy',
    label: 'Preppy / Ivy',
    group: 'Classic & Tailored',
    description: 'OCBDs, chinos, rep stripes, tartan, critter knits, quarter-zips & navy blazers.',
  },
  {
    id: 'quiet-luxury',
    label: 'Quiet Luxury / Old Money',
    group: 'Classic & Tailored',
    description: 'Unbranded cashmere, fine merino, Donegal, linen, and understated neutral tailoring.',
  },
  {
    id: 'classic-tailored',
    label: 'Classic Tailored / Sartorial',
    group: 'Classic & Tailored',
    description: 'Suits, sport coats, crisp dress shirts, silk neckties, pocket squares & dress leather.',
  },
  {
    id: 'smart-casual',
    label: 'Smart Casual / Elevated',
    group: 'Classic & Tailored',
    description: 'Fine crewnecks, collared shirts, tailored chinos, dark denim & clean leather sneakers.',
  },
  {
    id: 'country-club',
    label: 'Golf / Country Club',
    group: 'Classic & Tailored',
    description: 'Knit & performance polos, quarter-zips, tailored shorts/chinos, woven belts & caps.',
  },

  // Coastal, Casual & Minimal
  {
    id: 'coastal',
    label: 'Coastal / Hamptons',
    group: 'Coastal, Casual & Minimal',
    description: 'Breezy linen shirts, knit polos, coastal tees, chino shorts, rope bracelets & wayfarers.',
  },
  {
    id: 'resort',
    label: 'Resort / Riviera',
    group: 'Coastal, Casual & Minimal',
    description: 'Vacation swimwear, short-sleeve button-downs, linen, pool slides & sunglasses.',
  },
  {
    id: 'minimalist',
    label: 'Minimalist / Scandinavian',
    group: 'Coastal, Casual & Minimal',
    description: 'Clean unpatterned solids in navy, charcoal, white, stone, grey & black.',
  },
  {
    id: 'parisian',
    label: 'Parisian / Effortless',
    group: 'Coastal, Casual & Minimal',
    description: 'Textured Donegal & merino knits, chore jackets, slim dark denim & classic frames.',
  },
  {
    id: 'romantic-soft',
    label: 'Romantic / Soft Tailored',
    group: 'Coastal, Casual & Minimal',
    description: 'Soft cream, blush, sage & burgundy tones, delicate knits, silk accents & fluid drape.',
  },

  // Heritage, Academic & Alpine
  {
    id: 'british-country',
    label: 'British Country / Sporting',
    group: 'Heritage, Academic & Alpine',
    description: 'Tartan, mallard/dog jacquards, tweed, corduroy sport coats, Fair Isle & wool layers.',
  },
  {
    id: 'academic',
    label: 'Academic / Dark Academia',
    group: 'Heritage, Academic & Alpine',
    description: 'Corduroy & tweed blazers, herringbone, lambswool knits, optical glasses & rich earth tones.',
  },
  {
    id: 'workwear',
    label: 'Workwear / Heritage',
    group: 'Heritage, Academic & Alpine',
    description: 'Chore coats, brushed flannel, waffle knits, selvedge/dark denim & rugged leather.',
  },
  {
    id: 'alpine',
    label: 'Alpine / Après-Ski',
    group: 'Heritage, Academic & Alpine',
    description: 'Fair Isle & chunky wool sweaters, scarves, insulated coats, flannel & cold-weather knits.',
  },
  {
    id: 'vintage-retro',
    label: 'Vintage / Retro',
    group: 'Heritage, Academic & Alpine',
    description: 'Heritage motifs, retro stripes, washed graphic tees, corduroy & tortoise eyewear.',
  },

  // Active, Street & Expressive
  {
    id: 'athleisure',
    label: 'Athleisure / Sporty',
    group: 'Active, Street & Expressive',
    description: 'Hoodies, technical tees, running sneakers, athletic shorts & baseball caps.',
  },
  {
    id: 'gorpcore',
    label: 'Outdoorsy / Gorpcore',
    group: 'Active, Street & Expressive',
    description: 'Fleece, weatherproof shells, insulated coats, colorblock layers & outdoor gear.',
  },
  {
    id: 'streetwear',
    label: 'Streetwear / Graphic',
    group: 'Active, Street & Expressive',
    description: 'Graphic & artist tees, surf/city hoodies, statement sneakers & caps.',
  },
  {
    id: 'bohemian',
    label: 'Bohemian / Artisanal',
    group: 'Active, Street & Expressive',
    description: 'Micro-prints, botanicals, seawool/nep weaves, woven accessories & relaxed layers.',
  },
  {
    id: 'edgy-modern',
    label: 'Edgy / Modern Sleek',
    group: 'Active, Street & Expressive',
    description: 'Sharp charcoal, black & monochrome silhouettes, dark outerwear & sleek accessories.',
  },
];

export const STYLE_GROUPS: StyleDefinition['group'][] = [
  'Classic & Tailored',
  'Coastal, Casual & Minimal',
  'Heritage, Academic & Alpine',
  'Active, Street & Expressive',
];

export const MICRO_CATEGORY_DEFINITIONS: MicroCategoryDefinition[] = [
  // Patterns, Weaves & Motifs
  {
    id: 'tartan',
    label: 'Tartan & Highland Plaid',
    group: 'Patterns, Weaves & Motifs',
    description: 'Tartan weaves, plaid flannels, and tartan-accented knits.',
  },
  {
    id: 'gingham',
    label: 'Gingham & Tattersall',
    group: 'Patterns, Weaves & Motifs',
    description: 'Crisp two-color gingham checks and fine tattersall shirting.',
  },
  {
    id: 'windowpane',
    label: 'Windowpane & Grid Check',
    group: 'Patterns, Weaves & Motifs',
    description: 'Open grid, Milano grid, and windowpane check patterns.',
  },
  {
    id: 'fair-isle',
    label: 'Fair Isle & Nordic Knit',
    group: 'Patterns, Weaves & Motifs',
    description: 'Traditional Fair Isle and patterned yoke winter sweaters.',
  },
  {
    id: 'critter',
    label: 'Critter, Emblem & Jacquard',
    group: 'Patterns, Weaves & Motifs',
    description: 'Woven or embroidered motifs like mallard ducks, pointer dogs, and club emblems.',
  },
  {
    id: 'repp-stripe',
    label: 'Repp, Block & Breton Stripes',
    group: 'Patterns, Weaves & Motifs',
    description: 'Diagonal repp ties, bold block stripes, and nautical Breton stripes.',
  },
  {
    id: 'shirting-stripe',
    label: 'Dress & Bengal Stripes',
    group: 'Patterns, Weaves & Motifs',
    description: 'Striped button-downs, polos, and fine shirting stripes.',
  },
  {
    id: 'herringbone-tweed',
    label: 'Herringbone, Tweed & Houndstooth',
    group: 'Patterns, Weaves & Motifs',
    description: 'Tailored herringbone suiting, nubby wool tweed, and houndstooth.',
  },
  {
    id: 'donegal-nep',
    label: 'Donegal, Nep & Birdseye',
    group: 'Patterns, Weaves & Motifs',
    description: 'Flecked Donegal wool, seawool nep, birdseye jacquard, and rich heathered yarns.',
  },
  {
    id: 'waffle-cable',
    label: 'Waffle, Cable & Piqué Knit',
    group: 'Patterns, Weaves & Motifs',
    description: 'Textured stitch sweaters, waffle knits, and piqué knit polos.',
  },
  {
    id: 'micro-print',
    label: 'Micro-Print, Paisley & Foulard',
    group: 'Patterns, Weaves & Motifs',
    description: 'Fine foulard ties, pocket squares, and subtle micro-motif shirting.',
  },
  {
    id: 'floral-botanical',
    label: 'Floral, Botanical & Resort Print',
    group: 'Patterns, Weaves & Motifs',
    description: 'Botanical, palm, floral, citrus, and coastal swim/resort prints.',
  },
  {
    id: 'graphic-art',
    label: 'Graphic & Illustrated',
    group: 'Patterns, Weaves & Motifs',
    description: 'Illustrated, artist-edition, surf, and destination graphic pieces.',
  },
  {
    id: 'argyle-geo',
    label: 'Argyle & Geometric',
    group: 'Patterns, Weaves & Motifs',
    description: 'Diamond argyle, geometric weaves, and structured repeat motifs.',
  },
  {
    id: 'polka-dot',
    label: 'Polka Dot & Pin Dot',
    group: 'Patterns, Weaves & Motifs',
    description: 'Classic pin-dot neckwear and dotted prints.',
  },
  {
    id: 'colorblock',
    label: 'Colorblock & Contrast Trim',
    group: 'Patterns, Weaves & Motifs',
    description: 'Multi-panel colorblocking and contrast collar/cuff trims.',
  },
  {
    id: 'solid-clean',
    label: 'Solid / Unpatterned',
    group: 'Patterns, Weaves & Motifs',
    description: 'Clean, solid-color essentials with zero surface print.',
  },

  // Fabrics & Materials
  {
    id: 'cashmere',
    label: 'Cashmere',
    group: 'Fabrics & Materials',
    description: 'Pure cashmere and cashmere-blend sweaters & scarves.',
  },
  {
    id: 'merino-lambswool',
    label: 'Merino & Lambswool',
    group: 'Fabrics & Materials',
    description: 'Extra-fine Italian merino, lambswool, and virgin wool pieces.',
  },
  {
    id: 'linen',
    label: 'Linen & Hemp',
    group: 'Fabrics & Materials',
    description: 'Breathable warm-weather linen and linen-cotton blends.',
  },
  {
    id: 'oxford-cloth',
    label: 'Oxford Cloth (OCBD)',
    group: 'Fabrics & Materials',
    description: 'Basketweave Oxford cloth button-down shirts.',
  },
  {
    id: 'flannel',
    label: 'Flannel & Brushed Twill',
    group: 'Fabrics & Materials',
    description: 'Soft brushed cotton/wool flannel shirts and trousers.',
  },
  {
    id: 'corduroy',
    label: 'Corduroy',
    group: 'Fabrics & Materials',
    description: 'Ribbed corduroy sport coats, overshirts, pants, and caps.',
  },
  {
    id: 'denim-chambray',
    label: 'Denim & Chambray',
    group: 'Fabrics & Materials',
    description: 'Indigo/dark-wash denim jeans, jackets, and chambray shirts.',
  },
  {
    id: 'silk',
    label: 'Silk & Silk Twill',
    group: 'Fabrics & Materials',
    description: 'Pure silk neckties, bow ties, pocket squares, and silk tops.',
  },
  {
    id: 'fleece-tech',
    label: 'Fleece & Technical Stretch',
    group: 'Fabrics & Materials',
    description: 'Performance stretch fabrics, moisture-wicking knits, and cozy fleece.',
  },
  {
    id: 'leather-suede',
    label: 'Leather, Suede & Woven',
    group: 'Fabrics & Materials',
    description: 'Full-grain leather, suede, braided/woven belts, straps, and footwear.',
  },

  // Garment Cuts & Silhouettes
  {
    id: 'button-down',
    label: 'Button-Down & Dress Shirts',
    group: 'Garment Cuts & Silhouettes',
    description: 'Collared long- and short-sleeve button-down and dress shirts.',
  },
  {
    id: 'polo-shirt',
    label: 'Polo Shirts',
    group: 'Garment Cuts & Silhouettes',
    description: 'Sweater-knit, piqué, and performance golf polos.',
  },
  {
    id: 'tee-henley',
    label: 'T-Shirts & Henleys',
    group: 'Garment Cuts & Silhouettes',
    description: 'Crewneck tees, pocket tees, graphic tees, and henleys.',
  },
  {
    id: 'crewneck-sweater',
    label: 'Crewneck Sweaters',
    group: 'Garment Cuts & Silhouettes',
    description: 'Pullover crewneck knits in cashmere, merino, Donegal, and cotton.',
  },
  {
    id: 'quarter-zip',
    label: 'Quarter-Zips & Cardigans',
    group: 'Garment Cuts & Silhouettes',
    description: 'Quarter-zip pullovers, half-zips, V-necks, and cardigans.',
  },
  {
    id: 'hoodie-sweat',
    label: 'Hoodies & Sweatshirts',
    group: 'Garment Cuts & Silhouettes',
    description: 'Pullover and zip hoodies, knit hoodies, and crew sweatshirts.',
  },
  {
    id: 'blazer-suit',
    label: 'Blazers, Sport Coats & Suits',
    group: 'Garment Cuts & Silhouettes',
    description: 'Tailored blazers, unstructured sport coats, and full suits.',
  },
  {
    id: 'chore-outerwear',
    label: 'Chore Jackets, Coats & Shells',
    group: 'Garment Cuts & Silhouettes',
    description: 'Chore coats, shirt jackets, rain shells, puffers, and overcoats.',
  },
  {
    id: 'chino-trouser',
    label: 'Chinos & Tailored Trousers',
    group: 'Garment Cuts & Silhouettes',
    description: 'Cotton chinos, dress trousers, and tailored 5-pocket pants.',
  },
  {
    id: 'jeans-denim',
    label: 'Jeans & Denim',
    group: 'Garment Cuts & Silhouettes',
    description: 'Dark-wash, medium-wash, black, and selvedge denim jeans.',
  },
  {
    id: 'shorts-swim',
    label: 'Shorts & Swimwear',
    group: 'Garment Cuts & Silhouettes',
    description: 'Tailored chino shorts, athletic shorts, and swim trunks.',
  },
  {
    id: 'dress-skirt',
    label: 'Dresses, Skirts & Jumpsuits',
    group: 'Garment Cuts & Silhouettes',
    description: 'One-piece dresses, midi/mini skirts, and jumpsuits.',
  },
];

export const MICRO_CATEGORY_GROUPS: MicroCategoryDefinition['group'][] = [
  'Patterns, Weaves & Motifs',
  'Fabrics & Materials',
  'Garment Cuts & Silhouettes',
];

export const COMBINATION_STYLE_DEFINITIONS: CombinationStyleDefinition[] = [
  {
    id: 'monochromatic',
    label: 'Monochromatic (Single-Hue)',
    shortLabel: 'Monochromatic',
    description: 'Head-to-toe shades within a single color family (e.g., deep navy + slate + sky blue, or camel + tan + oatmeal).',
  },
  {
    id: 'tonal',
    label: 'Tonal / Neutral-on-Neutral',
    shortLabel: 'Tonal Neutrals',
    description: 'Soft, low-contrast layering across quiet neutrals (cream, oatmeal, sand, camel, stone, sage & heather grey).',
  },
  {
    id: 'eclectic',
    label: 'Eclectic / Pattern-Play',
    shortLabel: 'Eclectic',
    description: 'Expressive mix of heritage patterns (tartan, Fair Isle, critter jacquards, stripes), textures, and eras.',
  },
  {
    id: 'high-low',
    label: 'High-Low Mix (Tailored + Casual)',
    shortLabel: 'High-Low Mix',
    description: 'Sharp tailoring paired with relaxed casual staples (sport coat over a tee, blazer with dark denim & sneakers).',
  },
  {
    id: 'high-contrast',
    label: 'High-Contrast Crisp',
    shortLabel: 'High-Contrast',
    description: 'Bold light-against-dark framing (crisp white, ivory, or sky blue set against deep navy, charcoal, or black).',
  },
  {
    id: 'complementary',
    label: 'Complementary / Color-Pop',
    shortLabel: 'Complementary',
    description: 'Grounded neutral base punctuated by a rich opposite-wheel accent (navy + rust/burgundy, forest green + camel).',
  },
  {
    id: 'analogous',
    label: 'Analogous Color Flow',
    shortLabel: 'Analogous',
    description: 'Neighboring color-wheel families worn together (navy + slate blue + forest/sage green, or camel + rust + brown).',
  },
  {
    id: 'texture-rich',
    label: 'Texture-Rich Layering',
    shortLabel: 'Texture-Rich',
    description: 'Combines distinct tactile weaves in one outfit (Donegal/waffle/cashmere + corduroy/tweed/flannel/denim + woven leather).',
  },
  {
    id: 'column-of-color',
    label: 'Column of Color',
    shortLabel: 'Column of Color',
    description: 'Continuous inner column (matching top + bottom tone) framed by a contrasting outer jacket, overshirt, or blazer.',
  },
  {
    id: 'sandwich',
    label: 'Sandwich Dressing',
    shortLabel: 'Sandwich Method',
    description: 'Top and shoes echo the same color family while trousers or shorts create clean contrast in the middle.',
  },
  {
    id: 'three-color',
    label: 'Classic 3-Color Rule',
    shortLabel: '3-Color Rule',
    description: 'Editorial menswear/womenswear balance combining three distinct harmonious color families.',
  },
  {
    id: 'earth-woods',
    label: 'Earth & Woodland Palette',
    shortLabel: 'Earth & Woods',
    description: 'Organic autumn combinations across olive, sage, forest green, camel, oatmeal, walnut brown, and rust.',
  },
  {
    id: 'coastal-cool',
    label: 'Coastal Cool Palette',
    shortLabel: 'Coastal Cool',
    description: 'Breezy maritime combinations of classic navy, sky blue, chambray, crisp white, sand, and stone.',
  },
  {
    id: 'indigo-tonal',
    label: 'Indigo & Chambray Tonal',
    shortLabel: 'Indigo Tonal',
    description: 'Layered shades of raw/dark indigo denim, chambray, navy knitwear, and slate blue.',
  },
  {
    id: 'dark-sleek',
    label: 'Dark & Moody Monochrome',
    shortLabel: 'Dark & Moody',
    description: 'Sleek evening palette combining charcoal, black, midnight navy, espresso, and deep forest.',
  },
];

function hexToRgbLocal(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#3b4a62';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

export function detectGarmentColorBucket(item: ClosetItem): string {
  const col = (item.color || '').toLowerCase();
  const txt = `${col} ${item.colorFamily} ${item.name}`.toLowerCase();
  const rgb = hexToRgbLocal(item.colorHex);
  const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  if (/^\s*(white|off-white|ivory|cream)\b/.test(col)) return 'white';
  if (/\b(pink|blush|rose|coral|burgundy|rust|wine|red|terracotta|maroon|oxblood|brick)\b/.test(col)) {
    return 'rust';
  }
  if (/\b(olive|sage|forest|green|moss|emerald|spruce|mint|seafoam)\b/.test(col) && !/\bnavy\b/.test(col)) {
    return 'green';
  }
  if (/\b(navy|indigo|midnight)\b/.test(col)) return 'navy';
  if (/\b(blue|slate blue|chambray|sky|cobalt|teal|denim|periwinkle)\b/.test(col)) return 'blue';
  if (/\b(oatmeal|beige|stone|sand|ecru)\b/.test(col)) return 'sand';
  if (/\b(camel|tan|khaki|taupe)\b/.test(col)) return 'camel';
  if (/\b(brown|chestnut|espresso|walnut|chocolate|tortoise|cognac)\b/.test(col)) return 'brown';
  if (/\b(black|onyx)\b/.test(col) && !/\bgrey|gray\b/.test(col)) return 'black';
  if (/\b(grey|gray|charcoal|gunmetal|pewter|silver)\b/.test(col)) return 'grey';

  if (/\b(white|ivory|cream)\b/.test(txt)) return 'white';
  if (/\b(oatmeal|beige|stone|sand|ecru)\b/.test(txt)) return 'sand';
  if (/\b(camel|tan|khaki|cognac)\b/.test(txt)) return 'camel';
  if (/\b(brown|chestnut|espresso|walnut|chocolate|tortoise)\b/.test(txt)) return 'brown';
  if (/\b(navy|indigo|midnight)\b/.test(txt)) return 'navy';
  if (/\b(blue|slate|chambray|sky|cobalt|teal)\b/.test(txt)) return 'blue';
  if (/\b(olive|sage|forest|green|moss|emerald)\b/.test(txt)) return 'green';
  if (/\b(burgundy|rust|wine|red|terracotta|maroon|pink|blush|coral)\b/.test(txt)) return 'rust';
  if (luma > 218) return 'white';
  if (luma < 40 || /\b(black|onyx)\b/.test(txt)) return 'black';
  if (/\b(grey|gray|charcoal|silver)\b/.test(txt)) return 'grey';
  return 'neutral';
}

export function areMonochromaticBuckets(a: string, b: string): boolean {
  if (a === b) return true;
  const groups = [
    ['navy', 'blue'],
    ['camel', 'sand', 'brown'],
    ['grey', 'black'],
    ['white', 'sand'],
  ];
  return groups.some((g) => g.includes(a) && g.includes(b));
}

export function isTactileTextureItem(item: ClosetItem): boolean {
  const txt = `${item.name} ${item.subcategory} ${item.pattern} ${item.material}`.toLowerCase();
  return (
    item.pattern === 'Heathered / Donegal' ||
    item.pattern === 'Herringbone' ||
    item.pattern === 'Waffle / Textured' ||
    /\b(donegal|nep|seawool|cashmere|merino|lambswool|corduroy|tweed|herringbone|flannel|linen|waffle|cable|birdseye|jacquard|suede|woven|rope|denim|chambray)\b/.test(
      txt,
    )
  );
}

/**
 * Infers all applicable Micro-Categories, Motifs, Fabrics & Cuts for a garment.
 */
export function inferItemMicroCategories(item: ClosetItem): string[] {
  const out = new Set<string>(item.customMicroCategories ?? []);
  const nameSub = `${item.name} ${item.subcategory}`.toLowerCase();
  const full = `${item.name} ${item.subcategory} ${item.pattern} ${item.material} ${item.notes ?? ''}`.toLowerCase();
  const pat = item.pattern;

  // 1. Patterns, Weaves & Motifs
  if (
    pat === 'Tartan' ||
    /\b(tartan|highland|blackwatch|black watch|plaid)\b/.test(full) ||
    (pat === 'Plaid / Check' && !/\b(gingham|windowpane|grid|tattersall)\b/.test(full))
  ) {
    out.add('tartan');
  }
  if (/\b(gingham|tattersall|micro-check|check shirt)\b/.test(full)) {
    out.add('gingham');
  }
  if (/\b(windowpane|grid|graph check)\b/.test(full)) {
    out.add('windowpane');
  }
  if (/\b(fair isle|fairisle|nordic|alpine knit)\b/.test(full)) {
    out.add('fair-isle');
  }
  if (/\b(mallard|duck|pointer|dog|critter|emblem|crest|jacquard|bear|fox)\b/.test(full)) {
    out.add('critter');
  }
  if (/\b(repp|block stripe|breton|rugby stripe|regimental)\b/.test(full) || (pat === 'Stripe' && item.category === 'Accessories')) {
    out.add('repp-stripe');
  }
  if (pat === 'Stripe' && item.category !== 'Accessories') {
    out.add('shirting-stripe');
  }
  if (pat === 'Herringbone' || /\b(herringbone|tweed|houndstooth|glen plaid|sharkskin)\b/.test(full)) {
    out.add('herringbone-tweed');
  }
  if (pat === 'Heathered / Donegal' || /\b(donegal|nep|seawool|birdseye|fleck|heather|marled)\b/.test(full)) {
    out.add('donegal-nep');
  }
  if (pat === 'Waffle / Textured' || /\b(waffle|cable|ribbed|pique|piqué|textured knit|ottoman|pointelle)\b/.test(full)) {
    out.add('waffle-cable');
  }
  if (
    (pat === 'Micro-Print' && !out.has('fair-isle') && !out.has('critter')) ||
    /\b(micro-print|foulard|paisley|medallion|neat print)\b/.test(full)
  ) {
    out.add('micro-print');
  }
  if (/\b(floral|botanical|palm|leaf|hibiscus|daisy|lemon|tropical|hawaiian)\b/.test(full)) {
    out.add('floral-botanical');
  }
  if (pat === 'Graphic' || /\b(graphic|print tee|illustrated|surf|sag harbor|north fork|liberty|mohonk)\b/.test(full)) {
    out.add('graphic-art');
  }
  if (/\b(argyle|geometric|diamond|aztec)\b/.test(full)) {
    out.add('argyle-geo');
  }
  if (/\b(polka|pin dot|pindot|dotted|spotted)\b/.test(full)) {
    out.add('polka-dot');
  }
  if (pat === 'Colorblock' || /\b(colorblock|color-block|contrast|two-tone|raglan)\b/.test(full)) {
    out.add('colorblock');
  }
  if (
    pat === 'Solid' &&
    !out.has('tartan') &&
    !out.has('gingham') &&
    !out.has('fair-isle') &&
    !out.has('critter') &&
    !out.has('graphic-art') &&
    !out.has('floral-botanical')
  ) {
    out.add('solid-clean');
  }

  // 2. Fabrics & Materials
  if (/\bcashmere\b/.test(full)) out.add('cashmere');
  if (/\b(merino|lambswool|virgin wool|wool)\b/.test(full) && !/\bcashmere\b/.test(full)) {
    out.add('merino-lambswool');
  }
  if (/\b(linen|hemp)\b/.test(full)) out.add('linen');
  if (/\boxford\b/.test(full)) out.add('oxford-cloth');
  if (/\b(flannel|brushed twill|chamois)\b/.test(full)) out.add('flannel');
  if (/\bcorduroy\b/.test(full)) out.add('corduroy');
  if (/\b(denim|jeans|chambray|selvedge)\b/.test(full)) out.add('denim-chambray');
  if (/\b(silk|satin)\b/.test(full)) out.add('silk');
  if (/\b(fleece|sherpa|warpstreme|performance|dri-fit|nylon|polyester|stretch|technical|shell)\b/.test(full)) {
    out.add('fleece-tech');
  }
  if (/\b(leather|suede|nubuck|woven belt|braided|calfskin)\b/.test(full) || (item.category === 'Shoes' && !/\b(canvas|knit|slide|flip)\b/.test(full))) {
    out.add('leather-suede');
  }

  // 3. Garment Cuts & Silhouettes
  if (/\b(oxford shirt|dress shirt|casual shirt|long-sleeve shirt|short-sleeve shirt|button-down|shirt)\b/.test(nameSub) && !/\b(t-shirt|tee|polo|sweatshirt|chore|overshirt)\b/.test(nameSub)) {
    out.add('button-down');
  }
  if (/\bpolo\b/.test(nameSub)) out.add('polo-shirt');
  if (/\b(t-shirt|tee|henley|tank)\b/.test(nameSub)) out.add('tee-henley');
  if (/\b(crewneck sweater|cashmere sweater|fair isle sweater|sweater)\b/.test(nameSub) && !/\b(quarter|cardigan|hoodie|vest)\b/.test(nameSub)) {
    out.add('crewneck-sweater');
  }
  if (/\b(quarter-zip|half-zip|cardigan|v-neck)\b/.test(nameSub)) out.add('quarter-zip');
  if (/\b(hoodie|sweatshirt|pullover hoodie)\b/.test(nameSub)) out.add('hoodie-sweat');
  if (item.category === 'Tailoring & Formal' || /\b(blazer|sport coat|suit)\b/.test(nameSub)) {
    out.add('blazer-suit');
  }
  if (item.category === 'Outerwear' || /\b(chore|jacket|coat|parka|shell|vest|anorak|trench|bomber)\b/.test(nameSub)) {
    out.add('chore-outerwear');
  }
  if (/\b(chino|trouser|pant|slack)\b/.test(nameSub) && !/\b(jean|denim|short|swim)\b/.test(nameSub)) {
    out.add('chino-trouser');
  }
  if (/\b(jean|denim)\b/.test(nameSub) && item.category === 'Bottoms') {
    out.add('jeans-denim');
  }
  if (/\b(short|swim|trunk|boardshort)\b/.test(nameSub)) {
    out.add('shorts-swim');
  }
  if (/\b(dress|skirt|jumpsuit|romper|gown)\b/.test(nameSub) && !/\b(dress shirt|dress shoe|dress belt|dress sock)\b/.test(nameSub)) {
    out.add('dress-skirt');
  }

  return Array.from(out);
}

/**
 * Infers all applicable Aesthetic Styles (e.g., Preppy / Ivy, Quiet Luxury, Coastal, British Country) for a garment.
 */
export function inferItemStyles(item: ClosetItem): string[] {
  const out = new Set<string>(item.customStyles ?? []);
  const micros = new Set(inferItemMicroCategories(item));
  const brand = (item.designer || '').toLowerCase();
  const full = `${item.name} ${item.subcategory} ${item.category} ${item.color} ${item.pattern} ${item.material} ${item.designer}`.toLowerCase();
  const bucket = detectGarmentColorBucket(item);

  // Preppy / Ivy
  if (
    /\b(brooks brothers|j\.?crew|bonobos|criquet|polo ralph|vineyard|charles tyrwhitt|warby parker|moscot)\b/.test(brand) ||
    micros.has('oxford-cloth') ||
    micros.has('repp-stripe') ||
    micros.has('gingham') ||
    micros.has('tartan') ||
    micros.has('critter') ||
    micros.has('quarter-zip') ||
    micros.has('chino-trouser') ||
    /\b(oxford|chino|blazer|bow tie|necktie|suspenders|loafer|boat shoe|pocket square)\b/.test(full)
  ) {
    out.add('preppy');
  }

  // Quiet Luxury / Old Money
  if (
    /\b(quince|octobre|banana republic|american woolen)\b/.test(brand) ||
    micros.has('cashmere') ||
    (micros.has('merino-lambswool') && micros.has('solid-clean')) ||
    (micros.has('linen') && micros.has('solid-clean')) ||
    (micros.has('solid-clean') &&
      ['sand', 'camel', 'navy', 'white', 'green', 'grey'].includes(bucket) &&
      ['Sweaters & Knits', 'Tailoring & Formal', 'Outerwear'].includes(item.category))
  ) {
    out.add('quiet-luxury');
  }

  // Classic Tailored / Sartorial
  if (
    item.category === 'Tailoring & Formal' ||
    /\b(charles tyrwhitt|boss|classic menswear|calvin klein)\b/.test(brand) ||
    /\b(suit|dress shirt|blazer|sport coat|necktie|bow tie|pocket square|suspenders|oxford shoe|derby|dress belt)\b/.test(full)
  ) {
    out.add('classic-tailored');
  }

  // Smart Casual / Elevated
  if (
    ['Sweaters & Knits', 'Tailoring & Formal'].includes(item.category) ||
    micros.has('button-down') ||
    micros.has('chino-trouser') ||
    micros.has('jeans-denim') ||
    micros.has('polo-shirt') ||
    /\b(watch|leather|eyeglasses|sneaker|loafer|belt)\b/.test(full)
  ) {
    if (!/\b(swim|trunk|slide|graphic|running)\b/.test(full)) {
      out.add('smart-casual');
    }
  }

  // Golf / Country Club
  if (
    /\b(criquet|bonobos|holderness|peter millar|rhoback|callaway|titleist|footjoy)\b/.test(brand) ||
    micros.has('polo-shirt') ||
    micros.has('quarter-zip') ||
    /\b(golf|performance polo|chino|short|cap|sunglass|woven belt)\b/.test(full)
  ) {
    out.add('country-club');
  }

  // Coastal / Hamptons
  if (
    /\b(marine layer|bluemint|bather|orlebar|olukai|reef|ray-ban|le specs|criquet)\b/.test(brand) ||
    micros.has('linen') ||
    /\b(sag harbor|north fork|long island|bellport|beach|coastal|seawool|rope|shackle|woven|short|swim|wayfarer|sunglass|knit polo|slide)\b/.test(
      full,
    )
  ) {
    out.add('coastal');
  }

  // Resort / Riviera
  if (
    /\b(orlebar|bather|bluemint|olukai|reef|le specs)\b/.test(brand) ||
    micros.has('linen') ||
    micros.has('floral-botanical') ||
    /\b(swim|trunk|short-sleeve|camp collar|slide|sandal|sunglass)\b/.test(full)
  ) {
    out.add('resort');
  }

  // Minimalist / Scandinavian
  if (
    /\b(uniqlo|true classic|ons|frank and oak|quince|mott & bow)\b/.test(brand) ||
    (micros.has('solid-clean') &&
      ['navy', 'black', 'grey', 'white', 'sand'].includes(bucket) &&
      !/\b(bow tie|critter|fair isle|swim)\b/.test(full))
  ) {
    out.add('minimalist');
  }

  // Parisian / Effortless
  if (
    /\b(octobre|ons|moscot|le specs|frank and oak)\b/.test(brand) ||
    micros.has('donegal-nep') ||
    /\b(chore|scarf|merino|cashmere|dark wash|selvedge|tweed)\b/.test(full)
  ) {
    out.add('parisian');
  }

  // Romantic / Soft Tailored
  if (
    micros.has('cashmere') ||
    micros.has('silk') ||
    micros.has('dress-skirt') ||
    /\b(pink|blush|rose|cream|ivory|lavender|burgundy|wine|floral)\b/.test(full)
  ) {
    out.add('romantic-soft');
  }

  // British Country / Sporting
  if (
    micros.has('tartan') ||
    micros.has('critter') ||
    micros.has('herringbone-tweed') ||
    micros.has('corduroy') ||
    micros.has('fair-isle') ||
    micros.has('donegal-nep') ||
    /\b(mallard|pointer|waxed|barbour|field|sport coat|lambswool)\b/.test(full)
  ) {
    out.add('british-country');
  }

  // Academic / Dark Academia
  if (
    micros.has('corduroy') ||
    micros.has('herringbone-tweed') ||
    micros.has('merino-lambswool') ||
    /\b(eyeglass|optical|moscot|warby|blazer|sport coat|scarf|oxford|burgundy|forest|brown|charcoal)\b/.test(full)
  ) {
    if (!/\b(swim|short|slide|graphic)\b/.test(full)) {
      out.add('academic');
    }
  }

  // Workwear / Heritage
  if (
    /\b(eddie bauer|the normal brand|frank and oak|taylor stitch|buck mason|filson|carhartt)\b/.test(brand) ||
    micros.has('flannel') ||
    micros.has('denim-chambray') ||
    micros.has('waffle-cable') ||
    /\b(chore|overshirt|work|boot|leather belt|heavyweight|canvas)\b/.test(full)
  ) {
    out.add('workwear');
  }

  // Alpine / Après-Ski
  if (
    micros.has('fair-isle') ||
    micros.has('flannel') ||
    /\b(gloves|scarf|beanie|lambswool|donegal|cashmere|coat|parka|fleece|mohonk)\b/.test(full)
  ) {
    out.add('alpine');
  }

  // Vintage / Retro
  if (
    micros.has('critter') ||
    micros.has('corduroy') ||
    micros.has('repp-stripe') ||
    /\b(moscot|ray-ban|tortoise|fair isle|tweed|graphic|suspenders|bow tie)\b/.test(full)
  ) {
    out.add('vintage-retro');
  }

  // Athleisure / Sporty
  if (
    /\b(nike|asics|new balance|c9|kolo|lululemon|vuori|rhone|ouray|new era)\b/.test(brand) ||
    micros.has('hoodie-sweat') ||
    /\b(sneaker|running|athletic|hoodie|cap|slide|performance)\b/.test(full)
  ) {
    out.add('athleisure');
  }

  // Outdoorsy / Gorpcore
  if (
    /\b(patagonia|cotopaxi|columbia|eddie bauer|north face|arc'teryx)\b/.test(brand) ||
    micros.has('colorblock') ||
    (micros.has('fleece-tech') && ['Outerwear', 'Sweaters & Knits', 'Accessories'].includes(item.category)) ||
    /\b(coat|shell|parka|fleece|gloves|trail|mohonk|camp)\b/.test(full)
  ) {
    out.add('gorpcore');
  }

  // Streetwear / Graphic
  if (
    /\b(new era|cronulla|chloe feldman|nike|new balance|zara)\b/.test(brand) ||
    micros.has('graphic-art') ||
    micros.has('hoodie-sweat') ||
    /\b(cap|sneaker|graphic)\b/.test(full)
  ) {
    out.add('streetwear');
  }

  // Bohemian / Artisanal
  if (
    micros.has('floral-botanical') ||
    micros.has('micro-print') ||
    /\b(seawool|linen|bracelet|beaded|rope|woven|chloe feldman)\b/.test(full)
  ) {
    out.add('bohemian');
  }

  // Edgy / Modern Sleek
  if (
    /\b(armani|zara|boss|le specs)\b/.test(brand) ||
    (['black', 'grey'].includes(bucket) &&
      micros.has('solid-clean') &&
      ['Outerwear', 'Tailoring & Formal', 'Bottoms', 'Accessories'].includes(item.category))
  ) {
    out.add('edgy-modern');
  }

  return Array.from(out);
}

/**
 * Evaluates whether a single garment belongs in the filtered Closet pool when a user
 * selects a Combination Style directly inside the Closet catalog.
 */
export function itemMatchesCombinationStyleInCloset(
  item: ClosetItem,
  comboId: string,
  anchorBuckets: string[] = [],
): boolean {
  if (!comboId || comboId === 'All') return true;
  const bucket = detectGarmentColorBucket(item);
  const micros = new Set(inferItemMicroCategories(item));
  const full = `${item.name} ${item.subcategory} ${item.category} ${item.pattern} ${item.material}`.toLowerCase();

  switch (comboId) {
    case 'monochromatic':
      if (anchorBuckets.length > 0) {
        return anchorBuckets.some((ab) => areMonochromaticBuckets(bucket, ab));
      }
      // Without a specific color/anchor selected, show clean monochrome-ready pieces (navy/blue, grey/black, camel/sand)
      return ['navy', 'blue', 'grey', 'black', 'camel', 'sand', 'white', 'green'].includes(bucket) && !micros.has('graphic-art');
    case 'tonal':
      return ['white', 'sand', 'camel', 'grey', 'green', 'brown'].includes(bucket) && !micros.has('graphic-art');
    case 'eclectic':
      return !micros.has('solid-clean') || micros.has('corduroy') || micros.has('herringbone-tweed') || micros.has('donegal-nep');
    case 'high-low':
      return (
        micros.has('blazer-suit') ||
        micros.has('tee-henley') ||
        micros.has('hoodie-sweat') ||
        micros.has('jeans-denim') ||
        /\b(sneaker|cashmere|cap|oxford)\b/.test(full)
      );
    case 'high-contrast':
      return ['white', 'navy', 'black', 'grey'].includes(bucket);
    case 'complementary':
      return ['navy', 'blue', 'green', 'camel', 'rust'].includes(bucket);
    case 'analogous':
      return ['navy', 'blue', 'green', 'camel', 'rust', 'brown'].includes(bucket);
    case 'texture-rich':
      return isTactileTextureItem(item);
    case 'column-of-color':
      return item.category === 'Outerwear' || item.category === 'Tailoring & Formal' || micros.has('solid-clean');
    case 'sandwich':
      return ['Tops', 'Sweaters & Knits', 'Bottoms', 'Shoes'].includes(item.category);
    case 'three-color':
      return ['navy', 'white', 'camel', 'sand', 'green', 'grey', 'blue', 'rust'].includes(bucket);
    case 'earth-woods':
      return ['green', 'camel', 'sand', 'brown', 'rust'].includes(bucket);
    case 'coastal-cool':
      return ['navy', 'blue', 'white', 'sand'].includes(bucket);
    case 'indigo-tonal':
      return ['navy', 'blue'].includes(bucket) || micros.has('denim-chambray');
    case 'dark-sleek':
      return ['black', 'grey', 'navy', 'brown'].includes(bucket) && bucket !== 'white';
    default:
      return true;
  }
}

/**
 * Evaluates whether a complete multi-piece outfit exhibits a given Combination Style.
 */
export function outfitMatchesCombinationStyle(pieces: ClosetItem[], comboId: string): boolean {
  if (!comboId || comboId === 'All' || pieces.length === 0) return true;
  const garments = pieces.filter((p) => ['Tops', 'Sweaters & Knits', 'Bottoms', 'Outerwear', 'Tailoring & Formal'].includes(p.category));
  const checkPool = garments.length >= 2 ? garments : pieces;
  const buckets = checkPool.map(detectGarmentColorBucket);
  const uniqueBuckets = Array.from(new Set(buckets));

  switch (comboId) {
    case 'monochromatic':
      return checkPool.every((p) => areMonochromaticBuckets(detectGarmentColorBucket(p), buckets[0]));
    case 'tonal':
      return checkPool.every((p) => ['white', 'sand', 'camel', 'grey', 'green', 'brown'].includes(detectGarmentColorBucket(p)));
    case 'eclectic':
      return pieces.some((p) => {
        const m = inferItemMicroCategories(p);
        return (
          m.includes('tartan') ||
          m.includes('fair-isle') ||
          m.includes('critter') ||
          m.includes('gingham') ||
          m.includes('repp-stripe') ||
          m.includes('graphic-art') ||
          m.includes('corduroy')
        );
      });
    case 'high-low': {
      const hasHigh = pieces.some((p) => p.category === 'Tailoring & Formal' || /\b(blazer|sport coat|suit|cashmere|dress shirt)\b/.test(`${p.name} ${p.subcategory}`.toLowerCase()));
      const hasLow = pieces.some((p) => /\b(jean|denim|t-shirt|tee|hoodie|sneaker|cap|short)\b/.test(`${p.name} ${p.subcategory}`.toLowerCase()));
      return hasHigh && hasLow;
    }
    case 'high-contrast': {
      const hasLight = buckets.some((b) => b === 'white' || b === 'sand');
      const hasDark = buckets.some((b) => b === 'navy' || b === 'black' || b === 'grey');
      return hasLight && hasDark;
    }
    case 'complementary':
      return (
        (buckets.includes('navy') && (buckets.includes('camel') || buckets.includes('rust'))) ||
        (buckets.includes('green') && (buckets.includes('camel') || buckets.includes('rust'))) ||
        (buckets.includes('blue') && (buckets.includes('camel') || buckets.includes('brown')))
      );
    case 'analogous':
      return (
        checkPool.every((p) => ['navy', 'blue', 'green', 'white'].includes(detectGarmentColorBucket(p))) ||
        checkPool.every((p) => ['camel', 'sand', 'brown', 'rust', 'white'].includes(detectGarmentColorBucket(p)))
      );
    case 'texture-rich':
      return pieces.filter(isTactileTextureItem).length >= 2;
    case 'column-of-color': {
      const outer = pieces.find((p) => p.category === 'Outerwear' || p.category === 'Tailoring & Formal');
      const top = pieces.find((p) => p.category === 'Tops' || p.category === 'Sweaters & Knits');
      const bottom = pieces.find((p) => p.category === 'Bottoms');
      if (!outer || !top || !bottom) return false;
      return areMonochromaticBuckets(detectGarmentColorBucket(top), detectGarmentColorBucket(bottom)) &&
        !areMonochromaticBuckets(detectGarmentColorBucket(outer), detectGarmentColorBucket(top));
    }
    case 'sandwich': {
      const upper = pieces.find((p) => ['Tops', 'Sweaters & Knits', 'Outerwear'].includes(p.category));
      const btm = pieces.find((p) => p.category === 'Bottoms');
      const shoe = pieces.find((p) => p.category === 'Shoes');
      if (!upper || !btm || !shoe) return false;
      return areMonochromaticBuckets(detectGarmentColorBucket(upper), detectGarmentColorBucket(shoe)) &&
        !areMonochromaticBuckets(detectGarmentColorBucket(upper), detectGarmentColorBucket(btm));
    }
    case 'three-color':
      return uniqueBuckets.length >= 3;
    case 'earth-woods':
      return checkPool.every((p) => ['green', 'camel', 'sand', 'brown', 'rust', 'navy'].includes(detectGarmentColorBucket(p))) &&
        buckets.some((b) => ['green', 'camel', 'brown', 'rust'].includes(b));
    case 'coastal-cool':
      return checkPool.every((p) => ['navy', 'blue', 'white', 'sand'].includes(detectGarmentColorBucket(p)));
    case 'indigo-tonal':
      return buckets.filter((b) => b === 'navy' || b === 'blue').length >= 2;
    case 'dark-sleek':
      return checkPool.every((p) => ['black', 'grey', 'navy', 'brown'].includes(detectGarmentColorBucket(p)));
    default:
      return true;
  }
}

export function outfitMatchesStyle(pieces: ClosetItem[], styleId: string): boolean {
  if (!styleId || styleId === 'All') return true;
  const hits = pieces.filter((p) => inferItemStyles(p).includes(styleId)).length;
  return hits >= Math.min(2, Math.max(1, Math.ceil(pieces.length * 0.4)));
}

export function outfitMatchesMicroCategory(pieces: ClosetItem[], microId: string): boolean {
  if (!microId || microId === 'All') return true;
  return pieces.some((p) => inferItemMicroCategories(p).includes(microId));
}

export function detectTaxonomiesInPrompt(query: string): {
  styleId?: string;
  microCategoryId?: string;
  combinationStyleId?: string;
} {
  const q = query.toLowerCase();
  let styleId: string | undefined;
  let microCategoryId: string | undefined;
  let combinationStyleId: string | undefined;

  // Combination styles
  if (/\b(monochromatic|monochrome|single[- ]hue|all[- ](?:navy|blue|black|grey|camel|green|white))\b/.test(q)) {
    combinationStyleId = 'monochromatic';
  } else if (/\b(tonal|neutral[- ]on[- ]neutral|all neutral|soft neutral)\b/.test(q)) {
    combinationStyleId = 'tonal';
  } else if (/\b(eclectic|pattern[- ]play|mix(?:ed)? pattern|maximalist|quirky)\b/.test(q)) {
    combinationStyleId = 'eclectic';
  } else if (/\b(high[- ]low|smart[- ]street|blazer with (?:tee|jeans|sneakers))\b/.test(q)) {
    combinationStyleId = 'high-low';
  } else if (/\b(high[- ]contrast|crisp contrast|black and white)\b/.test(q)) {
    combinationStyleId = 'high-contrast';
  } else if (/\b(complementary|color[- ]pop|accent color)\b/.test(q)) {
    combinationStyleId = 'complementary';
  } else if (/\b(analogous)\b/.test(q)) {
    combinationStyleId = 'analogous';
  } else if (/\b(texture[- ]rich|textured layers|heavy texture)\b/.test(q)) {
    combinationStyleId = 'texture-rich';
  } else if (/\b(column of color|color column)\b/.test(q)) {
    combinationStyleId = 'column-of-color';
  } else if (/\b(sandwich(?: dressing| method| rule)?)\b/.test(q)) {
    combinationStyleId = 'sandwich';
  } else if (/\b(3[- ]color|three[- ]color)\b/.test(q)) {
    combinationStyleId = 'three-color';
  } else if (/\b(earth(?:y| & woods| tones)?|woodland|autumnal)\b/.test(q)) {
    combinationStyleId = 'earth-woods';
  } else if (/\b(coastal cool|maritime|nautical palette)\b/.test(q)) {
    combinationStyleId = 'coastal-cool';
  } else if (/\b(double denim|indigo tonal|canadian tuxedo)\b/.test(q)) {
    combinationStyleId = 'indigo-tonal';
  } else if (/\b(dark (?:and|&) moody|dark monochrome|all dark)\b/.test(q)) {
    combinationStyleId = 'dark-sleek';
  }

  // Styles
  const styleChecks: Array<[string, RegExp]> = [
    ['preppy', /\b(preppy|ivy|ivy league|new england|trad)\b/],
    ['quiet-luxury', /\b(quiet luxury|old money|stealth wealth|understated luxury)\b/],
    ['classic-tailored', /\b(sartorial|classic tailored|boardroom|suiting)\b/],
    ['british-country', /\b(british country|countryside|english country|sporting|heritage country)\b/],
    ['academic', /\b(academia|dark academia|professor|collegiate|bookish)\b/],
    ['workwear', /\b(workwear|rugged|heritage work|americana|utilitarian)\b/],
    ['coastal', /\b(coastal|hamptons|bellport|sag harbor|beach club|nautical)\b/],
    ['resort', /\b(resort|riviera|vacation|poolside|island)\b/],
    ['minimalist', /\b(minimalist|minimal|scandi|scandinavian|clean lines)\b/],
    ['parisian', /\b(parisian|french|left bank)\b/],
    ['romantic-soft', /\b(romantic|soft tailored)\b/],
    ['country-club', /\b(country club|golf|clubhouse|tee time)\b/],
    ['athleisure', /\b(athleisure|sporty|gym[- ]to[- ]street)\b/],
    ['gorpcore', /\b(gorpcore|outdoorsy|trail|hiking|camp)\b/],
    ['alpine', /\b(alpine|apres[- ]ski|après[- ]ski|cabin|ski lodge)\b/],
    ['streetwear', /\b(streetwear|street style|skate|surf)\b/],
    ['vintage-retro', /\b(vintage|retro|throwback|mid-century)\b/],
    ['bohemian', /\b(bohemian|boho|artisanal)\b/],
    ['edgy-modern', /\b(edgy|modern sleek|avant)\b/],
  ];
  for (const [id, rx] of styleChecks) {
    if (rx.test(q)) {
      styleId = id;
      break;
    }
  }

  // Micro-categories / Motifs
  const microChecks: Array<[string, RegExp]> = [
    ['tartan', /\b(tartan|highland plaid|plaid)\b/],
    ['gingham', /\b(gingham|tattersall)\b/],
    ['windowpane', /\b(windowpane|grid check)\b/],
    ['fair-isle', /\b(fair\s*isle|nordic)\b/],
    ['critter', /\b(critter|mallard|duck|pointer dog|jacquard)\b/],
    ['repp-stripe', /\b(repp|breton|block stripe|regimental)\b/],
    ['herringbone-tweed', /\b(herringbone|tweed|houndstooth)\b/],
    ['donegal-nep', /\b(donegal|seawool|nep|birdseye)\b/],
    ['waffle-cable', /\b(waffle|cable knit|pique|piqué)\b/],
    ['micro-print', /\b(micro[- ]print|paisley|foulard)\b/],
    ['floral-botanical', /\b(floral|botanical|tropical)\b/],
    ['graphic-art', /\b(graphic tee|graphic|illustrated)\b/],
    ['argyle-geo', /\b(argyle|geometric)\b/],
    ['polka-dot', /\b(polka dot|pin dot)\b/],
    ['cashmere', /\b(cashmere)\b/],
    ['merino-lambswool', /\b(merino|lambswool)\b/],
    ['linen', /\b(linen)\b/],
    ['oxford-cloth', /\b(ocbd|oxford shirt|oxford cloth)\b/],
    ['flannel', /\b(flannel)\b/],
    ['corduroy', /\b(corduroy|cords)\b/],
    ['denim-chambray', /\b(chambray|selvedge)\b/],
  ];
  for (const [id, rx] of microChecks) {
    if (rx.test(q)) {
      microCategoryId = id;
      break;
    }
  }

  return { styleId, microCategoryId, combinationStyleId };
}
