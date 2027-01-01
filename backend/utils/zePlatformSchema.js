// Idempotent PostgreSQL schema & starter seed for Zë Fashion Platform (Phase 1 + Forward Tables)

const DEFAULT_PREORDER_CONFIG = {
  enabled: true,
  open_date: '2026-12-13',
  close_date: '2027-01-13',
  expected_fulfilment: 'Expected delivery begins February 2027',
  banner_text: 'Pre-order opens 13 December 2026 · Closes 13 January 2027 · Delivery begins February 2027'
};

const DEFAULT_DELIVERY_CONFIG = {
  free_delivery_enabled: true,
  free_delivery_threshold: 100000,
  base_abuja_fee: 3500,
  base_interstate_fee: 7500,
  per_kg_fee: 1500
};

const DEFAULT_CONSULTATION_CONFIG = {
  fee: 25000,
  fee_enabled: true,
  promo_free_start: '2026-12-13',
  promo_free_end: '2026-12-20',
  booking_note: 'One-on-one personal styling session with a Zë representative.'
};

const DEFAULT_SPA_CONFIG = {
  enabled: true,
  threshold: 65000,
  location: 'Gwarinpa, Abuja',
  contact_phone: '+234 701 748 3293',
  validity_days: 7
};

const DEFAULT_COMING_SOON_CONFIG = {
  enabled: true,
  launch_at: '2027-01-06T01:00:00+01:00',
  headline: 'Zë will be here soon',
  subtitle: 'Our new online home is being prepared. Art Pieces, Palettes, and personal styling arrive shortly.',
  auto_open_on_zero: false,
  preview_passcode: 'ZE-STUDIO-2027'
};

const DEFAULT_CMS_BLOCKS = [
  {
    key: 'our_story',
    title: 'Our Story',
    content: [
      'Zë — pronounced "ze" — is a lifelong fashion dream shaped by a family lineage of fashion designers.',
      'We are a fashion brand with creativity and creatives at its heart. Every garment is an Art Piece — considered in its design, construction, details and intent.',
      'Beyond clothing, Zë exists to make room for creative people so their work is seen, valued and taken seriously as a viable career in Nigeria. Our spirit is curious, creative, spontaneous, artistic, kind and inclusive — built so people feel confident, free and comfortable expressing themselves.'
    ].join('\n\n'),
    meta: JSON.stringify({
      butterfly_published: false,
      butterfly_note: 'Personal founder story on beauty, freedom, change and letting go. Publish only after explicit founder approval.'
    })
  },
  {
    key: 'creative_studio',
    title: 'Zë Creative Studio',
    content: [
      'Zë Creative Studio is our wider creative platform — separate from the Fashion storefront.',
      'It supports creatives with visibility, opportunities and direct access to clients, while connecting clients with creative services, visual direction and vetted creative talent across Nigeria.'
    ].join('\n\n'),
    meta: JSON.stringify({
      external_url: '',
      cta_label: 'Connect with Zë Creative Studio',
      contact_email: 'ze.thebrand@gmail.com'
    })
  },
  {
    key: 'delivery_info',
    title: 'Pre-Orders & Delivery',
    content: 'The launch opens with a pre-order window from 13 December 2026 to 13 January 2027. Expected delivery and fulfilment begin in February 2027. Delivery fees are calculated by location and package weight at checkout.',
    meta: JSON.stringify({})
  },
  {
    key: 'care_overview',
    title: 'Caring for Your Art Piece',
    content: 'Each Zë Art Piece lists specific washing, drying, ironing and storage guidance suited to Nigerian climate conditions — from heat and humidity to harmattan dust and rain.',
    meta: JSON.stringify({})
  },
  {
    key: 'faqs',
    title: 'Frequently Asked Questions',
    content: [
      'Q: How does pre-order work? — A: During pre-order (13 Dec 2026 – 13 Jan 2027), your Art Piece is prepared for the February 2027 fulfilment window. Exact dates appear before payment.',
      'Q: How do I use my measurements? — A: Save your body measurements inside your Account, then select "Use my measurements" on any Art Piece page for a closest-size recommendation.',
      'Q: How does the styling consultation work? — A: Book a ₦25,000 session (free during launch week promo dates set in Admin). A Zë representative creates a tailored Curated Selection directly inside your account.'
    ].join('\n\n'),
    meta: JSON.stringify({})
  }
];

