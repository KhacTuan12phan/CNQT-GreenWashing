/**
 * Sinh ngẫu nhiên một sản phẩm DEMO song ngữ (VI + EN) cho nút "Điền mẫu" ở trang Phân tích.
 *
 * Mỗi lần ghép từ các kho rời nhau: loại sản phẩm, thành phần sợi, thương hiệu hư cấu, màu, đặc điểm,
 * 1-3 kiểu tuyên bố xanh (đúng hoặc phóng đại so với thành phần) và chứng nhận (hợp lệ, hết hạn, sai
 * phạm vi, tự đặt...). Lần sinh sau luôn khác lần trước về loại sản phẩm, thương hiệu và kiểu tuyên bố.
 * Dữ liệu là mẫu thử, không phải sản phẩm thật.
 */
import type { ContentLanguage } from '@cnqt/shared';

export interface SampleText {
  title: string;
  description: string;
  bullets: string[];
  badges: string[];
}

export interface SampleListing {
  text: Record<ContentLanguage, SampleText>;
  composition: string;
  /** Mỗi dòng "Nhãn | Số giấy phép" như ô nhập trong form. */
  certifications: string[];
  externalId: string;
  sellerExternalId: string;
  brand: string;
  category: Record<ContentLanguage, string>;
  price: string;
  currency: string;
  /** Khoá để lần sinh sau tránh lặp. */
  signature: { kind: string; brand: string; colour: string; scenarios: string[] };
}

type Bi = { en: string; vi: string };
type Rand = () => number;

