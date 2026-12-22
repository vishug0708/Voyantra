import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ArrowUpRight } from 'lucide-react';
import api from '../services/api';
import { cardImage } from '../voyantraCardImages.js';
import { DEMO_DESTINATIONS, HERO_IMAGES, assetUrl } from '../data/catalogData';
import PageHero from './components/catalog/PageHero';
import Loader from './components/common/Loader';
import './components/catalog/CatalogShared.css';
import './Destinations.css';

const mapApiDestination = (d) => {
  const slug = String(d.slug || d.name || '').trim().toLowerCase();
  const baseImg =
    d.image_url && d.image_url.startsWith('/images/voyantra/')
      ? assetUrl(d.image_url)
      : assetUrl(`images/voyantra/destinations/${slug === 'malé' ? 'male' : slug}.webp`);

  return {
    id: d.id,
    name: d.name,
    slug: d.slug,
    country: d.country,
    region: d.region,
    tripCount: Number(d.trip_count || 0),
    image: cardImage(`${d.name || ''} ${d.slug || ''}`, baseImg),
  };
};

const Destinations = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const region = searchParams.get('region') || 'all';
  const search = searchParams.get('q') || '';
  const demoRequested = searchParams.get('demo') === '1';

  const [records, setRecords] = useState([]);
  const [isDemoMode, setIsDemoMode] = useState(demoRequested);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDestinations = useCallback(async (signal, showLoader = false) => {
    if (showLoader) setLoading(true);
    setError('');
    try {
      if (demoRequested) {
        setRecords(DEMO_DESTINATIONS);
        setIsDemoMode(true);
        return;
      }
      const res = await api.get('/destinations', { signal });
      const apiRows = (res.data?.data || []).map(mapApiDestination);
      if (apiRows.length > 0) {
        setRecords(apiRows);
        setIsDemoMode(false);
      } else {
        setRecords(DEMO_DESTINATIONS);
        setIsDemoMode(true);
      }
    } catch (err) {
      if (err.name !== 'CanceledError') {
        setError(err.message || 'Unable to load destinations.');
      }
    } finally {
      setLoading(false);
    }
  }, [demoRequested]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchDestinations(controller.signal, false));
    return () => controller.abort();
  }, [fetchDestinations]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const counts = useMemo(() => {
    const india = records.filter((d) => d.region === 'india').length;
    const international = records.filter((d) => d.region === 'international').length;
    return { all: records.length, india, international };
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((item) => {
      if (region !== 'all' && item.region !== region) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q)
      );
    });
  }, [records, region, search]);

  return (
    <div className="voy-catalog-page">
      <PageHero
        image={HERO_IMAGES.destinations}
        imageAlt="Snow-capped Himalayan peaks with prayer flags"
        breadcrumbLabel="Destinations"
        title="Explore destinations"
        subtitle="Find your next stop in India and beyond."
      />

      <div className="voy-catalog-container">
        {isDemoMode && !error && (
          <div className="voy-demo-banner" role="status">
            <span>Demo catalog mode — showing the 12 curated sample destinations.</span>
          </div>
        )}

        <div className="voy-toolbar-row">
          <div className="voy-pill-group" role="group" aria-label="Filter destinations by region">
            <button
              type="button"
              className={`voy-pill-btn ${region === 'all' ? 'is-active' : ''}`}
              onClick={() => updateParam('region', 'all')}
            >
              All {counts.all}
            </button>
            <button
              type="button"
              className={`voy-pill-btn ${region === 'india' ? 'is-active' : ''}`}
              onClick={() => updateParam('region', 'india')}
            >
              India {counts.india}
            </button>
            <button
              type="button"
              className={`voy-pill-btn ${region === 'international' ? 'is-active' : ''}`}
              onClick={() => updateParam('region', 'international')}
            >
              International {counts.international}
            </button>
          </div>

          <div className="voy-search-input-box">
            <Search size={17} color="#6B7280" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search destinations"
              aria-label="Search destinations"
              value={search}
              onChange={(e) => updateParam('q', e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <Loader message="Loading destinations..." />
        ) : error ? (
          <div className="voy-state-box">
            <h3>Could not load destinations</h3>
            <p>{error}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-teal" onClick={() => fetchDestinations()}>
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
        ) : filtered.length === 0 ? (
          <div className="voy-state-box">
            <h3>No destinations match &ldquo;{search}&rdquo;</h3>
            <p>Try clearing your search or switching region filters.</p>
            <button
              type="button"
              className="btn-teal"
              onClick={() => setSearchParams(new URLSearchParams())}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="voy-cards-grid">
            {filtered.map((dest) => {
              const tripLabel = `${dest.tripCount} ${dest.tripCount === 1 ? 'trip' : 'trips'}`;
              return (
                <Link
                  key={dest.id}
                  to={`/tour-packages?destination=${encodeURIComponent(dest.name)}&view=all`}
                  className="voy-dest-card"
                >
                  <img
                    src={cardImage(dest.name, dest.image)}
                    alt={`${dest.name}, ${dest.country}`}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      if (e.currentTarget.dataset.fallbackApplied) return;
                      e.currentTarget.dataset.fallbackApplied = '1';
                      const recovered = cardImage(dest.name, HERO_IMAGES.destinations);
                      if (recovered && e.currentTarget.src !== recovered) {
                        e.currentTarget.src = recovered;
                      }
                    }}
                  />
                  <div className="voy-dest-card-fade" aria-hidden="true" />
                  <div className="voy-dest-card-overlay">
                    <div>
                      <h2 className="voy-dest-card-name">{dest.name}</h2>
                      <p className="voy-dest-card-meta">
                        {dest.country} · {tripLabel}
                      </p>
                    </div>
                    <span className="voy-dest-arrow-circle" aria-hidden="true">
                      <ArrowUpRight size={16} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Destinations;
