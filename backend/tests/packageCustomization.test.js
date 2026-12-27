import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  addDaysToLocalDate,
  calculateServerPackageQuote,
  createBookingDraft,
  getBookingCheckoutConfig,
} from '../services/packageCustomizationService.js';
import * as bookingService from '../services/bookingService.js';
import * as homeService from '../services/homeService.js';
import mongoose, {
  AiDailyQuota,
  AiGeneratedPackage,
  AiGenerationLock,
  Booking,
  BookingCounter,
  BookingQuote,
  Destination,
  Package,
  Payment,
  User,
  WikimediaImageCache,
  WorldLocation,
  buildUserIdQueryFilter,
  isValidUserId,
  normalizeCanonicalUserId,
} from '../config/database.js';

test('Server quote calculates base, multi-hotel room upgrades, vehicle capacity, deduplicated activities, and 5% GST', () => {
  const quote = calculateServerPackageQuote({
    basePricePerPerson: 18499,
    adults: 2,
    children: 0,
    durationNights: 4,
    hotelStays: [
      { id: 'stay-1', nights: 2, defaultRoomId: 'classic-queen' },
      { id: 'stay-2', nights: 2, defaultRoomId: 'garden-twin' },
    ],
    selectedRooms: {
      'stay-1': 'premier-balcony', // +1400 * 1 room * 2 nights = 2800
      'stay-2': 'garden-twin', // +0
    },
    selectedVehicleId: 'premium-suv', // +2400 * 1 vehicle
    selectedActivities: [
      { id: 'act-1', price: 1850, pricingType: 'per_person' }, // 1850 * 2 = 3700
      { id: 'act-1', price: 1850, pricingType: 'per_person' }, // duplicate ignored
    ],
  });

  assert.equal(quote.basePackageCost, 36998);
  assert.equal(quote.roomUpgradeCost, 2800);
  assert.equal(quote.vehicleUpgradeCost, 2400);
  assert.equal(quote.activitiesCost, 3700);
  assert.equal(quote.subtotalBeforeDiscount, 45898);
  assert.equal(quote.taxesAmount, Math.round(45898 * 0.05));
  assert.equal(quote.finalTotal, 45898 + quote.taxesAmount);
});

test('Vehicle count scales automatically when party exceeds vehicle capacity', () => {
  const quote = calculateServerPackageQuote({
    basePricePerPerson: 10000,
    adults: 4,
    children: 0,
    durationNights: 2,
    hotelStays: [{ id: 'stay-1', nights: 2, defaultRoomId: 'classic-queen' }],
    selectedRooms: { 'stay-1': 'classic-queen' },
    selectedVehicleId: 'ac-sedan', // capacity 3 -> requires 2 vehicles for 4 pax
    selectedActivities: [],
  });

  assert.equal(quote.roomsNeeded, 2);
  assert.equal(quote.vehiclesRequired, 2);
});

test('Mismatched hotel nights throws operational 400 error', () => {
  assert.throws(
    () =>
      calculateServerPackageQuote({
        basePricePerPerson: 15000,
        adults: 2,
        children: 0,
        durationNights: 4,
        hotelStays: [{ id: 'stay-1', nights: 3, defaultRoomId: 'classic-queen' }],
      }),
    /do not match package duration/
  );
});

test('Preview-only sample packages block reservation draft creation in production mode', async () => {
  const prevMode = process.env.BOOKING_MODE;
  const prevAllow = process.env.ALLOW_PREVIEW_TEST_CHECKOUT;
  process.env.BOOKING_MODE = 'production';
  process.env.ALLOW_PREVIEW_TEST_CHECKOUT = 'false';

  try {
    await assert.rejects(
      () =>
        createBookingDraft({
          userId: 1,
          packageKey: 'dubai-01',
          packageTitle: 'Dubai Highlights Express',
          destination: 'Dubai',
          travelDate: '2027-11-15',
          durationDays: 4,
          durationNights: 3,
          isSample: true,
          customization: {},
          quote: { adults: 2, children: 0, finalTotal: 100000 },
        }),
      /unavailable for online booking/i
    );
  } finally {
    if (prevMode === undefined) delete process.env.BOOKING_MODE;
    else process.env.BOOKING_MODE = prevMode;
    if (prevAllow === undefined) delete process.env.ALLOW_PREVIEW_TEST_CHECKOUT;
    else process.env.ALLOW_PREVIEW_TEST_CHECKOUT = prevAllow;
  }
});

test('homeService exports searchPackages and getDestinationSuggestions and returns normalized packages', async () => {
  assert.equal(typeof homeService.searchPackages, 'function');
  assert.equal(typeof homeService.getDestinationSuggestions, 'function');

  Destination.estimatedDocumentCount = async () => 1;
  Destination.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [{ _id: 'd1', legacyId: 2, name: 'Goa', slug: 'goa', country: 'India', region: 'india' }],
      }),
    }),
    lean: async () => [{ _id: 'd1', legacyId: 2, name: 'Goa', slug: 'goa', country: 'India', region: 'india' }],
  });

  Package.estimatedDocumentCount = async () => 1;
  Package.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [
          {
            _id: 'p1',
            legacyId: 103,
            packageId: 'goa-coastal-escape',
            title: 'Goa Coastal Escape',
            slug: 'goa-coastal-escape',
            region: 'india',
            trip_style: 'Beach',
            duration_days: 3,
            duration_nights: 2,
            base_price: 11999,
            destination_id: 2,
            is_active: 1,
          },
        ],
      }),
    }),
  });

  const suggestions = await homeService.getDestinationSuggestions('goa');
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].name, 'Goa');

  const results = await homeService.searchPackages({ destination: 'Goa' });
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Goa Coastal Escape');
  assert.equal(results[0].destination_name, 'Goa');
  assert.equal(results[0].base_price, 11999);
});

test('Phase 3: calculateAgeOnDate and domestic/international document requirements', () => {
  assert.equal(bookingService.calculateAgeOnDate('2009-11-15', '2027-11-15'), 18);
  assert.equal(bookingService.calculateAgeOnDate('2009-11-16', '2027-11-15'), 17);
  assert.equal(bookingService.calculateAgeOnDate('2023-01-01', '2027-11-15'), 4);

  const domAdult = bookingService.getDocumentRequirementsForTraveller({
    region: 'india',
    ageOnDeparture: 28,
  });
  assert.ok(domAdult.allowedTypes.includes('masked_aadhaar'));
  assert.equal(domAdult.requiresPassportFields, false);

  const domMinor = bookingService.getDocumentRequirementsForTraveller({
    region: 'india',
    ageOnDeparture: 12,
  });
  assert.ok(domMinor.allowedTypes.includes('masked_aadhaar'));
  assert.equal(domMinor.requiresGuardianConsent, true);

  const domInfant = bookingService.getDocumentRequirementsForTraveller({
    region: 'india',
    ageOnDeparture: 3,
  });
  assert.deepEqual(domInfant.allowedTypes, ['birth_certificate', 'assisted_alternate']);

  const intl = bookingService.getDocumentRequirementsForTraveller({
    region: 'international',
    ageOnDeparture: 30,
  });
  assert.deepEqual(intl.allowedTypes, ['passport']);
  assert.equal(intl.requiresPassportFields, true);
});

test('Phase 3: uploadCheckoutDocument rejects spoofed executable magic bytes and >5MB files', async () => {
  const origFindDraft = BookingQuote.findOne;
  BookingQuote.findOne = async () => ({
    draftId: 'DRAFT-1',
    userId: 'u-1',
    region: 'india',
    endDate: '2027-11-18',
    travellers: [{ age: 28, fullName: 'Aarav Sharma' }],
    documents: [],
  });

  try {
    await assert.rejects(
      () =>
        bookingService.uploadCheckoutDocument({
          userId: 'u-1',
          draftId: 'DRAFT-1',
          travellerIndex: 0,
          docType: 'masked_aadhaar',
          side: 'front',
          file: {
            originalname: 'fake.jpg',
            mimetype: 'image/jpeg',
            size: 128,
            buffer: Buffer.from('MZ\x90\x00<script>alert(1)</script>'),
          },
          metadata: { maskedLast4: '1234' },
        }),
      (err) => err.statusCode === 400
    );

    await assert.rejects(
      () =>
        bookingService.uploadCheckoutDocument({
          userId: 'u-1',
          draftId: 'DRAFT-1',
          travellerIndex: 0,
          docType: 'masked_aadhaar',
          side: 'front',
          file: {
            originalname: 'huge.png',
            mimetype: 'image/png',
            size: 6 * 1024 * 1024,
            buffer: Buffer.alloc(6 * 1024 * 1024, 0x89),
          },
          metadata: { maskedLast4: '1234' },
        }),
      (err) => err.statusCode === 400
    );
  } finally {
    BookingQuote.findOne = origFindDraft;
  }
});

test('Phase 3 Booking Reference: Asia/Kolkata midnight reset, concurrent increments, >999 sequence, and safe PDF filenames', async () => {
  // 18:29:59 UTC is 23:59:59 IST (Dec 26); 18:30:00 UTC is 00:00:00 IST (Dec 27)
  assert.equal(bookingService.getKolkataDateKey(new Date('2026-12-26T18:29:59Z')), '2026-12/26');
  assert.equal(bookingService.getKolkataDateKey(new Date('2026-12-26T18:30:00Z')), '2026-12/27');

  assert.equal(
    bookingService.toSafePdfFilename('VOY-2026-12/26-001', 'receipt'),
    'VOY-2026-12-26-001-Receipt.pdf'
  );
  assert.equal(
    bookingService.toSafePdfFilename('VOY-2026-12/26-001', 'itinerary'),
    'VOY-2026-12-26-001-Itinerary.pdf'
  );

  const origUpdate = BookingCounter.findOneAndUpdate;
  const seqByDay = new Map();
  BookingCounter.findOneAndUpdate = (filter) => ({
    lean: async () => {
      const next = (seqByDay.get(filter._id) || 0) + 1;
      seqByDay.set(filter._id, next);
      return { _id: filter._id, seq: next };
    },
  });

  try {
    const dt = new Date('2026-12-26T10:00:00Z');
    const [r1, r2, r3] = await Promise.all([
      bookingService.generateDailyBookingReference(dt),
      bookingService.generateDailyBookingReference(dt),
      bookingService.generateDailyBookingReference(dt),
    ]);
    assert.deepEqual([r1, r2, r3].sort(), [
      'VOY-2026-12/26-001',
      'VOY-2026-12/26-002',
      'VOY-2026-12/26-003',
    ]);

    // Sequences beyond 999 must not be truncated
    seqByDay.set('2026-12/26', 999);
    const r1000 = await bookingService.generateDailyBookingReference(dt);
    assert.equal(r1000, 'VOY-2026-12/26-1000');

    // Midnight rollover resets to 001 on new IST day
    const nextDay = await bookingService.generateDailyBookingReference(new Date('2026-12-26T18:30:00Z'));
    assert.equal(nextDay, 'VOY-2026-12/27-001');
  } finally {
    BookingCounter.findOneAndUpdate = origUpdate;
  }
});

test('Phase 4.1: Worldwide destination suggestions rank exact/package/prefix/population, handle accents & duplicate cities, and cap at 10', async () => {
  assert.equal(homeService.normalizeLocationText('Île-de-France'), 'ile-de-france');
  assert.equal(homeService.normalizeLocationText('Zürich'), 'zurich');

  const origDestCount = Destination.estimatedDocumentCount;
  const origDestFind = Destination.find;
  const origWorldCount = WorldLocation.estimatedDocumentCount;
  const origWorldFind = WorldLocation.find;

  Destination.estimatedDocumentCount = async () => 1;
  Destination.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [],
      }),
    }),
  });

  WorldLocation.estimatedDocumentCount = async () => 3;
  WorldLocation.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [
          {
            geonameId: 1850147,
            locationId: 'geo-1850147',
            name: 'Tokyo',
            normalizedName: 'tokyo',
            alternateNames: ['tokyo', 'tokio'],
            country: 'Japan',
            countryCode: 'JP',
            state: 'Tokyo',
            latitude: 35.6895,
            longitude: 139.6917,
            population: 8336599,
            locationType: 'city',
          },
          {
            geonameId: 2988507,
            locationId: 'geo-2988507',
            name: 'Paris',
            normalizedName: 'paris',
            alternateNames: ['paris'],
            country: 'France',
            countryCode: 'FR',
            state: 'Île-de-France',
            latitude: 48.8534,
            longitude: 2.3488,
            population: 2138551,
            locationType: 'city',
          },
          {
            geonameId: 4717560,
            locationId: 'geo-4717560',
            name: 'Paris',
            normalizedName: 'paris',
            alternateNames: ['paris'],
            country: 'United States',
            countryCode: 'US',
            state: 'Texas',
            latitude: 33.6609,
            longitude: -95.5555,
            population: 25171,
            locationType: 'city',
          },
        ],
      }),
    }),
  });

  try {
    const tokyoResults = await homeService.getDestinationSuggestions('Tokyo');
    assert.ok(tokyoResults.length <= 10);
    assert.equal(tokyoResults[0].name, 'Tokyo');
    assert.equal(tokyoResults[0].countryCode, 'JP');
    assert.equal(tokyoResults[0].locationType, 'city');

    // Duplicate city names in different countries/states remain distinguishable
    const parisResults = await homeService.getDestinationSuggestions('Paris');
    const parisMatches = parisResults.filter((r) => r.name === 'Paris');
    assert.equal(parisMatches.length, 2);
    assert.notEqual(parisMatches[0].displayName, parisMatches[1].displayName);
  } finally {
    Destination.estimatedDocumentCount = origDestCount;
    Destination.find = origDestFind;
    WorldLocation.estimatedDocumentCount = origWorldCount;
    WorldLocation.find = origWorldFind;
  }
});

