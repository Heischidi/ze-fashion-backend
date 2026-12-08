// Shared schema, default catalog, and idempotent seeding for site-wide imagery

const DEFAULT_HERO_BANNERS = [
  {
    section: 'hero_banner',
    slot_key: null,
    eyebrow: 'ZË',
    title: 'Made with thought.\n*Worn your way.*',
    subtitle: 'Every Art Piece begins with an idea. Explore the designs, details and stories that make each one its own.',
    cta_text: 'EXPLORE ART PIECES',
    cta_href: 'collections.html?category=all',
    secondary_cta_text: 'DISCOVER PALETTES',
    secondary_cta_href: 'palettes.html',
    image_url: 'https://images.unsplash.com/photo-1469334031218-e382a71b716b?q=80&w=2070&auto=format&fit=crop',
    alt_text: 'ZË hero banner',
    sort_order: 1,
    is_active: 1
  },
  {
    section: 'hero_banner',
    slot_key: null,
    eyebrow: 'PALETTE 01 · [PALETTE NAME]',
    title: 'A new body of *work.*',
    subtitle: 'Meet the Art Pieces, the ideas behind them and the different ways they can be worn.',
    cta_text: 'EXPLORE PALETTE',
    cta_href: 'palettes.html?palette=[PALETTE_SLUG]',
    secondary_cta_text: 'VIEW LOOKBOOK',
    secondary_cta_href: 'lookbook.html',
    image_url: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=2070&auto=format&fit=crop',
    alt_text: 'ZË Palette 01 hero banner',
    sort_order: 2,
    is_active: 1
  },
  {
    section: 'hero_banner',
    slot_key: null,
    eyebrow: 'CURATIONS & STYLING',
    title: 'Styled looks.\n*Personal guidance.*',
    subtitle: 'Explore shoppable Curations or book a personal styling session with a Zë stylist.',
    cta_text: 'BOOK A CONSULTATION',
    cta_href: 'consultations.html',
    secondary_cta_text: 'EXPLORE CURATIONS',
    secondary_cta_href: 'curations.html',
    image_url: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=2070&auto=format&fit=crop',
    alt_text: 'ZË Curations & Personal Styling hero banner',
    sort_order: 3,
    is_active: 1
  }
];

const DEFAULT_LOOKBOOK_ITEMS = [
  {
    section: 'lookbook',
    eyebrow: 'Look 01',
    title: 'Leather & Form',
    cta_text: 'Shop',
    cta_href: 'collections.html?category=wardrobe',
    image_url: 'images/greenoxgirlstandingplaceholder.jpeg',
    alt_text: 'Look 01 — Olive Leather Corset & Burgundy Bag',
    sort_order: 1,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 02',
    title: 'Noir Tailoring',
    cta_text: 'Shop',
    cta_href: 'collections.html?category=curations',
    image_url: 'images/girlblackandwhitesuitplaceholder.jpeg',
    alt_text: 'Look 02 — Sculpted Black Tailoring',
    sort_order: 2,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 03',
    title: 'Oxblood Study',
    cta_text: 'Shop',
    cta_href: 'collections.html?category=wardrobe',
    image_url: 'images/blackandoxgirlplaceholder.jpeg',
    alt_text: 'Look 03 — Evening Drape',
    sort_order: 3,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 04',
    title: 'Atelier Two-Piece',
    cta_text: 'Shop',
    cta_href: 'collections.html?category=curations',
    image_url: 'images/specialcollectionaigenplaceholdergirl.jpeg',
    alt_text: 'Look 04 — Sage Atelier Set',
    sort_order: 4,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 05',
    title: 'After Dusk',
    cta_text: 'Shop',
    cta_href: 'women.html',
    image_url: 'images/runwaygirlbwplaceholder.jpeg',
    alt_text: 'Look 05 — Monochrome Runway',
    sort_order: 5,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 06',
    title: 'Earth & Silk',
    cta_text: 'Shop',
    cta_href: 'women.html',
    image_url: 'images/closeuobrownskirtgirlplaceholder.jpeg',
    alt_text: 'Look 06 — Draped Texture',
    sort_order: 6,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 07',
    title: 'Croc Top-Handle',
    cta_text: 'Shop',
    cta_href: 'collections.html?category=accents',
    image_url: 'images/leatherbagdisplayplaceholder.jpeg',
    alt_text: 'Look 07 — Burgundy Top-Handle',
    sort_order: 7,
    is_active: 1
  },
  {
    section: 'lookbook',
    eyebrow: 'Look 08',
    title: 'Gilded Objects',
    cta_text: 'Shop',
    cta_href: 'collections.html?category=accents',
    image_url: 'images/jewelrycloseupgoldplaceholder.jpeg',
    alt_text: 'Look 08 — Gilded Details',
    sort_order: 8,
    is_active: 1
  }
];

