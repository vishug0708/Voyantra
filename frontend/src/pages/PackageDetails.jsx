import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Clock,
  Download,
  MapPin,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createServerBookingDraft,
  downloadPackageItineraryPdf,
  fetchCheckoutConfig,
  fetchPackageAiDetails,
  fetchPackageById,
  persistPackageCustomization,
  requestPackageQuote,
} from '../services/packageService';
import { resolveFullPackageDetails } from '../utils/packageDetails/packageDetailsResolver';
import { calculatePackagePricing, COUPONS, formatINR } from '../utils/packageDetails/pricingCalculator';
import {
  clearPackageCustomization,
  loadPackageCustomization,
  savePackageCustomization,
} from '../utils/packageDetails/customizationStorage';
import { addDaysLocal, formatCalendarDate } from '../utils/packageDetails/itineraryGenerator';
import PackageGallery from './components/packageDetails/PackageGallery';
import PackageOverview from './components/packageDetails/PackageOverview';
import ItineraryTab from './components/packageDetails/ItineraryTab';
import StayAndTransfersTab from './components/packageDetails/StayAndTransfersTab';
import PoliciesTab from './components/packageDetails/PoliciesTab';
import FaqTab from './components/packageDetails/FaqTab';
import BookingSummary from './components/packageDetails/BookingSummary';
import './PackageDetails.css';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'stay-transfers', label: 'Stay & Transfers' },
  { id: 'policies', label: 'Policies' },
  { id: 'faq', label: 'FAQ' },
];

const getTodayLocalIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const getDefaultFutureDate = () => {
  const dt = new Date();
  dt.setDate(dt.getDate() + 14);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
};

