import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// ============================================================================
// 1. MONGODB ATLAS CONNECTION (MONGOOSE)
// ============================================================================

let connectionPromise = null;

// Fail fast instead of hanging 10000ms buffering operations when disconnected
mongoose.set('bufferCommands', false);

export const isValidUserId = (v) => {
  if (v === null || v === undefined || v === '') return false;
  if (typeof v === 'number') return Number.isInteger(v) && v > 0;
  if (v instanceof mongoose.Types.ObjectId) return true;
  const s = String(v).trim();
  if (/^[1-9]\d*$/.test(s)) return true;
  return mongoose.Types.ObjectId.isValid(s);
};

export const normalizeCanonicalUserId = (v) => {
  if (v === null || v === undefined || v === '') return v;
  if (typeof v === 'number' && Number.isInteger(v) && v > 0) return v;
  if (v instanceof mongoose.Types.ObjectId) return v;
  const s = String(v).trim();
  if (/^[1-9]\d*$/.test(s)) return Number(s);
  if (mongoose.Types.ObjectId.isValid(s)) return new mongoose.Types.ObjectId(s);
  return v;
};

export const buildUserIdQueryFilter = (v) => {
  if (v === null || v === undefined || v === '') return v;
  const s = String(v).trim();
  if (/^[1-9]\d*$/.test(s)) {
    return { $in: [Number(s), s] };
  }
  if (mongoose.Types.ObjectId.isValid(s)) {
    return { $in: [new mongoose.Types.ObjectId(s), s] };
  }
  return v;
};

const userIdRefField = (required = false) => ({
  type: mongoose.Schema.Types.Mixed,
  ref: 'User',
  required,
  validate: {
    validator: (v) => (!required && (v === null || v === undefined)) || isValidUserId(v),
    message: 'Invalid user reference ID.',
  },
});

export const connectMongo = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  const uri = String(process.env.MONGODB_URI || '').trim();
  if (!uri) {
    const err = new Error('MONGODB_URI environment variable is not configured.');
    err.statusCode = 503;
    err.isOperational = true;
    throw err;
  }

  const dbName = String(process.env.MONGODB_DB_NAME || 'voyantra').trim();

  connectionPromise = mongoose
    .connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 2,
      retryWrites: true,
    })
    .then((m) => {
      console.log(`[MongoDB] Connected to database "${dbName}".`);
      return m.connection;
    })
    .catch((err) => {
      connectionPromise = null;
      console.error('[MongoDB] Connection failed:', err.message);
      throw err;
    });

  return connectionPromise;
};

export const testDatabaseConnection = async () => {
  const conn = await connectMongo();
  if (!conn.db) {
    throw new Error('MongoDB database handle is unavailable.');
  }
  await conn.db.admin().ping();
  return true;
};

export const closeDatabasePool = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    connectionPromise = null;
  }
};

// ============================================================================
// 2. MONGOOSE SCHEMAS & MODELS (SAFE AGAINST OverwriteModelError)
// ============================================================================

const userSchema = new mongoose.Schema(
  {
    _id: {
      type: mongoose.Schema.Types.Mixed,
      default: () => new mongoose.Types.ObjectId(),
      validate: {
        validator: (v) =>
          mongoose.Types.ObjectId.isValid(String(v)) ||
          (typeof v === 'number' && Number.isInteger(v) && v > 0),
        message: 'Invalid user ID.',
      },
    },
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    id: { type: Number, index: { sparse: true } },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    firstName: { type: String, trim: true, maxlength: 80 },
    lastName: { type: String, trim: true, maxlength: 80 },
    username: { type: String, trim: true, lowercase: true, maxlength: 60 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 190, unique: true },
    mobile: { type: String, trim: true, maxlength: 25, default: null },
    countryCode: { type: String, trim: true, maxlength: 10, default: '+91' },
    passwordHash: { type: String, default: null, select: false },
    password_hash: { type: String, default: null, select: false },
    googleId: { type: String, trim: true, default: null },
    google_id: { type: String, trim: true, default: null },
    profileImage: { type: String, default: null },
    avatarUrl: { type: String, default: null },
    role: {
      type: String,
      enum: ['super_admin', 'user', 'traveller', 'hotel_partner', 'guide', 'travel_agency'],
      default: 'user',
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'blocked'],
      default: 'active',
      index: true,
    },
    isActive: { type: Boolean, default: true },
    is_active: { type: mongoose.Schema.Types.Mixed, default: 1 },
    isVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    mobileVerifiedAt: { type: Date, default: null },
    termsAcceptedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' }
);
userSchema.index(
  { username: 1 },
  { unique: true, partialFilterExpression: { username: { $type: 'string', $gt: '' } } }
);
userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string', $gt: '' } } }
);

const pendingRegistrationSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    username: { type: String, required: true, trim: true, lowercase: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    mobile: { type: String, required: true, trim: true },
    countryCode: { type: String, default: '+91' },
    passwordHash: { type: String, required: true },
    termsAcceptedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true, collection: 'pendingRegistrations' }
);

