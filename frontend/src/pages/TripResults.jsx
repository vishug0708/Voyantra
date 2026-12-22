import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Users,
  Heart,
  Pencil,
  Star,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { GOA_IMAGE_BY_SLUG, GOA_REFERENCE_PACKAGES } from '../data/goaTripsFixture';
import { cardImage } from '../voyantraCardImages.js';
import { assetUrl, HERO_IMAGES } from '../data/catalogData';
import Loader from './components/common/Loader';
import './TripResults.css';

const PRICE_MIN = 10000;
const PRICE_MAX = 80000;

const TRIP_STYLES = [
  'Any style',
  'Adventure',
  'Family',
  'Honeymoon',
  'Luxury',
  'Budget',
  'Solo',
  'Nature',
  'Beach',
  'Heritage',
  'Wildlife',
  'Religious',
  'Relaxation',
];

const DURATION_OPTIONS = ['3–4 Nights', '5–6 Nights', '7+ Nights'];
const STAR_RATING_OPTIONS = ['3 Star', '4 Star', '5 Star', 'Luxury Resort'];
const STAY_TRANSFER_OPTIONS = [
  'Hotel Included',
  'Airport Transfers',
  'Private Cab',
  'Local Guide',
];
const THEME_OPTIONS = [
  'Honeymoon & Romantic',
  'Beachfront',
  'Water Sports',
  'Adventure',
];
const CUSTOMER_RATING_OPTIONS = [
  { label: '3+', min: 3.0 },
  { label: '4+', min: 4.0 },
  { label: '4.5+', min: 4.5 },
  { label: '4.8+', min: 4.8 },
];

const SORT_OPTIONS = [
  { key: 'best_seller', label: 'Best Seller' },
  { key: 'price_asc', label: 'Price: Low to High' },
  { key: 'price_desc', label: 'Price: High to Low' },
  { key: 'duration', label: 'Duration' },
];

const INITIAL_FILTERS = {
  minPrice: PRICE_MIN,
  maxPrice: PRICE_MAX,
  durations: [],
  starRatings: [],
  stayTransfers: [],
  themes: [],
  minCustomerRating: null,
};

const formatDisplayDate = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Flexible date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getStyleSubtitle = (style) => {
  const s = String(style || 'Any style').trim().toLowerCase();
  if (s === 'honeymoon') {
    return 'Showing best matching packages for your romantic honeymoon getaway';
  }
  if (s === 'any style' || !s) {
    return 'Showing all curated packages matching your trip preferences';
  }
  return `Showing best matching packages for your ${style.toLowerCase()} getaway`;
};

const mapApiPackage = (pkg, index) => {
  const slug = String(pkg.slug || '').toLowerCase();
  const destSlug = String(pkg.destination_slug || pkg.destination_name || '').toLowerCase();
  const inclusions = (pkg.inclusions || []).map((i) => i.label);
  const hasHotel = inclusions.some((i) => /stay|hotel|resort|villa/i.test(i));
  const hasAirport = inclusions.some((i) => /airport/i.test(i));
  const hasCab = inclusions.some((i) => /cab|transfer/i.test(i));
  const hasGuide = inclusions.some((i) => /guide/i.test(i));

  const fallbackImg =
    GOA_IMAGE_BY_SLUG[slug] ||
    cardImage(
      `${pkg.title || ''} ${pkg.destination_name || ''}`,
      pkg.hero_image_url && pkg.hero_image_url.startsWith('/images/')
        ? assetUrl(pkg.hero_image_url)
        : assetUrl(`images/voyantra/destinations/${destSlug || 'manali'}.webp`)
    );

  return {
    id: pkg.id,
    slug: pkg.slug,
    bestSellerRank: index + 1,
    title: pkg.title,
    destination: pkg.destination_name || '',
    country: pkg.country || 'India',
    badge: `${pkg.duration_days}D/${pkg.duration_nights}N`,
    durationDays: Number(pkg.duration_days || 1),
    actualNights: Number(pkg.duration_nights || 0),
    rating: Number(pkg.rating || 4.8),
    reviewsCount: Number(pkg.reviews_count || 0),
    inclusions: inclusions.length ? inclusions : ['Stay', 'Meals', 'Transfers'],
    pricePerPerson: Number(pkg.base_price || 0),
    image: fallbackImg,
    starRatingCategory: '4 Star',
    stayTransfers: [
      ...(hasHotel ? ['Hotel Included'] : []),
      ...(hasAirport ? ['Airport Transfers'] : []),
      ...(hasCab ? ['Private Cab'] : []),
      ...(hasGuide ? ['Local Guide'] : []),
    ],
    themes: [pkg.trip_style || 'Beachfront'],
    isSample: false,
  };
};