const DEFAULT_PALETTES = [
  {
    name: 'Genesis',
    slug: 'genesis',
    tagline: 'Foundational Art Pieces shaped with intent.',
    description: 'Versatile silhouettes and everyday garments designed around proportion, ease and Nigerian climate comfort.',
    story: 'Rooted in three generations of family garment-making, Genesis sets out the core Zë language — honest construction paired with personal freedom.',
    hero_image: 'images/greenoxgirlstandingplaceholder.jpeg',
    campaign_images: JSON.stringify([
      'images/greenoxgirlstandingplaceholder.jpeg',
      'images/runwaygirlbwplaceholder.jpeg'
    ]),
    display_order: 1
  },
  {
    name: 'Stillness',
    slug: 'stillness',
    tagline: 'Measured lines, natural movement.',
    description: 'Focused creative forms in warm earth, monochrome and deep burgundy accents.',
    story: 'A quiet study in colour contrast, drape and poise for warm afternoons and cool evenings.',
    hero_image: 'images/girlblackandwhitesuitplaceholder.jpeg',
    campaign_images: JSON.stringify([
      'images/girlblackandwhitesuitplaceholder.jpeg',
      'images/blackandoxgirlplaceholder.jpeg'
    ]),
    display_order: 2
  },
  {
    name: 'Motion',
    slug: 'motion',
    tagline: 'Finishing touches and tactile accents.',
    description: 'Bags, silk scarves, jewellery and signature objects crafted to complete each look.',
    story: 'Pieces built to move alongside your wardrobe across days, cities and seasons.',
    hero_image: 'images/leatherbagdisplayplaceholder.jpeg',
    campaign_images: JSON.stringify([
      'images/leatherbagdisplayplaceholder.jpeg',
      'images/scarfsinboxcloseupplaceholder.jpeg'
    ]),
    display_order: 3
  }
];

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

