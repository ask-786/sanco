import sharp from 'sharp';
import { prisma } from './prisma';
import { storage } from '../services/storage';

/**
 * Generates a placeholder design plate so the seeded composite template
 * renders out of the box. Real plates are uploaded by the designer through
 * the admin template editor.
 */
async function makePlate(svg: string): Promise<string> {
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();
  const stored = await storage.save(buffer, {
    prefix: 'plates',
    extension: 'png',
    contentType: 'image/png',
  });
  return stored.url;
}

async function seed() {
  console.log('🌱 Starting database seed...');

  // Business Categories
  const categories = [
    {
      name: 'Restaurant & Food',
      slug: 'restaurant-food',
      description: 'Restaurants, cafes, food trucks, and catering businesses',
      iconUrl: '🍽️',
    },
    {
      name: 'Retail & Fashion',
      slug: 'retail-fashion',
      description: 'Clothing stores, boutiques, and retail shops',
      iconUrl: '👗',
    },
    {
      name: 'Health & Wellness',
      slug: 'health-wellness',
      description: 'Gyms, spas, clinics, and wellness centers',
      iconUrl: '💪',
    },
    {
      name: 'Real Estate',
      slug: 'real-estate',
      description: 'Property listings, agencies, and construction',
      iconUrl: '🏠',
    },
    {
      name: 'Education',
      slug: 'education',
      description: 'Schools, tutoring centers, and online courses',
      iconUrl: '📚',
    },
    {
      name: 'Beauty & Salon',
      slug: 'beauty-salon',
      description: 'Hair salons, nail studios, and beauty parlors',
      iconUrl: '💅',
    },
    {
      name: 'Tech & Services',
      slug: 'tech-services',
      description: 'IT companies, startups, and software services',
      iconUrl: '💻',
    },
    {
      name: 'Events & Entertainment',
      slug: 'events-entertainment',
      description: 'Event planners, venues, and entertainment',
      iconUrl: '🎉',
    },
  ];

  for (const cat of categories) {
    await prisma.businessCategory.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
  }

  console.log(`✅ Created ${categories.length} business categories`);

  // Fetch created categories
  const restaurantCat = await prisma.businessCategory.findUnique({ where: { slug: 'restaurant-food' } });
  const retailCat = await prisma.businessCategory.findUnique({ where: { slug: 'retail-fashion' } });
  const healthCat = await prisma.businessCategory.findUnique({ where: { slug: 'health-wellness' } });
  const beautyCat = await prisma.businessCategory.findUnique({ where: { slug: 'beauty-salon' } });

  // Poster Templates
  const templates = [
    {
      categoryId: restaurantCat!.id,
      name: 'Weekend Special Offer',
      description: 'Eye-catching weekend deal poster with food imagery',
      basePrompt:
        'Create a vibrant, appetizing restaurant promotional poster for {{businessName}}. Feature their weekend special: {{offerTitle}} at {{offerPrice}}. The dish is {{dishDescription}}. Use a warm, rich color palette with {{primaryColor}} as the dominant color. Include the tagline "{{tagline}}". Style: modern restaurant advertisement with bold typography, mouth-watering food photography aesthetic. High resolution, print-ready quality.',
      styleGuide: 'Warm tones, bold typography, food-centric layout',
      configurableFields: {
        fields: [
          { key: 'businessName', label: 'Business Name', type: 'text', required: true, placeholder: 'e.g. Bella Italia' },
          { key: 'offerTitle', label: 'Offer Title', type: 'text', required: true, placeholder: 'e.g. Family Sunday Feast' },
          { key: 'offerPrice', label: 'Offer Price', type: 'text', required: true, placeholder: 'e.g. $29.99 for 4' },
          { key: 'dishDescription', label: 'Dish Description', type: 'textarea', required: true, placeholder: 'e.g. Grilled salmon with roasted vegetables' },
          { key: 'tagline', label: 'Tagline', type: 'text', required: false, placeholder: 'e.g. Taste the difference' },
          { key: 'primaryColor', label: 'Primary Color', type: 'color', required: false, placeholder: '#E74C3C' },
          { key: 'userImage', label: 'Food Photo', type: 'image', required: false, placeholder: 'Upload your dish photo' },
        ],
      },
      defaultValues: { primaryColor: '#E74C3C', tagline: 'Fresh. Delicious. Unforgettable.' },
      tags: ['food', 'offer', 'weekend', 'promotion'],
    },
    {
      categoryId: restaurantCat!.id,
      name: 'Grand Opening Announcement',
      description: 'Celebratory grand opening poster for new restaurants',
      basePrompt:
        'Design a grand opening announcement poster for {{businessName}}, a {{cuisineType}} restaurant. Opening date: {{openingDate}}. Address: {{address}}. Offer: {{openingOffer}}. Use festive, celebratory design elements with confetti, ribbons, and a premium color scheme using {{primaryColor}}. Make it exciting and inviting. Include contact: {{contactPhone}}.',
      styleGuide: 'Festive, celebratory, premium feel with gold accents',
      configurableFields: {
        fields: [
          { key: 'businessName', label: 'Restaurant Name', type: 'text', required: true, placeholder: 'e.g. Spice Garden' },
          { key: 'cuisineType', label: 'Cuisine Type', type: 'text', required: true, placeholder: 'e.g. Indian, Italian, Thai' },
          { key: 'openingDate', label: 'Opening Date', type: 'text', required: true, placeholder: 'e.g. August 15, 2025' },
          { key: 'address', label: 'Address', type: 'text', required: true, placeholder: 'e.g. 123 Main St, City' },
          { key: 'openingOffer', label: 'Opening Offer', type: 'text', required: false, placeholder: 'e.g. 20% off on opening day' },
          { key: 'contactPhone', label: 'Contact Phone', type: 'text', required: false, placeholder: 'e.g. +1 234 567 8900' },
          { key: 'primaryColor', label: 'Brand Color', type: 'color', required: false, placeholder: '#2ECC71' },
          { key: 'userImage', label: 'Restaurant/Logo Image', type: 'image', required: false, placeholder: 'Upload logo or interior photo' },
        ],
      },
      defaultValues: { primaryColor: '#F39C12' },
      tags: ['grand-opening', 'launch', 'announcement'],
    },
    {
      categoryId: retailCat!.id,
      name: 'Season Sale Banner',
      description: 'Bold sale announcement for retail stores',
      basePrompt:
        'Create a high-impact seasonal sale poster for {{businessName}}, a {{storeType}} store. Sale: {{saleTitle}} with {{discountPercent}}% off. Period: {{salePeriod}}. Featured categories: {{categories}}. Use dynamic, energetic design with {{primaryColor}} as accent. Bold typography, sense of urgency. Target audience: fashion-conscious shoppers.',
      styleGuide: 'Dynamic, bold, fashion-forward with high contrast',
      configurableFields: {
        fields: [
          { key: 'businessName', label: 'Store Name', type: 'text', required: true, placeholder: 'e.g. StyleHub' },
          { key: 'storeType', label: 'Store Type', type: 'text', required: true, placeholder: 'e.g. clothing, accessories' },
          { key: 'saleTitle', label: 'Sale Title', type: 'text', required: true, placeholder: 'e.g. Summer Sale' },
          { key: 'discountPercent', label: 'Discount %', type: 'text', required: true, placeholder: 'e.g. 50' },
          { key: 'salePeriod', label: 'Sale Period', type: 'text', required: false, placeholder: 'e.g. July 1–31' },
          { key: 'categories', label: 'Featured Categories', type: 'text', required: false, placeholder: 'e.g. dresses, shoes, bags' },
          { key: 'primaryColor', label: 'Brand Color', type: 'color', required: false, placeholder: '#8E44AD' },
          { key: 'userImage', label: 'Product/Model Image', type: 'image', required: false, placeholder: 'Upload a product or model photo' },
        ],
      },
      defaultValues: { primaryColor: '#8E44AD', discountPercent: '50' },
      tags: ['sale', 'discount', 'fashion', 'season'],
    },
    {
      categoryId: healthCat!.id,
      name: 'Membership Drive',
      description: 'Gym or wellness center membership promotion',
      basePrompt:
        'Design a motivating fitness membership promotion poster for {{businessName}}, a {{facilityType}}. Offer: {{membershipOffer}}. Key benefits: {{benefits}}. Contact: {{contactInfo}}. Use an energetic, empowering design with {{primaryColor}} as the dominant color. Include action-oriented typography and fitness/wellness imagery. Convey transformation and achievement.',
      styleGuide: 'Energetic, motivational, bold with fitness aesthetic',
      configurableFields: {
        fields: [
          { key: 'businessName', label: 'Business Name', type: 'text', required: true, placeholder: 'e.g. PowerFit Gym' },
          { key: 'facilityType', label: 'Facility Type', type: 'text', required: true, placeholder: 'e.g. gym, yoga studio, spa' },
          { key: 'membershipOffer', label: 'Membership Offer', type: 'text', required: true, placeholder: 'e.g. 3 months for price of 1' },
          { key: 'benefits', label: 'Key Benefits', type: 'textarea', required: true, placeholder: 'e.g. 24/7 access, personal trainer, pool' },
          { key: 'contactInfo', label: 'Contact Info', type: 'text', required: false, placeholder: 'e.g. phone or website' },
          { key: 'primaryColor', label: 'Brand Color', type: 'color', required: false, placeholder: '#E74C3C' },
          { key: 'userImage', label: 'Facility/Team Photo', type: 'image', required: false, placeholder: 'Upload gym or team photo' },
        ],
      },
      defaultValues: { primaryColor: '#E74C3C' },
      tags: ['gym', 'fitness', 'membership', 'wellness'],
    },
    {
      categoryId: beautyCat!.id,
      name: 'Service Menu Showcase',
      description: 'Elegant service listing for salons and beauty studios',
      basePrompt:
        'Create an elegant, luxurious service menu poster for {{businessName}}, a {{salonType}}. Featured services: {{services}}. Special offer: {{specialOffer}}. Location: {{location}}. Contact: {{contact}}. Use a sophisticated, premium design with {{primaryColor}} accents, elegant typography (script + sans-serif pairing), and beauty/lifestyle aesthetic. Target: style-conscious clientele.',
      styleGuide: 'Elegant, luxurious, feminine with soft gradients',
      configurableFields: {
        fields: [
          { key: 'businessName', label: 'Salon Name', type: 'text', required: true, placeholder: 'e.g. Glow Studio' },
          { key: 'salonType', label: 'Salon Type', type: 'text', required: true, placeholder: 'e.g. hair salon, nail studio, spa' },
          { key: 'services', label: 'Featured Services', type: 'textarea', required: true, placeholder: 'e.g. haircut, coloring, styling, keratin' },
          { key: 'specialOffer', label: 'Special Offer', type: 'text', required: false, placeholder: 'e.g. Free blowout with any color service' },
          { key: 'location', label: 'Location', type: 'text', required: false, placeholder: 'e.g. Downtown Mall, 2nd Floor' },
          { key: 'contact', label: 'Contact', type: 'text', required: false, placeholder: 'e.g. @glowstudio or +1 234 567' },
          { key: 'primaryColor', label: 'Brand Color', type: 'color', required: false, placeholder: '#E91E8C' },
          { key: 'userImage', label: 'Portfolio Photo', type: 'image', required: false, placeholder: 'Upload a work sample or logo' },
        ],
      },
      defaultValues: { primaryColor: '#E91E8C' },
      tags: ['beauty', 'salon', 'services', 'luxury'],
    },
  ];

  for (const template of templates) {
    // These templates drive an image model from basePrompt and carry no
    // layout spec, so they must run in GENERATIVE mode.
    await prisma.posterTemplate.create({
      data: { ...template, renderMode: 'GENERATIVE', productImageMode: 'OPTIONAL' } as any,
    });
  }

  console.log(`✅ Created ${templates.length} generative poster templates`);

  await seedCompositeTemplate(restaurantCat!.id);

  console.log('🎉 Database seeded successfully!');
}

