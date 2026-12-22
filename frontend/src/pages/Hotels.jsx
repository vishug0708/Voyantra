import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Star,
  Heart,
  SlidersHorizontal,
  Wifi,
  Coffee,
  Waves,
  Car,
  ArrowUpRight,
  ArrowRight,
  X,
  MapPin,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  DEMO_HOTELS,
  HERO_IMAGES,
  STAY_TYPE_TILES,
  assetUrl,
  getUserScopedWishlist,
  toggleUserScopedWishlist,
} from '../data/catalogData';
import PageHero from './components/catalog/PageHero';
import Loader from './components/common/Loader';
import './components/catalog/CatalogShared.css';
import './Hotels.css';

const mapApiHotel = (h) => ({
  id: h.id,
  name: h.name,
  slug: h.slug,
  location: [h.destination_name, h.country].filter(Boolean).join(', ') || h.address || 'India',
  region: h.region || 'india',
  stayType: 'Hotels',
  rating: Number(h.star_rating || 4.7),
  amenities: ['Wi-Fi', 'Breakfast', 'Pool'],
  pricePerNight: 8500,
  image:
    h.image_url && h.image_url.startsWith('/images/voyantra/')
      ? assetUrl(h.image_url)
      : assetUrl(`images/voyantra/hotels/${h.slug}.webp`),
  description: h.address || 'Verified boutique stay curated by Voyantra.',
  isDemo: false,
});

