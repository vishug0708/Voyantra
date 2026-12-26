import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Lock,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  acceptCheckoutTerms,
  applyCheckoutCoupon,
  createRazorpayOrder,
  fetchServerBookingDraft,
  getCheckoutPaymentStatus,
  removeCheckoutDocument,
  saveCheckoutTravellers,
  uploadCheckoutDocument,
  verifyRazorpayPayment,
} from '../services/packageService';
import { formatCalendarDate } from '../utils/packageDetails/itineraryGenerator';
import { formatINR } from '../utils/packageDetails/pricingCalculator';
import './PackageDetails.css';

const STEPS = [
  { id: 1, label: 'Traveller Details' },
  { id: 2, label: 'Document Upload' },
  { id: 3, label: 'Review Booking' },
  { id: 4, label: 'Full Payment' },
];

const normalizeDobIso = (raw) => {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ddmmyyyy = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return `${yyyy}-${mm}-${dd}`;
  }
  return '';
};

const computeAgeOnDate = (dobStr, refDateStr) => {
  const normDob = normalizeDobIso(dobStr);
  const normRef = normalizeDobIso(refDateStr);
  if (!normDob || !normRef) return null;
  const [by, bm, bd] = normDob.split('-').map(Number);
  const [ty, tm, td] = normRef.split('-').map(Number);
  const dobUtc = Date.UTC(by, bm - 1, bd);
  const refUtc = Date.UTC(ty, tm - 1, td);
  if (Number.isNaN(dobUtc) || Number.isNaN(refUtc) || dobUtc > refUtc) return null;
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age -= 1;
  }
  return age;
};

const addDaysToDate = (dateStr, daysToAdd) => {
  const norm = normalizeDobIso(dateStr);
  if (!norm) return '';
  const [y, m, d] = norm.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d + Math.max(0, Number(daysToAdd || 0))));
  if (Number.isNaN(target.getTime())) return '';
  const yy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

const loadRazorpayCheckoutScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-voyantra-rzp="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.voyantraRzp = '1';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const buildInitialTravellers = (draft, user) => {
  const existing = Array.isArray(draft?.travellers) ? draft.travellers : [];
  const adults = Math.max(1, Number(draft?.quote?.adults || 2));
  const children = Math.max(0, Number(draft?.quote?.children || 0));
  const total = adults + children;

  const list = [];
  for (let i = 0; i < total; i += 1) {
    const prev = existing[i] || {};
    const isLead = i === 0;
    const category = i < adults ? 'adult' : 'child';
    list.push({
      travellerIndex: i,
      category,
      isLead,
      fullName: prev.fullName || (isLead ? user?.fullName || user?.name || '' : ''),
      dateOfBirth: normalizeDobIso(prev.dateOfBirth || prev.dob || ''),
      gender: prev.gender || '',
      nationality: prev.nationality || 'Indian',
      email: prev.email || (isLead ? user?.email || '' : ''),
      phone: prev.phone || prev.mobile || (isLead ? user?.phone || '' : ''),
      emergencyContactName: prev.emergencyContactName || '',
      emergencyContactPhone: prev.emergencyContactPhone || '',
      dietaryNotes: prev.dietaryNotes || '',
    });
  }
  return list;
};

const getRequiredDocSpec = (isInternational, age) => {
  if (isInternational) {
    return {
      categoryLabel: 'International Travel (Passport Required)',
      allowedTypes: ['passport'],
      defaultType: 'passport',
      requiresNumber: false,
      requiresExpiry: true,
      requiresGuardianConsent: age !== null && age < 18,
      sides: ['front', 'back'],
      backRequired: false,
      hint: 'Passport front page required (must be valid beyond the trip return date). Back page optional.',
    };
  }
  if (age !== null && age < 5) {
    return {
      categoryLabel: 'Domestic Infant (< 5 yrs)',
      allowedTypes: ['birth_certificate', 'assisted_alternate'],
      defaultType: 'birth_certificate',
      requiresNumber: false,
      requiresExpiry: false,
      requiresGuardianConsent: true,
      sides: ['front'],
      backRequired: false,
      hint: 'Birth Certificate or Assisted Alternate ID + Guardian consent required for children under 5 years.',
    };
  }
  if (age !== null && age <= 17) {
    return {
      categoryLabel: 'Domestic Minor (5–17 yrs)',
      allowedTypes: ['masked_aadhaar', 'assisted_alternate'],
      defaultType: 'masked_aadhaar',
      requiresNumber: false,
      requiresExpiry: false,
      requiresGuardianConsent: true,
      sides: ['front', 'back'],
      backRequired: true,
      hint: 'Masked Aadhaar (front & back) or Assisted Alternate ID + Guardian consent required.',
    };
  }
  return {
    categoryLabel: 'Domestic Adult (18+ yrs)',
    allowedTypes: ['masked_aadhaar', 'voter_id'],
    defaultType: 'masked_aadhaar',
    requiresNumber: false,
    requiresExpiry: false,
    requiresGuardianConsent: false,
    sides: ['front', 'back'],
    backRequired: true,
    hint: 'Government-issued Photo ID (Masked Aadhaar or Voter ID — front & back) required.',
  };
};

const DOC_TYPE_LABELS = {
  passport: 'Passport',
  masked_aadhaar: 'Masked Aadhaar Card',
  voter_id: 'Voter ID',
  birth_certificate: 'Birth Certificate',
  assisted_alternate: 'School / Alternate ID',
  sample_document: 'Uploaded Document',
};

const STEP_ROUTES = {
  1: '/booking/traveller-details',
  2: '/booking/documents',
  3: '/booking/review',
  4: '/booking/payment',
};

const ROUTE_TO_STEP = {
  '/booking/traveller-details': 1,
  '/booking/documents': 2,
  '/booking/review': 3,
  '/booking/payment': 4,
};

const DRAFT_STORAGE_KEY = 'voyantra_active_booking_draft_id';

