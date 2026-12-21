import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  MapPin,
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
import './index.css';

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

const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Beaches', slug: 'beaches', icon_key: 'beaches', bg_color: '#FCEEE6' },
  { id: 2, name: 'Mountains', slug: 'mountains', icon_key: 'mountains', bg_color: '#E7F3EA' },
  { id: 3, name: 'Heritage', slug: 'heritage', icon_key: 'heritage', bg_color: '#F8F2E4' },
  { id: 4, name: 'Honeymoon', slug: 'honeymoon', icon_key: 'honeymoon', bg_color: '#FCEAF0' },
  { id: 5, name: 'Wildlife', slug: 'wildlife', icon_key: 'wildlife', bg_color: '#E8F4EB' },
  { id: 6, name: 'Adventure', slug: 'adventure', icon_key: 'adventure', bg_color: '#E8F1FA' },
];

const CategoryIllustration = ({ iconKey }) => {
  switch (iconKey) {
    case 'beaches':
      return (
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#005B59" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 36V18" />
          <path d="M22 18C18 13 12 13 9 16C13 16 17 17 22 18Z" />
          <path d="M22 18C25 12 31 11 35 14C31 15 26 16 22 18Z" />
          <path d="M22 18C27 16 33 18 36 22C31 20 26 19 22 18Z" />
          <path d="M8 38C13 35 18 35 23 38C28 41 34 41 40 38" />
          <circle cx="35" cy="12" r="3" />
        </svg>
      );
    case 'mountains':
      return (
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#005B59" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 36L18 14L27 29L33 21L42 36H6Z" />
          <path d="M14 21L18 24L22 21" />
          <circle cx="34" cy="13" r="3" />
        </svg>
      );
    case 'heritage':
      return (
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#005B59" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 38H38" />
          <path d="M13 38V20H35V38" />
          <path d="M19 38V29C19 26 21 24 24 24C27 24 29 26 29 29V38" />
          <path d="M17 20C17 15 20 12 24 10C28 12 31 15 31 20" />
          <path d="M24 7V10" />
        </svg>
      );
    case 'honeymoon':
      return (
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#005B59" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 34C21 34 10 27 10 19C10 15.5 12.8 13 16 13C18.2 13 20.1 14.2 21 16C21.9 14.2 23.8 13 26 13C29.2 13 32 15.5 32 19C32 27 21 34 21 34Z" />
          <path d="M29 36C29 36 38 30.5 38 24.5C38 21.8 36 20 33.5 20C32 20 30.6 20.8 29.8 22" />
        </svg>
      );
    case 'wildlife':
      return (
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#005B59" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="26" r="10" />
          <path d="M16 18L13 12L19 15" />
          <path d="M32 18L35 12L29 15" />
          <circle cx="20.5" cy="24" r="1" fill="#005B59" />
          <circle cx="27.5" cy="24" r="1" fill="#005B59" />
          <path d="M22 28L24 30L26 28" />
          <path d="M19 22H15M33 22H29M18 26H14M34 26H30" />
        </svg>
      );
    case 'adventure':
    default:
      return (
        <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="#005B59" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="12" r="3.5" />
          <path d="M24 16V26L18 37" />
          <path d="M24 26L30 37" />
          <path d="M18 21L24 18L31 23" />
          <path d="M33 17V38" />
        </svg>
      );
  }
};

