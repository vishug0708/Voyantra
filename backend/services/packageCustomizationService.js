import crypto from 'crypto';
import mongoose, {
  AiGeneratedPackage,
  Package,
  BookingQuote,
  PackageCustomizationDraft,
  buildUserIdQueryFilter,
  normalizeCanonicalUserId,
} from '../config/database.js';

export const ROOM_CATALOG = {
  'classic-queen': {
    id: 'classic-queen',
    name: 'Classic Queen Room',
    upgradePerRoomPerNight: 0,
    maxOccupancy: 3,
    isIncluded: true,
  },
  'garden-twin': {
    id: 'garden-twin',
    name: 'Garden Twin Room',
    upgradePerRoomPerNight: 0,
    maxOccupancy: 3,
    isIncluded: true,
  },
  'premier-balcony': {
    id: 'premier-balcony',
    name: 'Premier Balcony Room',
    upgradePerRoomPerNight: 1400,
    maxOccupancy: 3,
    isIncluded: false,
  },
  'terrace-king': {
    id: 'terrace-king',
    name: 'Terrace King Room',
    upgradePerRoomPerNight: 1400,
    maxOccupancy: 3,
    isIncluded: false,
  },
  'skyline-suite': {
    id: 'skyline-suite',
    name: 'Skyline Suite',
    upgradePerRoomPerNight: 2750,
    maxOccupancy: 4,
    isIncluded: false,
  },
  'pool-suite': {
    id: 'pool-suite',
    name: 'Private Pool Suite',
    upgradePerRoomPerNight: 2750,
    maxOccupancy: 4,
    isIncluded: false,
  },
};

export const VEHICLE_CATALOG = {
  'ac-sedan': {
    id: 'ac-sedan',
    name: 'Private AC Sedan',
    capacity: 3,
    upgradePerVehicle: 0,
    isIncluded: true,
  },
  'premium-suv': {
    id: 'premium-suv',
    name: 'Premium SUV',
    capacity: 5,
    upgradePerVehicle: 2400,
    isIncluded: false,
  },
  'executive-van': {
    id: 'executive-van',
    name: 'Executive Van',
    capacity: 10,
    upgradePerVehicle: 4200,
    isIncluded: false,
  },
};

export const COUPON_CATALOG = {
  SUNSET15: { code: 'SUNSET15', percent: 15, maxDiscount: 12000 },
  FAMILY12: { code: 'FAMILY12', percent: 12, maxDiscount: 10000 },
  POOL10: { code: 'POOL10', percent: 10, maxDiscount: 8000 },
  ALPS10: { code: 'ALPS10', percent: 10, maxDiscount: 15000 },
  BOAT15: { code: 'BOAT15', percent: 15, maxDiscount: 6000 },
};

const GST_RATE = 0.05;

export const isValidLocalDateTodayOrLater = (dateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  return dateStr >= today;
};

export const addDaysToLocalDate = (dateStr, days) => {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + Math.max(0, Number(days || 0)));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
};

