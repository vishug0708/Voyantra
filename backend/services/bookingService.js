import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import PDFDocument from 'pdfkit';
import { v2 as cloudinary } from 'cloudinary';
import mongoose, {
  Booking,
  BookingCounter,
  BookingQuote,
  LocalGuide,
  Offer,
  Package,
  Payment,
  Refund,
  Review,
  User,
  buildUserIdQueryFilter,
  normalizeCanonicalUserId,
} from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import {
  getRazorpayClient,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../config/razorpay.js';
import {
  COUPON_CATALOG,
  calculateServerPackageQuote,
  getBookingCheckoutConfig,
} from './packageCustomizationService.js';
import * as emailService from './emailService.js';

const formatINR = (amt) => `₹${Math.round(Number(amt) || 0).toLocaleString('en-IN')}`;

const normalizeBookingStatus = (status) => {
  const map = {
    pending_payment: 'PAYMENT_PENDING',
    confirmed: 'CONFIRMED',
    ongoing: 'ONGOING',
    completed: 'COMPLETED',
    cancelled: 'CANCELLED',
    refunded: 'CANCELLED',
  };
  return map[status] || status || 'PAYMENT_PENDING';
};

const normalizePaymentStatus = (status) => {
  const map = {
    pending: 'PENDING',
    paid: 'PAID',
    failed: 'FAILED',
    refund_initiated: 'PROCESSING',
    refunded: 'REFUNDED',
  };
  return map[status] || status || 'PENDING';
};

export const calculateAgeOnDate = (dobStr, targetDateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dobStr || ''))) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(targetDateStr || ''))) return null;
  const [by, bm, bd] = dobStr.split('-').map(Number);
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const dob = new Date(by, bm - 1, bd);
  const target = new Date(ty, tm - 1, td);
  if (Number.isNaN(dob.getTime()) || dob > target || dob > new Date()) return null;

  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age -= 1;
  }
  return age;
};

export const getDocumentRequirementsForTraveller = ({ ageOnDeparture, region = 'india' }) => {
  if (region === 'international') {
    return {
      allowedTypes: ['passport'],
      requiresPassportFields: true,
      requiresFrontAndBack: false,
      requiresGuardianConsent: ageOnDeparture < 18,
      ruleLabel: 'International trip: Valid passport required (plus visa if applicable)',
    };
  }
  if (ageOnDeparture >= 18) {
    return {
      allowedTypes: ['masked_aadhaar', 'voter_id'],
      requiresPassportFields: false,
      requiresFrontAndBack: true,
      requiresGuardianConsent: false,
      ruleLabel: 'Domestic India (18+): Masked Aadhaar Card or Voter ID Card',
    };
  }
  if (ageOnDeparture >= 5) {
    return {
      allowedTypes: ['masked_aadhaar', 'assisted_alternate'],
      requiresPassportFields: false,
      requiresFrontAndBack: true,
      requiresGuardianConsent: true,
      ruleLabel: 'Domestic India (5–17 yrs): Masked Aadhaar Card + Guardian consent',
    };
  }
  return {
    allowedTypes: ['birth_certificate', 'assisted_alternate'],
    requiresPassportFields: false,
    requiresFrontAndBack: false,
    requiresGuardianConsent: true,
    ruleLabel: 'Domestic India (Below 5 yrs): Birth Certificate + Guardian consent',
  };
};

const inspectFileBufferSecurity = (buffer, originalName) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Uploaded file is empty or unreadable.', 400);
  }
  if (buffer.length > 5 * 1024 * 1024) {
    throw new AppError('File exceeds maximum allowed size of 5 MB.', 400);
  }
  const ext = String(originalName || '').split('.').pop()?.toLowerCase();
  if (!['jpg', 'jpeg', 'png', 'webp', 'pdf'].includes(ext)) {
    throw new AppError('Only JPG, JPEG, PNG, WEBP, and PDF files are supported.', 400);
  }

  // Magic bytes verification
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  const isPdf = buffer.subarray(0, 4).toString('ascii') === '%PDF';

  if ((ext === 'jpg' || ext === 'jpeg') && !isJpg) {
    throw new AppError('File content does not match JPG image format.', 400);
  }
  if (ext === 'png' && !isPng) {
    throw new AppError('File content does not match PNG image format.', 400);
  }
  if (ext === 'webp' && !isWebp) {
    throw new AppError('File content does not match WEBP image format.', 400);
  }
  if (ext === 'pdf' && !isPdf) {
    throw new AppError('File content does not match PDF document format.', 400);
  }

  // Basic malware/script payload scan
  const headText = buffer.subarray(0, Math.min(buffer.length, 8192)).toString('latin1');
  if (/<script[\s>]|<\?php/i.test(headText) || (buffer[0] === 0x4d && buffer[1] === 0x5a)) {
    throw new AppError('File rejected by security scanner.', 400);
  }

  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
};

const cleanEnvSecret = (val) =>
  String(val || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');

const uploadBufferToCloudinaryPrivate = async ({ buffer, mimeType, folder, publicId }) => {
  const cloudName = cleanEnvSecret(process.env.CLOUDINARY_CLOUD_NAME);
  const apiKey = cleanEnvSecret(process.env.CLOUDINARY_API_KEY);
  const apiSecret = cleanEnvSecret(process.env.CLOUDINARY_API_SECRET);

  if (!cloudName || !apiKey || !apiSecret) {
    return {
      storageMode: 'validated_metadata_only',
      publicId: `${folder}/${publicId}`,
      resourceType: mimeType === 'application/pdf' ? 'raw' : 'image',
      accessMode: 'authenticated',
      secureRefOnly: true,
    };
  }

  const resourceType = mimeType === 'application/pdf' ? 'raw' : 'image';
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          public_id: publicId,
          resource_type: resourceType,
          type: 'authenticated',
          overwrite: true,
        },
        (error, uploadResult) => {
          if (error) return reject(error);
          return resolve(uploadResult);
        }
      );
      stream.end(buffer);
    });

    return {
      storageMode: 'cloudinary_authenticated',
      publicId: result.public_id,
      version: result.version,
      resourceType,
      accessMode: 'authenticated',
      bytes: result.bytes,
      format: result.format,
    };
  } catch (err) {
    const httpCode = Number(err?.http_code || err?.response?.status || 502);
    const isAuthErr = httpCode === 401 || httpCode === 403;
    console.error('[CloudinaryUploadError]', {
      service: 'cloudinary',
      category: isAuthErr ? 'cloudinary_authentication_failed' : 'cloudinary_upload_failed',
      httpCode,
      cloudNameConfigured: Boolean(cloudName),
      apiKeyConfigured: Boolean(apiKey),
      apiSecretConfigured: Boolean(apiSecret),
      message: String(err?.message || 'Cloudinary upload error'),
    });
    throw new AppError(
      'Unable to store document securely right now. Please try again shortly.',
      502
    );
  }
};

export const generateSignedCloudinaryDownloadUrl = ({ publicId, resourceType = 'image' }) => {
  const cloudName = cleanEnvSecret(process.env.CLOUDINARY_CLOUD_NAME);
  const apiKey = cleanEnvSecret(process.env.CLOUDINARY_API_KEY);
  const apiSecret = cleanEnvSecret(process.env.CLOUDINARY_API_SECRET);
  if (!cloudName || !apiKey || !apiSecret || !publicId) return null;

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  const expiresAt = Math.floor(Date.now() / 1000) + 300;
  const format = publicId.includes('.') ? publicId.split('.').pop() : resourceType === 'raw' ? 'pdf' : 'jpg';
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: 'authenticated',
    expires_at: expiresAt,
  });
};

