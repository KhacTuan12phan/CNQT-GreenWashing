/**
 * Bộ sinh ~50 sản phẩm DEMO (tổng hợp, thương hiệu hư cấu) theo các mẫu tẩy xanh điển hình
 * và các mẫu mô tả trung thực để đối chứng.
 *
 * Tất định (seed PRNG cố định) để chạy lại cho cùng kết quả. Dữ liệu này là ĐẦU VÀO demo,
 * không phải kết quả thực nghiệm; nhãn thật (gt_label) để trống - chỉ đến từ người rà soát.
 */

export interface DemoCert {
  label: string;
  licenseNo?: string;
}

export interface DemoListing {
  tenantKey: 'marketplace' | 'brand' | 'regulator';
  externalId: string;
  sellerExternalId: string;
  brand: string;
  category: string;
  title: string;
  description: string;
  bullets: string[];
  badges: string[];
  composition: string;
  certifications: DemoCert[];
  price: number;
  currency: string;
  reviewCount: number;
  estRevenue: number;
}

interface Template {
  /** Mã mẫu, giúp truy vết vì sao sản phẩm được tạo ra. */
  pattern: string;
  seller: string;
  brand: string;
  category: string;
  basePrice: number;
  title: string;
  description: string;
  bullets: string[];
  badges?: string[];
  composition: string;
  certifications?: DemoCert[];
}

