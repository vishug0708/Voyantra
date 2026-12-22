import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, BedDouble, Utensils, Car } from 'lucide-react';
import api from '../services/api';
import { cardImage } from '../voyantraCardImages.js';
import { assetUrl, HERO_IMAGES } from '../data/catalogData';
import Loader from './components/common/Loader';

const TripResults = ({ pageTitle = 'Curated escapes' }) => {
  const [searchParams] = useSearchParams();
  const { slug } = useParams();
  const [packages, setPackages] = useState([]);
  const [loadedKey, setLoadedKey] = useState('');

  const destination = searchParams.get('destination') || slug || '';
  const category = searchParams.get('category') || '';
  const tripStyle = searchParams.get('tripStyle') || '';
  const days = searchParams.get('days') || '';
  const queryKey = `${destination}|${category}|${tripStyle}|${days}`;
  const loading = loadedKey !== queryKey;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/trips/search', {
        params: { destination, category, tripStyle, days },
        signal: controller.signal,
      })
      .then((res) => setPackages(res.data?.data || []))
      .catch(() => {})
      .finally(() => setLoadedKey(queryKey));

    return () => controller.abort();
  }, [destination, category, tripStyle, days, queryKey]);

  const heading = destination
    ? `Escapes in ${destination}`
    : category
      ? `${category} escapes`
      : pageTitle;

  return (
    <div className="voyantra-container page-section-pad">
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: '2.2rem', marginBottom: 8 }}>{heading}</h1>
        {searchParams.get('startDate') && searchParams.get('endDate') && (
          <p style={{ color: 'var(--muted-text)' }}>
            {searchParams.get('startDate')} to {searchParams.get('endDate')} •{' '}
            {searchParams.get('adults') || 2} Adults
            {tripStyle && tripStyle !== 'Any style' ? ` • ${tripStyle}` : ''}
          </p>
        )}
      </div>

      {loading ? (
        <Loader message="Searching curated packages..." />
      ) : packages.length === 0 ? (
        <div className="page-card-surface" style={{ textAlign: 'center' }}>
          <h2 style={{ marginBottom: 8 }}>No matching packages found</h2>
          <p style={{ color: 'var(--muted-text)', marginBottom: 20 }}>
            Try adjusting your destination, dates, or trip style.
          </p>
          <Link to="/" className="btn-teal">
            Back to Home
          </Link>
        </div>
      ) : (
        <div className="trending-cards-grid">
          {packages.map((pkg) => (
            <article key={pkg.id} className="trending-card">
              <div className="trending-card-media">
                <img
                  src={cardImage(
                    `${pkg.title} ${pkg.destination_name || ''}`,
                    pkg.hero_image_url && pkg.hero_image_url.startsWith('/images/voyantra/')
                      ? assetUrl(pkg.hero_image_url)
                      : assetUrl(
                          `images/voyantra/destinations/${(pkg.destination_slug || 'manali').toLowerCase()}.webp`
                        )
                  )}
                  alt={pkg.title}
                  loading="lazy"
                  onError={(e) => {
                    if (e.currentTarget.dataset.fallbackApplied) return;
                    e.currentTarget.dataset.fallbackApplied = '1';
                    e.currentTarget.src = HERO_IMAGES.tourPackages;
                  }}
                />
              </div>
              <div className="trending-card-body">
                <h3 className="trending-card-title">{pkg.title}</h3>
                <p className="trending-card-duration">
                  {pkg.duration_label} • ₹{Number(pkg.base_price).toLocaleString('en-IN')}
                </p>
                <div className="trending-inclusions-row">
                  <span className="inclusion-chip"><BedDouble size={15} /> Stay</span>
                  <span className="inclusion-chip"><Utensils size={15} /> Meals</span>
                  <span className="inclusion-chip"><Car size={15} /> Transfers</span>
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
      )}
    </div>
  );
};

export default TripResults;
