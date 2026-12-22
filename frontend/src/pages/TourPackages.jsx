import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  Heart,
  BedDouble,
  Utensils,
  Car,
  ArrowUpRight,
  ArrowRight,
  X,
  MapPin,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { cardImage } from '../voyantraCardImages.js';
import {
  DEMO_PACKAGES,
  HERO_IMAGES,
  assetUrl,
  getUserScopedWishlist,
  toggleUserScopedWishlist,
} from '../data/catalogData';
import PageHero from './components/catalog/PageHero';
import Loader from './components/common/Loader';
import './components/catalog/CatalogShared.css';
import './TourPackages.css';

const mapApiPackage = (pkg) => {
  const destSlug = (pkg.destination_slug || pkg.destination_name || '').trim().toLowerCase();
  let fallbackImg = assetUrl(`images/voyantra/destinations/${destSlug}.webp`);
  if (destSlug === 'dubai') fallbackImg = assetUrl('images/voyantra/packages/desert-safari.webp');
  if (destSlug === 'queenstown') fallbackImg = assetUrl('images/voyantra/packages/alpine-lakes.webp');

  const rawImg =
    pkg.hero_image_url && pkg.hero_image_url.startsWith('/images/voyantra/')
      ? assetUrl(pkg.hero_image_url)
      : fallbackImg;

  const resolvedImg = cardImage(
    `${pkg.title || ''} ${pkg.destination_name || ''} ${destSlug}`,
    rawImg
  );

  return {
    id: pkg.id,
    title: pkg.title,
    slug: pkg.slug,
    destination: pkg.destination_name || '',
    destinationSlug: destSlug,
    region: pkg.region,
    durationDays: Number(pkg.duration_days),
    durationNights: Number(pkg.duration_nights),
    durationShort: `${pkg.duration_days}D / ${pkg.duration_nights}N`,
    durationLabel: pkg.duration_label || `${pkg.duration_days} Days / ${pkg.duration_nights} Nights`,
    price: Number(pkg.base_price || 0),
    inclusions: (pkg.inclusions || []).map((i) => i.label),
    image: resolvedImg,
    description: pkg.description || pkg.subtitle || '',
    isWishlisted: Boolean(pkg.isWishlisted),
    isDemo: false,
  };
};