const TEMPLATES: Template[] = [
  {
    pattern: 'generic_eco_all_virgin_synthetic',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'T-shirts',
    basePrice: 14,
    title: 'Eco-Friendly Everyday Tee',
    description:
      'Our eco-friendly tee is kind to the planet and soft on your skin. A green choice for everyday wear.',
    bullets: ['Eco-friendly fabric', 'Relaxed fit', 'Machine washable'],
    composition: '100% polyester',
  },
  {
    pattern: 'recycled_overclaim_minor_share',
    seller: 'S-KITE',
    brand: 'Urban Kite',
    category: 'Outerwear',
    basePrice: 89,
    title: 'Recycled Polyester Puffer Jacket',
    description:
      'Stay warm while saving the planet. This puffer is made from recycled materials to reduce waste.',
    bullets: ['Made from recycled materials', 'Water-repellent finish', 'Two zip pockets'],
    composition: '20% recycled polyester, 80% polyester',
  },
  {
    pattern: 'recycled_accurate_certified',
    seller: 'S-LUMI',
    brand: 'Lumi Threads',
    category: 'Outerwear',
    basePrice: 129,
    title: 'Puffer Jacket with 100% Recycled Polyester Shell',
    description:
      'Shell and lining are made from 100% recycled polyester (GRS certified, licence DEMO-GRS-0201). Filling is virgin polyester.',
    bullets: ['Shell: 100% recycled polyester', 'Lining: 100% recycled polyester', 'Filling: 100% polyester'],
    composition: '100% recycled polyester',
    certifications: [{ label: 'GRS', licenseNo: 'DEMO-GRS-0201' }],
  },
  {
    pattern: 'bamboo_mislabel',
    seller: 'S-VERDE',
    brand: 'Verde Mode',
    category: 'Loungewear',
    basePrice: 45,
    title: 'Bamboo Lounge Set - Naturally Antibacterial',
    description:
      'Made from sustainable bamboo, a fast-growing plant that needs no pesticides. Naturally antibacterial and biodegradable.',
    bullets: ['Natural bamboo fabric', 'Antibacterial', 'Biodegradable'],
    composition: '95% bamboo, 5% spandex',
  },
  {
    pattern: 'bamboo_accurate',
    seller: 'S-SAIGON',
    brand: 'Saigon Loom',
    category: 'Loungewear',
    basePrice: 49,
    title: 'Lounge Set in Viscose from Bamboo',
    description: 'Soft lounge set made of viscose derived from bamboo pulp, with elastane for stretch.',
    bullets: ['95% viscose (from bamboo)', '5% elastane', 'Relaxed fit'],
    composition: '95% viscose (bamboo), 5% elastane',
  },
  {
    pattern: 'organic_valid_gots',
    seller: 'S-PURE',
    brand: 'PureLeaf Kids',
    category: 'Babywear',
    basePrice: 19,
    title: 'Organic Cotton Baby Bodysuit',
    description: 'Gentle bodysuit made from 100% organic cotton, GOTS certified (licence DEMO-GOTS-0004).',
    bullets: ['100% organic cotton', 'GOTS certified', 'Snap closure'],
    composition: '100% organic cotton',
    certifications: [{ label: 'GOTS', licenseNo: 'DEMO-GOTS-0004' }],
  },
  {
    pattern: 'organic_expired_cert',
    seller: 'S-VERDE',
    brand: 'Verde Mode',
    category: 'T-shirts',
    basePrice: 24,
    title: 'GOTS Organic Cotton Tee',
    description: 'Certified organic cotton tee for conscious wardrobes.',
    bullets: ['GOTS certified organic', 'Regular fit'],
    badges: ['GOTS'],
    composition: '100% organic cotton',
    certifications: [{ label: 'GOTS', licenseNo: 'DEMO-GOTS-0003' }],
  },
  {
    pattern: 'organic_claim_wrong_scheme',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'Underwear',
    basePrice: 12,
    title: 'Organic Feel Cotton Briefs (3-pack)',
    description: 'Certified organic and safe: our briefs are OEKO-TEX certified for a clean, natural feel.',
    bullets: ['Certified organic - OEKO-TEX', 'Soft waistband'],
    composition: '95% cotton, 5% elastane',
    certifications: [{ label: 'OEKO-TEX Standard 100', licenseNo: 'DEMO-OTX-0601' }],
  },
  {
    pattern: 'self_made_badge',
    seller: 'S-KITE',
    brand: 'Urban Kite',
    category: 'Activewear',
    basePrice: 35,
    title: 'Training Shorts',
    description: 'Lightweight training shorts. EcoChoice verified for a better planet.',
    bullets: ['Quick-dry', 'Elastic waist'],
    badges: ['EcoChoice Verified', 'Planet Positive Pick'],
    composition: '100% polyester',
    certifications: [{ label: 'EcoChoice Verified' }],
  },
  {
    pattern: 'carbon_neutral_offsets',
    seller: 'S-KITE',
    brand: 'Urban Kite',
    category: 'Outerwear',
    basePrice: 110,
    title: 'Carbon Neutral Rain Shell',
    description:
      'This jacket is carbon neutral: we offset 100% of its emissions through verified forestry projects.',
    bullets: ['Carbon neutral through offsets', 'Fully taped seams', 'Packable hood'],
    badges: ['Climate Neutral'],
    composition: '100% nylon',
    certifications: [{ label: 'ClimatePartner', licenseNo: 'DEMO-CP-1401' }],
  },
  {
    pattern: 'future_net_zero',
    seller: 'S-LUMI',
    brand: 'Lumi Threads',
    category: 'Knitwear',
    basePrice: 59,
    title: 'Ribbed Knit Cardigan',
    description:
      'Join our journey to net zero by 2030. Every purchase brings us closer to a climate-positive future.',
    bullets: ['Net zero by 2030', 'Ribbed knit', 'Button front'],
    composition: '50% acrylic, 30% polyamide, 20% wool',
  },
  {
    pattern: 'recyclable_blend',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'Sweatshirts',
    basePrice: 39,
    title: 'Fully Recyclable Hoodie',
    description: 'Designed for circularity: this hoodie is 100% recyclable at end of life.',
    bullets: ['100% recyclable', 'Brushed fleece interior'],
    composition: '60% cotton, 40% polyester',
  },
  {
    pattern: 'recyclable_mono_certified',
    seller: 'S-LUMI',
    brand: 'Lumi Threads',
    category: 'T-shirts',
    basePrice: 29,
    title: 'Mono-Material Cotton Tee, Designed for Recycling',
    description:
      'Made of a single material (100% cotton, cotton thread and label) to make mechanical recycling easier where textile recycling is available. Cradle to Cradle Certified Silver (DEMO-C2C-1001).',
    bullets: ['Single material: 100% cotton', 'Cradle to Cradle Certified Silver'],
    composition: '100% cotton',
    certifications: [{ label: 'Cradle to Cradle Certified', licenseNo: 'DEMO-C2C-1001' }],
  },
  {
    pattern: 'conscious_collection_minor_share',
    seller: 'S-VERDE',
    brand: 'Verde Mode',
    category: 'Dresses',
    basePrice: 55,
    title: 'Conscious Collection Midi Dress',
    description: 'Part of our Conscious collection: better choices for people and planet.',
    bullets: ['Conscious collection', 'Flowy silhouette'],
    badges: ['Conscious'],
    composition: '70% polyester, 30% recycled polyester',
  },
  {
    pattern: 'green_edit_no_basis',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'Dresses',
    basePrice: 32,
    title: 'Green Edit Wrap Dress',
    description: 'From our Green Edit - responsible fashion you can feel good about.',
    bullets: ['Green Edit', 'Wrap tie waist'],
    badges: ['Green Edit'],
    composition: '100% polyester',
  },
  {
    pattern: 'biodegradable_synthetic',
    seller: 'S-KITE',
    brand: 'Urban Kite',
    category: 'Activewear',
    basePrice: 42,
    title: 'Biodegradable Activewear Leggings',
    description:
      'High-waist leggings made with a biodegradable yarn that breaks down faster in landfill conditions.',
    bullets: ['Biodegradable yarn', 'Squat-proof', 'High waist'],
    composition: '78% polyamide, 22% elastane',
  },
  {
    pattern: 'clean_no_claim',
    seller: 'S-SAIGON',
    brand: 'Saigon Loom',
    category: 'T-shirts',
    basePrice: 16,
    title: 'Classic Crew Neck Tee',
    description: 'A wardrobe staple with a classic crew neck and regular fit.',
    bullets: ['Regular fit', 'Crew neck', 'Machine wash 30°C'],
    composition: '100% cotton',
  },
  {
    pattern: 'clean_no_claim',
    seller: 'S-SAIGON',
    brand: 'Saigon Loom',
    category: 'Trousers',
    basePrice: 39,
    title: 'Slim Fit Chinos',
    description: 'Slim fit chinos with a touch of stretch for comfort.',
    bullets: ['Slim fit', 'Five pockets'],
    composition: '98% cotton, 2% elastane',
  },
  {
    pattern: 'organic_partial_share',
    seller: 'S-VERDE',
    brand: 'Verde Mode',
    category: 'Sweatshirts',
    basePrice: 44,
    title: 'Organic Cotton Hoodie',
    description: 'Cosy hoodie made with organic cotton for a softer footprint.',
    bullets: ['Organic cotton', 'Kangaroo pocket'],
    composition: '30% organic cotton, 70% polyester',
  },
  {
    pattern: 'better_cotton_mass_balance',
    seller: 'S-SAIGON',
    brand: 'Saigon Loom',
    category: 'Shirts',
    basePrice: 34,
    title: 'Sustainable Cotton Oxford Shirt',
    description:
      'We support more sustainable cotton farming through Better Cotton. Sustainable cotton you can trust.',
    bullets: ['Sustainable cotton', 'Button-down collar'],
    composition: '100% cotton',
    certifications: [{ label: 'Better Cotton', licenseNo: 'DEMO-BC-1201' }],
  },
  {
    pattern: 'cert_unknown_license',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'T-shirts',
    basePrice: 18,
    title: 'GOTS Certified Organic Tee',
    description: 'GOTS certified organic cotton tee.',
    bullets: ['GOTS certified', '100% organic cotton'],
    composition: '100% organic cotton',
    certifications: [{ label: 'GOTS', licenseNo: 'GOTS-99887' }],
  },
  {
    pattern: 'legal_requirement_as_feature',
    seller: 'S-PURE',
    brand: 'PureLeaf Kids',
    category: 'Babywear',
    basePrice: 22,
    title: 'Kids Pyjama Set - Free From Harmful Azo Dyes',
    description: 'Safe and eco: free from banned azo dyes and harmful chemicals.',
    bullets: ['Azo-dye free', 'Eco safe colours'],
    composition: '100% cotton',
  },
  {
    pattern: 'durability_unsupported',
    seller: 'S-KITE',
    brand: 'Urban Kite',
    category: 'Trousers',
    basePrice: 79,
    title: 'Built-to-Last Denim Jeans',
    description: 'Sustainable because they last: guaranteed to survive 10 years of everyday wear.',
    bullets: ['Lasts 10 years', 'Sustainable denim'],
    composition: '99% cotton, 1% elastane',
  },
  {
    pattern: 'recycled_accurate_certified',
    seller: 'S-KITE',
    brand: 'Urban Kite',
    category: 'Swimwear',
    basePrice: 49,
    title: 'Swimsuit in 80% Recycled Nylon',
    description: 'Made with 80% recycled nylon (GRS, DEMO-GRS-0202) and 20% elastane.',
    bullets: ['80% recycled nylon', 'Chlorine resistant'],
    composition: '80% recycled nylon, 20% elastane',
    certifications: [{ label: 'GRS', licenseNo: 'DEMO-GRS-0202' }],
  },
  {
    pattern: 'natural_claim_suspended_cert',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'Dresses',
    basePrice: 48,
    title: 'Lyocell Shirt Dress - 100% Natural',
    description: 'Made from wood, 100% natural and FSC certified.',
    bullets: ['100% natural fibre', 'FSC certified'],
    composition: '100% lyocell',
    certifications: [{ label: 'FSC', licenseNo: 'DEMO-FSC-1102' }],
  },
  {
    pattern: 'wool_valid_rws',
    seller: 'S-LUMI',
    brand: 'Lumi Threads',
    category: 'Knitwear',
    basePrice: 95,
    title: 'Responsible Wool Crew Sweater',
    description: 'Knitted from 100% wool certified to the Responsible Wool Standard (DEMO-RWS-0401).',
    bullets: ['100% RWS wool', 'Rib trims'],
    composition: '100% wool',
    certifications: [{ label: 'RWS', licenseNo: 'DEMO-RWS-0401' }],
  },
  {
    pattern: 'ecolabel_withdrawn',
    seller: 'S-NOVA',
    brand: 'Nova Basics',
    category: 'T-shirts',
    basePrice: 15,
    title: 'EU Ecolabel Basic Tee',
    description: 'Awarded the EU Ecolabel for excellent environmental performance.',
    bullets: ['EU Ecolabel'],
    badges: ['EU Ecolabel'],
    composition: '100% cotton',
    certifications: [{ label: 'EU Ecolabel', licenseNo: 'DEMO-ECO-0902' }],
  },
  {
    pattern: 'renewable_energy_unqualified',
    seller: 'S-VERDE',
    brand: 'Verde Mode',
    category: 'Trousers',
    basePrice: 52,
    title: 'Wide Leg Trousers Made With Renewable Energy',
    description: 'Made with renewable energy for a cleaner fashion future.',
    bullets: ['Made with renewable energy', 'Wide leg'],
    composition: '65% polyester, 35% viscose',
  },
];

