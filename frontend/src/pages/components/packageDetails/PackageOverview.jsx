import { useState } from 'react';
import {
  BedDouble,
  Car,
  Check,
  ChevronDown,
  Compass,
  MapPin,
  Plane,
  ShieldCheck,
  Sparkles,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import { formatCalendarDate } from '../../../utils/packageDetails/itineraryGenerator';

const HIGHLIGHT_ICONS = {
  hotel: BedDouble,
  airport: Plane,
  vehicle: Car,
  breakfast: Utensils,
  sightseeing: Compass,
  flights: Plane,
  safari: Compass,
  cruise: Sparkles,
  island: Sparkles,
  honeymoon: Sparkles,
};

const PackageOverview = ({ overview, itineraryDays = [], onViewFullItinerary }) => {
  const [openPreviewDay, setOpenPreviewDay] = useState(1);

  return (
    <div className="voy-pd-section-stack">
      <section className="voy-pd-card">
        <h2 className="voy-pd-section-title">Package Highlights</h2>
        <div className="voy-pd-highlights-grid">
          {overview.highlights.map((h) => {
            const Icon = HIGHLIGHT_ICONS[h.key] || Sparkles;
            return (
              <div key={h.key} className="voy-pd-highlight-pill">
                <Icon size={16} aria-hidden="true" />
                <span>{h.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="voy-pd-card">
        <h2 className="voy-pd-section-title">About This Package</h2>
        <div className="voy-pd-prose">
          {overview.aboutParagraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>
      </section>

      <div className="voy-pd-two-col">
        <section className="voy-pd-card">
          <h2 className="voy-pd-section-title">Facilities</h2>
          <ul className="voy-pd-icon-list">
            {overview.facilities.map((fac) => (
              <li key={fac}>
                <ShieldCheck size={15} className="voy-pd-teal-icon" aria-hidden="true" />
                <span>{fac}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="voy-pd-card">
          <h2 className="voy-pd-section-title">Room & Stay Amenities</h2>
          <ul className="voy-pd-icon-list">
            {overview.amenities.map((am) => (
              <li key={am}>
                <Wifi size={15} className="voy-pd-teal-icon" aria-hidden="true" />
                <span>{am}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="voy-pd-card">
        <h2 className="voy-pd-section-title">Access & Connectivity</h2>
        <div className="voy-pd-access-grid">
          {overview.accessInfo.map((info) => (
            <div key={info.label} className="voy-pd-access-item">
              <span className="voy-pd-access-label">
                <MapPin size={14} aria-hidden="true" /> {info.label}
              </span>
              <p className="voy-pd-access-val">{info.value}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="voy-pd-two-col">
        <section className="voy-pd-card">
          <h2 className="voy-pd-section-title">What&apos;s Included</h2>
          <ul className="voy-pd-check-list">
            {overview.includedItems.map((item) => (
              <li key={item}>
                <span className="voy-pd-check-badge">
                  <Check size={13} aria-hidden="true" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="voy-pd-card">
          <h2 className="voy-pd-section-title">What&apos;s Excluded</h2>
          <ul className="voy-pd-cross-list">
            {overview.excludedItems.map((item) => (
              <li key={item}>
                <span className="voy-pd-cross-badge">
                  <X size={13} aria-hidden="true" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="voy-pd-card">
        <div className="voy-pd-card-header-row">
          <h2 className="voy-pd-section-title" style={{ marginBottom: 0 }}>
            Quick Itinerary Preview
          </h2>
          <button
            type="button"
            className="btn-outline-teal"
            onClick={onViewFullItinerary}
          >
            View Full Itinerary
          </button>
        </div>

        <div className="voy-pd-quick-itin-list">
          {itineraryDays.map((day) => {
            const isOpen = openPreviewDay === day.dayNumber;
            return (
              <div key={day.dayNumber} className="voy-pd-quick-itin-item">
                <button
                  type="button"
                  className="voy-pd-quick-itin-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenPreviewDay(isOpen ? null : day.dayNumber)}
                >
                  <span>
                    <strong>Day {day.dayNumber}</strong> · {formatCalendarDate(day.calendarDate)} — {day.title}
                  </span>
                  <ChevronDown
                    size={16}
                    style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                  />
                </button>
                {isOpen && (
                  <div className="voy-pd-quick-itin-body">
                    <p>{day.morning}</p>
                    <p className="voy-pd-muted-meta">
                      <strong>Stay:</strong> {day.overnightStay} · <strong>Meals:</strong> {day.meals}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default PackageOverview;