export const getKolkataDateKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}/${map.day}`;
};

export const generateDailyBookingReference = async (date = new Date()) => {
  const dateKey = getKolkataDateKey(date);
  const counter = await BookingCounter.findOneAndUpdate(
    { _id: dateKey },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ).lean();
  const seqNum = Number(counter?.seq || 1);
  const padded = seqNum >= 1000 ? String(seqNum) : String(seqNum).padStart(3, '0');
  return `VOY-${dateKey}-${padded}`;
};

export const toSafePdfFilename = (bookingCode, type = 'receipt') => {
  const safeCode = String(bookingCode || 'VOY-BOOKING').replace(/[/\\:*?"<>|]/g, '-');
  const label = type === 'itinerary' ? 'Itinerary' : 'Receipt';
  return `${safeCode}-${label}.pdf`;
};

const formatBookingSummary = (doc) => {
  const normalizedStatus = normalizeBookingStatus(doc.status);
  const normalizedPayment = normalizePaymentStatus(doc.paymentStatus);
  const guideReleased =
    doc.guideAssignment?.status === 'NOTIFIED' || Boolean(doc.guideAssignment?.notifiedAt);

  return {
    id: doc.legacyId || String(doc._id),
    bookingCode: doc.bookingCode,
    packageId: doc.legacyPackageId || doc.packageKey || String(doc.packageId || ''),
    packageTitle: doc.packageTitleSnapshot,
    packageSlug: doc.packageSlugSnapshot,
    packageImage: doc.packageImageSnapshot,
    destination: doc.destinationSnapshot,
    agencyName: doc.agencyNameSnapshot,
    startDate: doc.startDate,
    endDate: doc.endDate,
    durationDays: doc.durationDays,
    durationNights: doc.durationNights,
    adultsCount: doc.adultsCount,
    childrenCount: doc.childrenCount,
    infantsCount: doc.infantsCount,
    baseAmount: Number(doc.baseAmount),
    taxesAmount: Number(doc.taxesAmount),
    discountAmount: Number(doc.discountAmount),
    totalAmount: Number(doc.totalAmount),
    currency: doc.currency || 'INR',
    status: normalizedStatus,
    paymentStatus: normalizedPayment,
    razorpayPaymentId: doc.razorpayPaymentId || null,
    razorpayOrderId: doc.razorpayOrderId || null,
    pricingBreakdown: doc.pricingBreakdown || null,
    couponCode: doc.couponCode || null,
    travellers: Array.isArray(doc.travellers)
      ? doc.travellers.map((t) => ({
          fullName: t.fullName || t.full_name,
          category: t.category || t.travellerType || 'adult',
          age: t.age || null,
          gender: t.gender || null,
          nationality: t.nationality || null,
          email: t.email || null,
          phone: t.phone || t.mobile || null,
          isLead: Boolean(t.isLead || t.is_lead),
        }))
      : [],
    itinerarySnapshot: Array.isArray(doc.itinerarySnapshot) ? doc.itinerarySnapshot : [],
    hotelSnapshot: doc.hotelSnapshot || {},
    transfersSnapshot: doc.transfersSnapshot || null,
    customization: doc.customization || {},
    isTestBooking: Boolean(doc.isTestBooking),
    bookingMode: doc.bookingMode || 'production',
    guideStatus: doc.guideAssignment?.status || 'UNASSIGNED',
    guideDetailsReleased: guideReleased,
    guideInfo: guideReleased
      ? {
          guideName: doc.guideAssignment.guideName,
          guidePhone: doc.guideAssignment.guidePhone,
          pickupLocation: doc.guideAssignment.pickupLocation,
          pickupTime: doc.guideAssignment.pickupTime,
          vehicleInfo: doc.guideAssignment.vehicleInfo,
        }
      : null,
    cancellationReason: doc.cancellationReason,
    cancelledAt: doc.cancelledAt,
    createdAt: doc.createdAt,
  };
};

const findOwnedBooking = async (userId, bookingIdOrCode, { allowAdmin = false } = {}) => {
  const raw = String(bookingIdOrCode || '').trim();
  const query = { isActive: true };
  if (!allowAdmin) {
    query.userId = buildUserIdQueryFilter(userId);
  }

  if (mongoose.Types.ObjectId.isValid(raw)) {
    query._id = raw;
  } else if (/^\d+$/.test(raw)) {
    query.legacyId = Number(raw);
  } else {
    query.bookingCode = raw;
  }

  const booking = await Booking.findOne(query);
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }
  return booking;
};

// ============================================================================
// CHECKOUT STEPS 1 -> 4 (DRAFT, TRAVELLERS, DOCUMENTS, COUPON, PAYMENT)
// ============================================================================

const normalizeDateOnly = (raw) => {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ddmmyyyy = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return `${yyyy}-${mm}-${dd}`;
  }
  return '';
};

export const saveCheckoutTravellers = async ({ userId, draftId, travellers }) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) {
    throw new AppError('Booking draft not found or expired.', 404);
  }
  if (!Array.isArray(travellers) || travellers.length !== draft.adults + draft.children) {
    throw new AppError(
      `Expected ${draft.adults + draft.children} travellers (${draft.adults} adults, ${draft.children} children).`,
      400
    );
  }

  let adultCount = 0;
  let childCount = 0;
  let primaryAdultValid = false;
  const validated = [];
  const leadPhone = String(travellers[0]?.phone || travellers[0]?.mobile || '').trim();
  const leadEmail = String(travellers[0]?.email || '').trim().toLowerCase();

  for (let i = 0; i < travellers.length; i += 1) {
    const t = travellers[i];
    const fullName = String(t.fullName || '').trim();
    const dob = normalizeDateOnly(t.dateOfBirth ?? t.dob ?? t.date_of_birth ?? t.birthDate);
    const gender = String(t.gender || '').trim();
    const nationality = String(t.nationality || 'Indian').trim();
    const foodPreference = String(t.foodPreference || 'No Preference').trim();
    const mobile = String(t.phone || t.mobile || (i > 0 ? leadPhone : '')).trim();
    const email = String(t.email || (i > 0 ? leadEmail : '')).trim().toLowerCase();

    if (fullName.length < 2) {
      throw new AppError(`Traveller ${i + 1}: Full name as per ID is required.`, 400);
    }
    const age = calculateAgeOnDate(dob, draft.travelDate);
    if (age === null) {
      throw new AppError(`Traveller ${i + 1}: Valid date of birth is required.`, 400);
    }
    if (!gender) {
      throw new AppError(`Traveller ${i + 1}: Gender is required.`, 400);
    }
    if (!mobile || mobile.replace(/\D/g, '').length < 8) {
      throw new AppError(`Traveller ${i + 1}: Valid contact mobile number is required.`, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError(`Traveller ${i + 1}: Valid email address is required.`, 400);
    }

    const type = t.category === 'child' || t.travellerType === 'child' ? 'child' : 'adult';
    if (type === 'adult') {
      if (age < 12) {
        throw new AppError(`Traveller ${i + 1}: Adult traveller must be at least 12 years old on departure.`, 400);
      }
      adultCount += 1;
      if (i === 0 && age >= 18) primaryAdultValid = true;
    } else {
      if (age >= 18) {
        throw new AppError(`Traveller ${i + 1}: Child traveller must be under 18 years on departure.`, 400);
      }
      childCount += 1;
    }

    validated.push({
      travellerIndex: i,
      title: String(t.title || (type === 'child' ? 'Master' : 'Mr')).trim(),
      fullName,
      dateOfBirth: dob,
      dob,
      age,
      gender,
      phone: mobile,
      mobile,
      email,
      nationality,
      foodPreference,
      dietaryNotes: String(t.dietaryNotes || t.dietaryRequirements || '').trim(),
      dietaryRequirements: String(t.dietaryRequirements || t.dietaryNotes || '').trim(),
      accessibilityRequirements: String(t.accessibilityRequirements || '').trim(),
      specialRequests: String(t.specialRequests || '').trim(),
      emergencyContactName: String(t.emergencyContactName || '').trim(),
      emergencyContactPhone: String(t.emergencyContactPhone || t.emergencyContactNumber || '').trim(),
      emergencyContactNumber: String(t.emergencyContactNumber || t.emergencyContactPhone || '').trim(),
      category: type,
      travellerType: type,
      isLead: i === 0,
      docRequirement: getDocumentRequirementsForTraveller({
        ageOnDeparture: age,
        region: draft.region || 'india',
      }),
    });
  }

  if (!primaryAdultValid) {
    throw new AppError('Primary adult (Traveller 1) must be 18 years or older on the departure date.', 400);
  }
  if (adultCount !== draft.adults || childCount !== draft.children) {
    throw new AppError('Traveller breakdown does not match selected adults and children.', 400);
  }

  draft.travellers = validated;
  draft.currentStep = Math.max(draft.currentStep || 1, 2);
  await draft.save();

  return { currentStep: draft.currentStep, travellers: draft.travellers };
};

export const uploadCheckoutDocument = async ({
  userId,
  draftId,
  travellerIndex,
  docType,
  side = 'front',
  file,
  metadata = {},
}) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) throw new AppError('Booking draft not found or expired.', 404);

  const idx = Number(travellerIndex);
  const traveller = draft.travellers?.[idx];
  if (!traveller) throw new AppError('Save traveller details before uploading documents.', 400);

  const { bookingMode, allowSampleDocuments } = getBookingCheckoutConfig();
  const canUseSampleDoc = Boolean(
    allowSampleDocuments && (draft.isTestBooking || draft.isSample || bookingMode === 'test')
  );

  const reqs = getDocumentRequirementsForTraveller({
    ageOnDeparture: traveller.age,
    region: draft.region || 'india',
  });
  const effectiveDocType = canUseSampleDoc ? (docType || 'sample_document') : docType;
  const allowedInMode = canUseSampleDoc
    ? [...reqs.allowedTypes, 'sample_document']
    : reqs.allowedTypes;

  if (!allowedInMode.includes(effectiveDocType)) {
    throw new AppError(`Document type "${effectiveDocType}" is not permitted for this traveller.`, 400);
  }

  if (!canUseSampleDoc) {
    if (reqs.requiresGuardianConsent && metadata.guardianConsent !== true && metadata.guardianConsent !== 'true') {
      throw new AppError('Guardian consent is required for minor travellers.', 400);
    }
    if (reqs.requiresPassportFields) {
      if (!metadata.issuingCountry || !metadata.passportExpiry) {
        throw new AppError('Passport issuing country and expiry date are required.', 400);
      }
      if (String(metadata.passportExpiry) <= draft.endDate) {
        throw new AppError('Passport expiry date must be after the trip return date.', 400);
      }
    }
  }

  const mimeType = inspectFileBufferSecurity(file?.buffer, file?.originalname);
  const opaqueId = `doc_${crypto.randomBytes(10).toString('hex')}`;
  const folder = `voyantra/bookings/${draftId}/travellers/t-${idx}`;
  const uploaded = await uploadBufferToCloudinaryPrivate({
    buffer: file.buffer,
    mimeType,
    folder,
    publicId: opaqueId,
  });

  const existingDocs = Array.isArray(draft.documents) ? [...draft.documents] : [];
  const docIdx = existingDocs.findIndex((d) => d.travellerIndex === idx);
  const prevEntry = docIdx >= 0 ? existingDocs[docIdx] : { travellerIndex: idx, sides: {} };

  const maskedLast4 = metadata.maskedLast4
    ? `XXXX-XXXX-${String(metadata.maskedLast4).replace(/\D/g, '').slice(-4)}`
    : null;

  const updatedEntry = {
    travellerIndex: idx,
    docType: effectiveDocType,
    isSampleDocument: canUseSampleDoc,
    identityVerified: false,
    maskedLabel: maskedLast4,
    issuingCountry: metadata.issuingCountry || null,
    passportExpiry: metadata.passportExpiry || null,
    guardianConsent: Boolean(metadata.guardianConsent === true || metadata.guardianConsent === 'true'),
    uploadStatus: 'UPLOADED',
    sides: {
      ...(prevEntry.sides || {}),
      [side]: {
        fileName: file.originalname,
        sizeBytes: file.size || file.buffer.length,
        mimeType,
        uploadedAt: new Date().toISOString(),
        ...uploaded,
      },
    },
  };

  if (docIdx >= 0) existingDocs[docIdx] = updatedEntry;
  else existingDocs.push(updatedEntry);

  draft.documents = existingDocs;
  const allComplete = areDraftDocumentsComplete(draft);
  if (allComplete) {
    draft.currentStep = Math.max(draft.currentStep || 2, 3);
  }
  await draft.save();

  return {
    document: updatedEntry,
    allDocumentsComplete: allComplete,
    currentStep: draft.currentStep,
  };
};

export const removeCheckoutDocument = async ({ userId, draftId, travellerIndex, side }) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) throw new AppError('Booking draft not found.', 404);

  const idx = Number(travellerIndex);
  const docs = Array.isArray(draft.documents) ? [...draft.documents] : [];
  const entryIdx = docs.findIndex((d) => d.travellerIndex === idx);
  if (entryIdx >= 0) {
    if (side && docs[entryIdx].sides) {
      delete docs[entryIdx].sides[side];
      if (Object.keys(docs[entryIdx].sides).length === 0) {
        docs.splice(entryIdx, 1);
      }
    } else {
      docs.splice(entryIdx, 1);
    }
  }
  draft.documents = docs;
  await draft.save();
  return { documents: draft.documents };
};

export const areDraftDocumentsComplete = (draft) => {
  const travellers = draft.travellers || [];
  const docs = draft.documents || [];
  if (!travellers.length) return false;

  const { bookingMode, allowSampleDocuments } = getBookingCheckoutConfig();
  const canUseSampleDoc = Boolean(
    allowSampleDocuments && (draft.isTestBooking || draft.isSample || bookingMode === 'test')
  );

  return travellers.every((t, idx) => {
    const entry = docs.find((d) => d.travellerIndex === idx);
    if (!entry || entry.uploadStatus !== 'UPLOADED') return false;
    if (!entry.sides?.front) return false;

    if (canUseSampleDoc) {
      return true;
    }

    // Production bookings must never accept sample documents
    if (entry.isSampleDocument || entry.docType === 'sample_document') {
      return false;
    }

    const reqs = getDocumentRequirementsForTraveller({
      ageOnDeparture: t.age,
      region: draft.region || 'india',
    });
    if (reqs.requiresFrontAndBack && !entry.sides?.back && entry.docType !== 'birth_certificate') {
      return false;
    }
    return true;
  });
};

export const applyCheckoutCoupon = async ({ userId, draftId, couponCode }) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) throw new AppError('Booking draft not found.', 404);

  const clean = String(couponCode || '').trim().toUpperCase();
  if (clean) {
    const dbOffer = await Offer.findOne({ code: clean, isActive: true }).lean().catch(() => null);
    const catalogOffer = COUPON_CATALOG[clean];
    if (!dbOffer && !catalogOffer) {
      throw new AppError('Invalid or expired coupon code.', 400);
    }
    if (dbOffer?.validTo && new Date(dbOffer.validTo) < new Date()) {
      throw new AppError('This coupon code has expired.', 400);
    }
  }

  const prevQuote = draft.pricingBreakdown || {};
  const recomputed = calculateServerPackageQuote({
    basePricePerPerson: prevQuote.basePricePerPerson || Math.round(draft.totalAmount / Math.max(1, draft.adults)),
    durationNights: draft.durationNights || 3,
    adults: draft.adults,
    children: draft.children,
    hotelStays: [],
    selectedRooms: draft.customization?.selectedRooms || {},
    selectedVehicleId: draft.customization?.selectedVehicleId || 'ac-sedan',
    selectedActivities: Object.values(draft.customization?.selectedActivitiesByDay || {}).flat(),
    couponCode: clean,
    isSample: false,
  });

  // Preserve roomUpgradeCost from validated draft quote
  const roomUpgrade = Number(prevQuote.roomUpgradeCost || 0);
  const subtotal = recomputed.basePackageCost + roomUpgrade + recomputed.vehicleUpgradeCost + recomputed.activitiesCost;
  const discount = clean && COUPON_CATALOG[clean]
    ? Math.min(COUPON_CATALOG[clean].maxDiscount, Math.round((subtotal * COUPON_CATALOG[clean].percent) / 100))
    : 0;
  const taxable = Math.max(0, subtotal - discount);
  const taxes = Math.round(taxable * 0.05);
  const finalTotal = taxable + taxes;

  draft.couponCode = clean || null;
  draft.pricingBreakdown = {
    ...prevQuote,
    subtotalBeforeDiscount: subtotal,
    discountAmount: discount,
    appliedCoupon: clean || null,
    taxesAmount: taxes,
    finalTotal,
    perPersonEstimate: Math.round(finalTotal / Math.max(1, draft.adults + draft.children)),
    bookingAdvance: finalTotal, // 100% full payment only
  };
  draft.totalAmount = finalTotal;
  await draft.save();

  return { couponCode: draft.couponCode, quote: draft.pricingBreakdown, totalAmount: finalTotal };
};

export const acceptCheckoutTerms = async ({ userId, draftId, accepted, policyVersion = 'v1' }) => {
  if (!accepted) {
    throw new AppError('You must agree to the Voyantra booking terms and cancellation policy.', 400);
  }
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) throw new AppError('Booking draft not found.', 404);
  if (!draft.travellers?.length) {
    throw new AppError('Complete Traveller Details first.', 400);
  }
  if (!areDraftDocumentsComplete(draft)) {
    throw new AppError('Complete required document uploads before proceeding to payment.', 400);
  }

  draft.termsAccepted = true;
  draft.acceptedPolicyVersion = policyVersion;
  draft.currentStep = 4;
  await draft.save();
  return { currentStep: 4, termsAccepted: true };
};

export const createRazorpayOrderForDraft = async ({ userId, draftId }) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) throw new AppError('Booking draft not found or expired.', 404);

  const { bookingMode, allowPreviewTestCheckout, isLiveRazorpayKey } = getBookingCheckoutConfig();
  if (draft.isSample && !allowPreviewTestCheckout) {
    throw new AppError('Preview-only packages cannot be purchased.', 400);
  }
  if ((draft.isSample || draft.isTestBooking) && isLiveRazorpayKey) {
    throw new AppError('Test checkout cannot use live Razorpay credentials.', 400);
  }
  if (!draft.travellers?.length || !areDraftDocumentsComplete(draft) || !draft.termsAccepted) {
    throw new AppError('Complete traveller details, document uploads, and terms acceptance first.', 400);
  }

  // If already confirmed, return existing confirmation without creating a duplicate order
  if (draft.status === 'confirmed' && draft.bookingCode) {
    return {
      alreadyConfirmed: true,
      bookingCode: draft.bookingCode,
    };
  }

  // Server-authoritative 100% full payment in integer paise
  const fullAmountInr = Math.round(Number(draft.totalAmount));
  const amountPaise = fullAmountInr * 100;
  if (amountPaise <= 0) {
    throw new AppError('Invalid booking total.', 400);
  }

  const hasRazorpayKeys = Boolean(
    String(process.env.RAZORPAY_KEY_ID || '').trim() &&
      String(process.env.RAZORPAY_KEY_SECRET || '').trim()
  );

  if (bookingMode === 'test' && !hasRazorpayKeys) {
    const sandboxOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
    draft.razorpayOrderId = sandboxOrderId;
    draft.status = 'payment_pending';
    await draft.save();

    return {
      alreadyConfirmed: false,
      isSandboxMock: true,
      isTestBooking: Boolean(draft.isTestBooking || draft.isSample),
      orderId: sandboxOrderId,
      amountPaise,
      amountInr: fullAmountInr,
      currency: 'INR',
      keyId: '',
      draftId: draft.draftId,
      packageTitle: draft.packageTitle,
    };
  }

  const rzp = getRazorpayClient();
  const order = await rzp.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt: draft.draftId,
    notes: {
      draftId: draft.draftId,
      packageKey: draft.packageKey,
      destination: draft.destination,
      isTestBooking: String(Boolean(draft.isTestBooking || draft.isSample)),
    },
  });

  draft.razorpayOrderId = order.id;
  draft.status = 'payment_pending';
  await draft.save();

  return {
    alreadyConfirmed: false,
    isSandboxMock: false,
    isTestBooking: Boolean(draft.isTestBooking || draft.isSample),
    orderId: order.id,
    amountPaise: order.amount,
    amountInr: fullAmountInr,
    currency: order.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
    draftId: draft.draftId,
    packageTitle: draft.packageTitle,
  };
};

export const verifyRazorpayPaymentAndConfirm = async ({
  userId,
  draftId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) });
  if (!draft) throw new AppError('Booking draft not found.', 404);

  // Idempotency: return existing booking if this paymentId was already captured
  const existingPayment = await Payment.findOne({ razorpayPaymentId }).lean();
  if (existingPayment && existingPayment.status === 'captured') {
    const existingBooking = await Booking.findById(existingPayment.bookingId).lean();
    if (existingBooking) {
      return {
        bookingCode: existingBooking.bookingCode,
        paymentId: razorpayPaymentId,
        status: 'CONFIRMED',
        booking: formatBookingSummary(existingBooking),
      };
    }
  }

  const { bookingMode } = getBookingCheckoutConfig();
  const isSandboxMockPayment =
    bookingMode === 'test' &&
    String(razorpayOrderId || '').startsWith('order_test_') &&
    !String(process.env.RAZORPAY_KEY_SECRET || '').trim() &&
    razorpaySignature === 'sandbox_test_signature';

  if (
    !isSandboxMockPayment &&
    !verifyPaymentSignature({ orderId: razorpayOrderId, paymentId: razorpayPaymentId, signature: razorpaySignature })
  ) {
    draft.status = 'payment_failed';
    await draft.save();
    throw new AppError('Payment signature verification failed.', 400);
  }

  if (draft.razorpayOrderId && draft.razorpayOrderId !== razorpayOrderId) {
    throw new AppError('Order ID mismatch for this booking draft.', 400);
  }

  const isTestBooking = Boolean(draft.isTestBooking || draft.isSample || bookingMode === 'test');
  const bookingCode = draft.bookingCode || (await generateDailyBookingReference());
  const fullAmount = Math.round(Number(draft.totalAmount));
  const lead = draft.travellers?.[0] || {};

  const canonicalUserId = normalizeCanonicalUserId(userId);
  const createdBooking = await Booking.create({
    bookingCode,
    idempotencyKey: razorpayPaymentId,
    userId: canonicalUserId,
    packageKey: draft.packageKey,
    packageTitleSnapshot: draft.packageTitle,
    packageImageSnapshot: draft.packageImage,
    destinationSnapshot: draft.destination,
    itinerarySnapshot: draft.customization?.customizedItinerary || [],
    hotelSnapshot: draft.customization?.selectedRooms || {},
    transfersSnapshot: draft.customization?.selectedVehicleId || 'ac-sedan',
    pricingBreakdown: draft.pricingBreakdown,
    couponCode: draft.couponCode,
    acceptedPolicyVersion: draft.acceptedPolicyVersion || 'v1',
    termsAcceptedAt: new Date(),
    razorpayOrderId,
    razorpayPaymentId,
    startDate: new Date(draft.travelDate),
    endDate: new Date(draft.endDate),
    durationDays: draft.durationDays || 4,
    durationNights: draft.durationNights ?? 3,
    adultsCount: draft.adults,
    childrenCount: draft.children,
    travellers: draft.travellers,
    documents: draft.documents,
    baseAmount: draft.pricingBreakdown?.basePackageCost || fullAmount,
    taxesAmount: draft.pricingBreakdown?.taxesAmount || 0,
    discountAmount: draft.pricingBreakdown?.discountAmount || 0,
    totalAmount: fullAmount,
    currency: 'INR',
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    isTestBooking,
    bookingMode: draft.bookingMode || bookingMode,
    guideAssignment: {
      status: 'UNASSIGNED',
      history: [],
    },
  });

  await Payment.create({
    bookingId: createdBooking._id,
    userId: canonicalUserId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    amount: fullAmount,
    currency: 'INR',
    status: 'captured',
    isTestBooking,
    bookingMode: draft.bookingMode || bookingMode,
    paidAt: new Date(),
  });

  draft.status = 'confirmed';
  draft.razorpayPaymentId = razorpayPaymentId;
  draft.bookingId = createdBooking._id;
  draft.bookingCode = bookingCode;
  draft.currentStep = 4;
  await draft.save();

  // Send confirmation email (never blocks response; never exposes guide info)
  if (lead.email) {
    emailService
      .sendBookingConfirmationEmail({
        toEmail: lead.email,
        toName: lead.fullName,
        bookingCode,
        packageTitle: draft.packageTitle,
        destination: draft.destination,
        travelDates: `${draft.travelDate} to ${draft.endDate}`,
        travellersText: `${draft.adults} Adults${draft.children ? `, ${draft.children} Children` : ''}`,
        accommodationText: 'Confirmed as per selected room tiers',
        transfersText: draft.customization?.selectedVehicleId || 'Private AC Sedan',
        totalPaidText: formatINR(fullAmount),
      })
      .then(async (res) => {
        if (!res?.skipped) {
          await Booking.updateOne(
            { _id: createdBooking._id },
            { $set: { 'emailNotifications.confirmationSentAt': new Date() } }
          );
        }
      })
      .catch(() => {});
  }

  const verifiedBooking = {
    bookingCode,
    id: String(createdBooking._id),
    paymentId: razorpayPaymentId,
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    booking: formatBookingSummary(createdBooking),
    packageTitle: draft.packageTitle,
    destination: draft.destination,
    travelDate: draft.travelDate,
    endDate: draft.endDate,
    durationDays: draft.durationDays || 4,
    durationNights: draft.durationNights ?? 3,
    totalAmount: fullAmount,
  };
  return verifiedBooking;
};

export const handleRazorpayWebhook = async (rawBody, signature) => {
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new AppError('Invalid Razorpay webhook signature.', 400);
  }
  const event = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody));
  const eventName = event?.event;
  const paymentEntity = event?.payload?.payment?.entity;

  if (eventName === 'payment.captured' && paymentEntity?.order_id) {
    await Payment.updateOne(
      { razorpayOrderId: paymentEntity.order_id },
      { $set: { status: 'captured', razorpayPaymentId: paymentEntity.id, paidAt: new Date() } }
    );
  } else if (eventName === 'payment.failed' && paymentEntity?.order_id) {
    await BookingQuote.updateOne(
      { razorpayOrderId: paymentEntity.order_id, status: { $ne: 'confirmed' } },
      { $set: { status: 'payment_failed' } }
    );
  }
  return { received: true, event: eventName };
};

export const getCheckoutPaymentStatus = async ({ userId, draftId }) => {
  const draft = await BookingQuote.findOne({ draftId, userId: buildUserIdQueryFilter(userId) }).lean();
  if (!draft) throw new AppError('Booking draft not found.', 404);
  return {
    draftId: draft.draftId,
    status: draft.status,
    bookingCode: draft.bookingCode || null,
    razorpayOrderId: draft.razorpayOrderId || null,
    razorpayPaymentId: draft.razorpayPaymentId || null,
  };
};

// ============================================================================
// PDF GENERATION (RECEIPT / INVOICE & CUSTOMIZED ITINERARY — NO PII DOCUMENTS)
// ============================================================================

const FONT_DIR = path.resolve(process.cwd(), 'node_modules', 'dejavu-fonts-ttf', 'ttf');
const FONT_REGULAR_PATH = path.join(FONT_DIR, 'DejaVuSans.ttf');
const FONT_BOLD_PATH = path.join(FONT_DIR, 'DejaVuSans-Bold.ttf');
const HAS_UNICODE_FONTS = fs.existsSync(FONT_REGULAR_PATH) && fs.existsSync(FONT_BOLD_PATH);

const drawVoyantraPdfHeader = (doc, subtitle = 'Your Journey, Your Way.') => {
  const regularFont = HAS_UNICODE_FONTS ? 'VoyantraRegular' : 'Helvetica';
  const boldFont = HAS_UNICODE_FONTS ? 'VoyantraBold' : 'Helvetica-Bold';

  // Compass vector emblem
  doc.save();
  doc.circle(64, 58, 15).lineWidth(1.8).strokeColor('#00484B').stroke();
  doc.polygon([64, 47], [68, 58], [64, 69], [60, 58]).fillColor('#00484B').fill();
  doc.polygon([64, 47], [68, 58], [64, 58]).fillColor('#D69A18').fill();
  doc.restore();

  doc.font(boldFont).fontSize(20).fillColor('#00484B').text('VOYANTRA', 88, 45);
  doc.font(regularFont).fontSize(9.5).fillColor('#606060').text(subtitle, 88, 67);
  doc.moveTo(48, 86).lineTo(547, 86).lineWidth(1).strokeColor('#E2E5E4').stroke();
  doc.y = 100;
  return { regularFont, boldFont };
};

const buildPdfBuffer = (drawFn) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4', bufferPages: true });
    if (HAS_UNICODE_FONTS) {
      doc.registerFont('VoyantraRegular', FONT_REGULAR_PATH);
      doc.registerFont('VoyantraBold', FONT_BOLD_PATH);
      doc.font('VoyantraRegular');
    }
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    drawFn(doc);
    doc.end();
  });

export const generateBookingVoucherPdf = async ({ userId, bookingIdOrCode, type = 'receipt', allowAdmin = false }) => {
  const b = await findOwnedBooking(userId, bookingIdOrCode, { allowAdmin });
  const filename = toSafePdfFilename(b.bookingCode, type);
  const pricing = b.pricingBreakdown || {};
  const lead = (b.travellers || []).find((t) => t.isLead || t.is_lead) || (b.travellers || [])[0] || {};
  const additionalCharges =
    Number(pricing.roomUpgradeCost || 0) +
    Number(pricing.vehicleUpgradeCost || 0) +
    Number(pricing.activitiesCost || 0);
  const fmtDate = (d) =>
    d
      ? new Date(d).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'Asia/Kolkata',
        })
      : '—';

  const buffer = await buildPdfBuffer((doc) => {
    const { regularFont, boldFont } = drawVoyantraPdfHeader(doc);

    doc
      .font(boldFont)
      .fontSize(16)
      .fillColor('#171717')
      .text(type === 'itinerary' ? 'Customized Travel Itinerary' : 'Official Payment Receipt & Invoice');
    doc.moveDown(0.3);
    doc
      .font(regularFont)
      .fontSize(9.5)
      .fillColor('#4B5563')
      .text(`Booking Reference: ${b.bookingCode}   |   Booking Date: ${fmtDate(b.createdAt || new Date())}`);
    doc.moveDown(0.8);

    // Summary box
    const boxY = doc.y;
    doc.roundedRect(48, boxY, 499, 76, 6).fillAndStroke('#F7FAF9', '#D9E4E2');
    doc.font(boldFont).fontSize(11).fillColor('#00484B').text(b.packageTitleSnapshot || 'Tour Package', 62, boxY + 12);
    doc
      .font(regularFont)
      .fontSize(9.5)
      .fillColor('#303030')
      .text(`Destination: ${b.destinationSnapshot || '—'}   |   Duration: ${b.durationDays} Days / ${b.durationNights} Nights`, 62, boxY + 30)
      .text(`Travel Dates: ${fmtDate(b.startDate)} – ${fmtDate(b.endDate)}   |   Travellers: ${b.adultsCount} Adults${b.childrenCount > 0 ? `, ${b.childrenCount} Children` : ''}`, 62, boxY + 46);
    doc.y = boxY + 90;

    // Customer & Traveller list
    doc.font(boldFont).fontSize(11).fillColor('#00484B').text('Customer & Traveller Details');
    doc.moveDown(0.25);
    doc.font(regularFont).fontSize(9.5).fillColor('#303030');
    if (lead.fullName || lead.email) {
      doc.text(`Lead Contact: ${lead.fullName || 'Traveller'} (${lead.email || '—'}${lead.phone || lead.mobile ? `, ${lead.phone || lead.mobile}` : ''})`);
    }
    (b.travellers || []).forEach((t, idx) => {
      doc.text(`  ${idx + 1}. ${t.fullName || t.full_name || `Traveller ${idx + 1}`}${t.gender ? ` · ${t.gender}` : ''}${t.nationality ? ` · ${t.nationality}` : ''}`);
    });
    doc.moveDown(0.8);

    if (type !== 'itinerary') {
      doc.font(boldFont).fontSize(11).fillColor('#00484B').text('Itemized Payment Summary');
      doc.moveDown(0.3);

      const rows = [
        ['Base Package Amount', formatINR(b.baseAmount)],
        ...(additionalCharges > 0 ? [['Room, Vehicle & Activity Customizations', formatINR(additionalCharges)]] : []),
        ...(b.discountAmount > 0 ? [[`Promo Discount${b.couponCode ? ` (${b.couponCode})` : ''}`, `-${formatINR(b.discountAmount)}`]] : []),
        ['Taxes & GST (5%)', formatINR(b.taxesAmount)],
      ];

      rows.forEach(([label, val]) => {
        const y = doc.y;
        doc.font(regularFont).fontSize(10).fillColor('#303030').text(label, 52, y);
        doc.font(regularFont).fontSize(10).fillColor('#171717').text(val, 360, y, { width: 180, align: 'right' });
        doc.moveDown(0.35);
      });

      doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#D9E4E2').stroke();
      doc.moveDown(0.4);
      const totalY = doc.y;
      doc.font(boldFont).fontSize(12).fillColor('#00484B').text('Total Paid (Paid in Full)', 52, totalY);
      doc.font(boldFont).fontSize(12).fillColor('#00484B').text(formatINR(b.totalAmount), 360, totalY, { width: 180, align: 'right' });
      doc.moveDown(0.8);

      doc.font(regularFont).fontSize(9.5).fillColor('#303030');
      doc.text(`Payment Status: ${normalizePaymentStatus(b.paymentStatus)} (100% Full Payment)`);
      if (b.razorpayPaymentId) doc.text(`Transaction Reference: ${b.razorpayPaymentId}`);
      if (b.razorpayOrderId) doc.text(`Order Reference: ${b.razorpayOrderId}`);
    } else {
      doc.font(boldFont).fontSize(11).fillColor('#00484B').text('Stay, Meals & Transfer Plan');
      doc.moveDown(0.25);
      doc.font(regularFont).fontSize(9.5).fillColor('#303030');
      doc.text(`Private Vehicle & Airport Transfers: ${b.transfersSnapshot || b.customization?.selectedVehicleId || 'Included as per package'}`);
      const selectedRooms = b.hotelSnapshot && typeof b.hotelSnapshot === 'object' ? Object.entries(b.hotelSnapshot) : [];
      if (selectedRooms.length > 0) {
        selectedRooms.forEach(([stayId, roomId]) => {
          doc.text(`  • Stay (${stayId}): Room Category — ${roomId}`);
        });
      } else {
        doc.text('  • Accommodation & Daily Breakfast: Included as per confirmed package');
      }
      doc.moveDown(0.7);

      const itin = Array.isArray(b.itinerarySnapshot) ? b.itinerarySnapshot : [];
      if (itin.length) {
        doc.font(boldFont).fontSize(11).fillColor('#00484B').text('Day-by-Day Customized Itinerary');
        doc.moveDown(0.3);
        itin.forEach((d, idx) => {
          doc.font(boldFont).fontSize(10).fillColor('#171717').text(`Day ${d.dayNumber || idx + 1}: ${d.title || ''}`);
          doc.font(regularFont).fontSize(9).fillColor('#444444');
          if (d.morning) doc.text(`  Morning: ${d.morning}`);
          if (d.afternoon) doc.text(`  Afternoon: ${d.afternoon}`);
          if (d.evening) doc.text(`  Evening: ${d.evening}`);
          if (d.overnightStay) doc.text(`  Overnight Stay: ${d.overnightStay}`);
          doc.moveDown(0.35);
        });
      }

      doc.moveDown(0.4);
      doc.font(boldFont).fontSize(10).fillColor('#00484B').text('Policies & Support');
      doc.font(regularFont).fontSize(9).fillColor('#4B5563');
      doc.text('• Free cancellation up to 14 days before departure; 25% fee (7–13 days); 50% fee within 7 days.');
      doc.text('• Local guide details and pickup instructions are emailed 2 days prior to departure.');
    }

    doc.moveDown(1.5);
    doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#E2E5E4').stroke();
    doc.moveDown(0.5);
    doc.font(regularFont).fontSize(8.5).fillColor('#606060').text(
      'VOYANTRA Travel Desk · support@voyantra.in · Note: Identity documents are stored securely and omitted from printable PDFs.'
    );
  });

  return { filename, buffer };
};

export const generateCustomizedPackageItineraryPdf = async (payload = {}) => {
  const {
    packageId = 'voyantra-trip',
    packageTitle = 'Customized Travel Itinerary',
    badge = '',
    destination = '',
    country = '',
    travelDate = '',
    adults = 2,
    children = 0,
    hotelStays = [],
    itineraryDays = [],
    pricing = {},
    selectedActivitiesByDay = {},
    isSample = false,
  } = payload;

  const safeSlug = String(packageId).replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
  const filename = `${safeSlug}-customized-itinerary.pdf`;

  const buffer = await buildPdfBuffer((doc) => {
    const { regularFont, boldFont } = drawVoyantraPdfHeader(doc);

    doc.font(boldFont).fontSize(17).fillColor('#171717').text(packageTitle);
    if (badge) {
      doc.font(regularFont).fontSize(10).fillColor('#00484B').text(badge);
    }
    doc.moveDown(0.4);
    doc.font(regularFont).fontSize(10).fillColor('#303030');
    doc.text(`Destination: ${destination}${country ? `, ${country}` : ''}`);
    if (travelDate) doc.text(`Departure Date: ${travelDate}`);
    doc.text(`Travellers: ${adults} Adults${children > 0 ? `, ${children} Children` : ''}`);
    if (pricing?.selectedVehicleName) {
      doc.text(`Private Transfer: ${pricing.selectedVehicleName} (x${pricing.vehiclesRequired || 1})`);
    }
    doc.moveDown(0.8);

    if (Array.isArray(hotelStays) && hotelStays.length > 0) {
      doc.fontSize(12).fillColor('#00484B').text('Accommodation Plan');
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor('#303030');
      hotelStays.forEach((h) => {
        const chosen = (pricing?.roomBreakdown || []).find((r) => r.stayId === h.id);
        doc.text(
          `• ${h.hotelName} (${h.location || destination}) — ${h.nights} Nights | Room: ${chosen?.roomName || 'Standard'}`
        );
      });
      doc.moveDown(0.8);
    }

    if (Array.isArray(itineraryDays) && itineraryDays.length > 0) {
      doc.fontSize(12).fillColor('#00484B').text('Day-by-Day Customized Itinerary');
      doc.moveDown(0.4);
      itineraryDays.forEach((d) => {
        doc.fontSize(11).fillColor('#171717').text(`Day ${d.dayNumber}: ${d.title || ''}`);
        doc.fontSize(9.5).fillColor('#444444');
        if (d.morning) doc.text(`  Morning: ${d.morning}`);
        if (d.afternoon) doc.text(`  Afternoon: ${d.afternoon}`);
        if (d.evening) doc.text(`  Evening: ${d.evening}`);
        if (d.overnightStay) doc.text(`  Overnight: ${d.overnightStay}`);
        const dayActs = (selectedActivitiesByDay?.[d.dayNumber] || []).map((a) => a.name).filter(Boolean);
        if (dayActs.length > 0) {
          doc.fillColor('#00484B').text(`  Added Experiences: ${dayActs.join(', ')}`);
        }
        doc.moveDown(0.4);
      });
    }

    doc.moveDown(0.4);
    doc.fontSize(12).fillColor('#00484B').text('Estimated Price Summary (100% Full Payment)');
    doc.fontSize(10).fillColor('#171717');
    doc.text(`Total Amount (incl. GST): ${formatINR(pricing?.finalTotal || 0)}`);
    if (pricing?.perPersonEstimate) {
      doc.text(`Per Person Estimate: ${formatINR(pricing.perPersonEstimate)}`);
    }
    if (isSample) {
      doc.moveDown(0.5);
      doc.fontSize(9).fillColor('#606060').text('Customized itinerary generated dynamically by Voyantra.');
    }
  });

  return { filename, buffer };
};

// ============================================================================
// MY BOOKINGS, CANCELLATION & REFUNDS
// ============================================================================

export const getUserBookings = async ({ userId, status = 'all', search = '' }) => {
  const allDocs = await Booking.find({ userId: buildUserIdQueryFilter(userId), isActive: true })
    .sort({ startDate: -1, createdAt: -1 })
    .lean();

  const counts = {
    all: allDocs.length,
    upcoming: 0,
    ongoing: 0,
    completed: 0,
    cancelled: 0,
    pending_payment: 0,
  };

  for (const doc of allDocs) {
    const st = normalizeBookingStatus(doc.status);
    if (['CONFIRMED', 'ONGOING', 'PAYMENT_PENDING'].includes(st)) counts.upcoming += 1;
    if (st === 'ONGOING') counts.ongoing += 1;
    if (st === 'COMPLETED') counts.completed += 1;
    if (['CANCELLED', 'CANCELLATION_REQUESTED'].includes(st)) counts.cancelled += 1;
    if (['PAYMENT_PENDING', 'PAYMENT_FAILED'].includes(st)) counts.pending_payment += 1;
  }

  const normalizedStatus = String(status || 'all').toLowerCase();
  const normalizedSearch = String(search || '').trim().toLowerCase();

  const filtered = allDocs.filter((doc) => {
    const st = normalizeBookingStatus(doc.status);
    let matchesStatus = true;
    if (normalizedStatus === 'upcoming') {
      matchesStatus = ['CONFIRMED', 'ONGOING', 'PAYMENT_PENDING'].includes(st);
    } else if (normalizedStatus === 'completed') {
      matchesStatus = st === 'COMPLETED';
    } else if (normalizedStatus === 'cancelled') {
      matchesStatus = ['CANCELLED', 'CANCELLATION_REQUESTED'].includes(st);
    } else if (normalizedStatus === 'ongoing') {
      matchesStatus = st === 'ONGOING';
    } else if (normalizedStatus === 'pending_payment') {
      matchesStatus = ['PAYMENT_PENDING', 'PAYMENT_FAILED'].includes(st);
    }

    if (!matchesStatus) return false;
    if (!normalizedSearch) return true;

    return (
      String(doc.bookingCode || '').toLowerCase().includes(normalizedSearch) ||
      String(doc.packageTitleSnapshot || '').toLowerCase().includes(normalizedSearch) ||
      String(doc.destinationSnapshot || '').toLowerCase().includes(normalizedSearch)
    );
  });

  return {
    counts,
    bookings: filtered.map(formatBookingSummary),
  };
};

export const getBookingDetails = async ({ userId, bookingIdOrCode }) => {
  const doc = await findOwnedBooking(userId, bookingIdOrCode);
  const [payments, refund, review] = await Promise.all([
    Payment.find({ bookingId: doc._id, userId }).sort({ createdAt: -1 }).lean(),
    Refund.findOne({ bookingId: doc._id, userId }).sort({ createdAt: -1 }).lean(),
    Review.findOne({ bookingId: doc._id, userId }).lean(),
  ]);

  return {
    ...formatBookingSummary(doc),
    inclusions: doc.inclusionsSnapshot || [],
    itinerary: doc.itinerarySnapshot || [],
    hotel: doc.hotelSnapshot || null,
    roomType: doc.roomTypeSnapshot,
    transfers: doc.transfersSnapshot,
    cancellationPolicy: doc.cancellationPolicySnapshot,
    travellers: doc.travellers || [],
    items: doc.items || [],
    payments,
    refund: refund || null,
    review: review || null,
  };
};

export const getBookingRefund = async ({ userId, bookingIdOrCode }) => {
  const doc = await findOwnedBooking(userId, bookingIdOrCode);
  const refund = await Refund.findOne({ bookingId: doc._id, userId }).sort({ createdAt: -1 }).lean();

  return {
    bookingCode: doc.bookingCode,
    packageTitle: doc.packageTitleSnapshot,
    bookingStatus: normalizeBookingStatus(doc.status),
    paymentStatus: normalizePaymentStatus(doc.paymentStatus),
    refund: refund || null,
  };
};

const computeCancellationQuote = (booking) => {
  const start = new Date(booking.startDate);
  const now = new Date();
  const daysUntilTrip = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const total = Number(booking.totalAmount);

  let feePercent = 0;
  if (daysUntilTrip < 7) feePercent = 50;
  else if (daysUntilTrip < 14) feePercent = 25;

  const cancellationFee = Math.round((total * feePercent) / 100);
  const estimatedRefund = Math.max(0, total - cancellationFee);

  return {
    daysUntilTrip,
    feePercent,
    cancellationFee,
    estimatedRefund,
    currency: booking.currency || 'INR',
  };
};

export const cancelBooking = async ({
  userId,
  bookingIdOrCode,
  reason = '',
  previewOnly = false,
  allowAdmin = false,
}) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode, { allowAdmin });
  const st = normalizeBookingStatus(booking.status);

  if (['CANCELLED'].includes(st)) {
    throw new AppError('This booking has already been cancelled.', 400);
  }
  if (st === 'COMPLETED') {
    throw new AppError('Completed bookings cannot be cancelled.', 400);
  }

  const quote = computeCancellationQuote(booking);
  if (previewOnly) {
    return {
      bookingCode: booking.bookingCode,
      packageTitle: booking.packageTitleSnapshot,
      totalAmount: Number(booking.totalAmount),
      ...quote,
    };
  }

  const isPaid = ['PAID', 'paid'].includes(booking.paymentStatus);
  let providerRefundId = null;
  let refundStatus = 'initiated';

  if (isPaid && quote.estimatedRefund > 0 && booking.razorpayPaymentId && process.env.RAZORPAY_KEY_ID) {
    try {
      const rzp = getRazorpayClient();
      const rzpRefund = await rzp.payments.refund(booking.razorpayPaymentId, {
        amount: quote.estimatedRefund * 100,
        notes: { bookingCode: booking.bookingCode, reason: reason || 'Cancelled by user' },
      });
      providerRefundId = rzpRefund?.id || null;
      refundStatus = rzpRefund?.status === 'processed' ? 'processed' : 'initiated';
    } catch {
      refundStatus = 'initiated';
    }
  }

  const nextPaymentStatus = isPaid ? 'PROCESSING' : booking.paymentStatus;

  booking.status = 'CANCELLED';
  booking.paymentStatus = nextPaymentStatus;
  booking.cancellationReason = reason || 'Cancelled by traveller';
  booking.cancelledAt = new Date();
  if (booking.guideAssignment) {
    booking.guideAssignment.status = 'UNASSIGNED';
    booking.guideAssignment.scheduledNotifyAt = null;
  }
  await booking.save();

  if (isPaid) {
    await Refund.create({
      bookingId: booking._id,
      userId: booking.userId,
      razorpayRefundId: providerRefundId,
      refundAmount: quote.estimatedRefund,
      currency: booking.currency || 'INR',
      reason: booking.cancellationReason,
      status: refundStatus,
    });
  }

  const lead = booking.travellers?.[0];
  if (lead?.email) {
    emailService
      .sendBookingCancellationEmail({
        toEmail: lead.email,
        toName: lead.fullName,
        bookingCode: booking.bookingCode,
        packageTitle: booking.packageTitleSnapshot,
        refundAmountText: formatINR(quote.estimatedRefund),
        reason: booking.cancellationReason,
      })
      .catch(() => {});
  }

  return {
    bookingCode: booking.bookingCode,
    status: 'CANCELLED',
    paymentStatus: nextPaymentStatus,
    ...quote,
  };
};

export const submitBookingReview = async ({ userId, bookingIdOrCode, rating, title, comment }) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new AppError('Rating must be between 1 and 5.', 400);
  }

  return Review.findOneAndUpdate(
    { bookingId: booking._id },
    {
      $set: {
        userId,
        packageId: booking.packageId || null,
        rating: numericRating,
        title: title ? String(title).trim().slice(0, 140) : null,
        comment: comment ? String(comment).trim().slice(0, 1500) : null,
        isPublished: true,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );
};

// ============================================================================
// ADMIN BOOKING MANAGEMENT & MANUAL GUIDE ASSIGNMENT (2-DAY SCHEDULED EMAIL)
// ============================================================================

export const adminGetBookingsSummary = async ({ status = 'all', paymentStatus = 'all', search = '' } = {}) => {
  const all = await Booking.find({ isActive: true }).sort({ createdAt: -1 }).lean();

  const summary = {
    totalBookings: all.length,
    confirmedBookings: 0,
    pendingPayments: 0,
    failedPayments: 0,
    upcomingTrips: 0,
    ongoingTrips: 0,
    completedTrips: 0,
    cancelledBookings: 0,
    totalRevenueInr: 0,
    pendingGuideAssignments: 0,
  };

  for (const b of all) {
    const st = normalizeBookingStatus(b.status);
    const pt = normalizePaymentStatus(b.paymentStatus);
    if (st === 'CONFIRMED') summary.confirmedBookings += 1;
    if (st === 'PAYMENT_PENDING') summary.pendingPayments += 1;
    if (st === 'PAYMENT_FAILED' || pt === 'FAILED') summary.failedPayments += 1;
    if (['CONFIRMED', 'PAYMENT_PENDING'].includes(st)) summary.upcomingTrips += 1;
    if (st === 'ONGOING') summary.ongoingTrips += 1;
    if (st === 'COMPLETED') summary.completedTrips += 1;
    if (st === 'CANCELLED') summary.cancelledBookings += 1;
    if (pt === 'PAID') summary.totalRevenueInr += Number(b.totalAmount || 0);
    if (st === 'CONFIRMED' && (!b.guideAssignment?.status || b.guideAssignment.status === 'UNASSIGNED')) {
      summary.pendingGuideAssignments += 1;
    }
  }

  const q = String(search || '').trim().toLowerCase();
  const filtered = all.filter((b) => {
    const st = normalizeBookingStatus(b.status);
    const pt = normalizePaymentStatus(b.paymentStatus);
    if (status !== 'all' && st !== status) return false;
    if (paymentStatus !== 'all' && pt !== paymentStatus) return false;
    if (!q) return true;
    return (
      String(b.bookingCode || '').toLowerCase().includes(q) ||
      String(b.packageTitleSnapshot || '').toLowerCase().includes(q) ||
      String(b.destinationSnapshot || '').toLowerCase().includes(q)
    );
  });

  return {
    summary,
    bookings: filtered.map((b) => ({
      ...formatBookingSummary(b),
      customerName: b.travellers?.[0]?.fullName || 'Traveller',
      customerEmail: b.travellers?.[0]?.email || '',
    })),
  };
};

export const adminAssignGuide = async ({
  adminUserId,
  bookingIdOrCode,
  guideName,
  guidePhone,
  pickupLocation,
  pickupTime = '09:00',
  vehicleInfo = '',
  specialInstructions = '',
}) => {
  const booking = await findOwnedBooking(adminUserId, bookingIdOrCode, { allowAdmin: true });
  if (normalizeBookingStatus(booking.status) !== 'CONFIRMED') {
    throw new AppError('Local guides can only be assigned to confirmed bookings.', 400);
  }
  if (!guideName || !guidePhone || !pickupLocation) {
    throw new AppError('Guide name, contact phone, and pickup location are required.', 400);
  }

  // Prevent conflicting guide assignments on overlapping travel dates
  const conflict = await Booking.findOne({
    _id: { $ne: booking._id },
    isActive: true,
    status: { $in: ['CONFIRMED', 'confirmed', 'ONGOING', 'ongoing'] },
    'guideAssignment.guideName': guideName,
    startDate: { $lte: booking.endDate },
    endDate: { $gte: booking.startDate },
  }).lean();

  if (conflict) {
    throw new AppError(
      `Guide "${guideName}" is already assigned to booking ${conflict.bookingCode} on overlapping dates.`,
      409
    );
  }

  const daysBefore = Number(process.env.GUIDE_EMAIL_DAYS_BEFORE || 2);
  const [hh, mm] = String(process.env.GUIDE_EMAIL_TIME || '10:00').split(':').map(Number);
  const scheduledDate = new Date(booking.startDate);
  scheduledDate.setDate(scheduledDate.getDate() - daysBefore);
  scheduledDate.setHours(hh || 10, mm || 0, 0, 0);

  const isAlreadyNotified = Boolean(booking.guideAssignment?.notifiedAt);
  const shouldSendNow = scheduledDate <= new Date();

  const historyEntry = {
    guideName,
    guidePhone,
    pickupLocation,
    pickupTime,
    assignedAt: new Date(),
    assignedBy: adminUserId,
  };

  booking.guideAssignment = {
    status: shouldSendNow ? 'NOTIFIED' : 'NOTIFICATION_SCHEDULED',
    guideName,
    guidePhone,
    pickupLocation,
    pickupTime,
    vehicleInfo,
    specialInstructions,
    assignedAt: new Date(),
    assignedBy: adminUserId,
    scheduledNotifyAt: scheduledDate,
    notifiedAt: shouldSendNow ? new Date() : booking.guideAssignment?.notifiedAt || null,
    urgentAlert: false,
    history: [...(booking.guideAssignment?.history || []), historyEntry],
  };
  await booking.save();

  const lead = booking.travellers?.[0];
  if (shouldSendNow && lead?.email) {
    await emailService
      .sendGuideDetailsEmail({
        toEmail: lead.email,
        toName: lead.fullName,
        bookingCode: booking.bookingCode,
        destination: booking.destinationSnapshot,
        guideName,
        guidePhone,
        pickupLocation,
        pickupTime,
        vehicleInfo,
        specialInstructions,
        isUpdate: isAlreadyNotified,
      })
      .catch(() => {});
  }

  return {
    bookingCode: booking.bookingCode,
    guideStatus: booking.guideAssignment.status,
    scheduledNotifyAt: scheduledDate.toISOString(),
    sentImmediately: shouldSendNow,
  };
};

export const processDueGuideNotifications = async () => {
  const now = new Date();
  const dueBookings = await Booking.find({
    isActive: true,
    status: { $in: ['CONFIRMED', 'confirmed'] },
    'guideAssignment.status': 'NOTIFICATION_SCHEDULED',
    'guideAssignment.scheduledNotifyAt': { $lte: now },
  });

  let sentCount = 0;
  for (const b of dueBookings) {
    const lead = b.travellers?.[0];
    if (lead?.email && b.guideAssignment?.guideName) {
      await emailService
        .sendGuideDetailsEmail({
          toEmail: lead.email,
          toName: lead.fullName,
          bookingCode: b.bookingCode,
          destination: b.destinationSnapshot,
          guideName: b.guideAssignment.guideName,
          guidePhone: b.guideAssignment.guidePhone,
          pickupLocation: b.guideAssignment.pickupLocation,
          pickupTime: b.guideAssignment.pickupTime,
          vehicleInfo: b.guideAssignment.vehicleInfo,
          specialInstructions: b.guideAssignment.specialInstructions,
        })
        .catch(() => {});
      b.guideAssignment.status = 'NOTIFIED';
      b.guideAssignment.notifiedAt = new Date();
      b.emailNotifications = {
        ...(b.emailNotifications || {}),
        guideSentAt: new Date(),
      };
      await b.save();
      sentCount += 1;
    }
  }
  return sentCount;
};

export default {
  calculateAgeOnDate,
  getDocumentRequirementsForTraveller,
  saveCheckoutTravellers,
  uploadCheckoutDocument,
  removeCheckoutDocument,
  applyCheckoutCoupon,
  acceptCheckoutTerms,
  createRazorpayOrderForDraft,
  verifyRazorpayPaymentAndConfirm,
  handleRazorpayWebhook,
  getCheckoutPaymentStatus,
  generateBookingVoucherPdf,
  getUserBookings,
  getBookingDetails,
  getBookingRefund,
  cancelBooking,
  submitBookingReview,
  adminGetBookingsSummary,
  adminAssignGuide,
  processDueGuideNotifications,
};