const formatShortDate = (date) => {
  if (!date) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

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
  const [trendingPackages, setTrendingPackages] = useState([]);
  const [trendingRegion, setTrendingRegion] = useState('all');
  const [loadingTrending, setLoadingTrending] = useState(false);

  // Search Card States
  const [destinationInput, setDestinationInput] = useState('');
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [showDestDropdown, setShowDestDropdown] = useState(false);

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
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
          setTrendingPackages(data.trendingPackages || []);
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
      api
        .get('/destinations/suggestions', {
          params: { q: destinationInput },
          signal: controller.signal,
        })
        .then((res) => {
          setSuggestions(res.data?.data || []);
        })
        .catch(() => {});
    }, 200);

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
    if (!startDate || (startDate && endDate)) {
      setStartDate(day);
      setEndDate(null);
    } else if (day < startDate) {
      setStartDate(day);
      setEndDate(null);
    } else {
      setEndDate(day);
    }
  };

  const nightsCount = useMemo(() => {
    if (!startDate || !endDate) return 0;
    return Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  }, [startDate, endDate]);

  const daysCount = nightsCount > 0 ? nightsCount + 1 : 0;

  const dateSummaryText = useMemo(() => {
    if (startDate && endDate) {
      return `${formatShortDate(startDate)} – ${formatShortDate(endDate)} (${daysCount}D/${nightsCount}N)`;
    }
    if (startDate) {
      return `${formatShortDate(startDate)} – Select end`;
    }
    return '';
  }, [startDate, endDate, daysCount, nightsCount]);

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
    if (!startDate || !endDate) {
      toast.error('Please select your travel start and end dates.');
      return;
    }
    if (adults < 1) {
      toast.error('At least 1 adult traveller is required.');
      return;
    }

    const params = new URLSearchParams({
      destination: destValue,
      startDate: toIsoDate(startDate),
      endDate: toIsoDate(endDate),
      days: String(daysCount),
      nights: String(nightsCount),
      adults: String(adults),
      children: String(children),
      infants: String(infants),
      tripStyle,
    });

    navigate(`/trip-results?${params.toString()}`);
  };

  const categories = homeData?.categories?.length ? homeData.categories : DEFAULT_CATEGORIES;
  const featuredDestinations = homeData?.featuredDestinations || [];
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
      <section className="hero-section">
        <div
          className="hero-bg-image"
          style={{
            backgroundImage: `url('${homeData?.hero?.imageUrl || '/images/hero-kerala.jpg'}')`,
          }}
        />
        <div className="hero-overlay" />

        <div className="voyantra-container hero-content-grid">
          <div className="hero-left">
            <h1 className="hero-headline">
              {homeData?.hero?.headlineLine1 || 'Your Journey,'}
              <br />
              <em>{homeData?.hero?.headlineLine2 || 'Your Way.'}</em>
            </h1>
            <p className="hero-subtitle">
              {homeData?.hero?.subtitle || 'Discover India and beyond.'}
            </p>
            <div className="hero-location-badge">
              <MapPin size={16} />
              <span>{homeData?.hero?.locationLabel || 'Alleppey, Kerala'}</span>
            </div>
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
                    autoComplete="off"
                  />
                  <ChevronDown size={16} className="escape-chevron" />
                </div>

                {showDestDropdown && suggestions.length > 0 && (
                  <ul className="escape-dropdown-list" role="listbox">
                    {suggestions.map((dest) => (
                      <li key={dest.id}>
                        <button
                          type="button"
                          className="escape-dropdown-item"
                          onClick={() => {
                            setSelectedDestination(dest);
                            setDestinationInput(dest.name);
                            setShowDestDropdown(false);
                          }}
                        >
                          <MapPin size={15} />
                          <div>
                            <strong>{dest.name}</strong>
                            <span>{dest.country}</span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Travel dates */}
              <div className="escape-field-group" ref={dateRef}>
                <label>Travel dates</label>
                <button
                  type="button"
                  className="escape-input-box escape-trigger-btn"
                  onClick={() => setShowDatePicker((prev) => !prev)}
                >
                  <CalendarIcon size={17} className="escape-field-icon" />
                  <span className={dateSummaryText ? 'escape-val-active' : 'escape-val-placeholder'}>
                    {dateSummaryText || 'Select dates'}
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
                        const isStart = startDate && day.getTime() === startDate.getTime();
                        const isEnd = endDate && day.getTime() === endDate.getTime();
                        const inRange =
                          startDate && endDate && day > startDate && day < endDate;

                        return (
                          <button
                            key={day.toISOString()}
                            type="button"
                            disabled={isPast}
                            onClick={() => handleDayClick(day)}
                            className={`calendar-day-btn ${isPast ? 'is-past' : ''} ${
                              isStart || isEnd ? 'is-selected' : ''
                            } ${inRange ? 'is-in-range' : ''}`}
                          >
                            {day.getDate()}
                          </button>
                        );
                      })}
                    </div>

                    <div className="calendar-footer">
                      <span className="calendar-duration-info">
                        {daysCount > 0 ? `${daysCount} Days / ${nightsCount} Nights` : 'Pick range'}
                      </span>
                      <div className="calendar-footer-actions">
                        <button
                          type="button"
                          className="calendar-clear-btn"
                          onClick={() => {
                            setStartDate(null);
                            setEndDate(null);
                          }}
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
                  <CategoryIllustration iconKey={cat.icon_key || cat.slug} />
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
                    src={pkg.hero_image_url || '/images/packages/ladakh-by-road.jpg'}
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
                  <img src={primaryDest.image_url} alt={primaryDest.name} loading="lazy" />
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
                    <img src={dest.image_url} alt={dest.name} loading="lazy" />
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