const TravellerDetails = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryDraftId = searchParams.get('draftId') || '';
  const [draftId] = useState(() => {
    const resolvedId =
      queryDraftId ||
      location.state?.draftId ||
      (() => {
        try {
          return sessionStorage.getItem(DRAFT_STORAGE_KEY) || '';
        } catch {
          return '';
        }
      })();
    if (resolvedId) {
      try {
        sessionStorage.setItem(DRAFT_STORAGE_KEY, resolvedId);
      } catch {
        // Ignore storage quota errors
      }
    }
    return resolvedId;
  });

  useEffect(() => {
    if (queryDraftId) {
      navigate(location.pathname, { replace: true });
    }
  }, [queryDraftId, location.pathname, navigate]);

  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(draftId));
  const [error, setError] = useState(() =>
    draftId ? '' : 'No active booking session found. Please start from a package details page.'
  );
  const [fallbackStep, setFallbackStep] = useState(1);
  const step = ROUTE_TO_STEP[location.pathname] || fallbackStep;

  const goToStep = useCallback(
    (nextStep) => {
      const clamped = Math.min(4, Math.max(1, Number(nextStep || 1)));
      setFallbackStep(clamped);
      const targetRoute = STEP_ROUTES[clamped];
      if (targetRoute && location.pathname !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, navigate]
  );
  const [travellers, setTravellers] = useState([]);
  const [dobErrors, setDobErrors] = useState({});
  const [savingTravellers, setSavingTravellers] = useState(false);

  const [docChoices, setDocChoices] = useState({});
  const [uploadState, setUploadState] = useState({});
  const [dragKey, setDragKey] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  const syncFromDraft = useCallback(
    (data, keepStep = false) => {
      setDraft(data);
      setTravellers(buildInitialTravellers(data, user));
      setCouponInput(data?.coupon_code || data?.couponCode || '');
      setTermsAccepted(Boolean(data?.terms_accepted || data?.termsAccepted));

      if (data?.status === 'CONFIRMED' || data?.booking_code || data?.bookingCode) {
        setConfirmedBooking({
          bookingCode: data.booking_code || data.bookingCode,
          packageTitle: data.package_title || data.packageTitle,
          destination: data.destination,
          travelDate: data.travel_date || data.travelDate,
          durationDays: data.duration_days || data.durationDays,
          durationNights: data.duration_nights || data.durationNights,
          totalAmount: data.quote?.finalTotal || 0,
        });
        if (location.pathname !== '/booking/confirmation') {
          navigate('/booking/confirmation', { replace: true });
        }
      } else if (!keepStep) {
        const maxAllowed = Math.min(4, Math.max(1, Number(data?.current_step || data?.currentStep || 1)));
        const routeStep = ROUTE_TO_STEP[location.pathname];
        const target = routeStep && routeStep <= maxAllowed ? routeStep : maxAllowed;
        goToStep(target);
      }
    },
    [user, location.pathname, navigate, goToStep]
  );

  useEffect(() => {
    if (!draftId) return;
    fetchServerBookingDraft(draftId)
      .then((data) => syncFromDraft(data))
      .catch((err) => setError(err?.message || 'Unable to load booking draft.'))
      .finally(() => setLoading(false));
  }, [draftId, syncFromDraft]);

  const isInternational = useMemo(() => {
    const country = String(draft?.country || '').trim().toLowerCase();
    if (!country) return false;
    return country !== 'india';
  }, [draft]);

  const travelDate = draft?.travel_date || draft?.travelDate || '';
  const durationDays = Number(draft?.duration_days || draft?.durationDays || 4);
  const durationNights = Number((draft?.duration_nights || draft?.durationNights) ?? Math.max(0, durationDays - 1));
  const returnDate = useMemo(
    () => draft?.end_date || addDaysToDate(travelDate, Math.max(0, durationDays - 1)),
    [draft?.end_date, travelDate, durationDays]
  );

  const updateTravellerField = (idx, field, value) => {
    setTravellers((prev) =>
      prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t))
    );
    if (field === 'dateOfBirth') {
      setDobErrors((prev) => {
        if (!prev[idx]) return prev;
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    }
  };

  const handleSaveTravellers = async (e) => {
    e.preventDefault();
    const nextDobErrors = {};
    for (let i = 0; i < travellers.length; i += 1) {
      const t = travellers[i];
      if (!t.fullName.trim() || !t.gender || !t.nationality.trim()) {
        toast.error(`Please complete full name, gender, and nationality for Traveller ${i + 1}.`);
        return;
      }
      const age = computeAgeOnDate(t.dateOfBirth, travelDate);
      if (age === null) {
        nextDobErrors[i] = 'Please enter a valid date of birth.';
      } else if (t.category === 'adult' && i === 0 && age < 18) {
        nextDobErrors[i] = 'Primary traveller must be at least 18 years old on departure.';
      } else if (t.category === 'adult' && age < 12) {
        nextDobErrors[i] = 'Adult traveller must be at least 12 years old on departure.';
      } else if (t.category === 'child' && age >= 18) {
        nextDobErrors[i] = 'Child traveller must be under 18 years old on departure.';
      }
      if (i === 0 && (!t.email.trim() || !t.phone.trim())) {
        toast.error('Please enter valid email and phone number for the Lead Traveller.');
        return;
      }
    }

    if (Object.keys(nextDobErrors).length > 0) {
      setDobErrors(nextDobErrors);
      toast.error('Please fix the highlighted date of birth field(s).');
      return;
    }

    setSavingTravellers(true);
    try {
      const updated = await saveCheckoutTravellers(draftId, travellers);
      setDraft((prev) => (prev ? { ...prev, travellers: updated?.travellers || travellers, current_step: updated?.currentStep || 2 } : prev));
      setTravellers(buildInitialTravellers({ ...draft, travellers: updated?.travellers || travellers }, user));
      goToStep(2);
      toast.success('Traveller details saved.');
    } catch (err) {
      toast.error(err?.message || 'Unable to save traveller details.');
    } finally {
      setSavingTravellers(false);
    }
  };

  const getTravellerDocRecord = (travellerIndex, side) => {
    const docs = Array.isArray(draft?.documents) ? draft.documents : [];
    const entry = docs.find((d) => Number(d.travellerIndex) === Number(travellerIndex));
    if (!entry) return null;
    if (entry.sides && entry.sides[side]) {
      return {
        status: 'UPLOADED',
        docType: entry.docType,
        originalFileName: entry.sides[side].fileName,
      };
    }
    return null;
  };

  const allowSampleDocs = Boolean(draft?.allow_sample_documents);

  const handleFileUpload = async (travellerIndex, side, file, spec) => {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      toast.error('Only JPG, JPEG, PNG, WEBP, or PDF files are accepted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must not exceed 5 MB.');
      return;
    }

    const meta = docChoices[travellerIndex] || {};
    const docType = allowSampleDocs ? 'sample_document' : meta.docType || spec.defaultType;
    if (!allowSampleDocs) {
      if (side === 'front' && spec.requiresNumber && !String(meta.docNumber || '').trim()) {
        toast.error(`Please enter the ${DOC_TYPE_LABELS[docType] || 'document'} number before uploading.`);
        return;
      }
      if (side === 'front' && spec.requiresExpiry && !String(meta.expiryDate || '').trim()) {
        toast.error('Please enter the passport expiry date before uploading.');
        return;
      }
    }

    const key = `${travellerIndex}-${side}`;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
    setUploadState((prev) => ({
      ...prev,
      [key]: { status: 'UPLOADING', progress: 15, error: '', previewUrl, fileName: file.name, lastFile: file, spec },
    }));

    const formData = new FormData();
    formData.append('file', file);
    formData.append('travellerIndex', String(travellerIndex));
    formData.append('docType', docType);
    formData.append('side', side);
    if (!allowSampleDocs) {
      if (meta.docNumber) formData.append('maskedLast4', meta.docNumber);
      if (isInternational) formData.append('issuingCountry', travellers[travellerIndex]?.nationality || 'India');
      if (meta.expiryDate) formData.append('passportExpiry', meta.expiryDate);
      if (spec.requiresGuardianConsent) formData.append('guardianConsent', 'true');
    }

    try {
      const updated = await uploadCheckoutDocument(draftId, formData, {
        onUploadProgress: (evt) => {
          if (!evt.total) return;
          const pct = Math.min(95, Math.round((evt.loaded * 100) / evt.total));
          setUploadState((prev) => ({
            ...prev,
            [key]: { ...(prev[key] || {}), status: 'UPLOADING', progress: pct, error: '' },
          }));
        },
      });
      setUploadState((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), status: 'UPLOADED', progress: 100, error: '' },
      }));
      if (updated?.document) {
        setDraft((prev) => {
          if (!prev) return prev;
          const prevDocs = Array.isArray(prev.documents) ? [...prev.documents] : [];
          const dIdx = prevDocs.findIndex((d) => Number(d.travellerIndex) === Number(travellerIndex));
          if (dIdx >= 0) prevDocs[dIdx] = updated.document;
          else prevDocs.push(updated.document);
          return { ...prev, documents: prevDocs, current_step: updated.currentStep || prev.current_step };
        });
      }
      toast.success(`Uploaded successfully for Traveller ${travellerIndex + 1}.`);
    } catch (err) {
      const friendlyMsg = 'Upload unsuccessful. Please try again.';
      setUploadState((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), status: 'UPLOAD_FAILED', progress: 0, error: friendlyMsg },
      }));
      toast.error(err?.response?.status === 401 ? 'Your session expired. Please log in again.' : friendlyMsg);
    }
  };

  const handleRemoveDoc = async (travellerIndex, side) => {
    try {
      const updated = await removeCheckoutDocument(draftId, travellerIndex, side);
      setDraft((prev) => (prev ? { ...prev, documents: updated?.documents || [] } : prev));
      setUploadState((prev) => {
        const next = { ...prev };
        if (next[`${travellerIndex}-${side}`]?.previewUrl) {
          URL.revokeObjectURL(next[`${travellerIndex}-${side}`].previewUrl);
        }
        delete next[`${travellerIndex}-${side}`];
        return next;
      });
      toast.success('Document removed.');
    } catch (err) {
      toast.error(err?.message || 'Unable to remove document.');
    }
  };

  const allDocumentsUploaded = useMemo(() => {
    if (!travellers.length) return false;
    const docs = Array.isArray(draft?.documents) ? draft.documents : [];

    return travellers.every((t, idx) => {
      const entry = docs.find((d) => Number(d.travellerIndex) === Number(idx));
      if (!entry?.sides?.front) return false;
      if (allowSampleDocs) return true;
      const age = computeAgeOnDate(t.dateOfBirth, travelDate);
      const spec = getRequiredDocSpec(isInternational, age);
      if (spec.backRequired && !entry?.sides?.back) return false;
      return true;
    });
  }, [travellers, draft, travelDate, isInternational, allowSampleDocs]);

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    setApplyingCoupon(true);
    try {
      const updated = await applyCheckoutCoupon(draftId, couponInput.trim());
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              coupon_code: updated?.couponCode || null,
              quote: updated?.quote || prev.quote,
            }
          : prev
      );
      if (updated?.couponCode || updated?.quote?.appliedCoupon) {
        toast.success(`Promo code ${updated.couponCode || updated.quote.appliedCoupon} applied.`);
      } else {
        toast.success('Promo code cleared.');
      }
    } catch (err) {
      toast.error(err?.message || 'Invalid promo code.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleProceedToPaymentStep = async () => {
    if (!termsAccepted) {
      toast.error('Please accept the Booking Terms & Cancellation Policy to proceed.');
      return;
    }
    try {
      const updated = await acceptCheckoutTerms(draftId, true);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              terms_accepted: Boolean(updated?.termsAccepted ?? true),
              current_step: updated?.currentStep || 4,
            }
          : prev
      );
      goToStep(4);
    } catch (err) {
      toast.error(err?.message || 'Unable to record policy acceptance.');
    }
  };

  const handleStartRazorpayPayment = async () => {
    setPaymentProcessing(true);
    setPaymentError('');
    try {
      const orderData = await createRazorpayOrder(draftId);

      if (orderData?.isSandboxMock) {
        const verified = await verifyRazorpayPayment(draftId, {
          razorpay_order_id: orderData.orderId,
          razorpay_payment_id: `pay_test_${Date.now()}`,
          razorpay_signature: 'sandbox_test_signature',
        });
        setConfirmedBooking(verified);
        toast.success('Payment verified! Your booking is confirmed.');
        setPaymentProcessing(false);
        navigate('/booking/confirmation', { replace: true });
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Unable to load Razorpay payment gateway. Please check your connection and retry.');
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || 'INR',
        name: 'VOYANTRA',
        description: `${draft.package_title || draft.packageTitle} · 100% Full Payment`,
        order_id: orderData.orderId,
        prefill: {
          name: travellers[0]?.fullName || user?.fullName || '',
          email: travellers[0]?.email || user?.email || '',
          contact: travellers[0]?.phone || user?.phone || '',
        },
        theme: { color: '#00484B' },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment(draftId, response);
            setConfirmedBooking(verified);
            toast.success('100% Payment verified! Booking confirmed.');
            navigate('/booking/confirmation', { replace: true });
          } catch (verifyErr) {
            setPaymentError(
              verifyErr?.message ||
                'Payment signature verification failed. Use Sync Payment Status or contact support.'
            );
          } finally {
            setPaymentProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaymentProcessing(false);
            setPaymentError('Payment window was closed before completion. You can retry safely.');
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setPaymentProcessing(false);
        setPaymentError(resp?.error?.description || 'Payment failed. Please retry with another method.');
      });
      rzp.open();
    } catch (err) {
      setPaymentProcessing(false);
      setPaymentError(err?.message || 'Unable to initiate Razorpay payment.');
      toast.error(err?.message || 'Payment initiation failed.');
    }
  };

  const handleSyncPaymentStatus = async () => {
    try {
      const statusRes = await getCheckoutPaymentStatus(draftId);
      if (statusRes?.status === 'CONFIRMED' || statusRes?.bookingCode) {
        setConfirmedBooking({
          bookingCode: statusRes.bookingCode,
          packageTitle: draft.package_title || draft.packageTitle,
          destination: draft.destination,
          travelDate,
          durationDays,
          durationNights,
          totalAmount: draft.quote?.finalTotal || 0,
        });
        toast.success('Booking payment confirmed!');
      } else {
        toast('Payment is still pending. Please retry payment.', { icon: 'ℹ️' });
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to check payment status.');
    }
  };

  const handleDownloadPdf = async (type) => {
    const bookingRef = confirmedBooking?.id || confirmedBooking?.bookingCode;
    if (!bookingRef) return;
    const safeCode = String(confirmedBooking?.bookingCode || bookingRef).replace(/\//g, '-');
    try {
      const res = await api.get(`/bookings/${encodeURIComponent(bookingRef)}/voucher?type=${type}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', `${safeCode}-${type === 'itinerary' ? 'Itinerary' : 'Receipt'}.pdf`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(type === 'itinerary' ? 'Itinerary PDF downloaded.' : 'Receipt PDF downloaded.');
    } catch (err) {
      toast.error(err?.message || 'Unable to download PDF.');
    }
  };

  if (loading) {
    return (
      <div className="voy-co-shell">
        <div className="voy-co-container">
          <div className="voy-co-card">Loading your server-validated booking checkout...</div>
        </div>
      </div>
    );
  }

  if (error || !draft) {
    return (
      <div className="voy-co-shell">
        <div className="voy-co-container">
          <div className="voy-co-card">
            <h1 style={{ fontFamily: 'var(--font-serif)', marginBottom: 8 }}>Booking Draft Unavailable</h1>
            <p style={{ color: '#606060', marginBottom: 16 }}>{error}</p>
            <Link to="/tour-packages" className="btn-teal">
              Browse Tour Packages
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (confirmedBooking) {
    const cb = confirmedBooking.booking || {};
    const q = cb.pricingBreakdown || draft.quote || {};
    const baseAmt = cb.baseAmount ?? q.basePackageCost ?? 0;
    const extraAmt =
      Number(q.roomUpgradeCost || 0) +
      Number(q.vehicleUpgradeCost || 0) +
      Number(q.activitiesCost || 0);
    const discountAmt = cb.discountAmount ?? q.discountAmount ?? 0;
    const gstAmt = cb.taxesAmount ?? q.taxesAmount ?? q.gstAmount ?? 0;
    const totalAmt = confirmedBooking.totalAmount ?? cb.totalAmount ?? q.finalTotal ?? 0;
    const paymentRef = confirmedBooking.paymentId || cb.razorpayPaymentId || 'Paid in Full';
    const selectedRooms = Object.entries(
      cb.hotelSnapshot || draft.customization?.selectedRooms || {}
    );
    const addedActivities = Object.values(
      cb.customization?.selectedActivitiesByDay || draft.customization?.selectedActivitiesByDay || {}
    )
      .flat()
      .filter(Boolean);

    return (
      <div className="voy-co-shell">
        <div className="voy-co-container" style={{ maxWidth: 960 }}>
          <div className="voy-conf-card">
            <div className="voy-conf-confetti" aria-hidden="true" />

            <div className="voy-conf-hero">
              <div className="voy-conf-check">
                <CheckCircle2 size={32} />
              </div>
              <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: '#171717', margin: '0 0 6px' }}>
                Booking Confirmed
              </h1>
              <p style={{ color: '#4b5563', fontSize: '0.94rem', margin: 0 }}>
                A confirmation email with your receipt has been sent to{' '}
                <strong>{travellers[0]?.email || user?.email || 'your registered email'}</strong>.
              </p>
            </div>

            <div className="voy-conf-strip">
              <div className="voy-conf-strip-item">
                <span>Booking ID</span>
                <strong>{confirmedBooking.bookingCode}</strong>
              </div>
              <div className="voy-conf-strip-item">
                <span>Booking Status</span>
                <strong style={{ color: '#16845b' }}>Confirmed</strong>
              </div>
              <div className="voy-conf-strip-item">
                <span>Payment ID</span>
                <strong>{paymentRef}</strong>
              </div>
              <div className="voy-conf-strip-item">
                <span>Travel Dates</span>
                <strong>
                  {formatCalendarDate(confirmedBooking.travelDate || travelDate)} –{' '}
                  {formatCalendarDate(confirmedBooking.endDate || returnDate)}
                </strong>
              </div>
            </div>

            <div className="voy-conf-cols">
              <div className="voy-conf-panel">
                <h2>Trip &amp; Stay Summary</h2>
                <div className="voy-conf-kv">
                  <span>Package</span>
                  <strong>{confirmedBooking.packageTitle || draft.package_title}</strong>
                </div>
                <div className="voy-conf-kv">
                  <span>Destination</span>
                  <strong>{confirmedBooking.destination || draft.destination}</strong>
                </div>
                <div className="voy-conf-kv">
                  <span>Duration</span>
                  <strong>{durationDays} Days / {durationNights} Nights</strong>
                </div>
                <div className="voy-conf-kv">
                  <span>Travellers</span>
                  <strong>{travellers.map((t) => t.fullName).filter(Boolean).join(', ')}</strong>
                </div>
                {selectedRooms.length > 0 && (
                  <div className="voy-conf-kv">
                    <span>Selected Rooms</span>
                    <strong>{selectedRooms.map(([k, v]) => `${k}: ${v}`).join(' · ')}</strong>
                  </div>
                )}
                <div className="voy-conf-kv">
                  <span>Vehicle &amp; Transfers</span>
                  <strong>{cb.transfersSnapshot || draft.customization?.selectedVehicleId || 'Private AC Vehicle'}</strong>
                </div>
                {addedActivities.length > 0 && (
                  <div className="voy-conf-kv">
                    <span>Customized Activities</span>
                    <strong>{addedActivities.map((a) => a.name).join(', ')}</strong>
                  </div>
                )}
                <div className="voy-conf-kv">
                  <span>Local Guide</span>
                  <strong>Details will be emailed 2 days before departure</strong>
                </div>
              </div>

              <div className="voy-conf-panel">
                <h2>Payment Breakdown</h2>
                <div className="voy-conf-kv">
                  <span>Base Package Amount</span>
                  <strong>{formatINR(baseAmt)}</strong>
                </div>
                {extraAmt > 0 && (
                  <div className="voy-conf-kv">
                    <span>Additional Charges</span>
                    <strong>{formatINR(extraAmt)}</strong>
                  </div>
                )}
                {discountAmt > 0 && (
                  <div className="voy-conf-kv" style={{ color: '#16845b' }}>
                    <span>Discounts</span>
                    <strong>-{formatINR(discountAmt)}</strong>
                  </div>
                )}
                <div className="voy-conf-kv">
                  <span>GST (5%)</span>
                  <strong>{formatINR(gstAmt)}</strong>
                </div>
                <div className="voy-conf-kv" style={{ fontSize: '1rem', paddingTop: 10 }}>
                  <strong>Total Paid</strong>
                  <strong style={{ color: '#00484b' }}>{formatINR(totalAmt)}</strong>
                </div>
                <div className="voy-conf-kv">
                  <span>Payment Status</span>
                  <strong style={{ color: '#16845b' }}>Paid in Full</strong>
                </div>
              </div>
            </div>

            <div className="voy-conf-actions">
              <Link to="/my-bookings" className="btn-teal">
                Go to My Bookings <ArrowRight size={16} />
              </Link>
              <button type="button" className="btn-outline-teal" onClick={() => handleDownloadPdf('receipt')}>
                <Download size={16} /> Download Receipt PDF
              </button>
              <button type="button" className="btn-outline-teal" onClick={() => handleDownloadPdf('itinerary')}>
                <FileText size={16} /> Download Itinerary PDF
              </button>
              <Link to="/tour-packages" className="btn-outline-teal">
                Explore More Packages
              </Link>
              <Link to="/contact" className="btn-outline-teal">
                Contact Support
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="voy-co-shell">
      <div className="voy-co-container">
        <div className="voy-co-topbar">
          <button type="button" className="btn-outline-teal" onClick={() => navigate(-1)}>
            <ArrowLeft size={15} /> Back to Package Details
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', color: '#00484b', fontWeight: 600 }}>
            <Lock size={15} /> Secure Voyantra Checkout
          </div>
        </div>

        <nav className="voy-co-stepper" aria-label="Checkout steps">
          {STEPS.map((s) => {
            const isActive = step === s.id;
            const isDone = step > s.id;
            const canClick = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                className={`voy-co-step ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''} ${
                  canClick ? 'is-clickable' : ''
                }`}
                onClick={() => canClick && goToStep(s.id)}
                disabled={!canClick}
              >
                <span className="voy-co-step-num">{isDone ? '✓' : s.id}</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="voy-co-grid">
          <section className="voy-co-card">
            {step === 1 && (
              <form onSubmit={handleSaveTravellers}>
                <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem', marginBottom: 4 }}>
                  Traveller Details
                </h1>
                <p style={{ color: '#606060', fontSize: '0.9rem', marginBottom: 18 }}>
                  Enter accurate passport / government ID names for all {travellers.length} travellers. Ages are calculated on departure date ({formatCalendarDate(travelDate)}).
                </p>

                {travellers.map((t, idx) => {
                  return (
                    <div key={idx} className="voy-co-traveller-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                        <strong>
                          Traveller {idx + 1} · {idx === 0 ? 'Lead Traveller (Adult)' : t.category === 'child' ? 'Child' : 'Adult'}
                        </strong>
                      </div>

                      <div className="voy-co-form-grid">
                        <div className="voy-co-field">
                          <label htmlFor={`td-name-${idx}`}>Full Name (as on ID) *</label>
                          <input
                            id={`td-name-${idx}`}
                            required
                            value={t.fullName}
                            onChange={(e) => updateTravellerField(idx, 'fullName', e.target.value)}
                            placeholder="Full legal name"
                          />
                        </div>
                        <div className="voy-co-field">
                          <label htmlFor={`td-dob-${idx}`}>Date of Birth *</label>
                          <input
                            id={`td-dob-${idx}`}
                            type="date"
                            required
                            max={travelDate || undefined}
                            value={t.dateOfBirth}
                            onChange={(e) => updateTravellerField(idx, 'dateOfBirth', e.target.value)}
                          />
                          {dobErrors[idx] && (
                            <p style={{ color: '#b91c1c', fontSize: '0.78rem', margin: '4px 0 0' }}>
                              {dobErrors[idx]}
                            </p>
                          )}
                        </div>
                        <div className="voy-co-field">
                          <label htmlFor={`td-gender-${idx}`}>Gender *</label>
                          <select
                            id={`td-gender-${idx}`}
                            required
                            value={t.gender}
                            onChange={(e) => updateTravellerField(idx, 'gender', e.target.value)}
                          >
                            <option value="">Select gender</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="voy-co-field">
                          <label htmlFor={`td-nat-${idx}`}>Nationality *</label>
                          <input
                            id={`td-nat-${idx}`}
                            required
                            value={t.nationality}
                            onChange={(e) => updateTravellerField(idx, 'nationality', e.target.value)}
                          />
                        </div>

                        {idx === 0 && (
                          <>
                            <div className="voy-co-field">
                              <label htmlFor="td-email-0">Lead Email *</label>
                              <input
                                id="td-email-0"
                                type="email"
                                required
                                value={t.email}
                                onChange={(e) => updateTravellerField(0, 'email', e.target.value)}
                              />
                            </div>
                            <div className="voy-co-field">
                              <label htmlFor="td-phone-0">Lead Phone *</label>
                              <input
                                id="td-phone-0"
                                type="tel"
                                required
                                value={t.phone}
                                onChange={(e) => updateTravellerField(0, 'phone', e.target.value)}
                              />
                            </div>
                            <div className="voy-co-field">
                              <label htmlFor="td-em-name">Emergency Contact Name</label>
                              <input
                                id="td-em-name"
                                value={t.emergencyContactName}
                                onChange={(e) => updateTravellerField(0, 'emergencyContactName', e.target.value)}
                              />
                            </div>
                            <div className="voy-co-field">
                              <label htmlFor="td-em-phone">Emergency Contact Phone</label>
                              <input
                                id="td-em-phone"
                                value={t.emergencyContactPhone}
                                onChange={(e) => updateTravellerField(0, 'emergencyContactPhone', e.target.value)}
                              />
                            </div>
                            <div className="voy-co-field" style={{ gridColumn: '1 / -1' }}>
                              <label htmlFor="td-notes">Dietary / Accessibility Notes (Optional)</label>
                              <textarea
                                id="td-notes"
                                rows={2}
                                value={t.dietaryNotes}
                                onChange={(e) => updateTravellerField(0, 'dietaryNotes', e.target.value)}
                                placeholder="Vegetarian meals, wheelchair assistance, etc."
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button type="submit" className="btn-teal" disabled={savingTravellers}>
                    {savingTravellers ? 'Saving...' : 'Continue to Document Upload'} <ArrowRight size={16} />
                  </button>
                </div>
              </form>
            )}

            {step === 2 && (
              <div>
                <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem', marginBottom: 4 }}>
                  Document Upload
                </h1>
                <p style={{ color: '#606060', fontSize: '0.9rem', marginBottom: 18 }}>
                  Upload one file per traveller (JPG, JPEG, PNG, WEBP, or PDF up to 5 MB). Drag and drop or browse files.
                </p>

                {travellers.map((t, idx) => {
                  const age = computeAgeOnDate(t.dateOfBirth, travelDate);
                  const spec = allowSampleDocs
                    ? {
                        categoryLabel: 'Traveller Document',
                        allowedTypes: ['sample_document'],
                        defaultType: 'sample_document',
                        requiresNumber: false,
                        requiresExpiry: false,
                        requiresGuardianConsent: false,
                        sides: ['front'],
                        backRequired: false,
                        hint: 'Upload one image or PDF file (JPG, JPEG, PNG, WEBP, PDF · max 5 MB).',
                      }
                    : getRequiredDocSpec(isInternational, age);
                  const meta = docChoices[idx] || {};
                  const selectedType = meta.docType || spec.defaultType;

                  return (
                    <div key={idx} className="voy-co-traveller-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                        <strong>
                          {t.fullName || `Traveller ${idx + 1}`}
                        </strong>
                        {!allowSampleDocs && (
                          <span style={{ fontSize: '0.8rem', color: '#00484b', fontWeight: 600 }}>
                            {spec.categoryLabel}
                          </span>
                        )}
                      </div>
                      <p style={{ fontSize: '0.82rem', color: '#606060', marginBottom: 12 }}>{spec.hint}</p>

                      {!allowSampleDocs && (
                        <div className="voy-co-form-grid" style={{ marginBottom: 12 }}>
                          <div className="voy-co-field">
                            <label htmlFor={`doc-type-${idx}`}>Document Type</label>
                            <select
                              id={`doc-type-${idx}`}
                              value={selectedType}
                              onChange={(e) =>
                                setDocChoices((p) => ({
                                  ...p,
                                  [idx]: { ...(p[idx] || {}), docType: e.target.value },
                                }))
                              }
                            >
                              {spec.allowedTypes.map((dt) => (
                                <option key={dt} value={dt}>
                                  {DOC_TYPE_LABELS[dt] || dt}
                                </option>
                              ))}
                            </select>
                          </div>

                          {spec.requiresNumber && (
                            <div className="voy-co-field">
                              <label htmlFor={`doc-num-${idx}`}>
                                {DOC_TYPE_LABELS[selectedType] || 'Document'} Number *
                              </label>
                              <input
                                id={`doc-num-${idx}`}
                                value={meta.docNumber || ''}
                                onChange={(e) =>
                                  setDocChoices((p) => ({
                                    ...p,
                                    [idx]: { ...(p[idx] || {}), docNumber: e.target.value },
                                  }))
                                }
                                placeholder="Enter ID / Passport number"
                              />
                            </div>
                          )}

                          {spec.requiresExpiry && (
                            <div className="voy-co-field">
                              <label htmlFor={`doc-exp-${idx}`}>Passport Expiry Date *</label>
                              <input
                                id={`doc-exp-${idx}`}
                                type="date"
                                value={meta.expiryDate || ''}
                                onChange={(e) =>
                                  setDocChoices((p) => ({
                                    ...p,
                                    [idx]: { ...(p[idx] || {}), expiryDate: e.target.value },
                                  }))
                                }
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {spec.sides.map((side) => {
                          const docRec = getTravellerDocRecord(idx, side);
                          const key = `${idx}-${side}`;
                          const uState = uploadState[key];
                          const isUploaded = docRec?.status === 'UPLOADED';
                          const isUploading = uState?.status === 'UPLOADING';
                          const isFailed = uState?.status === 'UPLOAD_FAILED';

                          return (
                            <div
                              key={side}
                              className="voy-co-upload-drop"
                              style={{
                                borderColor: dragKey === key ? '#00484b' : undefined,
                                background: dragKey === key ? '#eaf7f4' : undefined,
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDragKey(key);
                              }}
                              onDragLeave={() => setDragKey('')}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDragKey('');
                                const dropped = e.dataTransfer?.files?.[0];
                                if (dropped) handleFileUpload(idx, side, dropped, spec);
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 220px' }}>
                                {uState?.previewUrl ? (
                                  <img
                                    src={uState.previewUrl}
                                    alt="Preview"
                                    style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, border: '1px solid #d5dad9' }}
                                  />
                                ) : isUploaded ? (
                                  <FileText size={28} color="#00484b" />
                                ) : null}
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                                    {allowSampleDocs
                                      ? `Traveller ${idx + 1} File *`
                                      : side === 'front'
                                      ? 'Front Page / Primary Document *'
                                      : 'Back Page (Optional)'}
                                  </div>
                                  <div style={{ fontSize: '0.78rem', color: isUploaded ? '#16845b' : isFailed ? '#b91c1c' : '#606060' }}>
                                    {isUploaded
                                      ? `Uploaded successfully · ${docRec.originalFileName || uState?.fileName || 'File'}`
                                      : isUploading
                                      ? `Uploading... ${uState.progress}%`
                                      : isFailed
                                      ? uState.error
                                      : 'Drag & drop here or browse (JPG, JPEG, PNG, WEBP, PDF · max 5 MB)'}
                                  </div>
                                  {isUploading && (
                                    <div style={{ height: 5, background: '#e2e5e4', borderRadius: 999, marginTop: 6, overflow: 'hidden' }}>
                                      <div style={{ width: `${uState.progress}%`, height: '100%', background: '#00484b', transition: 'width 0.2s ease' }} />
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span
                                  className={`voy-co-status-pill ${
                                    isUploaded
                                      ? 'is-uploaded'
                                      : isFailed
                                      ? 'is-failed'
                                      : 'is-pending'
                                  }`}
                                >
                                  {isUploaded
                                    ? 'Uploaded successfully'
                                    : isUploading
                                    ? 'Uploading...'
                                    : isFailed
                                    ? 'Upload unsuccessful'
                                    : 'Pending upload'}
                                </span>

                                {isFailed && uState?.lastFile && (
                                  <button
                                    type="button"
                                    className="btn-outline-teal"
                                    style={{ padding: '7px 12px' }}
                                    onClick={() => handleFileUpload(idx, side, uState.lastFile, uState.spec || spec)}
                                  >
                                    <RefreshCw size={14} /> Retry
                                  </button>
                                )}

                                <label className="btn-outline-teal" style={{ cursor: 'pointer', padding: '7px 12px' }}>
                                  <Upload size={14} /> {isUploaded ? 'Replace' : 'Browse'}
                                  <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      handleFileUpload(idx, side, f, spec);
                                    }}
                                  />
                                </label>

                                {isUploaded && (
                                  <button
                                    type="button"
                                    className="btn-outline-teal"
                                    style={{ padding: '7px 10px', color: '#b91c1c', borderColor: '#f2b8b5' }}
                                    onClick={() => handleRemoveDoc(idx, side)}
                                    aria-label={`Remove ${side} document`}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
                  <button type="button" className="btn-outline-teal" onClick={() => goToStep(1)}>
                    <ArrowLeft size={15} /> Back to Travellers
                  </button>
                  <button
                    type="button"
                    className="btn-teal"
                    disabled={!allDocumentsUploaded}
                    onClick={() => goToStep(3)}
                  >
                    Continue to Review <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem', marginBottom: 4 }}>
                  Review Booking
                </h1>
                <p style={{ color: '#606060', fontSize: '0.9rem', marginBottom: 18 }}>
                  Verify your itinerary, traveller details, and 100% full payment amount before checkout.
                </p>

                <div className="voy-co-traveller-box">
                  <strong style={{ display: 'block', marginBottom: 8 }}>Trip &amp; Dates</strong>
                  <div style={{ fontSize: '0.9rem', color: '#374151', lineHeight: 1.6 }}>
                    <div>
                      <strong>{draft.package_title || draft.packageTitle}</strong> · {draft.destination}
                    </div>
                    <div>
                      Departure: <strong>{formatCalendarDate(travelDate)}</strong> · Return:{' '}
                      <strong>{formatCalendarDate(returnDate)}</strong> ({durationDays} Days / {durationNights} Nights)
                    </div>
                  </div>
                </div>

                <div className="voy-co-traveller-box">
                  <strong style={{ display: 'block', marginBottom: 8 }}>Travellers &amp; Documents</strong>
                  {travellers.map((t, idx) => {
                    const front = getTravellerDocRecord(idx, 'front');
                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 0',
                          borderBottom: idx < travellers.length - 1 ? '1px solid #eceeed' : 'none',
                          fontSize: '0.88rem',
                        }}
                      >
                        <span>
                          <strong>{t.fullName}</strong> ({t.gender}, {t.nationality})
                        </span>
                        <span className="voy-co-status-pill is-uploaded">
                          {front ? `${DOC_TYPE_LABELS[front.docType] || front.docType} Uploaded` : 'Verified'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: 14,
                    background: '#eaf7f4',
                    borderRadius: 12,
                    cursor: 'pointer',
                    marginBottom: 16,
                    fontSize: '0.88rem',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    I confirm all traveller details match official IDs and accept Voyantra&apos;s{' '}
                    <Link to="/terms" target="_blank" rel="noopener noreferrer">
                      Booking Terms &amp; Cancellation Policy
                    </Link>
                    . I understand <strong>100% full payment</strong> is collected at checkout.
                  </span>
                </label>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <button type="button" className="btn-outline-teal" onClick={() => goToStep(2)}>
                    <ArrowLeft size={15} /> Back to Documents
                  </button>
                  <button type="button" className="btn-teal" onClick={handleProceedToPaymentStep}>
                    Proceed to 100% Full Payment <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div>
                <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.65rem', marginBottom: 4 }}>
                  100% Full Payment via Razorpay
                </h1>
                <p style={{ color: '#606060', fontSize: '0.9rem', marginBottom: 18 }}>
                  Complete your full payment securely via UPI, Cards, NetBanking, or Wallets. No partial or EMI payments are permitted.
                </p>

                <div
                  style={{
                    background: '#eaf7f4',
                    borderRadius: 12,
                    padding: 18,
                    marginBottom: 18,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.82rem', color: '#4b5563' }}>Amount Due Now (100% Full Payment)</div>
                    <strong style={{ fontSize: '1.6rem', color: '#00484b' }}>
                      {formatINR(draft.quote?.finalTotal || 0)}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#00484b', fontWeight: 600, fontSize: '0.85rem' }}>
                    <ShieldCheck size={18} /> 256-bit HMAC Verified Checkout
                  </div>
                </div>

                {paymentError && (
                  <div
                    style={{
                      background: '#fdecec',
                      border: '1px solid #f5bcbc',
                      color: '#991b1b',
                      padding: 14,
                      borderRadius: 12,
                      marginBottom: 16,
                      fontSize: '0.88rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 4 }}>
                      <AlertCircle size={16} /> Payment Attention Required
                    </div>
                    <p style={{ margin: 0 }}>{paymentError}</p>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <button type="button" className="btn-outline-teal" onClick={() => goToStep(3)}>
                    <ArrowLeft size={15} /> Back to Review
                  </button>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {paymentError && (
                      <button type="button" className="btn-outline-teal" onClick={handleSyncPaymentStatus}>
                        <RefreshCw size={15} /> Sync Payment Status
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-teal"
                      disabled={paymentProcessing}
                      onClick={handleStartRazorpayPayment}
                    >
                      <CreditCard size={16} />{' '}
                      {paymentProcessing
                        ? 'Processing Payment...'
                        : `Pay ${formatINR(draft.quote?.finalTotal || 0)} Now`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <aside className="voy-co-card voy-co-summary-sticky">
            {draft.package_image && (
              <img
                src={draft.package_image}
                alt={draft.package_title}
                style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 10, marginBottom: 12 }}
              />
            )}
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.2rem', marginBottom: 4 }}>
              {draft.package_title || draft.packageTitle}
            </h2>
            <p style={{ color: '#606060', fontSize: '0.85rem', marginBottom: 12 }}>
              {draft.destination}
              {draft.country ? `, ${draft.country}` : ''} · {durationDays} Days / {durationNights} Nights
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.88rem', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Calendar size={15} color="#00484b" />
                <span>
                  {formatCalendarDate(travelDate)} → {formatCalendarDate(returnDate)}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={15} color="#00484b" />
                <span>
                  {draft.quote?.adults || 2} Adults
                  {(draft.quote?.children || 0) > 0 ? ` · ${draft.quote.children} Children` : ''}
                </span>
              </div>
            </div>

            <form onSubmit={handleApplyCoupon} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Promo code"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '9px 10px',
                    borderRadius: 9,
                    border: '1px solid #d5dad9',
                    fontSize: '0.85rem',
                  }}
                />
              </div>
              <button type="submit" className="btn-outline-teal" disabled={applyingCoupon} style={{ padding: '8px 12px' }}>
                <Tag size={14} /> {applyingCoupon ? '...' : 'Apply'}
              </button>
            </form>

            <div style={{ borderTop: '1px solid #e2e5e4', paddingTop: 12, fontSize: '0.88rem', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Base &amp; Customization</span>
                <strong>{formatINR(draft.quote?.subtotalBeforeDiscount || draft.quote?.subtotal || 0)}</strong>
              </div>
              {(draft.quote?.discountAmount || 0) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16845b' }}>
                  <span>Promo Discount ({draft.quote?.couponCode})</span>
                  <strong>-{formatINR(draft.quote.discountAmount)}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Taxes &amp; GST ({draft.quote?.gstRatePercent || 5}%)</span>
                <strong>{formatINR(draft.quote?.taxesAmount ?? draft.quote?.gstAmount ?? 0)}</strong>
              </div>
              <div
                style={{
                  borderTop: '1px solid #e2e5e4',
                  paddingTop: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  fontSize: '1.05rem',
                }}
              >
                <strong>100% Full Payment</strong>
                <strong style={{ color: '#00484b', fontSize: '1.25rem' }}>
                  {formatINR(draft.quote?.finalTotal || 0)}
                </strong>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default TravellerDetails;
