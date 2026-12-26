import {
  fetchDatabasePackageByIdOrSlug,
  calculateServerPackageQuote,
  isValidLocalDateTodayOrLater,
  getCustomizationDraft,
  upsertCustomizationDraft,
  createBookingDraft,
  getBookingDraftById,
  getBookingCheckoutConfig,
} from '../services/packageCustomizationService.js';
import { generateCustomizedPackageItineraryPdf } from '../services/bookingService.js';

export const getCheckoutConfig = (_req, res) => {
  return res.json({
    success: true,
    data: getBookingCheckoutConfig(),
  });
};

export const downloadPackageItineraryPdf = async (req, res, next) => {
  try {
    const { buffer, filename } = await generateCustomizedPackageItineraryPdf({
      packageId: req.params.packageId,
      ...(req.body || {}),
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
  } catch (error) {
    return next(error);
  }
};

export const getPackageDetails = async (req, res, next) => {
  try {
    const { packageId } = req.params;
    const dbPkg = await fetchDatabasePackageByIdOrSlug(packageId);
    res.json({
      success: true,
      data: dbPkg,
      source: dbPkg ? 'database' : 'catalog-fallback',
      checkoutConfig: getBookingCheckoutConfig(),
    });
  } catch (error) {
    next(error);
  }
};

export const quotePackageCustomization = async (req, res, next) => {
  try {
    const { packageId } = req.params;
    const {
      travelDate,
      adults = 2,
      children = 0,
      basePricePerPerson = 0,
      durationNights = 3,
      hotelStays = [],
      selectedRooms = {},
      selectedVehicleId = 'ac-sedan',
      selectedActivities = [],
      couponCode = '',
      isSample = false,
      clientTotal = null,
    } = req.body || {};

    if (!isValidLocalDateTodayOrLater(travelDate)) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid travel date (today or later).',
      });
    }

    if (Number(adults) < 1 || Number(children) < 0) {
      return res.status(400).json({
        success: false,
        message: 'At least 1 adult is required and children cannot be negative.',
      });
    }

    // If package exists in DB, use DB authoritative base price & nights
    const dbPkg = await fetchDatabasePackageByIdOrSlug(packageId);
    const authoritativeBase = dbPkg ? Number(dbPkg.base_price) : Number(basePricePerPerson);
    const authoritativeNights = dbPkg ? Number(dbPkg.duration_nights) : Number(durationNights);

    const quote = calculateServerPackageQuote({
      basePricePerPerson: authoritativeBase,
      durationNights: authoritativeNights,
      adults,
      children,
      hotelStays,
      selectedRooms,
      selectedVehicleId,
      selectedActivities,
      couponCode,
      isSample: dbPkg ? false : Boolean(isSample),
    });

    const repriced =
      clientTotal !== null &&
      clientTotal !== undefined &&
      Math.abs(Number(clientTotal) - quote.finalTotal) > 1;

    return res.json({
      success: true,
      data: {
        packageId,
        quote,
        repriced,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getPackageCustomization = async (req, res, next) => {
  try {
    const { packageId } = req.params;
    const draft = await getCustomizationDraft(req.user.id, packageId);
    return res.json({
      success: true,
      data: draft,
    });
  } catch (error) {
    return next(error);
  }
};

export const savePackageCustomization = async (req, res, next) => {
  try {
    const { packageId } = req.params;
    const { travelDate, adults, children, tripStyle, state } = req.body || {};
    if (!isValidLocalDateTodayOrLater(travelDate)) {
      return res.status(400).json({
        success: false,
        message: 'Travel date must be today or later.',
      });
    }
    const saved = await upsertCustomizationDraft(req.user.id, packageId, {
      travelDate,
      adults,
      children,
      tripStyle,
      state,
    });
    return res.json({
      success: true,
      data: saved,
    });
  } catch (error) {
    return next(error);
  }
};

export const createPackageBookingDraft = async (req, res, next) => {
  try {
    const {
      packageId,
      packageTitle,
      destination,
      country = '',
      region = '',
      packageImage = '',
      travelDate,
      durationDays = 4,
      durationNights = 3,
      adults = 2,
      children = 0,
      basePricePerPerson = 0,
      hotelStays = [],
      selectedRooms = {},
      selectedVehicleId = 'ac-sedan',
      selectedActivities = [],
      couponCode = '',
      isSample = false,
      customization = {},
    } = req.body || {};

    if (!packageId || !isValidLocalDateTodayOrLater(travelDate)) {
      return res.status(400).json({
        success: false,
        message: 'Valid packageId and travel date (today or later) are required.',
      });
    }

    const dbPkg = await fetchDatabasePackageByIdOrSlug(packageId);
    const effectiveSample = dbPkg ? false : Boolean(isSample);
    const quote = calculateServerPackageQuote({
      basePricePerPerson: dbPkg ? Number(dbPkg.base_price) : Number(basePricePerPerson),
      durationNights: dbPkg ? Number(dbPkg.duration_nights) : Number(durationNights),
      adults,
      children,
      hotelStays,
      selectedRooms,
      selectedVehicleId,
      selectedActivities,
      couponCode,
      isSample: effectiveSample,
    });

    const draft = await createBookingDraft({
      userId: req.user.id,
      packageKey: String(packageId),
      packageTitle: dbPkg ? dbPkg.title : String(packageTitle || packageId),
      destination: dbPkg ? dbPkg.destination_name || destination : String(destination || ''),
      country: dbPkg ? dbPkg.country || country : String(country || ''),
      region: dbPkg ? dbPkg.region || region : String(region || ''),
      packageImage: dbPkg ? dbPkg.hero_image || packageImage : String(packageImage || ''),
      travelDate,
      durationDays: dbPkg ? Number(dbPkg.duration_days) : Number(durationDays),
      durationNights: dbPkg ? Number(dbPkg.duration_nights) : Number(durationNights),
      isSample: effectiveSample,
      customization,
      quote,
    });

    return res.status(201).json({
      success: true,
      data: draft,
    });
  } catch (error) {
    return next(error);
  }
};

export const fetchBookingDraft = async (req, res, next) => {
  try {
    const { draftId } = req.params;
    const draft = await getBookingDraftById(req.user.id, draftId);
    if (!draft) {
      return res.status(404).json({
        success: false,
        message: 'Booking draft not found or expired.',
      });
    }
    return res.json({
      success: true,
      data: draft,
    });
  } catch (error) {
    return next(error);
  }
};