const emailOtpSchema = new mongoose.Schema(
  {
    challengeId: { type: String, required: true, unique: true, index: true },
    userId: userIdRefField(false),
    pendingRegistrationId: { type: mongoose.Schema.Types.ObjectId, ref: 'PendingRegistration', default: null },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    purpose: { type: String, enum: ['registration', 'login', 'password_reset'], required: true },
    otpDigest: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    resendCount: { type: Number, default: 0 },
    resendAvailableAt: { type: Date, default: Date.now },
    lastSentAt: { type: Date, default: Date.now },
    consumedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true, collection: 'emailOtpVerifications' }
);
emailOtpSchema.index({ email: 1, purpose: 1, consumedAt: 1 });

const userSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true },
    userId: { ...userIdRefField(true), index: true },
    legacyUserId: { type: Number, default: null },
    rememberMe: { type: Boolean, default: false },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true, collection: 'userSessions' }
);

const authIdentitySchema = new mongoose.Schema(
  {
    userId: { ...userIdRefField(true), index: true },
    legacyUserId: { type: Number, default: null },
    provider: { type: String, enum: ['google', 'local'], required: true },
    providerUserId: { type: String, required: true },
    providerEmail: { type: String, lowercase: true, trim: true, default: null },
  },
  { timestamps: true, collection: 'authIdentities' }
);
authIdentitySchema.index({ provider: 1, providerUserId: 1 }, { unique: true });

const loginHistorySchema = new mongoose.Schema(
  {
    userId: { ...userIdRefField(false), index: true },
    legacyUserId: { type: Number, default: null },
    identifier: { type: String, default: null },
    authMethod: { type: String, enum: ['password', 'email_otp', 'google'], required: true },
    success: { type: Boolean, required: true },
    failureReason: { type: String, default: null },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { timestamps: true, collection: 'loginHistory' }
);

const passwordResetTokenSchema = new mongoose.Schema(
  {
    userId: { ...userIdRefField(true), index: true },
    tokenHash: { type: String, required: true, unique: true },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true, collection: 'passwordResetTokens' }
);

const destinationSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    destinationId: { type: String, trim: true, lowercase: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    stateOrProvince: { type: String, trim: true, default: null },
    region: { type: String, enum: ['india', 'international'], default: 'india', index: true },
    shortTagline: { type: String, default: null },
    description: { type: String, default: null },
    imageUrl: { type: String, default: null },
    heroImageUrl: { type: String, default: null },
    attractions: [{ type: String }],
    travelThemes: [{ type: String }],
    bestTimeToVisit: { type: String, default: null },
    isFeatured: { type: Boolean, default: false, index: true },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'destinations' }
);

const packageSchema = new mongoose.Schema(
  {
    packageId: { type: String, required: true, unique: true, trim: true },
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    destinationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Destination', default: null, index: true },
    legacyDestinationId: { type: Number, default: null },
    destinationName: { type: String, trim: true, default: '' },
    destinationSlug: { type: String, trim: true, lowercase: true, default: '', index: true },
    country: { type: String, trim: true, default: 'India' },
    region: { type: String, enum: ['india', 'international'], default: 'india', index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    subtitle: { type: String, default: null },
    description: { type: String, default: null },
    tripStyle: { type: String, default: 'Adventure', index: true },
    duration: {
      days: { type: Number, required: true, min: 1 },
      nights: { type: Number, required: true, min: 0 },
      label: { type: String, default: '' },
    },
    pricing: {
      adultPrice: { type: Number, required: true, min: 0 },
      adultPricePaise: { type: Number, default: 0 },
      childPriceRate: { type: Number, default: 0.7 },
      originalPrice: { type: Number, default: null },
      currency: { type: String, default: 'INR' },
    },
    images: [{ type: String }],
    heroImageUrl: { type: String, default: null },
    highlights: [{ type: String }],
    facilities: [{ type: String }],
    amenities: [{ type: String }],
    inclusions: [
      {
        inclusionType: {
          type: String,
          enum: ['stay', 'meals', 'transfers', 'activities', 'guide', 'flights', 'other'],
          default: 'other',
        },
        label: { type: String, required: true },
        details: { type: String, default: null },
        isIncluded: { type: Boolean, default: true },
      },
    ],
    exclusions: [{ type: String }],
    themes: [{ type: String }],
    attractions: [{ type: String }],
    itinerary: [
      {
        dayNumber: { type: Number, required: true },
        title: { type: String, required: true },
        location: { type: String, default: '' },
        description: { type: String, default: '' },
        morning: { type: String, default: '' },
        afternoon: { type: String, default: '' },
        evening: { type: String, default: '' },
        image: { type: String, default: null },
        meals: [{ type: String }],
        mealsIncluded: { type: String, default: null },
        stayInfo: { type: String, default: null },
        overnightStay: { type: String, default: '' },
      },
    ],
    stays: [{ type: mongoose.Schema.Types.Mixed }],
    transfers: [{ type: mongoose.Schema.Types.Mixed }],
    activities: [{ type: mongoose.Schema.Types.Mixed }],
    policies: {
      cancellationPolicy: { type: String, default: null },
      sections: [{ type: mongoose.Schema.Types.Mixed }],
    },
    faqs: [{ category: String, question: String, answer: String }],
    rating: { type: Number, default: 4.8 },
    reviewCount: { type: Number, default: 0 },
    isTrending: { type: Boolean, default: false, index: true },
    trendingOrder: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    isPreview: { type: Boolean, default: false },
    needsReview: { type: Boolean, default: false },
    reviewNotes: [{ type: String }],
  },
  { timestamps: true, collection: 'packages' }
);
packageSchema.index({ isActive: 1, region: 1, isTrending: -1, trendingOrder: 1 });
packageSchema.index({ 'pricing.adultPrice': 1, isActive: 1 });

const travelCategorySchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    description: { type: String, default: null },
    iconKey: { type: String, default: null },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'travelCategories' }
);

const travelAgencySchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    userId: userIdRefField(false),
    agencyName: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    city: { type: String, default: null },
    country: { type: String, default: 'India' },
    rating: { type: Number, default: 4.5 },
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'travelAgencies' }
);

const hotelSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    userId: userIdRefField(false),
    destinationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Destination', default: null, index: true },
    legacyDestinationId: { type: Number, default: null },
    destinationName: { type: String, default: '' },
    country: { type: String, default: '' },
    region: { type: String, enum: ['india', 'international'], default: 'india' },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    starRating: { type: Number, default: 4 },
    address: { type: String, default: null },
    description: { type: String, default: null },
    imageUrl: { type: String, default: null },
    images: [{ type: String }],
    facilities: [{ type: String }],
    amenities: [{ type: String }],
    rooms: [
      {
        roomId: { type: String, required: true },
        roomType: { type: String, required: true },
        name: { type: String, required: true },
        bedType: { type: String, default: '1 Queen Bed' },
        maxGuests: { type: Number, default: 3 },
        pricePerNight: { type: Number, default: 0 },
        upgradePrice: { type: Number, default: 0 },
        pricingType: { type: String, default: 'per_room_per_night' },
        mealPlan: { type: String, default: 'Breakfast Included' },
        amenities: [{ type: String }],
        images: [{ type: String }],
        availableRooms: { type: Number, default: 5 },
        isActive: { type: Boolean, default: true },
      },
    ],
    checkInTime: { type: String, default: '14:00' },
    checkoutTime: { type: String, default: '11:00' },
    cancellationPolicy: { type: String, default: null },
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'hotels' }
);

const localGuideSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    userId: userIdRefField(false),
    destinationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Destination', default: null, index: true },
    legacyDestinationId: { type: Number, default: null },
    destinationName: { type: String, default: '' },
    country: { type: String, default: '' },
    region: { type: String, enum: ['india', 'international'], default: 'india' },
    fullName: { type: String, required: true, trim: true },
    bio: { type: String, default: null },
    languages: { type: String, default: 'English, Hindi' },
    specialty: { type: String, default: null },
    pricePerDay: { type: Number, default: 2500 },
    rating: { type: Number, default: 4.8 },
    avatarUrl: { type: String, default: null },
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'guides' }
);

const vehicleOptionSchema = new mongoose.Schema(
  {
    vehicleId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    image: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1 },
    luggageCapacity: { type: String, default: '2 Medium Bags' },
    isAc: { type: Boolean, default: true },
    isPrivate: { type: Boolean, default: true },
    upgradePrice: { type: Number, default: 0 },
    pricingType: { type: String, default: 'per_vehicle' },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'vehicles' }
);

const offerSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    title: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    description: { type: String, default: null },
    discountType: { type: String, enum: ['percent', 'flat'], default: 'percent' },
    discountValue: { type: Number, required: true },
    maxDiscount: { type: Number, default: null },
    validFrom: { type: Date, default: null },
    validTo: { type: Date, default: null },
    badgeText: { type: String, default: null },
    imageUrl: { type: String, default: null },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'offers' }
);

const wishlistSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    userId: { ...userIdRefField(true), index: true },
    legacyUserId: { type: Number, default: null },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', default: null },
    legacyPackageId: { type: Number, default: null },
    packageKey: { type: String, required: true, trim: true },
  },
  { timestamps: true, collection: 'wishlists' }
);
wishlistSchema.index({ userId: 1, packageKey: 1 }, { unique: true });

const bookingSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    bookingCode: { type: String, required: true, unique: true, trim: true },
    idempotencyKey: { type: String, default: null },
    userId: { ...userIdRefField(true), index: true },
    legacyUserId: { type: Number, default: null },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', default: null },
    legacyPackageId: { type: Number, default: null },
    packageKey: { type: String, default: null },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: 'TravelAgency', default: null },
    hotelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', default: null },
    packageTitleSnapshot: { type: String, required: true },
    packageSlugSnapshot: { type: String, default: null },
    packageImageSnapshot: { type: String, default: null },
    destinationSnapshot: { type: String, default: null },
    agencyNameSnapshot: { type: String, default: null },
    inclusionsSnapshot: { type: mongoose.Schema.Types.Mixed, default: [] },
    itinerarySnapshot: { type: mongoose.Schema.Types.Mixed, default: [] },
    hotelSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    roomTypeSnapshot: { type: String, default: null },
    transfersSnapshot: { type: String, default: null },
    cancellationPolicySnapshot: { type: String, default: null },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    durationDays: { type: Number, required: true },
    durationNights: { type: Number, required: true },
    adultsCount: { type: Number, default: 2 },
    childrenCount: { type: Number, default: 0 },
    infantsCount: { type: Number, default: 0 },
    travellers: [
      {
        title: String,
        fullName: String,
        dob: String,
        age: Number,
        gender: String,
        mobile: String,
        email: String,
        nationality: String,
        foodPreference: String,
        dietaryRequirements: String,
        accessibilityRequirements: String,
        specialRequests: String,
        emergencyContactName: String,
        emergencyContactNumber: String,
        travellerType: { type: String, enum: ['adult', 'child', 'infant'], default: 'adult' },
        isLead: { type: Boolean, default: false },
      },
    ],
    documents: [{ type: mongoose.Schema.Types.Mixed }],
    items: [
      {
        itemType: String,
        title: String,
        quantity: Number,
        unitPrice: Number,
        totalPrice: Number,
      },
    ],
    pricingBreakdown: { type: mongoose.Schema.Types.Mixed, default: null },
    couponCode: { type: String, default: null },
    acceptedPolicyVersion: { type: String, default: 'v1' },
    termsAcceptedAt: { type: Date, default: null },
    razorpayOrderId: { type: String, default: null, index: true },
    razorpayPaymentId: { type: String, default: null, index: true },
    baseAmount: { type: Number, required: true },
    taxesAmount: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: [
        'pending_payment',
        'confirmed',
        'ongoing',
        'completed',
        'cancelled',
        'refunded',
        'DRAFT',
        'PAYMENT_PENDING',
        'PAYMENT_PROCESSING',
        'PAYMENT_FAILED',
        'CONFIRMED',
        'ONGOING',
        'COMPLETED',
        'CANCELLATION_REQUESTED',
        'CANCELLED',
      ],
      default: 'PAYMENT_PENDING',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: [
        'pending',
        'paid',
        'failed',
        'refund_initiated',
        'refunded',
        'PENDING',
        'PROCESSING',
        'PAID',
        'FAILED',
        'PARTIALLY_REFUNDED',
        'REFUNDED',
      ],
      default: 'PENDING',
    },
    guideAssignment: {
      status: {
        type: String,
        enum: ['NOT_REQUIRED', 'UNASSIGNED', 'ASSIGNED', 'NOTIFICATION_SCHEDULED', 'NOTIFIED'],
        default: 'UNASSIGNED',
      },
      guideId: { type: mongoose.Schema.Types.Mixed, default: null },
      guideName: { type: String, default: null },
      guidePhone: { type: String, default: null },
      pickupDate: { type: String, default: null },
      pickupTime: { type: String, default: null },
      pickupLocation: { type: String, default: null },
      vehicleInfo: { type: String, default: null },
      specialInstructions: { type: String, default: null },
      assignedAt: { type: Date, default: null },
      assignedBy: { ...userIdRefField(false) },
      scheduledNotifyAt: { type: Date, default: null, index: true },
      notifiedAt: { type: Date, default: null },
      urgentAlert: { type: Boolean, default: false },
      history: [{ type: mongoose.Schema.Types.Mixed }],
    },
    emailNotifications: {
      confirmationSentAt: { type: Date, default: null },
      guideSentAt: { type: Date, default: null },
      cancellationSentAt: { type: Date, default: null },
      refundSentAt: { type: Date, default: null },
      guideChangeSentAt: { type: Date, default: null },
      logs: [{ type: mongoose.Schema.Types.Mixed }],
    },
    documentAuditLogs: [{ type: mongoose.Schema.Types.Mixed }],
    isTestBooking: { type: Boolean, default: false, index: true },
    bookingMode: { type: String, enum: ['production', 'test'], default: 'production' },
    cancellationReason: { type: String, default: null },
    cancelledAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'bookings' }
);
bookingSchema.index({ userId: 1, status: 1, startDate: -1 });
bookingSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string', $gt: '' } } }
);

const paymentSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    legacyBookingId: { type: Number, default: null },
    userId: { ...userIdRefField(true), index: true },
    razorpayOrderId: { type: String, default: null, index: true },
    razorpayPaymentId: { type: String, default: null },
    razorpaySignature: { type: String, default: null },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    paymentMethod: { type: String, default: null },
    status: { type: String, enum: ['created', 'authorized', 'captured', 'failed', 'refunded'], default: 'created' },
    isTestBooking: { type: Boolean, default: false, index: true },
    bookingMode: { type: String, enum: ['production', 'test'], default: 'production' },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'payments' }
);
paymentSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: 'string', $gt: '' } } }
);

const refundSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    userId: userIdRefField(true),
    razorpayRefundId: { type: String, default: null },
    refundAmount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    reason: { type: String, default: null },
    status: { type: String, enum: ['initiated', 'processed', 'failed'], default: 'initiated' },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'refunds' }
);

const reviewSchema = new mongoose.Schema(
  {
    legacyId: { type: Number, index: { unique: true, sparse: true } },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    userId: { ...userIdRefField(true), index: true },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', default: null, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: null },
    comment: { type: String, default: null },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'reviews' }
);

const packageCustomizationDraftSchema = new mongoose.Schema(
  {
    userId: userIdRefField(true),
    packageKey: { type: String, required: true, trim: true },
    travelDate: { type: String, required: true },
    adults: { type: Number, default: 2 },
    children: { type: Number, default: 0 },
    tripStyle: { type: String, default: null },
    state: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'packageCustomizations' }
);
packageCustomizationDraftSchema.index({ userId: 1, packageKey: 1 }, { unique: true });

