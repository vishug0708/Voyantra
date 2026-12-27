import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Users,
  Heart,
  Pencil,
  Star,
  SlidersHorizontal,
  ArrowLeft,
  ArrowUpDown,
  IndianRupee,
  Clock,
  Building2,
  Sparkles,
  Check,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { GOA_IMAGE_BY_SLUG, GOA_REFERENCE_PACKAGES } from '../data/goaTripsFixture';
import { DUBAI_IMAGE_BY_SLUG, DUBAI_REFERENCE_PACKAGES } from '../data/dubaiTripsFixture';
import { ABU_DHABI_IMAGE_BY_SLUG, ABU_DHABI_REFERENCE_PACKAGES } from '../data/abuDhabiTripsFixture';
import { FUJAIRAH_IMAGE_BY_SLUG, FUJAIRAH_REFERENCE_PACKAGES } from '../data/fujairahTripsFixture';
import { SINGAPORE_IMAGE_BY_SLUG, SINGAPORE_REFERENCE_PACKAGES } from '../data/singaporeTripsFixture';
import { QATAR_IMAGE_BY_SLUG, QATAR_REFERENCE_PACKAGES } from '../data/qatarTripsFixture';
import { THAILAND_IMAGE_BY_SLUG, THAILAND_REFERENCE_PACKAGES } from '../data/thailandTripsFixture';
import { BALI_IMAGE_BY_SLUG, BALI_REFERENCE_PACKAGES } from '../data/baliTripsFixture';
import { VIETNAM_IMAGE_BY_SLUG, VIETNAM_REFERENCE_PACKAGES } from '../data/vietnamTripsFixture';
import { cardImage } from '../voyantraCardImages.js';
import { assetUrl } from '../data/catalogData';
import './TripResults.css';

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

const DURATION_OPTIONS = ['3–4 Nights', '5–6 Nights', '7+ Nights'];

const DESTINATION_FILTER_CONFIG = {
  dubai: {
    minPrice: 35000,
    maxPrice: 250000,
    step: 1000,
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Luxury Hotel',
      'Airport Transfers',
      'Private Cab',
      'Desert Safari Cab',
    ],
    attractions: [
      'Burj Khalifa 124th Floor',
      'Desert Safari & BBQ',
      'Dhow Cruise Dinner',
      'Miracle Garden',
      'Aquaventure Waterpark',
      'Abu Dhabi Day Tour',
    ],
    themes: ['Family & Kids', 'Luxury Escape', 'Shopping Festival', 'Honeymoon', 'Adventure'],
    showCustomerRating: false,
  },
  abudhabi: {
    minPrice: 35000,
    maxPrice: 250000,
    step: 1000,
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Luxury Hotel',
      'Airport Transfers',
      'Private Cab',
      'Desert Safari Cab',
    ],
    attractions: [
      'Sheikh Zayed Mosque',
      'Ferrari World',
      'Yas Waterworld',
      'Louvre Abu Dhabi',
      'Warner Bros World',
      'Desert Safari',
    ],
    themes: ['Family & Kids', 'Luxury Escape', 'Cultural & Heritage', 'Honeymoon', 'Adventure'],
    showCustomerRating: false,
  },
  fujairah: {
    minPrice: 30000,
    maxPrice: 200000,
    step: 1000,
    durations: ['1–2 Nights', '3–4 Nights', '5–6 Nights', '7+ Nights'],
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Beach Resort',
      'Airport Transfers',
      'Private Cab',
      'Mountain Tour',
    ],
    attractions: [
      'Snoopy Island',
      'Al Bidya Mosque',
      'Fujairah Fort',
      'Khorfakkan Waterfall',
      'Al Aqah Beach',
      'Sheikh Zayed Mosque Fujairah',
    ],
    themes: [
      'Beach & Snorkeling',
      'Mountain & Adventure',
      'Family & Kids',
      'Honeymoon',
      'Cultural Heritage',
    ],
    showCustomerRating: false,
  },
  singapore: {
    minPrice: 39999,
    maxPrice: 250000,
    step: 1,
    durations: ['1–2 Nights', '3–4 Nights', '5–6 Nights', '7+ Nights'],
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Luxury Hotel',
      'Airport Transfers',
      'Private Cab',
      'MRT Pass',
    ],
    attractions: [
      'Marina Bay Sands',
      'Universal Studios',
      'Gardens by the Bay',
      'Sentosa Island',
      'Night Safari',
      'Jewel Changi',
    ],
    themes: [
      'Family & Kids',
      'Luxury Escape',
      'Honeymoon',
      'Adventure',
      'Shopping & Nightlife',
    ],
    showCustomerRating: false,
  },
  qatar: {
    minPrice: 35000,
    maxPrice: 250000,
    step: 1000,
    durations: ['3–4 Nights', '5–6 Nights', '7+ Nights'],
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Luxury Hotel',
      'Airport Transfers',
      'Private Cab',
      'Desert Safari Cab',
    ],
    attractions: [
      'Museum of Islamic Art',
      'Souq Waqif',
      'The Pearl-Qatar',
      'Katara Cultural Village',
      'Inland Sea Khor Al Adaid',
      'Lusail City',
    ],
    themes: [
      'Family & Kids',
      'Luxury Escape',
      'Cultural & Heritage',
      'Honeymoon',
      'Adventure',
    ],
    showCustomerRating: false,
  },
  thailand: {
    minPrice: 25000,
    maxPrice: 200000,
    step: 1000,
    durations: ['3–4 Nights', '5–6 Nights', '7+ Nights'],
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Luxury Hotel',
      'Airport Transfers',
      'Private Cab',
      'Island Ferry',
    ],
    attractions: [
      'Phi Phi Islands',
      'Grand Palace',
      'Coral Island',
      'Railay Beach',
      'Floating Market',
      'Tiger Kingdom',
    ],
    themes: [
      'Family & Kids',
      'Luxury Escape',
      'Honeymoon',
      'Adventure',
      'Nightlife & Shopping',
    ],
    showCustomerRating: false,
  },
  bali: {
    minPrice: 15000,
    maxPrice: 60000,
    step: 500,
    nightsRange: { min: 5, max: 6 },
    flightsOptions: ['Flights Included', 'Without Flights'],
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Pool Villa'],
    stayTransfers: [
      'Private Pool Villa',
      'Beachfront Hotel',
      'Airport Transfers',
      'Private AC Cab',
    ],
    attractions: [
      'Nusa Penida Island',
      'Ubud Rice Terrace',
      'Uluwatu Sunset & Kecak',
      'Bali Swing',
      'Water Sports',
      'Tanah Lot',
    ],
    themes: ['Honeymoon', 'Couple Special', 'Luxury Escape', 'Family & Kids'],
    showCustomerRating: false,
  },
  vietnam: {
    minPrice: 30000,
    maxPrice: 200000,
    step: 1000,
    durations: ['1–2 Nights', '3–4 Nights', '5–6 Nights', '7+ Nights'],
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort', 'Ultra Luxury'],
    stayTransfers: [
      'Flights Included',
      'Luxury Hotel',
      'Airport Transfers',
      'Private Cab',
      'Overnight Cruise',
    ],
    attractions: [
      'Ha Long Bay Cruise',
      'Golden Bridge Ba Na Hills',
      'Hoi An Ancient Town',
      'Cu Chi Tunnels',
      'Mekong Delta',
      'Ninh Binh',
    ],
    themes: ['Family & Kids', 'Luxury Escape', 'Honeymoon', 'Adventure', 'Cultural & Heritage'],
    showCustomerRating: false,
  },
  default: {
    minPrice: 10000,
    maxPrice: 80000,
    step: 500,
    starRatings: ['3 Star', '4 Star', '5 Star', 'Luxury Resort'],
    stayTransfers: ['Hotel Included', 'Airport Transfers', 'Private Cab', 'Local Guide'],
    attractions: [],
    themes: ['Honeymoon & Romantic', 'Beachfront', 'Water Sports', 'Adventure'],
    showCustomerRating: true,
  },
};

const CUSTOMER_RATING_OPTIONS = [
  { label: '3+', min: 3.0 },
  { label: '4+', min: 4.0 },
  { label: '4.5+', min: 4.5 },
  { label: '4.8+', min: 4.8 },
];

const isDubaiDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  return (
    key === 'dubai' ||
    key === 'dubai, uae' ||
    key === 'dubai uae' ||
    key === 'dubai, united arab emirates'
  );
};

const isAbuDhabiDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  return (
    key === 'abu dhabi' ||
    key === 'abu dhabi, uae' ||
    key === 'abu dhabi uae' ||
    key === 'abu dhabi, united arab emirates'
  );
};

const isFujairahDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  return (
    key === 'fujairah' ||
    key === 'fujairah, uae' ||
    key === 'fujairah uae' ||
    key === 'fujairah, united arab emirates'
  );
};

const isGoaDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  return key === 'goa' || key === 'goa, india' || key === 'goa india';
};

const isQatarDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  return key === 'qatar' || key === 'doha' || key === 'doha, qatar' || key === 'doha qatar';
};

const isBaliDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  return key === 'bali' || key === 'bali, indonesia' || key === 'bali indonesia';
};

const resolveManualPackages = (destination, locationId = '') => {
  const key = String(destination || '').trim().toLowerCase();
  const locId = String(locationId || '').trim().toLowerCase();
  if (isDubaiDestination(key) || locId === 'geo-292223' || locId === 'dest-3') {
    return DUBAI_REFERENCE_PACKAGES;
  }
  if (isAbuDhabiDestination(key)) return ABU_DHABI_REFERENCE_PACKAGES;
  if (isFujairahDestination(key)) return FUJAIRAH_REFERENCE_PACKAGES;
  if (isGoaDestination(key)) return GOA_REFERENCE_PACKAGES;
  if (isQatarDestination(key)) return QATAR_REFERENCE_PACKAGES;
  if (isBaliDestination(key)) return BALI_REFERENCE_PACKAGES;
  if (key === 'singapore') return SINGAPORE_REFERENCE_PACKAGES;
  if (key === 'thailand') return THAILAND_REFERENCE_PACKAGES;
  if (key === 'vietnam') return VIETNAM_REFERENCE_PACKAGES;
  return null;
};

const LOCAL_MANUAL_SUGGESTIONS = [
  { name: 'Dubai', country: 'UAE', countryCode: 'AE', locationType: 'city', locationId: 'geo-292223' },
  { name: 'Abu Dhabi', country: 'UAE', countryCode: 'AE', locationType: 'city', locationId: 'manual-abu-dhabi' },
  { name: 'Fujairah', country: 'UAE', countryCode: 'AE', locationType: 'city', locationId: 'manual-fujairah' },
  { name: 'Bali', country: 'Indonesia', countryCode: 'ID', locationType: 'city', locationId: 'manual-bali' },
  { name: 'Goa', country: 'India', countryCode: 'IN', locationType: 'state', locationId: 'manual-goa' },
  { name: 'Doha', country: 'Qatar', countryCode: 'QA', locationType: 'city', locationId: 'manual-qatar' },
  { name: 'Singapore', country: 'Singapore', countryCode: 'SG', locationType: 'country', locationId: 'manual-singapore' },
  { name: 'Thailand', country: 'Thailand', countryCode: 'TH', locationType: 'country', locationId: 'manual-thailand' },
  { name: 'Vietnam', country: 'Vietnam', countryCode: 'VN', locationType: 'country', locationId: 'manual-vietnam' },
];

const getLocalManualSuggestions = (query) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return LOCAL_MANUAL_SUGGESTIONS;
  return LOCAL_MANUAL_SUGGESTIONS.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.country.toLowerCase().includes(q) ||
      (q.includes('qatar') && item.country === 'Qatar')
  );
};

const resolveDestinationHeroImage = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  if (key === 'goa' || key === 'goa, india') return assetUrl('images/voyantra/destinations/goa.webp');
  if (isDubaiDestination(key)) return assetUrl('images/voyantra/destinations/dubai.webp');
  if (isAbuDhabiDestination(key)) return assetUrl('images/abu-dhabi/abu-dhabi-01.webp');
  if (isFujairahDestination(key)) return assetUrl('images/fujairah/fujairah-01.webp');
  if (key === 'singapore') return assetUrl('images/singapore/singapore-01.webp');
  if (isQatarDestination(key)) return assetUrl('images/qatar/qatar-01.webp');
  if (key === 'thailand') return assetUrl('images/thailand/thailand-02.webp');
  if (isBaliDestination(key)) return assetUrl('images/bali/bali-01.webp');
  if (key === 'vietnam') return assetUrl('images/vietnam/vietnam-01.webp');
  if (key === 'manali') return assetUrl('images/voyantra/destinations/manali.webp');
  if (key === 'ladakh' || key === 'leh') return assetUrl('images/voyantra/destinations/ladakh.webp');
  if (key === 'kashmir' || key === 'srinagar') return assetUrl('images/voyantra/card-fix/kashmir.webp');
  if (key === 'jaipur') return assetUrl('images/voyantra/card-fix/jaipur.webp');
  if (key === 'jaisalmer') return assetUrl('images/voyantra/destinations/jaisalmer.webp');
  if (key === 'gangtok') return assetUrl('images/voyantra/destinations/gangtok.webp');
  if (key === 'kerala') return assetUrl('images/voyantra/destinations/kerala.webp');
  if (key === 'interlaken' || key === 'switzerland') return assetUrl('images/voyantra/card-fix/switzerland.webp');
  if (key === 'queenstown' || key === 'new zealand') return assetUrl('images/voyantra/destinations/queenstown.webp');
  return null;
};

const getConfigForDestination = (destination) => {
  const key = String(destination || '').trim().toLowerCase();
  if (key === 'dubai') return DESTINATION_FILTER_CONFIG.dubai;
  if (key === 'abu dhabi') return DESTINATION_FILTER_CONFIG.abudhabi;
  if (key === 'fujairah') return DESTINATION_FILTER_CONFIG.fujairah;
  if (key === 'singapore') return DESTINATION_FILTER_CONFIG.singapore;
  if (key === 'thailand') return DESTINATION_FILTER_CONFIG.thailand;
  if (isQatarDestination(key)) return DESTINATION_FILTER_CONFIG.qatar;
  if (isBaliDestination(key)) return DESTINATION_FILTER_CONFIG.bali;
  if (key === 'vietnam') return DESTINATION_FILTER_CONFIG.vietnam;
  return DESTINATION_FILTER_CONFIG.default;
};

const createInitialFilters = () => ({
  minPrice: null,
  maxPrice: null,
  minNights: null,
  maxNights: null,
  destinations: [],
  flights: [],
  durations: [],
  starRatings: [],
  stayTransfers: [],
  attractions: [],
  themes: [],
  minCustomerRating: null,
});

const formatMobileDateWithWeekday = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Flexible date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
};

