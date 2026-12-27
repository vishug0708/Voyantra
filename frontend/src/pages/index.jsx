import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  MapPin,
  Globe,
  Map as MapIcon,
  Loader2,
  X,
  ChevronDown,
  Calendar as CalendarIcon,
  Users,
  Compass,
  Heart,
  BedDouble,
  Utensils,
  Car,
  ArrowUpRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  Lock,
  Headset,
  Plus,
  Minus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { images, localImage, heroStyle } from '../assets/voyantraImages.js';
import './index.css';

const TRIP_STYLES = [
  'Any style',
  'Adventure',
  'Family',
  'Family & Leisure',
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

const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Beaches', slug: 'beaches', icon_key: 'beaches', bg_color: '#FCEEE6' },
  { id: 2, name: 'Mountains', slug: 'mountains', icon_key: 'mountains', bg_color: '#E7F3EA' },
  { id: 3, name: 'Heritage', slug: 'heritage', icon_key: 'heritage', bg_color: '#F8F2E4' },
  { id: 4, name: 'Honeymoon', slug: 'honeymoon', icon_key: 'honeymoon', bg_color: '#FCEAF0' },
  { id: 5, name: 'Wildlife', slug: 'wildlife', icon_key: 'wildlife', bg_color: '#E8F4EB' },
  { id: 6, name: 'Adventure', slug: 'adventure', icon_key: 'adventure', bg_color: '#E8F1FA' },
];

const DEFAULT_TRENDING = [
  {
    id: 1,
    title: 'Ladakh by road',
    slug: 'ladakh-by-road',
    duration_label: '6 Days / 5 Nights',
    region: 'india',
    inclusions: [
      { inclusion_type: 'stay', label: 'Stay' },
      { inclusion_type: 'meals', label: 'Meals' },
      { inclusion_type: 'transfers', label: 'Transfers' },
    ],
  },
  {
    id: 2,
    title: 'Bali in bloom',
    slug: 'bali-in-bloom',
    duration_label: '5 Days / 4 Nights',
    region: 'international',
    inclusions: [
      { inclusion_type: 'stay', label: 'Stay' },
      { inclusion_type: 'meals', label: 'Meals' },
      { inclusion_type: 'transfers', label: 'Transfers' },
    ],
  },
  {
    id: 3,
    title: 'Jaipur weekend',
    slug: 'jaipur-weekend',
    duration_label: '3 Days / 2 Nights',
    region: 'india',
    inclusions: [
      { inclusion_type: 'stay', label: 'Stay' },
      { inclusion_type: 'meals', label: 'Meals' },
      { inclusion_type: 'transfers', label: 'Transfers' },
    ],
  },
];

const DEFAULT_DESTINATIONS = [
  { id: 1, name: 'Kashmir', slug: 'kashmir' },
  { id: 2, name: 'Goa', slug: 'goa' },
  { id: 3, name: 'Dubai', slug: 'dubai' },
  { id: 4, name: 'Switzerland', slug: 'switzerland' },
  { id: 5, name: 'Maldives', slug: 'maldives' },
];

const EXTRA_DESTINATION_SUGGESTIONS = [
  { id: 'sug-thailand', name: 'Thailand', country: 'Thailand' },
  { id: 'sug-singapore', name: 'Singapore', country: 'Singapore' },
  { id: 'sug-qatar', name: 'Doha', country: 'Qatar' },
  { id: 'sug-dubai', name: 'Dubai', country: 'UAE' },
  { id: 'sug-abu-dhabi', name: 'Abu Dhabi', country: 'UAE' },
  { id: 'sug-fujairah', name: 'Fujairah', country: 'UAE' },
  { id: 'sug-goa', name: 'Goa', country: 'India' },
  { id: 'sug-bali', name: 'Bali', country: 'Indonesia' },
  { id: 'sug-vietnam', name: 'Vietnam', country: 'Vietnam' },
];