export const fetchDatabasePackageByIdOrSlug = async (packageId) => {
  const key = String(packageId || '').trim();
  if (!key) return null;

  const orConditions = [{ packageId: key }, { slug: key.toLowerCase() }];
  if (/^\d+$/.test(key)) {
    orConditions.push({ legacyId: Number(key) }, { id: Number(key) });
  }
  if (mongoose.Types.ObjectId.isValid(key)) {
    orConditions.push({ _id: key });
  }

  let pkg = await Package.findOne({
    $and: [
      { $or: [{ isActive: true }, { is_active: 1 }, { is_active: true }] },
      { $or: orConditions },
    ],
  }).lean();

  if (!pkg && mongoose.connection?.db) {
    const rawCol = mongoose.connection.db.collection('tour_packages');
    pkg = await rawCol.findOne({
      $and: [
        { $or: [{ isActive: true }, { is_active: 1 }, { is_active: true }] },
        { $or: orConditions },
      ],
    });
  }

  if (!pkg) {
    const aiPkg = await AiGeneratedPackage.findOne({
      $or: [{ packageId: key }, { slug: key.toLowerCase() }],
    }).lean();
    if (!aiPkg) return null;
    return {
      id: aiPkg.packageId,
      packageId: aiPkg.packageId,
      title: aiPkg.title,
      slug: aiPkg.slug,
      subtitle: aiPkg.description,
      description: aiPkg.description,
      destination_name: aiPkg.destination,
      country: aiPkg.country,
      region: String(aiPkg.countryCode || '').toUpperCase() === 'IN' ? 'india' : 'international',
      duration_days: aiPkg.days,
      duration_nights: aiPkg.nights,
      base_price: aiPkg.estimatedPricePerAdult,
      currency: 'INR',
      hero_image: aiPkg.imageUrl,
      imageMeta: aiPkg.imageMeta || null,
      gallery: Array.isArray(aiPkg.gallery) ? aiPkg.gallery : [],
      inclusions: (aiPkg.suggestedInclusions || []).map((label) => ({ label, isIncluded: true })),
      exclusions: aiPkg.suggestedExclusions || [],
      attractions: aiPkg.attractions || [],
      activities: aiPkg.activities || [],
      suggestedHotelCategory: aiPkg.suggestedHotelCategory || 3,
      source: 'AI_GENERATED',
      isAiGenerated: true,
      isBookable: false,
    };
  }

  const idVal = pkg.legacyId ?? pkg.id ?? pkg.packageId ?? String(pkg._id);

  return {
    id: idVal,
    packageId: pkg.packageId || pkg.slug || String(idVal),
    title: pkg.title,
    slug: pkg.slug,
    subtitle: pkg.subtitle,
    description: pkg.description,
    region: pkg.region,
    trip_style: pkg.tripStyle || pkg.trip_style,
    duration_days: pkg.duration?.days ?? pkg.duration_days,
    duration_nights: pkg.duration?.nights ?? pkg.duration_nights,
    duration_label: pkg.duration?.label || pkg.duration_label,
    base_price: pkg.pricing?.adultPrice ?? pkg.base_price,
    currency: pkg.pricing?.currency || pkg.currency || 'INR',
    hero_image_url: pkg.heroImageUrl || pkg.hero_image_url,
    cancellation_policy: pkg.policies?.cancellationPolicy || pkg.cancellation_policy || null,
    destination_name: pkg.destinationName || pkg.destination_name,
    destination_slug: pkg.destinationSlug || pkg.destination_slug,
    country: pkg.country,
    inclusions: pkg.inclusions || [],
    itinerary: (pkg.itinerary || []).map((d) => ({
      day_number: d.dayNumber ?? d.day_number,
      title: d.title,
      description: d.description,
      meals_included: d.mealsIncluded ?? d.meals_included,
      stay_info: d.stayInfo ?? d.stay_info,
    })),
    images: (pkg.images || []).map((url, idx) => ({
      image_url: url,
      is_primary: idx === 0,
      display_order: idx,
    })),
  };
};

