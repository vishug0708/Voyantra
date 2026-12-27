import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { pipeline } from 'stream/promises';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import axios from 'axios';
import AdmZip from 'adm-zip';
import mongoose, {
  AiDailyQuota,
  AiGeneratedPackage,
  AiGenerationLock,
  Destination,
  Package,
  Offer,
  TravelCategory,
  WikimediaImageCache,
  Wishlist,
  WorldLocation,
  connectMongo,
  closeDatabasePool,
} from '../config/database.js';

const require = createRequire(import.meta.url);
const voyantraAi = require('../voyantra-ai/index.cjs');

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const normalizeLocationText = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const DESTINATION_ALIASES = {
  doha: 'qatar',
  'havelock island': 'andaman',
  'swaraj dweep': 'andaman',
  phuket: 'thailand',
  krabi: 'thailand',
  bangkok: 'thailand',
  ubud: 'bali',
  denpasar: 'bali',
  kuta: 'bali',
  interlaken: 'switzerland',
  zurich: 'switzerland',
  male: 'maldives',
  alleppey: 'kerala',
  alappuzha: 'kerala',
  leh: 'ladakh',
  srinagar: 'kashmir',
  jaipur: 'rajasthan',
  udaipur: 'rajasthan',
};

const SUGGESTION_CACHE = new Map();
const SUGGESTION_TTL_MS = 60 * 1000;
const SUGGESTION_MAX_KEYS = 200;

const getCachedSuggestions = (key) => {
  const hit = SUGGESTION_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    SUGGESTION_CACHE.delete(key);
    return null;
  }
  return hit.value;
};

const setCachedSuggestions = (key, value) => {
  if (SUGGESTION_CACHE.size >= SUGGESTION_MAX_KEYS) {
    const oldest = SUGGESTION_CACHE.keys().next().value;
    if (oldest !== undefined) SUGGESTION_CACHE.delete(oldest);
  }
  SUGGESTION_CACHE.set(key, { value, expiresAt: Date.now() + SUGGESTION_TTL_MS });
};

const ACTIVE_MATCH = {
  $or: [{ isActive: true }, { is_active: 1 }, { is_active: true }],
};

const getRawCollection = (name) => mongoose.connection?.db?.collection(name) || null;

const findFromModelOrRaw = async (Model, rawCollectionName, filter = {}, sort = {}, limit = 0) => {
  const modelCount = await Model.estimatedDocumentCount().catch(() => 0);
  if (modelCount > 0) {
    let q = Model.find(filter);
    if (Object.keys(sort).length) q = q.sort(sort);
    if (limit > 0) q = q.limit(limit);
    return q.lean();
  }

  const rawCol = getRawCollection(rawCollectionName);
  if (!rawCol) return [];
  let cursor = rawCol.find(filter);
  if (Object.keys(sort).length) cursor = cursor.sort(sort);
  if (limit > 0) cursor = cursor.limit(limit);
  return cursor.toArray();
};

const enrichPackages = async (packages, userId = null) => {
  if (!packages.length) return [];

  const numericDestIds = Array.from(
    new Set(packages.map((p) => p.destination_id ?? p.legacyDestinationId).filter((v) => v !== null && v !== undefined))
  );
  const destMap = new Map();
  if (numericDestIds.length) {
    const destDocs = await findFromModelOrRaw(Destination, 'destinations', {
      $or: [{ id: { $in: numericDestIds } }, { legacyId: { $in: numericDestIds } }],
    });
    for (const d of destDocs) {
      const key = d.id ?? d.legacyId;
      if (key !== undefined && key !== null) destMap.set(Number(key), d);
    }
  }

  const numericPkgIds = packages.map((p) => p.id ?? p.legacyId).filter((v) => v !== null && v !== undefined);
  const incMap = new Map();
  const rawIncCol = getRawCollection('package_inclusions');
  if (rawIncCol && numericPkgIds.length) {
    const incRows = await rawIncCol
      .find({
        package_id: { $in: numericPkgIds },
        $or: [{ is_included: 1 }, { is_included: true }, { isIncluded: true }],
      })
      .toArray();
    for (const inc of incRows) {
      const pid = Number(inc.package_id);
      if (!incMap.has(pid)) incMap.set(pid, []);
      incMap.get(pid).push({
        inclusion_type: inc.inclusion_type || inc.inclusionType || 'other',
        label: inc.label,
        details: inc.details || null,
      });
    }
  }

  let wishlistedKeys = new Set();
  if (userId) {
    const keys = packages.flatMap((p) => [
      String(p.packageId || ''),
      String(p.id || ''),
      String(p.legacyId || ''),
    ]).filter(Boolean);
    const wl = await Wishlist.find({ userId, packageKey: { $in: keys } })
      .select('packageKey')
      .lean()
      .catch(() => []);
    wishlistedKeys = new Set(wl.map((w) => String(w.packageKey)));
  }

  return packages.map((pkg) => {
    const numId = pkg.id ?? pkg.legacyId;
    const destObj = destMap.get(Number(pkg.destination_id ?? pkg.legacyDestinationId));
    const embeddedInc = Array.isArray(pkg.inclusions)
      ? pkg.inclusions.filter((i) => i.isIncluded !== false && i.is_included !== 0)
      : [];
    const joinedInc = numId !== undefined ? incMap.get(Number(numId)) || [] : [];
    const inclusions = embeddedInc.length ? embeddedInc : joinedInc;
    const idVal = pkg.legacyId ?? pkg.id ?? pkg.packageId ?? String(pkg._id);

    return {
      id: idVal,
      packageId: pkg.packageId || pkg.slug || String(idVal),
      title: pkg.title,
      slug: pkg.slug,
      subtitle: pkg.subtitle || null,
      description: pkg.description || null,
      region: pkg.region || destObj?.region || 'india',
      trip_style: pkg.tripStyle || pkg.trip_style || 'Adventure',
      duration_days: Number(pkg.duration?.days ?? pkg.duration_days ?? 1),
      duration_nights: Number(pkg.duration?.nights ?? pkg.duration_nights ?? 0),
      duration_label: pkg.duration?.label || pkg.duration_label || '',
      base_price: Number(pkg.pricing?.adultPrice ?? pkg.base_price ?? 0),
      currency: pkg.pricing?.currency || pkg.currency || 'INR',
      hero_image_url: pkg.heroImageUrl || pkg.hero_image_url || null,
      destination_name: pkg.destinationName || pkg.destination_name || destObj?.name || '',
      destination_slug: pkg.destinationSlug || pkg.destination_slug || destObj?.slug || '',
      country: pkg.country || destObj?.country || 'India',
      rating: Number(pkg.rating || 4.8),
      reviews_count: Number(pkg.reviewCount ?? pkg.reviews_count ?? 0),
      inclusions,
      isWishlisted:
        wishlistedKeys.has(String(pkg.packageId || '')) ||
        wishlistedKeys.has(String(idVal)),
    };
  });
};

export const getHomeData = async (userId = null) => {
  const [categoriesRaw, trendingRaw, featuredDestinationsRaw, offersRaw] = await Promise.all([
    findFromModelOrRaw(TravelCategory, 'travel_categories', ACTIVE_MATCH, { displayOrder: 1, display_order: 1 }, 6),
    findFromModelOrRaw(
      Package,
      'tour_packages',
      { $and: [ACTIVE_MATCH, { $or: [{ isTrending: true }, { is_trending: 1 }, { is_trending: true }] }] },
      { trendingOrder: 1, trending_order: 1, legacyId: 1, id: 1 },
      3
    ),
    findFromModelOrRaw(
      Destination,
      'destinations',
      { $and: [ACTIVE_MATCH, { $or: [{ isFeatured: true }, { is_featured: 1 }, { is_featured: true }] }] },
      { displayOrder: 1, display_order: 1 },
      5
    ),
    findFromModelOrRaw(Offer, 'offers', ACTIVE_MATCH, { createdAt: -1, id: -1 }, 1),
  ]);

  const trendingPackages = await enrichPackages(trendingRaw, userId);
  const activeOfferRaw = offersRaw[0] || null;

  return {
    hero: {
      headlineLine1: 'Your Journey,',
      headlineLine2: 'Your Way.',
      subtitle: 'Discover India and beyond.',
      locationLabel: 'Alleppey, Kerala',
      imageUrl: '/images/hero-kerala.jpg',
    },
    categories: categoriesRaw.map((c) => ({
      id: c.legacyId ?? c.id ?? String(c._id),
      name: c.name,
      slug: c.slug,
      icon_key: c.iconKey || c.icon_key,
      bg_color: c.bgColor || c.bg_color || null,
      description: c.description || null,
    })),
    trendingPackages,
    featuredDestinations: featuredDestinationsRaw.map((d) => ({
      id: d.legacyId ?? d.id ?? String(d._id),
      name: d.name,
      slug: d.slug,
      country: d.country,
      region: d.region,
      short_tagline: d.shortTagline || d.short_tagline || null,
      image_url: d.imageUrl || d.image_url || null,
      display_order: d.displayOrder ?? d.display_order ?? 0,
    })),
    activeOffer: activeOfferRaw
      ? {
          id: activeOfferRaw.legacyId ?? activeOfferRaw.id ?? String(activeOfferRaw._id),
          title: activeOfferRaw.title,
          promo_code: activeOfferRaw.code || activeOfferRaw.promo_code,
          discount_type: activeOfferRaw.discountType || activeOfferRaw.discount_type,
          discount_value: activeOfferRaw.discountValue ?? activeOfferRaw.discount_value,
          max_discount: activeOfferRaw.maxDiscount ?? activeOfferRaw.max_discount,
          valid_from: activeOfferRaw.validFrom || activeOfferRaw.valid_from,
          valid_until: activeOfferRaw.validTo || activeOfferRaw.valid_until,
        }
      : null,
  };
};

