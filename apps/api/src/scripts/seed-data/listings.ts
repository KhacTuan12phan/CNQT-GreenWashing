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
  /** Ngôn ngữ gốc là tiếng Anh; đây là bản dịch tiếng Việt. */
  translations: { vi: { title: string; description: string; bullets: string[]; badges: string[] } };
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
  /** Bản tiếng Việt của phần văn bản (title/description/bullets/badges). */
  vi: { title: string; description: string; bullets: string[]; badges: string[] };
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
    vi: {
      title: 'Áo thun thân thiện môi trường mặc hằng ngày',
      description:
        'Chiếc áo thun thân thiện môi trường, nhẹ nhàng với hành tinh và êm ái trên da. Lựa chọn xanh cho mỗi ngày.',
      bullets: ['Vải thân thiện môi trường', 'Dáng suông thoải mái', 'Giặt máy được'],
      badges: [],
    },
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
    vi: {
      title: 'Áo phao polyester tái chế',
      description: 'Giữ ấm và bảo vệ hành tinh. Áo phao làm từ vật liệu tái chế để giảm rác thải.',
      bullets: ['Làm từ vật liệu tái chế', 'Lớp phủ chống thấm nhẹ', 'Hai túi khoá kéo'],
      badges: [],
    },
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
    vi: {
      title: 'Áo phao lớp vỏ 100% polyester tái chế',
      description:
        'Lớp vỏ và lớp lót làm từ 100% polyester tái chế (chứng nhận GRS, giấy phép DEMO-GRS-0201). Ruột là polyester nguyên sinh.',
      bullets: ['Vỏ: 100% polyester tái chế', 'Lót: 100% polyester tái chế', 'Ruột: 100% polyester'],
      badges: [],
    },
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
    vi: {
      title: 'Bộ đồ mặc nhà sợi tre – kháng khuẩn tự nhiên',
      description:
        'Làm từ tre bền vững, loài cây mọc nhanh không cần thuốc trừ sâu. Kháng khuẩn tự nhiên và phân huỷ sinh học.',
      bullets: ['Vải sợi tre tự nhiên', 'Kháng khuẩn', 'Phân huỷ sinh học'],
      badges: [],
    },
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
    vi: {
      title: 'Bộ đồ mặc nhà viscose từ tre',
      description: 'Bộ đồ mềm mại làm từ viscose chiết xuất từ bột tre, pha elastane để co giãn.',
      bullets: ['95% viscose (từ tre)', '5% elastane', 'Dáng suông'],
      badges: [],
    },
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
    vi: {
      title: 'Bodysuit em bé cotton hữu cơ',
      description: 'Bodysuit dịu nhẹ làm từ 100% cotton hữu cơ, chứng nhận GOTS (giấy phép DEMO-GOTS-0004).',
      bullets: ['100% cotton hữu cơ', 'Chứng nhận GOTS', 'Cài nút bấm'],
      badges: [],
    },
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
    vi: {
      title: 'Áo thun cotton hữu cơ GOTS',
      description: 'Áo thun cotton hữu cơ có chứng nhận cho tủ đồ có ý thức.',
      bullets: ['Hữu cơ chứng nhận GOTS', 'Dáng thường'],
      badges: ['GOTS'],
    },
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
    vi: {
      title: 'Quần lót cotton cảm giác hữu cơ (bộ 3)',
      description:
        'Hữu cơ có chứng nhận và an toàn: quần lót đạt chứng nhận OEKO-TEX cho cảm giác sạch, tự nhiên.',
      bullets: ['Hữu cơ có chứng nhận - OEKO-TEX', 'Cạp mềm'],
      badges: [],
    },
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
    vi: {
      title: 'Quần short tập luyện',
      description: 'Quần short tập nhẹ. Được EcoChoice xác minh vì một hành tinh tốt đẹp hơn.',
      bullets: ['Nhanh khô', 'Cạp chun'],
      badges: ['EcoChoice Verified', 'Lựa chọn tích cực cho hành tinh'],
    },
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
    vi: {
      title: 'Áo khoác mưa trung hoà carbon',
      description:
        'Chiếc áo này trung hoà carbon: chúng tôi bù trừ 100% lượng phát thải qua các dự án trồng rừng đã xác minh.',
      bullets: ['Trung hoà carbon nhờ bù trừ', 'Đường may dán kín', 'Mũ gấp gọn'],
      badges: ['Trung hoà khí hậu'],
    },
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
    vi: {
      title: 'Áo cardigan dệt gân',
      description:
        'Cùng chúng tôi tiến tới net zero vào năm 2030. Mỗi lần mua giúp chúng tôi gần hơn với tương lai tích cực cho khí hậu.',
      bullets: ['Net zero vào năm 2030', 'Dệt gân', 'Cài khuy trước'],
      badges: [],
    },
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
    vi: {
      title: 'Áo hoodie có thể tái chế hoàn toàn',
      description: 'Thiết kế cho tuần hoàn: chiếc hoodie này có thể tái chế 100% khi hết vòng đời.',
      bullets: ['Có thể tái chế 100%', 'Lót nỉ chải bông'],
      badges: [],
    },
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
    vi: {
      title: 'Áo thun cotton đơn vật liệu, thiết kế để tái chế',
      description:
        'Làm từ một loại vật liệu (100% cotton, chỉ may và nhãn cũng bằng cotton) để dễ tái chế cơ học ở nơi có dịch vụ tái chế dệt may. Chứng nhận Cradle to Cradle hạng Bạc (DEMO-C2C-1001).',
      bullets: ['Đơn vật liệu: 100% cotton', 'Chứng nhận Cradle to Cradle hạng Bạc'],
      badges: [],
    },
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
    vi: {
      title: 'Đầm midi bộ sưu tập Conscious',
      description: 'Thuộc bộ sưu tập Conscious: lựa chọn tốt hơn cho con người và hành tinh.',
      bullets: ['Bộ sưu tập Conscious', 'Dáng xoè bay'],
      badges: ['Conscious'],
    },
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
    vi: {
      title: 'Đầm quấn Green Edit',
      description: 'Từ Green Edit – thời trang có trách nhiệm để bạn yên tâm.',
      bullets: ['Green Edit', 'Thắt eo'],
      badges: ['Green Edit'],
    },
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
    vi: {
      title: 'Quần legging thể thao phân huỷ sinh học',
      description:
        'Quần legging cạp cao làm từ sợi phân huỷ sinh học, phân huỷ nhanh hơn trong điều kiện bãi chôn lấp.',
      bullets: ['Sợi phân huỷ sinh học', 'Không lộ khi squat', 'Cạp cao'],
      badges: [],
    },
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
    vi: {
      title: 'Áo thun cổ tròn cơ bản',
      description: 'Món đồ không thể thiếu với cổ tròn cổ điển và dáng thường.',
      bullets: ['Dáng thường', 'Cổ tròn', 'Giặt máy 30°C'],
      badges: [],
    },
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
    vi: {
      title: 'Quần chinos dáng ôm',
      description: 'Quần chinos dáng ôm pha chút co giãn cho thoải mái.',
      bullets: ['Dáng ôm', 'Năm túi'],
      badges: [],
    },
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
    vi: {
      title: 'Áo hoodie cotton hữu cơ',
      description: 'Hoodie ấm áp làm với cotton hữu cơ cho dấu chân nhẹ nhàng hơn.',
      bullets: ['Cotton hữu cơ', 'Túi kangaroo'],
      badges: [],
    },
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
    vi: {
      title: 'Áo sơ mi Oxford cotton bền vững',
      description:
        'Chúng tôi hỗ trợ canh tác cotton bền vững hơn qua Better Cotton. Cotton bền vững bạn có thể tin tưởng.',
      bullets: ['Cotton bền vững', 'Cổ cài khuy'],
      badges: [],
    },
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
    vi: {
      title: 'Áo thun hữu cơ chứng nhận GOTS',
      description: 'Áo thun cotton hữu cơ chứng nhận GOTS.',
      bullets: ['Chứng nhận GOTS', '100% cotton hữu cơ'],
      badges: [],
    },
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
    vi: {
      title: 'Bộ đồ ngủ trẻ em – không thuốc nhuộm azo độc hại',
      description: 'An toàn và xanh: không chứa thuốc nhuộm azo bị cấm và hoá chất độc hại.',
      bullets: ['Không thuốc nhuộm azo', 'Màu an toàn, thân thiện'],
      badges: [],
    },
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
    vi: {
      title: 'Quần jeans bền bỉ',
      description: 'Bền vững vì dùng lâu: cam kết chịu được 10 năm mặc hằng ngày.',
      bullets: ['Dùng được 10 năm', 'Denim bền vững'],
      badges: [],
    },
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
    vi: {
      title: 'Áo phao lớp vỏ 100% polyester tái chế',
      description:
        'Lớp vỏ và lớp lót làm từ 100% polyester tái chế (chứng nhận GRS, giấy phép DEMO-GRS-0201). Ruột là polyester nguyên sinh.',
      bullets: ['Vỏ: 100% polyester tái chế', 'Lót: 100% polyester tái chế', 'Ruột: 100% polyester'],
      badges: [],
    },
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
    vi: {
      title: 'Đầm sơ mi lyocell – 100% tự nhiên',
      description: 'Làm từ gỗ, 100% tự nhiên và có chứng nhận FSC.',
      bullets: ['Sợi 100% tự nhiên', 'Chứng nhận FSC'],
      badges: [],
    },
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
    vi: {
      title: 'Áo len cổ tròn len có trách nhiệm',
      description: 'Dệt từ 100% len đạt Responsible Wool Standard (DEMO-RWS-0401).',
      bullets: ['100% len RWS', 'Bo gân'],
      badges: [],
    },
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
    vi: {
      title: 'Áo thun cơ bản EU Ecolabel',
      description: 'Đạt EU Ecolabel nhờ hiệu quả môi trường xuất sắc.',
      bullets: ['EU Ecolabel'],
      badges: ['EU Ecolabel'],
    },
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
    vi: {
      title: 'Quần ống rộng sản xuất bằng năng lượng tái tạo',
      description: 'Sản xuất bằng năng lượng tái tạo cho tương lai thời trang sạch hơn.',
      bullets: ['Sản xuất bằng năng lượng tái tạo', 'Ống rộng'],
      badges: [],
    },
    composition: '65% polyester, 35% viscose',
  },
];

const COLOURS = ['Black', 'Ivory', 'Navy', 'Sage', 'Sand', 'Charcoal', 'Terracotta'];
const COLOURS_VI = ['Đen', 'Trắng ngà', 'Xanh navy', 'Xanh xô thơm', 'Màu cát', 'Xám than', 'Đất nung'];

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
    const colourVi = COLOURS_VI[i % COLOURS_VI.length]!;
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
      translations: { vi: { ...t.vi, title: `${t.vi.title} - ${colourVi}` } },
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