const bookingQuoteSchema = new mongoose.Schema(
  {
    draftId: { type: String, required: true, unique: true },
    userId: { ...userIdRefField(true), index: true },
    packageKey: { type: String, required: true },
    packageTitle: { type: String, required: true },
    destination: { type: String, required: true },
    country: { type: String, default: 'India' },
    region: { type: String, enum: ['india', 'international'], default: 'india' },
    packageImage: { type: String, default: null },
    travelDate: { type: String, required: true },
    endDate: { type: String, required: true },
    durationDays: { type: Number, default: 4 },
    durationNights: { type: Number, default: 3 },
    adults: { type: Number, default: 2 },
    children: { type: Number, default: 0 },
    isSample: { type: Boolean, default: false },
    isTestBooking: { type: Boolean, default: false, index: true },
    bookingMode: { type: String, enum: ['production', 'test'], default: 'production' },
    currentStep: { type: Number, default: 1 },
    travellers: [{ type: mongoose.Schema.Types.Mixed }],
    documents: [{ type: mongoose.Schema.Types.Mixed }],
    termsAccepted: { type: Boolean, default: false },
    acceptedPolicyVersion: { type: String, default: 'v1' },
    couponCode: { type: String, default: null },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    bookingCode: { type: String, default: null },
    customization: { type: mongoose.Schema.Types.Mixed, default: {} },
    pricingBreakdown: { type: mongoose.Schema.Types.Mixed, default: {} },
    totalAmount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['draft', 'repricing_required', 'payment_pending', 'payment_failed', 'confirmed', 'expired'],
      default: 'draft',
    },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true, collection: 'bookingQuotes' }
);

const aiPackageDraftSchema = new mongoose.Schema(
  {
    cacheKey: { type: String, required: true, unique: true, trim: true },
    packageId: { type: String, required: true, index: true, trim: true },
    destination: { type: String, default: '' },
    packageVersion: { type: String, default: 'v1' },
    modelName: { type: String, default: 'gemini-3.1-flash-lite' },
    overview: { type: String, default: '' },
    highlights: [{ type: String }],
    itinerary: [{ title: String, morning: String, afternoon: String, evening: String }],
    stays: [{ type: mongoose.Schema.Types.Mixed }],
    transfers: [{ type: mongoose.Schema.Types.Mixed }],
    faq: [{ question: String, answer: String }],
    payload: { type: mongoose.Schema.Types.Mixed, default: null },
    generationStatus: { type: String, enum: ['generated', 'fallback', 'review_required'], default: 'generated' },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'aiPackageDrafts' }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const PendingRegistration =
  mongoose.models.PendingRegistration || mongoose.model('PendingRegistration', pendingRegistrationSchema);
export const EmailOtpVerification =
  mongoose.models.EmailOtpVerification || mongoose.model('EmailOtpVerification', emailOtpSchema);
export const UserSession =
  mongoose.models.UserSession || mongoose.model('UserSession', userSessionSchema);
export const AuthIdentity =
  mongoose.models.AuthIdentity || mongoose.model('AuthIdentity', authIdentitySchema);
export const LoginHistory =
  mongoose.models.LoginHistory || mongoose.model('LoginHistory', loginHistorySchema);
export const PasswordResetToken =
  mongoose.models.PasswordResetToken || mongoose.model('PasswordResetToken', passwordResetTokenSchema);
export const Destination =
  mongoose.models.Destination || mongoose.model('Destination', destinationSchema);
export const Package = mongoose.models.Package || mongoose.model('Package', packageSchema);
export const TravelCategory =
  mongoose.models.TravelCategory || mongoose.model('TravelCategory', travelCategorySchema);
export const TravelAgency =
  mongoose.models.TravelAgency || mongoose.model('TravelAgency', travelAgencySchema);
export const Hotel = mongoose.models.Hotel || mongoose.model('Hotel', hotelSchema);
export const LocalGuide =
  mongoose.models.LocalGuide || mongoose.model('LocalGuide', localGuideSchema);
export const VehicleOption =
  mongoose.models.VehicleOption || mongoose.model('VehicleOption', vehicleOptionSchema);
export const Offer = mongoose.models.Offer || mongoose.model('Offer', offerSchema);
export const Wishlist = mongoose.models.Wishlist || mongoose.model('Wishlist', wishlistSchema);
export const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
export const Refund = mongoose.models.Refund || mongoose.model('Refund', refundSchema);
export const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);
export const PackageCustomizationDraft =
  mongoose.models.PackageCustomizationDraft ||
  mongoose.model('PackageCustomizationDraft', packageCustomizationDraftSchema);
const bookingCounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // Asia/Kolkata date key: YYYY-MM/DD
    seq: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'bookingCounters' }
);