const DEFAULT_LOOKBOOK_STILLS = [
  {
    section: 'lookbook_still',
    eyebrow: 'Still Life 01',
    title: 'Leather Purses',
    image_url: 'images/bnwpursesdisplayplaceholder.jpeg',
    alt_text: 'Leather Purses',
    sort_order: 1,
    is_active: 1
  },
  {
    section: 'lookbook_still',
    eyebrow: 'Still Life 02',
    title: 'Maison Fragrance',
    image_url: 'images/stackedperfumesplaceholder.jpeg',
    alt_text: 'Maison Fragrance',
    sort_order: 2,
    is_active: 1
  },
  {
    section: 'lookbook_still',
    eyebrow: 'Still Life 03',
    title: 'Silk Scarves',
    image_url: 'images/scarfsinboxcloseupplaceholder.jpeg',
    alt_text: 'Silk Scarves',
    sort_order: 3,
    is_active: 1
  },
  {
    section: 'lookbook_still',
    eyebrow: 'Still Life 04',
    title: 'Salon Display',
    image_url: 'images/viewareadisplayplaceholder.jpeg',
    alt_text: 'Salon Display',
    sort_order: 4,
    is_active: 1
  }
];

const BACKGROUND_SLOTS = [
  {
    slot_key: 'site_global_bg',
    title: 'Global Storefront Background',
    subtitle: 'Full-site backdrop behind storefront pages (optional)',
    image_url: '',
    is_active: 0,
    sort_order: 1
  },
  {
    slot_key: 'home_philosophy_bg',
    title: 'Homepage Manifesto Banner Background',
    subtitle: 'Background behind "Elegance is not about being noticed" quote',
    image_url: '',
    is_active: 0,
    sort_order: 2
  },
  {
    slot_key: 'signin_split',
    title: 'Sign-In Page Split Background',
    subtitle: 'Left-column editorial image on Client Sign In page',
    image_url: 'images/greenoxgirlstandingplaceholder.jpeg',
    is_active: 1,
    sort_order: 3
  },
  {
    slot_key: 'women_banner',
    title: 'Women Page Banner Background',
    subtitle: 'Top banner backdrop on women.html',
    image_url: '',
    is_active: 0,
    sort_order: 4
  },
  {
    slot_key: 'men_banner',
    title: 'Men Page Banner Background',
    subtitle: 'Top banner backdrop on men.html',
    image_url: '',
    is_active: 0,
    sort_order: 5
  },
  {
    slot_key: 'kids_banner',
    title: 'Kids Page Banner Background',
    subtitle: 'Top banner backdrop on kids.html',
    image_url: '',
    is_active: 0,
    sort_order: 6
  },
  {
    slot_key: 'collections_banner',
    title: 'Collections Page Banner Background',
    subtitle: 'Top banner backdrop on collections.html',
    image_url: '',
    is_active: 0,
    sort_order: 7
  },
  {
    slot_key: 'lookbook_banner',
    title: 'Lookbook Page Banner Background',
    subtitle: 'Top banner backdrop on lookbook.html',
    image_url: '',
    is_active: 0,
    sort_order: 8
  },
  {
    slot_key: 'about_banner',
    title: 'Our Story (About) Banner Background',
    subtitle: 'Top banner backdrop on about.html',
    image_url: '',
    is_active: 0,
    sort_order: 9
  },
  {
    slot_key: 'contact_banner',
    title: 'Contact Page Banner Background',
    subtitle: 'Top banner backdrop on contact.html',
    image_url: '',
    is_active: 0,
    sort_order: 10
  },
  {
    slot_key: 'all_banners_bg',
    title: 'Default Interior Banner Background',
    subtitle: 'Fallback backdrop for page headers without a page-specific image',
    image_url: '',
    is_active: 0,
    sort_order: 11
  }
];

