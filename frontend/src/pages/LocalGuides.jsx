import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Star,
  Heart,
  SlidersHorizontal,
  ArrowUpRight,
  ArrowRight,
  BadgeCheck,
  X,
  MapPin,
  Languages,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  DEMO_GUIDES,
  GUIDE_INTEREST_TILES,
  HERO_IMAGES,
  assetUrl,
  getUserScopedWishlist,
  toggleUserScopedWishlist,
} from '../data/catalogData';
import PageHero from './components/catalog/PageHero';
import Loader from './components/common/Loader';
import './components/catalog/CatalogShared.css';
import './LocalGuides.css';

const mapApiGuide = (g) => {
  const slug = String(g.full_name || '').trim().toLowerCase().replace(/\s+/g, '-');
  return {
    id: g.id,
    name: g.full_name,
    location: [g.city, g.country].filter(Boolean).join(', ') || 'India',
    region: g.region || 'india',
    languages: g.languages || 'English & Hindi',
    specialty: g.specialties || 'Heritage walks',
    interestGroup: g.specialties || 'Heritage',
    rating: Number(g.rating || 4.8),
    isVerified: Boolean(g.is_verified),
    dailyRate: Number(g.daily_rate || 2500),
    image:
      g.avatar_url && g.avatar_url.startsWith('/images/voyantra/')
        ? assetUrl(g.avatar_url)
        : assetUrl(`images/voyantra/guides/${slug}.webp`),
    bio: `Verified local specialist in ${g.specialties || 'curated city experiences'}.`,
    isDemo: false,
  };
};

const matchesInterest = (guide, interest) => {
  if (!interest) return true;
  const spec = guide.specialty.toLowerCase();
  const group = (guide.interestGroup || '').toLowerCase();
  const target = interest.toLowerCase();

  if (target === 'adventure') return group === 'adventure' || spec.includes('trek');
  if (target === 'nature') return group === 'nature' || spec.includes('island');
  if (target === 'heritage') {
    return group === 'heritage' || spec.includes('heritage') || spec.includes('culture') || spec.includes('history');
  }
  if (target === 'food tours') return group === 'food tours' || spec.includes('food');
  return spec.includes(target);
};