const getResultsSubtitle = (destination, style, currentPage = 1) => {
  const destKey = String(destination || '').trim().toLowerCase();
  if (destKey === 'dubai') {
    return 'Showing curated packages across Dubai, Abu Dhabi & UAE desert getaways';
  }
  if (destKey === 'abu dhabi') {
    return 'Showing curated packages across Abu Dhabi, Yas Island & desert getaways';
  }
  if (destKey === 'fujairah') {
    return 'Showing curated packages across Fujairah beaches, Hajar Mountains & historic forts';
  }
  if (isQatarDestination(destKey)) {
    return 'Showing curated packages across Doha, Lusail, desert dunes & cultural escapes';
  }
  if (isBaliDestination(destKey)) {
    return 'Discover temples, pristine beaches, private pool villas & romantic getaways in Bali';
  }
  if (destKey === 'vietnam') {
    return currentPage >= 2
      ? 'Showing more curated packages across Sapa Valley, Phong Nha Caves, Hue, Mui Ne & Mekong Delta'
      : 'Showing curated packages across Hanoi, Ha Long Bay, Da Nang, Hoi An & Ho Chi Minh City';
  }
  if (destKey === 'thailand') {
    return currentPage >= 2
      ? 'Showing more curated packages across Hua Hin, Koh Tao, Ayutthaya, Pai & luxury retreats'
      : 'Showing curated packages across Bangkok, Phuket, Krabi, Pattaya & island escapes';
  }
  if (destKey === 'singapore') {
    return currentPage >= 2
      ? 'Showing more curated packages across Singapore, Batam, Pulau Ubin & luxury cruises'
      : 'Showing curated packages across Marina Bay, Sentosa Island, Universal Studios & city escapes';
  }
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
  const joined = inclusions.join(' ').toLowerCase();

  const isAi = pkg.source === 'AI_GENERATED';
  const rawHero = String(pkg.hero_image_url || '').trim();
  const isGenericHeroAsset =
    rawHero.startsWith('/images/voyantra/heroes/') ||
    (rawHero === '/images/voyantra/destinations/interlaken.webp' &&
      !/switzerland|interlaken/i.test(`${pkg.title || ''} ${pkg.destination_name || ''}`));

  const fallbackImg = isAi
    ? rawHero && !isGenericHeroAsset
      ? rawHero.startsWith('/images/')
        ? assetUrl(rawHero)
        : rawHero
      : null
    : VIETNAM_IMAGE_BY_SLUG[slug] ||
      BALI_IMAGE_BY_SLUG[slug] ||
      THAILAND_IMAGE_BY_SLUG[slug] ||
      QATAR_IMAGE_BY_SLUG[slug] ||
      SINGAPORE_IMAGE_BY_SLUG[slug] ||
      FUJAIRAH_IMAGE_BY_SLUG[slug] ||
      ABU_DHABI_IMAGE_BY_SLUG[slug] ||
      DUBAI_IMAGE_BY_SLUG[slug] ||
      GOA_IMAGE_BY_SLUG[slug] ||
      cardImage(
        `${pkg.title || ''} ${pkg.destination_name || ''}`,
        rawHero && rawHero.startsWith('/images/')
          ? assetUrl(rawHero)
          : assetUrl(`images/voyantra/destinations/${destSlug || 'manali'}.webp`)
      );

  return {
    id: pkg.id,
    slug: pkg.slug,
    bestSellerRank: index + 1,
    title: pkg.title,
    destination: pkg.destination_name || '',
    country: pkg.country || 'India',
    region: pkg.region || 'india',
    badge: `${pkg.duration_days}D/${pkg.duration_nights}N`,
    durationDays: Number(pkg.duration_days || 1),
    actualNights: Number(pkg.duration_nights || 0),
    rating: pkg.source === 'AI_GENERATED' ? null : Number(pkg.rating || 4.8),
    reviewsCount: pkg.source === 'AI_GENERATED' ? 0 : Number(pkg.reviews_count || 0),
    inclusions: inclusions.length ? inclusions : ['Stay', 'Meals', 'Transfers'],
    pricePerPerson: Number(pkg.base_price || 0),
    image: fallbackImg,
    starRatingCategory: pkg.suggestedHotelCategory ? `${pkg.suggestedHotelCategory} Star` : '4 Star',
    stayTransfers: [
      ...(joined.includes('flight') ? ['Flights Included'] : []),
      ...(joined.includes('hotel') || joined.includes('stay') || joined.includes('accommodation')
        ? ['Hotel Included', 'Luxury Hotel']
        : []),
      ...(joined.includes('airport') ? ['Airport Transfers'] : []),
      ...(joined.includes('private cab') ? ['Private Cab'] : []),
      ...(joined.includes('guide') ? ['Local Guide'] : []),
    ],
    attractions: Array.isArray(pkg.attractions) ? pkg.attractions : [],
    locations: Array.isArray(pkg.locations) ? pkg.locations : [pkg.destination_name].filter(Boolean),
    routeLabel:
      pkg.routeLabel ||
      (Array.isArray(pkg.locations) && pkg.locations.length > 1
        ? pkg.locations.slice(0, 4).join(' · ')
        : ''),
    themes: Array.isArray(pkg.themes) && pkg.themes.length ? pkg.themes : [pkg.trip_style || 'Beachfront'],
    isSample: false,
    isAiGenerated: pkg.source === 'AI_GENERATED',
    isBookable: pkg.source === 'AI_GENERATED' ? false : pkg.isBookable !== false,
  };
};