export const calculateServerPackageQuote = ({
  basePricePerPerson,
  childPriceRate = 0.7,
  durationNights = 3,
  adults = 2,
  children = 0,
  hotelStays = [],
  selectedRooms = {},
  selectedVehicleId = 'ac-sedan',
  selectedActivities = [],
  couponCode = '',
  isSample = false,
}) => {
  const safeAdults = Math.max(1, Math.floor(Number(adults) || 1));
  const safeChildren = Math.max(0, Math.floor(Number(children) || 0));
  const totalTravellers = safeAdults + safeChildren;
  const safeBase = Math.max(0, Number(basePricePerPerson) || 0);

  const adultBaseCost = safeAdults * safeBase;
  const childBaseCost = Math.round(safeChildren * safeBase * childPriceRate);
  const basePackageCost = adultBaseCost + childBaseCost;

  const roomsNeeded = Math.max(1, Math.ceil(totalTravellers / 2));

  let roomUpgradeCost = 0;
  const stayNightsSum = hotelStays.reduce((sum, s) => sum + Math.max(0, Number(s.nights) || 0), 0);
  if (hotelStays.length > 0 && stayNightsSum !== Number(durationNights)) {
    const err = new Error(
      `Hotel nights (${stayNightsSum}) do not match package duration (${durationNights} nights).`
    );
    err.statusCode = 400;
    err.isOperational = true;
    throw err;
  }

  for (const stay of hotelStays) {
    const roomId = selectedRooms[stay.id] || stay.defaultRoomId || 'classic-queen';
    const roomMeta = ROOM_CATALOG[roomId];
    if (!roomMeta) {
      const err = new Error(`Invalid room selection: ${roomId}`);
      err.statusCode = 400;
      err.isOperational = true;
      throw err;
    }
    const stayRooms = Math.max(
      roomsNeeded,
      Math.ceil(totalTravellers / Math.max(1, roomMeta.maxOccupancy || 2))
    );
    roomUpgradeCost += roomMeta.upgradePerRoomPerNight * stayRooms * Number(stay.nights || 0);
  }

  const vehicleMeta = VEHICLE_CATALOG[selectedVehicleId] || VEHICLE_CATALOG['ac-sedan'];
  const vehiclesRequired = Math.max(1, Math.ceil(totalTravellers / vehicleMeta.capacity));
  const vehicleUpgradeCost = vehicleMeta.upgradePerVehicle * vehiclesRequired;

  const seenActivityIds = new Set();
  let activitiesCost = 0;
  for (const act of selectedActivities) {
    const actId = String(act?.id || '');
    if (!actId || seenActivityIds.has(actId)) continue;
    seenActivityIds.add(actId);
    const unitPrice = Math.max(0, Number(act.price) || 0);
    if (act.pricingType === 'per_group') {
      activitiesCost += unitPrice;
    } else {
      activitiesCost += unitPrice * totalTravellers;
    }
  }

  const subtotalBeforeDiscount = basePackageCost + roomUpgradeCost + vehicleUpgradeCost + activitiesCost;

  let discountAmount = 0;
  let appliedCoupon = null;
  const cleanCode = String(couponCode || '').trim().toUpperCase();
  if (cleanCode && COUPON_CATALOG[cleanCode]) {
    const c = COUPON_CATALOG[cleanCode];
    discountAmount = Math.min(c.maxDiscount, Math.round((subtotalBeforeDiscount * c.percent) / 100));
    appliedCoupon = c.code;
  }

  const taxableAmount = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const taxesAmount = Math.round(taxableAmount * GST_RATE);
  const finalTotal = taxableAmount + taxesAmount;
  const perPersonEstimate = Math.round(finalTotal / Math.max(1, totalTravellers));

  return {
    adults: safeAdults,
    children: safeChildren,
    totalTravellers,
    roomsNeeded,
    vehiclesRequired,
    selectedVehicleId: vehicleMeta.id,
    adultBaseCost,
    childBaseCost,
    basePackageCost,
    roomUpgradeCost,
    vehicleUpgradeCost,
    activitiesCost,
    subtotalBeforeDiscount,
    discountAmount,
    appliedCoupon,
    taxesAmount,
    gstRatePercent: 5,
    finalTotal,
    perPersonEstimate,
    bookingAdvance: isSample ? 0 : Math.round(finalTotal * 0.2),
    currency: 'INR',
  };
};

export const getCustomizationDraft = async (userId, packageKey) => {
  return PackageCustomizationDraft.findOne({
    userId: buildUserIdQueryFilter(userId),
    packageKey,
  }).lean();
};