const EDITORIAL_SLOTS = [
  {
    slot_key: 'edit_wardrobe',
    title: 'The Edit — The Wardrobe',
    subtitle: 'Homepage & Collections Wardrobe card',
    image_url: 'images/greenoxgirlstandingplaceholder.jpeg',
    alt_text: 'The Wardrobe — leather corset and wide-leg trousers',
    sort_order: 1
  },
  {
    slot_key: 'edit_curations',
    title: 'The Edit — Curations',
    subtitle: 'Homepage & Collections Curations card',
    image_url: 'images/girlblackandwhitesuitplaceholder.jpeg',
    alt_text: 'Curations — sculpted black tailoring',
    sort_order: 2
  },
  {
    slot_key: 'edit_accents',
    title: 'The Edit — Accents',
    subtitle: 'Homepage & Collections Accents card',
    image_url: 'images/leatherbagdisplayplaceholder.jpeg',
    alt_text: 'Accents — croc-embossed top-handle bag',
    sort_order: 3
  },
  {
    slot_key: 'home_maison',
    title: 'Homepage — Brand Philosophy Feature',
    subtitle: 'Editorial portrait beside the Zë Philosophy statement',
    image_url: 'images/specialcollectionaigenplaceholdergirl.jpeg',
    alt_text: 'Two-piece Art Piece from Zë',
    sort_order: 4
  },
  {
    slot_key: 'accent_jewellery',
    title: 'Homepage — Accents (Jewellery)',
    subtitle: 'Large gilded details feature tile',
    image_url: 'images/jewelrycloseupgoldplaceholder.jpeg',
    alt_text: 'Gold jewellery close-up',
    sort_order: 5
  },
  {
    slot_key: 'accent_fragrance',
    title: 'Homepage — Accents (Fragrance)',
    subtitle: 'Stacked fragrance bottles tile',
    image_url: 'images/stackedperfumesplaceholder.jpeg',
    alt_text: 'Stacked fragrance bottles',
    sort_order: 6
  },
  {
    slot_key: 'accent_silk',
    title: 'Homepage — Accents (Silk Scarves)',
    subtitle: 'Silk scarves gift box tile',
    image_url: 'images/scarfsinboxcloseupplaceholder.jpeg',
    alt_text: 'Silk scarves in a gift box',
    sort_order: 7
  },
  {
    slot_key: 'about_origins',
    title: 'About Page — Origins Portrait',
    subtitle: '01 Origins editorial image on about.html',
    image_url: 'images/runwaygirlbwplaceholder.jpeg',
    alt_text: 'Zë runway silhouette',
    sort_order: 8
  },
  {
    slot_key: 'about_craft',
    title: 'About Page — Art Pieces Feature',
    subtitle: 'Secondary editorial image on about.html',
    image_url: 'images/jewelryincardsdisplayplaceholder.jpeg',
    alt_text: 'Zë Art Piece details',
    sort_order: 9
  },
  {
    slot_key: 'dept_women',
    title: 'Collections — Women Department',
    subtitle: 'By Department Women portrait on collections.html',
    image_url: 'images/specialcollectionaigenplaceholdergirl.jpeg',
    alt_text: "Women's Collection",
    sort_order: 10
  },
  {
    slot_key: 'dept_men',
    title: 'Collections — Men Department',
    subtitle: 'By Department Men portrait on collections.html',
    image_url: 'images/blackandoxgirlplaceholder.jpeg',
    alt_text: "Men's Collection",
    sort_order: 11
  },
  {
    slot_key: 'dept_kids',
    title: 'Collections — Kids Department',
    subtitle: 'By Department Kids portrait on collections.html',
    image_url: 'images/scarfsinboxcloseupplaceholder.jpeg',
    alt_text: "Kids' Collection",
    sort_order: 12
  }
];

function getDefaultMediaEntries() {
  return [
    ...DEFAULT_HERO_BANNERS,
    ...DEFAULT_LOOKBOOK_ITEMS,
    ...DEFAULT_LOOKBOOK_STILLS,
    ...BACKGROUND_SLOTS.map(s => ({ ...s, section: 'background' })),
    ...EDITORIAL_SLOTS.map(s => ({ ...s, section: 'editorial', is_active: 1 }))
  ];
}