test('Phase 4.2: Automatic AI package generation, caching, lock deduplication, rate limit, and Phase 2 lookup (mocked Gemini)', async () => {
  const { createRequire } = await import('module');
  const req = createRequire(import.meta.url);
  const voyantraAi = req('../voyantra-ai/index.cjs');

  // 1. Validate mocked Gemini HTTP 200 & 429 handling
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'mock_gemini_key';

  try {
    const mockFetch200 = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    destination: 'Tokyo',
                    country: 'Japan',
                    packages: [
                      {
                        title: 'Tokyo City Explorer',
                        shortDescription: 'Explore Tokyo shrines and modern districts.',
                        days: 5,
                        nights: 4,
                        category: 'City Explorer',
                        themes: ['Family', 'Culture'],
                        locations: ['Tokyo'],
                        attractions: ['Asakusa', 'Shibuya'],
                        suggestedHotelCategory: 3,
                        suggestedInclusions: ['Accommodation', 'Breakfast'],
                        suggestedExclusions: ['Flights'],
                        activities: ['City sightseeing'],
                        estimatedPricePerAdult: 69999,
                        currency: 'INR',
                        imageSearchQuery: 'Tokyo skyline Japan',
                      },
                      {
                        title: 'Tokyo Honeymoon Special',
                        shortDescription: 'Romantic Tokyo & Hakone getaway.',
                        days: 7,
                        nights: 6,
                        category: 'Honeymoon Special',
                        themes: ['Honeymoon'],
                        locations: ['Tokyo'],
                        attractions: ['Tokyo Tower', 'Odaiba'],
                        suggestedHotelCategory: 4,
                        suggestedInclusions: ['Accommodation', 'Breakfast'],
                        suggestedExclusions: ['Flights'],
                        activities: ['Bay cruise'],
                        estimatedPricePerAdult: 94999,
                        currency: 'INR',
                        imageSearchQuery: 'Tokyo evening skyline',
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    const genRes = await voyantraAi.generateDestinationPackages(
      { destination: 'Tokyo', country: 'Japan', locationType: 'city', count: 12 },
      { fetchImpl: mockFetch200 }
    );
    assert.equal(genRes.packages.length, 2);
    assert.equal(genRes.packages[0].nights, genRes.packages[0].days - 1);

    await assert.rejects(
      () =>
        voyantraAi.generateDestinationPackages(
          { destination: 'Tokyo', country: 'Japan' },
          { fetchImpl: async () => ({ ok: false, status: 429 }), maxRetries: 1 }
        ),
      /gemini_rate_limited/
    );
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }

  // 2. Orchestration: catalog check -> world_locations resolve -> lock -> cache -> Phase 2 lookup
  const origPkgCount = Package.estimatedDocumentCount;
  const origPkgFindOne = Package.findOne;
  const origDestCount = Destination.estimatedDocumentCount;
  const origWorldFindOne = WorldLocation.findOne;
  const origAiFind = AiGeneratedPackage.find;
  const origAiFindOne = AiGeneratedPackage.findOne;
  const origAiBulk = AiGeneratedPackage.bulkWrite;
  const origLockFindById = AiGenerationLock.findById;
  const origLockUpdate = AiGenerationLock.findOneAndUpdate;
  const origLockUpOne = AiGenerationLock.updateOne;
  const origQuotaUpdate = AiDailyQuota.findOneAndUpdate;

  let storedAiDocs = [];
  let lockDoc = null;
  let geminiCalls = 0;

  Package.estimatedDocumentCount = async () => 0;
  Package.findOne = () => ({ lean: async () => null });
  Destination.estimatedDocumentCount = async () => 0;
  WorldLocation.findOne = () => ({
    sort: () => ({
      lean: async () => ({
        locationId: 'geo-1850147',
        name: 'Tokyo',
        country: 'Japan',
        countryCode: 'JP',
        locationType: 'city',
      }),
    }),
  });
  AiGeneratedPackage.find = () => ({
    sort: () => ({
      lean: async () => storedAiDocs,
    }),
  });
  AiGeneratedPackage.findOne = (q) => ({
    lean: async () =>
      storedAiDocs.find((d) =>
        (q?.$or || []).some((c) => c.packageId === d.packageId || c.slug === d.slug)
      ) || null,
  });
  AiGeneratedPackage.bulkWrite = async (ops) => {
    storedAiDocs = ops.map((op) => op.updateOne.update.$set);
    return { ok: 1 };
  };
  AiGenerationLock.findById = () => ({ lean: async () => lockDoc });
  AiGenerationLock.findOneAndUpdate = async (_f, u) => {
    lockDoc = { _id: 'lock', ...u.$set };
    return lockDoc;
  };
  AiGenerationLock.updateOne = async (_f, u) => {
    if (lockDoc) lockDoc = { ...lockDoc, ...u.$set };
  };
  AiDailyQuota.findOneAndUpdate = () => ({
    lean: async () => ({ _id: '2026-12-27', count: 1 }),
  });

  try {
    const first = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Tokyo',
      country: 'Japan',
      locationType: 'city',
      generatorImpl: async () => {
        geminiCalls += 1;
        return {
          destination: 'Tokyo',
          country: 'Japan',
          packages: Array.from({ length: 6 }, (_, i) => ({
            title: `Tokyo Experience ${i + 1}`,
            shortDescription: 'Explore Tokyo shrines and modern districts.',
            days: 3 + i,
            nights: 2 + i,
            category: 'City Explorer',
            themes: ['Family'],
            locations: ['Tokyo'],
            attractions: ['Asakusa'],
            suggestedHotelCategory: 3,
            suggestedInclusions: ['Accommodation', 'Breakfast'],
            suggestedExclusions: ['Flights'],
            activities: ['City sightseeing'],
            estimatedPricePerAdult: 59999 + i * 5000,
            currency: 'INR',
            imageSearchQuery: `Tokyo attraction ${i + 1}`,
          })),
        };
      },
    });

    assert.equal(first.source, 'ai_generated');
    assert.equal(first.packages.length, 6);
    assert.equal(first.packages[0].source, 'AI_GENERATED');
    assert.equal(first.packages[0].isBookable, false);
    assert.equal(geminiCalls, 1);

    // Repeated search hits MongoDB cache (zero additional Gemini calls)
    const second = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Tokyo',
      country: 'Japan',
      locationType: 'city',
      generatorImpl: async () => {
        geminiCalls += 1;
        return { packages: [] };
      },
    });
    assert.equal(second.source, 'ai_cache');
    assert.equal(second.packages.length, 6);
    assert.equal(geminiCalls, 1);

    // Phase 2 package details lookup resolves AI package by packageId
    const { fetchDatabasePackageByIdOrSlug } = await import('../services/packageCustomizationService.js');
    const detailPkg = await fetchDatabasePackageByIdOrSlug(first.packages[0].id);
    assert.equal(detailPkg.isAiGenerated, true);
    assert.equal(detailPkg.isBookable, false);
    assert.equal(detailPkg.base_price, 59999);

    // Partial catalog (< 6 packages, e.g., Switzerland with 1 existing package) merges existing + AI without duplicates
    storedAiDocs = [];
    Package.estimatedDocumentCount = async () => 1;
    Package.find = () => ({
      sort: () => ({
        limit: () => ({
          lean: async () => [
            {
              _id: 'swiss-1',
              legacyId: 201,
              packageId: 'swiss-alpine-trails',
              title: 'Swiss Alpine Trails',
              slug: 'swiss-alpine-trails',
              region: 'international',
              country: 'Switzerland',
              destination_name: 'Switzerland',
              duration_days: 6,
              duration_nights: 5,
              base_price: 114999,
              is_active: 1,
            },
          ],
        }),
      }),
    });
    WorldLocation.findOne = () => ({
      sort: () => ({
        lean: async () => ({
          locationId: 'dest-4',
          name: 'Switzerland',
          country: 'Switzerland',
          countryCode: 'CH',
          locationType: 'country',
        }),
      }),
    });

    const swissRes = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Switzerland',
      locationId: 'dest-4',
      country: 'Switzerland',
      locationType: 'country',
      generatorImpl: async () => ({
        destination: 'Switzerland',
        country: 'Switzerland',
        packages: [
          {
            title: 'Swiss Alpine Trails', // duplicate title should be deduped
            shortDescription: 'Duplicate title test.',
            days: 6,
            nights: 5,
            category: 'Adventure Experience',
            themes: ['Adventure'],
            locations: ['Interlaken'],
            attractions: ['Jungfraujoch'],
            suggestedHotelCategory: 4,
            suggestedInclusions: ['Accommodation'],
            suggestedExclusions: ['Flights'],
            activities: ['Mountain rail'],
            estimatedPricePerAdult: 114999,
            currency: 'INR',
            imageSearchQuery: 'Interlaken Switzerland',
          },
          {
            title: 'Lucerne & Zermatt Scenic Escape',
            shortDescription: 'Lakeside Lucerne and Matterhorn views.',
            days: 5,
            nights: 4,
            category: 'City Explorer',
            themes: ['Family'],
            locations: ['Lucerne', 'Zermatt'],
            attractions: ['Chapel Bridge', 'Matterhorn'],
            suggestedHotelCategory: 4,
            suggestedInclusions: ['Accommodation', 'Breakfast'],
            suggestedExclusions: ['Flights'],
            activities: ['Lake cruise'],
            estimatedPricePerAdult: 108999,
            currency: 'INR',
            imageSearchQuery: 'Zermatt Matterhorn Switzerland',
          },
        ],
      }),
    });

    assert.equal(swissRes.source, 'merged');
    assert.equal(swissRes.packages.length, 2);
    assert.equal(swissRes.packages[0].title, 'Swiss Alpine Trails');
    assert.equal(swissRes.packages[1].source, 'AI_GENERATED');
    assert.equal(swissRes.resolvedDestination, 'Switzerland');
  } finally {
    Package.estimatedDocumentCount = origPkgCount;
    Package.findOne = origPkgFindOne;
    Destination.estimatedDocumentCount = origDestCount;
    WorldLocation.findOne = origWorldFindOne;
    AiGeneratedPackage.find = origAiFind;
    AiGeneratedPackage.findOne = origAiFindOne;
    AiGeneratedPackage.bulkWrite = origAiBulk;
    AiGenerationLock.findById = origLockFindById;
    AiGenerationLock.findOneAndUpdate = origLockUpdate;
    AiGenerationLock.updateOne = origLockUpOne;
    AiDailyQuota.findOneAndUpdate = origQuotaUpdate;
  }
});

test('Phase 4.3: Wikimedia Commons API filtering, deduplication, attribution, and dry-run image repair', async () => {
  const origCacheFindById = WikimediaImageCache.findById;
  const origCacheUpdate = WikimediaImageCache.findOneAndUpdate;
  const origAiFind = AiGeneratedPackage.find;
  const origAiBulk = AiGeneratedPackage.bulkWrite;

  WikimediaImageCache.findById = () => ({ lean: async () => null });
  WikimediaImageCache.findOneAndUpdate = async () => ({});

  const mockWikimediaFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      query: {
        pages: {
          101: {
            pageid: 101,
            title: 'File:Mount_Fuji_at_dawn.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Mount_Fuji_at_dawn.jpg',
                thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Mount_Fuji_at_dawn.jpg/1920px-Mount_Fuji_at_dawn.jpg',
                width: 3000,
                height: 2000,
                mime: 'image/jpeg',
                sha1: 'sha1_fuji_101',
                descriptionurl: 'https://commons.wikimedia.org/wiki/File:Mount_Fuji_at_dawn.jpg',
                extmetadata: {
                  Artist: { value: '<a href="https://commons.wikimedia.org">Kenji Sato</a>' },
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                  LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
                },
              },
            ],
          },
          102: {
            pageid: 102,
            title: 'File:Japan_locator_map.png',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Japan_locator_map.png',
                width: 2000,
                height: 1500,
                mime: 'image/png',
                sha1: 'sha1_map_102',
                extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
              },
            ],
          },
          103: {
            pageid: 103,
            title: 'File:Tokyo_portrait_lowres.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Tokyo_portrait_lowres.jpg',
                width: 600,
                height: 900,
                mime: 'image/jpeg',
                sha1: 'sha1_low_103',
                extmetadata: { LicenseShortName: { value: 'CC0' } },
              },
            ],
          },
          104: {
            pageid: 104,
            title: 'File:Mount_Fuji_duplicate_sha1.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/d/d4/Mount_Fuji_dup.jpg',
                width: 2400,
                height: 1600,
                mime: 'image/jpeg',
                sha1: 'sha1_fuji_101', // duplicate sha1 should be skipped
                extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
              },
            ],
          },
        },
      },
    }),
  });

  try {
    const imgs = await homeService.searchWikimediaImages('Mount Fuji Japan', {
      fetchImpl: mockWikimediaFetch,
    });
    assert.equal(imgs.length, 1);
    assert.equal(imgs[0].pageId, 101);
    assert.equal(imgs[0].photographer, 'Kenji Sato');
    assert.equal(imgs[0].license, 'CC BY-SA 4.0');
    assert.ok(imgs[0].cardUrl.includes('1280px-'));
    assert.ok(imgs[0].galleryUrl.includes('1920px-'));

    // Test dry-run repair on generic placeholder package
    let bulkCalled = false;
    AiGeneratedPackage.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            packageId: 'ai-japan-1',
            destination: 'Japan',
            country: 'Japan',
            imageSearchQuery: 'Mount Fuji Japan',
            attractions: ['Mount Fuji'],
            imageUrl: '/images/voyantra/heroes/tour-packages.webp',
            gallery: [],
          },
        ],
      }),
    });
    AiGeneratedPackage.bulkWrite = async () => {
      bulkCalled = true;
      return { ok: 1 };
    };

    const dryRes = await homeService.repairAiPackageImages({
      dryRun: true,
      fetchImpl: mockWikimediaFetch,
    });
    assert.equal(dryRes.repairedCount, 1);
    assert.equal(bulkCalled, false);
    assert.ok(dryRes.samples[0].nextUrl.includes('Mount_Fuji_at_dawn.jpg'));
  } finally {
    WikimediaImageCache.findById = origCacheFindById;
    WikimediaImageCache.findOneAndUpdate = origCacheUpdate;
    AiGeneratedPackage.find = origAiFind;
    AiGeneratedPackage.bulkWrite = origAiBulk;
  }
});