export const getTrendingPackages = async ({ region = 'all', userId = null } = {}) => {
  const normalizedRegion = String(region || 'all').toLowerCase();
  const filter = { ...ACTIVE_MATCH };
  if (normalizedRegion === 'india' || normalizedRegion === 'international') {
    filter.region = normalizedRegion;
  }

  const rows = await findFromModelOrRaw(
    Package,
    'tour_packages',
    filter,
    { isTrending: -1, is_trending: -1, trendingOrder: 1, trending_order: 1, legacyId: 1, id: 1 },
    3
  );

  return enrichPackages(rows, userId);
};

export const getDestinationSuggestions = async (q = '') => {
  const clean = String(q || '').trim().slice(0, 64);
  const normQ = normalizeLocationText(clean);
  const cacheKey = normQ || '__default__';
  const cached = getCachedSuggestions(cacheKey);
  if (cached) return cached;

  const rx = clean ? new RegExp(escapeRegex(clean), 'i') : null;
  const normRx = normQ ? new RegExp(escapeRegex(normQ), 'i') : null;

  const destFilter = rx
    ? {
        $and: [
          ACTIVE_MATCH,
          {
            $or: [{ name: rx }, { country: rx }, { slug: rx }],
          },
        ],
      }
    : ACTIVE_MATCH;

  const destRows = await findFromModelOrRaw(
    Destination,
    'destinations',
    destFilter,
    { displayOrder: 1, display_order: 1, id: 1 },
    12
  );

  // Also check WorldLocation when query is provided or when fetching popular worldwide entries
  const worldFilter = normRx
    ? {
        isActive: true,
        $or: [
          { normalizedName: normRx },
          { alternateNames: normRx },
          { country: rx },
          { state: rx },
        ],
      }
    : { isActive: true, locationType: 'country' };

  const worldCount = await WorldLocation.estimatedDocumentCount().catch(() => 0);
  let worldRows = [];
  if (worldCount > 0) {
    worldRows = await WorldLocation.find(worldFilter)
      .sort({ population: -1 })
      .limit(normQ ? 25 : 8)
      .lean()
      .catch(() => []);
  }

  const destNamesLower = new Set(
    destRows.map((d) => normalizeLocationText(d.name)).filter(Boolean)
  );

  const combined = [];
  const seenKeys = new Set();

  for (const d of destRows) {
    const nName = normalizeLocationText(d.name);
    const nCountry = normalizeLocationText(d.country || 'India');
    const dedupeKey = `${nName}||${nCountry}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const isExact = Boolean(normQ && (nName === normQ || normalizeLocationText(d.slug) === normQ));
    const isPrefix = Boolean(normQ && nName.startsWith(normQ));
    const score =
      (isExact ? 10000 : 0) +
      5000 + // Existing Voyantra package destination boost
      (isPrefix ? 1200 : 0) +
      (nCountry === normQ ? 400 : 0);

    combined.push({
      _score: score,
      id: d.legacyId ?? d.id ?? String(d._id),
      locationId: `dest-${d.legacyId ?? d.id ?? String(d._id)}`,
      name: d.name,
      displayName: d.country ? `${d.name}, ${d.country}` : d.name,
      slug: d.slug,
      country: d.country || 'India',
      countryCode: (d.country || 'India').toLowerCase() === 'india' ? 'IN' : '',
      state: d.state || '',
      locationType: d.locationType || (d.region === 'international' && nName === nCountry ? 'country' : 'city'),
      coordinates: null,
      hasPackages: true,
      image_url: d.imageUrl || d.image_url || null,
    });
  }

  for (const w of worldRows) {
    const nName = normalizeLocationText(w.name);
    const nState = normalizeLocationText(w.state);
    const nCountry = normalizeLocationText(w.country);
    const cc = String(w.countryCode || '').toUpperCase();
    const dedupeKey =
      w.locationType === 'city' ? `${nName}|${nState}|${cc}` : `${nName}||${nCountry}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const aliasResolved = DESTINATION_ALIASES[nName];
    const hasPackages = destNamesLower.has(nName) || Boolean(aliasResolved);
    const isExact = Boolean(
      normQ &&
        (nName === normQ ||
          (Array.isArray(w.alternateNames) && w.alternateNames.includes(normQ)))
    );
    const isPrefix = Boolean(normQ && nName.startsWith(normQ));
    const isCountryOrStateMatch = Boolean(
      normQ && (nCountry.startsWith(normQ) || nState.startsWith(normQ))
    );
    const popScore = Math.min(999, Math.round(Math.log10(Math.max(10, Number(w.population || 10))) * 80));

    const score =
      (isExact ? 10000 : 0) +
      (hasPackages ? 4500 : 0) +
      (isPrefix ? 1200 : 0) +
      (isCountryOrStateMatch ? 300 : 0) +
      (w.locationType === 'country' ? 200 : w.locationType === 'state' ? 100 : 0) +
      popScore;

    const subLabel =
      w.locationType === 'country' || nName === nCountry
        ? w.country
        : [w.state, w.country].filter((part) => part && normalizeLocationText(part) !== nName).join(', ');

    combined.push({
      _score: score,
      id: w.locationId,
      locationId: w.locationId,
      geonameId: w.geonameId,
      name: w.name,
      displayName: w.locationType === 'country' || nName === nCountry ? w.name : subLabel ? `${w.name}, ${subLabel}` : w.name,
      slug: normalizeLocationText(w.name).replace(/\s+/g, '-'),
      country: w.country,
      countryCode: cc,
      state: w.state || '',
      locationType: w.locationType,
      coordinates:
        typeof w.latitude === 'number' && typeof w.longitude === 'number'
          ? { lat: w.latitude, lng: w.longitude }
          : null,
      hasPackages,
      image_url: null,
    });
  }

  combined.sort((a, b) => b._score - a._score);
  const result = combined.slice(0, 10).map(({ _score, ...item }) => item);
  setCachedSuggestions(cacheKey, result);
  return result;
};