let initPromise = null;

async function createMediaTables(db) {
  await db.exec(`CREATE TABLE IF NOT EXISTS site_settings (
    key VARCHAR(120) PRIMARY KEY,
    value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS site_media (
    id SERIAL PRIMARY KEY,
    section VARCHAR(50) NOT NULL,
    slot_key VARCHAR(120) DEFAULT NULL,
    title TEXT DEFAULT '',
    eyebrow TEXT DEFAULT '',
    subtitle TEXT DEFAULT '',
    cta_text TEXT DEFAULT '',
    cta_href TEXT DEFAULT '',
    secondary_cta_text TEXT DEFAULT '',
    secondary_cta_href TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    cloudinary_public_id TEXT DEFAULT NULL,
    alt_text TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE INDEX IF NOT EXISTS idx_site_media_section ON site_media(section, sort_order, id);`);
  await db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_site_media_slot_key ON site_media(slot_key) WHERE slot_key IS NOT NULL;`);
}

async function insertMediaRow(db, item) {
  return db.run(
    `INSERT INTO site_media (
      section, slot_key, title, eyebrow, subtitle,
      cta_text, cta_href, secondary_cta_text, secondary_cta_href,
      image_url, cloudinary_public_id, alt_text, sort_order, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    [
      item.section,
      item.slot_key || null,
      item.title || '',
      item.eyebrow || '',
      item.subtitle || '',
      item.cta_text || '',
      item.cta_href || '',
      item.secondary_cta_text || '',
      item.secondary_cta_href || '',
      item.image_url || '',
      item.cloudinary_public_id || null,
      item.alt_text || item.title || '',
      Number(item.sort_order) || 0,
      item.is_active === 0 ? 0 : 1
    ]
  );
}

/**
 * Ensures any new catalog slot definitions exist in DB without overwriting
 * existing user-edited rows or re-creating intentionally deleted collection items.
 */
async function syncMissingNamedSlots(db) {
  const namedDefaults = [
    ...BACKGROUND_SLOTS.map(s => ({ ...s, section: 'background' })),
    ...EDITORIAL_SLOTS.map(s => ({ ...s, section: 'editorial', is_active: 1 }))
  ];
  for (const slot of namedDefaults) {
    const existing = await db.get('SELECT id FROM site_media WHERE slot_key = ?', [slot.slot_key]);
    if (!existing) {
      await insertMediaRow(db, slot);
    }
  }
}

