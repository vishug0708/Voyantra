import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ArrowRight, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { DEMO_OFFERS, HERO_IMAGES, assetUrl } from '../data/catalogData';
import PageHero from './components/catalog/PageHero';
import Loader from './components/common/Loader';
import './components/catalog/CatalogShared.css';
import './Offers.css';

const mapApiOffer = (o) => {
  const isExpired = o.valid_until ? new Date(o.valid_until).getTime() < Date.now() : false;
  const discountLabel =
    o.discount_type === 'flat'
      ? `₹${Math.round(o.discount_value)} off`
      : `${Math.round(o.discount_value)}% off`;

  return {
    id: o.id,
    title: o.title,
    discountLabel,
    discountValue: Number(o.discount_value || 0),
    category: 'Tour packages',
    subtitle: o.subtitle || 'Verified Voyantra offer',
    promoCode: o.promo_code,
    minSpend: Number(o.min_booking_amount || 0),
    maxDiscount: o.max_discount ? Number(o.max_discount) : null,
    validUntil: o.valid_until ? new Date(o.valid_until).toISOString().slice(0, 10) : '2026-12-31',
    eligibility: o.subtitle || 'Valid on eligible Voyantra bookings.',
    redemptionRule: 'Server validates discount eligibility and cap prior to payment.',
    targetRoute: '/tour-packages',
    image: assetUrl('images/voyantra/offers/family.webp'),
    isExpired,
    isDemo: false,
  };
};