const FilterSidebarContent = ({ config, filters, setFilters, onClearAll }) => {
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

  const effectiveMinPrice = filters.minPrice ?? config.minPrice;
  const effectiveMaxPrice = filters.maxPrice ?? config.maxPrice;
  const span = Math.max(1, config.maxPrice - config.minPrice);
  const minPercent = Math.max(0, Math.min(100, ((effectiveMinPrice - config.minPrice) / span) * 100));
  const maxPercent = Math.max(0, Math.min(100, ((effectiveMaxPrice - config.minPrice) / span) * 100));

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
          <span>₹{effectiveMinPrice.toLocaleString('en-IN')}</span>
          <span>₹{effectiveMaxPrice.toLocaleString('en-IN')}</span>
        </div>
        <div className="voy-dual-slider">
          <div className="voy-slider-track" />
          <div
            className="voy-slider-range-fill"
            style={{ left: `${minPercent}%`, width: `${Math.max(0, maxPercent - minPercent)}%` }}
          />
          <input
            type="range"
            min={config.minPrice}
            max={config.maxPrice}
            step={config.step}
            value={effectiveMinPrice}
            aria-label="Minimum price per person"
            className="voy-range-input"
            onChange={(e) => {
              const val = Math.min(Number(e.target.value), effectiveMaxPrice - config.step);
              setFilters((p) => ({ ...p, minPrice: val }));
            }}
          />
          <input
            type="range"
            min={config.minPrice}
            max={config.maxPrice}
            step={config.step}
            value={effectiveMaxPrice}
            aria-label="Maximum price per person"
            className="voy-range-input"
            onChange={(e) => {
              const val = Math.max(Number(e.target.value), effectiveMinPrice + config.step);
              setFilters((p) => ({ ...p, maxPrice: val }));
            }}
          />
        </div>
      </div>

      {/* Duration */}
      {config.nightsRange ? (
        <div className="voy-filter-group">
          <h3>Duration (in Nights)</h3>
          <div className="voy-price-values">
            <span>{filters.minNights} Nights</span>
            <span>{filters.maxNights} Nights</span>
          </div>
          <div className="voy-dual-slider">
            <div className="voy-slider-track" />
            <div
              className="voy-slider-range-fill"
              style={{
                left: `${((filters.minNights - config.nightsRange.min) / Math.max(1, config.nightsRange.max - config.nightsRange.min)) * 100}%`,
                width: `${((filters.maxNights - filters.minNights) / Math.max(1, config.nightsRange.max - config.nightsRange.min)) * 100}%`,
              }}
            />
            <input
              type="range"
              min={config.nightsRange.min}
              max={config.nightsRange.max}
              step={1}
              value={filters.minNights}
              aria-label="Minimum nights"
              className="voy-range-input"
              onChange={(e) => {
                const val = Math.min(Number(e.target.value), filters.maxNights);
                setFilters((p) => ({ ...p, minNights: val }));
              }}
            />
            <input
              type="range"
              min={config.nightsRange.min}
              max={config.nightsRange.max}
              step={1}
              value={filters.maxNights}
              aria-label="Maximum nights"
              className="voy-range-input"
              onChange={(e) => {
                const val = Math.max(Number(e.target.value), filters.minNights);
                setFilters((p) => ({ ...p, maxNights: val }));
              }}
            />
          </div>
        </div>
      ) : (
        <div className="voy-filter-group">
          <h3>Duration</h3>
          <div className="voy-checkbox-list">
            {(config.durations || DURATION_OPTIONS).map((opt) => (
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
      )}

      {/* Flights (Bali) */}
      {config.flightsOptions && (
        <div className="voy-filter-group">
          <h3>Flights</h3>
          <div className="voy-checkbox-list">
            {config.flightsOptions.map((opt) => (
              <label key={opt} className="voy-checkbox-item">
                <input
                  type="checkbox"
                  checked={filters.flights.includes(opt)}
                  onChange={() => toggleArrayValue('flights', opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Star Rating */}
      <div className="voy-filter-group">
        <h3>Star Rating</h3>
        <div className="voy-checkbox-list">
          {config.starRatings.map((opt) => (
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
          {config.stayTransfers.map((opt) => (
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

      {/* Attractions Included */}
      {config.attractions.length > 0 && (
        <div className="voy-filter-group">
          <h3>Attractions Included</h3>
          <div className="voy-checkbox-list">
            {config.attractions.map((opt) => (
              <label key={opt} className="voy-checkbox-item">
                <input
                  type="checkbox"
                  checked={filters.attractions.includes(opt)}
                  onChange={() => toggleArrayValue('attractions', opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Destinations (for state/region searches) */}
      {Array.isArray(config.destinations) && config.destinations.length > 1 && (
        <div className="voy-filter-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Destination</h3>
            {filters.destinations?.length > 0 && (
              <button
                type="button"
                className="voy-clear-all-btn"
                onClick={() => setFilters((prev) => ({ ...prev, destinations: [] }))}
              >
                All Destinations
              </button>
            )}
          </div>
          <div className="voy-checkbox-list">
            {config.destinations.map((destOpt) => (
              <label key={destOpt} className="voy-checkbox-item">
                <input
                  type="checkbox"
                  checked={(filters.destinations || []).includes(destOpt)}
                  onChange={() => toggleArrayValue('destinations', destOpt)}
                />
                <span>{destOpt}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Themes */}
      <div className="voy-filter-group">
        <h3>Themes</h3>
        <div className="voy-checkbox-list">
          {config.themes.map((opt) => (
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
      {config.showCustomerRating && (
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
      )}
    </div>
  );
};

const formatDisplayDate = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Flexible date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const TripResults = () => {
  const { isAuthenticated, openLoginModal } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const destination = searchParams.get('destination') || slug || 'Goa';
  const countryParam = searchParams.get('country') || '';
  const countryCodeParam = searchParams.get('countryCode') || '';
  const locationTypeParam = searchParams.get('locationType') || '';
  const locationIdParam = searchParams.get('locationId') || '';
  const travelDate = searchParams.get('travelDate') || searchParams.get('startDate') || '';
  const adults = Math.max(1, Number(searchParams.get('adults') || 2));
  const children = Math.max(0, Number(searchParams.get('children') || 0));
  const infants = Math.max(0, Number(searchParams.get('infants') || 0));
  const style = searchParams.get('style') || searchParams.get('tripStyle') || 'Any style';
  const demoMode = searchParams.get('demo') === '1';
  const currentPageParam = Math.max(1, Number(searchParams.get('page') || 1));

  const filterConfig = useMemo(() => getConfigForDestination(destination), [destination]);

  const [packages, setPackages] = useState([]);
  const [resolvedDestName, setResolvedDestName] = useState('');
  const [usingSampleFixture, setUsingSampleFixture] = useState(false);
  const [generationRequired, setGenerationRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingPhaseTwo, setLoadingPhaseTwo] = useState(false);
  const [pollTick, setPollTick] = useState(0);
  const [error, setError] = useState('');

  const dynamicFilterConfig = useMemo(() => {
    const pkgPrices = packages.map((p) => Number(p.pricePerPerson || 0)).filter((n) => n > 0);
    if (pkgPrices.length === 0) {
      return filterConfig;
    }
    const step = filterConfig.step || 1000;
    const minBound = Math.max(0, Math.floor(Math.min(...pkgPrices) / step) * step);
    let maxBound = Math.ceil(Math.max(...pkgPrices) / step) * step;
    if (maxBound <= minBound) {
      maxBound = minBound + step;
    }
    const destOptions = Array.from(
      new Set(
        packages
          .flatMap((p) => [p.destination, ...(Array.isArray(p.locations) ? p.locations : [])])
          .map((d) => String(d || '').trim())
          .filter(Boolean)
      )
    ).slice(0, 14);
    return {
      ...filterConfig,
      minPrice: minBound,
      maxPrice: maxBound,
      destinations: destOptions,
    };
  }, [filterConfig, packages]);

  const [filters, setFilters] = useState(() => createInitialFilters());
  const [sortBy, setSortBy] = useState('best_seller');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [activeMobileChip, setActiveMobileChip] = useState(null);
  const [selectedPackage, setSelectedPackage] = useState(null);

  const pageRootRef = useRef(null);
  const stickyBarRef = useRef(null);
  const mobileStickyRef = useRef(null);
  const resultsTopAnchorRef = useRef(null);
  const modalCardRef = useRef(null);
  const lastTriggerRef = useRef(null);
  const searchSeqRef = useRef(0);
  const searchCacheRef = useRef(new Map());
  const pollCountRef = useRef(0);

  const [editDest, setEditDest] = useState(destination);
  const [editSelectedLoc, setEditSelectedLoc] = useState(null);
  const [remoteEditSuggestions, setRemoteEditSuggestions] = useState([]);
  const [editDestOpen, setEditDestOpen] = useState(false);

  const editDestSuggestions = useMemo(() => {
    const localMatches = getLocalManualSuggestions(editDest);
    const seen = new Set(localMatches.map((m) => m.name.toLowerCase()));
    return [
      ...localMatches,
      ...remoteEditSuggestions.filter((r) => !seen.has(String(r?.name || '').toLowerCase())),
    ].slice(0, 10);
  }, [editDest, remoteEditSuggestions]);
  const [editDate, setEditDate] = useState(travelDate);
  const [editAdults, setEditAdults] = useState(adults);
  const [editChildren, setEditChildren] = useState(children);
  const [editInfants, setEditInfants] = useState(infants);
  const [editStyle, setEditStyle] = useState(style);

  // Measure active sticky summary bar (desktop floating card or mobile sticky header) via ResizeObserver
  useEffect(() => {
    const rootEl = pageRootRef.current;
    if (!rootEl) return undefined;

    const updateHeight = () => {
      const isMobileView = window.innerWidth <= 730;
      const targetEl = isMobileView ? mobileStickyRef.current : stickyBarRef.current;
      if (!targetEl) return;
      const h = Math.round(targetEl.getBoundingClientRect().height);
      if (h > 0) {
        rootEl.style.setProperty('--search-height', `${h}px`);
      }
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      if (stickyBarRef.current) ro.observe(stickyBarRef.current);
      if (mobileStickyRef.current) ro.observe(mobileStickyRef.current);
      window.addEventListener('resize', updateHeight);
      return () => {
        ro.disconnect();
        window.removeEventListener('resize', updateHeight);
      };
    }
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const fetchResults = useCallback(
    async (signal, showSpinner = false) => {
      const seq = ++searchSeqRef.current;
      setLoadingPhaseTwo(false);
      setError('');
      const destKey = destination.trim().toLowerCase();
      const manualList = resolveManualPackages(destKey, locationIdParam);
      const cacheKey = `${destKey}|${countryParam}|${locationIdParam}|${travelDate}`;

      if (manualList) {
        setPackages(manualList);
        setFilters(createInitialFilters());
        setUsingSampleFixture(true);
        setGenerationRequired(false);
        setLoading(false);
        if (demoMode) return;
      } else {
        const cached = searchCacheRef.current.get(cacheKey);
        if (cached) {
          setPackages(cached.packages);
          setUsingSampleFixture(false);
          setGenerationRequired(cached.generationRequired);
          setLoading(false);
        } else if (showSpinner) {
          setLoading(true);
        }
      }

      try {
        const res = await api.get('/trips/search', {
          params: {
            destination,
            ...(travelDate ? { travelDate } : {}),
            ...(countryParam ? { country: countryParam } : {}),
            ...(countryCodeParam ? { countryCode: countryCodeParam } : {}),
            ...(locationTypeParam ? { locationType: locationTypeParam } : {}),
            ...(locationIdParam ? { locationId: locationIdParam } : {}),
          },
          signal,
        });
        if (signal?.aborted || seq !== searchSeqRef.current) return;

        const rawRows = (res.data?.data || []).map(mapApiPackage);
        const seenCoverUrls = new Set();
        const rows = rawRows.map((item) => {
          if (!item.isAiGenerated || !item.image) return item;
          const normUrl = String(item.image).split(/[?#]/)[0];
          if (seenCoverUrls.has(normUrl)) {
            return { ...item, image: null };
          }
          seenCoverUrls.add(normUrl);
          return item;
        });
        if (res.data?.location?.destination) {
          setResolvedDestName(res.data.location.destination);
        }
        if (manualList) {
          // Curated records first: preserve verified non-AI DB packages and restore all manual packages,
          // suppressing AI-generated suggestions on these 9 destinations.
          const curatedDbRows = rows.filter((r) => !r.isAiGenerated);
          if (curatedDbRows.length > 0) {
            const seenTitles = new Set(
              curatedDbRows.map((r) => String(r.title || '').trim().toLowerCase())
            );
            const mergedManual = [
              ...curatedDbRows,
              ...manualList.filter(
                (p) => !seenTitles.has(String(p.title || '').trim().toLowerCase())
              ),
            ];
            setPackages(mergedManual);
            setUsingSampleFixture(false);
          }
          setGenerationRequired(false);
        } else if (rows.length > 0) {
          searchCacheRef.current.set(cacheKey, { packages: rows, generationRequired: false });
          setPackages(rows);
          if (pollCountRef.current === 0) {
            setFilters(createInitialFilters());
          }
          setUsingSampleFixture(false);
          setGenerationRequired(false);
          if (res.data?.generationStatus === 'in_progress' && pollCountRef.current < 8) {
            pollCountRef.current += 1;
            setTimeout(() => {
              if (!signal?.aborted) setPollTick((t) => t + 1);
            }, 2200);
          } else {
            pollCountRef.current = 0;
          }
        } else if (res.data?.generationStatus === 'in_progress' && pollCountRef.current < 8) {
          pollCountRef.current += 1;
          setTimeout(() => {
            if (!signal?.aborted) setPollTick((t) => t + 1);
          }, 2200);
          return;
        } else if (res.data?.generationStatus === 'rate_limited' || res.data?.generationStatus === 'generation_failed') {
          setPackages([]);
          setUsingSampleFixture(false);
          setGenerationRequired(true);
          setError('We are currently busy planning trips for this destination. Please retry in a moment.');
        } else {
          setPackages([]);
          setUsingSampleFixture(false);
          setGenerationRequired(Boolean(res.data?.generationRequired ?? true));
        }
      } catch (err) {
        if (err.name !== 'CanceledError' && seq === searchSeqRef.current && !manualList) {
          setError(err.message || 'Unable to load trip packages.');
        }
      } finally {
        if (seq === searchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [destination, travelDate, countryParam, countryCodeParam, locationTypeParam, locationIdParam, demoMode]
  );

  useEffect(() => {
    if (!editModalOpen) return undefined;
    const trimmed = editDest.trim();
    if (trimmed.length < 2) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .get('/destinations/suggestions', {
          params: { q: trimmed },
          signal: controller.signal,
        })
        .then((res) => {
          setRemoteEditSuggestions((res.data?.data || []).slice(0, 10));
        })
        .catch(() => {});
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [editDest, editModalOpen]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchResults(controller.signal, false));
    return () => controller.abort();
  }, [fetchResults, pollTick]);

  useEffect(() => {
    if (!loading) return undefined;
    const timer = setTimeout(() => setLoadingPhaseTwo(true), 2200);
    return () => clearTimeout(timer);
  }, [loading]);

  // Body scroll lock, focus trap, Escape key & focus restoration ONLY when dialog/drawer is open
  const anyDialogOpen =
    editModalOpen || mobileFilterOpen || Boolean(activeMobileChip) || Boolean(selectedPackage);
  useEffect(() => {
    if (!anyDialogOpen) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      const container = modalCardRef.current;
      if (!container) return;
      const focusable = container.querySelectorAll(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length) focusable[0].focus();
    }, 20);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setEditModalOpen(false);
        setMobileFilterOpen(false);
        setActiveMobileChip(null);
        setSelectedPackage(null);
        return;
      }

      if (e.key === 'Tab' && modalCardRef.current) {
        const focusable = Array.from(
          modalCardRef.current.querySelectorAll(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      lastTriggerRef.current?.focus();
    };
  }, [anyDialogOpen]);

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
      ...(editSelectedLoc?.locationId || editSelectedLoc?.id
        ? { locationId: String(editSelectedLoc.locationId || editSelectedLoc.id) }
        : {}),
      ...(editSelectedLoc?.country ? { country: editSelectedLoc.country } : {}),
      ...(editSelectedLoc?.countryCode ? { countryCode: editSelectedLoc.countryCode } : {}),
      ...(editSelectedLoc?.locationType ? { locationType: editSelectedLoc.locationType } : {}),
      travelDate: editDate,
      adults: String(safeAdults),
      children: String(safeChildren),
      ...(safeInfants > 0 ? { infants: String(safeInfants) } : {}),
      style: editStyle || 'Any style',
    });

    setFilters(createInitialFilters());
    setEditModalOpen(false);
    const hasLocalManual = Boolean(
      resolveManualPackages(editDest.trim(), editSelectedLoc?.locationId || editSelectedLoc?.id)
    );
    if (!hasLocalManual) {
      setLoading(true);
    }
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredAndSorted = useMemo(() => {
    const filtered = packages.filter((pkg) => {
      if (filters.minPrice !== null && pkg.pricePerPerson < filters.minPrice) {
        return false;
      }
      if (filters.maxPrice !== null && pkg.pricePerPerson > filters.maxPrice) {
        return false;
      }

      if (filters.minNights !== null && filters.maxNights !== null) {
        if (pkg.actualNights < filters.minNights || pkg.actualNights > filters.maxNights) {
          return false;
        }
      }

      if (filters.destinations && filters.destinations.length > 0) {
        const pkgPlaces = new Set(
          [pkg.destination, ...(Array.isArray(pkg.locations) ? pkg.locations : [])]
            .map((d) => String(d || '').trim().toLowerCase())
            .filter(Boolean)
        );
        const matchesDest = filters.destinations.some((d) =>
          pkgPlaces.has(String(d || '').trim().toLowerCase())
        );
        if (!matchesDest) return false;
      }

      if (filters.flights && filters.flights.length > 0) {
        const matchesFlight = filters.flights.some((opt) =>
          opt === 'Flights Included' ? pkg.flightIncluded === true : pkg.flightIncluded === false
        );
        if (!matchesFlight) return false;
      }

      if (filters.durations.length > 0) {
        const n = pkg.actualNights;
        const matchesDuration = filters.durations.some((range) => {
          if (range === '1–2 Nights') return n >= 1 && n <= 2;
          if (range === '3–4 Nights') return n >= 3 && n <= 4;
          if (range === '5–6 Nights') return n >= 5 && n <= 6;
          if (range === '7+ Nights') return n >= 7;
          return false;
        });
        if (!matchesDuration) return false;
      }

      if (filters.starRatings.length > 0) {
        const matchesStar = filters.starRatings.some(
          (sr) => pkg.starRatingCategory === sr || (pkg.starRatings || []).includes(sr)
        );
        if (!matchesStar) return false;
      }

      if (filters.stayTransfers.length > 0) {
        const hasMatch = filters.stayTransfers.some((item) =>
          (pkg.stayTransfers || []).includes(item)
        );
        if (!hasMatch) return false;
      }

      if (filters.attractions.length > 0) {
        const hasAttraction = filters.attractions.some((a) =>
          (pkg.attractions || []).includes(a)
        );
        if (!hasAttraction) return false;
      }

      if (filters.themes.length > 0) {
        const hasTheme = filters.themes.some((t) => (pkg.themes || []).includes(t));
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
      if (sortBy === 'rating') {
        return (
          b.rating - a.rating ||
          b.reviewsCount - a.reviewsCount ||
          a.bestSellerRank - b.bestSellerRank
        );
      }
      return a.bestSellerRank - b.bestSellerRank;
    });
  }, [packages, filters, sortBy, filterConfig.nightsRange]);

  const destLower = destination.trim().toLowerCase();
  const isDubai =
    isDubaiDestination(destLower) ||
    locationIdParam === 'geo-292223' ||
    locationIdParam === 'dest-3';
  const isAbuDhabi = isAbuDhabiDestination(destLower);
  const isFujairah = isFujairahDestination(destLower);
  const isSingapore = destLower === 'singapore';
  const isThailand = destLower === 'thailand';
  const isQatar = isQatarDestination(destLower);
  const isBali = isBaliDestination(destLower);
  const isVietnam = destLower === 'vietnam';
  const titleCasedDest = String(resolvedDestName || destination || '')
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
  const displayDestination = isQatar ? 'Qatar' : isBali ? 'Bali' : titleCasedDest;
  const locationLabel = isDubai
    ? 'Dubai, UAE'
    : isAbuDhabi
      ? 'Abu Dhabi, UAE'
      : isFujairah
        ? 'Fujairah, UAE'
        : isSingapore
          ? 'Singapore'
          : isThailand
            ? 'Thailand'
            : isQatar
              ? 'Doha, Qatar'
              : isBali
                ? 'Bali, Indonesia'
                : isVietnam
                  ? 'Vietnam'
                  : destLower === 'goa'
                    ? 'Goa, India'
                    : titleCasedDest;
  const isInternational =
    isDubai ||
    isAbuDhabi ||
    isFujairah ||
    isSingapore ||
    isThailand ||
    isQatar ||
    isBali ||
    isVietnam ||
    packages.some((p) => p.region === 'international');

  const totalTravellers = adults + children + infants;
  const guestSummary = `${totalTravellers} ${totalTravellers === 1 ? 'Traveller' : 'Travellers'}`;

  const searchVisibleKey = `${destination}:${currentPageParam}`;
  const [visibleLimitState, setVisibleLimitState] = useState({ key: searchVisibleKey, limit: 12 });
  const visibleLimit = visibleLimitState.key === searchVisibleKey ? visibleLimitState.limit : 12;

  const PAGE_SIZE = 12;
  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPageParam, totalPages);
  const paginatedPackages = useMemo(() => {
    if (safePage === 1) {
      return filteredAndSorted.slice(0, visibleLimit);
    }
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(start, start + PAGE_SIZE);
  }, [filteredAndSorted, safePage, visibleLimit]);

  const setPageInUrl = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFiltersChange = (updater) => {
    setFilters(updater);
    if (currentPageParam !== 1) {
      const next = new URLSearchParams(searchParams);
      next.delete('page');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSortChange = (nextSort) => {
    setSortBy(nextSort);
    if (currentPageParam !== 1) {
      const next = new URLSearchParams(searchParams);
      next.delete('page');
      setSearchParams(next, { replace: true });
    }
  };

  const sortOptions = useMemo(
    () =>
      isBali
        ? [
            { key: 'best_seller', label: 'Popular' },
            { key: 'price_asc', label: 'Price: Low to High' },
            { key: 'price_desc', label: 'Price: High to Low' },
            { key: 'duration', label: 'Duration' },
            { key: 'rating', label: 'Rating' },
          ]
        : [
            { key: 'best_seller', label: usingSampleFixture ? 'Best Seller' : 'Recommended' },
            { key: 'price_asc', label: 'Price: Low to High' },
            { key: 'price_desc', label: 'Price: High to Low' },
            { key: 'duration', label: 'Duration' },
          ],
    [isBali, usingSampleFixture]
  );

  const origin = searchParams.get('origin') || '';
  const mobileRouteLabel = origin ? `${origin} to ${destination}` : locationLabel;
  const mobilePartyLabel = `${adults} Adult${adults === 1 ? '' : 's'}${
    children > 0 ? `, ${children} Child${children === 1 ? '' : 'ren'}` : ''
  }`;

  const handleMobileBack = () => {
    if (location.key !== 'default' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const scrollToResultsAfterApply = () => {
    setActiveMobileChip(null);
    setMobileFilterOpen(false);
    setTimeout(() => {
      resultsTopAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const heroImageUrl = resolveDestinationHeroImage(destination);
  const editHeroImageUrl = resolveDestinationHeroImage(editDest || destination);
  const showSampleNotice = usingSampleFixture && !error;

  return (
    <div className={`voy-results-page ${isBali ? 'voy-results-page--bali' : ''}`} ref={pageRootRef}>
      {/* Mobile-only Sticky Header (<= 730px) */}
      <div className="voy-mobile-sticky-header" ref={mobileStickyRef}>
        <div className="voy-mobile-summary-pill">
          <button
            type="button"
            className="voy-mobile-back-btn"
            aria-label="Go back"
            onClick={handleMobileBack}
          >
            <ArrowLeft size={19} />
          </button>

          <div className="voy-mobile-summary-center">
            <strong className="voy-mobile-route-text">{mobileRouteLabel}</strong>
            <span className="voy-mobile-meta-text">
              {formatMobileDateWithWeekday(travelDate)} · {mobilePartyLabel}
            </span>
          </div>

          <span className="voy-mobile-pill-divider" aria-hidden="true" />

          <button
            type="button"
            className="voy-mobile-edit-btn"
            onClick={(e) => openEditSearch(e.currentTarget)}
          >
            <Pencil size={15} aria-hidden="true" />
            <span>Edit</span>
          </button>
        </div>

        <div className="voy-mobile-chips-rail" role="region" aria-label="Sort and filter options">
          <button
            type="button"
            className={`voy-mobile-chip ${sortBy !== 'best_seller' ? 'is-active' : ''}`}
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setActiveMobileChip('sort');
            }}
          >
            <ArrowUpDown size={14} aria-hidden="true" />
            <span>Sort</span>
          </button>

          <button
            type="button"
            className={`voy-mobile-chip ${
              filters.stayTransfers.length > 0 || filters.attractions.length > 0 ? 'is-active' : ''
            }`}
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setMobileFilterOpen(true);
            }}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Filters</span>
          </button>

          <button
            type="button"
            className={`voy-mobile-chip ${
              filters.minPrice > filterConfig.minPrice || filters.maxPrice < filterConfig.maxPrice
                ? 'is-active'
                : ''
            }`}
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setActiveMobileChip('budget');
            }}
          >
            <IndianRupee size={14} aria-hidden="true" />
            <span>Budget</span>
          </button>

          <button
            type="button"
            className={`voy-mobile-chip ${filters.durations.length > 0 ? 'is-active' : ''}`}
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setActiveMobileChip('duration');
            }}
          >
            <Clock size={14} aria-hidden="true" />
            <span>Duration</span>
          </button>

          <button
            type="button"
            className={`voy-mobile-chip ${filters.starRatings.length > 0 ? 'is-active' : ''}`}
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setActiveMobileChip('hotel');
            }}
          >
            <Building2 size={14} aria-hidden="true" />
            <span>Hotel Category</span>
          </button>

          <button
            type="button"
            className={`voy-mobile-chip ${filters.themes.length > 0 ? 'is-active' : ''}`}
            onClick={(e) => {
              lastTriggerRef.current = e.currentTarget;
              setActiveMobileChip('themes');
            }}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Themes</span>
          </button>
        </div>
      </div>

      {/* 1. Floating Sticky White Search Card (desktop & tablet > 730px) */}
      <div className="voy-floating-search-wrap">
        <div className="voy-results-container">
          <div className="voy-floating-search-card" ref={stickyBarRef}>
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
                <span>{guestSummary}</span>
              </span>
              <span className="voy-summary-divider" aria-hidden="true" />
              <span className="voy-summary-item">
                <Heart size={16} aria-hidden="true" />
                <span>{style}</span>
              </span>
            </div>

            <div className="voy-summary-actions-mobile">
              <button
                type="button"
                className="voy-mobile-filter-btn-bar"
                onClick={(e) => {
                  lastTriggerRef.current = e.currentTarget;
                  setMobileFilterOpen(true);
                }}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                <span>Filters</span>
              </button>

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
        </div>
      </div>

      {/* 2. Full-Width Destination Photograph Hero (Scrolls away normally) */}
      <section
        className="voy-destination-hero"
        aria-label={`${displayDestination} destination overview`}
        style={!heroImageUrl ? { background: 'linear-gradient(135deg, #003437 0%, #00484b 55%, #006669 100%)' } : undefined}
      >
        {heroImageUrl && (
          <img
            src={heroImageUrl}
            alt={`${displayDestination} scenic view`}
            className="voy-destination-hero-img"
            loading="eager"
            decoding="async"
          />
        )}
        <div className="voy-destination-hero-gradient" aria-hidden="true" />
        <div className="voy-results-container">
          <div className="voy-destination-hero-content">
            <nav className="voy-results-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link>
              <span aria-hidden="true">›</span>
              <Link to="/tour-packages">Packages</Link>
              {isInternational && (
                <>
                  <span aria-hidden="true">›</span>
                  <Link to="/destinations?region=international">International</Link>
                </>
              )}
              <span aria-hidden="true">›</span>
              <span aria-current="page">{displayDestination} Tour Packages</span>
            </nav>

            <h1 className="voy-results-title">
              {displayDestination} Tour Packages ({filteredAndSorted.length}{' '}
              {filteredAndSorted.length === 1 ? 'Package' : 'Packages'} Found)
            </h1>
            <p className="voy-results-subtitle">
              {getResultsSubtitle(destination, style, safePage)}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Main Centered Results Area */}
      <div
        ref={resultsTopAnchorRef}
        className={`voy-results-container voy-results-scroll-anchor ${
          showSampleNotice ? 'voy-results-after-notice' : 'voy-results-overlap'
        }`}
      >
        {showSampleNotice && (
          <div className="voy-results-sample-note" role="status">
            Showing sample preview packages for {displayDestination}. Final durations, flight origins, and pricing are verified on booking.
          </div>
        )}

        <div className="voy-results-layout">
          <aside className="voy-filter-sidebar voy-filter-sidebar--desktop" aria-label="Filter Results">
            <FilterSidebarContent
              config={dynamicFilterConfig}
              filters={filters}
              setFilters={handleFiltersChange}
              onClearAll={() => handleFiltersChange(createInitialFilters())}
            />
          </aside>

          <div className="voy-results-main">
            <div className="voy-sort-bar">
              {isBali ? (
                <div className="voy-bali-toolbar">
                  <div className="voy-bali-tab is-active">
                    All Packages ({filteredAndSorted.length})
                  </div>
                  <div className="voy-bali-sort-wrap">
                    <label htmlFor="voy-bali-sort-select">Sorted By</label>
                    <select
                      id="voy-bali-sort-select"
                      value={sortBy}
                      onChange={(e) => handleSortChange(e.target.value)}
                    >
                      {sortOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="voy-sort-left">
                  <span className="voy-sort-label">Sort by:</span>
                  <div className="voy-sort-pills" role="group" aria-label="Sort packages">
                    {sortOptions.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={`voy-sort-btn ${sortBy === opt.key ? 'is-active' : ''}`}
                        onClick={() => handleSortChange(opt.key)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {loading ? (
              <div className="voy-state-box" style={{ textAlign: 'left' }}>
                <p style={{ fontWeight: 700, color: '#00484b', marginBottom: 14 }}>
                  {loadingPhaseTwo
                    ? 'Finding experiences for your journey...'
                    : `Planning your trip to ${displayDestination}...`}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      style={{
                        height: 240,
                        borderRadius: 12,
                        background: 'linear-gradient(90deg, #f0f2f1 25%, #e6eae9 50%, #f0f2f1 75%)',
                        border: '1px solid #e2e5e4',
                      }}
                    />
                  ))}
                </div>
              </div>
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
                <h3>
                  {generationRequired && packages.length === 0
                    ? `No curated packages available for ${displayDestination} yet`
                    : 'No packages match your active filters'}
                </h3>
                <p>
                  {generationRequired && packages.length === 0
                    ? 'Try another destination or edit your search above.'
                    : `Reset your filters to view all available packages for ${displayDestination}.`}
                </p>
                <button
                  type="button"
                  className="btn-teal"
                  onClick={() => handleFiltersChange(createInitialFilters())}
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                <div className="voy-results-grid">
                  {paginatedPackages.map((pkg, cardIdx) => {
                    const estPartyTotal = Number(pkg.pricePerPerson) * totalTravellers;
                    const qp = new URLSearchParams({
                      destination: pkg.destination || displayDestination,
                      travelDate,
                      adults: String(adults),
                      children: String(children),
                      style,
                    });
                    const detailsUrl = `/package-details/${encodeURIComponent(pkg.id)}?${qp.toString()}`;
                    return (
                      <article
                        key={pkg.id}
                        className={`voy-result-card ${isBali ? 'voy-result-card--bali' : ''}`}
                        tabIndex={0}
                        role="button"
                        aria-label={`View details and book ${pkg.title}`}
                        onClick={(e) => {
                          if (e.target.closest('a, button')) return;
                          window.open(detailsUrl, '_blank', 'noopener,noreferrer');
                        }}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            window.open(detailsUrl, '_blank', 'noopener,noreferrer');
                          }
                        }}
                      >
                        <div
                          className="voy-result-card-media"
                          style={
                            !pkg.image
                              ? { background: 'linear-gradient(135deg, #003437 0%, #005b59 100%)' }
                              : undefined
                          }
                        >
                          {pkg.image ? (
                            <img
                              src={pkg.image}
                              alt={pkg.title}
                              loading={cardIdx < 4 ? 'eager' : 'lazy'}
                              decoding="async"
                              style={pkg.objectPosition ? { objectPosition: pkg.objectPosition } : undefined}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const panel = e.currentTarget.parentElement?.querySelector('.voy-card-route-fallback');
                                if (panel) panel.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div
                            className="voy-card-route-fallback"
                            style={{
                              display: pkg.image ? 'none' : 'flex',
                              flexDirection: 'column',
                              justifyContent: 'flex-end',
                              width: '100%',
                              height: '100%',
                              padding: '16px',
                              color: '#ffffff',
                              background: 'linear-gradient(135deg, #003437 0%, #005b59 100%)',
                              boxSizing: 'border-box',
                            }}
                          >
                            <span style={{ fontSize: '0.72rem', letterSpacing: '0.06em', textTransform: 'uppercase', opacity: 0.85 }}>
                              {pkg.destination || displayDestination}
                            </span>
                            <strong style={{ fontSize: '0.95rem', lineHeight: 1.3, marginTop: '4px' }}>
                              {pkg.routeLabel || pkg.title}
                            </strong>
                          </div>
                          <span className="voy-duration-pill">{pkg.badge}</span>
                        </div>

                        <div className="voy-result-card-body">
                          <div className="voy-mobile-title-row">
                            <h2 className="voy-result-card-title">{pkg.title}</h2>
                            <span className="voy-mobile-duration-chip">{pkg.badge}</span>
                          </div>

                          <p className="voy-mobile-location-line">
                            {pkg.destination || displayDestination}
                            {pkg.country ? `, ${pkg.country}` : ''}
                          </p>

                          {pkg.rating !== null && pkg.rating !== undefined ? (
                            <div className="voy-result-rating-row">
                              <span className="voy-rating-score">{pkg.rating.toFixed(1)}</span>
                              <span className="voy-rating-star" aria-hidden="true">
                                <Star size={13} fill="currentColor" />
                              </span>
                              <span className="voy-rating-reviews">({pkg.reviewsCount} reviews)</span>
                            </div>
                          ) : (
                            <div className="voy-result-rating-row">
                              <span className="voy-rating-reviews" style={{ color: '#00484b', fontWeight: 600 }}>
                                Suggested itinerary · {pkg.starRatingCategory}
                              </span>
                            </div>
                          )}

                          {isBali && pkg.staySummary && (
                            <p className="voy-bali-stay-summary">{pkg.staySummary}</p>
                          )}

                          {pkg.routeLabel && (
                            <p style={{ fontSize: '0.78rem', color: '#00484b', fontWeight: 500, margin: '2px 0 6px' }}>
                              {pkg.routeLabel}
                            </p>
                          )}

                          <p className="voy-result-inclusions">
                            {pkg.inclusions.join(isBali ? ' • ' : ' · ')}
                          </p>

                          {/* Mobile 2-column bulleted inclusions & teal checkmark highlights */}
                          <div className="voy-mobile-highlights-grid">
                            <ul className="voy-mobile-bullets">
                              {pkg.inclusions.slice(0, 3).map((inc, idx) => (
                                <li key={idx}>{inc}</li>
                              ))}
                            </ul>
                            <ul className="voy-mobile-checks">
                              {(pkg.themes?.length ? pkg.themes : pkg.inclusions.slice(3, 5))
                                .slice(0, 2)
                                .map((hl, idx) => (
                                  <li key={idx}>
                                    <Check size={13} aria-hidden="true" />
                                    <span>{hl}</span>
                                  </li>
                                ))}
                            </ul>
                          </div>

                          <div className={`voy-result-card-footer ${isBali ? 'voy-bali-card-footer' : ''}`}>
                            <span className="voy-mobile-view-details-label">View details</span>

                            <div className="voy-price-block">
                              <div className="voy-bali-price-line">
                                <strong className="voy-price-amount">
                                  ₹{Number(pkg.pricePerPerson).toLocaleString('en-IN')}
                                </strong>
                                <span className="voy-price-unit">
                                  {pkg.isAiGenerated ? ' est. / person' : '/ person'}
                                </span>
                              </div>
                              {isBali && (
                                <span className="voy-bali-party-total">
                                  ₹{(Number(pkg.pricePerPerson) * adults).toLocaleString('en-IN')} for{' '}
                                  {adults} {adults === 1 ? 'adult' : 'adults'}
                                </span>
                              )}
                              {isBali && pkg.extraOff && (
                                <span className="voy-bali-extra-off">
                                  Extra ₹{Number(pkg.extraOff).toLocaleString('en-IN')} off · Use Code{' '}
                                  {pkg.promoCode || 'HDFCEMI'}
                                </span>
                              )}
                              {!isBali && totalTravellers > 1 && (
                                <span className="voy-mobile-party-total">
                                  Est. ₹{estPartyTotal.toLocaleString('en-IN')} total
                                </span>
                              )}
                            </div>

                            <Link
                              to={detailsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="voy-book-cta-btn"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {pkg.isAiGenerated ? 'View Details' : 'View Details & Book'}
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {safePage === 1 && filteredAndSorted.length > visibleLimit && (
                  <div style={{ display: 'flex', justifyContent: 'center', margin: '20px 0 8px' }}>
                    <button
                      type="button"
                      className="btn-outline-teal"
                      onClick={() =>
                        setVisibleLimitState({
                          key: searchVisibleKey,
                          limit: Math.min(filteredAndSorted.length, visibleLimit + 12),
                        })
                      }
                    >
                      Load More Packages ({Math.min(12, filteredAndSorted.length - visibleLimit)} more)
                    </button>
                  </div>
                )}

                {totalPages > 1 && visibleLimit <= PAGE_SIZE && (
                  <nav className="voy-pagination-bar" aria-label="Results pagination">
                    <button
                      type="button"
                      className="voy-page-btn"
                      disabled={safePage <= 1}
                      onClick={() => setPageInUrl(safePage - 1)}
                    >
                      Previous
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        className={`voy-page-btn ${safePage === pageNum ? 'is-active' : ''}`}
                        aria-current={safePage === pageNum ? 'page' : undefined}
                        onClick={() => setPageInUrl(pageNum)}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="voy-page-btn"
                      disabled={safePage >= totalPages}
                      onClick={() => setPageInUrl(safePage + 1)}
                    >
                      Next
                    </button>
                  </nav>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Edit Search Dialog (with live destination photo banner) */}
      {editModalOpen && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => setEditModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Search"
        >
          <div
            ref={modalCardRef}
            className="voy-results-modal-card voy-edit-dialog-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close edit search"
              onClick={() => setEditModalOpen(false)}
            >
              <X size={16} />
            </button>

            <div className="voy-edit-hero-banner">
              <img src={editHeroImageUrl} alt={editDest || destination} />
              <div className="voy-edit-hero-banner-fade" aria-hidden="true" />
              <div className="voy-edit-hero-banner-title">
                <span>Edit Trip Search</span>
                <h2>{editDest.trim() || destination}</h2>
              </div>
            </div>

            <div className="voy-edit-dialog-body">
              <form className="voy-edit-form" onSubmit={handleEditSubmit}>
                <div className="voy-edit-field" style={{ position: 'relative' }}>
                  <label htmlFor="edit-destination">Destination</label>
                  <input
                    id="edit-destination"
                    type="text"
                    value={editDest}
                    onFocus={() => setEditDestOpen(true)}
                    onChange={(e) => {
                      setEditDest(e.target.value);
                      setEditSelectedLoc(null);
                      setEditDestOpen(true);
                    }}
                    autoComplete="off"
                    required
                  />
                  {editDestOpen && editDestSuggestions.length > 0 && (
                    <ul
                      role="listbox"
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 50,
                        background: '#ffffff',
                        border: '1px solid #d5dad9',
                        borderRadius: 10,
                        marginTop: 4,
                        maxHeight: 220,
                        overflowY: 'auto',
                        listStyle: 'none',
                        padding: 4,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                      }}
                    >
                      {editDestSuggestions.map((loc, idx) => (
                        <li key={loc.locationId || loc.id || idx}>
                          <button
                            type="button"
                            onClick={() => {
                              setEditSelectedLoc(loc);
                              setEditDest(loc.name);
                              setEditDestOpen(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '8px 10px',
                              border: 'none',
                              background: 'transparent',
                              cursor: 'pointer',
                              borderRadius: 8,
                              display: 'flex',
                              flexDirection: 'column',
                            }}
                          >
                            <strong style={{ fontSize: '0.88rem', color: '#171717' }}>{loc.name}</strong>
                            <span style={{ fontSize: '0.76rem', color: '#606060' }}>
                              {[loc.state, loc.country].filter(Boolean).join(', ')}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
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
                    {!TRIP_STYLES.includes(editStyle) && editStyle && (
                      <option value={editStyle}>{editStyle}</option>
                    )}
                  </select>
                </div>

                <div className="voy-edit-actions">
                  <button
                    type="button"
                    className="btn-outline-teal"
                    onClick={() => setEditModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-teal">
                    Apply
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => setMobileFilterOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Filter Results"
        >
          <div
            ref={modalCardRef}
            className="voy-results-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close filters"
              onClick={() => setMobileFilterOpen(false)}
            >
              <X size={16} />
            </button>
            <FilterSidebarContent
              config={dynamicFilterConfig}
              filters={filters}
              setFilters={handleFiltersChange}
              onClearAll={() => handleFiltersChange(createInitialFilters())}
            />
            <div className="voy-drawer-footer">
              <button
                type="button"
                className="btn-outline-teal"
                style={{ flex: 1 }}
                onClick={() => handleFiltersChange(createInitialFilters())}
              >
                Clear All
              </button>
              <button
                type="button"
                className="btn-teal"
                style={{ flex: 2 }}
                onClick={scrollToResultsAfterApply}
              >
                Apply ({filteredAndSorted.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Chip Dialogs (Sort, Budget, Duration, Hotel Category, Themes) */}
      {activeMobileChip && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => setActiveMobileChip(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Select ${activeMobileChip}`}
        >
          <div
            ref={modalCardRef}
            className="voy-results-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close dialog"
              onClick={() => setActiveMobileChip(null)}
            >
              <X size={16} />
            </button>

            {activeMobileChip === 'sort' && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', marginBottom: 14 }}>
                  Sort packages
                </h2>
                <div className="voy-checkbox-list">
                  {sortOptions.map((opt) => (
                    <label key={opt.key} className="voy-checkbox-item" style={{ padding: '6px 0' }}>
                      <input
                        type="radio"
                        name="mobile-sort"
                        checked={sortBy === opt.key}
                        onChange={() => handleSortChange(opt.key)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeMobileChip === 'budget' && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', marginBottom: 14 }}>
                  Budget (per person)
                </h2>
                <div className="voy-price-values">
                  <span>₹{filters.minPrice.toLocaleString('en-IN')}</span>
                  <span>₹{filters.maxPrice.toLocaleString('en-IN')}</span>
                </div>
                <div className="voy-dual-slider">
                  <div className="voy-slider-track" />
                  <input
                    type="range"
                    min={filterConfig.minPrice}
                    max={filterConfig.maxPrice}
                    step={filterConfig.step}
                    value={filters.minPrice}
                    aria-label="Minimum price per person"
                    className="voy-range-input"
                    onChange={(e) => {
                      const val = Math.min(Number(e.target.value), filters.maxPrice - filterConfig.step);
                      handleFiltersChange((p) => ({ ...p, minPrice: val }));
                    }}
                  />
                  <input
                    type="range"
                    min={filterConfig.minPrice}
                    max={filterConfig.maxPrice}
                    step={filterConfig.step}
                    value={filters.maxPrice}
                    aria-label="Maximum price per person"
                    className="voy-range-input"
                    onChange={(e) => {
                      const val = Math.max(Number(e.target.value), filters.minPrice + filterConfig.step);
                      handleFiltersChange((p) => ({ ...p, maxPrice: val }));
                    }}
                  />
                </div>
              </div>
            )}

            {activeMobileChip === 'duration' && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', marginBottom: 14 }}>
                  Duration
                </h2>
                <div className="voy-checkbox-list">
                  {(filterConfig.durations || DURATION_OPTIONS).map((opt) => (
                    <label key={opt} className="voy-checkbox-item" style={{ padding: '4px 0' }}>
                      <input
                        type="checkbox"
                        checked={filters.durations.includes(opt)}
                        onChange={() =>
                          handleFiltersChange((p) => ({
                            ...p,
                            durations: p.durations.includes(opt)
                              ? p.durations.filter((x) => x !== opt)
                              : [...p.durations, opt],
                          }))
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeMobileChip === 'hotel' && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', marginBottom: 14 }}>
                  Hotel Category
                </h2>
                <div className="voy-checkbox-list">
                  {filterConfig.starRatings.map((opt) => (
                    <label key={opt} className="voy-checkbox-item" style={{ padding: '4px 0' }}>
                      <input
                        type="checkbox"
                        checked={filters.starRatings.includes(opt)}
                        onChange={() =>
                          handleFiltersChange((p) => ({
                            ...p,
                            starRatings: p.starRatings.includes(opt)
                              ? p.starRatings.filter((x) => x !== opt)
                              : [...p.starRatings, opt],
                          }))
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {activeMobileChip === 'themes' && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', marginBottom: 14 }}>
                  Themes
                </h2>
                <div className="voy-checkbox-list">
                  {filterConfig.themes.map((opt) => (
                    <label key={opt} className="voy-checkbox-item" style={{ padding: '4px 0' }}>
                      <input
                        type="checkbox"
                        checked={filters.themes.includes(opt)}
                        onChange={() =>
                          handleFiltersChange((p) => ({
                            ...p,
                            themes: p.themes.includes(opt)
                              ? p.themes.filter((x) => x !== opt)
                              : [...p.themes, opt],
                          }))
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="voy-drawer-footer">
              <button
                type="button"
                className="btn-outline-teal"
                style={{ flex: 1 }}
                onClick={() => {
                  if (activeMobileChip === 'sort') handleSortChange('best_seller');
                  if (activeMobileChip === 'budget') {
                    handleFiltersChange((p) => ({
                      ...p,
                      minPrice: filterConfig.minPrice,
                      maxPrice: filterConfig.maxPrice,
                    }));
                  }
                  if (activeMobileChip === 'duration') handleFiltersChange((p) => ({ ...p, durations: [] }));
                  if (activeMobileChip === 'hotel') handleFiltersChange((p) => ({ ...p, starRatings: [] }));
                  if (activeMobileChip === 'themes') handleFiltersChange((p) => ({ ...p, themes: [] }));
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn-teal"
                style={{ flex: 2 }}
                onClick={scrollToResultsAfterApply}
              >
                Apply ({filteredAndSorted.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Details & Book Dialog */}
      {selectedPackage && (
        <div
          className="voy-results-modal-backdrop"
          onClick={() => setSelectedPackage(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selectedPackage.title}
        >
          <div
            ref={modalCardRef}
            className="voy-results-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="voy-modal-close-btn"
              aria-label="Close package details"
              onClick={() => setSelectedPackage(null)}
            >
              <X size={16} />
            </button>
            <img
              src={selectedPackage.image}
              alt={selectedPackage.title}
              style={{
                width: '100%',
                aspectRatio: '16 / 9',
                objectFit: 'cover',
                borderRadius: 10,
                marginBottom: 14,
              }}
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
              <div><strong>Destination:</strong> {displayDestination}</div>
              <div><strong>Travel date:</strong> {formatDisplayDate(travelDate)}</div>
              <div><strong>Guests:</strong> {guestSummary}</div>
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
                disabled={selectedPackage.isSample}
                onClick={() => {
                  if (selectedPackage.isSample) return;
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
                {selectedPackage.isSample ? 'View details' : 'Proceed to book'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TripResults;