/**
 * A worked example of the composite path: designer-authored plates plus slots,
 * with an alternate plate for the no-photo case. Text renders exactly and the
 * poster costs nothing to produce.
 */
async function seedCompositeTemplate(categoryId: string) {
  const gradient = `
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#12203f"/><stop offset="100%" stop-color="#8a1c3b"/>
    </linearGradient></defs>
    <rect width="1080" height="1350" fill="url(#g)"/>`;

  const withProductBg = await makePlate(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">${gradient}
      <circle cx="880" cy="200" r="240" fill="#ffffff" opacity="0.05"/></svg>`,
  );

  // Same artwork, but the photo well is filled with a decorative panel so the
  // no-photo version doesn't leave a hole in the middle of the poster.
  const withoutProductBg = await makePlate(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">${gradient}
      <circle cx="880" cy="200" r="240" fill="#ffffff" opacity="0.05"/>
      <rect x="140" y="420" width="800" height="520" rx="32" fill="#ffffff" opacity="0.07"/>
      <rect x="140" y="420" width="800" height="520" rx="32" fill="none" stroke="#f5c518" stroke-width="4" opacity="0.5"/>
    </svg>`,
  );

  const foreground = await makePlate(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">
      <rect x="40" y="40" width="1000" height="1270" fill="none" stroke="#f5c518" stroke-width="8" rx="24"/>
      <rect x="0" y="1185" width="1080" height="165" fill="#0b0518" opacity="0.85"/>
    </svg>`,
  );

  const layoutSpec = {
    canvas: { width: 1080, height: 1350 },
    plates: {
      withProduct: { background: withProductBg, foreground },
      withoutProduct: { background: withoutProductBg, foreground },
    },
    slots: [
      {
        key: 'userImage', kind: 'image', label: 'Dish Photo', required: false,
        placeholder: 'Upload a photo of the dish',
        box: { x: 0.14, y: 0.32, w: 0.72, h: 0.38 },
        fit: 'cover', mask: 'rounded', cornerRadius: 32, shadow: true, zIndex: 10,
      },
      {
        key: 'offerTitle', kind: 'text', label: 'Offer Title', required: true,
        placeholder: 'e.g. Weekend Special',
        box: { x: 0.08, y: 0.09, w: 0.84, h: 0.1 },
        style: { weight: 800, size: 92, minSize: 40, color: '#FFFFFF', align: 'center', valign: 'middle', maxLines: 1, uppercase: true },
      },
      {
        key: 'businessName', kind: 'text', label: 'Business Name', required: true,
        placeholder: 'e.g. Bella Italia',
        box: { x: 0.08, y: 0.2, w: 0.84, h: 0.07 },
        style: { weight: 600, size: 56, minSize: 22, color: '@brand.secondary', align: 'center', valign: 'middle', maxLines: 1 },
      },
      {
        key: 'offerPrice', kind: 'text', label: 'Offer Price', required: true,
        placeholder: 'e.g. ₹299 only',
        box: { x: 0.08, y: 0.74, w: 0.84, h: 0.11 },
        style: { weight: 800, size: 104, minSize: 44, color: '@brand.primary', align: 'center', valign: 'middle', maxLines: 1 },
      },
      {
        key: 'contactPhone', kind: 'text', label: 'Contact Phone', required: false,
        placeholder: 'e.g. +91 98470 12345',
        box: { x: 0.08, y: 0.895, w: 0.84, h: 0.06 },
        style: { weight: 500, size: 38, minSize: 20, color: '#FFFFFF', align: 'center', valign: 'middle', maxLines: 1 },
      },
    ],
    slotsHiddenWithoutProduct: ['userImage'],
    brandFallback: { primary: '#F5C518', secondary: '#FFB3C1' },
  };

  await prisma.posterTemplate.create({
    data: {
      categoryId,
      name: 'Daily Offer (Composite)',
      description: 'Designer plates with exact text. Zero cost per poster, instant edits.',
      renderMode: 'COMPOSITE',
      productImageMode: 'OPTIONAL',
      layoutSpec: layoutSpec as object,
      configurableFields: {
        fields: layoutSpec.slots.map((s) => ({
          key: s.key,
          label: s.label,
          type: s.kind === 'image' ? 'image' : 'text',
          required: s.required,
          placeholder: s.placeholder,
        })),
      },
      aspectRatio: '1080:1350',
      basePrompt: 'Daily offer poster (composite template — rendered, not generated)',
      tags: ['offer', 'daily', 'composite'],
      sortOrder: -1,
    },
  });

  console.log('✅ Created 1 composite poster template with alternate plates');
}

seed()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
