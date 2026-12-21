-- Voyantra Sample Travel Catalog Seed Data for defaultdb
-- Non-destructive & idempotent. Does NOT insert fictional paid bookings into real traveller accounts.

USE defaultdb;

-- 1. Travel Categories (6 horizontal categories matching homepage)
INSERT INTO travel_categories (name, slug, icon_key, bg_color, description, display_order, is_active)
VALUES
  ('Beaches', 'beaches', 'beaches', '#FCEEE6', 'Sunlit shores, coastal retreats, and island escapes', 1, 1),
  ('Mountains', 'mountains', 'mountains', '#E7F3EA', 'Alpine passes, misty valleys, and Himalayan trails', 2, 1),
  ('Heritage', 'heritage', 'heritage', '#F8F2E4', 'Royal palaces, ancient forts, and living culture', 3, 1),
  ('Honeymoon', 'honeymoon', 'honeymoon', '#FCEAF0', 'Romantic hideaways curated for two', 4, 1),
  ('Wildlife', 'wildlife', 'wildlife', '#E8F4EB', 'Guided safaris and pristine national parks', 5, 1),
  ('Adventure', 'adventure', 'adventure', '#E8F1FA', 'High-altitude road trips, treks, and expeditions', 6, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  icon_key = VALUES(icon_key),
  bg_color = VALUES(bg_color),
  display_order = VALUES(display_order),
  is_active = VALUES(is_active);

-- 2. Destinations (Explore Destinations + Autocomplete Suggestions)
INSERT INTO destinations (name, slug, country, region, state_or_province, short_tagline, description, image_url, is_featured, display_order, is_active)
VALUES
  ('Kashmir', 'kashmir', 'India', 'india', 'Jammu & Kashmir', 'Dal Lake houseboats & snow-dusted valleys', 'Experience shikara rides on Dal Lake, saffron fields in Pampore, and alpine meadows in Gulmarg and Pahalgam.', '/images/destinations/kashmir.jpg', 1, 1, 1),
  ('Goa', 'goa', 'India', 'india', 'Goa', 'Golden beaches & Portuguese heritage', 'Sun-drenched coastlines, boutique heritage villas, and vibrant coastal cuisine.', '/images/destinations/goa.jpg', 1, 2, 1),
  ('Dubai', 'dubai', 'United Arab Emirates', 'international', 'Dubai', 'Futuristic skyline & golden desert dunes', 'Luxury desert safaris, architectural wonders, and world-class waterfront dining.', '/images/destinations/dubai.jpg', 1, 3, 1),
  ('Switzerland', 'switzerland', 'Switzerland', 'international', 'Bernese Oberland', 'Glacier railways & emerald alpine lakes', 'Scenic panoramic trains, lakeside promenades, and timeless Swiss mountain villages.', '/images/destinations/switzerland.jpg', 1, 4, 1),
  ('Maldives', 'maldives', 'Maldives', 'international', 'Malé Atoll', 'Overwater villas & turquoise lagoons', 'Crystal-clear coral reefs, private sandbanks, and serene island luxury.', '/images/destinations/maldives.jpg', 1, 5, 1),
  ('Alleppey', 'alleppey', 'India', 'india', 'Kerala', 'Backwaters, wooden houseboats & coconut palms', 'Glide through tranquil palm-fringed canals aboard a traditional Kettuvallam houseboat.', '/images/destinations/alleppey.jpg', 0, 6, 1),
  ('Ladakh', 'ladakh', 'India', 'india', 'Ladakh', 'Pangong Lake & high-altitude mountain passes', 'Dramatic Himalayan landscapes, ancient monasteries, and starlit high-altitude lakes.', '/images/destinations/ladakh.jpg', 0, 7, 1),
  ('Bali', 'bali', 'Indonesia', 'international', 'Bali', 'Water temples, terraced rice paddies & tropical blooms', 'Sacred water temples, lush Ubud jungles, and tranquil coastal sanctuaries.', '/images/destinations/bali.jpg', 0, 8, 1),
  ('Jaipur', 'jaipur', 'India', 'india', 'Rajasthan', 'Pink City palaces & royal hospitality', 'Hawa Mahal, Amber Fort, and vibrant bazaars steeped in Rajputana grandeur.', '/images/destinations/jaipur.jpg', 0, 9, 1),
  ('Manali', 'manali', 'India', 'india', 'Himachal Pradesh', 'Solang Valley peaks & cedar forests', 'Crisp mountain air, riverside cafes, and panoramic Himalayan viewpoints.', '/images/destinations/manali.jpg', 0, 10, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  country = VALUES(country),
  region = VALUES(region),
  is_featured = VALUES(is_featured),
  display_order = VALUES(display_order),
  is_active = VALUES(is_active);

-- 3. Travel Agencies
INSERT INTO travel_agencies (agency_name, slug, description, city, country, rating, is_verified, is_active)
VALUES
  ('Voyantra Signature Curations', 'voyantra-signature', 'Handcrafted boutique journeys across India and iconic international destinations.', 'New Delhi', 'India', 4.90, 1, 1),
  ('Himalayan Trails & Co.', 'himalayan-trails', 'Specialists in Ladakh, Kashmir, and Himachal road expeditions.', 'Manali', 'India', 4.85, 1, 1),
  ('Archipelago Escapes', 'archipelago-escapes', 'Curated island and tropical luxury experiences across Bali and Maldives.', 'Mumbai', 'India', 4.80, 1, 1)
ON DUPLICATE KEY UPDATE
  agency_name = VALUES(agency_name),
  is_verified = VALUES(is_verified),
  is_active = VALUES(is_active);

-- 4. Tour Packages (multiple durations: 3D/2N, 4D/3N, 5D/4N, 6D/5N, 7D/6N, 8D/7N; India + International)
INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'himalayan-trails' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'ladakh' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'adventure' LIMIT 1),
  'Ladakh by road',
  'ladakh-by-road',
  'Pangong Lake, Nubra Valley & Khardung La',
  'An unforgettable high-altitude road expedition across Leh, Nubra Valley, and the shimmering blue waters of Pangong Lake.',
  'india', 'Adventure', 6, 5, '6 Days / 5 Nights', 24999.00, 'INR',
  '/images/packages/ladakh-by-road.jpg',
  'Free cancellation up to 14 days before departure. 50% refund between 7-13 days. Non-refundable within 7 days.',
  1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'ladakh-by-road');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'archipelago-escapes' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'bali' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'honeymoon' LIMIT 1),
  'Bali in bloom',
  'bali-in-bloom',
  'Ubud water temples, rice terraces & Nusa Penida',
  'Immerse yourself in Balinese water temples, tropical blooms, private pool villas, and sunset coastal cliffs.',
  'international', 'Honeymoon', 5, 4, '5 Days / 4 Nights', 42500.00, 'INR',
  '/images/packages/bali-in-bloom.jpg',
  'Free cancellation up to 15 days before departure. 50% refund between 7-14 days.',
  1, 2, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'bali-in-bloom');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'voyantra-signature' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'jaipur' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'heritage' LIMIT 1),
  'Jaipur weekend',
  'jaipur-weekend',
  'Hawa Mahal, Amber Fort & royal heritage stays',
  'A refined 3-day royal getaway exploring Jaipur''s iconic pink sandstone palaces, craft bazaars, and heritage courtyards.',
  'india', 'Heritage', 3, 2, '3 Days / 2 Nights', 9998.00, 'INR',
  '/images/packages/jaipur-weekend.jpg',
  'Free cancellation up to 7 days before check-in. 50% refund up to 48 hours prior.',
  1, 3, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'jaipur-weekend');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'himalayan-trails' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'manali' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'mountains' LIMIT 1),
  'Manali & Solang Escape',
  'manali-solang-escape',
  'Snow peaks, cedar trails & riverside boutique stays',
  'Crisp mountain mornings in Old Manali paired with private excursions to Solang Valley and Atal Tunnel.',
  'india', 'Nature', 4, 3, '4 Days / 3 Nights', 12998.00, 'INR',
  '/images/packages/manali-solang.jpg',
  'Free cancellation up to 10 days before departure.',
  1, 4, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'manali-solang-escape');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'voyantra-signature' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'alleppey' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'beaches' LIMIT 1),
  'Kerala Backwaters',
  'kerala-backwaters',
  'Alleppey houseboat cruise & Munnar tea hills',
  'Drift along palm-lined lagoons in a private wooden houseboat and wake up to misty tea estates.',
  'india', 'Relaxation', 5, 4, '5 Days / 4 Nights', 18600.00, 'INR',
  '/images/packages/kerala-backwaters.jpg',
  'Free cancellation up to 10 days before departure.',
  1, 5, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'kerala-backwaters');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'voyantra-signature' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'switzerland' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'mountains' LIMIT 1),
  'Swiss Alpine Grandeur',
  'swiss-alpine-grandeur',
  'Lucerne, Interlaken & Jungfraujoch scenic rail',
  'Traverse Switzerland by panoramic train with lakeside boutique stays and glacier excursions.',
  'international', 'Luxury', 7, 6, '7 Days / 6 Nights', 148000.00, 'INR',
  '/images/destinations/switzerland.jpg',
  'Free cancellation up to 21 days before departure.',
  1, 6, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'swiss-alpine-grandeur');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'archipelago-escapes' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'maldives' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'beaches' LIMIT 1),
  'Maldives Lagoon Retreat',
  'maldives-lagoon-retreat',
  'Overwater villa, coral snorkelling & sunset cruise',
  'Unwind in an overwater sanctuary surrounded by turquoise lagoons and private dining.',
  'international', 'Luxury', 8, 7, '8 Days / 7 Nights', 165000.00, 'INR',
  '/images/destinations/maldives.jpg',
  'Free cancellation up to 21 days before departure.',
  1, 7, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'maldives-lagoon-retreat');