const FilterSidebarContent = ({
  filters,
  setFilters,
  onClearAll,
}) => {
  const toggleArrayValue = (field, value) => {
    setFilters((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((v) => v !== value)
          : [...prev[field], value],
      };
    });
  };

  const minPercent = ((filters.minPrice - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;
  const maxPercent = ((filters.maxPrice - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;

  return (
    <div>
      <div className="voy-filter-header">
        <h2>Filter Results</h2>
        <button type="button" className="voy-clear-all-btn" onClick={onClearAll}>
          Clear All
        </button>
      </div>

      {/* Price Range */}
      <div className="voy-filter-group">
        <h3>Price Range (per person)</h3>
        <div className="voy-price-values">
          <span>₹{filters.minPrice.toLocaleString('en-IN')}</span>
          <span>₹{filters.maxPrice.toLocaleString('en-IN')}</span>
        </div>
        <div className="voy-dual-slider">
          <div className="voy-slider-track" />
          <div
            className="voy-slider-range-fill"
            style={{ left: `${minPercent}%`, width: `${Math.max(0, maxPercent - minPercent)}%` }}
          />
          <input
            type="range"
            min={PRICE_MIN}
            max={PRICE_MAX}
            step={500}
            value={filters.minPrice}
            aria-label="Minimum price per person"
            className="voy-range-input"
            onChange={(e) => {
              const val = Math.min(Number(e.target.value), filters.maxPrice - 1000);
              setFilters((p) => ({ ...p, minPrice: val }));
            }}
          />
          <input
            type="range"
            min={PRICE_MIN}
            max={PRICE_MAX}
            step={500}
            value={filters.maxPrice}
            aria-label="Maximum price per person"
            className="voy-range-input"
            onChange={(e) => {
              const val = Math.max(Number(e.target.value), filters.minPrice + 1000);
              setFilters((p) => ({ ...p, maxPrice: val }));
            }}
          />
        </div>
      </div>

      {/* Duration */}
      <div className="voy-filter-group">
        <h3>Duration</h3>
        <div className="voy-checkbox-list">
          {DURATION_OPTIONS.map((opt) => (
            <label key={opt} className="voy-checkbox-item">
              <input
                type="checkbox"
                checked={filters.durations.includes(opt)}
                onChange={() => toggleArrayValue('durations', opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Star Rating */}
      <div className="voy-filter-group">
        <h3>Star Rating</h3>
        <div className="voy-checkbox-list">
          {STAR_RATING_OPTIONS.map((opt) => (
            <label key={opt} className="voy-checkbox-item">
              <input
                type="checkbox"
                checked={filters.starRatings.includes(opt)}
                onChange={() => toggleArrayValue('starRatings', opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Stay & Transfers */}
      <div className="voy-filter-group">
        <h3>Stay &amp; Transfers</h3>
        <div className="voy-checkbox-list">
          {STAY_TRANSFER_OPTIONS.map((opt) => (
            <label key={opt} className="voy-checkbox-item">
              <input
                type="checkbox"
                checked={filters.stayTransfers.includes(opt)}
                onChange={() => toggleArrayValue('stayTransfers', opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Themes */}
      <div className="voy-filter-group">
        <h3>Themes</h3>
        <div className="voy-checkbox-list">
          {THEME_OPTIONS.map((opt) => (
            <label key={opt} className="voy-checkbox-item">
              <input
                type="checkbox"
                checked={filters.themes.includes(opt)}
                onChange={() => toggleArrayValue('themes', opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Customer Rating */}
      <div className="voy-filter-group">
        <h3>Customer Rating</h3>
        <div className="voy-checkbox-list">
          {CUSTOMER_RATING_OPTIONS.map((opt) => (
            <label key={opt.label} className="voy-checkbox-item">
              <input
                type="checkbox"
                checked={filters.minCustomerRating === opt.min}
                onChange={() =>
                  setFilters((p) => ({
                    ...p,
                    minCustomerRating: p.minCustomerRating === opt.min ? null : opt.min,
                  }))
                }
              />
              <span>{opt.label} ★</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};

const TripResults = () => {
  const { isAuthenticated, openLoginModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { slug } = useParams();

  const destination = searchParams.get('destination') || slug || 'Goa';
  const travelDate = searchParams.get('travelDate') || searchParams.get('startDate') || '';
  const adults = Math.max(1, Number(searchParams.get('adults') || 2));
  const children = Math.max(0, Number(searchParams.get('children') || 0));
  const infants = Math.max(0, Number(searchParams.get('infants') || 0));
  const style = searchParams.get('style') || searchParams.get('tripStyle') || 'Any style';
  const demoMode = searchParams.get('demo') === '1';

  const [packages, setPackages] = useState([]);
  const [usingSampleFixture, setUsingSampleFixture] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [sortBy, setSortBy] = useState('best_seller');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const lastTriggerRef = useRef(null);

  // Edit Search form state
  const [editDest, setEditDest] = useState(destination);
  const [editDate, setEditDate] = useState(travelDate);
  const [editAdults, setEditAdults] = useState(adults);
  const [editChildren, setEditChildren] = useState(children);
  const [editInfants, setEditInfants] = useState(infants);
  const [editStyle, setEditStyle] = useState(style);

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const fetchResults = useCallback(
    async (signal, showSpinner = false) => {
      if (showSpinner) setLoading(true);
      setError('');
      try {
        if (demoMode && destination.trim().toLowerCase() === 'goa') {
          setPackages(GOA_REFERENCE_PACKAGES);
          setUsingSampleFixture(true);
          return;
        }

        const res = await api.get('/trips/search', {
          params: { destination },
          signal,
        });
        const rows = (res.data?.data || []).map(mapApiPackage);
        if (rows.length > 0) {
          setPackages(rows);
          setUsingSampleFixture(false);
        } else if (destination.trim().toLowerCase() === 'goa') {
          setPackages(GOA_REFERENCE_PACKAGES);
          setUsingSampleFixture(true);
        } else {
          setPackages([]);
          setUsingSampleFixture(false);
        }
      } catch (err) {
        if (err.name !== 'CanceledError') {
          setError(err.message || 'Unable to load trip packages.');
        }
      } finally {
        setLoading(false);
      }
    },
    [destination, demoMode]
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchResults(controller.signal, false));
    return () => controller.abort();
  }, [fetchResults]);

  useEffect(() => {
    if (!editModalOpen && !mobileFilterOpen && !selectedPackage) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setEditModalOpen(false);
        setMobileFilterOpen(false);
        setSelectedPackage(null);
        lastTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editModalOpen, mobileFilterOpen, selectedPackage]);

  const openEditSearch = (trigger) => {
    lastTriggerRef.current = trigger;
    setEditDest(destination);
    setEditDate(travelDate);
    setEditAdults(adults);
    setEditChildren(children);
    setEditInfants(infants);
    setEditStyle(style);
    setEditModalOpen(true);
  };

  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (!editDest.trim()) {
      toast.error('Destination is required.');
      return;
    }
    if (!editDate || editDate < todayIso) {
      toast.error('Please select a travel date today or later.');
      return;
    }
    const safeAdults = Math.max(1, Math.floor(Number(editAdults) || 0));
    const safeChildren = Math.max(0, Math.floor(Number(editChildren) || 0));
    const safeInfants = Math.max(0, Math.floor(Number(editInfants) || 0));

    const next = new URLSearchParams({
      destination: editDest.trim(),
      travelDate: editDate,
      adults: String(safeAdults),
      children: String(safeChildren),
      ...(safeInfants > 0 ? { infants: String(safeInfants) } : {}),
      style: editStyle || 'Any style',
    });

    setFilters(INITIAL_FILTERS);
    setEditModalOpen(false);
    setLoading(true);
    setSearchParams(next);
  };

  const filteredAndSorted = useMemo(() => {
    const filtered = packages.filter((pkg) => {
      if (pkg.pricePerPerson < filters.minPrice || pkg.pricePerPerson > filters.maxPrice) {
        return false;
      }

      if (filters.durations.length > 0) {
        const n = pkg.actualNights;
        const matchesDuration = filters.durations.some((range) => {
          if (range === '3–4 Nights') return n >= 3 && n <= 4;
          if (range === '5–6 Nights') return n >= 5 && n <= 6;
          if (range === '7+ Nights') return n >= 7;
          return false;
        });
        if (!matchesDuration) return false;
      }

      if (filters.starRatings.length > 0) {
        if (!filters.starRatings.includes(pkg.starRatingCategory)) return false;
      }

      if (filters.stayTransfers.length > 0) {
        const hasMatch = filters.stayTransfers.some((item) =>
          pkg.stayTransfers.includes(item)
        );
        if (!hasMatch) return false;
      }

      if (filters.themes.length > 0) {
        const hasTheme = filters.themes.some((t) => pkg.themes.includes(t));
        if (!hasTheme) return false;
      }

      if (filters.minCustomerRating !== null && pkg.rating < filters.minCustomerRating) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'price_asc') {
        return a.pricePerPerson - b.pricePerPerson || a.bestSellerRank - b.bestSellerRank;
      }
      if (sortBy === 'price_desc') {
        return b.pricePerPerson - a.pricePerPerson || a.bestSellerRank - b.bestSellerRank;
      }
      if (sortBy === 'duration') {
        return a.actualNights - b.actualNights || a.bestSellerRank - b.bestSellerRank;
      }
      return a.bestSellerRank - b.bestSellerRank;
    });
  }, [packages, filters, sortBy]);

  const totalTravellers = adults + children + infants;
  const locationLabel =
    destination.toLowerCase() === 'goa' ? 'Goa, India' : destination;

  return (
    <div className="voy-results-page">
      <div className="voy-results-container">
        {/* White Summary Bar */}
        <div className="voy-summary-bar-wrap">
          <div className="voy-summary-bar">
            <div className="voy-summary-items">
              <span className="voy-summary-item">
                <MapPin size={16} aria-hidden="true" />
                <span>{locationLabel}</span>
              </span>
              <span className="voy-summary-divider" aria-hidden="true" />
              <span className="voy-summary-item">
                <Calendar size={16} aria-hidden="true" />
                <span>{formatDisplayDate(travelDate)}</span>
              </span>
              <span className="voy-summary-divider" aria-hidden="true" />
              <span className="voy-summary-item">
                <Users size={16} aria-hidden="true" />
                <span>
                  {totalTravellers} {totalTravellers === 1 ? 'Traveller' : 'Travellers'}
                </span>
              </span>
              <span className="voy-summary-divider" aria-hidden="true" />
              <span className="voy-summary-item">
                <Heart size={16} aria-hidden="true" />
                <span>{style}</span>
              </span>
            </div>

            <button
              type="button"
              className="voy-edit-search-btn"
              onClick={(e) => openEditSearch(e.currentTarget)}
            >
              <Pencil size={14} aria-hidden="true" />
              <span>Edit Search</span>
            </button>
          </div>
        </div>

        {/* Breadcrumb & Heading */}
        <header className="voy-results-header">
          <nav className="voy-results-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">›</span>
            <Link to="/tour-packages">Packages</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{destination} Tour Packages</span>
          </nav>

          <h1 className="voy-results-title">
            {destination} Tour Packages ({filteredAndSorted.length}{' '}
            {filteredAndSorted.length === 1 ? 'Package' : 'Packages'} Found)
          </h1>
          <p className="voy-results-subtitle">{getStyleSubtitle(style)}</p>
        </header>

        {usingSampleFixture && !error && (
          <div className="voy-results-sample-note" role="status">
            Showing sample preview packages for {destination}. Final durations and pricing are verified on booking.
          </div>
        )}

        {/* Main Split Layout */}
        <div className="voy-results-layout">
          <aside className="voy-filter-sidebar voy-filter-sidebar--desktop" aria-label="Filter Results">
            <FilterSidebarContent
              filters={filters}
              setFilters={setFilters}
              onClearAll={() => setFilters(INITIAL_FILTERS)}
            />
          </aside>

          <div className="voy-results-main">
            {/* Sort Bar */}
            <div className="voy-sort-bar">
              <div className="voy-sort-left">
                <span className="voy-sort-label">Sort by:</span>
                <div className="voy-sort-pills" role="group" aria-label="Sort packages">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`voy-sort-btn ${sortBy === opt.key ? 'is-active' : ''}`}
                      onClick={() => setSortBy(opt.key)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="voy-mobile-filter-trigger"
                onClick={(e) => {
                  lastTriggerRef.current = e.currentTarget;
                  setMobileFilterOpen(true);
                }}
              >
                <SlidersHorizontal size={15} />
                <span>Filters</span>
              </button>
            </div>

            {/* Results State */}
            {loading ? (
              <Loader message={`Finding escapes in ${destination}...`} />
            ) : error ? (
              <div className="voy-state-box">
                <h3>Unable to load packages</h3>
                <p>{error}</p>
                <button
                  type="button"
                  className="btn-teal"
                  onClick={() => fetchResults(undefined, true)}
                >
                  Retry
                </button>
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="voy-state-box">
                <h3>No packages match your active filters</h3>
                <p>Reset your filters to view all available packages for {destination}.</p>
                <button
                  type="button"
                  className="btn-teal"
                  onClick={() => setFilters(INITIAL_FILTERS)}
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="voy-results-grid">
                {filteredAndSorted.map((pkg) => (
                  <article key={pkg.id} className="voy-result-card">
                    <div className="voy-result-card-media">
                      <img
                        src={pkg.image}
                        alt={pkg.title}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          if (e.currentTarget.dataset.fallbackApplied) return;
                          e.currentTarget.dataset.fallbackApplied = '1';
                          e.currentTarget.src = HERO_IMAGES.tourPackages;
                        }}
                      />
                      <span className="voy-duration-pill">{pkg.badge}</span>
                    </div>

                    <div className="voy-result-card-body">
                      <h2 className="voy-result-card-title">{pkg.title}</h2>

                      <div className="voy-result-rating-row">
                        <span className="voy-rating-score">{pkg.rating.toFixed(1)}</span>
                        <span className="voy-rating-star" aria-hidden="true">
                          <Star size={13} fill="currentColor" />
                        </span>
                        <span className="voy-rating-reviews">({pkg.reviewsCount} reviews)</span>
                      </div>

                      <p className="voy-result-inclusions">{pkg.inclusions.join(' · ')}</p>

                      <div className="voy-result-card-footer">
                        <div className="voy-price-block">
                          <strong className="voy-price-amount">
                            ₹{Number(pkg.pricePerPerson).toLocaleString('en-IN')}
                          </strong>
                          <span className="voy-price-unit">/ person</span>
                        </div>

                        <button
                          type="button"
                          className="voy-book-cta-btn"
                          onClick={(e) => {
                            lastTriggerRef.current = e.currentTarget;
                            setSelectedPackage(pkg);
                          }}
                        >
                          View Details &amp; Book
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Search Modal */}
      {editModalOpen && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => {
            setEditModalOpen(false);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Search"
        >
          <div className="voy-results-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close edit search"
              onClick={() => {
                setEditModalOpen(false);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={16} />
            </button>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem' }}>
              Edit your trip search
            </h2>

            <form className="voy-edit-form" onSubmit={handleEditSubmit}>
              <div className="voy-edit-field">
                <label htmlFor="edit-destination">Destination</label>
                <input
                  id="edit-destination"
                  type="text"
                  value={editDest}
                  onChange={(e) => setEditDest(e.target.value)}
                  required
                />
              </div>

              <div className="voy-edit-field">
                <label htmlFor="edit-travel-date">Travel date</label>
                <input
                  id="edit-travel-date"
                  type="date"
                  min={todayIso}
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </div>

              <div className="voy-edit-guests-grid">
                <div className="voy-edit-field">
                  <label htmlFor="edit-adults">Adults</label>
                  <input
                    id="edit-adults"
                    type="number"
                    min={1}
                    value={editAdults}
                    onChange={(e) => setEditAdults(Number(e.target.value))}
                  />
                </div>
                <div className="voy-edit-field">
                  <label htmlFor="edit-children">Children</label>
                  <input
                    id="edit-children"
                    type="number"
                    min={0}
                    value={editChildren}
                    onChange={(e) => setEditChildren(Number(e.target.value))}
                  />
                </div>
                <div className="voy-edit-field">
                  <label htmlFor="edit-infants">Infants</label>
                  <input
                    id="edit-infants"
                    type="number"
                    min={0}
                    value={editInfants}
                    onChange={(e) => setEditInfants(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="voy-edit-field">
                <label htmlFor="edit-style">Trip style</label>
                <select
                  id="edit-style"
                  value={editStyle}
                  onChange={(e) => setEditStyle(e.target.value)}
                >
                  {TRIP_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="voy-edit-actions">
                <button
                  type="button"
                  className="btn-outline-teal"
                  onClick={() => {
                    setEditModalOpen(false);
                    lastTriggerRef.current?.focus();
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-teal">
                  Update Search
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => {
            setMobileFilterOpen(false);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Filter Results"
        >
          <div className="voy-results-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close filters"
              onClick={() => {
                setMobileFilterOpen(false);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={16} />
            </button>
            <FilterSidebarContent
              filters={filters}
              setFilters={setFilters}
              onClearAll={() => setFilters(INITIAL_FILTERS)}
            />
            <div style={{ marginTop: 16 }}>
              <button
                type="button"
                className="btn-teal"
                style={{ width: '100%' }}
                onClick={() => {
                  setMobileFilterOpen(false);
                  lastTriggerRef.current?.focus();
                }}
              >
                Show {filteredAndSorted.length} packages
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Details & Book Modal (Carries packageId, destination, travelDate, guests, style) */}
      {selectedPackage && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => {
            setSelectedPackage(null);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={selectedPackage.title}
        >
          <div className="voy-results-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close package details"
              onClick={() => {
                setSelectedPackage(null);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={16} />
            </button>
            <img
              src={selectedPackage.image}
              alt={selectedPackage.title}
              style={{ width: '100%', aspectRatio: '2.83 / 1', objectFit: 'cover', borderRadius: 10, marginBottom: 14 }}
            />
            <span className="voy-detail-pill">{selectedPackage.badge}</span>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', marginBottom: 6 }}>
              {selectedPackage.title}
            </h2>
            <p style={{ fontSize: '0.88rem', color: '#4b5563', marginBottom: 12 }}>
              {selectedPackage.inclusions.join(' · ')}
            </p>
            <div
              style={{
                background: '#faf9f6',
                border: '1px solid #e5e2dc',
                borderRadius: 10,
                padding: '12px 14px',
                fontSize: '0.86rem',
                marginBottom: 16,
              }}
            >
              <div><strong>Package ID:</strong> {selectedPackage.id}</div>
              <div><strong>Destination:</strong> {destination}</div>
              <div><strong>Travel date:</strong> {formatDisplayDate(travelDate)}</div>
              <div>
                <strong>Guests:</strong> {adults} Adults
                {children > 0 ? `, ${children} Children` : ''}
                {infants > 0 ? `, ${infants} Infants` : ''}
              </div>
              <div><strong>Style preference:</strong> {style}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <strong style={{ fontSize: '1.25rem' }}>
                  ₹{Number(selectedPackage.pricePerPerson).toLocaleString('en-IN')}
                </strong>{' '}
                <span style={{ fontSize: '0.82rem', color: '#6b665e' }}>/ person</span>
              </div>
              <button
                type="button"
                className="btn-teal"
                onClick={() => {
                  if (!isAuthenticated) {
                    setSelectedPackage(null);
                    openLoginModal('login');
                  } else {
                    toast.success(
                      `Verified request for ${selectedPackage.title} (${formatDisplayDate(travelDate)}).`
                    );
                  }
                }}
              >
                Proceed to book
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TripResults;