export const searchPackages = async ({
  destination = '',
  country = '',
  countryCode = '',
  locationType = '',
  tripStyle = '',
  category = '',
  region = '',
  days = '',
  userId = null,
} = {}) => {
  const andConditions = [ACTIVE_MATCH];

  if (region && ['india', 'international'].includes(String(region).toLowerCase())) {
    andConditions.push({ region: String(region).toLowerCase() });
  }

  if (days && Number(days) > 0) {
    const numDays = Number(days);
    andConditions.push({
      $or: [{ 'duration.days': numDays }, { duration_days: numDays }],
    });
  }

  if (tripStyle && !/^any(\s+style)?$/i.test(String(tripStyle).trim())) {
    const styleRx = new RegExp(escapeRegex(String(tripStyle).trim()), 'i');
    andConditions.push({
      $or: [{ tripStyle: styleRx }, { trip_style: styleRx }, { themes: styleRx }],
    });
  }

  if (destination && String(destination).trim()) {
    const cleanDest = String(destination).trim();
    const normDest = normalizeLocationText(cleanDest);
    const aliasTarget = DESTINATION_ALIASES[normDest];
    const effectiveTerms = Array.from(
      new Set([cleanDest, ...(aliasTarget ? [aliasTarget] : [])])
    );
    const destOr = [];

    for (const term of effectiveTerms) {
      const rx = new RegExp(escapeRegex(term), 'i');
      const slugVal = normalizeLocationText(term).replace(/\s+/g, '-');
      destOr.push(
        { destinationName: rx },
        { destination_name: rx },
        { destinationSlug: slugVal },
        { destination_slug: slugVal },
        { title: rx }
      );
    }

    if (String(locationType).toLowerCase() === 'country' || (country && normalizeLocationText(country) === normDest)) {
      const countryRx = new RegExp(escapeRegex(country || cleanDest), 'i');
      destOr.push({ country: countryRx });
      if (normalizeLocationText(country || cleanDest) === 'india' || String(countryCode).toUpperCase() === 'IN') {
        destOr.push({ region: 'india' });
      }
    }

    const matchingDests = await findFromModelOrRaw(Destination, 'destinations', {
      $or: effectiveTerms.flatMap((t) => [
        { name: new RegExp(escapeRegex(t), 'i') },
        { slug: normalizeLocationText(t).replace(/\s+/g, '-') },
        { country: new RegExp(escapeRegex(t), 'i') },
      ]),
    });
    const destObjIds = matchingDests.map((d) => d._id).filter(Boolean);
    const destNumericIds = matchingDests
      .map((d) => d.id ?? d.legacyId)
      .filter((v) => v !== undefined && v !== null);

    if (destObjIds.length) destOr.push({ destinationId: { $in: destObjIds } });
    if (destNumericIds.length) {
      destOr.push({ destination_id: { $in: destNumericIds } }, { legacyDestinationId: { $in: destNumericIds } });
    }

    andConditions.push({ $or: destOr });
  }

  if (category && String(category).trim()) {
    const catRx = new RegExp(escapeRegex(String(category).trim()), 'i');
    andConditions.push({
      $or: [{ tripStyle: catRx }, { trip_style: catRx }, { themes: catRx }],
    });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const rows = await findFromModelOrRaw(
    Package,
    'tour_packages',
    filter,
    { isTrending: -1, is_trending: -1, trendingOrder: 1, trending_order: 1, legacyId: 1, id: 1 },
    50
  );

  return enrichPackages(rows, userId);
};

const KNOWN_LOCAL_DEST_IMAGES = new Set([
  'goa', 'kashmir', 'dubai', 'switzerland', 'maldives', 'bali',
  'ladakh', 'jaipur', 'kerala', 'manali', 'singapore', 'thailand',
  'vietnam', 'qatar', 'abu-dhabi', 'fujairah', 'andaman',
]);

const VARIED_LOCAL_FALLBACK_IMAGES = [
  '/images/voyantra/heroes/tour-packages.webp',
  '/images/voyantra/heroes/destinations.webp',
  '/images/voyantra/heroes/hotels.webp',
  '/images/voyantra/heroes/local-guides.webp',
  '/images/voyantra/heroes/offers.webp',
  '/images/voyantra/destinations/interlaken.webp',
];

const WIKIMEDIA_ENDPOINT = 'https://commons.wikimedia.org/w/api.php';
const WIKIMEDIA_USER_AGENT =
  'VoyantraTravelPlatform/1.0 (https://voyantra-self.vercel.app; contact@voyantra.in)';
const REJECTED_FILE_PATTERN =
  /(?:^|[^a-z0-9])(map|diagram|flag|logo|coat[_ ]of[_ ]arms|seal|emblem|chart|plan|blueprint|scan|document|passport|ticket|signature|icon|locator|svg|stamp)(?:$|[^a-z0-9])/i;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const COMPATIBLE_LICENSE_PATTERN =
  /(cc[\s-]*(by|by-sa|0)|cc0|public[\s-]*domain|pdm|creative commons)/i;

let lastWikimediaCallAt = 0;

const stripHtmlTags = (html) =>
  String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const buildWikimediaWidthUrl = (thumbUrl, origUrl, origWidth, targetWidth) => {
  if (!origWidth || origWidth <= targetWidth) return origUrl;
  if (thumbUrl && /\/\d+px-/.test(thumbUrl)) {
    return thumbUrl.replace(/\/\d+px-/, `/${targetWidth}px-`);
  }
  return origUrl;
};

export const searchWikimediaImages = async (
  query,
  { minWidth = 1000, limit = 10, fetchImpl = null } = {}
) => {
  const cleanQuery = String(query || '').trim().slice(0, 120);
  if (!cleanQuery) return [];
  const normKey = normalizeLocationText(cleanQuery);

  // 1. Check MongoDB cache first (7-day TTL)
  const cached = await WikimediaImageCache.findById(normKey).lean().catch(() => null);
  if (cached && cached.expiresAt > new Date() && Array.isArray(cached.images)) {
    return cached.images.slice(0, limit);
  }

  // 2. Throttle calls to respect Wikimedia rate limits (min 250ms spacing)
  const now = Date.now();
  const waitMs = Math.max(0, 250 - (now - lastWikimediaCallAt));
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastWikimediaCallAt = Date.now();

  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '25',
    gsrsearch: `${cleanQuery} filetype:bitmap`,
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata|sha1',
    iiurlwidth: '1920',
  });

  const url = `${WIKIMEDIA_ENDPOINT}?${params.toString()}`;
  let data = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      if (fetchImpl) {
        const res = await fetchImpl(url, {
          headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
        });
        if (res.status === 429 || res.status === 503) {
          throw new Error(`wikimedia_http_${res.status}`);
        }
        if (!res.ok) return [];
        data = await res.json();
      } else {
        const res = await axios.get(url, {
          headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
          timeout: 8000,
        });
        data = res.data;
      }
      break;
    } catch (err) {
      if (attempt === 2) {
        console.warn(`[Wikimedia] Search failed for "${cleanQuery}": ${err.message}`);
        return [];
      }
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }

  const pages = Object.values(data?.query?.pages || {});
  const seenPageIds = new Set();
  const seenSha1 = new Set();
  const seenUrls = new Set();
  const validated = [];

  for (const page of pages) {
    const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
    if (!info) continue;

    const pageId = Number(page.pageid || 0);
    const title = String(page.title || '');
    const origUrl = String(info.url || '').trim();
    const thumbUrl = String(info.thumburl || '').trim();
    const mime = String(info.mime || '').toLowerCase();
    const width = Number(info.width || 0);
    const height = Number(info.height || 0);
    const sha1 = String(info.sha1 || '').trim();

    if (!origUrl || !ALLOWED_MIME_TYPES.has(mime)) continue;
    if (REJECTED_FILE_PATTERN.test(title) || REJECTED_FILE_PATTERN.test(origUrl)) continue;
    if (width < minWidth || height < 550 || width <= height) continue;

    const meta = info.extmetadata || {};
    const license = stripHtmlTags(meta.LicenseShortName?.value || meta.License?.value || '');
    if (!license || !COMPATIBLE_LICENSE_PATTERN.test(license)) continue;

    const photographer = stripHtmlTags(meta.Artist?.value || meta.Credit?.value || 'Wikimedia Commons Contributor');
    const licenseUrl = String(meta.LicenseUrl?.value || '').trim();
    const sourcePageUrl = String(info.descriptionurl || `https://commons.wikimedia.org/?curid=${pageId}`).trim();

    if (pageId && seenPageIds.has(pageId)) continue;
    if (sha1 && seenSha1.has(sha1)) continue;
    if (seenUrls.has(origUrl)) continue;
    if (pageId) seenPageIds.add(pageId);
    if (sha1) seenSha1.add(sha1);
    seenUrls.add(origUrl);

    validated.push({
      pageId,
      title,
      sha1,
      canonicalUrl: origUrl,
      url: origUrl,
      thumbUrl: thumbUrl || origUrl,
      cardUrl: buildWikimediaWidthUrl(thumbUrl, origUrl, width, 1280),
      galleryUrl: buildWikimediaWidthUrl(thumbUrl, origUrl, width, 1920),
      heroUrl: buildWikimediaWidthUrl(thumbUrl, origUrl, width, 2560),
      fullscreenUrl: origUrl,
      width,
      height,
      mime,
      photographer,
      license,
      licenseUrl,
      sourcePageUrl,
    });
  }

  if (validated.length > 0) {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await WikimediaImageCache.findOneAndUpdate(
      { _id: normKey },
      { $set: { query: cleanQuery, images: validated, expiresAt } },
      { upsert: true }
    ).catch(() => null);
  }

  return validated.slice(0, limit);
};