async function ensureZePlatformSchema(db) {
  // 1. Extend users table
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id TEXT;`);
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;`);
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;`);
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS measurements TEXT;`);
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS ze_credit_balance DECIMAL(12, 2) DEFAULT 0;`);
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions TEXT;`);

  // 2. Extend products table for Art Pieces, Palettes, Inventory & Pre-orders
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS palette_id INTEGER;`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS sku VARCHAR(120);`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS selling_mode VARCHAR(40) DEFAULT 'pre_order';`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS preorder_price DECIMAL(10, 2);`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS preorder_open_date VARCHAR(32) DEFAULT '2026-12-13';`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS preorder_close_date VARCHAR(32) DEFAULT '2027-01-13';`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS expected_fulfilment_text TEXT DEFAULT 'Expected delivery begins February 2027';`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS preorder_limit INTEGER;`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS preorder_notes TEXT;`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_kg DECIMAL(8, 3) DEFAULT 0.5;`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS reserved_stock INTEGER DEFAULT 0;`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER DEFAULT 5;`);
  await db.exec(`ALTER TABLE products ADD COLUMN IF NOT EXISTS piece_notes TEXT;`);

  await db.exec(`
    UPDATE products
    SET selling_mode = COALESCE(selling_mode, 'pre_order'),
        preorder_open_date = COALESCE(preorder_open_date, '2026-12-13'),
        preorder_close_date = COALESCE(preorder_close_date, '2027-01-13'),
        expected_fulfilment_text = COALESCE(expected_fulfilment_text, 'Expected delivery begins February 2027')
    WHERE selling_mode IS NULL OR preorder_open_date IS NULL;
  `);

  // 3. Extend orders table forward-compatibly
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS guest_email TEXT;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_token TEXT;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_reference TEXT;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS preorder_terms_snapshot TEXT;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_fee DECIMAL(10, 2) DEFAULT 0;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_code VARCHAR(80);`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10, 2) DEFAULT 0;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ze_credit_used DECIMAL(10, 2) DEFAULT 0;`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS gift_mode VARCHAR(32) DEFAULT 'none';`);
  await db.exec(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS giver_name TEXT;`);

  // 4. Phase 1 tables
  await db.exec(`CREATE TABLE IF NOT EXISTS palettes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    tagline TEXT,
    description TEXT,
    story TEXT,
    hero_image TEXT,
    campaign_images TEXT,
    display_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS curations (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    image_url TEXT,
    hotspots TEXT,
    display_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS cms_blocks (
    key VARCHAR(120) PRIMARY KEY,
    title VARCHAR(255),
    content TEXT,
    meta TEXT,
    updated_by INTEGER,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS quotations (
    id SERIAL PRIMARY KEY,
    quote_text TEXT NOT NULL,
    author VARCHAR(255) NOT NULL,
    source VARCHAR(255),
    display_order INTEGER DEFAULT 0,
    start_date VARCHAR(32),
    end_date VARCHAR(32),
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS store_settings (
    key VARCHAR(120) PRIMARY KEY,
    value TEXT,
    updated_by INTEGER,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS stock_adjustments (
    id SERIAL PRIMARY KEY,
    product_id INTEGER,
    variant_sku VARCHAR(120),
    delta INTEGER NOT NULL,
    reason TEXT,
    actor_id INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_id INTEGER,
    actor_email VARCHAR(255),
    actor_role VARCHAR(64),
    action VARCHAR(120),
    entity_type VARCHAR(80),
    entity_id VARCHAR(80),
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  // 5. Phase 2-4 forward schema tables (idempotent)
  await db.exec(`CREATE TABLE IF NOT EXISTS consultations (
    id SERIAL PRIMARY KEY,
    user_id INTEGER,
    customer_name TEXT,
    customer_email TEXT,
    customer_phone TEXT,
    preferred_date TEXT,
    fee_amount DECIMAL(10, 2) DEFAULT 0,
    is_free_promo INTEGER DEFAULT 0,
    payment_reference TEXT,
    payment_status VARCHAR(40) DEFAULT 'pending',
    status VARCHAR(40) DEFAULT 'requested',
    rep_id INTEGER,
    measurements_snapshot TEXT,
    fit_preferences TEXT,
    undertone_notes TEXT,
    colour_palette_notes TEXT,
    rep_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS curated_selections (
    id SERIAL PRIMARY KEY,
    user_id INTEGER,
    customer_email TEXT,
    consultation_id INTEGER,
    title VARCHAR(255),
    notes TEXT,
    items TEXT,
    created_by INTEGER,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS discount_codes (
    id SERIAL PRIMARY KEY,
    code VARCHAR(80) UNIQUE NOT NULL,
    type VARCHAR(24) DEFAULT 'percent',
    value DECIMAL(10, 2) NOT NULL,
    min_order DECIMAL(10, 2) DEFAULT 0,
    max_uses INTEGER,
    used_count INTEGER DEFAULT 0,
    campaign_id INTEGER,
    starts_at VARCHAR(32),
    ends_at VARCHAR(32),
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS shipping_rates (
    id SERIAL PRIMARY KEY,
    state_or_zone VARCHAR(120) NOT NULL,
    base_fee DECIMAL(10, 2) DEFAULT 0,
    per_kg_fee DECIMAL(10, 2) DEFAULT 0,
    estimated_days VARCHAR(64),
    is_active INTEGER DEFAULT 1
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS riders (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(64) NOT NULL,
    vehicle_note TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_fulfilment_records (
    id SERIAL PRIMARY KEY,
    order_id INTEGER UNIQUE NOT NULL,
    picker_name TEXT,
    checker_name TEXT,
    packer_name TEXT,
    checklist TEXT,
    packing_media TEXT,
    rider_id INTEGER,
    rider_name_snapshot TEXT,
    rider_phone_snapshot TEXT,
    tracking_reference TEXT,
    dispatched_at TIMESTAMP,
    delivered_at TIMESTAMP,
    status_history TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_complaints (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL,
    user_id INTEGER,
    customer_email TEXT,
    issue_summary TEXT NOT NULL,
    evidence_urls TEXT,
    status VARCHAR(40) DEFAULT 'open',
    resolution_type VARCHAR(40),
    resolution_notes TEXT,
    refund_choice VARCHAR(32),
    refund_amount DECIMAL(10, 2),
    resolved_by INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS spa_entitlements (
    id SERIAL PRIMARY KEY,
    order_id INTEGER UNIQUE,
    user_id INTEGER,
    customer_email TEXT,
    code VARCHAR(64) UNIQUE NOT NULL,
    location TEXT DEFAULT 'Gwarinpa, Abuja',
    contact_phone TEXT,
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    redeemed INTEGER DEFAULT 0,
    redeemed_at TIMESTAMP
  );`);
  try {
    await db.exec('ALTER TABLE spa_entitlements ALTER COLUMN order_id DROP NOT NULL;');
  } catch (_) {}

  await db.exec(`CREATE TABLE IF NOT EXISTS expenditures (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(120),
    payee TEXT,
    amount DECIMAL(12, 2) NOT NULL,
    incurred_date VARCHAR(32),
    receipt_url TEXT,
    notes TEXT,
    recorded_by INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS analytics_events (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(120),
    event_type VARCHAR(64) NOT NULL,
    page_path TEXT,
    product_id INTEGER,
    referrer TEXT,
    utm_source VARCHAR(120),
    value DECIMAL(12, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS campaigns (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    start_date VARCHAR(32),
    end_date VARCHAR(32),
    featured_palettes TEXT,
    featured_products TEXT,
    banner_image TEXT,
    discount_code VARCHAR(80),
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS ze_credit_ledger (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    delta DECIMAL(12, 2) NOT NULL,
    reason TEXT,
    order_id INTEGER,
    complaint_id INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS style_assistant_messages (
    id SERIAL PRIMARY KEY,
    user_id INTEGER,
    session_id VARCHAR(120),
    role VARCHAR(24) NOT NULL,
    message TEXT NOT NULL,
    recommended_product_ids TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  // 6. Seed default settings (idempotent)
  const settingsSeed = [
    ['preorder_defaults', DEFAULT_PREORDER_CONFIG],
    ['delivery_config', DEFAULT_DELIVERY_CONFIG],
    ['consultation_config', DEFAULT_CONSULTATION_CONFIG],
    ['spa_config', DEFAULT_SPA_CONFIG],
    ['coming_soon_config', DEFAULT_COMING_SOON_CONFIG]
  ];
  for (const [key, val] of settingsSeed) {
    const existing = await db.get('SELECT key FROM store_settings WHERE key = ?', [key]);
    if (!existing) {
      await db.run(
        'INSERT INTO store_settings (key, value) VALUES (?, ?)',
        [key, JSON.stringify(val)]
      );
    }
  }

  // 7. Seed CMS blocks (idempotent)
  for (const block of DEFAULT_CMS_BLOCKS) {
    const existing = await db.get('SELECT key FROM cms_blocks WHERE key = ?', [block.key]);
    if (!existing) {
      await db.run(
        'INSERT INTO cms_blocks (key, title, content, meta) VALUES (?, ?, ?, ?)',
        [block.key, block.title, block.content, block.meta]
      );
    }
  }

  // 8. Seed Palettes if empty
  const paletteCount = await db.get('SELECT COUNT(*) AS c FROM palettes');
  if (parseInt(paletteCount?.c || 0, 10) === 0) {
    for (const pal of DEFAULT_PALETTES) {
      await db.run(
        `INSERT INTO palettes (name, slug, tagline, description, story, hero_image, campaign_images, display_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [pal.name, pal.slug, pal.tagline, pal.description, pal.story, pal.hero_image, pal.campaign_images, pal.display_order]
      );
    }
  }

  // Link any unlinked products to Genesis palette if present
  const firstPalette = await db.get('SELECT id FROM palettes ORDER BY display_order ASC, id ASC LIMIT 1');
  if (firstPalette) {
    await db.run('UPDATE products SET palette_id = ? WHERE palette_id IS NULL', [firstPalette.id]);
  }

  // 9. Seed Quotation if empty
  const quoteCount = await db.get('SELECT COUNT(*) AS c FROM quotations');
  if (parseInt(quoteCount?.c || 0, 10) === 0) {
    await db.run(
      `INSERT INTO quotations (quote_text, author, source, display_order, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [
        'Every garment is an Art Piece shaped with intent — made so creative people feel seen, confident and free.',
        'Zë',
        'Brand Direction',
        1
      ]
    );
  }

  // 10. Ensure site_settings exists and remove legacy starter Curations once
  await db.exec(`CREATE TABLE IF NOT EXISTS site_settings (
    key VARCHAR(120) PRIMARY KEY,
    value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  const starterCurationsCleaned = await db.get("SELECT value FROM site_settings WHERE key = 'starter_curations_cleaned'");
  if (!starterCurationsCleaned) {
    await db.run("DELETE FROM curations WHERE slug IN ('study-in-structure', 'monochrome-form')");
    await db.run(
      `INSERT INTO site_settings (key, value) VALUES ('starter_curations_cleaned', '1')
       ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP`
    );
  }

  // 11. Seed default Nigerian shipping zones once (guarded via site_settings)
  const shipSeeded = await db.get("SELECT value FROM site_settings WHERE key = 'shipping_rates_seeded'");
  const shipCount = await db.get('SELECT COUNT(*) AS c FROM shipping_rates');
  if (!shipSeeded && parseInt(shipCount?.c || 0, 10) === 0) {
    const rateSeeds = [
      ['Abuja (FCT)', 3500, 1000, '1-2 business days'],
      ['Lagos', 6500, 1500, '2-4 business days'],
      ['Port Harcourt / Rivers', 7000, 1500, '3-5 business days'],
      ['Enugu / South-East', 7000, 1500, '3-5 business days'],
      ['Kano / North', 7500, 1500, '3-5 business days'],
      ['Other Nigerian States', 8000, 1800, '3-6 business days']
    ];
    for (const [zone, baseFee, perKg, eta] of rateSeeds) {
      await db.run(
        `INSERT INTO shipping_rates (state_or_zone, base_fee, per_kg_fee, estimated_days, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [zone, baseFee, perKg, eta]
      );
    }
  }
  await db.run(
    "INSERT INTO site_settings (key, value) VALUES ('shipping_rates_seeded', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
  );

  // 12. One-time migration: update complimentary spa threshold to ₦65,000
  const spa65kMigrated = await db.get("SELECT value FROM site_settings WHERE key = 'spa_threshold_65k_migrated'");
  if (!spa65kMigrated) {
    const existingSpa = await db.get("SELECT value FROM store_settings WHERE key = 'spa_config'");
    const parsedSpa = safeJsonParse(existingSpa?.value, { ...DEFAULT_SPA_CONFIG });
    const nextSpa = { ...DEFAULT_SPA_CONFIG, ...parsedSpa, threshold: 65000 };
    await db.run(
      "INSERT INTO store_settings (key, value) VALUES ('spa_config', ?) ON CONFLICT (key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP",
      [JSON.stringify(nextSpa), JSON.stringify(nextSpa)]
    );
    await db.run(
      "INSERT INTO site_settings (key, value) VALUES ('spa_threshold_65k_migrated', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
    );
  }

  // 13. Ensure waitlist_subscribers table exists for launch early-access signups
  await db.exec(`CREATE TABLE IF NOT EXISTS waitlist_subscribers (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    ticket_id VARCHAR(32),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);
}

function enrichProduct(p) {
  if (!p) return null;
  const images = safeJsonParse(p.images, p.image_url ? [p.image_url] : []);
  const variants = safeJsonParse(p.variants, []);
  const piece_notes = safeJsonParse(p.piece_notes, {});
  const stock = Number(p.stock || 0);
  const reserved = Number(p.reserved_stock || 0);
  const available = Math.max(0, stock - reserved);
  const mode = String(p.selling_mode || 'pre_order').toLowerCase();
  const isPreorder = ['pre_order', 'preorder', 'in_stock_and_preorder'].includes(mode);
  const regularPrice = Number(p.price || 0);
  const preorderPrice = (p.preorder_price !== null && p.preorder_price !== undefined && Number(p.preorder_price) > 0)
    ? Number(p.preorder_price)
    : null;
  const rawCompare = (p.compare_at_price !== null && p.compare_at_price !== undefined && Number(p.compare_at_price) > 0)
    ? Number(p.compare_at_price)
    : null;
  const effectivePrice = (isPreorder && preorderPrice !== null) ? preorderPrice : regularPrice;
  const candidateCompare = (isPreorder && preorderPrice !== null && preorderPrice < regularPrice)
    ? Math.max(regularPrice, rawCompare || 0)
    : rawCompare;
  const compareAt = (candidateCompare && candidateCompare > effectivePrice) ? candidateCompare : null;

  return {
    ...p,
    images: Array.isArray(images) ? images : [],
    variants: Array.isArray(variants) ? variants : [],
    piece_notes: (piece_notes && typeof piece_notes === 'object') ? piece_notes : {},
    selling_mode: p.selling_mode || 'pre_order',
    is_preorder: isPreorder,
    regular_price: regularPrice,
    preorder_price: preorderPrice,
    price: effectivePrice,
    compare_at_price: compareAt,
    stock_level: available,
    available_stock: available
  };
}

module.exports = {
  ensureZePlatformSchema,
  safeJsonParse,
  enrichProduct,
  DEFAULT_PREORDER_CONFIG,
  DEFAULT_DELIVERY_CONFIG,
  DEFAULT_CONSULTATION_CONFIG,
  DEFAULT_SPA_CONFIG,
  DEFAULT_COMING_SOON_CONFIG
};