const toIsoDate = (date) => {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const HomePage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();

  const [homeData, setHomeData] = useState(null);
  const [trendingPackages, setTrendingPackages] = useState(DEFAULT_TRENDING);
  const [trendingRegion, setTrendingRegion] = useState('all');
  const [loadingTrending, setLoadingTrending] = useState(false);

  // Search Card States
  const [destinationInput, setDestinationInput] = useState('');
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [showDestDropdown, setShowDestDropdown] = useState(false);

  const [travelDate, setTravelDate] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [showTravellerPicker, setShowTravellerPicker] = useState(false);

  const [tripStyle, setTripStyle] = useState('Any style');

  const destRef = useRef(null);
  const dateRef = useRef(null);
  const travellerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/home', { signal: controller.signal })
      .then((res) => {
        const data = res.data?.data;
        if (data) {
          setHomeData(data);
          if (data.trendingPackages?.length) {
            setTrendingPackages(data.trendingPackages);
          }
        }
      })
      .catch(() => {
        // Keep clean UI if backend is offline during static preview
      });

    return () => controller.abort();
  }, [isAuthenticated]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoadingSuggestions(true);
      api
        .get('/destinations/suggestions', {
          params: { q: destinationInput.trim() },
          signal: controller.signal,
        })
        .then((res) => {
          const apiList = res.data?.data || [];
          if (apiList.length > 0 || destinationInput.trim()) {
            setSuggestions(apiList.slice(0, 10));
          } else {
            setSuggestions(EXTRA_DESTINATION_SUGGESTIONS.slice(0, 10));
          }
          setActiveSuggestionIdx(-1);
        })
        .catch((err) => {
          if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
          const q = destinationInput.trim().toLowerCase();
          setSuggestions(
            EXTRA_DESTINATION_SUGGESTIONS.filter(
              (item) =>
                !q ||
                item.name.toLowerCase().includes(q) ||
                item.country.toLowerCase().includes(q)
            ).slice(0, 10)
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingSuggestions(false);
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [destinationInput]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (destRef.current && !destRef.current.contains(e.target)) setShowDestDropdown(false);
      if (dateRef.current && !dateRef.current.contains(e.target)) setShowDatePicker(false);
      if (travellerRef.current && !travellerRef.current.contains(e.target)) {
        setShowTravellerPicker(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleRegionFilter = async (region) => {
    setTrendingRegion(region);
    setLoadingTrending(true);
    try {
      const res = await api.get('/home/trending', { params: { region } });
      setTrendingPackages(res.data?.data || []);
    } catch {
      toast.error('Unable to filter trending escapes right now.');
    } finally {
      setLoadingTrending(false);
    }
  };

  const handleWishlistToggle = async (packageId) => {
    if (!isAuthenticated) {
      openLoginModal('login');
      return;
    }
    try {
      const res = await api.post(`/wishlist/${packageId}/toggle`);
      const isWishlisted = res.data?.data?.isWishlisted;
      setTrendingPackages((prev) =>
        prev.map((pkg) => (pkg.id === packageId ? { ...pkg, isWishlisted } : pkg))
      );
      toast.success(isWishlisted ? 'Saved to your wishlist.' : 'Removed from wishlist.');
    } catch (err) {
      toast.error(err.message || 'Could not update wishlist.');
    }
  };

  // Date Range Calendar Helpers
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayIdx; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(new Date(year, month, day));
    }
    return cells;
  }, [calendarMonth]);

  const handleDayClick = (day) => {
    if (day < today) return;
    setTravelDate(day);
  };

  const dateSummaryText = useMemo(() => {
    if (!travelDate) return '';
    return travelDate.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [travelDate]);

  const travellerSummary = useMemo(() => {
    const parts = [`${adults} Adult${adults > 1 ? 's' : ''}`];
    if (children > 0) parts.push(`${children} Child${children > 1 ? 'ren' : ''}`);
    if (infants > 0) parts.push(`${infants} Infant${infants > 1 ? 's' : ''}`);
    return parts.join(', ');
  }, [adults, children, infants]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const destValue = selectedDestination?.name || destinationInput.trim();
    if (!destValue) {
      toast.error('Please select or enter a destination.');
      return;
    }
    if (!travelDate || travelDate < today) {
      toast.error('Please select a travel date today or later.');
      return;
    }
    const safeAdults = Math.max(1, Math.floor(Number(adults) || 0));
    const safeChildren = Math.max(0, Math.floor(Number(children) || 0));
    const safeInfants = Math.max(0, Math.floor(Number(infants) || 0));
    if (safeAdults < 1) {
      toast.error('At least 1 adult traveller is required.');
      return;
    }

    const params = new URLSearchParams({
      destination: destValue,
      ...(selectedDestination?.locationId || selectedDestination?.id
        ? { locationId: String(selectedDestination.locationId || selectedDestination.id) }
        : {}),
      ...(selectedDestination?.country ? { country: selectedDestination.country } : {}),
      ...(selectedDestination?.countryCode ? { countryCode: selectedDestination.countryCode } : {}),
      ...(selectedDestination?.locationType ? { locationType: selectedDestination.locationType } : {}),
      travelDate: toIsoDate(travelDate),
      adults: String(safeAdults),
      children: String(safeChildren),
      ...(safeInfants > 0 ? { infants: String(safeInfants) } : {}),
      style: tripStyle || 'Any style',
    });

    navigate(`/trip-results?${params.toString()}`);
  };

  const categories = homeData?.categories?.length ? homeData.categories : DEFAULT_CATEGORIES;
  const featuredDestinations = homeData?.featuredDestinations?.length
    ? homeData.featuredDestinations
    : DEFAULT_DESTINATIONS;
  const activeOffer = homeData?.activeOffer || null;

  const primaryDest = featuredDestinations[0];
  const secondaryDests = featuredDestinations.slice(1, 5);

  const renderInclusionIcon = (type) => {
    if (type === 'stay') return <BedDouble size={15} />;
    if (type === 'meals') return <Utensils size={15} />;
    if (type === 'transfers') return <Car size={15} />;
    return <Compass size={15} />;
  };

  return (
    <div className="voyantra-home">
      {/* HERO SECTION */}
      <section className="hero-section" style={heroStyle} data-voy-hero="">
        <div className="voy-top-shade" aria-hidden="true" />
        <div className="voyantra-container hero-content-grid voy-hero-content">
          <div className="hero-left">
            <h1 className="hero-headline">
              {homeData?.hero?.headlineLine1 || 'Your Journey,'}
              <br />
              <em>{homeData?.hero?.headlineLine2 || 'Your Way.'}</em>
            </h1>
            <p className="hero-subtitle">
              {homeData?.hero?.subtitle || 'Discover India and beyond.'}
            </p>
          </div>

          {/* PLAN YOUR ESCAPE SEARCH CARD */}
          <div className="escape-search-card">
            <div className="escape-card-header">
              <h2>Plan your escape</h2>
              <svg
                width="92"
                height="8"
                viewBox="0 0 92 8"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M2 5.5C28 1.5 64 1.5 90 5.5"
                  stroke="#D58A12"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <form className="escape-form" onSubmit={handleSearchSubmit}>
              {/* Destination */}
              <div className="escape-field-group" ref={destRef}>
                <label htmlFor="escape-destination">Destination</label>
                <div className="escape-input-box">
                  <MapPin size={17} className="escape-field-icon" />
                  <input
                    id="escape-destination"
                    type="text"
                    placeholder="Where to?"
                    value={destinationInput}
                    onFocus={() => setShowDestDropdown(true)}
                    onChange={(e) => {
                      setDestinationInput(e.target.value);
                      setSelectedDestination(null);
                      setShowDestDropdown(true);
                    }}
                    onKeyDown={(e) => {
                      if (!showDestDropdown || suggestions.length === 0) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveSuggestionIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
                      } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                        e.preventDefault();
                        const chosen = suggestions[activeSuggestionIdx];
                        if (chosen) {
                          setSelectedDestination(chosen);
                          setDestinationInput(chosen.name);
                          setShowDestDropdown(false);
                        }
                      } else if (e.key === 'Escape') {
                        setShowDestDropdown(false);
                      }
                    }}
                    autoComplete="off"
                  />
                  {loadingSuggestions ? (
                    <Loader2 size={15} className="escape-chevron" style={{ animation: 'spin 1s linear infinite' }} />
                  ) : destinationInput ? (
                    <button
                      type="button"
                      aria-label="Clear destination"
                      onClick={() => {
                        setDestinationInput('');
                        setSelectedDestination(null);
                        setShowDestDropdown(true);
                      }}
                      style={{ background: 'transparent', border: 'none', padding: 2, cursor: 'pointer', display: 'inline-flex', color: '#606060' }}
                    >
                      <X size={15} />
                    </button>
                  ) : (
                    <ChevronDown size={16} className="escape-chevron" />
                  )}
                </div>

                {showDestDropdown && suggestions.length > 0 && (
                  <ul className="escape-dropdown-list" role="listbox">
                    {suggestions.map((dest, idx) => {
                      const LocIcon =
                        dest.locationType === 'country'
                          ? Globe
                          : dest.locationType === 'state'
                          ? MapIcon
                          : MapPin;
                      const subLine =
                        dest.locationType === 'country'
                          ? dest.country
                          : [dest.state, dest.country].filter(Boolean).join(', ');
                      return (
                        <li key={dest.locationId || dest.id || `${dest.name}-${idx}`}>
                          <button
                            type="button"
                            className="escape-dropdown-item"
                            style={
                              idx === activeSuggestionIdx
                                ? { backgroundColor: '#eaf7f4' }
                                : undefined
                            }
                            onClick={() => {
                              setSelectedDestination(dest);
                              setDestinationInput(dest.name);
                              setShowDestDropdown(false);
                            }}
                          >
                            <LocIcon size={15} />
                            <div>
                              <strong>{dest.name}</strong>
                              <span>{subLine}</span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Travel date */}
              <div className="escape-field-group" ref={dateRef}>
                <label>Travel date</label>
                <button
                  type="button"
                  className="escape-input-box escape-trigger-btn"
                  onClick={() => setShowDatePicker((prev) => !prev)}
                >
                  <CalendarIcon size={17} className="escape-field-icon" />
                  <span className={dateSummaryText ? 'escape-val-active' : 'escape-val-placeholder'}>
                    {dateSummaryText || 'Select date'}
                  </span>
                </button>

                {showDatePicker && (
                  <div className="escape-popover escape-calendar-popover">
                    <div className="calendar-nav-header">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                          )
                        }
                        aria-label="Previous month"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <strong>
                        {calendarMonth.toLocaleDateString('en-IN', {
                          month: 'long',
                          year: 'numeric',
                        })}
                      </strong>
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                          )
                        }
                        aria-label="Next month"
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>

                    <div className="calendar-weekdays">
                      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </div>

                    <div className="calendar-grid">
                      {calendarDays.map((day, idx) => {
                        if (!day) return <span key={`empty-${idx}`} />;
                        const isPast = day < today;
                        const isSelected = travelDate && day.getTime() === travelDate.getTime();

                        return (
                          <button
                            key={day.toISOString()}
                            type="button"
                            disabled={isPast}
                            onClick={() => handleDayClick(day)}
                            className={`calendar-day-btn ${isPast ? 'is-past' : ''} ${
                              isSelected ? 'is-selected' : ''
                            }`}
                          >
                            {day.getDate()}
                          </button>
                        );
                      })}
                    </div>

                    <div className="calendar-footer">
                      <span className="calendar-duration-info">
                        {dateSummaryText || 'Pick travel date'}
                      </span>
                      <div className="calendar-footer-actions">
                        <button
                          type="button"
                          className="calendar-clear-btn"
                          onClick={() => setTravelDate(null)}
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          className="calendar-apply-btn"
                          onClick={() => setShowDatePicker(false)}
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Travellers & Trip Style side by side */}
              <div className="escape-row-two">
                <div className="escape-field-group" ref={travellerRef}>
                  <label>Travellers</label>
                  <button
                    type="button"
                    className="escape-input-box escape-trigger-btn"
                    onClick={() => setShowTravellerPicker((prev) => !prev)}
                  >
                    <Users size={16} className="escape-field-icon" />
                    <span className="escape-val-active escape-truncate">{travellerSummary}</span>
                  </button>

                  {showTravellerPicker && (
                    <div className="escape-popover escape-traveller-popover">
                      {[
                        { label: 'Adults', sub: '12+ yrs', val: adults, set: setAdults, min: 1 },
                        { label: 'Children', sub: '2–11 yrs', val: children, set: setChildren, min: 0 },
                        { label: 'Infants', sub: 'Under 2', val: infants, set: setInfants, min: 0 },
                      ].map((row) => (
                        <div className="traveller-counter-row" key={row.label}>
                          <div>
                            <strong>{row.label}</strong>
                            <span>{row.sub}</span>
                          </div>
                          <div className="counter-controls">
                            <button
                              type="button"
                              onClick={() => row.set(Math.max(row.min, row.val - 1))}
                              disabled={row.val <= row.min}
                              aria-label={`Decrease ${row.label}`}
                            >
                              <Minus size={14} />
                            </button>
                            <span>{row.val}</span>
                            <button
                              type="button"
                              onClick={() => row.set(row.val + 1)}
                              aria-label={`Increase ${row.label}`}
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="escape-field-group">
                  <label htmlFor="escape-trip-style">Trip style</label>
                  <div className="escape-input-box">
                    <Compass size={16} className="escape-field-icon" />
                    <select
                      id="escape-trip-style"
                      value={tripStyle}
                      onChange={(e) => setTripStyle(e.target.value)}
                    >
                      {TRIP_STYLES.map((style) => (
                        <option key={style} value={style}>
                          {style}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <button type="submit" className="escape-submit-btn">
                <span>Find Trips</span>
                <ArrowRight size={18} />
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* TRAVEL CATEGORY SECTION */}
      <section className="categories-section">
        <div className="voyantra-container">
          <div className="categories-strip">
            {categories.map((cat) => (
              <Link
                key={cat.id || cat.slug}
                to={`/tour-packages?category=${encodeURIComponent(cat.name)}`}
                className="category-pill-card"
              >
                <div
                  className="category-oval-bg"
                  style={{ backgroundColor: cat.bg_color || '#F8F2E4' }}
                >
                  <img
                    src={localImage(cat.icon_key || cat.name || cat.slug) || images[cat.icon_key] || images.adventure}
                    alt={cat.name}
                    className="category-svg-img"
                  />
                </div>
                <span className="category-label">{cat.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* TRENDING ESCAPES */}
      <section className="trending-section">
        <div className="voyantra-container">
          <div className="section-header-row">
            <h2 className="section-serif-title">Trending escapes</h2>
            <div className="region-filter-pills" role="group" aria-label="Filter by region">
              {[
                { key: 'all', label: 'All' },
                { key: 'india', label: 'India' },
                { key: 'international', label: 'International' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`region-pill-btn ${
                    trendingRegion === tab.key ? 'region-pill-active' : ''
                  }`}
                  onClick={() => handleRegionFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`trending-cards-grid ${loadingTrending ? 'is-loading' : ''}`}>
            {trendingPackages.map((pkg) => (
              <article key={pkg.id} className="trending-card">
                <div className="trending-card-media">
                  <img
                    src={localImage(pkg.title) || localImage(pkg.slug) || pkg.hero_image_url || images.ladakh}
                    alt={pkg.title}
                    loading="lazy"
                  />
                  <button
                    type="button"
                    className={`wishlist-heart-btn ${pkg.isWishlisted ? 'is-wishlisted' : ''}`}
                    onClick={() => handleWishlistToggle(pkg.id)}
                    aria-label={pkg.isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  >
                    <Heart size={18} fill={pkg.isWishlisted ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="trending-card-body">
                  <h3 className="trending-card-title">{pkg.title}</h3>
                  <p className="trending-card-duration">{pkg.duration_label}</p>

                  <div className="trending-inclusions-row">
                    {(pkg.inclusions || []).slice(0, 3).map((inc, idx) => (
                      <span key={`${pkg.id}-inc-${idx}`} className="inclusion-chip">
                        {renderInclusionIcon(inc.inclusion_type)}
                        <span>{inc.label}</span>
                      </span>
                    ))}
                  </div>

                  <div className="trending-card-footer">
                    <Link to={`/tour-packages/${pkg.slug}`} className="view-details-link">
                      <span>View details</span>
                      <ArrowUpRight size={16} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* EXPLORE DESTINATIONS */}
      {featuredDestinations.length > 0 && (
        <section className="explore-destinations-section">
          <div className="voyantra-container">
            <h2 className="section-serif-title">Explore destinations</h2>

            <div className="destinations-asymmetric-grid">
              {primaryDest && (
                <Link
                  to={`/destinations/${primaryDest.slug}`}
                  className="destination-tile destination-tile-large"
                >
                  <img
                    src={localImage(primaryDest.name) || localImage(primaryDest.slug) || primaryDest.image_url || images.kashmir}
                    alt={primaryDest.name}
                    loading="lazy"
                  />
                  <div className="destination-tile-gradient" />
                  <span className="destination-tile-name">{primaryDest.name}</span>
                </Link>
              )}

              <div className="destinations-right-grid">
                {secondaryDests.map((dest) => (
                  <Link
                    key={dest.id}
                    to={`/destinations/${dest.slug}`}
                    className="destination-tile destination-tile-small"
                  >
                    <img
                      src={localImage(dest.name) || localImage(dest.slug) || dest.image_url || images.goa}
                      alt={dest.name}
                      loading="lazy"
                    />
                    <div className="destination-tile-gradient" />
                    <span className="destination-tile-name">{dest.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* OFFER PROMOTIONAL BANNER */}
      {activeOffer && (
        <section className="offer-banner-section">
          <div className="voyantra-container">
            <div className="offer-banner-box">
              <div className="offer-banner-illustration" aria-hidden="true">
                <svg width="96" height="44" viewBox="0 0 96 44" fill="none">
                  <path
                    d="M4 34C20 40 42 36 56 20"
                    stroke="#005B59"
                    strokeWidth="1.6"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M60 15L88 6L74 30L69 20L60 15Z"
                    stroke="#005B59"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                    fill="#FFFFFF"
                  />
                  <path d="M69 20L88 6" stroke="#005B59" strokeWidth="1.5" />
                </svg>
              </div>

              <p className="offer-banner-text">
                Save <em className="offer-highlight-gold">{Math.round(activeOffer.discount_value)}%</em> on your next escape
              </p>

              <Link to="/offers" className="btn-teal offer-banner-cta">
                <span>View offers</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* TRUST AND BENEFITS SECTION */}
      <section className="trust-benefits-section">
        <div className="voyantra-container">
          <div className="trust-grid">
            <div className="trust-item">
              <ShieldCheck size={22} className="trust-icon" />
              <span>Verified stays</span>
            </div>
            <div className="trust-item">
              <UserCheck size={22} className="trust-icon" />
              <span>Local guides</span>
            </div>
            <div className="trust-item">
              <Lock size={22} className="trust-icon" />
              <span>Secure payments</span>
            </div>
            <div className="trust-item">
              <Headset size={22} className="trust-icon" />
              <span>Booking support</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