const worldLocationSchema = new mongoose.Schema(
  {
    geonameId: { type: Number, required: true, unique: true },
    locationId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    asciiName: { type: String, trim: true, default: '' },
    normalizedName: { type: String, required: true, lowercase: true, trim: true },
    alternateNames: [{ type: String, lowercase: true, trim: true }],
    country: { type: String, required: true, trim: true },
    countryCode: { type: String, required: true, uppercase: true, trim: true },
    state: { type: String, trim: true, default: '' },
    stateCode: { type: String, trim: true, default: '' },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    timezone: { type: String, trim: true, default: '' },
    population: { type: Number, default: 0 },
    locationType: { type: String, enum: ['country', 'state', 'city'], required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'world_locations' }
);
worldLocationSchema.index({ normalizedName: 1, locationType: 1, population: -1 });
worldLocationSchema.index({ countryCode: 1, locationType: 1, population: -1 });
worldLocationSchema.index({ alternateNames: 1 });

const aiGeneratedPackageSchema = new mongoose.Schema(
  {
    packageId: { type: String, required: true, unique: true, trim: true },
    cacheKey: { type: String, required: true, index: true },
    locationId: { type: String, default: '', index: true },
    destination: { type: String, required: true, trim: true },
    normalizedDestination: { type: String, required: true, lowercase: true, trim: true, index: true },
    country: { type: String, required: true, trim: true },
    countryCode: { type: String, uppercase: true, trim: true, default: '' },
    locationType: { type: String, default: 'city' },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    days: { type: Number, required: true, min: 2, max: 15 },
    nights: { type: Number, required: true, min: 1, max: 14 },
    category: { type: String, default: 'City Explorer' },
    themes: [{ type: String }],
    locations: [{ type: String }],
    attractions: [{ type: String }],
    suggestedHotelCategory: { type: Number, default: 3 },
    suggestedInclusions: [{ type: String }],
    suggestedExclusions: [{ type: String }],
    activities: [{ type: String }],
    estimatedPricePerAdult: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    imageSearchQuery: { type: String, default: '' },
    imageUrl: { type: String, default: null },
    imageMeta: { type: mongoose.Schema.Types.Mixed, default: null },
    gallery: [{ type: mongoose.Schema.Types.Mixed }],
    source: { type: String, default: 'AI_GENERATED' },
    isBookable: { type: Boolean, default: false },
    generationVersion: { type: String, default: 'v4.2' },
    generatedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true, collection: 'ai_generated_packages' }
);
aiGeneratedPackageSchema.index({ cacheKey: 1, slug: 1 }, { unique: true });

const aiGenerationLockSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // cacheKey
    status: { type: String, enum: ['in_progress', 'completed', 'failed'], default: 'in_progress' },
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    errorMessage: { type: String, default: null },
    packageCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'ai_generation_locks' }
);

const aiDailyQuotaSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // YYYY-MM-DD
    count: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'ai_daily_quotas' }
);

const wikimediaImageCacheSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // normalized query
    query: { type: String, required: true },
    images: [{ type: mongoose.Schema.Types.Mixed }],
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true, collection: 'wikimedia_image_cache' }
);

export const WikimediaImageCache =
  mongoose.models.WikimediaImageCache ||
  mongoose.model('WikimediaImageCache', wikimediaImageCacheSchema);

export const AiGeneratedPackage =
  mongoose.models.AiGeneratedPackage ||
  mongoose.model('AiGeneratedPackage', aiGeneratedPackageSchema);
export const AiGenerationLock =
  mongoose.models.AiGenerationLock ||
  mongoose.model('AiGenerationLock', aiGenerationLockSchema);
export const AiDailyQuota =
  mongoose.models.AiDailyQuota || mongoose.model('AiDailyQuota', aiDailyQuotaSchema);

export const WorldLocation =
  mongoose.models.WorldLocation || mongoose.model('WorldLocation', worldLocationSchema);
export const BookingCounter =
  mongoose.models.BookingCounter || mongoose.model('BookingCounter', bookingCounterSchema);
export const BookingQuote =
  mongoose.models.BookingQuote || mongoose.model('BookingQuote', bookingQuoteSchema);
export const AiPackageDraft =
  mongoose.models.AiPackageDraft || mongoose.model('AiPackageDraft', aiPackageDraftSchema);

// ============================================================================
// 3. EXPLICIT ONE-TIME MYSQL -> MONGODB MIGRATION CLI (NEVER RUNS ON STARTUP)
// ============================================================================

const createTemporaryMysqlPool = async () => {
  const { default: mysql } = await import('mysql2/promise');
  const candidates = [
    process.env.DB_CA_PATH,
    process.env.NODE_ENV === 'production' ? '/etc/secrets/ca.pem' : './ca.pem',
    path.resolve(process.cwd(), 'ca.pem'),
  ].filter(Boolean);

  let caCert = null;
  for (const candidate of candidates) {
    const resolved = path.isAbsolute(candidate) ? candidate : path.resolve(process.cwd(), candidate);
    if (fs.existsSync(resolved)) {
      caCert = fs.readFileSync(resolved, 'utf8');
      break;
    }
  }

  return mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 25060,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'defaultdb',
    ssl: caCert ? { ca: caCert, rejectUnauthorized: true } : { rejectUnauthorized: true },
    waitForConnections: true,
    connectionLimit: 3,
    decimalNumbers: true,
  });
};

const parseJsonSafe = (val, fallback = null) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