const resolveDestinationImagesForPackage = async ({
  destination,
  country = '',
  imageSearchQuery = '',
  attractions = [],
  index = 0,
  usedKeys = new Set(),
  fetchImpl = null,
}) => {
  const slug = normalizeLocationText(destination).replace(/\s+/g, '-');
  const localDestUrl = KNOWN_LOCAL_DEST_IMAGES.has(slug)
    ? `/images/voyantra/destinations/${slug}.webp`
    : null;

  const queries = Array.from(
    new Set(
      [
        imageSearchQuery,
        attractions[0] ? `${destination} ${attractions[0]}` : '',
        `${destination} ${country}`.trim(),
      ].filter(Boolean)
    )
  );

  const candidates = [];
  for (const q of queries) {
    const found = await searchWikimediaImages(q, { minWidth: 1000, limit: 12, fetchImpl });
    for (const img of found) {
      candidates.push(img);
    }
    if (candidates.length >= 10) break;
  }

  const isUnused = (img) =>
    !usedKeys.has(`pid:${img.pageId}`) &&
    !usedKeys.has(`sha:${img.sha1}`) &&
    !usedKeys.has(`url:${img.canonicalUrl}`);

  const markUsed = (img) => {
    if (img.pageId) usedKeys.add(`pid:${img.pageId}`);
    if (img.sha1) usedKeys.add(`sha:${img.sha1}`);
    if (img.canonicalUrl) usedKeys.add(`url:${img.canonicalUrl}`);
  };

  let primaryMeta = null;
  let primaryUrl = localDestUrl && index === 0 ? localDestUrl : null;

  if (!primaryUrl) {
    const picked = candidates.find(isUnused) || candidates[0] || null;
    if (picked) {
      markUsed(picked);
      primaryUrl = picked.cardUrl || picked.url;
      primaryMeta = {
        photographer: picked.photographer,
        license: picked.license,
        licenseUrl: picked.licenseUrl,
        sourcePageUrl: picked.sourcePageUrl,
        sha1: picked.sha1,
        pageId: picked.pageId,
        width: picked.width,
        height: picked.height,
      };
    } else if (localDestUrl) {
      primaryUrl = localDestUrl;
    } else {
      primaryUrl = VARIED_LOCAL_FALLBACK_IMAGES[index % VARIED_LOCAL_FALLBACK_IMAGES.length];
    }
  }

  // Build 6-10 distinct gallery images without ever repeating a single photo
  const gallerySeen = new Set();
  const gallery = [];
  for (const img of candidates) {
    const key = img.sha1 || img.canonicalUrl;
    if (gallerySeen.has(key)) continue;
    gallerySeen.add(key);
    gallery.push({
      url: img.galleryUrl || img.url,
      thumbUrl: img.thumbUrl,
      fullscreenUrl: img.fullscreenUrl || img.url,
      alt: `${destination} — ${img.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '')}`,
      photographer: img.photographer,
      license: img.license,
      licenseUrl: img.licenseUrl,
      sourcePageUrl: img.sourcePageUrl,
      sha1: img.sha1,
      pageId: img.pageId,
      width: img.width,
      height: img.height,
    });
    if (gallery.length >= 10) break;
  }

  return { primaryUrl, primaryMeta, gallery };
};

const LARGE_TOURISM_COUNTRIES = new Set([
  'IN', 'US', 'CA', 'AU', 'FR', 'IT', 'ES', 'JP', 'NZ', 'CH', 'TH', 'ID', 'GB', 'DE', 'CN', 'BR',
]);
const MEDIUM_TOURISM_COUNTRIES = new Set([
  'AE', 'VN', 'MY', 'TR', 'GR', 'PT', 'AT', 'NL', 'KR', 'ZA', 'EG', 'MX', 'PE', 'LK', 'NP',
]);

export const computeDynamicPackageTarget = (resolvedLoc) => {
  const cc = String(resolvedLoc?.countryCode || '').toUpperCase();
  const isCountry = String(resolvedLoc?.locationType || '').toLowerCase() === 'country';
  if (!isCountry) return 12;
  if (LARGE_TOURISM_COUNTRIES.has(cc)) return 18;
  if (MEDIUM_TOURISM_COUNTRIES.has(cc)) return 14;
  return 12;
};

export const buildPackageSemanticSignature = (pkg) => {
  const titleKey = normalizeLocationText(pkg.title || pkg.slug || pkg.id);
  const days = Number(pkg.duration_days || pkg.days || 0);
  const attrs = Array.isArray(pkg.attractions)
    ? pkg.attractions.map(normalizeLocationText).filter(Boolean).sort().slice(0, 3).join('|')
    : '';
  return attrs ? `${days}d:${attrs}` : titleKey;
};

export const formatLocationDisplayLabel = (loc) => {
  const name = String(loc?.name || '').trim();
  const country = String(loc?.country || '').trim();
  const nName = normalizeLocationText(name);
  const nCountry = normalizeLocationText(country);
  if (
    !country ||
    String(loc?.locationType || '').toLowerCase() === 'country' ||
    nName === nCountry
  ) {
    return name || country;
  }
  return `${name}, ${country}`;
};

const titleCaseDestination = (str) =>
  String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');

const formatAiPackageForSearch = (doc) => ({
  id: doc.packageId,
  packageId: doc.packageId,
  title: doc.title,
  slug: doc.slug,
  subtitle: doc.description || null,
  description: doc.description || null,
  region: String(doc.countryCode || '').toUpperCase() === 'IN' ? 'india' : 'international',
  trip_style: doc.category || 'City Explorer',
  themes: Array.isArray(doc.themes) ? doc.themes : [],
  duration_days: Number(doc.days || 4),
  duration_nights: Number(doc.nights ?? 3),
  duration_label: `${doc.days}D/${doc.nights}N`,
  base_price: Number(doc.estimatedPricePerAdult || 0),
  currency: doc.currency || 'INR',
  hero_image_url: doc.imageUrl || '/images/voyantra/heroes/tour-packages.webp',
  imageMeta: doc.imageMeta || null,
  gallery: Array.isArray(doc.gallery) ? doc.gallery : [],
  destination_name: doc.destination,
  destination_slug: normalizeLocationText(doc.destination).replace(/\s+/g, '-'),
  country: doc.country,
  countryCode: doc.countryCode || '',
  attractions: Array.isArray(doc.attractions) ? doc.attractions : [],
  suggestedHotelCategory: Number(doc.suggestedHotelCategory || 3),
  inclusions: (doc.suggestedInclusions || []).map((label) => ({ inclusion_type: 'other', label })),
  exclusions: Array.isArray(doc.suggestedExclusions) ? doc.suggestedExclusions : [],
  activities: Array.isArray(doc.activities) ? doc.activities : [],
  rating: null,
  reviews_count: 0,
  source: 'AI_GENERATED',
  isBookable: false,
  generatedAt: doc.generatedAt || doc.createdAt,
});