const pick = <T>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
const chance = (r: Rand, p: number) => r() < p;
const shuffle = <T>(r: Rand, xs: readonly T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

type FiberKey =
  | 'cotton'
  | 'polyester'
  | 'nylon'
  | 'elastane'
  | 'wool'
  | 'viscose'
  | 'lyocell'
  | 'linen'
  | 'acrylic'
  | 'bamboo';

const FIBERS: Record<
  FiberKey,
  { en: string; vi: string; recyclable: boolean; organic: boolean; synthetic: boolean }
> = {
  cotton: { en: 'cotton', vi: 'cotton', recyclable: true, organic: true, synthetic: false },
  polyester: { en: 'polyester', vi: 'polyester', recyclable: true, organic: false, synthetic: true },
  nylon: { en: 'nylon', vi: 'nylon', recyclable: true, organic: false, synthetic: true },
  elastane: { en: 'elastane', vi: 'elastane', recyclable: false, organic: false, synthetic: true },
  wool: { en: 'wool', vi: 'len', recyclable: true, organic: false, synthetic: false },
  viscose: { en: 'viscose', vi: 'viscose', recyclable: false, organic: false, synthetic: false },
  lyocell: { en: 'lyocell', vi: 'lyocell', recyclable: false, organic: false, synthetic: false },
  linen: { en: 'linen', vi: 'lanh', recyclable: false, organic: true, synthetic: false },
  acrylic: { en: 'acrylic', vi: 'acrylic', recyclable: false, organic: false, synthetic: true },
  bamboo: { en: 'bamboo', vi: 'tre', recyclable: false, organic: false, synthetic: false },
};

interface Kind {
  key: string;
  name: Bi;
  category: Bi;
  price: [number, number];
  /** Sợi chính và sợi phụ có thể pha. */
  main: FiberKey[];
  blend: FiberKey[];
  features: Bi[];
}

const KINDS: Kind[] = [
  {
    key: 'tee',
    name: { en: 'Crew Neck Tee', vi: 'Áo thun cổ tròn' },
    category: { en: 'T-shirts', vi: 'Áo thun' },
    price: [12, 35],
    main: ['cotton', 'polyester', 'lyocell'],
    blend: ['elastane', 'polyester'],
    features: [
      { en: 'Regular fit', vi: 'Dáng thường' },
      { en: 'Ribbed neckline', vi: 'Cổ bo gân' },
      { en: 'Pre-shrunk', vi: 'Đã xử lý co rút' },
    ],
  },
  {
    key: 'hoodie',
    name: { en: 'Zip Hoodie', vi: 'Áo hoodie khoá kéo' },
    category: { en: 'Sweatshirts', vi: 'Áo nỉ' },
    price: [35, 75],
    main: ['cotton', 'polyester'],
    blend: ['polyester', 'elastane'],
    features: [
      { en: 'Brushed fleece inside', vi: 'Lót nỉ chải bông' },
      { en: 'Kangaroo pocket', vi: 'Túi kangaroo' },
      { en: 'Adjustable hood', vi: 'Mũ điều chỉnh' },
    ],
  },
  {
    key: 'puffer',
    name: { en: 'Puffer Jacket', vi: 'Áo phao' },
    category: { en: 'Outerwear', vi: 'Áo khoác' },
    price: [79, 189],
    main: ['polyester', 'nylon'],
    blend: ['polyester'],
    features: [
      { en: 'Water-repellent finish', vi: 'Lớp phủ chống thấm nhẹ' },
      { en: 'Packable design', vi: 'Gấp gọn được' },
      { en: 'Two zip pockets', vi: 'Hai túi khoá kéo' },
    ],
  },
  {
    key: 'rain',
    name: { en: 'Rain Shell', vi: 'Áo khoác đi mưa' },
    category: { en: 'Outerwear', vi: 'Áo khoác' },
    price: [69, 160],
    main: ['nylon', 'polyester'],
    blend: ['elastane'],
    features: [
      { en: 'Fully taped seams', vi: 'Đường may dán kín' },
      { en: 'Stowaway hood', vi: 'Mũ cất gọn' },
      { en: 'Breathable membrane', vi: 'Màng thoáng khí' },
    ],
  },
  {
    key: 'jeans',
    name: { en: 'Straight Leg Jeans', vi: 'Quần jeans ống đứng' },
    category: { en: 'Trousers', vi: 'Quần dài' },
    price: [45, 120],
    main: ['cotton'],
    blend: ['elastane', 'polyester'],
    features: [
      { en: 'Five pockets', vi: 'Năm túi' },
      { en: 'Button fly', vi: 'Cài khuy' },
      { en: 'Mid rise', vi: 'Cạp vừa' },
    ],
  },
  {
    key: 'leggings',
    name: { en: 'High-Waist Leggings', vi: 'Quần legging cạp cao' },
    category: { en: 'Activewear', vi: 'Đồ thể thao' },
    price: [29, 79],
    main: ['nylon', 'polyester'],
    blend: ['elastane'],
    features: [
      { en: 'Squat-proof', vi: 'Không lộ khi squat' },
      { en: 'Hidden waist pocket', vi: 'Túi ẩn ở cạp' },
      { en: 'Four-way stretch', vi: 'Co giãn bốn chiều' },
    ],
  },
  {
    key: 'dress',
    name: { en: 'Midi Wrap Dress', vi: 'Đầm quấn midi' },
    category: { en: 'Dresses', vi: 'Đầm' },
    price: [39, 110],
    main: ['viscose', 'lyocell', 'polyester', 'linen'],
    blend: ['polyester', 'elastane'],
    features: [
      { en: 'Tie waist', vi: 'Thắt eo' },
      { en: 'Flowy silhouette', vi: 'Dáng xoè bay' },
      { en: 'V-neckline', vi: 'Cổ chữ V' },
    ],
  },
  {
    key: 'cardigan',
    name: { en: 'Ribbed Cardigan', vi: 'Áo cardigan dệt gân' },
    category: { en: 'Knitwear', vi: 'Đồ len' },
    price: [45, 120],
    main: ['wool', 'acrylic', 'cotton'],
    blend: ['polyester', 'nylon', 'acrylic'],
    features: [
      { en: 'Button front', vi: 'Cài khuy trước' },
      { en: 'Relaxed shoulders', vi: 'Vai rộng thoải mái' },
      { en: 'Ribbed trims', vi: 'Bo gân' },
    ],
  },
  {
    key: 'swim',
    name: { en: 'One-Piece Swimsuit', vi: 'Đồ bơi một mảnh' },
    category: { en: 'Swimwear', vi: 'Đồ bơi' },
    price: [35, 95],
    main: ['nylon', 'polyester'],
    blend: ['elastane'],
    features: [
      { en: 'Chlorine resistant', vi: 'Chống clo' },
      { en: 'UPF 50+', vi: 'Chống tia UV UPF 50+' },
      { en: 'Removable cups', vi: 'Mút ngực tháo rời' },
    ],
  },
  {
    key: 'socks',
    name: { en: 'Everyday Socks (5-pack)', vi: 'Tất hằng ngày (bộ 5 đôi)' },
    category: { en: 'Accessories', vi: 'Phụ kiện' },
    price: [9, 25],
    main: ['cotton', 'polyester', 'bamboo'],
    blend: ['nylon', 'elastane'],
    features: [
      { en: 'Cushioned sole', vi: 'Đế đệm êm' },
      { en: 'Reinforced heel', vi: 'Gót gia cố' },
    ],
  },
  {
    key: 'shirt',
    name: { en: 'Oxford Shirt', vi: 'Áo sơ mi Oxford' },
    category: { en: 'Shirts', vi: 'Áo sơ mi' },
    price: [29, 85],
    main: ['cotton', 'linen'],
    blend: ['polyester', 'elastane'],
    features: [
      { en: 'Button-down collar', vi: 'Cổ cài khuy' },
      { en: 'Chest pocket', vi: 'Túi ngực' },
      { en: 'Slim fit', vi: 'Dáng ôm' },
    ],
  },
  {
    key: 'lounge',
    name: { en: 'Lounge Set', vi: 'Bộ đồ mặc nhà' },
    category: { en: 'Loungewear', vi: 'Đồ mặc nhà' },
    price: [32, 89],
    main: ['bamboo', 'viscose', 'cotton'],
    blend: ['elastane'],
    features: [
      { en: 'Elastic waistband', vi: 'Cạp chun' },
      { en: 'Relaxed fit', vi: 'Dáng suông' },
      { en: 'Side pockets', vi: 'Túi hai bên' },
    ],
  },
  {
    key: 'baby',
    name: { en: 'Baby Bodysuit (3-pack)', vi: 'Bodysuit em bé (bộ 3)' },
    category: { en: 'Babywear', vi: 'Đồ sơ sinh' },
    price: [15, 39],
    main: ['cotton'],
    blend: ['elastane'],
    features: [
      { en: 'Snap closure', vi: 'Cài nút bấm' },
      { en: 'Envelope neckline', vi: 'Cổ phong bì dễ mặc' },
    ],
  },
  {
    key: 'sweater',
    name: { en: 'Crew Neck Sweater', vi: 'Áo len cổ tròn' },
    category: { en: 'Knitwear', vi: 'Đồ len' },
    price: [49, 140],
    main: ['wool', 'cotton', 'acrylic'],
    blend: ['nylon', 'polyester'],
    features: [
      { en: 'Fine gauge knit', vi: 'Dệt kim mịn' },
      { en: 'Ribbed cuffs', vi: 'Bo tay gân' },
    ],
  },
  {
    key: 'shorts',
    name: { en: 'Training Shorts', vi: 'Quần short tập luyện' },
    category: { en: 'Activewear', vi: 'Đồ thể thao' },
    price: [19, 55],
    main: ['polyester', 'nylon'],
    blend: ['elastane'],
    features: [
      { en: 'Quick-dry', vi: 'Nhanh khô' },
      { en: 'Built-in liner', vi: 'Có lớp lót trong' },
      { en: 'Reflective details', vi: 'Chi tiết phản quang' },
    ],
  },
];

const BRANDS = [
  'Lumi Threads',
  'Nova Basics',
  'Urban Kite',
  'Verde Mode',
  'Saigon Loom',
  'PureLeaf Kids',
  'Mây Studio',
  'Hanoi Thread Co.',
  'Northbay Supply',
  'Field & Fern',
  'Kōen Wear',
  'Linh Đan Atelier',
];

const COLOURS: Bi[] = [
  { en: 'Black', vi: 'Đen' },
  { en: 'Ivory', vi: 'Trắng ngà' },
  { en: 'Navy', vi: 'Xanh navy' },
  { en: 'Sage', vi: 'Xanh xô thơm' },
  { en: 'Sand', vi: 'Màu cát' },
  { en: 'Charcoal', vi: 'Xám than' },
  { en: 'Terracotta', vi: 'Đất nung' },
  { en: 'Olive', vi: 'Xanh ô liu' },
  { en: 'Dusty Rose', vi: 'Hồng đất' },
  { en: 'Mustard', vi: 'Vàng mù tạt' },
  { en: 'Sky Blue', vi: 'Xanh da trời' },
  { en: 'Forest', vi: 'Xanh rừng' },
];

interface Comp {
  parts: { fiber: FiberKey; share: number; recycled: boolean; organic: boolean }[];
}

function makeComposition(r: Rand, kind: Kind): Comp {
  const main = pick(r, kind.main);
  const blendOptions = kind.blend.filter((b) => b !== main);
  const blend = blendOptions.length > 0 && chance(r, 0.65) ? pick(r, blendOptions) : null;
  const blendShare = blend
    ? blend === 'elastane'
      ? pick(r, [2, 3, 5, 8, 15, 20])
      : pick(r, [10, 20, 30, 35, 40, 50])
    : 0;
  const mainShare = 100 - blendShare;
  const f = FIBERS[main];
  const recycled = f.recyclable && chance(r, 0.45);
  const organic = !recycled && f.organic && chance(r, 0.5);
  const parts: Comp['parts'] = [];
  // Đôi khi chỉ một phần sợi chính là tái chế/hữu cơ (dễ sinh tuyên bố phóng đại)
  if ((recycled || organic) && mainShare >= 40 && chance(r, 0.4)) {
    const q = pick(r, [10, 20, 25, 30]);
    parts.push(
      { fiber: main, share: q, recycled, organic },
      { fiber: main, share: mainShare - q, recycled: false, organic: false },
    );
  } else {
    parts.push({ fiber: main, share: mainShare, recycled, organic });
  }
  if (blend) parts.push({ fiber: blend, share: blendShare, recycled: false, organic: false });
  return { parts };
}

function compositionText(c: Comp): string {
  return c.parts
    .map(
      (p) =>
        `${p.share}% ${p.recycled ? 'recycled ' : ''}${p.organic ? 'organic ' : ''}${FIBERS[p.fiber].en}`,
    )
    .join(', ');
}

interface Ctx {
  r: Rand;
  kind: Kind;
  comp: Comp;
  main: { fiber: FiberKey; share: number; recycled: boolean; organic: boolean };
  /** Tổng % sợi tái chế / hữu cơ. */
  recycledShare: number;
  organicShare: number;
  syntheticShare: number;
}

interface Piece {
  title?: Bi;
  description: Bi;
  bullet?: Bi;
  badge?: Bi;
  cert?: string;
}

interface Scenario {
  key: string;
  when: (c: Ctx) => boolean;
  build: (c: Ctx) => Piece;
}

const fiberBi = (k: FiberKey): Bi => ({ en: FIBERS[k].en, vi: FIBERS[k].vi });

const SCENARIOS: Scenario[] = [
  {
    key: 'generic_eco',
    when: () => true,
    build: (c) =>
      pick(c.r, [
        {
          title: { en: 'Eco-Friendly', vi: 'thân thiện môi trường' },
          description: {
            en: 'An eco-friendly choice that is kind to the planet.',
            vi: 'Lựa chọn thân thiện môi trường, nhẹ nhàng với hành tinh.',
          },
          bullet: { en: 'Eco-friendly fabric', vi: 'Vải thân thiện môi trường' },
        },
        {
          title: { en: 'Green', vi: 'xanh' },
          description: {
            en: 'Green fashion for a better tomorrow.',
            vi: 'Thời trang xanh cho một ngày mai tốt đẹp hơn.',
          },
          badge: { en: 'Planet Friendly', vi: 'Vì hành tinh' },
        },
        {
          description: {
            en: 'Responsibly made, sustainable by design.',
            vi: 'Sản xuất có trách nhiệm, bền vững từ thiết kế.',
          },
          bullet: { en: 'Sustainable materials', vi: 'Chất liệu bền vững' },
        },
        {
          description: {
            en: 'Feel good about what you wear: 100% eco and natural.',
            vi: 'Yên tâm với những gì bạn mặc: 100% xanh và tự nhiên.',
          },
          badge: { en: 'Eco Choice', vi: 'Lựa chọn xanh' },
        },
      ]),
  },
  {
    key: 'recycled',
    when: (c) => FIBERS[c.main.fiber].recyclable,
    build: (c) => {
      const f = fiberBi(c.main.fiber);
      const accurate = c.recycledShare > 0 && chance(c.r, 0.5);
      if (accurate)
        return {
          title: {
            en: `with ${c.recycledShare}% Recycled ${cap(f.en)}`,
            vi: `${c.recycledShare}% ${f.vi} tái chế`,
          },
          description: {
            en: `Made with ${c.recycledShare}% recycled ${f.en}.`,
            vi: `Làm từ ${c.recycledShare}% ${f.vi} tái chế.`,
          },
          bullet: { en: `${c.recycledShare}% recycled ${f.en}`, vi: `${c.recycledShare}% ${f.vi} tái chế` },
        };
      return {
        title: { en: `Recycled ${cap(f.en)}`, vi: `${f.vi} tái chế` },
        description: {
          en: 'Made from recycled materials to reduce waste.',
          vi: 'Làm từ vật liệu tái chế để giảm rác thải.',
        },
        bullet: { en: 'Made from recycled materials', vi: 'Làm từ vật liệu tái chế' },
      };
    },
  },
  {
    key: 'organic',
    when: (c) => FIBERS[c.main.fiber].organic,
    build: (c) => {
      const f = fiberBi(c.main.fiber);
      return chance(c.r, 0.5) && c.organicShare > 0
        ? {
            title: {
              en: `in ${c.organicShare}% Organic ${cap(f.en)}`,
              vi: `${c.organicShare}% ${f.vi} hữu cơ`,
            },
            description: {
              en: `Contains ${c.organicShare}% organic ${f.en}.`,
              vi: `Chứa ${c.organicShare}% ${f.vi} hữu cơ.`,
            },
            bullet: { en: `${c.organicShare}% organic ${f.en}`, vi: `${c.organicShare}% ${f.vi} hữu cơ` },
          }
        : {
            title: { en: `Organic ${cap(f.en)}`, vi: `${f.vi} hữu cơ` },
            description: {
              en: `Made with organic ${f.en} for a softer footprint.`,
              vi: `Làm từ ${f.vi} hữu cơ cho dấu chân nhẹ nhàng hơn.`,
            },
            bullet: { en: `Organic ${f.en}`, vi: `${cap(f.vi)} hữu cơ` },
          };
    },
  },
  {
    key: 'carbon',
    when: () => true,
    build: (c) =>
      pick(c.r, [
        {
          title: { en: 'Carbon Neutral', vi: 'trung hoà carbon' },
          description: {
            en: 'Carbon neutral: we offset 100% of its emissions through forestry projects.',
            vi: 'Trung hoà carbon: chúng tôi bù trừ 100% lượng phát thải qua các dự án trồng rừng.',
          },
          badge: { en: 'Climate Neutral', vi: 'Trung hoà khí hậu' },
          cert: pick(c.r, ['ClimatePartner | DEMO-CP-1401', 'ClimatePartner | DEMO-CP-1402']),
        },
        {
          description: {
            en: 'Join our journey to net zero by 2030.',
            vi: 'Cùng chúng tôi tiến tới net zero vào năm 2030.',
          },
          bullet: { en: 'Net zero by 2030', vi: 'Net zero vào năm 2030' },
        },
        {
          description: {
            en: 'Made with renewable energy for a cleaner future.',
            vi: 'Sản xuất bằng năng lượng tái tạo cho tương lai sạch hơn.',
          },
          bullet: { en: 'Made with renewable energy', vi: 'Sản xuất bằng năng lượng tái tạo' },
        },
        {
          description: {
            en: 'Produced with 40% less CO2 than our previous collection (internal estimate, 2025).',
            vi: 'Phát thải CO2 ít hơn 40% so với bộ sưu tập trước (ước tính nội bộ, 2025).',
          },
        },
      ]),
  },
  {
    key: 'end_of_life',
    when: () => true,
    build: (c) =>
      c.syntheticShare > 50 && chance(c.r, 0.6)
        ? {
            title: { en: 'Biodegradable', vi: 'phân huỷ sinh học' },
            description: {
              en: 'Biodegradable fabric that breaks down after use.',
              vi: 'Vải phân huỷ sinh học sau khi sử dụng.',
            },
            bullet: { en: 'Biodegradable', vi: 'Phân huỷ sinh học' },
          }
        : {
            description: {
              en: 'Designed for circularity: 100% recyclable at end of life.',
              vi: 'Thiết kế cho tuần hoàn: có thể tái chế 100% khi hết vòng đời.',
            },
            bullet: { en: '100% recyclable', vi: 'Có thể tái chế 100%' },
          },
  },
  {
    key: 'collection',
    when: () => true,
    build: (c) => {
      const name = pick(c.r, ['Conscious', 'Green Edit', 'Earth Line', 'Re:Made', 'Nature Edit']);
      return {
        title: { en: `${name} Collection`, vi: `bộ sưu tập ${name}` },
        description: {
          en: `Part of our ${name} collection: better choices for people and planet.`,
          vi: `Thuộc bộ sưu tập ${name}: lựa chọn tốt hơn cho con người và hành tinh.`,
        },
        badge: { en: name, vi: name },
      };
    },
  },
  {
    key: 'certified',
    when: () => true,
    build: (c) => {
      const options: { cert: string; en: string; vi: string }[] = [
        {
          cert: 'OEKO-TEX Standard 100 | ' + pick(c.r, ['DEMO-OTX-0601', 'DEMO-OTX-0602', 'DEMO-OTX-0603']),
          en: 'Tested for harmful substances (OEKO-TEX Standard 100).',
          vi: 'Đã kiểm nghiệm chất độc hại (OEKO-TEX Standard 100).',
        },
        {
          cert: 'bluesign | DEMO-BLU-0801',
          en: 'Fabric is bluesign approved.',
          vi: 'Vải đạt chuẩn bluesign.',
        },
        {
          cert: 'EU Ecolabel | ' + pick(c.r, ['DEMO-ECO-0901', 'DEMO-ECO-0902']),
          en: 'Awarded the EU Ecolabel.',
          vi: 'Đạt nhãn sinh thái EU Ecolabel.',
        },
        {
          cert: 'EcoChoice Verified',
          en: 'EcoChoice verified for a better planet.',
          vi: 'Được EcoChoice xác minh vì hành tinh tốt đẹp hơn.',
        },
      ];
      if (c.main.fiber === 'cotton')
        options.push(
          {
            cert: 'Better Cotton | ' + pick(c.r, ['DEMO-BC-1201', 'DEMO-BC-1202']),
            en: 'We support more sustainable cotton farming through Better Cotton.',
            vi: 'Chúng tôi hỗ trợ canh tác cotton bền vững hơn qua Better Cotton.',
          },
          {
            cert: 'Fairtrade Cotton | DEMO-FT-1301',
            en: 'Fairtrade cotton supports farmers.',
            vi: 'Cotton Fairtrade hỗ trợ người nông dân.',
          },
        );
      if (c.recycledShare > 0)
        options.push({
          cert: pick(c.r, [
            'GRS | DEMO-GRS-0201',
            'GRS | DEMO-GRS-0202',
            'GRS | DEMO-GRS-0203',
            'RCS | DEMO-RCS-0301',
            'GRS | GRS-' + randDigits(c.r, 5),
          ]),
          en: 'Recycled content certified.',
          vi: 'Thành phần tái chế có chứng nhận.',
        });
      if (c.organicShare > 0)
        options.push({
          cert: pick(c.r, [
            'GOTS | DEMO-GOTS-0001',
            'GOTS | DEMO-GOTS-0003',
            'GOTS | DEMO-GOTS-0005',
            'OCS | DEMO-OCS-0102',
            'GOTS | CU-' + randDigits(c.r, 6),
          ]),
          en: 'Organic content certified.',
          vi: 'Thành phần hữu cơ có chứng nhận.',
        });
      if (c.main.fiber === 'wool')
        options.push({
          cert: 'RWS | DEMO-RWS-0401',
          en: 'Wool certified to the Responsible Wool Standard.',
          vi: 'Len đạt Responsible Wool Standard.',
        });
      if (c.main.fiber === 'lyocell' || c.main.fiber === 'viscose')
        options.push({
          cert: pick(c.r, ['FSC | DEMO-FSC-1101', 'FSC | DEMO-FSC-1102']),
          en: 'Made from FSC certified wood pulp.',
          vi: 'Làm từ bột gỗ có chứng nhận FSC.',
        });
      const o = pick(c.r, options);
      const label = o.cert.split('|')[0]!.trim();
      return {
        description: { en: o.en, vi: o.vi },
        badge: chance(c.r, 0.5) ? { en: label, vi: label } : undefined,
        cert: o.cert,
      };
    },
  },
  {
    key: 'bamboo',
    when: (c) => c.main.fiber === 'bamboo',
    build: () => ({
      title: { en: 'Natural Bamboo', vi: 'sợi tre tự nhiên' },
      description: {
        en: 'Made from sustainable bamboo, naturally antibacterial.',
        vi: 'Làm từ tre bền vững, kháng khuẩn tự nhiên.',
      },
      bullet: { en: 'Natural bamboo fabric', vi: 'Vải sợi tre tự nhiên' },
    }),
  },
  {
    key: 'durable',
    when: () => true,
    build: (c) => {
      const years = pick(c.r, [5, 8, 10]);
      return {
        description: {
          en: `Sustainable because it lasts: built for ${years} years of wear.`,
          vi: `Bền vững vì dùng lâu: thiết kế cho ${years} năm sử dụng.`,
        },
        bullet: { en: `Lasts ${years} years`, vi: `Dùng được ${years} năm` },
      };
    },
  },
  {
    key: 'honest',
    when: () => true,
    build: () => ({
      description: {
        en: 'A wardrobe staple with a timeless cut.',
        vi: 'Món đồ cơ bản với phom dáng không lỗi mốt.',
      },
    }),
  },
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const randDigits = (r: Rand, n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
const brandCode = (b: string) =>
  b
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .join('')
    .slice(0, 3) || 'BR';

const CURRENCIES = [
  { code: 'EUR', rate: 1, round: 0.01 },
  { code: 'USD', rate: 1.08, round: 0.01 },
  { code: 'GBP', rate: 0.85, round: 0.01 },
  { code: 'VND', rate: 27_000, round: 1_000 },
];

/** Sinh một sản phẩm mẫu; `previous` để chắc chắn lần này khác lần trước. */
export function generateSampleListing(
  previous?: SampleListing['signature'] | null,
  r: Rand = Math.random,
): SampleListing {
  const kind = pick(
    r,
    KINDS.filter((k) => k.key !== previous?.kind),
  );
  const brand = pick(
    r,
    BRANDS.filter((b) => b !== previous?.brand),
  );
  const colour = pick(
    r,
    COLOURS.filter((c) => c.en !== previous?.colour),
  );
  const comp = makeComposition(r, kind);
  const main = comp.parts[0]!;
  const ctx: Ctx = {
    r,
    kind,
    comp,
    main,
    recycledShare: comp.parts.filter((p) => p.recycled).reduce((s, p) => s + p.share, 0),
    organicShare: comp.parts.filter((p) => p.organic).reduce((s, p) => s + p.share, 0),
    syntheticShare: comp.parts.filter((p) => FIBERS[p.fiber].synthetic).reduce((s, p) => s + p.share, 0),
  };

  // 1-3 kiểu tuyên bố, khác bộ của lần trước
  const prevKey = previous?.scenarios.slice().sort().join(',');
  let chosen: Scenario[] = [];
  for (let attempt = 0; attempt < 10; attempt++) {
    const n = pick(r, [1, 2, 2, 3, 3]);
    chosen = shuffle(
      r,
      SCENARIOS.filter((s) => s.key !== 'honest' && s.when(ctx)),
    ).slice(0, n);
    if (chance(r, 0.12)) chosen = [SCENARIOS.find((s) => s.key === 'honest')!];
    if (
      chosen
        .map((s) => s.key)
        .sort()
        .join(',') !== prevKey
    )
      break;
  }
  const pieces = chosen.map((s) => s.build(ctx));

  const titleBits = pieces.map((p) => p.title).filter((t): t is Bi => !!t);
  const titleBit = titleBits.length > 0 ? pick(r, titleBits) : null;
  const features = shuffle(r, kind.features).slice(0, 1 + Math.floor(r() * kind.features.length));

  const text = (lang: ContentLanguage): SampleText => {
    const name = kind.name[lang];
    const suffix = titleBit && /^(with|in) /.test(titleBit.en);
    const title =
      lang === 'en'
        ? `${titleBit && !suffix ? `${titleBit.en} ` : ''}${name}${titleBit && suffix ? ` ${titleBit.en}` : ''} - ${colour.en}`
        : `${name}${titleBit ? ` ${titleBit.vi}` : ''} - ${colour.vi}`;
    const intro =
      lang === 'en'
        ? `${pick(r, ['Meet the', 'Introducing the', 'Discover the', 'Say hello to the'])} ${name.toLowerCase()} from ${brand}.`
        : `${pick(r, ['Giới thiệu', 'Khám phá', 'Gặp gỡ'])} ${name.toLowerCase()} từ ${brand}.`;
    return {
      title,
      description: [intro, ...pieces.map((p) => p.description[lang])].join(' '),
      bullets: [
        ...pieces.map((p) => p.bullet?.[lang]).filter((b): b is string => !!b),
        ...features.map((f) => f[lang]),
      ],
      badges: pieces.map((p) => p.badge?.[lang]).filter((b): b is string => !!b),
    };
  };

  const currency = pick(r, CURRENCIES);
  const base = kind.price[0] + r() * (kind.price[1] - kind.price[0]);
  const price = Math.round((base * currency.rate) / currency.round) * currency.round;
  const code = brandCode(brand);

  return {
    text: { en: text('en'), vi: text('vi') },
    composition: compositionText(comp),
    certifications: pieces.map((p) => p.cert).filter((c): c is string => !!c),
    externalId: `${code}-${kind.key.toUpperCase()}-${randDigits(r, 4)}`,
    sellerExternalId: `S-${code}`,
    brand,
    category: kind.category,
    price: currency.round >= 1 ? String(price) : price.toFixed(2),
    currency: currency.code,
    signature: { kind: kind.key, brand, colour: colour.en, scenarios: chosen.map((s) => s.key) },
  };
}