const LocalGuides = () => {
  const { isAuthenticated, user, openLoginModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const region = searchParams.get('region') || 'all';
  const language = searchParams.get('language') || '';
  const specialty = searchParams.get('specialty') || '';
  const interest = searchParams.get('interest') || '';
  const minRating = searchParams.get('rating') || '';
  const showAll = searchParams.get('view') === 'all';
  const demoRequested = searchParams.get('demo') === '1';

  const [guides, setGuides] = useState([]);
  const [isDemoMode, setIsDemoMode] = useState(demoRequested);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedGuide, setSelectedGuide] = useState(null);
  const [wishlistState, setWishlistState] = useState({ userId: null, ids: [] });

  const resultsRef = useRef(null);
  const lastTriggerRef = useRef(null);

  const userId = user?.id || null;
  const wishlist = !userId
    ? []
    : wishlistState.userId === userId
      ? wishlistState.ids
      : getUserScopedWishlist(userId, 'guides');

  const fetchGuides = useCallback(async (signal, showLoader = false) => {
    if (showLoader) setLoading(true);
    setError('');
    try {
      if (demoRequested) {
        setGuides(DEMO_GUIDES.map((g) => ({ ...g, isDemo: true })));
        setIsDemoMode(true);
        return;
      }
      const res = await api.get('/local-guides', { signal });
      const rows = (res.data?.data || []).map(mapApiGuide);
      if (rows.length > 0) {
        setGuides(rows);
        setIsDemoMode(false);
      } else {
        setGuides(DEMO_GUIDES.map((g) => ({ ...g, isDemo: true })));
        setIsDemoMode(true);
      }
    } catch (err) {
      if (err.name !== 'CanceledError') {
        setError(err.message || 'Unable to load local guides.');
      }
    } finally {
      setLoading(false);
    }
  }, [demoRequested]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchGuides(controller.signal, false));
    return () => controller.abort();
  }, [fetchGuides]);

  useEffect(() => {
    if (!selectedGuide) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedGuide(null);
        lastTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedGuide]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    return guides.filter((g) => {
      if (region !== 'all' && g.region !== region) return false;
      if (language && !g.languages.toLowerCase().includes(language.toLowerCase())) return false;
      if (specialty && !g.specialty.toLowerCase().includes(specialty.toLowerCase())) return false;
      if (interest && !matchesInterest(g, interest)) return false;
      if (minRating && Number(g.rating) < Number(minRating)) return false;
      return true;
    });
  }, [guides, region, language, specialty, interest, minRating]);

  const visibleGuides = showAll ? filtered : filtered.slice(0, 6);
  const hasMore = !showAll && filtered.length > 6;

  const handleHeart = (e, guide) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      openLoginModal('login');
      return;
    }
    const next = toggleUserScopedWishlist(user.id, 'guides', guide.id);
    setWishlistState({ userId: user.id, ids: next });
    toast.success(next.includes(guide.id) ? 'Guide saved to wishlist.' : 'Removed from wishlist.');
  };

  const handleInterestTile = (key) => {
    updateParam('interest', interest === key ? '' : key);
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="voy-catalog-page">
      <PageHero
        image={HERO_IMAGES.localGuides}
        imageAlt="Local guide in Jaipur sharing city architecture with travellers"
        breadcrumbLabel="Local Guides"
        title="Local guides"
        subtitle="See the city through a local's eyes."
        variant="guide"
      />

      <div className="voy-catalog-container" ref={resultsRef}>
        {isDemoMode && !error && (
          <div className="voy-demo-banner" role="status">
            <span>Demo catalog mode — showing the 6 sample local guide profiles.</span>
          </div>
        )}

        <div className="voy-toolbar-row">
          <div className="voy-toolbar-left">
            <h2 className="voy-section-heading-inline">Meet our guides</h2>
            <div className="voy-pill-group" role="group" aria-label="Filter guides by region">
              {[
                { key: 'all', label: 'All' },
                { key: 'india', label: 'India' },
                { key: 'international', label: 'International' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`voy-pill-btn ${region === tab.key ? 'is-active' : ''}`}
                  onClick={() => updateParam('region', tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="voy-filters-toggle-btn"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((prev) => !prev)}
          >
            <SlidersHorizontal size={16} />
            <span>Filters</span>
          </button>
        </div>

        {filtersOpen && (
          <div className="voy-filter-drawer-panel">
            <div className="voy-filter-field">
              <label htmlFor="guide-language">Languages</label>
              <select
                id="guide-language"
                className="voy-select-control"
                value={language}
                onChange={(e) => updateParam('language', e.target.value)}
              >
                <option value="">All languages</option>
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Malayalam">Malayalam</option>
                <option value="Italian">Italian</option>
                <option value="Indonesian">Indonesian</option>
                <option value="Thai">Thai</option>
              </select>
            </div>

            <div className="voy-filter-field">
              <label htmlFor="guide-specialty">Specialty</label>
              <select
                id="guide-specialty"
                className="voy-select-control"
                value={specialty}
                onChange={(e) => updateParam('specialty', e.target.value)}
              >
                <option value="">All specialties</option>
                <option value="Heritage walks">Heritage walks</option>
                <option value="Trekking">Trekking</option>
                <option value="Culture">Culture</option>
                <option value="Food tours">Food tours</option>
                <option value="History">History</option>
                <option value="Island tours">Island tours</option>
              </select>
            </div>

            <div className="voy-filter-field">
              <label htmlFor="guide-rating">Minimum rating</label>
              <select
                id="guide-rating"
                className="voy-select-control"
                value={minRating}
                onChange={(e) => updateParam('rating', e.target.value)}
              >
                <option value="">Any rating</option>
                <option value="4.9">4.9 ★ &amp; above</option>
                <option value="4.8">4.8 ★ &amp; above</option>
              </select>
            </div>

            {(region !== 'all' || language || specialty || interest || minRating) && (
              <button
                type="button"
                className="voy-reset-link-btn"
                onClick={() => setSearchParams(new URLSearchParams())}
              >
                Reset filters
              </button>
            )}
          </div>
        )}

        {loading ? (
          <Loader message="Loading local guides..." />
        ) : error ? (
          <div className="voy-state-box">
            <h3>Could not load local guides</h3>
            <p>{error}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-teal" onClick={() => fetchGuides()}>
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
        ) : visibleGuides.length === 0 ? (
          <div className="voy-state-box">
            <h3>No guides match your filters</h3>
            <p>Reset your language, specialty, or interest filters to view all guides.</p>
            <button
              type="button"
              className="btn-teal"
              onClick={() => setSearchParams(new URLSearchParams())}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <div className="voy-cards-grid">
              {visibleGuides.map((guide) => {
                const isSaved = wishlist.includes(guide.id);
                return (
                  <article key={guide.id} className="voy-catalog-card">
                    <div className="voy-card-media voy-card-media--guide">
                      <img
                        src={guide.image}
                        alt={`${guide.name}, local guide in ${guide.location}`}
                        loading="lazy"
                        decoding="async"
                      />
                      <span className="voy-badge-top-left">
                        <Star size={12} fill="currentColor" />
                        <span>{guide.rating.toFixed(1)}</span>
                      </span>
                      <button
                        type="button"
                        className={`voy-heart-btn ${isSaved ? 'is-saved' : ''}`}
                        aria-label={isSaved ? `Remove ${guide.name} from wishlist` : `Save ${guide.name} to wishlist`}
                        onClick={(e) => handleHeart(e, guide)}
                      >
                        <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="voy-card-body">
                      <div className="voy-guide-name-row">
                        <h3 className="voy-card-title">{guide.name}</h3>
                        {!guide.isDemo && guide.isVerified && (
                          <BadgeCheck size={17} className="voy-guide-verified-icon" title="Verified Guide" />
                        )}
                      </div>
                      <p className="voy-card-sub" style={{ marginBottom: 4 }}>
                        {guide.location}
                      </p>
                      <p className="voy-guide-langs">{guide.languages}</p>

                      <div className="voy-card-divider-row">
                        <span className="voy-guide-specialty-chip">{guide.specialty}</span>
                        <button
                          type="button"
                          className="voy-card-action-link"
                          onClick={(e) => {
                            lastTriggerRef.current = e.currentTarget;
                            setSelectedGuide(guide);
                          }}
                        >
                          <span>View profile</span>
                          <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMore && (
              <div className="voy-view-all-wrap">
                <button
                  type="button"
                  className="voy-view-all-btn"
                  onClick={() => updateParam('view', 'all')}
                >
                  <span>View all guides</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </>
        )}

        <section className="voy-browse-tiles-section" aria-label="Explore by interest">
          <h2>Explore by interest</h2>
          <div className="voy-browse-tiles-grid">
            {GUIDE_INTEREST_TILES.map((tile) => (
              <button
                key={tile.key}
                type="button"
                className="voy-browse-tile"
                onClick={() => handleInterestTile(tile.key)}
              >
                <img src={tile.image} alt={tile.label} loading="lazy" decoding="async" />
                <div className="voy-browse-tile-fade" aria-hidden="true" />
                <span>{tile.label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {selectedGuide && (
        <div
          className="voy-detail-backdrop"
          onClick={() => {
            setSelectedGuide(null);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={selectedGuide.name}
        >
          <div className="voy-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-detail-close"
              aria-label="Close guide profile"
              onClick={() => {
                setSelectedGuide(null);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={18} />
            </button>
            <img
              src={selectedGuide.image}
              alt={selectedGuide.name}
              className="voy-detail-hero-img"
              style={{ objectPosition: 'center 20%' }}
            />
            <span className="voy-detail-pill">
              {selectedGuide.specialty} · ★ {selectedGuide.rating}
            </span>
            <h2 className="voy-detail-title">{selectedGuide.name}</h2>
            <p className="voy-detail-loc">
              <MapPin size={15} /> {selectedGuide.location}
              <span>·</span>
              <Languages size={15} /> {selectedGuide.languages}
            </p>
            <p className="voy-detail-desc">{selectedGuide.bio}</p>
            <div className="voy-detail-footer">
              <div>
                <span className="voy-detail-price-label">Daily guide rate</span>
                <strong className="voy-detail-price">
                  ₹{Number(selectedGuide.dailyRate).toLocaleString('en-IN')}
                </strong>
              </div>
              <button
                type="button"
                className="btn-teal"
                onClick={() => {
                  if (!isAuthenticated) {
                    setSelectedGuide(null);
                    openLoginModal('login');
                  } else {
                    toast.success(`Request sent to ${selectedGuide.name}.`);
                  }
                }}
              >
                Request guide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LocalGuides;