test('Phase 3 Sample Docs: ALLOW_SAMPLE_DOCUMENTS=true accepts ordinary JPG/WEBP photo without ID numbers and blocks sample docs in production', async () => {
  const prevMode = process.env.BOOKING_MODE;
  const prevSample = process.env.ALLOW_SAMPLE_DOCUMENTS;
  const origFindDraft = BookingQuote.findOne;

  // Minimal valid WEBP RIFF/WEBP header
  const webpBuf = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.from([0x24, 0x00, 0x00, 0x00]),
    Buffer.from('WEBP'),
    Buffer.alloc(32, 0x01),
  ]);

  const draftDoc = {
    draftId: 'vq_sample_doc_1',
    userId: 1,
    region: 'international',
    isTestBooking: true,
    isSample: true,
    endDate: '2027-01-03',
    currentStep: 2,
    travellers: [
      { age: 25, fullName: 'Aarav Sharma' },
      { age: 23, fullName: 'Riya Sharma' },
    ],
    documents: [],
    save: async function () {
      return this;
    },
  };
  BookingQuote.findOne = async () => draftDoc;

  try {
    process.env.BOOKING_MODE = 'test';
    process.env.ALLOW_SAMPLE_DOCUMENTS = 'true';

    const res1 = await bookingService.uploadCheckoutDocument({
      userId: '1',
      draftId: 'vq_sample_doc_1',
      travellerIndex: 0,
      docType: 'sample_document',
      side: 'front',
      file: {
        originalname: 'landscape-1.webp',
        mimetype: 'image/webp',
        size: webpBuf.length,
        buffer: webpBuf,
      },
      metadata: {},
    });

    assert.equal(res1.document.uploadStatus, 'UPLOADED');
    assert.equal(res1.document.isSampleDocument, true);
    assert.equal(res1.document.identityVerified, false);
    assert.equal(res1.allDocumentsComplete, false);

    const res2 = await bookingService.uploadCheckoutDocument({
      userId: '1',
      draftId: 'vq_sample_doc_1',
      travellerIndex: 1,
      docType: 'sample_document',
      side: 'front',
      file: {
        originalname: 'landscape-2.webp',
        mimetype: 'image/webp',
        size: webpBuf.length,
        buffer: webpBuf,
      },
      metadata: {},
    });

    assert.equal(res2.document.uploadStatus, 'UPLOADED');
    assert.equal(res2.allDocumentsComplete, true);
    assert.equal(res2.currentStep, 3);

    // Production mode must reject sample documents and never mark them complete
    process.env.BOOKING_MODE = 'production';
    process.env.ALLOW_SAMPLE_DOCUMENTS = 'false';
    draftDoc.isTestBooking = false;
    draftDoc.isSample = false;

    assert.equal(bookingService.areDraftDocumentsComplete(draftDoc), false);
    await assert.rejects(
      () =>
        bookingService.uploadCheckoutDocument({
          userId: '1',
          draftId: 'vq_sample_doc_1',
          travellerIndex: 0,
          docType: 'sample_document',
          side: 'front',
          file: {
            originalname: 'landscape-photo.webp',
            mimetype: 'image/webp',
            size: webpBuf.length,
            buffer: webpBuf,
          },
          metadata: {},
        }),
      (err) => err.statusCode === 400
    );
  } finally {
    BookingQuote.findOne = origFindDraft;
    if (prevMode === undefined) delete process.env.BOOKING_MODE;
    else process.env.BOOKING_MODE = prevMode;
    if (prevSample === undefined) delete process.env.ALLOW_SAMPLE_DOCUMENTS;
    else process.env.ALLOW_SAMPLE_DOCUMENTS = prevSample;
  }
});

test('Phase 3: verifyRazorpayPaymentAndConfirm verifies 100% full-payment HMAC signature and is idempotent', async () => {
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_SECRET = 'test_rzp_secret_123';

  const origFindDraft = BookingQuote.findOne;
  const origFindPayment = Payment.findOne;
  const origFindBookingById = Booking.findById;
  const origCreateBooking = Booking.create;
  const origCreatePayment = Payment.create;
  const origFindUser = User.findById;
  const origCounterUpdate = BookingCounter.findOneAndUpdate;

  const draftDoc = {
    _id: 'dq-1',
    draftId: 'VOY-DRAFT-1',
    userId: 'u-1',
    packageKey: 'goa-coastal-escape',
    packageTitle: 'Goa Coastal Escape',
    destination: 'Goa',
    country: 'India',
    travelDate: '2027-11-15',
    durationDays: 3,
    durationNights: 2,
    razorpayOrderId: 'order_full_100',
    status: 'payment_pending',
    travellers: [
      {
        travellerIndex: 0,
        fullName: 'Aarav Sharma',
        dateOfBirth: '1994-05-10',
        gender: 'Male',
        nationality: 'Indian',
        email: 'aarav@example.com',
        phone: '9876543210',
      },
    ],
    documents: [
      {
        travellerIndex: 0,
        docType: 'masked_aadhaar',
        sides: { front: { status: 'UPLOADED', publicId: 'voyantra/docs/1' } },
      },
    ],
    quote: {
      adults: 1,
      children: 0,
      finalTotal: 12599,
      taxesAmount: 600,
      subtotalBeforeDiscount: 11999,
    },
    save: async function () {
      return this;
    },
  };

  let createdBooking = null;
  let capturedPayment = null;
  BookingQuote.findOne = async () => draftDoc;
  Payment.findOne = () => ({ lean: async () => capturedPayment });
  Booking.findById = () => ({ lean: async () => createdBooking });
  Booking.create = async (payload) => {
    createdBooking = { _id: 'bk-1', ...payload, save: async () => createdBooking };
    return createdBooking;
  };
  BookingCounter.findOneAndUpdate = () => ({
    lean: async () => ({ _id: '2026-12/26', seq: 1 }),
  });
  Payment.create = async (payload) => {
    capturedPayment = { _id: 'pay-1', ...payload };
    return capturedPayment;
  };
  User.findById = () => ({ lean: async () => ({ _id: 'u-1', email: 'aarav@example.com', full_name: 'Aarav Sharma' }) });

  try {
    await assert.rejects(
      () =>
        bookingService.verifyRazorpayPaymentAndConfirm({
          userId: 'u-1',
          draftId: 'VOY-DRAFT-1',
          razorpayOrderId: 'order_full_100',
          razorpayPaymentId: 'pay_test_999',
          razorpaySignature: 'tampered_sig',
        }),
      (err) => err.statusCode === 400
    );

    const validSig = crypto
      .createHmac('sha256', 'test_rzp_secret_123')
      .update('order_full_100|pay_test_999')
      .digest('hex');

    const first = await bookingService.verifyRazorpayPaymentAndConfirm({
      userId: 'u-1',
      draftId: 'VOY-DRAFT-1',
      razorpayOrderId: 'order_full_100',
      razorpayPaymentId: 'pay_test_999',
      razorpaySignature: validSig,
    });
    assert.equal(first.status, 'CONFIRMED');
    assert.match(first.bookingCode, /^VOY-\d{4}-\d{2}\/\d{2}-\d{3,}$/);

    const second = await bookingService.verifyRazorpayPaymentAndConfirm({
      userId: 'u-1',
      draftId: 'VOY-DRAFT-1',
      razorpayOrderId: 'order_full_100',
      razorpayPaymentId: 'pay_test_999',
      razorpaySignature: validSig,
    });
    assert.equal(second.bookingCode, first.bookingCode);
  } finally {
    BookingQuote.findOne = origFindDraft;
    Payment.findOne = origFindPayment;
    Booking.findById = origFindBookingById;
    Booking.create = origCreateBooking;
    Payment.create = origCreatePayment;
    User.findById = origFindUser;
    BookingCounter.findOneAndUpdate = origCounterUpdate;
    if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSecret;
  }
});

test('Phase 3: generateBookingVoucherPdf builds valid receipt and itinerary PDFs without PII docs', async () => {
  const origFindOne = Booking.findOne;
  Booking.findOne = () => ({
    lean: async () => ({
      _id: 'bk-pdf-1',
      userId: 'u-1',
      bookingCode: 'VOY-PDF-101',
      packageTitleSnapshot: 'Goa Coastal Escape',
      destinationSnapshot: 'Goa',
      startDate: new Date('2027-11-15'),
      endDate: new Date('2027-11-17'),
      durationDays: 3,
      durationNights: 2,
      adultsCount: 2,
      childrenCount: 0,
      totalAmount: 25198,
      currency: 'INR',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      travellers: [{ fullName: 'Aarav Sharma', gender: 'Male', nationality: 'Indian' }],
      documents: [{ docNumber: 'SENSITIVE-AADHAAR-9999' }],
      customization: { selectedVehicleId: 'ac-sedan' },
    }),
  });

  try {
    const receiptRes = await bookingService.generateBookingVoucherPdf({
      userId: 'u-1',
      bookingIdOrCode: 'VOY-PDF-101',
      type: 'receipt',
    });
    assert.ok(Buffer.isBuffer(receiptRes.buffer));
    assert.equal(receiptRes.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

    const itineraryRes = await bookingService.generateBookingVoucherPdf({
      userId: 'u-1',
      bookingIdOrCode: 'VOY-PDF-101',
      type: 'itinerary',
    });
    assert.ok(Buffer.isBuffer(itineraryRes.buffer));
    assert.equal(itineraryRes.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
  } finally {
    Booking.findOne = origFindOne;
  }
});

test('Phase 3: Preview test checkout respects BOOKING_MODE=test & ALLOW_PREVIEW_TEST_CHECKOUT=true and generates customized itinerary PDF', async () => {
  const prevMode = process.env.BOOKING_MODE;
  const prevAllow = process.env.ALLOW_PREVIEW_TEST_CHECKOUT;
  const prevKey = process.env.RAZORPAY_KEY_ID;

  const origCreateDraft = BookingQuote.create;
  let capturedDraft = null;
  BookingQuote.create = async (payload) => {
    capturedDraft = payload;
    return payload;
  };

  try {
    process.env.BOOKING_MODE = 'test';
    process.env.ALLOW_PREVIEW_TEST_CHECKOUT = 'true';
    process.env.RAZORPAY_KEY_ID = 'rzp_test_sample123';

    const cfg = getBookingCheckoutConfig();
    assert.equal(cfg.bookingMode, 'test');
    assert.equal(cfg.allowPreviewTestCheckout, true);
    assert.equal(cfg.isLiveRazorpayKey, false);

    const draft = await createBookingDraft({
      userId: 'u-test-1',
      packageKey: 'singapore-13',
      packageTitle: 'Singapore City & Sentosa Escape',
      destination: 'Singapore',
      country: 'Singapore',
      region: 'international',
      travelDate: '2027-11-15',
      durationDays: 5,
      durationNights: 4,
      isSample: true,
      customization: { selectedVehicleId: 'ac-sedan' },
      quote: { adults: 2, children: 0, finalTotal: 84999 },
    });

    assert.equal(draft.isSample, true);
    assert.equal(draft.isTestBooking, true);
    assert.equal(draft.bookingMode, 'test');
    assert.equal(capturedDraft.isTestBooking, true);

    // Block preview test checkout if a live Razorpay key is present
    process.env.RAZORPAY_KEY_ID = 'rzp_live_forbidden';
    await assert.rejects(
      () =>
        createBookingDraft({
          userId: 'u-test-1',
          packageKey: 'singapore-13',
          packageTitle: 'Singapore City & Sentosa Escape',
          destination: 'Singapore',
          travelDate: '2027-11-15',
          isSample: true,
          quote: { adults: 2, children: 0, finalTotal: 84999 },
        }),
      (err) => err.statusCode === 400
    );

    const pdfRes = await bookingService.generateCustomizedPackageItineraryPdf({
      packageId: 'singapore-13',
      packageTitle: 'Singapore City & Sentosa Escape',
      destination: 'Singapore',
      country: 'Singapore',
      travelDate: '15 Nov 2027',
      adults: 2,
      children: 0,
      itineraryDays: [{ dayNumber: 1, title: 'Arrival & Marina Bay Sands' }],
      pricing: { finalTotal: 84999, perPersonEstimate: 42500 },
      isSample: true,
    });
    assert.ok(Buffer.isBuffer(pdfRes.buffer));
    assert.equal(pdfRes.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.equal(pdfRes.filename, 'singapore-13-customized-itinerary.pdf');
  } finally {
    BookingQuote.create = origCreateDraft;
    if (prevMode === undefined) delete process.env.BOOKING_MODE;
    else process.env.BOOKING_MODE = prevMode;
    if (prevAllow === undefined) delete process.env.ALLOW_PREVIEW_TEST_CHECKOUT;
    else process.env.ALLOW_PREVIEW_TEST_CHECKOUT = prevAllow;
    if (prevKey === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKey;
  }
});

test('Phase 3 Fix 2: Numeric ID, numeric-string legacy ID, and ObjectId pass BookingQuote validation & ownership isolation', async () => {
  assert.equal(isValidUserId(1), true);
  assert.equal(isValidUserId('1'), true);
  assert.equal(isValidUserId(new mongoose.Types.ObjectId()), true);
  assert.equal(isValidUserId('not-a-valid-id'), false);
  assert.equal(isValidUserId(-5), false);
  assert.equal(isValidUserId('0'), false);

  assert.equal(normalizeCanonicalUserId('1'), 1);
  assert.equal(normalizeCanonicalUserId(42), 42);
  const oid = new mongoose.Types.ObjectId();
  assert.ok(normalizeCanonicalUserId(String(oid)) instanceof mongoose.Types.ObjectId);

  assert.deepEqual(buildUserIdQueryFilter('1'), { $in: [1, '1'] });

  // Validate real Mongoose BookingQuote document validation with numeric, numeric-string, and ObjectId userId
  for (const uid of [1, '1', oid]) {
    const doc = new BookingQuote({
      draftId: `vq_test_${String(uid)}`,
      userId: normalizeCanonicalUserId(uid),
      packageKey: 'dubai-01',
      packageTitle: 'Dubai Highlights Express',
      destination: 'Dubai',
      travelDate: '2026-12-31',
      endDate: '2027-01-03',
      totalAmount: 102898,
      expiresAt: new Date(Date.now() + 3600000),
    });
    const err = doc.validateSync();
    assert.equal(err, undefined);
  }

  // Invalid userId still fails Mongoose validation
  const badDoc = new BookingQuote({
    draftId: 'vq_bad',
    userId: 'invalid-user-id',
    packageKey: 'dubai-01',
    packageTitle: 'Dubai Highlights Express',
    destination: 'Dubai',
    travelDate: '2026-12-31',
    endDate: '2027-01-03',
    totalAmount: 102898,
    expiresAt: new Date(Date.now() + 3600000),
  });
  const badErr = badDoc.validateSync();
  assert.ok(badErr?.errors?.userId);
});

test('Phase 3 Fix 3-5: saveCheckoutTravellers accepts canonical dateOfBirth, calculates 5% GST, and computes calendar-day endDate', async () => {
  // End date: 31 Dec 2026 + (4 - 1) days = 3 Jan 2027; leap year 28 Feb 2028 + 3 = 2 Mar 2028
  assert.equal(addDaysToLocalDate('2026-12-31', 3), '2027-01-03');
  assert.equal(addDaysToLocalDate('2028-02-28', 3), '2028-03-02');

  // GST: 97998 * 5% = 4900, total = 102898
  const q = calculateServerPackageQuote({
    basePricePerPerson: 48999,
    adults: 2,
    children: 0,
    durationNights: 3,
  });
  assert.equal(q.basePackageCost, 97998);
  assert.equal(q.taxesAmount, 4900);
  assert.equal(q.finalTotal, 102898);

  const origFindDraft = BookingQuote.findOne;
  const draftDoc = {
    draftId: 'vq_dob_test',
    userId: 1,
    travelDate: '2026-12-31',
    region: 'international',
    adults: 2,
    children: 0,
    currentStep: 1,
    travellers: [],
    save: async function () {
      return this;
    },
  };
  BookingQuote.findOne = async () => draftDoc;

  try {
    const res = await bookingService.saveCheckoutTravellers({
      userId: '1',
      draftId: 'vq_dob_test',
      travellers: [
        {
          fullName: 'Aarav Sharma',
          dateOfBirth: '2007-08-07',
          gender: 'Male',
          nationality: 'Indian',
          email: 'aarav@example.com',
          phone: '9876543210',
          category: 'adult',
        },
        {
          fullName: 'Riya Sharma',
          dateOfBirth: '2005-03-14',
          gender: 'Female',
          nationality: 'Indian',
          category: 'adult',
        },
      ],
    });
    assert.equal(res.currentStep, 2);
    assert.equal(res.travellers[0].age, 19);
    assert.equal(res.travellers[0].dateOfBirth, '2007-08-07');
    assert.equal(res.travellers[1].age, 21);
  } finally {
    BookingQuote.findOne = origFindDraft;
  }
});

test('Phase 3 Booking Reference: Asia/Kolkata midnight reset, concurrent increments, >999 sequence, and safe PDF filenames', async () => {
  // 18:29:59 UTC is 23:59:59 IST (Dec 26); 18:30:00 UTC is 00:00:00 IST (Dec 27)
  assert.equal(bookingService.getKolkataDateKey(new Date('2026-12-26T18:29:59Z')), '2026-12/26');
  assert.equal(bookingService.getKolkataDateKey(new Date('2026-12-26T18:30:00Z')), '2026-12/27');

  assert.equal(
    bookingService.toSafePdfFilename('VOY-2026-12/26-001', 'receipt'),
    'VOY-2026-12-26-001-Receipt.pdf'
  );
  assert.equal(
    bookingService.toSafePdfFilename('VOY-2026-12/26-001', 'itinerary'),
    'VOY-2026-12-26-001-Itinerary.pdf'
  );

  const origUpdate = BookingCounter.findOneAndUpdate;
  const seqByDay = new Map();
  BookingCounter.findOneAndUpdate = (filter) => ({
    lean: async () => {
      const next = (seqByDay.get(filter._id) || 0) + 1;
      seqByDay.set(filter._id, next);
      return { _id: filter._id, seq: next };
    },
  });

  try {
    const dt = new Date('2026-12-26T10:00:00Z');
    const [r1, r2, r3] = await Promise.all([
      bookingService.generateDailyBookingReference(dt),
      bookingService.generateDailyBookingReference(dt),
      bookingService.generateDailyBookingReference(dt),
    ]);
    assert.deepEqual([r1, r2, r3].sort(), [
      'VOY-2026-12/26-001',
      'VOY-2026-12/26-002',
      'VOY-2026-12/26-003',
    ]);

    // Sequences beyond 999 must not be truncated
    seqByDay.set('2026-12/26', 999);
    const r1000 = await bookingService.generateDailyBookingReference(dt);
    assert.equal(r1000, 'VOY-2026-12/26-1000');

    // Midnight rollover resets to 001 on new IST day
    const nextDay = await bookingService.generateDailyBookingReference(new Date('2026-12-26T18:30:00Z'));
    assert.equal(nextDay, 'VOY-2026-12/27-001');
  } finally {
    BookingCounter.findOneAndUpdate = origUpdate;
  }
});

test('Phase 4.1: Worldwide destination suggestions rank exact/package/prefix/population, handle accents & duplicate cities, and cap at 10', async () => {
  assert.equal(homeService.normalizeLocationText('Île-de-France'), 'ile-de-france');
  assert.equal(homeService.normalizeLocationText('Zürich'), 'zurich');

  const origDestCount = Destination.estimatedDocumentCount;
  const origDestFind = Destination.find;
  const origWorldCount = WorldLocation.estimatedDocumentCount;
  const origWorldFind = WorldLocation.find;

  Destination.estimatedDocumentCount = async () => 1;
  Destination.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [],
      }),
    }),
  });

  WorldLocation.estimatedDocumentCount = async () => 3;
  WorldLocation.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [
          {
            geonameId: 1850147,
            locationId: 'geo-1850147',
            name: 'Tokyo',
            normalizedName: 'tokyo',
            alternateNames: ['tokyo', 'tokio'],
            country: 'Japan',
            countryCode: 'JP',
            state: 'Tokyo',
            latitude: 35.6895,
            longitude: 139.6917,
            population: 8336599,
            locationType: 'city',
          },
          {
            geonameId: 2988507,
            locationId: 'geo-2988507',
            name: 'Paris',
            normalizedName: 'paris',
            alternateNames: ['paris'],
            country: 'France',
            countryCode: 'FR',
            state: 'Île-de-France',
            latitude: 48.8534,
            longitude: 2.3488,
            population: 2138551,
            locationType: 'city',
          },
          {
            geonameId: 4717560,
            locationId: 'geo-4717560',
            name: 'Paris',
            normalizedName: 'paris',
            alternateNames: ['paris'],
            country: 'United States',
            countryCode: 'US',
            state: 'Texas',
            latitude: 33.6609,
            longitude: -95.5555,
            population: 25171,
            locationType: 'city',
          },
        ],
      }),
    }),
  });

  try {
    const tokyoResults = await homeService.getDestinationSuggestions('Tokyo');
    assert.ok(tokyoResults.length <= 10);
    assert.equal(tokyoResults[0].name, 'Tokyo');
    assert.equal(tokyoResults[0].countryCode, 'JP');
    assert.equal(tokyoResults[0].locationType, 'city');

    // Duplicate city names in different countries/states remain distinguishable
    const parisResults = await homeService.getDestinationSuggestions('Paris');
    const parisMatches = parisResults.filter((r) => r.name === 'Paris');
    assert.equal(parisMatches.length, 2);
    assert.notEqual(parisMatches[0].displayName, parisMatches[1].displayName);
  } finally {
    Destination.estimatedDocumentCount = origDestCount;
    Destination.find = origDestFind;
    WorldLocation.estimatedDocumentCount = origWorldCount;
    WorldLocation.find = origWorldFind;
  }
});