export const searchOrGenerateDestinationPackages = async ({
  destination = '',
  country = '',
  countryCode = '',
  locationType = '',
  locationId = '',
  travelDate = '',
  tripStyle = '',
  category = '',
  region = '',
  days = '',
  userId = null,
  generatorImpl = null,
} = {}) => {
  const cleanDest = String(destination || '').trim().replace(/\s+/g, ' ');
  console.log(`[PackageSearch] Destination: ${cleanDest || '(empty)'}`);

  if (!cleanDest) {
    return {
      packages: [],
      source: 'unknown_destination',
      generationStatus: 'unknown_destination',
      generationRequired: false,
    };
  }

  // 1. Resolve valid destination across destinations and world_locations
  const normDest = normalizeLocationText(cleanDest);
  let resolvedLoc = null;
  if (locationId && String(locationId).startsWith('geo-')) {
    resolvedLoc = await WorldLocation.findOne({ locationId: String(locationId), isActive: true }).lean();
  }
  if (!resolvedLoc) {
    const destOr = [
      { name: new RegExp(`^${escapeRegex(cleanDest)}$`, 'i') },
      { slug: normDest.replace(/\s+/g, '-') },
    ];
    if (locationId && /^dest-\d+$/i.test(String(locationId))) {
      const numId = Number(String(locationId).replace(/^dest-/i, ''));
      destOr.push({ id: numId }, { legacyId: numId });
    }
    const destDoc = await findFromModelOrRaw(Destination, 'destinations', { $or: destOr });
    if (destDoc[0]) {
      resolvedLoc = {
        locationId: `dest-${destDoc[0].legacyId ?? destDoc[0].id ?? String(destDoc[0]._id)}`,
        name: destDoc[0].name,
        country: destDoc[0].country || country || 'India',
        countryCode: (destDoc[0].country || '').toLowerCase() === 'india' ? 'IN' : countryCode || '',
        locationType: locationType || 'city',
      };
    }
  }
  if (!resolvedLoc) {
    const wlQuery = {
      isActive: true,
      $or: [{ normalizedName: normDest }, { alternateNames: normDest }],
    };
    if (country) wlQuery.country = new RegExp(`^${escapeRegex(country)}$`, 'i');
    resolvedLoc = await WorldLocation.findOne(wlQuery).sort({ population: -1 }).lean();
  }
  if (!resolvedLoc && country) {
    resolvedLoc = {
      locationId: locationId || `loc-${normDest.replace(/\s+/g, '-')}`,
      name: titleCaseDestination(cleanDest),
      country: titleCaseDestination(country),
      countryCode: String(countryCode || '').toUpperCase(),
      locationType: locationType || 'city',
    };
  }

  console.log(`[PackageSearch] Resolved location ID: ${resolvedLoc?.locationId || 'unresolved'}`);

  // 2. Search existing catalog packages (ignoring restrictive style filter if none match)
  const catalogPackages = await searchPackages({
    destination: resolvedLoc?.name || cleanDest,
    country: resolvedLoc?.country || country,
    countryCode: resolvedLoc?.countryCode || countryCode,
    locationType: resolvedLoc?.locationType || locationType,
    tripStyle,
    category,
    region,
    days,
    userId,
  });
  console.log(`[PackageSearch] Existing packages count: ${catalogPackages.length}`);

  const hasRestrictiveFilter = Boolean(
    (days && Number(days) > 0) || (category && String(category).trim())
  );
  if (hasRestrictiveFilter) {
    return {
      packages: catalogPackages,
      source: catalogPackages.length ? 'catalog' : 'filtered_empty',
      generationStatus: 'not_needed',
      generationRequired: false,
      resolvedDestination: resolvedLoc?.name || titleCaseDestination(cleanDest),
      resolvedCountry: resolvedLoc?.country || country,
      resolvedCountryCode: resolvedLoc?.countryCode || countryCode,
      resolvedLocationType: resolvedLoc?.locationType || locationType,
      resolvedLocationId: resolvedLoc?.locationId || locationId,
    };
  }

  if (!resolvedLoc) {
    console.log('[PackageSearch] Error reason: unknown_destination');
    return {
      packages: catalogPackages,
      source: catalogPackages.length ? 'catalog' : 'unknown_destination',
      generationStatus: catalogPackages.length ? 'not_needed' : 'unknown_destination',
      generationRequired: false,
      resolvedDestination: titleCaseDestination(cleanDest),
    };
  }

  // Bypass Gemini generation, AI cache replacement, minimum count enforcement, and Wikimedia fetching
  // for the 9 manually curated destinations, keeping any existing AI records intact in MongoDB.
  const MANUAL_CURATED_KEYS = new Set([
    'abu dhabi',
    'bali',
    'dubai',
    'fujairah',
    'goa',
    'qatar',
    'doha',
    'singapore',
    'thailand',
    'vietnam',
  ]);
  const locNorm = normalizeLocationText(resolvedLoc.name);
  const rawNorm = normalizeLocationText(cleanDest);
  const isManualCuratedTarget =
    resolvedLoc.locationId === 'geo-292223' ||
    resolvedLoc.locationId === 'dest-3' ||
    MANUAL_CURATED_KEYS.has(locNorm) ||
    Array.from(MANUAL_CURATED_KEYS).some((k) => rawNorm === k || rawNorm.startsWith(`${k} `));
  if (isManualCuratedTarget) {
    return {
      packages: catalogPackages,
      source: catalogPackages.length ? 'catalog' : 'curated_reference',
      generationStatus: 'not_needed',
      generationRequired: false,
      resolvedDestination: resolvedLoc.name,
      resolvedCountry: resolvedLoc.country,
      resolvedCountryCode: resolvedLoc.countryCode,
      resolvedLocationType: resolvedLoc.locationType,
      resolvedLocationId: resolvedLoc.locationId,
    };
  }

  const activeModel = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
  const cacheKey = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        'v4.2',
        activeModel,
        resolvedLoc.locationId || normDest,
        resolvedLoc.countryCode || '',
        'INR',
      ])
    )
    .digest('hex');

  const now = new Date();
  // 3. Check MongoDB AI package cache
  const cachedDocs = await AiGeneratedPackage.find({
    cacheKey,
    expiresAt: { $gt: now },
  })
    .sort({ days: 1, estimatedPricePerAdult: 1 })
    .lean();

  const cachedFormatted = cachedDocs.map(formatAiPackageForSearch);
  console.log(`[PackageSearch] Cached suggestions count: ${cachedFormatted.length}`);

  const mergeAndDedupe = (baseList, extraList) => {
    const seenTitles = new Set();
    const seenSignatures = new Set();
    const out = [];
    for (const item of [...baseList, ...extraList]) {
      const tk = normalizeLocationText(item.title || item.slug || item.id);
      const sk = buildPackageSemanticSignature(item);
      if (!tk || seenTitles.has(tk)) continue;
      if (sk && sk !== tk && seenSignatures.has(sk)) continue;
      seenTitles.add(tk);
      if (sk) seenSignatures.add(sk);
      out.push(item);
    }
    return out.slice(0, 24);
  };

  const targetCount = computeDynamicPackageTarget(resolvedLoc);
  let merged = mergeAndDedupe(catalogPackages, cachedFormatted);
  if (merged.length >= 6) {
    // If country target > merged.length and we have >= 6 already, top up asynchronously in background without blocking!
    if (
      merged.length < targetCount &&
      !generatorImpl &&
      process.env.GEMINI_API_KEY?.trim() &&
      String(process.env.AI_PACKAGE_GENERATION_ENABLED ?? 'true').toLowerCase() !== 'false'
    ) {
      const missing = Math.min(12, targetCount - merged.length);
      if (missing >= 4) {
        setImmediate(() => {
          voyantraAi
            .generateDestinationPackages({
              destination: resolvedLoc.name,
              country: resolvedLoc.country,
              locationType: resolvedLoc.locationType || 'city',
              count: missing,
              excludeTitles: merged.map((m) => m.title).filter(Boolean),
            })
            .then(async (bgGen) => {
              const cacheDays = Math.max(1, Number(process.env.AI_PACKAGE_CACHE_DAYS || 30));
              const expiresAt = new Date(Date.now() + cacheDays * 24 * 60 * 60 * 1000);
              const destSlug = normalizeLocationText(resolvedLoc.name).replace(/\s+/g, '-');
              const usedKeys = new Set();
              const bgDocs = [];
              for (let idx = 0; idx < bgGen.packages.length; idx += 1) {
                const p = bgGen.packages[idx];
                const titleSlug = normalizeLocationText(p.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
                const packageId = `ai-${destSlug}-${titleSlug}-${cacheKey.slice(0, 6)}-bg-${idx + 1}`;
                const { primaryUrl, primaryMeta, gallery } = await resolveDestinationImagesForPackage({
                  destination: resolvedLoc.name,
                  country: resolvedLoc.country,
                  imageSearchQuery: p.imageSearchQuery,
                  attractions: p.attractions || [],
                  index: merged.length + idx,
                  usedKeys,
                });
                bgDocs.push({
                  packageId,
                  cacheKey,
                  locationId: resolvedLoc.locationId || '',
                  destination: resolvedLoc.name,
                  normalizedDestination: normalizeLocationText(resolvedLoc.name),
                  country: resolvedLoc.country,
                  countryCode: resolvedLoc.countryCode || '',
                  locationType: resolvedLoc.locationType || 'city',
                  title: p.title,
                  slug: `${titleSlug}-bg-${idx + 1}`,
                  description: p.shortDescription,
                  days: p.days,
                  nights: p.nights,
                  category: p.category,
                  themes: p.themes,
                  locations: p.locations,
                  attractions: p.attractions,
                  suggestedHotelCategory: p.suggestedHotelCategory,
                  suggestedInclusions: p.suggestedInclusions,
                  suggestedExclusions: p.suggestedExclusions,
                  activities: p.activities,
                  estimatedPricePerAdult: p.estimatedPricePerAdult,
                  currency: 'INR',
                  imageSearchQuery: p.imageSearchQuery,
                  imageUrl: primaryUrl,
                  imageMeta: primaryMeta,
                  gallery,
                  source: 'AI_GENERATED',
                  isBookable: false,
                  generationVersion: 'v4.4',
                  generatedAt: new Date(),
                  expiresAt,
                });
              }
              if (bgDocs.length > 0) {
                await AiGeneratedPackage.bulkWrite(
                  bgDocs.map((d) => ({
                    updateOne: { filter: { cacheKey: d.cacheKey, slug: d.slug }, update: { $set: d }, upsert: true },
                  })),
                  { ordered: false }
                );
              }
            })
            .catch(() => {});
        });
      }
    }

    console.log(`[PackageSearch] Final package count: ${merged.length}`);
    return {
      packages: merged,
      source: catalogPackages.length && cachedFormatted.length ? 'merged' : catalogPackages.length ? 'catalog' : 'ai_cache',
      generationStatus: 'completed',
      generationRequired: false,
      resolvedDestination: resolvedLoc.name,
      resolvedCountry: resolvedLoc.country,
      resolvedCountryCode: resolvedLoc.countryCode,
      resolvedLocationType: resolvedLoc.locationType,
      resolvedLocationId: resolvedLoc.locationId,
    };
  }

  const genEnabled = String(process.env.AI_PACKAGE_GENERATION_ENABLED ?? 'true').toLowerCase() !== 'false';
  if (!genEnabled || (!generatorImpl && !process.env.GEMINI_API_KEY?.trim())) {
    console.log(`[PackageSearch] Final package count: ${merged.length}`);
    return {
      packages: merged,
      source: merged.length ? 'catalog' : 'ai_disabled',
      generationStatus: merged.length ? 'completed' : 'unavailable',
      generationRequired: merged.length === 0,
      resolvedDestination: resolvedLoc.name,
      resolvedCountry: resolvedLoc.country,
      resolvedCountryCode: resolvedLoc.countryCode,
      resolvedLocationType: resolvedLoc.locationType,
      resolvedLocationId: resolvedLoc.locationId,
    };
  }

  // 4. Acquire DB-backed generation lock to deduplicate simultaneous searches
  const lockExpiresAt = new Date(Date.now() + 90 * 1000);
  const existingLock = await AiGenerationLock.findById(cacheKey).lean().catch(() => null);
  if (existingLock && existingLock.status === 'in_progress' && existingLock.expiresAt > now) {
    return {
      packages: merged,
      source: 'ai_pending',
      generationStatus: 'in_progress',
      generationRequired: true,
      resolvedDestination: resolvedLoc.name,
      resolvedCountry: resolvedLoc.country,
      resolvedCountryCode: resolvedLoc.countryCode,
      resolvedLocationType: resolvedLoc.locationType,
      resolvedLocationId: resolvedLoc.locationId,
    };
  }

  await AiGenerationLock.findOneAndUpdate(
    { _id: cacheKey },
    { $set: { status: 'in_progress', startedAt: now, expiresAt: lockExpiresAt, errorMessage: null } },
    { upsert: true, returnDocument: 'after' }
  ).catch(() => null);

  try {
    const dailyLimit = Math.max(1, Number(process.env.AI_PACKAGE_DAILY_LIMIT || 50));
    const todayKey = new Date().toISOString().slice(0, 10);
    const quota = await AiDailyQuota.findOneAndUpdate(
      { _id: todayKey },
      { $inc: { count: 1 } },
      { upsert: true, returnDocument: 'after' }
    ).lean();

    if (Number(quota?.count || 0) > dailyLimit) {
      await AiGenerationLock.updateOne(
        { _id: cacheKey },
        { $set: { status: 'failed', errorMessage: 'daily_limit_reached' } }
      ).catch(() => null);
      console.log('[PackageSearch] Error reason: daily_limit_reached');
      return {
        packages: merged,
        source: merged.length ? 'catalog' : 'quota_exceeded',
        generationStatus: 'rate_limited',
        generationRequired: merged.length === 0,
        resolvedDestination: resolvedLoc.name,
        resolvedCountry: resolvedLoc.country,
        resolvedCountryCode: resolvedLoc.countryCode,
        resolvedLocationType: resolvedLoc.locationType,
        resolvedLocationId: resolvedLoc.locationId,
      };
    }

    console.log(`[PackageSearch] Gemini generation started: ${resolvedLoc.name}, ${resolvedLoc.country}`);
    const genFn = generatorImpl || voyantraAi.generateDestinationPackages;
    const generated = await genFn({
      destination: resolvedLoc.name,
      country: resolvedLoc.country,
      locationType: resolvedLoc.locationType || 'city',
      season: travelDate ? String(travelDate).slice(0, 7) : '',
      count: Math.min(12, Math.max(6, Number(process.env.AI_PACKAGE_COUNT || 8))),
    });
    console.log(`[PackageSearch] Gemini generation completed: ${generated.packages.length} suggestions`);

    const cacheDays = Math.max(1, Number(process.env.AI_PACKAGE_CACHE_DAYS || 30));
    const expiresAt = new Date(Date.now() + cacheDays * 24 * 60 * 60 * 1000);
    const destSlug = normalizeLocationText(resolvedLoc.name).replace(/\s+/g, '-');
    const usedImageKeys = new Set();
    const docsToSave = [];
    for (let idx = 0; idx < generated.packages.length; idx += 1) {
      const p = generated.packages[idx];
      const titleSlug = normalizeLocationText(p.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
      const packageId = `ai-${destSlug}-${titleSlug}-${cacheKey.slice(0, 6)}-${idx + 1}`;
      const { primaryUrl, primaryMeta, gallery } = await resolveDestinationImagesForPackage({
        destination: resolvedLoc.name,
        country: resolvedLoc.country,
        imageSearchQuery: p.imageSearchQuery,
        attractions: p.attractions || [],
        index: idx,
        usedKeys: usedImageKeys,
      });
      docsToSave.push({
        packageId,
        cacheKey,
        locationId: resolvedLoc.locationId || '',
        destination: resolvedLoc.name,
        normalizedDestination: normalizeLocationText(resolvedLoc.name),
        country: resolvedLoc.country,
        countryCode: resolvedLoc.countryCode || '',
        locationType: resolvedLoc.locationType || 'city',
        title: p.title,
        slug: `${titleSlug}-${idx + 1}`,
        description: p.shortDescription,
        days: p.days,
        nights: p.nights,
        category: p.category,
        themes: p.themes,
        locations: p.locations,
        attractions: p.attractions,
        suggestedHotelCategory: p.suggestedHotelCategory,
        suggestedInclusions: p.suggestedInclusions,
        suggestedExclusions: p.suggestedExclusions,
        activities: p.activities,
        estimatedPricePerAdult: p.estimatedPricePerAdult,
        currency: 'INR',
        imageSearchQuery: p.imageSearchQuery,
        imageUrl: primaryUrl,
        imageMeta: primaryMeta,
        gallery,
        source: 'AI_GENERATED',
        isBookable: false,
        generationVersion: 'v4.2',
        generatedAt: new Date(),
        expiresAt,
      });
    }

    if (docsToSave.length > 0) {
      await AiGeneratedPackage.bulkWrite(
        docsToSave.map((d) => ({
          updateOne: {
            filter: { cacheKey: d.cacheKey, slug: d.slug },
            update: { $set: d },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }

    await AiGenerationLock.updateOne(
      { _id: cacheKey },
      { $set: { status: 'completed', packageCount: docsToSave.length, errorMessage: null } }
    ).catch(() => null);

    merged = mergeAndDedupe(catalogPackages, docsToSave.map(formatAiPackageForSearch));
    console.log(`[PackageSearch] Final package count: ${merged.length}`);
    return {
      packages: merged,
      source: catalogPackages.length ? 'merged' : 'ai_generated',
      generationStatus: 'completed',
      generationRequired: false,
      resolvedDestination: resolvedLoc.name,
      resolvedCountry: resolvedLoc.country,
      resolvedCountryCode: resolvedLoc.countryCode,
      resolvedLocationType: resolvedLoc.locationType,
      resolvedLocationId: resolvedLoc.locationId,
    };
  } catch (err) {
    const errCode = err?.message === 'gemini_rate_limited' ? 'rate_limited' : 'generation_failed';
    console.log(`[PackageSearch] Error reason: ${errCode} (${err?.message || 'unknown'})`);
    await AiGenerationLock.updateOne(
      { _id: cacheKey },
      { $set: { status: 'failed', errorMessage: errCode } }
    ).catch(() => null);

    return {
      packages: merged,
      source: merged.length ? 'catalog' : errCode,
      generationStatus: errCode,
      generationRequired: merged.length === 0,
      resolvedDestination: resolvedLoc.name,
      resolvedCountry: resolvedLoc.country,
      resolvedCountryCode: resolvedLoc.countryCode,
      resolvedLocationType: resolvedLoc.locationType,
      resolvedLocationId: resolvedLoc.locationId,
    };
  }
};

// ============================================================================
// GEONAMES WORLDWIDE LOCATION DATASET CLI (locations:check / import / verify)
// Attribution: Data © GeoNames (https://www.geonames.org) — CC BY 4.0
// ============================================================================

const GEONAMES_URLS = {
  countryInfo: 'https://download.geonames.org/export/dump/countryInfo.txt',
  admin1Codes: 'https://download.geonames.org/export/dump/admin1CodesASCII.txt',
  cities5000: 'https://download.geonames.org/export/dump/cities5000.zip',
};

const ATLAS_FREE_TIER_BYTES = 512 * 1024 * 1024;
const ESTIMATED_IMPORT_BYTES = 45 * 1024 * 1024;

export const checkLocationsEnvironment = async () => {
  await connectMongo();
  const dbStats = await mongoose.connection.db.stats();
  const usedBytes = Number(dbStats.dataSize || 0) + Number(dbStats.indexSize || 0);
  const existingWorldCount = await WorldLocation.estimatedDocumentCount().catch(() => 0);

  const remoteChecks = {};
  for (const [key, url] of Object.entries(GEONAMES_URLS)) {
    try {
      const head = await axios.head(url, { timeout: 15000 });
      remoteChecks[key] = {
        available: head.status >= 200 && head.status < 400,
        contentLength: Number(head.headers['content-length'] || 0),
      };
    } catch (err) {
      remoteChecks[key] = { available: false, error: err.message };
    }
  }

  return {
    database: mongoose.connection.name,
    existingWorldLocations: existingWorldCount,
    usedStorageMB: Number((usedBytes / (1024 * 1024)).toFixed(2)),
    estimatedAdditionalMB: Number((ESTIMATED_IMPORT_BYTES / (1024 * 1024)).toFixed(2)),
    withinAtlasBudget: usedBytes + ESTIMATED_IMPORT_BYTES < ATLAS_FREE_TIER_BYTES,
    datasets: remoteChecks,
  };
};

const formatMb = (bytes) => (Number(bytes || 0) / (1024 * 1024)).toFixed(2);

const formatDurationSec = (ms) => {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
};

const downloadToFile = async (
  url,
  destPath,
  label,
  { maxRetries = 3, inactivityTimeoutMs = 30000 } = {}
) => {
  const titleLabel = label.charAt(0).toUpperCase() + label.slice(1);

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    let stallTimer = null;
    const resetStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        controller.abort(new Error(`Download stalled for ${inactivityTimeoutMs}ms`));
      }, inactivityTimeoutMs);
    };

    try {
      console.log(
        `[GeoNames] Downloading ${label}...${attempt > 1 ? ` (retry ${attempt}/${maxRetries})` : ''}`
      );
      resetStallTimer();
      const res = await axios.get(url, {
        responseType: 'stream',
        timeout: inactivityTimeoutMs,
        signal: controller.signal,
      });

      const totalBytes = Number(res.headers['content-length'] || 0);
      let downloadedBytes = 0;
      let lastPctLogged = -10;
      let lastLogTime = Date.now();

      res.data.on('data', (chunk) => {
        resetStallTimer();
        downloadedBytes += chunk.length;
        const now = Date.now();
        if (totalBytes > 0) {
          const pct = Math.min(100, Math.floor((downloadedBytes * 100) / totalBytes));
          if (pct >= lastPctLogged + 15 || (now - lastLogTime >= 2500 && pct > lastPctLogged)) {
            lastPctLogged = pct;
            lastLogTime = now;
            console.log(
              `[GeoNames] Downloading ${label}... ${pct}% (${formatMb(downloadedBytes)} MB / ${formatMb(totalBytes)} MB)`
            );
          }
        } else if (now - lastLogTime >= 2500) {
          lastLogTime = now;
          console.log(`[GeoNames] Downloading ${label}... ${formatMb(downloadedBytes)} MB`);
        }
      });

      await pipeline(res.data, fs.createWriteStream(destPath));
      if (stallTimer) clearTimeout(stallTimer);
      console.log(`[GeoNames] ${titleLabel} downloaded (${formatMb(downloadedBytes)} MB)`);
      return downloadedBytes;
    } catch (err) {
      if (stallTimer) clearTimeout(stallTimer);
      if (fs.existsSync(destPath)) {
        fs.rmSync(destPath, { force: true });
      }
      if (attempt === maxRetries) {
        const netErr = new Error(`[NetworkError] Failed to download ${label}: ${err.message}`);
        netErr.category = 'network';
        throw netErr;
      }
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
    }
  }
  return 0;
};

export const importWorldLocations = async () => {
  const importStart = Date.now();
  const check = await checkLocationsEnvironment();
  if (!check.withinAtlasBudget) {
    throw new Error(
      `Insufficient Atlas storage budget (used ${check.usedStorageMB} MB, estimated +${check.estimatedAdditionalMB} MB exceeds 512 MB). Import aborted safely.`
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'voyantra-geo-'));
  const countryPath = path.join(tmpDir, 'countryInfo.txt');
  const admin1Path = path.join(tmpDir, 'admin1CodesASCII.txt');
  const citiesZipPath = path.join(tmpDir, 'cities5000.zip');

  const BATCH_SIZE = 500;

  try {
    // Sequential downloads with individual progress & stall retries
    await downloadToFile(GEONAMES_URLS.countryInfo, countryPath, 'countries');
    await downloadToFile(GEONAMES_URLS.admin1Codes, admin1Path, 'states');
    await downloadToFile(GEONAMES_URLS.cities5000, citiesZipPath, 'cities');

    const countryMap = new Map();
    const bulkOps = [];
    let processedCount = 0;
    let upsertedTotal = 0;
    let modifiedTotal = 0;

    const flushBatch = async (estimatedTotal = 0) => {
      if (!bulkOps.length) return;
      const batch = bulkOps.splice(0, bulkOps.length);
      try {
        const res = await WorldLocation.bulkWrite(batch, { ordered: false });
        processedCount += batch.length;
        upsertedTotal += Number(res?.upsertedCount || 0);
        modifiedTotal += Number(res?.modifiedCount || 0);

        const elapsedMs = Date.now() - importStart;
        let etaStr = '';
        if (estimatedTotal > processedCount && processedCount > 0) {
          const ratePerMs = processedCount / Math.max(1, elapsedMs);
          const remainingMs = (estimatedTotal - processedCount) / ratePerMs;
          etaStr = `, ETA: ${formatDurationSec(remainingMs)}`;
        }
        console.log(
          `[MongoDB] Processed ${processedCount} locations (upserted: ${upsertedTotal}, updated: ${modifiedTotal}, elapsed: ${formatDurationSec(elapsedMs)}${etaStr})`
        );
      } catch (dbErr) {
        const err = new Error(`[DatabaseError] MongoDB bulkWrite failed at ${processedCount} records: ${dbErr.message}`);
        err.category = 'database';
        throw err;
      }
    };

    // 1. Parse countries
    const countryLines = fs.readFileSync(countryPath, 'utf8').split(/\r?\n/);
    let countryCount = 0;
    for (const line of countryLines) {
      if (!line || line.startsWith('#')) continue;
      const cols = line.split('\t');
      const cc = String(cols[0] || '').trim().toUpperCase();
      const name = String(cols[4] || '').trim();
      const population = Number(cols[7] || 0);
      const geonameId = Number(cols[16] || 0);
      if (!cc || !name || !geonameId) continue;

      countryMap.set(cc, name);
      countryCount += 1;
      bulkOps.push({
        updateOne: {
          filter: { geonameId },
          update: {
            $set: {
              geonameId,
              locationId: `geo-${geonameId}`,
              name,
              asciiName: name,
              normalizedName: normalizeLocationText(name),
              alternateNames: [cc.toLowerCase(), normalizeLocationText(name)],
              country: name,
              countryCode: cc,
              state: '',
              stateCode: '',
              population,
              locationType: 'country',
              isActive: true,
            },
          },
          upsert: true,
        },
      });
      if (bulkOps.length >= BATCH_SIZE) await flushBatch();
    }

    // 2. Parse states (admin1)
    const admin1Map = new Map();
    const adminLines = fs.readFileSync(admin1Path, 'utf8').split(/\r?\n/);
    let stateCount = 0;
    for (const line of adminLines) {
      if (!line || line.startsWith('#')) continue;
      const cols = line.split('\t');
      const codeKey = String(cols[0] || '').trim();
      const name = String(cols[1] || '').trim();
      const asciiName = String(cols[2] || name).trim();
      const geonameId = Number(cols[3] || 0);
      if (!codeKey || !name || !geonameId) continue;
      const [cc, stateCode] = codeKey.split('.');
      const countryName = countryMap.get(cc) || cc;
      admin1Map.set(codeKey, name);
      stateCount += 1;
      bulkOps.push({
        updateOne: {
          filter: { geonameId },
          update: {
            $set: {
              geonameId,
              locationId: `geo-${geonameId}`,
              name,
              asciiName,
              normalizedName: normalizeLocationText(name),
              alternateNames: Array.from(new Set([normalizeLocationText(name), normalizeLocationText(asciiName)])),
              country: countryName,
              countryCode: cc,
              state: name,
              stateCode: stateCode || '',
              population: 0,
              locationType: 'state',
              isActive: true,
            },
          },
          upsert: true,
        },
      });
      if (bulkOps.length >= BATCH_SIZE) await flushBatch();
    }

    // 3. Extract & stream cities5000.txt
    console.log('[GeoNames] Extracting cities...');
    let citiesTxtPath = '';
    try {
      const zip = new AdmZip(citiesZipPath);
      zip.extractAllTo(tmpDir, true);
      citiesTxtPath = path.join(tmpDir, 'cities5000.txt');
      if (!fs.existsSync(citiesTxtPath)) {
        throw new Error('cities5000.txt missing from extracted archive.');
      }
    } catch (extErr) {
      const err = new Error(`[ExtractionError] Failed to extract cities5000.zip: ${extErr.message}`);
      err.category = 'extraction';
      throw err;
    }

    // Count city lines quickly so ETA is accurate
    let estimatedTotal = countryCount + stateCount;
    const countRl = readline.createInterface({
      input: fs.createReadStream(citiesTxtPath, { encoding: 'utf8' }),
      crlfDelay: Infinity,
    });
    for await (const l of countRl) {
      if (l) estimatedTotal += 1;
    }

    let cityCount = 0;
    const rl = readline.createInterface({
      input: fs.createReadStream(citiesTxtPath, { encoding: 'utf8' }),
      crlfDelay: Infinity,
    });

    for await (const line of rl) {
      if (!line) continue;
      const cols = line.split('\t');
      const geonameId = Number(cols[0] || 0);
      const name = String(cols[1] || '').trim();
      const asciiName = String(cols[2] || name).trim();
      const rawAlt = String(cols[3] || '')
        .split(',')
        .map(normalizeLocationText)
        .filter((v) => v && v.length <= 40);
      const lat = Number(cols[4]);
      const lng = Number(cols[5]);
      const cc = String(cols[8] || '').trim().toUpperCase();
      const admin1 = String(cols[10] || '').trim();
      const population = Number(cols[14] || 0);
      const timezone = String(cols[17] || '').trim();
      if (!geonameId || !name || !cc) continue;

      const countryName = countryMap.get(cc) || cc;
      const stateName = admin1Map.get(`${cc}.${admin1}`) || '';
      const altSet = Array.from(
        new Set([normalizeLocationText(name), normalizeLocationText(asciiName), ...rawAlt.slice(0, 4)])
      ).slice(0, 6);

      cityCount += 1;
      bulkOps.push({
        updateOne: {
          filter: { geonameId },
          update: {
            $set: {
              geonameId,
              locationId: `geo-${geonameId}`,
              name,
              asciiName,
              normalizedName: normalizeLocationText(name),
              alternateNames: altSet,
              country: countryName,
              countryCode: cc,
              state: stateName,
              stateCode: admin1,
              latitude: Number.isFinite(lat) ? lat : null,
              longitude: Number.isFinite(lng) ? lng : null,
              timezone,
              population,
              locationType: 'city',
              isActive: true,
            },
          },
          upsert: true,
        },
      });
      if (bulkOps.length >= BATCH_SIZE) await flushBatch(estimatedTotal);
    }

    await flushBatch(estimatedTotal);
    SUGGESTION_CACHE.clear();
    console.log(
      `[MongoDB] Import completed successfully (${processedCount} locations in ${formatDurationSec(Date.now() - importStart)}).`
    );

    const finalStats = await mongoose.connection.db.stats();
    return {
      attribution: 'Data © GeoNames (CC BY 4.0)',
      countriesImported: countryCount,
      statesImported: stateCount,
      citiesImported: cityCount,
      totalStorageMB: Number(
        ((Number(finalStats.dataSize || 0) + Number(finalStats.indexSize || 0)) / (1024 * 1024)).toFixed(2)
      ),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
};

export const verifyWorldLocations = async () => {
  await connectMongo();
  const [total, countries, states, cities, indexes, stats] = await Promise.all([
    WorldLocation.countDocuments(),
    WorldLocation.countDocuments({ locationType: 'country' }),
    WorldLocation.countDocuments({ locationType: 'state' }),
    WorldLocation.countDocuments({ locationType: 'city' }),
    WorldLocation.collection.indexes(),
    mongoose.connection.db.stats(),
  ]);

  const sampleQueries = ['Japan', 'Tokyo', 'Paris', 'Goa', 'Dubai', 'Sydney', 'Seoul'];
  const samples = {};
  for (const q of sampleQueries) {
    const res = await getDestinationSuggestions(q);
    samples[q] = res.slice(0, 3).map((r) => r.displayName);
  }

  return {
    total,
    countries,
    states,
    cities,
    indexes: indexes.map((i) => i.name),
    storageMB: Number(
      ((Number(stats.dataSize || 0) + Number(stats.indexSize || 0)) / (1024 * 1024)).toFixed(2)
    ),
    samples,
  };
};

export const repairAiPackageImages = async ({ dryRun = false, fetchImpl = null } = {}) => {
  if (!fetchImpl) await connectMongo();
  const docs = await AiGeneratedPackage.find({}).sort({ destination: 1, createdAt: 1 }).lean();
  const genericOrDuplicate = new Set();
  const seenUrls = new Set();

  for (const d of docs) {
    const u = String(d.imageUrl || '');
    const isGeneric =
      !u ||
      u.includes('/heroes/tour-packages.webp') ||
      u.includes('/heroes/destinations.webp') ||
      !Array.isArray(d.gallery) ||
      d.gallery.length < 3;
    if (isGeneric || seenUrls.has(u)) {
      genericOrDuplicate.add(d.packageId);
    }
    if (u) seenUrls.add(u);
  }

  const usedByDest = new Map();
  const updates = [];
  for (let i = 0; i < docs.length; i += 1) {
    const d = docs[i];
    if (!genericOrDuplicate.has(d.packageId)) continue;
    const destKey = normalizeLocationText(d.destination);
    if (!usedByDest.has(destKey)) usedByDest.set(destKey, new Set());
    const { primaryUrl, primaryMeta, gallery } = await resolveDestinationImagesForPackage({
      destination: d.destination,
      country: d.country,
      imageSearchQuery: d.imageSearchQuery,
      attractions: d.attractions || [],
      index: i,
      usedKeys: usedByDest.get(destKey),
      fetchImpl,
    });
    updates.push({
      packageId: d.packageId,
      destination: d.destination,
      previousUrl: d.imageUrl,
      nextUrl: primaryUrl,
      galleryCount: gallery.length,
      primaryMeta,
      gallery,
    });
  }

  if (!dryRun && updates.length > 0) {
    await AiGeneratedPackage.bulkWrite(
      updates.map((u) => ({
        updateOne: {
          filter: { packageId: u.packageId },
          update: {
            $set: {
              imageUrl: u.nextUrl,
              imageMeta: u.primaryMeta,
              gallery: u.gallery,
            },
          },
        },
      })),
      { ordered: false }
    );
  }

  return {
    dryRun,
    totalInspected: docs.length,
    repairedCount: updates.length,
    samples: updates.slice(0, 10).map((u) => ({
      packageId: u.packageId,
      destination: u.destination,
      previousUrl: u.previousUrl,
      nextUrl: u.nextUrl,
      galleryCount: u.galleryCount,
    })),
  };
};

const isDirectCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectCli) {
  const flag = process.argv[2];
  const isDryRun = process.argv.includes('--dry-run');
  (async () => {
    try {
      if (flag === '--locations-check') {
        console.log(JSON.stringify(await checkLocationsEnvironment(), null, 2));
      } else if (flag === '--locations-import') {
        console.log(JSON.stringify(await importWorldLocations(), null, 2));
      } else if (flag === '--locations-verify') {
        console.log(JSON.stringify(await verifyWorldLocations(), null, 2));
      } else if (flag === '--images-repair') {
        console.log(JSON.stringify(await repairAiPackageImages({ dryRun: isDryRun }), null, 2));
      } else {
        console.log('Usage: node services/homeService.js [--locations-check|--locations-import|--locations-verify|--images-repair [--dry-run]]');
      }
      await closeDatabasePool();
      process.exit(0);
    } catch (err) {
      console.error('[LocationsCLI] Error:', err.message);
      await closeDatabasePool().catch(() => {});
      process.exit(1);
    }
  })();
}

export default {
  getHomeData,
  getTrendingPackages,
  getDestinationSuggestions,
  searchPackages,
};