const Offers = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || 'all';
  const sort = searchParams.get('sort') || 'discount';
  const demoRequested = searchParams.get('demo') === '1';

  const [offers, setOffers] = useState([]);
  const [isDemoMode, setIsDemoMode] = useState(demoRequested);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [fallbackCopyOffer, setFallbackCopyOffer] = useState(null);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const lastTriggerRef = useRef(null);

  const fetchOffers = useCallback(async (signal, showLoader = false) => {
    if (showLoader) setLoading(true);
    setError('');
    try {
      if (demoRequested) {
        setOffers(DEMO_OFFERS.map((o) => ({ ...o, isDemo: true })));
        setIsDemoMode(true);
        return;
      }
      const res = await api.get('/offers', { params: { sort }, signal });
      const rows = (res.data?.data || []).map(mapApiOffer);
      if (rows.length > 0 && rows.length >= 4) {
        setOffers(rows);
        setIsDemoMode(false);
      } else {
        setOffers(DEMO_OFFERS.map((o) => ({ ...o, isDemo: true })));
        setIsDemoMode(true);
      }
    } catch (err) {
      if (err.name !== 'CanceledError') {
        setError(err.message || 'Unable to load offers.');
      }
    } finally {
      setLoading(false);
    }
  }, [demoRequested, sort]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchOffers(controller.signal, false));
    return () => controller.abort();
  }, [fetchOffers]);

  useEffect(() => {
    if (!selectedOffer && !fallbackCopyOffer) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedOffer(null);
        setFallbackCopyOffer(null);
        lastTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedOffer, fallbackCopyOffer]);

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
    const list = offers.filter((o) => {
      if (category === 'all') return true;
      return o.category.toLowerCase() === category.toLowerCase();
    });

    return [...list].sort((a, b) => {
      if (sort === 'expiry') {
        return new Date(a.validUntil).getTime() - new Date(b.validUntil).getTime();
      }
      return b.discountValue - a.discountValue;
    });
  }, [offers, category, sort]);

  const handleCopyCode = async (offer, triggerEl) => {
    if (offer.isExpired) return;
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(offer.promoCode);
      setCopiedId(offer.id);
      setLiveAnnouncement(`Copied promo code ${offer.promoCode} to clipboard.`);
      toast.success(`Copied code ${offer.promoCode}`);
      setTimeout(() => setCopiedId((prev) => (prev === offer.id ? null : prev)), 2500);
    } catch {
      lastTriggerRef.current = triggerEl;
      setFallbackCopyOffer(offer);
      setLiveAnnouncement(`Copy code manually: ${offer.promoCode}`);
    }
  };

  return (
    <div className="voy-catalog-page">
      <PageHero
        image={HERO_IMAGES.offers}
        imageAlt="Hot air balloons floating at sunrise over golden valleys"
        breadcrumbLabel="Offers"
        title="Travel offers"
        subtitle="Save on stays, tours and local experiences."
      />

      <div className="voy-catalog-container">
        <div className="sr-only" aria-live="polite">
          {liveAnnouncement}
        </div>

        {isDemoMode && !error && (
          <div className="voy-demo-banner" role="status">
            <span>Demo catalog mode — showing the 6 sample promotional deals.</span>
          </div>
        )}

        <div className="voy-toolbar-row">
          <div className="voy-toolbar-left">
            <h2 className="voy-section-heading-inline">Featured offers</h2>
            <div className="voy-pill-group" role="group" aria-label="Filter offers by category">
              {[
                { key: 'all', label: 'All' },
                { key: 'Hotels', label: 'Hotels' },
                { key: 'Tour packages', label: 'Tour packages' },
                { key: 'Local guides', label: 'Local guides' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`voy-pill-btn ${category === tab.key ? 'is-active' : ''}`}
                  onClick={() => updateParam('category', tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <select
            aria-label="Sort offers"
            className="voy-select-control"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
          >
            <option value="discount">Sort by: Highest discount</option>
            <option value="expiry">Sort by: Expiring soon</option>
          </select>
        </div>

        {loading ? (
          <Loader message="Loading travel offers..." />
        ) : error ? (
          <div className="voy-state-box">
            <h3>Could not load offers</h3>
            <p>{error}</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn-teal" onClick={() => fetchOffers()}>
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
            <h3>No offers in this category</h3>
            <p>Switch back to All offers to view available deals.</p>
            <button
              type="button"
              className="btn-teal"
              onClick={() => setSearchParams(new URLSearchParams())}
            >
              View all offers
            </button>
          </div>
        ) : (
          <div className="voy-cards-grid">
            {filtered.map((offer) => {
              const isCopied = copiedId === offer.id;
              return (
                <article
                  key={offer.id}
                  className={`voy-catalog-card ${offer.isExpired ? 'voy-offer-expired' : ''}`}
                >
                  <div className="voy-card-media">
                    <img
                      src={offer.image}
                      alt={offer.title}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="voy-badge-top-left">
                      {offer.isExpired ? 'Expired' : offer.discountLabel}
                    </span>
                  </div>

                  <div className="voy-card-body">
                    <h3 className="voy-card-title">{offer.title}</h3>
                    <p className="voy-card-sub">{offer.subtitle}</p>

                    <div className="voy-offer-coupon-row">
                      <span className="voy-coupon-code-box">{offer.promoCode}</span>
                      <div className="voy-offer-actions">
                        <button
                          type="button"
                          className="voy-copy-code-btn"
                          disabled={offer.isExpired}
                          onClick={(e) => handleCopyCode(offer, e.currentTarget)}
                        >
                          {isCopied ? (
                            <>
                              <Check size={14} /> Copied
                            </>
                          ) : (
                            'Copy code'
                          )}
                        </button>
                        <button
                          type="button"
                          className="voy-card-action-link"
                          onClick={(e) => {
                            lastTriggerRef.current = e.currentTarget;
                            setSelectedOffer(offer);
                          }}
                        >
                          <span>Terms</span>
                          <ArrowUpRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <section className="voy-redeem-section" aria-label="How to redeem">
          <h2>How to redeem</h2>
          <div className="voy-redeem-bar">
            <div className="voy-redeem-step">
              <span>01</span>
              <strong>Copy your code</strong>
            </div>
            <ArrowRight size={18} className="voy-redeem-arrow" aria-hidden="true" />
            <div className="voy-redeem-step">
              <span>02</span>
              <strong>Choose an eligible trip</strong>
            </div>
            <ArrowRight size={18} className="voy-redeem-arrow" aria-hidden="true" />
            <div className="voy-redeem-step">
              <span>03</span>
              <strong>Apply the code at checkout</strong>
            </div>
          </div>
        </section>
      </div>

      {/* Terms Modal */}
      {selectedOffer && (
        <div
          className="voy-detail-backdrop"
          onClick={() => {
            setSelectedOffer(null);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Terms for ${selectedOffer.title}`}
        >
          <div className="voy-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-detail-close"
              aria-label="Close offer terms"
              onClick={() => {
                setSelectedOffer(null);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={18} />
            </button>
            <span className="voy-detail-pill">
              {selectedOffer.promoCode} · {selectedOffer.discountLabel}
            </span>
            <h2 className="voy-detail-title">{selectedOffer.title}</h2>
            <div className="voy-terms-details-list">
              <div>
                <span>Minimum Spend</span>
                <strong>₹{Number(selectedOffer.minSpend || 0).toLocaleString('en-IN')}</strong>
              </div>
              {selectedOffer.maxDiscount && (
                <div>
                  <span>Maximum Discount Cap</span>
                  <strong>₹{Number(selectedOffer.maxDiscount).toLocaleString('en-IN')}</strong>
                </div>
              )}
              <div>
                <span>Valid Until</span>
                <strong>{selectedOffer.validUntil}</strong>
              </div>
              <div>
                <span>Eligibility</span>
                <strong>{selectedOffer.eligibility}</strong>
              </div>
              <div>
                <span>Redemption Rule</span>
                <strong>{selectedOffer.redemptionRule}</strong>
              </div>
            </div>
            <div className="voy-detail-footer">
              <button
                type="button"
                className="btn-outline-teal"
                disabled={selectedOffer.isExpired}
                onClick={(e) => handleCopyCode(selectedOffer, e.currentTarget)}
              >
                Copy {selectedOffer.promoCode}
              </button>
              <Link
                to={selectedOffer.targetRoute}
                className="btn-teal"
                onClick={() => setSelectedOffer(null)}
              >
                Browse eligible listings
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Selectable Text Fallback Modal when Clipboard Fails */}
      {fallbackCopyOffer && (
        <div
          className="voy-detail-backdrop"
          onClick={() => {
            setFallbackCopyOffer(null);
            lastTriggerRef.current?.focus();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Copy promo code manually"
        >
          <div className="voy-detail-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-detail-close"
              aria-label="Close copy dialog"
              onClick={() => {
                setFallbackCopyOffer(null);
                lastTriggerRef.current?.focus();
              }}
            >
              <X size={18} />
            </button>
            <h2 className="voy-detail-title">Copy promo code</h2>
            <p className="voy-detail-desc">
              Clipboard access is unavailable. Select and copy the code below:
            </p>
            <input
              type="text"
              readOnly
              value={fallbackCopyOffer.promoCode}
              onFocus={(e) => e.target.select()}
              className="voy-fallback-copy-input"
              aria-label="Promo code"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Offers;