test('Phase 4.2: Automatic AI package generation, caching, lock deduplication, rate limit, and Phase 2 lookup (mocked Gemini)', async () => {
  const { createRequire } = await import('module');
  const req = createRequire(import.meta.url);
  const voyantraAi = req('../voyantra-ai/index.cjs');

  // 1. Validate mocked Gemini HTTP 200 & 429 handling
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'mock_gemini_key';

  try {
    const mockFetch200 = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    destination: 'Tokyo',
                    country: 'Japan',
                    packages: [
                      {
                        title: 'Tokyo City Explorer',
                        shortDescription: 'Explore Tokyo shrines and modern districts.',
                        days: 5,
                        nights: 4,
                        category: 'City Explorer',
                        themes: ['Family', 'Culture'],
                        locations: ['Tokyo'],
                        attractions: ['Asakusa', 'Shibuya'],
                        suggestedHotelCategory: 3,
                        suggestedInclusions: ['Accommodation', 'Breakfast'],
                        suggestedExclusions: ['Flights'],
                        activities: ['City sightseeing'],
                        estimatedPricePerAdult: 69999,
                        currency: 'INR',
                        imageSearchQuery: 'Tokyo skyline Japan',
                      },
                      {
                        title: 'Tokyo Honeymoon Special',
                        shortDescription: 'Romantic Tokyo & Hakone getaway.',
                        days: 7,
                        nights: 6,
                        category: 'Honeymoon Special',
                        themes: ['Honeymoon'],
                        locations: ['Tokyo'],
                        attractions: ['Tokyo Tower', 'Odaiba'],
                        suggestedHotelCategory: 4,
                        suggestedInclusions: ['Accommodation', 'Breakfast'],
                        suggestedExclusions: ['Flights'],
                        activities: ['Bay cruise'],
                        estimatedPricePerAdult: 94999,
                        currency: 'INR',
                        imageSearchQuery: 'Tokyo evening skyline',
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    const genRes = await voyantraAi.generateDestinationPackages(
      { destination: 'Tokyo', country: 'Japan', locationType: 'city', count: 12 },
      { fetchImpl: mockFetch200 }
    );
    assert.equal(genRes.packages.length, 2);
    assert.equal(genRes.packages[0].nights, genRes.packages[0].days - 1);

    await assert.rejects(
      () =>
        voyantraAi.generateDestinationPackages(
          { destination: 'Tokyo', country: 'Japan' },
          { fetchImpl: async () => ({ ok: false, status: 429 }), maxRetries: 1 }
        ),
      /gemini_rate_limited/
    );
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }

  // 2. Orchestration: catalog check -> world_locations resolve -> lock -> cache -> Phase 2 lookup
  const origPkgCount = Package.estimatedDocumentCount;
  const origPkgFindOne = Package.findOne;
  const origDestCount = Destination.estimatedDocumentCount;
  const origWorldFindOne = WorldLocation.findOne;
  const origAiFind = AiGeneratedPackage.find;
  const origAiFindOne = AiGeneratedPackage.findOne;
  const origAiBulk = AiGeneratedPackage.bulkWrite;
  const origLockFindById = AiGenerationLock.findById;
  const origLockUpdate = AiGenerationLock.findOneAndUpdate;
  const origLockUpOne = AiGenerationLock.updateOne;
  const origQuotaUpdate = AiDailyQuota.findOneAndUpdate;

  let storedAiDocs = [];
  let lockDoc = null;
  let geminiCalls = 0;

  Package.estimatedDocumentCount = async () => 0;
  Package.findOne = () => ({ lean: async () => null });
  Destination.estimatedDocumentCount = async () => 0;
  WorldLocation.findOne = () => ({
    sort: () => ({
      lean: async () => ({
        locationId: 'geo-1850147',
        name: 'Tokyo',
        country: 'Japan',
        countryCode: 'JP',
        locationType: 'city',
      }),
    }),
  });
  AiGeneratedPackage.find = () => ({
    sort: () => ({
      lean: async () => storedAiDocs,
    }),
  });
  AiGeneratedPackage.findOne = (q) => ({
    lean: async () =>
      storedAiDocs.find((d) =>
        (q?.$or || []).some((c) => c.packageId === d.packageId || c.slug === d.slug)
      ) || null,
  });
  AiGeneratedPackage.bulkWrite = async (ops) => {
    storedAiDocs = ops.map((op) => op.updateOne.update.$set);
    return { ok: 1 };
  };
  AiGenerationLock.findById = () => ({ lean: async () => lockDoc });
  AiGenerationLock.findOneAndUpdate = async (_f, u) => {
    lockDoc = { _id: 'lock', ...u.$set };
    return lockDoc;
  };
  AiGenerationLock.updateOne = async (_f, u) => {
    if (lockDoc) lockDoc = { ...lockDoc, ...u.$set };
  };
  AiDailyQuota.findOneAndUpdate = () => ({
    lean: async () => ({ _id: '2026-12-27', count: 1 }),
  });

  try {
    const first = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Tokyo',
      country: 'Japan',
      locationType: 'city',
      generatorImpl: async () => {
        geminiCalls += 1;
        return {
          destination: 'Tokyo',
          country: 'Japan',
          packages: Array.from({ length: 6 }, (_, i) => ({
            title: `Tokyo Experience ${i + 1}`,
            shortDescription: 'Explore Tokyo shrines and modern districts.',
            days: 3 + i,
            nights: 2 + i,
            category: 'City Explorer',
            themes: ['Family'],
            locations: ['Tokyo'],
            attractions: ['Asakusa'],
            suggestedHotelCategory: 3,
            suggestedInclusions: ['Accommodation', 'Breakfast'],
            suggestedExclusions: ['Flights'],
            activities: ['City sightseeing'],
            estimatedPricePerAdult: 59999 + i * 5000,
            currency: 'INR',
            imageSearchQuery: `Tokyo attraction ${i + 1}`,
          })),
        };
      },
    });

    assert.equal(first.source, 'ai_generated');
    assert.equal(first.packages.length, 6);
    assert.equal(first.packages[0].source, 'AI_GENERATED');
    assert.equal(first.packages[0].isBookable, false);
    assert.equal(geminiCalls, 1);

    // Repeated search hits MongoDB cache (zero additional Gemini calls)
    const second = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Tokyo',
      country: 'Japan',
      locationType: 'city',
      generatorImpl: async () => {
        geminiCalls += 1;
        return { packages: [] };
      },
    });
    assert.equal(second.source, 'ai_cache');
    assert.equal(second.packages.length, 6);
    assert.equal(geminiCalls, 1);

    // Phase 2 package details lookup resolves AI package by packageId
    const { fetchDatabasePackageByIdOrSlug } = await import('../services/packageCustomizationService.js');
    const detailPkg = await fetchDatabasePackageByIdOrSlug(first.packages[0].id);
    assert.equal(detailPkg.isAiGenerated, true);
    assert.equal(detailPkg.isBookable, false);
    assert.equal(detailPkg.base_price, 59999);

    // Partial catalog (< 6 packages, e.g., Switzerland with 1 existing package) merges existing + AI without duplicates
    storedAiDocs = [];
    Package.estimatedDocumentCount = async () => 1;
    Package.find = () => ({
      sort: () => ({
        limit: () => ({
          lean: async () => [
            {
              _id: 'swiss-1',
              legacyId: 201,
              packageId: 'swiss-alpine-trails',
              title: 'Swiss Alpine Trails',
              slug: 'swiss-alpine-trails',
              region: 'international',
              country: 'Switzerland',
              destination_name: 'Switzerland',
              duration_days: 6,
              duration_nights: 5,
              base_price: 114999,
              is_active: 1,
            },
          ],
        }),
      }),
    });
    WorldLocation.findOne = () => ({
      sort: () => ({
        lean: async () => ({
          locationId: 'dest-4',
          name: 'Switzerland',
          country: 'Switzerland',
          countryCode: 'CH',
          locationType: 'country',
        }),
      }),
    });

    const swissRes = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Switzerland',
      locationId: 'dest-4',
      country: 'Switzerland',
      locationType: 'country',
      generatorImpl: async () => ({
        destination: 'Switzerland',
        country: 'Switzerland',
        packages: [
          {
            title: 'Swiss Alpine Trails', // duplicate title should be deduped
            shortDescription: 'Duplicate title test.',
            days: 6,
            nights: 5,
            category: 'Adventure Experience',
            themes: ['Adventure'],
            locations: ['Interlaken'],
            attractions: ['Jungfraujoch'],
            suggestedHotelCategory: 4,
            suggestedInclusions: ['Accommodation'],
            suggestedExclusions: ['Flights'],
            activities: ['Mountain rail'],
            estimatedPricePerAdult: 114999,
            currency: 'INR',
            imageSearchQuery: 'Interlaken Switzerland',
          },
          {
            title: 'Lucerne & Zermatt Scenic Escape',
            shortDescription: 'Lakeside Lucerne and Matterhorn views.',
            days: 5,
            nights: 4,
            category: 'City Explorer',
            themes: ['Family'],
            locations: ['Lucerne', 'Zermatt'],
            attractions: ['Chapel Bridge', 'Matterhorn'],
            suggestedHotelCategory: 4,
            suggestedInclusions: ['Accommodation', 'Breakfast'],
            suggestedExclusions: ['Flights'],
            activities: ['Lake cruise'],
            estimatedPricePerAdult: 108999,
            currency: 'INR',
            imageSearchQuery: 'Zermatt Matterhorn Switzerland',
          },
        ],
      }),
    });

    assert.equal(swissRes.source, 'merged');
    assert.equal(swissRes.packages.length, 2);
    assert.equal(swissRes.packages[0].title, 'Swiss Alpine Trails');
    assert.equal(swissRes.packages[1].source, 'AI_GENERATED');
    assert.equal(swissRes.resolvedDestination, 'Switzerland');
  } finally {
    Package.estimatedDocumentCount = origPkgCount;
    Package.findOne = origPkgFindOne;
    Destination.estimatedDocumentCount = origDestCount;
    WorldLocation.findOne = origWorldFindOne;
    AiGeneratedPackage.find = origAiFind;
    AiGeneratedPackage.findOne = origAiFindOne;
    AiGeneratedPackage.bulkWrite = origAiBulk;
    AiGenerationLock.findById = origLockFindById;
    AiGenerationLock.findOneAndUpdate = origLockUpdate;
    AiGenerationLock.updateOne = origLockUpOne;
    AiDailyQuota.findOneAndUpdate = origQuotaUpdate;
  }
});