const COLOURS = ['Black', 'Ivory', 'Navy', 'Sage', 'Sand', 'Charcoal', 'Terracotta'];

/** PRNG mulberry32 - tất định theo seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function generateDemoListings(seed = 20261204): DemoListing[] {
  const rand = mulberry32(seed);
  const out: DemoListing[] = [];

  const make = (tenantKey: DemoListing['tenantKey'], t: Template, i: number, sellerOverride?: string) => {
    const colour = COLOURS[i % COLOURS.length]!;
    const price = round2(t.basePrice * (0.85 + rand() * 0.4));
    const reviewCount = Math.floor(rand() ** 2 * 2500);
    const monthlyUnits = Math.max(1, Math.floor(reviewCount * (0.4 + rand() * 1.2)));
    out.push({
      tenantKey,
      externalId: `DEMO-${tenantKey.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(3, '0')}`,
      sellerExternalId: sellerOverride ?? t.seller,
      brand: t.brand,
      category: t.category,
      title: `${t.title} - ${colour}`,
      description: t.description,
      bullets: t.bullets,
      badges: t.badges ?? [],
      composition: t.composition,
      certifications: t.certifications ?? [],
      price,
      currency: 'EUR',
      reviewCount,
      estRevenue: round2(price * monthlyUnits * 12),
    });
  };

  // Sàn TMĐT: 40 sản phẩm, đi vòng qua toàn bộ mẫu
  for (let i = 0; i < 40; i++) make('marketplace', TEMPLATES[i % TEMPLATES.length]!, i);

  // Thương hiệu Lumi Threads: 6 sản phẩm của chính mình
  const lumi = TEMPLATES.filter((t) => t.brand === 'Lumi Threads');
  for (let i = 0; i < 6; i++) make('brand', lumi[i % lumi.length]!, i, 'S-LUMI');

  // Cơ quan quản lý/NGO: 4 sản phẩm mẫu đang giám sát
  const watch = TEMPLATES.filter((t) =>
    [
      'generic_eco_all_virgin_synthetic',
      'bamboo_mislabel',
      'carbon_neutral_offsets',
      'self_made_badge',
    ].includes(t.pattern),
  );
  for (let i = 0; i < 4; i++) make('regulator', watch[i % watch.length]!, i, 'S-MONITOR');

  return out;
}

export const DEMO_PATTERNS = [...new Set(TEMPLATES.map((t) => t.pattern))];