export const upsertCustomizationDraft = async (userId, packageKey, payload) => {
  const { travelDate, adults, children, tripStyle, state } = payload;
  const canonicalUserId = normalizeCanonicalUserId(userId);
  return PackageCustomizationDraft.findOneAndUpdate(
    { userId: buildUserIdQueryFilter(userId), packageKey },
    {
      $set: {
        userId: canonicalUserId,
        travelDate,
        adults: Number(adults || 2),
        children: Number(children || 0),
        tripStyle: tripStyle || null,
        state: state || {},
      },
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();
};

export const getBookingCheckoutConfig = () => {
  const bookingMode =
    String(process.env.BOOKING_MODE || 'production').trim().toLowerCase() === 'test'
      ? 'test'
      : 'production';
  const allowPreviewTestCheckout =
    bookingMode === 'test' &&
    String(process.env.ALLOW_PREVIEW_TEST_CHECKOUT || '').trim().toLowerCase() === 'true';
  const allowSampleDocuments =
    bookingMode === 'test' &&
    String(process.env.ALLOW_SAMPLE_DOCUMENTS || '').trim().toLowerCase() === 'true';
  const razorpayKeyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const isLiveRazorpayKey = razorpayKeyId.startsWith('rzp_live_');

  return {
    bookingMode,
    allowPreviewTestCheckout,
    allowSampleDocuments,
    isLiveRazorpayKey,
  };
};

export const createBookingDraft = async ({
  userId,
  packageKey,
  packageTitle,
  destination,
  country = 'India',
  region = 'india',
  packageImage = null,
  travelDate,
  durationDays = 4,
  durationNights = 3,
  isSample,
  customization,
  quote,
}) => {
  const { bookingMode, allowPreviewTestCheckout, isLiveRazorpayKey } = getBookingCheckoutConfig();

  if (isSample) {
    if (!allowPreviewTestCheckout) {
      const err = new Error(
        'This package is currently unavailable for online booking.'
      );
      err.statusCode = 400;
      err.isOperational = true;
      throw err;
    }
    if (isLiveRazorpayKey) {
      const err = new Error(
        'Preview test checkout is blocked when a live Razorpay key is configured.'
      );
      err.statusCode = 400;
      err.isOperational = true;
      throw err;
    }
  }

  const canonicalUserId = normalizeCanonicalUserId(userId);
  const isTestBooking = Boolean(isSample || bookingMode === 'test');
  const draftId = `vq_${crypto.randomBytes(10).toString('hex')}`;
  const endDate = addDaysToLocalDate(travelDate, Math.max(1, Number(durationDays || 1) - 1));
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

  await BookingQuote.create({
    draftId,
    userId: canonicalUserId,
    packageKey,
    packageTitle,
    destination,
    country,
    region,
    packageImage,
    travelDate,
    endDate,
    durationDays: Number(durationDays || 4),
    durationNights: Number(durationNights ?? Math.max(0, Number(durationDays || 4) - 1)),
    adults: quote.adults,
    children: quote.children,
    isSample: Boolean(isSample),
    isTestBooking,
    bookingMode,
    currentStep: 1,
    customization: customization || {},
    pricingBreakdown: quote,
    totalAmount: quote.finalTotal,
    currency: 'INR',
    expiresAt,
  });

  return {
    draftId,
    packageKey,
    packageTitle,
    destination,
    country,
    region,
    travelDate,
    endDate,
    isSample: Boolean(isSample),
    isTestBooking,
    bookingMode,
    quote,
    expiresAt: expiresAt.toISOString(),
  };
};

export const getBookingDraftById = async (userId, draftId) => {
  const doc = await BookingQuote.findOne({
    draftId,
    userId: buildUserIdQueryFilter(userId),
  }).lean();
  if (!doc) return null;
  const { bookingMode, allowSampleDocuments } = getBookingCheckoutConfig();
  const canUseSampleDocs = Boolean(
    allowSampleDocuments && (doc.isTestBooking || doc.isSample || bookingMode === 'test')
  );
  return {
    draft_id: doc.draftId,
    package_key: doc.packageKey,
    package_title: doc.packageTitle,
    destination: doc.destination,
    country: doc.country || 'India',
    region: doc.region || 'india',
    package_image: doc.packageImage || null,
    travel_date: doc.travelDate,
    end_date: doc.endDate,
    duration_days: doc.durationDays || 4,
    duration_nights: doc.durationNights ?? 3,
    adults: doc.adults,
    children: doc.children,
    is_sample: doc.isSample,
    is_test_booking: Boolean(doc.isTestBooking),
    booking_mode: doc.bookingMode || 'production',
    allow_sample_documents: canUseSampleDocs,
    current_step: doc.currentStep || 1,
    travellers: doc.travellers || [],
    documents: doc.documents || [],
    terms_accepted: Boolean(doc.termsAccepted),
    accepted_policy_version: doc.acceptedPolicyVersion || 'v1',
    coupon_code: doc.couponCode || null,
    razorpay_order_id: doc.razorpayOrderId || null,
    razorpay_payment_id: doc.razorpayPaymentId || null,
    booking_code: doc.bookingCode || null,
    customization: doc.customization,
    quote: doc.pricingBreakdown,
    total_amount: doc.totalAmount,
    currency: doc.currency,
    status: doc.status,
    expires_at: doc.expiresAt,
  };
};