test('Phase 4.3: Wikimedia Commons API filtering, deduplication, attribution, and dry-run image repair', async () => {
  const origCacheFindById = WikimediaImageCache.findById;
  const origCacheUpdate = WikimediaImageCache.findOneAndUpdate;
  const origAiFind = AiGeneratedPackage.find;
  const origAiBulk = AiGeneratedPackage.bulkWrite;

  WikimediaImageCache.findById = () => ({ lean: async () => null });
  WikimediaImageCache.findOneAndUpdate = async () => ({});

  const mockWikimediaFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      query: {
        pages: {
          101: {
            pageid: 101,
            title: 'File:Mount_Fuji_at_dawn.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Mount_Fuji_at_dawn.jpg',
                thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Mount_Fuji_at_dawn.jpg/1920px-Mount_Fuji_at_dawn.jpg',
                width: 3000,
                height: 2000,
                mime: 'image/jpeg',
                sha1: 'sha1_fuji_101',
                descriptionurl: 'https://commons.wikimedia.org/wiki/File:Mount_Fuji_at_dawn.jpg',
                extmetadata: {
                  Artist: { value: '<a href="https://commons.wikimedia.org">Kenji Sato</a>' },
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                  LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
                },
              },
            ],
          },
          102: {
            pageid: 102,
            title: 'File:Japan_locator_map.png',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Japan_locator_map.png',
                width: 2000,
                height: 1500,
                mime: 'image/png',
                sha1: 'sha1_map_102',
                extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
              },
            ],
          },
          103: {
            pageid: 103,
            title: 'File:Tokyo_portrait_lowres.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Tokyo_portrait_lowres.jpg',
                width: 600,
                height: 900,
                mime: 'image/jpeg',
                sha1: 'sha1_low_103',
                extmetadata: { LicenseShortName: { value: 'CC0' } },
              },
            ],
          },
          104: {
            pageid: 104,
            title: 'File:Mount_Fuji_duplicate_sha1.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/d/d4/Mount_Fuji_dup.jpg',
                width: 2400,
                height: 1600,
                mime: 'image/jpeg',
                sha1: 'sha1_fuji_101', // duplicate sha1 should be skipped
                extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
              },
            ],
          },
        },
      },
    }),
  });

  try {
    const imgs = await homeService.searchWikimediaImages('Mount Fuji Japan', {
      fetchImpl: mockWikimediaFetch,
    });
    assert.equal(imgs.length, 1);
    assert.equal(imgs[0].pageId, 101);
    assert.equal(imgs[0].photographer, 'Kenji Sato');
    assert.equal(imgs[0].license, 'CC BY-SA 4.0');
    assert.ok(imgs[0].cardUrl.includes('1280px-'));
    assert.ok(imgs[0].galleryUrl.includes('1920px-'));

    // Test dry-run repair on generic placeholder package
    let bulkCalled = false;
    AiGeneratedPackage.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            packageId: 'ai-japan-1',
            destination: 'Japan',
            country: 'Japan',
            imageSearchQuery: 'Mount Fuji Japan',
            attractions: ['Mount Fuji'],
            imageUrl: '/images/voyantra/heroes/tour-packages.webp',
            gallery: [],
          },
        ],
      }),
    });
    AiGeneratedPackage.bulkWrite = async () => {
      bulkCalled = true;
      return { ok: 1 };
    };

    const dryRes = await homeService.repairAiPackageImages({
      dryRun: true,
      fetchImpl: mockWikimediaFetch,
    });
    assert.equal(dryRes.repairedCount, 1);
    assert.equal(bulkCalled, false);
    assert.ok(dryRes.samples[0].nextUrl.includes('Mount_Fuji_at_dawn.jpg'));
  } finally {
    WikimediaImageCache.findById = origCacheFindById;
    WikimediaImageCache.findOneAndUpdate = origCacheUpdate;
    AiGeneratedPackage.find = origAiFind;
    AiGeneratedPackage.bulkWrite = origAiBulk;
  }
});

test('Phase 3 Sample Docs: ALLOW_SAMPLE_DOCUMENTS=true accepts ordinary JPG/WEBP photo without ID numbers and blocks sample docs in production', async () => {
  const prevMode = process.env.BOOKING_MODE;
  const prevSample = process.env.ALLOW_SAMPLE_DOCUMENTS;
  const origFindDraft = BookingQuote.findOne;

  // Minimal valid WEBP RIFF/WEBP header
  const webpBuf = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.from([0x24, 0x00, 0x00, 0x00]),
    Buffer.from('WEBP'),
    Buffer.alloc(32, 0x01),
  ]);

  const draftDoc = {
    draftId: 'vq_sample_doc_1',
    userId: 1,
    region: 'international',
    isTestBooking: true,
    isSample: true,
    endDate: '2027-01-03',
    currentStep: 2,
    travellers: [
      { age: 25, fullName: 'Aarav Sharma' },
      { age: 23, fullName: 'Riya Sharma' },
    ],
    documents: [],
    save: async function () {
      return this;
    },
  };
  BookingQuote.findOne = async () => draftDoc;

  try {
    process.env.BOOKING_MODE = 'test';
    process.env.ALLOW_SAMPLE_DOCUMENTS = 'true';

    const res1 = await bookingService.uploadCheckoutDocument({
      userId: '1',
      draftId: 'vq_sample_doc_1',
      travellerIndex: 0,
      docType: 'sample_document',
      side: 'front',
      file: {
        originalname: 'landscape-1.webp',
        mimetype: 'image/webp',
        size: webpBuf.length,
        buffer: webpBuf,
      },
      metadata: {},
    });

    assert.equal(res1.document.uploadStatus, 'UPLOADED');
    assert.equal(res1.document.isSampleDocument, true);
    assert.equal(res1.document.identityVerified, false);
    assert.equal(res1.allDocumentsComplete, false);

    const res2 = await bookingService.uploadCheckoutDocument({
      userId: '1',
      draftId: 'vq_sample_doc_1',
      travellerIndex: 1,
      docType: 'sample_document',
      side: 'front',
      file: {
        originalname: 'landscape-2.webp',
        mimetype: 'image/webp',
        size: webpBuf.length,
        buffer: webpBuf,
      },
      metadata: {},
    });

    assert.equal(res2.document.uploadStatus, 'UPLOADED');
    assert.equal(res2.allDocumentsComplete, true);
    assert.equal(res2.currentStep, 3);

    // Production mode must reject sample documents and never mark them complete
    process.env.BOOKING_MODE = 'production';
    process.env.ALLOW_SAMPLE_DOCUMENTS = 'false';
    draftDoc.isTestBooking = false;
    draftDoc.isSample = false;

    assert.equal(bookingService.areDraftDocumentsComplete(draftDoc), false);
    await assert.rejects(
      () =>
        bookingService.uploadCheckoutDocument({
          userId: '1',
          draftId: 'vq_sample_doc_1',
          travellerIndex: 0,
          docType: 'sample_document',
          side: 'front',
          file: {
            originalname: 'landscape-photo.webp',
            mimetype: 'image/webp',
            size: webpBuf.length,
            buffer: webpBuf,
          },
          metadata: {},
        }),
      (err) => err.statusCode === 400
    );
  } finally {
    BookingQuote.findOne = origFindDraft;
    if (prevMode === undefined) delete process.env.BOOKING_MODE;
    else process.env.BOOKING_MODE = prevMode;
    if (prevSample === undefined) delete process.env.ALLOW_SAMPLE_DOCUMENTS;
    else process.env.ALLOW_SAMPLE_DOCUMENTS = prevSample;
  }
});

test('Phase 3: adminAssignGuide schedules 2-day email and rejects overlapping guide date conflicts', async () => {
  const origFindOne = Booking.findOne;

  const futureStart = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const futureEnd = new Date(futureStart.getTime() + 3 * 24 * 60 * 60 * 1000);

  const bookingDoc = {
    _id: 'bk-g1',
    userId: 'u-1',
    bookingCode: 'VOY-G-101',
    packageTitleSnapshot: 'Goa Coastal Escape',
    destinationSnapshot: 'Goa',
    startDate: futureStart,
    endDate: futureEnd,
    status: 'CONFIRMED',
    travellers: [{ email: 'traveller@example.com', fullName: 'Aarav Sharma' }],
    guideAssignment: {},
    save: async function () {
      return this;
    },
  };

  let conflictDoc = null;
  Booking.findOne = (query) => {
    if (query && query['guideAssignment.guideName']) {
      return { lean: async () => conflictDoc };
    }
    return bookingDoc;
  };

  try {
    const assigned = await bookingService.adminAssignGuide({
      adminUserId: 'admin-1',
      bookingIdOrCode: 'VOY-G-101',
      guideName: 'Rohan Naik',
      guidePhone: '9822012345',
      pickupLocation: 'Goa Airport (GOI)',
      pickupTime: '10:00 AM',
      vehicleInfo: 'Innova Crysta',
    });
    assert.equal(assigned.sentImmediately, false);
    assert.equal(assigned.guideStatus, 'NOTIFICATION_SCHEDULED');
    assert.equal(bookingDoc.guideAssignment.guideName, 'Rohan Naik');
    assert.ok(assigned.scheduledNotifyAt);

    conflictDoc = { bookingCode: 'VOY-OTHER-202' };

    await assert.rejects(
      () =>
        bookingService.adminAssignGuide({
          adminUserId: 'admin-1',
          bookingIdOrCode: 'VOY-G-101',
          guideName: 'Rohan Naik',
          guidePhone: '9822012345',
          pickupLocation: 'Goa Airport (GOI)',
        }),
      (err) => err.statusCode === 409
    );
  } finally {
    Booking.findOne = origFindOne;
  }
});

