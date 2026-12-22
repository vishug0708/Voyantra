import crypto from 'crypto';
import pool from '../config/database.js';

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

  const isNumeric = /^\d+$/.test(key);
  const [rows] = await pool.query(
    `SELECT tp.*, d.name AS destination_name, d.slug AS destination_slug, d.country
     FROM tour_packages tp
     LEFT JOIN destinations d ON tp.destination_id = d.id
     WHERE tp.is_active = 1 AND (${isNumeric ? 'tp.id = ?' : 'tp.slug = ?'})
     LIMIT 1`,
    [isNumeric ? Number(key) : key]
  );

  if (!rows.length) return null;
  const pkg = rows[0];

  const [inclusions] = await pool.query(
    `SELECT inclusion_type, label, details, is_included
     FROM package_inclusions
     WHERE package_id = ?
     ORDER BY id ASC`,
    [pkg.id]
  );

  const [itinerary] = await pool.query(
    `SELECT day_number, title, description, meals_included, stay_info
     FROM package_itinerary
     WHERE package_id = ?
     ORDER BY day_number ASC`,
    [pkg.id]
  );

  const [images] = await pool.query(
    `SELECT image_url, caption, is_primary, display_order
     FROM package_images
     WHERE package_id = ?
     ORDER BY is_primary DESC, display_order ASC, id ASC`,
    [pkg.id]
  );

  return {
    ...pkg,
    inclusions,
    itinerary,
    images,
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

  // Room capacity: default 2 guests per room (or room maxOccupancy when higher? Keep standard 2 guests/room)
  const roomsNeeded = Math.max(1, Math.ceil(totalTravellers / 2));

  // Verify hotel nights coverage if hotelStays provided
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

  // Vehicle capacity & pricing
  const vehicleMeta = VEHICLE_CATALOG[selectedVehicleId] || VEHICLE_CATALOG['ac-sedan'];
  const vehiclesRequired = Math.max(1, Math.ceil(totalTravellers / vehicleMeta.capacity));
  const vehicleUpgradeCost = vehicleMeta.upgradePerVehicle * vehiclesRequired;

  // Optional activities deduplicated by ID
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
  const [rows] = await pool.query(
    `SELECT package_key, travel_date, adults, children, trip_style, state_json, updated_at
     FROM package_customization_drafts
     WHERE user_id = ? AND package_key = ?
     LIMIT 1`,
    [userId, packageKey]
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    ...row,
    state: typeof row.state_json === 'string' ? JSON.parse(row.state_json) : row.state_json,
  };
};

export const upsertCustomizationDraft = async (userId, packageKey, payload) => {
  const { travelDate, adults, children, tripStyle, state } = payload;
  await pool.query(
    `INSERT INTO package_customization_drafts
       (user_id, package_key, travel_date, adults, children, trip_style, state_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       travel_date = VALUES(travel_date),
       adults = VALUES(adults),
       children = VALUES(children),
       trip_style = VALUES(trip_style),
       state_json = VALUES(state_json)`,
    [
      userId,
      packageKey,
      travelDate,
      Number(adults || 2),
      Number(children || 0),
      tripStyle || null,
      JSON.stringify(state || {}),
    ]
  );
  return getCustomizationDraft(userId, packageKey);
};

export const createBookingDraft = async ({
  userId,
  packageKey,
  packageTitle,
  destination,
  travelDate,
  durationDays,
  durationNights,
  isSample,
  customization,
  quote,
}) => {
  if (isSample) {
    const err = new Error(
      'This package is a preview fixture. You can review the trip plan and download the itinerary, while live checkout requires verified supplier inventory.'
    );
    err.statusCode = 400;
    err.isOperational = true;
    throw err;
  }

  const draftId = `vq_${crypto.randomBytes(10).toString('hex')}`;
  const endDate = addDaysToLocalDate(travelDate, Math.max(1, Number(durationDays || 1) - 1));
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO booking_quotes
       (draft_id, user_id, package_key, package_title, destination, travel_date, end_date,
        adults, children, is_sample, customization_json, pricing_breakdown_json, total_amount, currency, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'INR', ?)`,
    [
      draftId,
      userId,
      packageKey,
      packageTitle,
      destination,
      travelDate,
      endDate,
      quote.adults,
      quote.children,
      JSON.stringify(customization || {}),
      JSON.stringify(quote),
      quote.finalTotal,
      expiresAt,
    ]
  );

  return {
    draftId,
    packageKey,
    packageTitle,
    destination,
    travelDate,
    endDate,
    quote,
    expiresAt: expiresAt.toISOString(),
  };
};

export const getBookingDraftById = async (userId, draftId) => {
  const [rows] = await pool.query(
    `SELECT draft_id, package_key, package_title, destination, travel_date, end_date,
            adults, children, is_sample, customization_json, pricing_breakdown_json,
            total_amount, currency, status, expires_at, created_at
     FROM booking_quotes
     WHERE draft_id = ? AND user_id = ?
     LIMIT 1`,
    [draftId, userId]
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    ...row,
    customization:
      typeof row.customization_json === 'string'
        ? JSON.parse(row.customization_json)
        : row.customization_json,
    quote:
      typeof row.pricing_breakdown_json === 'string'
        ? JSON.parse(row.pricing_breakdown_json)
        : row.pricing_breakdown_json,
  };
};