const DEFAULT_VEHICLES = [
  {
    vehicleId: 'ac-sedan',
    name: 'Private AC Sedan',
    category: 'Sedan (Dzire / Etios / Similar)',
    image: '/images/vehicles/ac-sedan.webp',
    capacity: 3,
    luggageCapacity: '2 Medium Bags',
    isAc: true,
    isPrivate: true,
    upgradePrice: 0,
    pricingType: 'per_vehicle',
    isAvailable: true,
  },
  {
    vehicleId: 'premium-suv',
    name: 'Premium SUV',
    category: 'SUV (Innova Crysta / Similar)',
    image: '/images/vehicles/premium-suv.webp',
    capacity: 5,
    luggageCapacity: '4 Large Bags',
    isAc: true,
    isPrivate: true,
    upgradePrice: 2400,
    pricingType: 'per_vehicle',
    isAvailable: true,
  },
  {
    vehicleId: 'executive-van',
    name: 'Executive Van',
    category: 'Tempo Traveller / Van',
    image: '/images/vehicles/executive-van.webp',
    capacity: 10,
    luggageCapacity: '8 Large Bags',
    isAc: true,
    isPrivate: true,
    upgradePrice: 4200,
    pricingType: 'per_vehicle',
    isAvailable: true,
  },
];