test('Phase 3: Preview test checkout respects BOOKING_MODE=test & ALLOW_PREVIEW_TEST_CHECKOUT=true and generates customized itinerary PDF', async () => {
  const prevMode = process.env.BOOKING_MODE;
  const prevAllow = process.env.ALLOW_PREVIEW_TEST_CHECKOUT;
  const prevKey = process.env.RAZORPAY_KEY_ID;

  const origCreateDraft = BookingQuote.create;
  let capturedDraft = null;
  BookingQuote.create = async (payload) => {
    capturedDraft = payload;
    return payload;
  };

  try {
    process.env.BOOKING_MODE = 'test';
    process.env.ALLOW_PREVIEW_TEST_CHECKOUT = 'true';
    process.env.RAZORPAY_KEY_ID = 'rzp_test_sample123';

    const cfg = getBookingCheckoutConfig();
    assert.equal(cfg.bookingMode, 'test');
    assert.equal(cfg.allowPreviewTestCheckout, true);
    assert.equal(cfg.isLiveRazorpayKey, false);

    const draft = await createBookingDraft({
      userId: 'u-test-1',
      packageKey: 'singapore-13',
      packageTitle: 'Singapore City & Sentosa Escape',
      destination: 'Singapore',
      country: 'Singapore',
      region: 'international',
      travelDate: '2027-11-15',
      durationDays: 5,
      durationNights: 4,
      isSample: true,
      customization: { selectedVehicleId: 'ac-sedan' },
      quote: { adults: 2, children: 0, finalTotal: 84999 },
    });

    assert.equal(draft.isSample, true);
    assert.equal(draft.isTestBooking, true);
    assert.equal(draft.bookingMode, 'test');
    assert.equal(capturedDraft.isTestBooking, true);

    // Block preview test checkout if a live Razorpay key is present
    process.env.RAZORPAY_KEY_ID = 'rzp_live_forbidden';
    await assert.rejects(
      () =>
        createBookingDraft({
          userId: 'u-test-1',
          packageKey: 'singapore-13',
          packageTitle: 'Singapore City & Sentosa Escape',
          destination: 'Singapore',
          travelDate: '2027-11-15',
          isSample: true,
          quote: { adults: 2, children: 0, finalTotal: 84999 },
        }),
      (err) => err.statusCode === 400
    );

    const pdfRes = await bookingService.generateCustomizedPackageItineraryPdf({
      packageId: 'singapore-13',
      packageTitle: 'Singapore City & Sentosa Escape',
      destination: 'Singapore',
      country: 'Singapore',
      travelDate: '15 Nov 2027',
      adults: 2,
      children: 0,
      itineraryDays: [{ dayNumber: 1, title: 'Arrival & Marina Bay Sands' }],
      pricing: { finalTotal: 84999, perPersonEstimate: 42500 },
      isSample: true,
    });
    assert.ok(Buffer.isBuffer(pdfRes.buffer));
    assert.equal(pdfRes.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.equal(pdfRes.filename, 'singapore-13-customized-itinerary.pdf');
  } finally {
    BookingQuote.create = origCreateDraft;
    if (prevMode === undefined) delete process.env.BOOKING_MODE;
    else process.env.BOOKING_MODE = prevMode;
    if (prevAllow === undefined) delete process.env.ALLOW_PREVIEW_TEST_CHECKOUT;
    else process.env.ALLOW_PREVIEW_TEST_CHECKOUT = prevAllow;
    if (prevKey === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKey;
  }
});

test('Phase 3 Fix 2: Numeric ID, numeric-string legacy ID, and ObjectId pass BookingQuote validation & ownership isolation', async () => {
  assert.equal(isValidUserId(1), true);
  assert.equal(isValidUserId('1'), true);
  assert.equal(isValidUserId(new mongoose.Types.ObjectId()), true);
  assert.equal(isValidUserId('not-a-valid-id'), false);
  assert.equal(isValidUserId(-5), false);
  assert.equal(isValidUserId('0'), false);

  assert.equal(normalizeCanonicalUserId('1'), 1);
  assert.equal(normalizeCanonicalUserId(42), 42);
  const oid = new mongoose.Types.ObjectId();
  assert.ok(normalizeCanonicalUserId(String(oid)) instanceof mongoose.Types.ObjectId);

  assert.deepEqual(buildUserIdQueryFilter('1'), { $in: [1, '1'] });

  // Validate real Mongoose BookingQuote document validation with numeric, numeric-string, and ObjectId userId
  for (const uid of [1, '1', oid]) {
    const doc = new BookingQuote({
      draftId: `vq_test_${String(uid)}`,
      userId: normalizeCanonicalUserId(uid),
      packageKey: 'dubai-01',
      packageTitle: 'Dubai Highlights Express',
      destination: 'Dubai',
      travelDate: '2026-12-31',
      endDate: '2027-01-03',
      totalAmount: 102898,
      expiresAt: new Date(Date.now() + 3600000),
    });
    const err = doc.validateSync();
    assert.equal(err, undefined);
  }

  // Invalid userId still fails Mongoose validation
  const badDoc = new BookingQuote({
    draftId: 'vq_bad',
    userId: 'invalid-user-id',
    packageKey: 'dubai-01',
    packageTitle: 'Dubai Highlights Express',
    destination: 'Dubai',
    travelDate: '2026-12-31',
    endDate: '2027-01-03',
    totalAmount: 102898,
    expiresAt: new Date(Date.now() + 3600000),
  });
  const badErr = badDoc.validateSync();
  assert.ok(badErr?.errors?.userId);
});

test('Phase 3 Fix 3-5: saveCheckoutTravellers accepts canonical dateOfBirth, calculates 5% GST, and computes calendar-day endDate', async () => {
  // End date: 31 Dec 2026 + (4 - 1) days = 3 Jan 2027; leap year 28 Feb 2028 + 3 = 2 Mar 2028
  assert.equal(addDaysToLocalDate('2026-12-31', 3), '2027-01-03');
  assert.equal(addDaysToLocalDate('2028-02-28', 3), '2028-03-02');

  // GST: 97998 * 5% = 4900, total = 102898
  const q = calculateServerPackageQuote({
    basePricePerPerson: 48999,
    adults: 2,
    children: 0,
    durationNights: 3,
  });
  assert.equal(q.basePackageCost, 97998);
  assert.equal(q.taxesAmount, 4900);
  assert.equal(q.finalTotal, 102898);

  const origFindDraft = BookingQuote.findOne;
  const draftDoc = {
    draftId: 'vq_dob_test',
    userId: 1,
    travelDate: '2026-12-31',
    region: 'international',
    adults: 2,
    children: 0,
    currentStep: 1,
    travellers: [],
    save: async function () {
      return this;
    },
  };
  BookingQuote.findOne = async () => draftDoc;

  try {
    const res = await bookingService.saveCheckoutTravellers({
      userId: '1',
      draftId: 'vq_dob_test',
      travellers: [
        {
          fullName: 'Aarav Sharma',
          dateOfBirth: '2007-08-07',
          gender: 'Male',
          nationality: 'Indian',
          email: 'aarav@example.com',
          phone: '9876543210',
          category: 'adult',
        },
        {
          fullName: 'Riya Sharma',
          dateOfBirth: '2005-03-14',
          gender: 'Female',
          nationality: 'Indian',
          category: 'adult',
        },
      ],
    });
    assert.equal(res.currentStep, 2);
    assert.equal(res.travellers[0].age, 19);
    assert.equal(res.travellers[0].dateOfBirth, '2007-08-07');
    assert.equal(res.travellers[1].age, 21);
  } finally {
    BookingQuote.findOne = origFindDraft;
  }
});

test('Phase 3 Booking Reference: Asia/Kolkata midnight reset, concurrent increments, >999 sequence, and safe PDF filenames', async () => {
  // 18:29:59 UTC is 23:59:59 IST (Dec 26); 18:30:00 UTC is 00:00:00 IST (Dec 27)
  assert.equal(bookingService.getKolkataDateKey(new Date('2026-12-26T18:29:59Z')), '2026-12/26');
  assert.equal(bookingService.getKolkataDateKey(new Date('2026-12-26T18:30:00Z')), '2026-12/27');

  assert.equal(
    bookingService.toSafePdfFilename('VOY-2026-12/26-001', 'receipt'),
    'VOY-2026-12-26-001-Receipt.pdf'
  );
  assert.equal(
    bookingService.toSafePdfFilename('VOY-2026-12/26-001', 'itinerary'),
    'VOY-2026-12-26-001-Itinerary.pdf'
  );

  const origUpdate = BookingCounter.findOneAndUpdate;
  const seqByDay = new Map();
  BookingCounter.findOneAndUpdate = (filter) => ({
    lean: async () => {
      const next = (seqByDay.get(filter._id) || 0) + 1;
      seqByDay.set(filter._id, next);
      return { _id: filter._id, seq: next };
    },
  });

  try {
    const dt = new Date('2026-12-26T10:00:00Z');
    const [r1, r2, r3] = await Promise.all([
      bookingService.generateDailyBookingReference(dt),
      bookingService.generateDailyBookingReference(dt),
      bookingService.generateDailyBookingReference(dt),
    ]);
    assert.deepEqual([r1, r2, r3].sort(), [
      'VOY-2026-12/26-001',
      'VOY-2026-12/26-002',
      'VOY-2026-12/26-003',
    ]);

    // Sequences beyond 999 must not be truncated
    seqByDay.set('2026-12/26', 999);
    const r1000 = await bookingService.generateDailyBookingReference(dt);
    assert.equal(r1000, 'VOY-2026-12/26-1000');

    // Midnight rollover resets to 001 on new IST day
    const nextDay = await bookingService.generateDailyBookingReference(new Date('2026-12-26T18:30:00Z'));
    assert.equal(nextDay, 'VOY-2026-12/27-001');
  } finally {
    BookingCounter.findOneAndUpdate = origUpdate;
  }
});

test('Phase 4.1: Worldwide destination suggestions rank exact/package/prefix/population, handle accents & duplicate cities, and cap at 10', async () => {
  assert.equal(homeService.normalizeLocationText('Île-de-France'), 'ile-de-france');
  assert.equal(homeService.normalizeLocationText('Zürich'), 'zurich');

  const origDestCount = Destination.estimatedDocumentCount;
  const origDestFind = Destination.find;
  const origWorldCount = WorldLocation.estimatedDocumentCount;
  const origWorldFind = WorldLocation.find;

  Destination.estimatedDocumentCount = async () => 1;
  Destination.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [],
      }),
    }),
  });

  WorldLocation.estimatedDocumentCount = async () => 3;
  WorldLocation.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [
          {
            geonameId: 1850147,
            locationId: 'geo-1850147',
            name: 'Tokyo',
            normalizedName: 'tokyo',
            alternateNames: ['tokyo', 'tokio'],
            country: 'Japan',
            countryCode: 'JP',
            state: 'Tokyo',
            latitude: 35.6895,
            longitude: 139.6917,
            population: 8336599,
            locationType: 'city',
          },
          {
            geonameId: 2988507,
            locationId: 'geo-2988507',
            name: 'Paris',
            normalizedName: 'paris',
            alternateNames: ['paris'],
            country: 'France',
            countryCode: 'FR',
            state: 'Île-de-France',
            latitude: 48.8534,
            longitude: 2.3488,
            population: 2138551,
            locationType: 'city',
          },
          {
            geonameId: 4717560,
            locationId: 'geo-4717560',
            name: 'Paris',
            normalizedName: 'paris',
            alternateNames: ['paris'],
            country: 'United States',
            countryCode: 'US',
            state: 'Texas',
            latitude: 33.6609,
            longitude: -95.5555,
            population: 25171,
            locationType: 'city',
          },
        ],
      }),
    }),
  });

  try {
    const tokyoResults = await homeService.getDestinationSuggestions('Tokyo');
    assert.ok(tokyoResults.length <= 10);
    assert.equal(tokyoResults[0].name, 'Tokyo');
    assert.equal(tokyoResults[0].countryCode, 'JP');
    assert.equal(tokyoResults[0].locationType, 'city');

    // Duplicate city names in different countries/states remain distinguishable
    const parisResults = await homeService.getDestinationSuggestions('Paris');
    const parisMatches = parisResults.filter((r) => r.name === 'Paris');
    assert.equal(parisMatches.length, 2);
    assert.notEqual(parisMatches[0].displayName, parisMatches[1].displayName);
  } finally {
    Destination.estimatedDocumentCount = origDestCount;
    Destination.find = origDestFind;
    WorldLocation.estimatedDocumentCount = origWorldCount;
    WorldLocation.find = origWorldFind;
  }
});

test('Phase 4.2: Automatic AI package generation, caching, lock deduplication, rate limit, and Phase 2 lookup (mocked Gemini)', async () => {
  const { createRequire } = await import('module');
  const req = createRequire(import.meta.url);
  const voyantraAi = req('../voyantra-ai/index.cjs');

  // 1. Validate mocked Gemini HTTP 200 & 429 handling
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'mock_gemini_key';

  try {
    const mockFetch200 = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    destination: 'Tokyo',
                    country: 'Japan',
                    packages: [
                      {
                        title: 'Tokyo City Explorer',
                        shortDescription: 'Explore Tokyo shrines and modern districts.',
                        days: 5,
                        nights: 4,
                        category: 'City Explorer',
                        themes: ['Family', 'Culture'],
                        locations: ['Tokyo'],
                        attractions: ['Asakusa', 'Shibuya'],
                        suggestedHotelCategory: 3,
                        suggestedInclusions: ['Accommodation', 'Breakfast'],
                        suggestedExclusions: ['Flights'],
                        activities: ['City sightseeing'],
                        estimatedPricePerAdult: 69999,
                        currency: 'INR',
                        imageSearchQuery: 'Tokyo skyline Japan',
                      },
                      {
                        title: 'Tokyo Honeymoon Special',
                        shortDescription: 'Romantic Tokyo & Hakone getaway.',
                        days: 7,
                        nights: 6,
                        category: 'Honeymoon Special',
                        themes: ['Honeymoon'],
                        locations: ['Tokyo'],
                        attractions: ['Tokyo Tower', 'Odaiba'],
                        suggestedHotelCategory: 4,
                        suggestedInclusions: ['Accommodation', 'Breakfast'],
                        suggestedExclusions: ['Flights'],
                        activities: ['Bay cruise'],
                        estimatedPricePerAdult: 94999,
                        currency: 'INR',
                        imageSearchQuery: 'Tokyo evening skyline',
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    const genRes = await voyantraAi.generateDestinationPackages(
      { destination: 'Tokyo', country: 'Japan', locationType: 'city', count: 12 },
      { fetchImpl: mockFetch200 }
    );
    assert.equal(genRes.packages.length, 2);
    assert.equal(genRes.packages[0].nights, genRes.packages[0].days - 1);

    await assert.rejects(
      () =>
        voyantraAi.generateDestinationPackages(
          { destination: 'Tokyo', country: 'Japan' },
          { fetchImpl: async () => ({ ok: false, status: 429 }), maxRetries: 1 }
        ),
      /gemini_rate_limited/
    );
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }

  // 2. Orchestration: catalog check -> world_locations resolve -> lock -> cache -> Phase 2 lookup
  const origPkgCount = Package.estimatedDocumentCount;
  const origPkgFindOne = Package.findOne;
  const origDestCount = Destination.estimatedDocumentCount;
  const origWorldFindOne = WorldLocation.findOne;
  const origAiFind = AiGeneratedPackage.find;
  const origAiFindOne = AiGeneratedPackage.findOne;
  const origAiBulk = AiGeneratedPackage.bulkWrite;
  const origLockFindById = AiGenerationLock.findById;
  const origLockUpdate = AiGenerationLock.findOneAndUpdate;
  const origLockUpOne = AiGenerationLock.updateOne;
  const origQuotaUpdate = AiDailyQuota.findOneAndUpdate;

  let storedAiDocs = [];
  let lockDoc = null;
  let geminiCalls = 0;

  Package.estimatedDocumentCount = async () => 0;
  Package.findOne = () => ({ lean: async () => null });
  Destination.estimatedDocumentCount = async () => 0;
  WorldLocation.findOne = () => ({
    sort: () => ({
      lean: async () => ({
        locationId: 'geo-1850147',
        name: 'Tokyo',
        country: 'Japan',
        countryCode: 'JP',
        locationType: 'city',
      }),
    }),
  });
  AiGeneratedPackage.find = () => ({
    sort: () => ({
      lean: async () => storedAiDocs,
    }),
  });
  AiGeneratedPackage.findOne = (q) => ({
    lean: async () =>
      storedAiDocs.find((d) =>
        (q?.$or || []).some((c) => c.packageId === d.packageId || c.slug === d.slug)
      ) || null,
  });
  AiGeneratedPackage.bulkWrite = async (ops) => {
    storedAiDocs = ops.map((op) => op.updateOne.update.$set);
    return { ok: 1 };
  };
  AiGenerationLock.findById = () => ({ lean: async () => lockDoc });
  AiGenerationLock.findOneAndUpdate = async (_f, u) => {
    lockDoc = { _id: 'lock', ...u.$set };
    return lockDoc;
  };
  AiGenerationLock.updateOne = async (_f, u) => {
    if (lockDoc) lockDoc = { ...lockDoc, ...u.$set };
  };
  AiDailyQuota.findOneAndUpdate = () => ({
    lean: async () => ({ _id: '2026-12-27', count: 1 }),
  });

  try {
    const first = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Tokyo',
      country: 'Japan',
      locationType: 'city',
      generatorImpl: async () => {
        geminiCalls += 1;
        return {
          destination: 'Tokyo',
          country: 'Japan',
          packages: Array.from({ length: 6 }, (_, i) => ({
            title: `Tokyo Experience ${i + 1}`,
            shortDescription: 'Explore Tokyo shrines and modern districts.',
            days: 3 + i,
            nights: 2 + i,
            category: 'City Explorer',
            themes: ['Family'],
            locations: ['Tokyo'],
            attractions: ['Asakusa'],
            suggestedHotelCategory: 3,
            suggestedInclusions: ['Accommodation', 'Breakfast'],
            suggestedExclusions: ['Flights'],
            activities: ['City sightseeing'],
            estimatedPricePerAdult: 59999 + i * 5000,
            currency: 'INR',
            imageSearchQuery: `Tokyo attraction ${i + 1}`,
          })),
        };
      },
    });

    assert.equal(first.source, 'ai_generated');
    assert.equal(first.packages.length, 6);
    assert.equal(first.packages[0].source, 'AI_GENERATED');
    assert.equal(first.packages[0].isBookable, false);
    assert.equal(geminiCalls, 1);

    // Repeated search hits MongoDB cache (zero additional Gemini calls)
    const second = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Tokyo',
      country: 'Japan',
      locationType: 'city',
      generatorImpl: async () => {
        geminiCalls += 1;
        return { packages: [] };
      },
    });
    assert.equal(second.source, 'ai_cache');
    assert.equal(second.packages.length, 6);
    assert.equal(geminiCalls, 1);

    // Phase 2 package details lookup resolves AI package by packageId
    const { fetchDatabasePackageByIdOrSlug } = await import('../services/packageCustomizationService.js');
    const detailPkg = await fetchDatabasePackageByIdOrSlug(first.packages[0].id);
    assert.equal(detailPkg.isAiGenerated, true);
    assert.equal(detailPkg.isBookable, false);
    assert.equal(detailPkg.base_price, 59999);

    // Partial catalog (< 6 packages, e.g., Switzerland with 1 existing package) merges existing + AI without duplicates
    storedAiDocs = [];
    Package.estimatedDocumentCount = async () => 1;
    Package.find = () => ({
      sort: () => ({
        limit: () => ({
          lean: async () => [
            {
              _id: 'swiss-1',
              legacyId: 201,
              packageId: 'swiss-alpine-trails',
              title: 'Swiss Alpine Trails',
              slug: 'swiss-alpine-trails',
              region: 'international',
              country: 'Switzerland',
              destination_name: 'Switzerland',
              duration_days: 6,
              duration_nights: 5,
              base_price: 114999,
              is_active: 1,
            },
          ],
        }),
      }),
    });
    WorldLocation.findOne = () => ({
      sort: () => ({
        lean: async () => ({
          locationId: 'dest-4',
          name: 'Switzerland',
          country: 'Switzerland',
          countryCode: 'CH',
          locationType: 'country',
        }),
      }),
    });

    const swissRes = await homeService.searchOrGenerateDestinationPackages({
      destination: 'Switzerland',
      locationId: 'dest-4',
      country: 'Switzerland',
      locationType: 'country',
      generatorImpl: async () => ({
        destination: 'Switzerland',
        country: 'Switzerland',
        packages: [
          {
            title: 'Swiss Alpine Trails', // duplicate title should be deduped
            shortDescription: 'Duplicate title test.',
            days: 6,
            nights: 5,
            category: 'Adventure Experience',
            themes: ['Adventure'],
            locations: ['Interlaken'],
            attractions: ['Jungfraujoch'],
            suggestedHotelCategory: 4,
            suggestedInclusions: ['Accommodation'],
            suggestedExclusions: ['Flights'],
            activities: ['Mountain rail'],
            estimatedPricePerAdult: 114999,
            currency: 'INR',
            imageSearchQuery: 'Interlaken Switzerland',
          },
          {
            title: 'Lucerne & Zermatt Scenic Escape',
            shortDescription: 'Lakeside Lucerne and Matterhorn views.',
            days: 5,
            nights: 4,
            category: 'City Explorer',
            themes: ['Family'],
            locations: ['Lucerne', 'Zermatt'],
            attractions: ['Chapel Bridge', 'Matterhorn'],
            suggestedHotelCategory: 4,
            suggestedInclusions: ['Accommodation', 'Breakfast'],
            suggestedExclusions: ['Flights'],
            activities: ['Lake cruise'],
            estimatedPricePerAdult: 108999,
            currency: 'INR',
            imageSearchQuery: 'Zermatt Matterhorn Switzerland',
          },
        ],
      }),
    });

    assert.equal(swissRes.source, 'merged');
    assert.equal(swissRes.packages.length, 2);
    assert.equal(swissRes.packages[0].title, 'Swiss Alpine Trails');
    assert.equal(swissRes.packages[1].source, 'AI_GENERATED');
    assert.equal(swissRes.resolvedDestination, 'Switzerland');
  } finally {
    Package.estimatedDocumentCount = origPkgCount;
    Package.findOne = origPkgFindOne;
    Destination.estimatedDocumentCount = origDestCount;
    WorldLocation.findOne = origWorldFindOne;
    AiGeneratedPackage.find = origAiFind;
    AiGeneratedPackage.findOne = origAiFindOne;
    AiGeneratedPackage.bulkWrite = origAiBulk;
    AiGenerationLock.findById = origLockFindById;
    AiGenerationLock.findOneAndUpdate = origLockUpdate;
    AiGenerationLock.updateOne = origLockUpOne;
    AiDailyQuota.findOneAndUpdate = origQuotaUpdate;
  }
});