-- 5. Package Inclusions (Stay, Meals, Transfers for trending cards)
INSERT INTO package_inclusions (package_id, inclusion_type, label, details, is_included)
SELECT id, 'stay', 'Stay', 'Boutique & verified stays', 1 FROM tour_packages
WHERE slug IN ('ladakh-by-road', 'bali-in-bloom', 'jaipur-weekend', 'manali-solang-escape', 'kerala-backwaters', 'swiss-alpine-grandeur', 'maldives-lagoon-retreat')
  AND NOT EXISTS (SELECT 1 FROM package_inclusions pi WHERE pi.package_id = tour_packages.id AND pi.inclusion_type = 'stay');

INSERT INTO package_inclusions (package_id, inclusion_type, label, details, is_included)
SELECT id, 'meals', 'Meals', 'Daily breakfast & curated dinners', 1 FROM tour_packages
WHERE slug IN ('ladakh-by-road', 'bali-in-bloom', 'jaipur-weekend', 'manali-solang-escape', 'kerala-backwaters', 'swiss-alpine-grandeur', 'maldives-lagoon-retreat')
  AND NOT EXISTS (SELECT 1 FROM package_inclusions pi WHERE pi.package_id = tour_packages.id AND pi.inclusion_type = 'meals');

INSERT INTO package_inclusions (package_id, inclusion_type, label, details, is_included)
SELECT id, 'transfers', 'Transfers', 'Private airport & sightseeing transfers', 1 FROM tour_packages
WHERE slug IN ('ladakh-by-road', 'bali-in-bloom', 'jaipur-weekend', 'manali-solang-escape', 'kerala-backwaters', 'swiss-alpine-grandeur', 'maldives-lagoon-retreat')
  AND NOT EXISTS (SELECT 1 FROM package_inclusions pi WHERE pi.package_id = tour_packages.id AND pi.inclusion_type = 'transfers');

-- 6. Active Promotional Offer (for Homepage Offer Banner)
INSERT INTO offers (title, slug, promo_code, discount_type, discount_value, max_discount, min_booking_amount, subtitle, valid_from, valid_until, is_featured_home, is_active)
VALUES (
  'Save 10% on your next escape',
  'save-10-next-escape',
  'VOYANTRA10',
  'percentage',
  10.00,
  5000.00,
  8000.00,
  'Use code VOYANTRA10 on verified domestic and international escapes.',
  '2026-01-01 00:00:00',
  '2027-12-31 23:59:59',
  1,
  1
)
ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  discount_value = VALUES(discount_value),
  valid_until = VALUES(valid_until),
  is_featured_home = VALUES(is_featured_home),
  is_active = VALUES(is_active);