const runMigrationCli = async () => {
  const args = new Set(process.argv.slice(2));
  const isAudit = args.has('--audit');
  const isMigrate = args.has('--migrate');
  const isDryRun = args.has('--dry-run');
  const confirmTarget = args.has('--confirm-target');
  const isVerify = args.has('--verify');
  const isSeed = args.has('--seed');

  if (!isAudit && !isMigrate && !isVerify && !isSeed) return;

  let mysqlPool = null;
  try {
    if (isSeed) {
      await connectMongo();
      for (const v of DEFAULT_VEHICLES) {
        await VehicleOption.findOneAndUpdate({ vehicleId: v.vehicleId }, { $set: v }, { upsert: true });
      }
      console.log(JSON.stringify({ seededAt: new Date().toISOString(), vehiclesSeeded: DEFAULT_VEHICLES.length }));
      return;
    }

    mysqlPool = await createTemporaryMysqlPool();

    if (isAudit) {
      const tables = [
        'users', 'destinations', 'tour_packages', 'hotels', 'bookings', 'payments', 'voyantra_ai_drafts',
      ];
      const counts = {};
      for (const t of tables) {
        try {
          const [r] = await mysqlPool.query(`SELECT COUNT(*) AS cnt FROM \`${t}\``);
          counts[t] = Number(r[0]?.cnt || 0);
        } catch {
          counts[t] = null;
        }
      }
      console.log(JSON.stringify({ auditedAt: new Date().toISOString(), tableCounts: counts }, null, 2));
      return;
    }

    if (isVerify) {
      await connectMongo();
      const [uCnt, pCnt, bCnt] = await Promise.all([
        User.countDocuments(),
        Package.countDocuments(),
        Booking.countDocuments(),
      ]);
      const sampleBookings = await Booking.find().limit(25).lean();
      let brokenRefs = 0;
      for (const b of sampleBookings) {
        if (!(await User.exists({ _id: b.userId }))) brokenRefs += 1;
      }
      console.log(JSON.stringify({ verifiedAt: new Date().toISOString(), mongoCounts: { users: uCnt, packages: pCnt, bookings: bCnt }, brokenBookingUserRefs: brokenRefs }, null, 2));
      if (brokenRefs > 0) process.exitCode = 1;
      return;
    }

    if (isMigrate) {
      if (!isDryRun && !confirmTarget) {
        throw new Error('Pass --dry-run or --confirm-target to run migration.');
      }
      if (!isDryRun) await connectMongo();

      const userIdMap = new Map();
      const [userRows] = await mysqlPool.query('SELECT * FROM users ORDER BY id ASC');
      for (const row of userRows) {
        const email = String(row.email || '').trim().toLowerCase();
        if (!email) continue;
        if (!isDryRun) {
          const saved = await User.findOneAndUpdate(
            { $or: [{ legacyId: Number(row.id) }, { email }] },
            {
              $set: {
                legacyId: Number(row.id),
                fullName: row.full_name || email,
                firstName: row.first_name || String(row.full_name || '').split(' ')[0] || '',
                lastName: row.last_name || '',
                username: row.username ? String(row.username).trim().toLowerCase() : undefined,
                email,
                mobile: row.mobile || row.phone || null,
                countryCode: row.country_code || '+91',
                passwordHash: row.password_hash || null,
                googleId: row.google_id || null,
                profileImage: row.profile_image || row.avatar_url || null,
                role: row.role === 'traveller' ? 'user' : row.role || 'user',
                status: row.status || 'active',
                isActive: row.is_active !== 0,
                isVerified: Boolean(row.is_verified || row.email_verified_at),
                emailVerifiedAt: row.email_verified_at || null,
              },
            },
            { upsert: true, returnDocument: 'after' }
          );
          userIdMap.set(Number(row.id), saved._id);
        }
      }

      const destIdMap = new Map();
      const [destRows] = await mysqlPool.query('SELECT * FROM destinations ORDER BY id ASC');
      for (const row of destRows) {
        if (!isDryRun) {
          const saved = await Destination.findOneAndUpdate(
            { slug: String(row.slug).toLowerCase() },
            {
              $set: {
                legacyId: Number(row.id),
                destinationId: row.slug,
                name: row.name,
                slug: String(row.slug).toLowerCase(),
                country: row.country || 'India',
                region: row.region || 'india',
                shortTagline: row.short_tagline || null,
                description: row.description || null,
                imageUrl: row.image_url || null,
                isFeatured: Boolean(row.is_featured),
                displayOrder: Number(row.display_order || 0),
                isActive: row.is_active !== 0,
              },
            },
            { upsert: true, returnDocument: 'after' }
          );
          destIdMap.set(Number(row.id), saved._id);
        }
      }

      const pkgIdMap = new Map();
      const [pkgRows] = await mysqlPool.query(
        'SELECT tp.*, d.name AS destination_name, d.slug AS destination_slug, d.country FROM tour_packages tp LEFT JOIN destinations d ON tp.destination_id = d.id ORDER BY tp.id ASC'
      );
      for (const row of pkgRows) {
        if (!isDryRun) {
          const saved = await Package.findOneAndUpdate(
            { $or: [{ legacyId: Number(row.id) }, { slug: String(row.slug).toLowerCase() }] },
            {
              $set: {
                packageId: String(row.slug || row.id),
                legacyId: Number(row.id),
                destinationId: destIdMap.get(Number(row.destination_id)) || null,
                destinationName: row.destination_name || '',
                destinationSlug: String(row.destination_slug || '').toLowerCase(),
                country: row.country || 'India',
                region: row.region || 'india',
                title: row.title,
                slug: String(row.slug).toLowerCase(),
                subtitle: row.subtitle || null,
                description: row.description || null,
                tripStyle: row.trip_style || 'Adventure',
                duration: {
                  days: Number(row.duration_days || 1),
                  nights: Number(row.duration_nights || 0),
                  label: row.duration_label || `${row.duration_days} Days / ${row.duration_nights} Nights`,
                },
                pricing: {
                  adultPrice: Number(row.base_price || 0),
                  adultPricePaise: Math.round(Number(row.base_price || 0) * 100),
                  currency: row.currency || 'INR',
                },
                heroImageUrl: row.hero_image_url || null,
                isTrending: Boolean(row.is_trending),
                trendingOrder: Number(row.trending_order || 0),
                isActive: row.is_active !== 0,
              },
            },
            { upsert: true, returnDocument: 'after' }
          );
          pkgIdMap.set(Number(row.id), saved._id);
        }
      }

      const [bookingRows] = await mysqlPool.query('SELECT * FROM bookings ORDER BY id ASC');
      let bookingsMigrated = 0;
      for (const row of bookingRows) {
        const uId = userIdMap.get(Number(row.user_id));
        if (!uId && !isDryRun) continue;
        if (!isDryRun) {
          await Booking.findOneAndUpdate(
            { $or: [{ legacyId: Number(row.id) }, { bookingCode: row.booking_code }] },
            {
              $set: {
                legacyId: Number(row.id),
                bookingCode: row.booking_code,
                userId: uId,
                legacyUserId: Number(row.user_id),
                packageId: pkgIdMap.get(Number(row.package_id)) || null,
                legacyPackageId: row.package_id ? Number(row.package_id) : null,
                packageTitleSnapshot: row.package_title_snapshot,
                packageSlugSnapshot: row.package_slug_snapshot || null,
                packageImageSnapshot: row.package_image_snapshot || null,
                destinationSnapshot: row.destination_snapshot || null,
                inclusionsSnapshot: parseJsonSafe(row.inclusions_snapshot, []),
                itinerarySnapshot: parseJsonSafe(row.itinerary_snapshot, []),
                startDate: new Date(row.start_date),
                endDate: new Date(row.end_date),
                durationDays: Number(row.duration_days || 1),
                durationNights: Number(row.duration_nights || 0),
                adultsCount: Number(row.adults_count || 2),
                childrenCount: Number(row.children_count || 0),
                baseAmount: Number(row.base_amount),
                taxesAmount: Number(row.taxes_amount || 0),
                discountAmount: Number(row.discount_amount || 0),
                totalAmount: Number(row.total_amount),
                currency: row.currency || 'INR',
                status: row.status || 'pending_payment',
                paymentStatus: row.payment_status || 'pending',
                isActive: row.is_active !== 0,
              },
            },
            { upsert: true }
          );
        }
        bookingsMigrated += 1;
      }

      console.log(
        JSON.stringify(
          {
            mode: isDryRun ? 'DRY_RUN' : 'LIVE_MIGRATION',
            completedAt: new Date().toISOString(),
            users: userRows.length,
            destinations: destRows.length,
            packages: pkgRows.length,
            bookings: bookingsMigrated,
          },
          null,
          2
        )
      );
    }
  } finally {
    if (mysqlPool) await mysqlPool.end();
    await closeDatabasePool();
  }
};

if (process.argv[1]?.endsWith('database.js')) {
  runMigrationCli().catch((err) => {
    console.error('[Database CLI] Failed:', err.message);
    process.exitCode = 1;
  });
}

export default mongoose;