const TourPackages = () => {
  const { isAuthenticated, user, openLoginModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const viewMode = searchParams.get('view') === 'all' ? 'all' : 'top12';
  const search = searchParams.get('q') || '';
  const destinationFilter = searchParams.get('destination') || '';
  const durationFilter = searchParams.get('duration') || '';
  const demoRequested = searchParams.get('demo') === '1';

  const [packages, setPackages] = useState([]);
  const [isDemoMode, setIsDemoMode] = useState(demoRequested);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [wishlistState, setWishlistState] = useState({ userId: null, ids: [] });
  const lastTriggerRef = useRef(null);

  const userId = user?.id || null;
  const localWishlist = !userId
    ? []
    : wishlistState.userId === userId
      ? wishlistState.ids
      : getUserScopedWishlist(userId, 'packages');

  const fetchPackages = useCallback(async (signal, showLoader = false) => {
    if (showLoader) setLoading(true);
    setError('');
    try {
      if (demoRequested) {
        setPackages(DEMO_PACKAGES.map((p) => ({ ...p, isDemo: true })));
        setIsDemoMode(true);
        return;
      }
      const res = await api.get('/tour-packages', { signal });
      const rows = (res.data?.data || []).map(mapApiPackage);
      if (rows.length > 0) {
        setPackages(rows);
        setIsDemoMode(false);
      } else {
        setPackages(DEMO_PACKAGES.map((p) => ({ ...p, isDemo: true })));
        setIsDemoMode(true);
      }
    } catch (err) {
      if (err.name !== 'CanceledError') {
        setError(err.message || 'Unable to load tour packages.');
      }
    } finally {
      setLoading(false);
    }
  }, [demoRequested]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchPackages(controller.signal, false));
    return () => controller.abort();
  }, [fetchPackages]);

  useEffect(() => {
    if (!selectedPackage) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedPackage(null);
        lastTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedPackage]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const destinationOptions = useMemo(() => {
    const set = new Set(packages.map((p) => p.destination).filter(Boolean));
    return Array.from(set).sort();
  }, [packages]);

  const durationOptions = useMemo(() => {
    const map = new Map();
    packages.forEach((p) => {
      if (!map.has(p.durationDays)) {
        map.set(p.durationDays, p.durationShort);
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [packages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (
        destinationFilter &&
        pkg.destination.toLowerCase() !== destinationFilter.toLowerCase()
      ) {
        return false;
      }
      if (durationFilter && String(pkg.durationDays) !== String(durationFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        pkg.title.toLowerCase().includes(q) ||
        pkg.destination.toLowerCase().includes(q)
      );
    });
  }, [packages, destinationFilter, durationFilter, search]);

  const visiblePackages = viewMode === 'all' ? filtered : filtered.slice(0, 12);
  const hasMorePackages = viewMode !== 'all' && filtered.length > 12;

  const handleHeartClick = async (e, pkg) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      openLoginModal('login');
      return;
    }

    if (pkg.isDemo) {
      const next = toggleUserScopedWishlist(user.id, 'packages', pkg.id);
      setWishlistState({ userId: user.id, ids: next });
      toast.success(next.includes(pkg.id) ? 'Saved to wishlist.' : 'Removed from wishlist.');
      return;
    }

    try {
      const res = await api.post(`/wishlist/${pkg.id}/toggle`);
      const isWishlisted = Boolean(res.data?.data?.isWishlisted);
      setPackages((prev) =>
        prev.map((item) => (item.id === pkg.id ? { ...item, isWishlisted } : item))
      );
      toast.success(isWishlisted ? 'Saved to wishlist.' : 'Removed from wishlist.');
    } catch (err) {
      toast.error(err.message || 'Unable to update wishlist.');
    }
  };

  const dynamicHeading = useMemo(() => {
    if (destinationFilter) return `Tour packages in ${destinationFilter}`;
    if (viewMode === 'all') return `All ${filtered.length} tour packages`;
    return `Top ${Math.min(12, filtered.length)} tour packages`;
  }, [destinationFilter, viewMode, filtered.length]);

  const renderInclusionIcon = (label) => {
    const low = label.toLowerCase();
    if (low.includes('stay')) return <BedDouble size={14} />;
    if (low.includes('meal')) return <Utensils size={14} />;
    return <Car size={14} />;
  };

  return (
    <div className="voy-catalog-page">
      <PageHero
        image={HERO_IMAGES.tourPackages}
        imageAlt="Alpine mountain lake framed by evergreen forest"
        breadcrumbLabel="Tour Packages"
        title="Tour packages"
        subtitle="Multi-day itineraries curated with verified stays, meals, and transfers."
      />

      <div className="voy-catalog-container">
        {isDemoMode && !error && (
          <div className="voy-demo-banner" role="status">
            <span>Demo catalog mode — showing the 14 curated sample tour packages.</span>
          </div>
        )}

        <div className="voy-toolbar-row">
          <div className="voy-pill-group" role="group" aria-label="Package view mode">
            <button
              type="button"
              className={`voy-pill-btn ${viewMode === 'top12' ? 'is-active' : ''}`}
              onClick={() => updateParam('view', '')}
            >
              Top 12
            </button>
            <button
              type="button"
              className={`voy-pill-btn ${viewMode === 'all' ? 'is-active' : ''}`}
              onClick={() => updateParam('view', 'all')}
            >
              All packages
            </button>
          </div>

          <div className="voy-search-input-box">
            <Search size={17} color="#6B7280" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search packages"
              aria-label="Search packages"
              value={search}
              onChange={(e) => updateParam('q', e.target.value)}
            />
          </div>
        </div>

        <div className="voy-toolbar-row" style={{ marginTop: 0 }}>
          <h2 className="voy-section-heading-inline">{dynamicHeading}</h2>

          <div className="voy-filter-selects">
            <select
              aria-label="Filter by destination"
              className="voy-select-control"
              value={destinationFilter}
              onChange={(e) => updateParam('destination', e.target.value)}
            >
              <option value="">Destination</option>
              {destinationOptions.map((dest) => (
                <option key={dest} value={dest}>
                  {dest}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by duration"
              className="voy-select-control"
              value={durationFilter}
              onChange={(e) => updateParam('duration', e.target.value)}
            >
              <option value="">Duration</option>
              {durationOptions.map(([days, label]) => (
                <option key={days} value={String(days)}>
                  {label}
                </option>
              ))}
            </select>

            {(destinationFilter || durationFilter || search) && (
              <button
                type="button"
                className="voy-reset-link-btn"
                onClick={() => setSearchParams(new URLSearchParams())}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <Loader message="Loading tour packages..." />
        ) : error ? (
          <div className="voy-state-box">
            <h3>Could not load tour packages</h3>
            <p>{error}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-teal" onClick={() => fetchPackages()}>
                Retry
              </button>
              <button
                type="button"
                className="btn-outline-teal"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set('demo', '1');
                  setSearchParams(next);
                }}
              >
                Load demo catalog
              </button>
            </div>
          </div>
        ) : visiblePackages.length === 0 ? (
          <div className="voy-state-box">
            <h3>No tour packages found</h3>
            <p>Adjust your destination, duration, or search filters to view more escapes.</p>
            <button
              type="button"
              className="btn-teal"
              onClick={() => setSearchParams(new URLSearchParams())}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="voy-cards-grid">
              {visiblePackages.map((pkg) => {
                const isSaved = pkg.isDemo
                  ? localWishlist.includes(pkg.id)
                  : pkg.isWishlisted;

                return (
                  <article key={pkg.id} className="voy-catalog-card">
                    <div className="voy-card-media">
                      <img
                        src={cardImage(`${pkg.title} ${pkg.destination}`, pkg.image)}
                        alt={`${pkg.title} in ${pkg.destination}`}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          if (e.currentTarget.dataset.fallbackApplied) return;
                          e.currentTarget.dataset.fallbackApplied = '1';
                          const recovered = cardImage(
                            `${pkg.title} ${pkg.destination}`,
                            HERO_IMAGES.tourPackages
                          );
                          if (recovered && e.currentTarget.src !== recovered) {
                            e.currentTarget.src = recovered;
                          }
                        }}
                      />
                      <span className="voy-badge-top-left">{pkg.durationShort}</span>
                      <button
                        type="button"
                        className={`voy-heart-btn ${isSaved ? 'is-saved' : ''}`}
                        aria-label={isSaved ? `Remove ${pkg.title} from wishlist` : `Save ${pkg.title} to wishlist`}
                        onClick={(e) => handleHeartClick(e, pkg)}
                      >
                        <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="voy-card-body">
                      <h3 className="voy-card-title">{pkg.title}</h3>
                      <p className="voy-card-sub">{pkg.destination}</p>

                      <div className="voy-card-divider-row">
                        <div className="voy-pkg-inclusions">
                          {(pkg.inclusions.length ? pkg.inclusions : ['Stay', 'Meals', 'Transfers']).map(
                            (inc, idx) => (
                              <span key={idx} className="voy-pkg-inc-item">
                                {renderInclusionIcon(inc)}
                                <span>{inc}</span>
                              </span>
                            )
                          )}
                        </div>

                        <button
                          type="button"
                          className="voy-card-action-link"
                          onClick={() => {
                            const qp = new URLSearchParams({
                              destination: pkg.destination || '',
                            });
                            navigate(`/package-details/${encodeURIComponent(pkg.id)}?${qp.toString()}`, {
                              state: { fromResults: true },
                            });
                          }}
                        >
                          <span>View details</span>
                          <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMorePackages && (
              <div className="voy-view-all-wrap">
                <button
                  type="button"
                  className="voy-view-all-btn"
                  onClick={() => updateParam('view', 'all')}
                >
                  <span>View all packages</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {selectedPackage && (
        <div
          className="voy-detail-backdrop"
          onClick={() => {
            setSelectedPackage(null);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={selectedPackage.title}
        >
          <div className="voy-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-detail-close"
              aria-label="Close package details"
              onClick={() => {
                setSelectedPackage(null);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={18} />
            </button>
            <img
              src={selectedPackage.image}
              alt={selectedPackage.title}
              className="voy-detail-hero-img"
            />
            <span className="voy-detail-pill">{selectedPackage.durationLabel}</span>
            <h2 className="voy-detail-title">{selectedPackage.title}</h2>
            <p className="voy-detail-loc">
              <MapPin size={15} /> {selectedPackage.destination}
              <span>·</span>
              <Clock size={15} /> {selectedPackage.durationShort}
            </p>
            <p className="voy-detail-desc">{selectedPackage.description}</p>
            <div className="voy-detail-footer">
              <div>
                <span className="voy-detail-price-label">Starting from</span>
                <strong className="voy-detail-price">
                  ₹{Number(selectedPackage.price).toLocaleString('en-IN')}
                </strong>
              </div>
              <button
                type="button"
                className="btn-teal"
                onClick={() => {
                  if (!isAuthenticated) {
                    setSelectedPackage(null);
                    openLoginModal('login');
                  } else {
                    toast.success(`Selected ${selectedPackage.title} — checkout flow ready.`);
                  }
                }}
              >
                Book this escape
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TourPackages;