test('Phase 4.3: Wikimedia Commons API filtering, deduplication, attribution, and dry-run image repair', async () => {
  const origCacheFindById = WikimediaImageCache.findById;
  const origCacheUpdate = WikimediaImageCache.findOneAndUpdate;
  const origAiFind = AiGeneratedPackage.find;
  const origAiBulk = AiGeneratedPackage.bulkWrite;

  WikimediaImageCache.findById = () => ({ lean: async () => null });
  WikimediaImageCache.findOneAndUpdate = async () => ({});

  const mockWikimediaFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      query: {
        pages: {
          101: {
            pageid: 101,
            title: 'File:Mount_Fuji_at_dawn.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Mount_Fuji_at_dawn.jpg',
                thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Mount_Fuji_at_dawn.jpg/1920px-Mount_Fuji_at_dawn.jpg',
                width: 3000,
                height: 2000,
                mime: 'image/jpeg',
                sha1: 'sha1_fuji_101',
                descriptionurl: 'https://commons.wikimedia.org/wiki/File:Mount_Fuji_at_dawn.jpg',
                extmetadata: {
                  Artist: { value: '<a href="https://commons.wikimedia.org">Kenji Sato</a>' },
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                  LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
                },
              },
            ],
          },
          102: {
            pageid: 102,
            title: 'File:Japan_locator_map.png',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Japan_locator_map.png',
                width: 2000,
                height: 1500,
                mime: 'image/png',
                sha1: 'sha1_map_102',
                extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
              },
            ],
          },
          103: {
            pageid: 103,
            title: 'File:Tokyo_portrait_lowres.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Tokyo_portrait_lowres.jpg',
                width: 600,
                height: 900,
                mime: 'image/jpeg',
                sha1: 'sha1_low_103',
                extmetadata: { LicenseShortName: { value: 'CC0' } },
              },
            ],
          },
          104: {
            pageid: 104,
            title: 'File:Mount_Fuji_duplicate_sha1.jpg',
            imageinfo: [
              {
                url: 'https://upload.wikimedia.org/wikipedia/commons/d/d4/Mount_Fuji_dup.jpg',
                width: 2400,
                height: 1600,
                mime: 'image/jpeg',
                sha1: 'sha1_fuji_101', // duplicate sha1 should be skipped
                extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
              },
            ],
          },
        },
      },
    }),
  });

  try {
    const imgs = await homeService.searchWikimediaImages('Mount Fuji Japan', {
      fetchImpl: mockWikimediaFetch,
    });
    assert.equal(imgs.length, 1);
    assert.equal(imgs[0].pageId, 101);
    assert.equal(imgs[0].photographer, 'Kenji Sato');
    assert.equal(imgs[0].license, 'CC BY-SA 4.0');
    assert.ok(imgs[0].cardUrl.includes('1280px-'));
    assert.ok(imgs[0].galleryUrl.includes('1920px-'));

    // Test dry-run repair on generic placeholder package
    let bulkCalled = false;
    AiGeneratedPackage.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            packageId: 'ai-japan-1',
            destination: 'Japan',
            country: 'Japan',
            imageSearchQuery: 'Mount Fuji Japan',
            attractions: ['Mount Fuji'],
            imageUrl: '/images/voyantra/heroes/tour-packages.webp',
            gallery: [],
          },
        ],
      }),
    });
    AiGeneratedPackage.bulkWrite = async () => {
      bulkCalled = true;
      return { ok: 1 };
    };

    const dryRes = await homeService.repairAiPackageImages({
      dryRun: true,
      fetchImpl: mockWikimediaFetch,
    });
    assert.equal(dryRes.repairedCount, 1);
    assert.equal(bulkCalled, false);
    assert.ok(dryRes.samples[0].nextUrl.includes('Mount_Fuji_at_dawn.jpg'));
  } finally {
    WikimediaImageCache.findById = origCacheFindById;
    WikimediaImageCache.findOneAndUpdate = origCacheUpdate;
    AiGeneratedPackage.find = origAiFind;
    AiGeneratedPackage.bulkWrite = origAiBulk;
  }
});

test('Phase 3 Sample Docs: ALLOW_SAMPLE_DOCUMENTS=true accepts ordinary JPG/WEBP photo without ID numbers and blocks sample docs in production', async () => {
  const prevMode = process.env.BOOKING_MODE;
  const prevSample = process.env.ALLOW_SAMPLE_DOCUMENTS;
  const origFindDraft = BookingQuote.findOne;

  // Minimal valid WEBP RIFF/WEBP header
  const webpBuf = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.from([0x24, 0x00, 0x00, 0x00]),
    Buffer.from('WEBP'),
    Buffer.alloc(32, 0x01),
  ]);

  const draftDoc = {
    draftId: 'vq_sample_doc_1',
    userId: 1,
    region: 'international',
    isTestBooking: true,
    isSample: true,
    endDate: '2027-01-03',
    currentStep: 2,
    travellers: [
      { age: 25, fullName: 'Aarav Sharma' },
      { age: 23, fullName: 'Riya Sharma' },
    ],
    documents: [],
    save: async function () {
      return this;
    },
  };
  BookingQuote.findOne = async () => draftDoc;

  try {
    process.env.BOOKING_MODE = 'test';
    process.env.ALLOW_SAMPLE_DOCUMENTS = 'true';

    const res1 = await bookingService.uploadCheckoutDocument({
      userId: '1',
      draftId: 'vq_sample_doc_1',
      travellerIndex: 0,
      docType: 'sample_document',
      side: 'front',
      file: {
        originalname: 'landscape-1.webp',
        mimetype: 'image/webp',
        size: webpBuf.length,
        buffer: webpBuf,
      },
      metadata: {},
    });

    assert.equal(res1.document.uploadStatus, 'UPLOADED');
    assert.equal(res1.document.isSampleDocument, true);
    assert.equal(res1.document.identityVerified, false);
    assert.equal(res1.allDocumentsComplete, false);

    const res2 = await bookingService.uploadCheckoutDocument({
      userId: '1',
      draftId: 'vq_sample_doc_1',
      travellerIndex: 1,
      docType: 'sample_document',
      side: 'front',
      file: {
        originalname: 'landscape-2.webp',
        mimetype: 'image/webp',
        size: webpBuf.length,
        buffer: webpBuf,
      },
      metadata: {},
    });

    assert.equal(res2.document.uploadStatus, 'UPLOADED');
    assert.equal(res2.allDocumentsComplete, true);
    assert.equal(res2.currentStep, 3);

    // Production mode must reject sample documents and never mark them complete
    process.env.BOOKING_MODE = 'production';
    process.env.ALLOW_SAMPLE_DOCUMENTS = 'false';
    draftDoc.isTestBooking = false;
    draftDoc.isSample = false;

    assert.equal(bookingService.areDraftDocumentsComplete(draftDoc), false);
    await assert.rejects(
      () =>
        bookingService.uploadCheckoutDocument({
          userId: '1',
          draftId: 'vq_sample_doc_1',
          travellerIndex: 0,
          docType: 'sample_document',
          side: 'front',
          file: {
            originalname: 'landscape-photo.webp',
            mimetype: 'image/webp',
            size: webpBuf.length,
            buffer: webpBuf,
          },
          metadata: {},
        }),
      (err) => err.statusCode === 400
    );
  } finally {
    BookingQuote.findOne = origFindDraft;
    if (prevMode === undefined) delete process.env.BOOKING_MODE;
    else process.env.BOOKING_MODE = prevMode;
    if (prevSample === undefined) delete process.env.ALLOW_SAMPLE_DOCUMENTS;
    else process.env.ALLOW_SAMPLE_DOCUMENTS = prevSample;
  }
});

test('Phase 4.4: Dynamic 12-24 package targets, semantic deduplication, destination label normalization, and warm-cache search timing', async () => {
  // 1. Dynamic package targets
  assert.equal(
    homeService.computeDynamicPackageTarget({ name: 'Queenstown', country: 'New Zealand', locationType: 'city' }),
    12
  );
  assert.equal(
    homeService.computeDynamicPackageTarget({ name: 'Luxembourg', countryCode: 'LU', locationType: 'country' }),
    12
  );
  assert.equal(
    homeService.computeDynamicPackageTarget({ name: 'Portugal', countryCode: 'PT', locationType: 'country' }),
    14
  );
  const nzTarget = homeService.computeDynamicPackageTarget({
    name: 'New Zealand',
    country: 'New Zealand',
    countryCode: 'NZ',
    locationType: 'country',
  });
  assert.ok(nzTarget >= 18 && nzTarget <= 24);

  // 2. Destination label formatting (never "New Zealand, New Zealand")
  assert.equal(
    homeService.formatLocationDisplayLabel({
      name: 'New Zealand',
      country: 'New Zealand',
      locationType: 'country',
    }),
    'New Zealand'
  );
  assert.equal(
    homeService.formatLocationDisplayLabel({
      name: 'Queenstown',
      country: 'New Zealand',
      locationType: 'city',
    }),
    'Queenstown, New Zealand'
  );

  // 3. Semantic deduplication across duration + attractions
  const sigA = homeService.buildPackageSemanticSignature({
    title: 'South Island Classic',
    days: 7,
    attractions: ['Milford Sound', 'Queenstown'],
  });
  const sigB = homeService.buildPackageSemanticSignature({
    title: 'Luxury South Island Retreat',
    days: 7,
    attractions: ['Queenstown', 'Milford Sound'],
  });
  const sigC = homeService.buildPackageSemanticSignature({
    title: 'North Island Geothermal',
    days: 5,
    attractions: ['Rotorua', 'Hobbiton'],
  });
  assert.equal(sigA, sigB);
  assert.notEqual(sigA, sigC);

  // 4. Warm-cache searchOrGenerateDestinationPackages returns 18 unique NZ packages in < 150ms
  const origWorldFind = WorldLocation.find;
  const origWorldFindOne = WorldLocation.findOne;
  const origDestFind = Destination.find;
  const origDestFindOne = Destination.findOne;
  const origPkgFind = Package.find;
  const origAiFind = AiGeneratedPackage.find;

  const nzLocation = {
    locationId: 'geo-nz',
    name: 'New Zealand',
    normalizedName: 'new zealand',
    country: 'New Zealand',
    countryCode: 'NZ',
    locationType: 'country',
    population: 5124000,
  };

  const cachedNzPackages = Array.from({ length: 18 }, (_, idx) => ({
    packageId: `ai-nz-${idx + 1}`,
    title: `New Zealand Adventure ${idx + 1}`,
    destination: 'New Zealand',
    country: 'New Zealand',
    days: 4 + (idx % 8),
    nights: 3 + (idx % 8),
    attractions: [`Attraction ${idx + 1}A`, `Attraction ${idx + 1}B`],
    estimatedPricePerAdult: 75000 + idx * 2500,
    themes: [idx % 2 === 0 ? 'Adventure' : 'Family'],
    isActive: true,
    generationVersion: 'v4.4',
  }));

  WorldLocation.findOne = () => ({
    sort: () => ({ lean: async () => nzLocation }),
    lean: async () => nzLocation,
  });
  WorldLocation.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => [nzLocation],
      }),
    }),
  });
  const emptyChain = {
    sort: () => ({ limit: () => ({ lean: async () => [] }), lean: async () => [] }),
    limit: () => ({ lean: async () => [] }),
    lean: async () => [],
  };
  Destination.findOne = () => ({ lean: async () => null });
  Destination.find = () => emptyChain;
  Package.find = () => emptyChain;
  AiGeneratedPackage.find = () => ({
    sort: () => ({
      limit: () => ({
        lean: async () => cachedNzPackages,
      }),
      lean: async () => cachedNzPackages,
    }),
    lean: async () => cachedNzPackages,
  });

  try {
    const startMs = Date.now();
    const res = await homeService.searchOrGenerateDestinationPackages({ destination: 'New Zealand' });
    const elapsedMs = Date.now() - startMs;

    assert.equal(res.resolvedDestination, 'New Zealand');
    assert.equal(res.resolvedCountry, 'New Zealand');
    assert.equal(res.packages.length, 18);
    assert.ok(elapsedMs < 150, `Expected warm-cache search < 150ms, got ${elapsedMs}ms`);

    // 5. All 9 manual curated destinations bypass AI generation/replacement on backend search
    const manualTargets = [
      { query: 'Dubai, UAE', loc: { locationId: 'geo-292223', name: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', locationType: 'city', population: 3790000 } },
      { query: 'Abu Dhabi', loc: { locationId: 'geo-292968', name: 'Abu Dhabi', country: 'United Arab Emirates', countryCode: 'AE', locationType: 'city', population: 1500000 } },
      { query: 'Fujairah', loc: { locationId: 'geo-292878', name: 'Fujairah', country: 'United Arab Emirates', countryCode: 'AE', locationType: 'city', population: 150000 } },
      { query: 'Bali, Indonesia', loc: { locationId: 'dest-8', name: 'Bali', country: 'Indonesia', countryCode: 'ID', locationType: 'city', population: 4200000 } },
      { query: 'Goa', loc: { locationId: 'dest-1', name: 'Goa', country: 'India', countryCode: 'IN', locationType: 'state', population: 1500000 } },
      { query: 'Doha, Qatar', loc: { locationId: 'geo-290030', name: 'Doha', country: 'Qatar', countryCode: 'QA', locationType: 'city', population: 1186000 } },
      { query: 'Singapore', loc: { locationId: 'geo-1880251', name: 'Singapore', country: 'Singapore', countryCode: 'SG', locationType: 'country', population: 5600000 } },
      { query: 'Thailand', loc: { locationId: 'geo-1605651', name: 'Thailand', country: 'Thailand', countryCode: 'TH', locationType: 'country', population: 69000000 } },
      { query: 'Vietnam', loc: { locationId: 'geo-1562822', name: 'Vietnam', country: 'Vietnam', countryCode: 'VN', locationType: 'country', population: 97000000 } },
    ];
    for (const target of manualTargets) {
      WorldLocation.findOne = () => ({
        sort: () => ({ lean: async () => target.loc }),
        lean: async () => target.loc,
      });
      WorldLocation.find = () => ({
        sort: () => ({ limit: () => ({ lean: async () => [target.loc] }) }),
      });
      const mRes = await homeService.searchOrGenerateDestinationPackages({ destination: target.query });
      assert.equal(mRes.resolvedDestination, target.loc.name);
      assert.equal(mRes.generationStatus, 'not_needed');
      assert.equal(mRes.generationRequired, false);
    }
  } finally {
    WorldLocation.find = origWorldFind;
    WorldLocation.findOne = origWorldFindOne;
    Destination.find = origDestFind;
    Destination.findOne = origDestFindOne;
    Package.find = origPkgFind;
    AiGeneratedPackage.find = origAiFind;
  }
});

