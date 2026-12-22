import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react';
import { HERO_IMAGES } from '../../../data/catalogData';

const PackageGallery = ({ gallery = [], title = 'Package gallery' }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef(null);

  const safeGallery = gallery.length
    ? gallery
    : [{ url: HERO_IMAGES.tourPackages, alt: title, caption: title }];

  const openAt = (idx) => {
    setActiveIndex(idx);
    setLightboxOpen(true);
  };

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setActiveIndex((i) => (i + 1) % safeGallery.length);
      if (e.key === 'ArrowLeft') setActiveIndex((i) => (i - 1 + safeGallery.length) % safeGallery.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, safeGallery.length]);

  const handleTouchStart = (e) => {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    if (dx > 45) setActiveIndex((i) => (i - 1 + safeGallery.length) % safeGallery.length);
    if (dx < -45) setActiveIndex((i) => (i + 1) % safeGallery.length);
    touchStartX.current = null;
  };

  const extraCount = Math.max(0, safeGallery.length - 3);

  return (
    <>
      <div className="voy-pd-gallery" aria-label="Package photo gallery">
        <button
          type="button"
          className="voy-pd-gallery-main"
          onClick={() => openAt(0)}
          aria-label={`View ${title} primary photo`}
        >
          <img
            src={safeGallery[0].url}
            alt={safeGallery[0].alt}
            onError={(e) => {
              if (e.currentTarget.dataset.fb) return;
              e.currentTarget.dataset.fb = '1';
              e.currentTarget.src = HERO_IMAGES.tourPackages;
            }}
          />
        </button>

        <div className="voy-pd-gallery-side">
          {[1, 2].map((slotIdx) => {
            const item = safeGallery[slotIdx] || safeGallery[0];
            const isLastWithMore = slotIdx === 2 && extraCount > 0;
            return (
              <button
                key={slotIdx}
                type="button"
                className="voy-pd-gallery-thumb"
                onClick={() => openAt(Math.min(slotIdx, safeGallery.length - 1))}
                aria-label={`Open photo ${slotIdx + 1} of ${safeGallery.length}`}
              >
                <img
                  src={item.url}
                  alt={item.alt}
                  loading="lazy"
                  onError={(e) => {
                    if (e.currentTarget.dataset.fb) return;
                    e.currentTarget.dataset.fb = '1';
                    e.currentTarget.src = HERO_IMAGES.tourPackages;
                  }}
                />
                {isLastWithMore && (
                  <span className="voy-pd-gallery-more">
                    <Images size={15} /> +{extraCount} photos
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {lightboxOpen && (
        <div
          className="voy-pd-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} image gallery`}
          onClick={() => setLightboxOpen(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="voy-pd-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <div className="voy-pd-lightbox-top">
              <span className="voy-pd-lightbox-counter">
                {activeIndex + 1} / {safeGallery.length}
              </span>
              <button
                type="button"
                className="voy-pd-lightbox-close"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close gallery"
              >
                <X size={20} />
              </button>
            </div>

            <div className="voy-pd-lightbox-stage">
              <button
                type="button"
                className="voy-pd-lightbox-nav is-prev"
                onClick={() => setActiveIndex((i) => (i - 1 + safeGallery.length) % safeGallery.length)}
                aria-label="Previous image"
              >
                <ChevronLeft size={24} />
              </button>
              <img
                src={safeGallery[activeIndex]?.url}
                alt={safeGallery[activeIndex]?.alt}
                onError={(e) => {
                  if (e.currentTarget.dataset.fb) return;
                  e.currentTarget.dataset.fb = '1';
                  e.currentTarget.src = HERO_IMAGES.tourPackages;
                }}
              />
              <button
                type="button"
                className="voy-pd-lightbox-nav is-next"
                onClick={() => setActiveIndex((i) => (i + 1) % safeGallery.length)}
                aria-label="Next image"
              >
                <ChevronRight size={24} />
              </button>
            </div>

            <div className="voy-pd-lightbox-thumbs">
              {safeGallery.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  className={`voy-pd-lightbox-thumb-btn ${idx === activeIndex ? 'is-active' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View image ${idx + 1}`}
                >
                  <img src={img.url} alt={img.alt} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PackageGallery;