const Hotels = () => {
  const { isAuthenticated, user, openLoginModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const region = searchParams.get('region') || 'all';
  const stayType = searchParams.get('stayType') || '';
  const amenity = searchParams.get('amenity') || '';
  const minRating = searchParams.get('rating') || '';
  const showAll = searchParams.get('view') === 'all';
  const demoRequested = searchParams.get('demo') === '1';

  const [hotels, setHotels] = useState([]);
  const [isDemoMode, setIsDemoMode] = useState(demoRequested);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedHotel, setSelectedHotel] = useState(null);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState(2);
  const [wishlistState, setWishlistState] = useState({ userId: null, ids: [] });

  const resultsRef = useRef(null);
  const lastTriggerRef = useRef(null);

  const userId = user?.id || null;
  const wishlist = !userId
    ? []
    : wishlistState.userId === userId
      ? wishlistState.ids
      : getUserScopedWishlist(userId, 'hotels');

  const fetchHotels = useCallback(async (signal, showLoader = false) => {
    if (showLoader) setLoading(true);
    setError('');
    try {
      if (demoRequested) {
        setHotels(DEMO_HOTELS.map((h) => ({ ...h, isDemo: true })));
        setIsDemoMode(true);
        return;
      }
      const res = await api.get('/hotels', { signal });
      const rows = (res.data?.data || []).map(mapApiHotel);
      if (rows.length > 0) {
        setHotels(rows);
        setIsDemoMode(false);
      } else {
        setHotels(DEMO_HOTELS.map((h) => ({ ...h, isDemo: true })));
        setIsDemoMode(true);
      }
    } catch (err) {
      if (err.name !== 'CanceledError') {
        setError(err.message || 'Unable to load hotels.');
      }
    } finally {
      setLoading(false);
    }
  }, [demoRequested]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchHotels(controller.signal, false));
    return () => controller.abort();
  }, [fetchHotels]);

  useEffect(() => {
    if (!selectedHotel) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedHotel(null);
        lastTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedHotel]);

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
    return hotels.filter((h) => {
      if (region !== 'all' && h.region !== region) return false;
      if (stayType && h.stayType.toLowerCase() !== stayType.toLowerCase()) return false;
      if (amenity && !h.amenities.some((a) => a.toLowerCase() === amenity.toLowerCase())) {
        return false;
      }
      if (minRating && Number(h.rating) < Number(minRating)) return false;
      return true;
    });
  }, [hotels, region, stayType, amenity, minRating]);

  const visibleHotels = showAll ? filtered : filtered.slice(0, 6);
  const hasMore = !showAll && filtered.length > 6;

  const handleHeart = (e, hotel) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      openLoginModal('login');
      return;
    }
    const next = toggleUserScopedWishlist(user.id, 'hotels', hotel.id);
    setWishlistState({ userId: user.id, ids: next });
    toast.success(next.includes(hotel.id) ? 'Saved stay to wishlist.' : 'Removed from wishlist.');
  };

  const handleStayTypeTile = (typeKey) => {
    updateParam('stayType', stayType === typeKey ? '' : typeKey);
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderAmenityIcon = (label) => {
    const low = label.toLowerCase();
    if (low.includes('wi-fi')) return <Wifi size={13} />;
    if (low.includes('breakfast')) return <Coffee size={13} />;
    if (low.includes('pool')) return <Waves size={13} />;
    return <Car size={13} />;
  };

  return (
    <div className="voy-catalog-page">
      <PageHero
        image={HERO_IMAGES.hotels}
        imageAlt="Luxury poolside pavilion overlooking tropical palms"
        breadcrumbLabel="Hotels"
        title="Hotels & stays"
        subtitle="From hillside cottages to island villas."
      />

      <div className="voy-catalog-container" ref={resultsRef}>
        {isDemoMode && !error && (
          <div className="voy-demo-banner" role="status">
            <span>Demo catalog mode — showing the 6 featured sample properties.</span>
          </div>
        )}

        <div className="voy-toolbar-row">
          <div className="voy-toolbar-left">
            <h2 className="voy-section-heading-inline">Featured stays</h2>
            <div className="voy-pill-group" role="group" aria-label="Filter stays by region">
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
              <label htmlFor="hotel-stay-type">Stay type</label>
              <select
                id="hotel-stay-type"
                className="voy-select-control"
                value={stayType}
                onChange={(e) => updateParam('stayType', e.target.value)}
              >
                <option value="">All stay types</option>
                <option value="Hotels">Hotels</option>
                <option value="Resorts">Resorts</option>
                <option value="Villas">Villas</option>
                <option value="Homestays">Homestays</option>
              </select>
            </div>

            <div className="voy-filter-field">
              <label htmlFor="hotel-amenity">Amenities</label>
              <select
                id="hotel-amenity"
                className="voy-select-control"
                value={amenity}
                onChange={(e) => updateParam('amenity', e.target.value)}
              >
                <option value="">Any amenity</option>
                <option value="Wi-Fi">Wi-Fi</option>
                <option value="Breakfast">Breakfast</option>
                <option value="Pool">Pool</option>
                <option value="Parking">Parking</option>
              </select>
            </div>

            <div className="voy-filter-field">
              <label htmlFor="hotel-rating">Minimum rating</label>
              <select
                id="hotel-rating"
                className="voy-select-control"
                value={minRating}
                onChange={(e) => updateParam('rating', e.target.value)}
              >
                <option value="">Any rating</option>
                <option value="4.8">4.8 ★ &amp; above</option>
                <option value="4.7">4.7 ★ &amp; above</option>
              </select>
            </div>

            {(region !== 'all' || stayType || amenity || minRating) && (
              <button
                type="button"
                className="voy-reset-link-btn"
                onClick={() => setSearchParams(new URLSearchParams())}
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {loading ? (
          <Loader message="Loading featured stays..." />
        ) : error ? (
          <div className="voy-state-box">
            <h3>Could not load stays</h3>
            <p>{error}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-teal" onClick={() => fetchHotels()}>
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
        ) : visibleHotels.length === 0 ? (
          <div className="voy-state-box">
            <h3>No stays match your filters</h3>
            <p>Reset your stay type, amenity, or rating filters to see all featured properties.</p>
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
              {visibleHotels.map((hotel) => {
                const isSaved = wishlist.includes(hotel.id);
                return (
                  <article key={hotel.id} className="voy-catalog-card">
                    <div className="voy-card-media">
                      <img
                        src={hotel.image}
                        alt={`${hotel.name} in ${hotel.location}`}
                        loading="lazy"
                        decoding="async"
                      />
                      <span className="voy-badge-top-left">
                        <Star size={12} fill="currentColor" />
                        <span>{hotel.rating.toFixed(1)}</span>
                      </span>
                      <button
                        type="button"
                        className={`voy-heart-btn ${isSaved ? 'is-saved' : ''}`}
                        aria-label={isSaved ? `Remove ${hotel.name} from wishlist` : `Save ${hotel.name} to wishlist`}
                        onClick={(e) => handleHeart(e, hotel)}
                      >
                        <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="voy-card-body">
                      <h3 className="voy-card-title">{hotel.name}</h3>
                      <p className="voy-card-sub">{hotel.location}</p>

                      <div className="voy-hotel-amenities">
                        {hotel.amenities.map((item, idx) => (
                          <span key={idx} className="voy-hotel-amenity-item">
                            {renderAmenityIcon(item)}
                            <span>{item}</span>
                          </span>
                        ))}
                      </div>

                      <div className="voy-card-divider-row">
                        <button
                          type="button"
                          className="voy-card-action-link"
                          onClick={(e) => {
                            lastTriggerRef.current = e.currentTarget;
                            setSelectedHotel(hotel);
                          }}
                        >
                          <span>View rooms</span>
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
                  <span>View all hotels</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </>
        )}

        <section className="voy-browse-tiles-section" aria-label="Browse by stay type">
          <h2>Browse by stay type</h2>
          <div className="voy-browse-tiles-grid">
            {STAY_TYPE_TILES.map((tile) => (
              <button
                key={tile.key}
                type="button"
                className="voy-browse-tile"
                onClick={() => handleStayTypeTile(tile.key)}
              >
                <img src={tile.image} alt={tile.label} loading="lazy" decoding="async" />
                <div className="voy-browse-tile-fade" aria-hidden="true" />
                <span>{tile.label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Room Detail Screen Modal (Dates & Guests live here, not on listing) */}
      {selectedHotel && (
        <div
          className="voy-detail-backdrop"
          onClick={() => {
            setSelectedHotel(null);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={selectedHotel.name}
        >
          <div className="voy-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-detail-close"
              aria-label="Close room details"
              onClick={() => {
                setSelectedHotel(null);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={18} />
            </button>
            <img
              src={selectedHotel.image}
              alt={selectedHotel.name}
              className="voy-detail-hero-img"
            />
            <span className="voy-detail-pill">{selectedHotel.stayType} · ★ {selectedHotel.rating}</span>
            <h2 className="voy-detail-title">{selectedHotel.name}</h2>
            <p className="voy-detail-loc">
              <MapPin size={15} /> {selectedHotel.location}
            </p>
            <p className="voy-detail-desc">{selectedHotel.description}</p>

            <div className="voy-room-booking-box">
              <div className="voy-room-inputs-grid">
                <div>
                  <label htmlFor="room-checkin">Check-in</label>
                  <input
                    id="room-checkin"
                    type="date"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="room-checkout">Check-out</label>
                  <input
                    id="room-checkout"
                    type="date"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="room-guests">Guests</label>
                  <select
                    id="room-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                  >
                    <option value={1}>1 Guest</option>
                    <option value={2}>2 Guests</option>
                    <option value={3}>3 Guests</option>
                    <option value={4}>4 Guests</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="voy-detail-footer">
              <div>
                <span className="voy-detail-price-label">Per night</span>
                <strong className="voy-detail-price">
                  ₹{Number(selectedHotel.pricePerNight).toLocaleString('en-IN')}
                </strong>
              </div>
              <button
                type="button"
                className="btn-teal"
                onClick={() => {
                  if (!isAuthenticated) {
                    setSelectedHotel(null);
                    openLoginModal('login');
                  } else {
                    toast.success(`Room inquiry ready for ${selectedHotel.name}.`);
                  }
                }}
              >
                Reserve room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Hotels;