test('Phase 1.1: North India destination registry, spelling aliases, state-wise aggregation, city-wise reuse, and mocked generation', async () => {
  // 1. Verify all required North India searches & spelling variations resolve canonically
  const expectedResolutions = [
    ['Himachal Pradesh', 'Himachal Pradesh', 'state'],
    ['HP', 'Himachal Pradesh', 'state'],
    ['Shimla', 'Shimla', 'city'],
    ['Simla', 'Shimla', 'city'],
    ['Simal', 'Shimla', 'city'],
    ['Kullu', 'Kullu', 'city'],
    ['Kulu', 'Kullu', 'city'],
    ['Manali', 'Manali', 'city'],
    ['Jibhi', 'Jibhi', 'city'],
    ['Kasol', 'Kasol', 'city'],
    ['Spiti Valley', 'Spiti Valley', 'valley'],
    ['Jammu and Kashmir', 'Jammu & Kashmir', 'state'],
    ['J&K', 'Jammu & Kashmir', 'state'],
    ['Srinagar', 'Srinagar', 'city'],
    ['Gulmarg', 'Gulmarg', 'city'],
    ['Ladakh', 'Ladakh', 'state'],
    ['Leh Ladakh', 'Ladakh', 'state'],
    ['Leh', 'Leh', 'city'],
    ['Uttarakhand', 'Uttarakhand', 'state'],
    ['Uttrakhand', 'Uttarakhand', 'state'],
    ['Rishikesh', 'Rishikesh', 'city'],
    ['Nainital', 'Nainital', 'city'],
    ['Mussoori', 'Mussoorie', 'city'],
    ['Punjab', 'Punjab', 'state'],
    ['Amritsar', 'Amritsar', 'city'],
    ['Amrister', 'Amritsar', 'city'],
    ['Haryana', 'Haryana', 'state'],
    ['Gurgaon', 'Gurugram', 'city'],
    ['Chandigarh', 'Chandigarh', 'state'],
    ['Chandigardh', 'Chandigarh', 'state'],
    ['Delhi', 'Delhi', 'state'],
    ['New Delhi', 'Delhi', 'state'],
    ['Uttar Pradesh', 'Uttar Pradesh', 'state'],
    ['UP', 'Uttar Pradesh', 'state'],
    ['Agra', 'Agra', 'city'],
    ['Varanasi', 'Varanasi', 'city'],
    ['North India', 'North India', 'region'],
  ];

  for (const [query, expectedName, expectedType] of expectedResolutions) {
    const resolved = homeService.resolveNorthIndiaLocation(query);
    assert.ok(resolved, `Expected North India resolution for "${query}"`);
    assert.equal(resolved.name, expectedName);
    assert.equal(resolved.locationType, expectedType);
  }

  assert.equal(homeService.NORTH_INDIA_STATES.length, 9);
  assert.equal(homeService.NORTH_INDIA_CIRCUITS.length, 18);
  assert.ok(homeService.NORTH_INDIA_REGISTRY.length >= 125);

  // 2. State-wise aggregation (>24 packages allowed) & city-wise reuse without unrelated cities
  const origWorldCount = WorldLocation.estimatedDocumentCount;
  const origWorldFind = WorldLocation.find;
  const origDestFind = Destination.find;
  const origPkgFind = Package.find;
  const origAiFind = AiGeneratedPackage.find;

  const emptyChain = {
    sort: () => ({ limit: () => ({ lean: async () => [] }), lean: async () => [] }),
    limit: () => ({ lean: async () => [] }),
    lean: async () => [],
  };
  WorldLocation.estimatedDocumentCount = async () => 0;
  WorldLocation.find = () => emptyChain;
  Destination.find = () => emptyChain;
  Package.find = () => emptyChain;

  const hpSavedDocs = Array.from({ length: 26 }, (_, i) => ({
    packageId: `ai-hp-${i + 1}`,
    title: i < 14 ? `Manali & Solang Escape ${i + 1}` : `Shimla & Kufri Retreat ${i + 1}`,
    slug: `hp-pkg-${i + 1}`,
    destination: i < 14 ? 'Manali' : 'Shimla',
    normalizedDestination: i < 14 ? 'manali' : 'shimla',
    country: 'India',
    countryCode: 'IN',
    region: 'North India',
    state: 'Himachal Pradesh',
    canonicalLocationIds: i < 14 ? ['ni-himachal-pradesh-manali'] : ['ni-himachal-pradesh-shimla'],
    coveredCities: i < 14 ? ['Manali', 'Solang Valley'] : ['Shimla', 'Kufri'],
    days: 4 + (i % 4),
    nights: 3 + (i % 4),
    attractions: i < 14 ? [`Solang ${i + 1}`, `Rohtang ${i + 1}`] : [`Mall Road ${i + 1}`, `Kufri ${i + 1}`],
    estimatedPricePerAdult: 14000 + i * 1000,
    themes: ['Family', 'Adventure'],
    isActive: true,
  }));

  AiGeneratedPackage.find = (query) => ({
    sort: () => ({
      lean: async () => {
        if (query?.$or?.some((c) => c.state === 'Himachal Pradesh') || query?.region === 'North India') {
          return hpSavedDocs;
        }
        if (
          query?.$or?.some((c) => c.canonicalLocationIds === 'ni-himachal-pradesh-manali') ||
          query?.$or?.some((c) => c.normalizedDestination === 'manali')
        ) {
          return hpSavedDocs.filter((d) => d.coveredCities.includes('Manali'));
        }
        return [];
      },
    }),
  });

  try {
    const hpRes = await homeService.searchOrGenerateDestinationPackages({ destination: 'Himachal Pradesh' });
    assert.equal(hpRes.resolvedDestination, 'Himachal Pradesh');
    assert.equal(hpRes.packages.length, 26); // State search is NOT capped at 24

    const manaliRes = await homeService.searchOrGenerateDestinationPackages({ destination: 'Manali' });
    assert.equal(manaliRes.resolvedDestination, 'Manali');
    assert.equal(manaliRes.packages.length, 14);
    assert.ok(manaliRes.packages.every((p) => p.locations.includes('Manali')));

    const niRes = await homeService.searchOrGenerateDestinationPackages({ destination: 'North India' });
    assert.equal(niRes.resolvedDestination, 'North India');
    assert.equal(niRes.packages.length, 26);

    const simlaSuggestions = await homeService.getDestinationSuggestions('Simla');
    assert.ok(simlaSuggestions.some((s) => s.name === 'Shimla' && s.state === 'Himachal Pradesh'));

    // 3. Stale generic / tropical beach hero URLs must be stripped from Manali/Himachal AI packages
    const staleBeachManali = {
      packageId: 'ai-hp-stale-beach',
      title: 'Romantic Manali Honeymoon',
      slug: 'romantic-manali-honeymoon',
      destination: 'Himachal Pradesh',
      normalizedDestination: 'himachal pradesh',
      country: 'India',
      countryCode: 'IN',
      region: 'North India',
      state: 'Himachal Pradesh',
      canonicalLocationIds: ['ni-himachal-pradesh-manali'],
      coveredCities: ['Manali'],
      days: 5,
      nights: 4,
      attractions: ['Solang Valley'],
      estimatedPricePerAdult: 22000,
      imageUrl: '/images/voyantra/heroes/hotels.webp', // tropical beach resort
      isActive: true,
    };
    AiGeneratedPackage.find = () => ({
      sort: () => ({
        lean: async () => [staleBeachManali],
      }),
    });
    const cleanManaliRes = await homeService.searchOrGenerateDestinationPackages({ destination: 'Manali' });
    assert.equal(cleanManaliRes.packages.length, 1);
    assert.equal(cleanManaliRes.packages[0].hero_image_url, null);

    // 4. 31 state packages are returned without 24-package cap (12 / 12 / 7 pagination)
    const thirtyOneHp = Array.from({ length: 31 }, (_, i) => ({
      ...hpSavedDocs[0],
      packageId: `ai-hp-31-${i + 1}`,
      title: `Himachal Experience ${i + 1}`,
      slug: `himachal-exp-${i + 1}`,
      attractions: [`Attr ${i + 1}A`, `Attr ${i + 1}B`],
    }));
    AiGeneratedPackage.find = () => ({
      sort: () => ({ lean: async () => thirtyOneHp }),
    });
    const hp31Res = await homeService.searchOrGenerateDestinationPackages({ destination: 'Himachal Pradesh' });
    assert.equal(hp31Res.packages.length, 31);

    // 5. V2 per-destination plan (10 destinations x 12 = 120), interleaved snapshot, cursor pagination & photo matching
    const tenDests = Array.from({ length: 10 }, (_, i) => ({ id: `dest-${i + 1}`, name: `City ${i + 1}`, target: 12 }));
    const sparseRows = [
      { id: 'm-1', primaryId: 'dest-1', key: 'route-1', source: 'manual', cover: '/images/manual-1.webp' },
      { id: 'a-1', primaryId: 'dest-1', key: 'route-1', source: 'ai', validated: true }, // overridden by manual m-1
      { id: 'a-2', primaryId: 'dest-2', key: 'route-2', source: 'ai', validated: true },
    ];
    const planned = homeService.planDestinationCatalogues(tenDests, sparseRows);
    assert.equal(planned.reduce((sum, d) => sum + d.goal, 0), 120);
    assert.equal(planned[0].items.length, 1);
    assert.equal(planned[0].missing, 11);
    assert.equal(planned[0].nextBatch, 4);

    const interleaved = homeService.interleaveSnapshot(planned);
    assert.equal(interleaved.length, 2);
    assert.equal(interleaved[0].id, 'm-1');
    assert.equal(interleaved[1].id, 'a-2');

    // Cursor pagination over 31 rows -> 12, 12, 7
    const page1 = await homeService.searchOrGenerateDestinationPackages({ destination: 'Himachal Pradesh', cursor: 0, limit: 12 });
    const page2 = await homeService.searchOrGenerateDestinationPackages({ destination: 'Himachal Pradesh', cursor: 12, limit: 12 });
    const page3 = await homeService.searchOrGenerateDestinationPackages({ destination: 'Himachal Pradesh', cursor: 24, limit: 12 });
    assert.equal(page1.packages.length, 12);
    assert.equal(page1.total, 31);
    assert.equal(page1.nextCursor, 12);
    assert.equal(page2.packages.length, 12);
    assert.equal(page2.nextCursor, 24);
    assert.equal(page3.packages.length, 7);
    assert.equal(page3.nextCursor, null);

    // Approved HD photo matching & deduplication
    const photoResult = homeService.matchApprovedPhotos(
      [
        { role: 'hero', scopeId: 'ni-hp-manali' },
        { role: 'card', scopeId: 'ni-hp-manali' },
        { role: 'card', scopeId: 'ni-hp-shimla' },
      ],
      [
        { contentId: 'c1', url: 'https://img.example/1.jpg', scopeIds: ['ni-hp-manali'], width: 2048, height: 1152, verified: true, rights: true, decoded: true },
        { contentId: 'c2', url: 'https://img.example/2.jpg', scopeIds: ['ni-hp-manali'], width: 1600, height: 900, verified: true, rights: true, decoded: true },
      ]
    );
    assert.equal(photoResult.ready.length, 2);
    assert.equal(photoResult.pending.length, 1);
    assert.equal(photoResult.pending[0].scopeId, 'ni-hp-shimla');
  } finally {
    WorldLocation.estimatedDocumentCount = origWorldCount;
    WorldLocation.find = origWorldFind;
    Destination.find = origDestFind;
    Package.find = origPkgFind;
    AiGeneratedPackage.find = origAiFind;
  }
});