const PackageDetails = () => {
  const { packageId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();

  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const tabRefs = useRef({});
  const pendingBookAfterLoginRef = useRef(false);

  const [dbPackage, setDbPackage] = useState(null);
  const [aiDetails, setAiDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileBreakdownOpen, setMobileBreakdownOpen] = useState(false);
  const [reviewPlanOpen, setReviewPlanOpen] = useState(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [checkoutConfig, setCheckoutConfig] = useState({
    bookingMode: 'production',
    allowPreviewTestCheckout: false,
    isLiveRazorpayKey: false,
  });

  // Initialize search & customization state from sessionStorage or URL params
  const initialDraft = useMemo(() => loadPackageCustomization(packageId), [packageId]);

  const [travelDate, setTravelDate] = useState(() => {
    const fromUrl = searchParams.get('travelDate');
    if (fromUrl && fromUrl >= todayIso) return fromUrl;
    if (initialDraft?.travelDate && initialDraft.travelDate >= todayIso) return initialDraft.travelDate;
    return getDefaultFutureDate();
  });

  const [adults, setAdults] = useState(() => {
    const v = Number(searchParams.get('adults') || initialDraft?.adults || 2);
    return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 2;
  });

  const [children, setChildren] = useState(() => {
    const v = Number(searchParams.get('children') ?? initialDraft?.children ?? 0);
    return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  });

  const [tripStyle] = useState(
    () => searchParams.get('style') || initialDraft?.tripStyle || 'Family & Leisure'
  );

  const [selectedRooms, setSelectedRooms] = useState(() => initialDraft?.selectedRooms || {});
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    () => initialDraft?.selectedVehicleId || 'ac-sedan'
  );
  const [selectedActivitiesByDay, setSelectedActivitiesByDay] = useState(
    () => initialDraft?.selectedActivitiesByDay || {}
  );
  const [timingRequestsByDay, setTimingRequestsByDay] = useState(
    () => initialDraft?.timingRequestsByDay || {}
  );
  const [specialRequestsByDay, setSpecialRequestsByDay] = useState(
    () => initialDraft?.specialRequestsByDay || {}
  );
  const [couponInput, setCouponInput] = useState(() => initialDraft?.couponCode || '');
  const [appliedCouponCode, setAppliedCouponCode] = useState(() => initialDraft?.couponCode || '');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [packageId]);

  useEffect(() => {
    if (!packageId) return undefined;
    let active = true;
    fetchPackageById(packageId)
      .then((res) => {
        if (!active) return;
        setDbPackage(res?.data || null);
        if (res?.checkoutConfig) {
          setCheckoutConfig(res.checkoutConfig);
        } else {
          fetchCheckoutConfig()
            .then((cfg) => {
              if (active && cfg) setCheckoutConfig(cfg);
            })
            .catch(() => {});
        }
        setLoadError('');
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || '');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [packageId, reloadTick]);

  useEffect(() => {
    if (!packageId) return undefined;
    const controller = new AbortController();
    fetchPackageAiDetails(packageId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted && data && !data.error) {
          setAiDetails(data);
        }
      })
      .catch(() => {
        // 404/503/fallback preserves existing verified or preview UI cleanly
      });
    return () => controller.abort();
  }, [packageId]);

  const resolved = useMemo(() => {
    const base = resolveFullPackageDetails(packageId, { dbPackage, travelDate });
    if (!base) return null;
    if (Array.isArray(dbPackage?.gallery) && dbPackage.gallery.length > 0) {
      return {
        ...base,
        gallery: dbPackage.gallery.map((g, idx) => ({
          id: `wm-${idx}`,
          url: g.url,
          thumbUrl: g.thumbUrl || g.url,
          fullscreenUrl: g.fullscreenUrl || g.url,
          alt: g.alt || base.packageData.title,
          photographer: g.photographer,
          license: g.license,
          licenseUrl: g.licenseUrl,
          sourcePageUrl: g.sourcePageUrl,
        })),
      };
    }
    return base;
  }, [packageId, dbPackage, travelDate]);

  // Merge Phase 2 Gemini AI details when available, preferring verified content over generated text
  const mergedResolved = useMemo(() => {
    if (!resolved) return null;
    if (!aiDetails) return resolved;

    const nextOverview = { ...resolved.overview };
    if (aiDetails.overview && !resolved.packageData.description) {
      nextOverview.aboutParagraphs = [aiDetails.overview, ...resolved.overview.aboutParagraphs.slice(1)];
    }
    if (Array.isArray(aiDetails.highlights) && aiDetails.highlights.length > 0 && resolved.overview.highlights.length === 0) {
      nextOverview.highlights = aiDetails.highlights.map((h, i) => ({ key: `ai-${i}`, label: h }));
    }

    const hasVerifiedItinerary = Array.isArray(dbPackage?.itinerary) && dbPackage.itinerary.length > 0;
    const nextItineraryDays =
      !hasVerifiedItinerary &&
      Array.isArray(aiDetails.itinerary) &&
      aiDetails.itinerary.length === resolved.itineraryDays.length
        ? resolved.itineraryDays.map((baseDay, idx) => {
            const aiDay = aiDetails.itinerary[idx];
            return {
              ...baseDay,
              calendarDate: addDaysLocal(travelDate, idx),
              title: aiDay?.title ? `${aiDay.title} (Suggested plan)` : baseDay.title,
              morning: aiDay?.morning || baseDay.morning,
              afternoon: aiDay?.afternoon || baseDay.afternoon,
              evening: aiDay?.evening || baseDay.evening,
            };
          })
        : resolved.itineraryDays;

    const nextFaqs =
      Array.isArray(aiDetails.faq) && aiDetails.faq.length >= 3
        ? [
            ...aiDetails.faq.map((f, idx) => ({
              id: `ai-faq-${idx}`,
              category: 'Meals & Sightseeing',
              question: f.question,
              answer: f.answer,
            })),
            ...resolved.faqs,
          ]
        : resolved.faqs;

    return {
      ...resolved,
      overview: nextOverview,
      itineraryDays: nextItineraryDays,
      faqs: nextFaqs,
    };
  }, [resolved, aiDetails, dbPackage, travelDate]);

  const allSelectedActivities = useMemo(
    () => Object.values(selectedActivitiesByDay).flat(),
    [selectedActivitiesByDay]
  );

  const pricing = useMemo(() => {
    if (!resolved) return null;
    return calculatePackagePricing({
      basePricePerPerson: resolved.packageData.pricePerPerson,
      adults,
      children,
      hotelStays: resolved.hotelStays,
      selectedRooms,
      selectedVehicleId,
      selectedActivities: allSelectedActivities,
      couponCode: appliedCouponCode,
      isSample: resolved.packageData.isSample,
    });
  }, [
    resolved,
    adults,
    children,
    selectedRooms,
    selectedVehicleId,
    allSelectedActivities,
    appliedCouponCode,
  ]);

  // Persist non-sensitive customization draft per package
  useEffect(() => {
    if (!resolved) return;
    savePackageCustomization(packageId, {
      destination: resolved.packageData.destination,
      travelDate,
      adults,
      children,
      tripStyle,
      selectedRooms,
      selectedVehicleId,
      selectedActivitiesByDay,
      timingRequestsByDay,
      specialRequestsByDay,
      couponCode: appliedCouponCode,
    });
  }, [
    packageId,
    resolved,
    travelDate,
    adults,
    children,
    tripStyle,
    selectedRooms,
    selectedVehicleId,
    selectedActivitiesByDay,
    timingRequestsByDay,
    specialRequestsByDay,
    appliedCouponCode,
  ]);

  // Optional authenticated backend sync (silent best-effort)
  useEffect(() => {
    if (!isAuthenticated || !resolved) return undefined;
    const timer = setTimeout(() => {
      persistPackageCustomization(packageId, {
        travelDate,
        adults,
        children,
        tripStyle,
        state: {
          selectedRooms,
          selectedVehicleId,
          selectedActivitiesByDay,
          timingRequestsByDay,
          specialRequestsByDay,
          couponCode: appliedCouponCode,
        },
      }).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [
    isAuthenticated,
    packageId,
    resolved,
    travelDate,
    adults,
    children,
    tripStyle,
    selectedRooms,
    selectedVehicleId,
    selectedActivitiesByDay,
    timingRequestsByDay,
    specialRequestsByDay,
    appliedCouponCode,
  ]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    const btn = tabRefs.current[tabId];
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const [itineraryUndoStack, setItineraryUndoStack] = useState([]);

  const pushItinerarySnapshot = () => {
    setItineraryUndoStack((prev) => [
      ...prev.slice(-9),
      {
        selectedActivitiesByDay,
        timingRequestsByDay,
        specialRequestsByDay,
      },
    ]);
  };

  const handleUndoItineraryChange = () => {
    setItineraryUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setSelectedActivitiesByDay(last.selectedActivitiesByDay || {});
      setTimingRequestsByDay(last.timingRequestsByDay || {});
      setSpecialRequestsByDay(last.specialRequestsByDay || {});
      toast.success('Undid last itinerary change');
      return prev.slice(0, -1);
    });
  };

  const handleAddActivity = (dayNum, activity) => {
    const existingAll = Object.values(selectedActivitiesByDay).flat();
    if (existingAll.some((a) => a.id === activity.id)) {
      toast.error('This experience is already added to your itinerary.');
      return;
    }
    pushItinerarySnapshot();
    setSelectedActivitiesByDay((prev) => {
      const dayList = prev[dayNum] || [];
      toast.success(`Added "${activity.name}" to Day ${dayNum}`);
      return { ...prev, [dayNum]: [...dayList, activity] };
    });
  };

  const handleRemoveActivity = (dayNum, activityId) => {
    pushItinerarySnapshot();
    setSelectedActivitiesByDay((prev) => {
      const nextDay = (prev[dayNum] || []).filter((a) => a.id !== activityId);
      toast.success('Removed optional activity');
      return { ...prev, [dayNum]: nextDay };
    });
  };

  const handleSelectRoom = (stayId, roomId) => {
    setSelectedRooms((prev) => ({ ...prev, [stayId]: roomId }));
    toast.success('Room selection updated');
  };

  const handleSelectVehicle = (vehicleId) => {
    setSelectedVehicleId(vehicleId);
    toast.success('Transfer vehicle updated');
  };

  const handleResetDay = (dayNum) => {
    pushItinerarySnapshot();
    setSelectedActivitiesByDay((prev) => {
      const copy = { ...prev };
      delete copy[dayNum];
      return copy;
    });
    setTimingRequestsByDay((prev) => {
      const copy = { ...prev };
      delete copy[dayNum];
      return copy;
    });
    setSpecialRequestsByDay((prev) => {
      const copy = { ...prev };
      delete copy[dayNum];
      return copy;
    });
    toast.success(`Day ${dayNum} reset to default`);
  };

  const handleResetAllCustomizations = () => {
    setSelectedRooms({});
    setSelectedVehicleId('ac-sedan');
    setSelectedActivitiesByDay({});
    setTimingRequestsByDay({});
    setSpecialRequestsByDay({});
    setCouponInput('');
    setAppliedCouponCode('');
    clearPackageCustomization(packageId);
    toast.success('All customizations restored to default');
  };

  const handleApplyCoupon = () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) return;
    if (!COUPONS[clean]) {
      toast.error('Invalid promo code. Try FAMILY12, SUNSET15, or POOL10.');
      return;
    }
    setAppliedCouponCode(clean);
    toast.success(`Coupon ${clean} applied!`);
  };

  const handleDownloadItinerary = async () => {
    if (!resolved || !pricing) return;
    const { packageData, itineraryDays, hotelStays } = resolved;
    try {
      const pdfBlob = await downloadPackageItineraryPdf(packageId, {
        packageTitle: packageData.title,
        badge: packageData.badge,
        destination: packageData.destination,
        country: packageData.country,
        travelDate: formatCalendarDate(travelDate),
        adults,
        children,
        hotelStays,
        itineraryDays,
        pricing,
        selectedActivitiesByDay,
        isSample: Boolean(packageData.isSample),
      });
      const url = URL.createObjectURL(new Blob([pdfBlob], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${packageData.slug || packageId}-customized-itinerary.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Customized itinerary PDF downloaded.');
    } catch (err) {
      toast.error(err?.message || 'Unable to generate itinerary PDF.');
    }
  };

  const isAiSuggestedPkg = Boolean(dbPackage?.isAiGenerated || dbPackage?.source === 'AI_GENERATED');
  const canBookPreviewInTestMode = !isAiSuggestedPkg && Boolean(checkoutConfig?.allowPreviewTestCheckout);

  const executeProceedToBooking = async () => {
    if (!resolved || !pricing) return;
    const { packageData, hotelStays, itineraryDays } = resolved;

    if (isAiSuggestedPkg) {
      setReviewPlanOpen(true);
      return;
    }

    if (travelDate < todayIso) {
      toast.error('Please select a travel date today or later.');
      return;
    }

    if (packageData.isSample && !canBookPreviewInTestMode) {
      setReviewPlanOpen(true);
      return;
    }

    setIsSubmittingBooking(true);
    try {
      const serverQuoteRes = await requestPackageQuote(packageId, {
        travelDate,
        adults,
        children,
        basePricePerPerson: packageData.pricePerPerson,
        durationNights: packageData.actualNights,
        hotelStays,
        selectedRooms,
        selectedVehicleId,
        selectedActivities: allSelectedActivities,
        couponCode: appliedCouponCode,
        isSample: Boolean(packageData.isSample),
        clientTotal: pricing.finalTotal,
      });

      if (serverQuoteRes?.repriced) {
        const accepted = window.confirm(
          `The server recalculated your quote to ${formatINR(
            serverQuoteRes.quote.finalTotal
          )}. Do you want to continue with this updated price?`
        );
        if (!accepted) {
          setIsSubmittingBooking(false);
          return;
        }
      }

      const draft = await createServerBookingDraft({
        packageId,
        packageTitle: packageData.title,
        destination: packageData.destination,
        country: packageData.country || '',
        region: packageData.region || '',
        packageImage:
          (Array.isArray(packageData.gallery) && packageData.gallery[0]?.url) ||
          (Array.isArray(packageData.gallery) && packageData.gallery[0]) ||
          packageData.heroImage ||
          packageData.image ||
          '',
        travelDate,
        durationDays: packageData.durationDays,
        durationNights: packageData.actualNights,
        adults,
        children,
        basePricePerPerson: packageData.pricePerPerson,
        hotelStays,
        selectedRooms,
        selectedVehicleId,
        selectedActivities: allSelectedActivities,
        couponCode: appliedCouponCode,
        isSample: Boolean(packageData.isSample),
        customization: {
          tripStyle,
          selectedRooms,
          selectedVehicleId,
          selectedActivitiesByDay,
          timingRequestsByDay,
          specialRequestsByDay,
          customizedItinerary: itineraryDays,
        },
      });

      try {
        sessionStorage.setItem('voyantra_active_booking_draft_id', draft.draftId);
        sessionStorage.removeItem('voyantra_last_confirmed_booking_code');
      } catch {
        // Ignore storage quota errors
      }
      navigate('/booking/traveller-details');
    } catch (err) {
      if (err?.status === 401 || err?.response?.status === 401) {
        pendingBookAfterLoginRef.current = true;
        openLoginModal('login', {
          stayOnPage: true,
          onSuccess: () => {
            if (pendingBookAfterLoginRef.current) {
              pendingBookAfterLoginRef.current = false;
              executeProceedToBooking();
            }
          },
        });
        toast.error('Your session expired. Please log in to continue booking.');
      } else {
        const rawMsg = String(err?.message || '');
        const isTechnical = /mongoose|mongo|cast|validation|sql|econn|network/i.test(rawMsg);
        toast.error(
          isTechnical || !rawMsg
            ? 'Unable to prepare your booking right now. Please try again.'
            : rawMsg
        );
      }
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleBookNow = () => {
    if (!resolved) return;
    if (isAiSuggestedPkg || (resolved.packageData.isSample && !canBookPreviewInTestMode)) {
      setReviewPlanOpen(true);
      return;
    }
    if (!isAuthenticated) {
      pendingBookAfterLoginRef.current = true;
      openLoginModal('login', {
        stayOnPage: true,
        onSuccess: () => {
          if (pendingBookAfterLoginRef.current) {
            pendingBookAfterLoginRef.current = false;
            executeProceedToBooking();
          }
        },
      });
      return;
    }
    executeProceedToBooking();
  };

  if (loading && !resolved) {
    return (
      <div className="voy-pd-page">
        <div className="voy-pd-container voy-pd-state-card">
          <div className="voy-pd-skeleton-hero" />
          <p>Loading package details and customization options...</p>
        </div>
      </div>
    );
  }

  if (!resolved) {
    return (
      <div className="voy-pd-page">
        <div className="voy-pd-container voy-pd-state-card">
          <h1>Package not found</h1>
          <p>
            {loadError || `We could not find package "${packageId}". It may have been archived or moved.`}
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 16 }}>
            <button type="button" className="btn-outline-teal" onClick={() => setReloadTick((t) => t + 1)}>
              Retry
            </button>
            <Link to="/tour-packages" className="btn-teal">
              Browse Tour Packages
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { packageData, gallery, overview, hotelStays, itineraryDays, optionalActivities, policies, faqs } =
    mergedResolved || resolved;

  return (
    <div className="voy-pd-page">
      <div className="voy-pd-container">
        <header className="voy-pd-header">
          <h1 className="voy-pd-title">{packageData.title}</h1>
          <div className="voy-pd-badges-row">
            {(packageData.bestSellerRank <= 3 || packageData.is_trending) && (
              <span className="voy-pd-badge is-bestseller">Bestseller</span>
            )}
            <span className="voy-pd-badge is-duration">
              <Clock size={13} /> {packageData.durationDays} Days / {packageData.actualNights} Nights
            </span>
            {!isAiSuggestedPkg && (
              <span className="voy-pd-badge is-rating">
                <Star size={13} fill="currentColor" /> {Number(packageData.rating || 4.8).toFixed(1)}{' '}
                ({packageData.reviewsCount || 84} reviews)
              </span>
            )}
            <span className="voy-pd-badge">
              <MapPin size={13} /> {packageData.destination}, {packageData.country}
            </span>
            {packageData.themes?.[0] && (
              <span className="voy-pd-badge">{packageData.themes[0]}</span>
            )}
          </div>
        </header>

        <PackageGallery gallery={gallery} title={packageData.title} />
        {gallery?.[0]?.photographer && (
          <p style={{ fontSize: '0.74rem', color: '#606060', margin: '6px 0 14px', textAlign: 'right' }}>
            Photo by {gallery[0].photographer} ·{' '}
            {gallery[0].licenseUrl ? (
              <a href={gallery[0].licenseUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#00484b' }}>
                {gallery[0].license}
              </a>
            ) : (
              gallery[0].license
            )}
            {gallery[0].sourcePageUrl && (
              <>
                {' '}·{' '}
                <a href={gallery[0].sourcePageUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#00484b' }}>
                  Wikimedia Commons
                </a>
              </>
            )}
          </p>
        )}

        <div className="voy-pd-main-grid">
          <div className="voy-pd-left-col">
            <div className="voy-pd-tabs-sticky">
              <div className="voy-pd-tabs-list" role="tablist" aria-label="Package sections">
                {TABS.map((tab, idx) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[tab.id] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`voy-pd-tab-btn ${isActive ? 'is-active' : ''}`}
                      onClick={() => handleSelectTab(tab.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowRight') {
                          handleSelectTab(TABS[(idx + 1) % TABS.length].id);
                        } else if (e.key === 'ArrowLeft') {
                          handleSelectTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
                        }
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="voy-pd-tab-panel" role="tabpanel">
              {activeTab === 'overview' && (
                <PackageOverview
                  overview={overview}
                  itineraryDays={itineraryDays}
                  onViewFullItinerary={() => handleSelectTab('itinerary')}
                />
              )}

              {activeTab === 'itinerary' && (() => {
                const normalizeActText = (str) =>
                  String(str || '')
                    .toLowerCase()
                    .replace(/\b(evening|morning|afternoon|full day|half day|private|guided|tour|experience|trip|visit|with|and|the|in|at|to|of|dubai|goa|bali|singapore|thailand|vietnam|qatar|doha|switzerland|new zealand)\b/g, ' ')
                    .replace(/[^a-z0-9\s]/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();

                const includedCorpus = (itineraryDays || [])
                  .map((d) =>
                    [
                      d.title,
                      d.morning,
                      d.afternoon,
                      d.evening,
                      ...(Array.isArray(d.highlights) ? d.highlights : []),
                      ...(Array.isArray(d.activities) ? d.activities.map((a) => (typeof a === 'string' ? a : a?.name || a?.title)) : []),
                    ]
                      .filter(Boolean)
                      .join(' ')
                  )
                  .join(' ')
                  .toLowerCase();

                const filteredOptionalActivities = (optionalActivities || []).filter((act) => {
                  const norm = normalizeActText(act?.name || act?.title);
                  if (!norm || norm.length < 4) return true;
                  const tokens = norm.split(' ').filter((t) => t.length >= 3);
                  if (tokens.length === 0) return true;
                  // Exclude if all significant tokens already appear in the included day-wise itinerary
                  const matchedTokens = tokens.filter((t) => includedCorpus.includes(t));
                  return matchedTokens.length < tokens.length;
                });

                return (
                  <>
                    {itineraryUndoStack.length > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
                        <button
                          type="button"
                          className="btn-outline-teal"
                          onClick={handleUndoItineraryChange}
                          style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                        >
                          Undo Last Change
                        </button>
                      </div>
                    )}
                    <ItineraryTab
                      itineraryDays={itineraryDays}
                      optionalActivities={filteredOptionalActivities}
                      selectedActivitiesByDay={selectedActivitiesByDay}
                      timingRequestsByDay={timingRequestsByDay}
                      specialRequestsByDay={specialRequestsByDay}
                      totalTravellers={pricing.totalTravellers}
                      selectedVehicleName={pricing.selectedVehicleName}
                      onAddActivity={handleAddActivity}
                      onRemoveActivity={handleRemoveActivity}
                      onTimingChange={(day, val) =>
                        setTimingRequestsByDay((p) => ({ ...p, [day]: val }))
                      }
                      onSpecialRequestChange={(day, val) =>
                        setSpecialRequestsByDay((p) => ({ ...p, [day]: val }))
                      }
                      onResetDay={handleResetDay}
                      onResetAllItinerary={() => {
                        pushItinerarySnapshot();
                        setSelectedActivitiesByDay({});
                        setTimingRequestsByDay({});
                        setSpecialRequestsByDay({});
                        toast.success('Itinerary restored to default');
                      }}
                    />
                  </>
                );
              })()}

              {activeTab === 'stay-transfers' && (
                <StayAndTransfersTab
                  hotelStays={hotelStays}
                  selectedRooms={selectedRooms}
                  selectedVehicleId={selectedVehicleId}
                  adults={adults}
                  children={children}
                  onSelectRoom={handleSelectRoom}
                  onSelectVehicle={handleSelectVehicle}
                />
              )}

              {activeTab === 'policies' && <PoliciesTab policies={policies} />}

              {activeTab === 'faq' && <FaqTab faqs={faqs} />}
            </div>
          </div>

          <div className="voy-pd-right-col">
            <BookingSummary
              packageData={packageData}
              travelDate={travelDate}
              adults={adults}
              children={children}
              pricing={pricing}
              couponInput={couponInput}
              onCouponInputChange={setCouponInput}
              onApplyCoupon={handleApplyCoupon}
              onRemoveCoupon={() => {
                setAppliedCouponCode('');
                setCouponInput('');
              }}
              onChangeDate={setTravelDate}
              onChangeTravellers={(a, c) => {
                setAdults(a);
                setChildren(c);
              }}
              onResetAll={handleResetAllCustomizations}
              onBookNow={handleBookNow}
              onDownloadItinerary={handleDownloadItinerary}
              isSubmittingBooking={isSubmittingBooking}
              allowPreviewTestCheckout={canBookPreviewInTestMode}
              isAiSuggestion={isAiSuggestedPkg}
              todayIso={todayIso}
            />
          </div>
        </div>
      </div>

      {/* Fixed Mobile Bottom Booking Bar */}
      <div className="voy-pd-mobile-bar">
        <div className="voy-pd-mobile-bar-left">
          <strong>{formatINR(pricing.finalTotal)}</strong>
          <button
            type="button"
            className="voy-pd-mobile-bd-link"
            onClick={() => setMobileBreakdownOpen(true)}
          >
            {pricing.totalTravellers} {pricing.totalTravellers === 1 ? 'traveller' : 'travellers'} · View price breakdown
          </button>
        </div>
        <button
          type="button"
          className="btn-teal voy-pd-mobile-book-btn"
          onClick={handleBookNow}
          disabled={isSubmittingBooking}
        >
          {!packageData.isSample || canBookPreviewInTestMode ? 'Book Now' : 'Review Trip'}
        </button>
      </div>

      {/* Mobile Price Breakdown Bottom Sheet */}
      {mobileBreakdownOpen && (
        <div
          className="voy-pd-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Booking summary and price breakdown"
          onClick={() => setMobileBreakdownOpen(false)}
        >
          <div className="voy-pd-sheet-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-pd-modal-close"
              onClick={() => setMobileBreakdownOpen(false)}
              aria-label="Close summary"
            >
              <X size={18} />
            </button>
            <BookingSummary
              packageData={packageData}
              travelDate={travelDate}
              adults={adults}
              children={children}
              pricing={pricing}
              couponInput={couponInput}
              onCouponInputChange={setCouponInput}
              onApplyCoupon={handleApplyCoupon}
              onRemoveCoupon={() => {
                setAppliedCouponCode('');
                setCouponInput('');
              }}
              onChangeDate={setTravelDate}
              onChangeTravellers={(a, c) => {
                setAdults(a);
                setChildren(c);
              }}
              onResetAll={handleResetAllCustomizations}
              onBookNow={() => {
                setMobileBreakdownOpen(false);
                handleBookNow();
              }}
              onDownloadItinerary={handleDownloadItinerary}
              isSubmittingBooking={isSubmittingBooking}
              allowPreviewTestCheckout={canBookPreviewInTestMode}
              todayIso={todayIso}
            />
          </div>
        </div>
      )}

      {/* Preview-Only Trip Plan Modal (never collects payment for sample fixtures) */}
      {reviewPlanOpen && (
        <div
          className="voy-pd-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Review preview trip plan"
          onClick={() => setReviewPlanOpen(false)}
        >
          <div className="voy-pd-modal-card voy-pd-review-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-pd-modal-close"
              onClick={() => setReviewPlanOpen(false)}
              aria-label="Close trip review"
            >
              <X size={18} />
            </button>
            <div style={{ padding: 24 }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', marginBottom: 8 }}>{packageData.title}</h2>
              <p className="voy-pd-muted-meta" style={{ marginBottom: 16 }}>
                Online checkout is currently unavailable for this itinerary. You can review your customized plan and download the full PDF itinerary.
              </p>
              <div className="voy-pd-review-summary-box">
                <div><strong>Departure:</strong> {formatCalendarDate(travelDate)}</div>
                <div><strong>Travellers:</strong> {adults} Adults{children > 0 ? `, ${children} Children` : ''}</div>
                <div><strong>Vehicle:</strong> {pricing.selectedVehicleName} × {pricing.vehiclesRequired}</div>
                <div><strong>Estimated Quote:</strong> {formatINR(pricing.finalTotal)}</div>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                <button type="button" className="btn-teal" onClick={handleDownloadItinerary}>
                  <Download size={15} /> Download Itinerary (PDF)
                </button>
                <button
                  type="button"
                  className="btn-outline-teal"
                  onClick={() => setReviewPlanOpen(false)}
                >
                  <ShieldCheck size={15} /> Continue Customizing
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PackageDetails;