async function ensureSiteMediaReady(db) {
  if (!initPromise) {
    initPromise = (async () => {
      await createMediaTables(db);
      const marker = await db.get("SELECT value FROM site_settings WHERE key = 'site_media_seeded'");
      if (!marker) {
        const countRow = await db.get('SELECT COUNT(*) as c FROM site_media');
        if (parseInt(countRow?.c || '0', 10) === 0) {
          for (const item of getDefaultMediaEntries()) {
            await insertMediaRow(db, item);
          }
        } else {
          await syncMissingNamedSlots(db);
        }
        await db.run(
          "INSERT INTO site_settings (key, value) VALUES ('site_media_seeded', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
        );
      } else {
        await syncMissingNamedSlots(db);
      }

      const heroV3Marker = await db.get("SELECT value FROM site_settings WHERE key = 'hero_slide_1_copy_v3'");
      if (!heroV3Marker) {
        const firstHero = await db.get(
          "SELECT id FROM site_media WHERE section = 'hero_banner' AND COALESCE(is_active, 1) = 1 AND COALESCE(image_url, '') != '' ORDER BY sort_order ASC, id ASC LIMIT 1"
        );
        const target = DEFAULT_HERO_BANNERS[0];
        if (firstHero) {
          await db.run(
            `UPDATE site_media
             SET eyebrow = ?, title = ?, subtitle = ?, cta_text = ?, cta_href = ?, secondary_cta_text = ?, secondary_cta_href = ?
             WHERE id = ?`,
            [
              target.eyebrow,
              target.title,
              target.subtitle,
              target.cta_text,
              target.cta_href,
              target.secondary_cta_text,
              target.secondary_cta_href,
              firstHero.id
            ]
          );
        }
        await db.run(
          "INSERT INTO site_settings (key, value) VALUES ('hero_slide_1_copy_v3', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
        );
      }

      const hero2Marker = await db.get("SELECT value FROM site_settings WHERE key = 'hero_slide_2_copy_v1'");
      if (!hero2Marker) {
        const secondHero = await db.get(
          "SELECT id FROM site_media WHERE section = 'hero_banner' AND COALESCE(is_active, 1) = 1 AND COALESCE(image_url, '') != '' ORDER BY sort_order ASC, id ASC OFFSET 1 LIMIT 1"
        );
        const target2 = DEFAULT_HERO_BANNERS[1];
        if (secondHero) {
          await db.run(
            `UPDATE site_media
             SET eyebrow = ?, title = ?, subtitle = ?, cta_text = ?, cta_href = ?, secondary_cta_text = ?, secondary_cta_href = ?
             WHERE id = ?`,
            [
              target2.eyebrow,
              target2.title,
              target2.subtitle,
              target2.cta_text,
              target2.cta_href,
              target2.secondary_cta_text,
              target2.secondary_cta_href,
              secondHero.id
            ]
          );
        }
        await db.run(
          "INSERT INTO site_settings (key, value) VALUES ('hero_slide_2_copy_v1', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
        );
      }

      const hero3Marker = await db.get("SELECT value FROM site_settings WHERE key = 'hero_slide_3_copy_v1'");
      if (!hero3Marker) {
        const thirdHero = await db.get(
          "SELECT id FROM site_media WHERE section = 'hero_banner' AND COALESCE(is_active, 1) = 1 AND COALESCE(image_url, '') != '' ORDER BY sort_order ASC, id ASC OFFSET 2 LIMIT 1"
        );
        const target3 = DEFAULT_HERO_BANNERS[2];
        if (thirdHero) {
          await db.run(
            `UPDATE site_media
             SET eyebrow = ?, title = ?, subtitle = ?, cta_text = ?, cta_href = ?, secondary_cta_text = ?, secondary_cta_href = ?
             WHERE id = ?`,
            [
              target3.eyebrow,
              target3.title,
              target3.subtitle,
              target3.cta_text,
              target3.cta_href,
              target3.secondary_cta_text,
              target3.secondary_cta_href,
              thirdHero.id
            ]
          );
        }
        await db.run(
          "INSERT INTO site_settings (key, value) VALUES ('hero_slide_3_copy_v1', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
        );
      }

      const hero3V2Marker = await db.get("SELECT value FROM site_settings WHERE key = 'hero_slide_3_copy_v2'");
      if (!hero3V2Marker) {
        const thirdHero = await db.get(
          "SELECT id FROM site_media WHERE section = 'hero_banner' AND COALESCE(is_active, 1) = 1 AND COALESCE(image_url, '') != '' ORDER BY sort_order ASC, id ASC OFFSET 2 LIMIT 1"
        );
        const target3 = DEFAULT_HERO_BANNERS[2];
        if (thirdHero) {
          await db.run(
            `UPDATE site_media
             SET eyebrow = ?, title = ?, subtitle = ?, cta_text = ?, cta_href = ?, secondary_cta_text = ?, secondary_cta_href = ?
             WHERE id = ?`,
            [
              target3.eyebrow,
              target3.title,
              target3.subtitle,
              target3.cta_text,
              target3.cta_href,
              target3.secondary_cta_text,
              target3.secondary_cta_href,
              thirdHero.id
            ]
          );
        }
        await db.run(
          "INSERT INTO site_settings (key, value) VALUES ('hero_slide_3_copy_v2', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
        );
      }
    })().catch(err => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function restoreDefaultSiteMedia(db) {
  await createMediaTables(db);
  await db.exec('DELETE FROM site_media;');
  for (const item of getDefaultMediaEntries()) {
    await insertMediaRow(db, item);
  }
  await db.run(
    "INSERT INTO site_settings (key, value) VALUES ('site_media_seeded', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
  );
}

module.exports = {
  BACKGROUND_SLOTS,
  EDITORIAL_SLOTS,
  DEFAULT_HERO_BANNERS,
  DEFAULT_LOOKBOOK_ITEMS,
  DEFAULT_LOOKBOOK_STILLS,
  ensureSiteMediaReady,
  restoreDefaultSiteMedia
};
