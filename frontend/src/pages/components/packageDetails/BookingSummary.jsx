import { useState } from 'react';
import {
  Calendar,
  Download,
  Pencil,
  RotateCcw,
  Tag,
  Users,
} from 'lucide-react';
import { formatCalendarDate } from '../../../utils/packageDetails/itineraryGenerator';
import { formatINR } from '../../../utils/packageDetails/pricingCalculator';

const BookingSummary = ({
  packageData,
  travelDate,
  adults,
  children,
  pricing,
  couponInput,
  onCouponInputChange,
  onApplyCoupon,
  onRemoveCoupon,
  onChangeDate,
  onChangeTravellers,
  onResetAll,
  onBookNow,
  onDownloadItinerary,
  isSubmittingBooking = false,
  allowPreviewTestCheckout = false,
  todayIso,
}) => {
  const [editingDate, setEditingDate] = useState(false);
  const [editingTravellers, setEditingTravellers] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(true);
  const isBookable = !packageData.isSample || allowPreviewTestCheckout;

  return (
    <aside className="voy-pd-summary-card" aria-label="Booking summary">
      <div className="voy-pd-summary-price-head">
        <div>
          <span className="voy-pd-summary-from">Base package from</span>
          <div className="voy-pd-summary-base">
            <strong>{formatINR(packageData.pricePerPerson)}</strong>
            <span>/ adult</span>
          </div>
        </div>
        {packageData.isSample && (
          <span className="voy-pd-sample-pill">
            {allowPreviewTestCheckout ? 'Sandbox Test Mode' : 'Preview Plan'}
          </span>
        )}
      </div>

      <div className="voy-pd-summary-controls">
        <div className="voy-pd-summary-row-box">
          <div>
            <span className="voy-pd-ctrl-label">
              <Calendar size={13} /> Travel Date
            </span>
            <strong>{formatCalendarDate(travelDate)}</strong>
          </div>
          <button
            type="button"
            className="voy-pd-inline-edit-btn"
            onClick={() => setEditingDate((v) => !v)}
          >
            <Pencil size={12} /> {editingDate ? 'Done' : 'Change'}
          </button>
        </div>

        {editingDate && (
          <div className="voy-pd-inline-popover">
            <label htmlFor="pd-summary-date">Select departure date</label>
            <input
              id="pd-summary-date"
              type="date"
              min={todayIso}
              value={travelDate}
              onChange={(e) => {
                if (e.target.value >= todayIso) {
                  onChangeDate(e.target.value);
                }
              }}
            />
          </div>
        )}

        <div className="voy-pd-summary-row-box">
          <div>
            <span className="voy-pd-ctrl-label">
              <Users size={13} /> Travellers &amp; Rooms
            </span>
            <strong>
              {adults} {adults === 1 ? 'Adult' : 'Adults'}
              {children > 0 ? `, ${children} ${children === 1 ? 'Child' : 'Children'}` : ''} ·{' '}
              {pricing.roomsNeeded} {pricing.roomsNeeded === 1 ? 'Room' : 'Rooms'}
            </strong>
          </div>
          <button
            type="button"
            className="voy-pd-inline-edit-btn"
            onClick={() => setEditingTravellers((v) => !v)}
          >
            <Pencil size={12} /> {editingTravellers ? 'Done' : 'Edit'}
          </button>
        </div>

        {editingTravellers && (
          <div className="voy-pd-inline-popover voy-pd-travellers-edit">
            <div>
              <label htmlFor="pd-edit-adults">Adults (12+)</label>
              <input
                id="pd-edit-adults"
                type="number"
                min={1}
                max={12}
                value={adults}
                onChange={(e) => onChangeTravellers(Math.max(1, Number(e.target.value) || 1), children)}
              />
            </div>
            <div>
              <label htmlFor="pd-edit-children">Children (2–11)</label>
              <input
                id="pd-edit-children"
                type="number"
                min={0}
                max={10}
                value={children}
                onChange={(e) => onChangeTravellers(adults, Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>
        )}
      </div>

      <div className="voy-pd-summary-selections">
        <div>
          <span>Selected Stays</span>
          <ul>
            {pricing.roomBreakdown.map((rb) => (
              <li key={rb.stayId}>
                <span>
                  {rb.hotelName} ({rb.nights}N)
                </span>
                <strong>{rb.roomName}</strong>
              </li>
            ))}
          </ul>
        </div>
        <div className="voy-pd-summary-vehicle-line">
          <span>Vehicle</span>
          <strong>
            {pricing.selectedVehicleName} × {pricing.vehiclesRequired}
          </strong>
        </div>
      </div>

      <div className="voy-pd-coupon-row">
        <div className="voy-pd-coupon-input-wrap">
          <Tag size={14} aria-hidden="true" />
          <input
            type="text"
            placeholder="Promo code (e.g. FAMILY12)"
            value={couponInput}
            onChange={(e) => onCouponInputChange(e.target.value)}
            aria-label="Coupon code"
          />
        </div>
        {pricing.appliedCoupon ? (
          <button type="button" className="voy-pd-coupon-btn" onClick={onRemoveCoupon}>
            Remove
          </button>
        ) : (
          <button type="button" className="voy-pd-coupon-btn" onClick={onApplyCoupon}>
            Apply
          </button>
        )}
      </div>

      <button
        type="button"
        className="voy-pd-breakdown-toggle"
        onClick={() => setShowBreakdown((v) => !v)}
        aria-expanded={showBreakdown}
      >
        <span>{showBreakdown ? 'Hide Price Breakdown' : 'View Price Breakdown'}</span>
      </button>

      {showBreakdown && (
        <div className="voy-pd-breakdown-list">
          <div className="voy-pd-bd-row">
            <span>
              Base ({adults} Adult{adults > 1 ? 's' : ''}
              {children > 0 ? ` + ${children} Child${children > 1 ? 'ren' : ''}` : ''})
            </span>
            <span>{formatINR(pricing.basePackageCost)}</span>
          </div>
          {pricing.roomUpgradeCost > 0 && (
            <div className="voy-pd-bd-row">
              <span>Room upgrades</span>
              <span>+{formatINR(pricing.roomUpgradeCost)}</span>
            </div>
          )}
          {pricing.vehicleUpgradeCost > 0 && (
            <div className="voy-pd-bd-row">
              <span>Vehicle upgrade (×{pricing.vehiclesRequired})</span>
              <span>+{formatINR(pricing.vehicleUpgradeCost)}</span>
            </div>
          )}
          {pricing.activitiesCost > 0 && (
            <div className="voy-pd-bd-row">
              <span>Optional activities ({pricing.activityBreakdown.length})</span>
              <span>+{formatINR(pricing.activitiesCost)}</span>
            </div>
          )}
          {pricing.discountAmount > 0 && (
            <div className="voy-pd-bd-row is-discount">
              <span>Coupon ({pricing.appliedCoupon})</span>
              <span>−{formatINR(pricing.discountAmount)}</span>
            </div>
          )}
          <div className="voy-pd-bd-row">
            <span>GST ({pricing.gstRatePercent}%)</span>
            <span>{formatINR(pricing.taxesAmount)}</span>
          </div>
        </div>
      )}

      <div className="voy-pd-summary-total-box">
        <div>
          <span>Total Estimated Price</span>
          <small>{formatINR(pricing.perPersonEstimate)} per person</small>
        </div>
        <strong>{formatINR(pricing.finalTotal)}</strong>
      </div>

      {isBookable && (
        <p className="voy-pd-advance-note">
          100% full payment at checkout: <strong>{formatINR(pricing.finalTotal)}</strong>
        </p>
      )}

      <div className="voy-pd-summary-actions">
        <button
          type="button"
          className="btn-teal voy-pd-book-btn"
          onClick={onBookNow}
          disabled={isSubmittingBooking}
        >
          {isSubmittingBooking
            ? 'Validating Quote...'
            : isBookable
              ? 'Book Now'
              : 'Review Trip Plan'}
        </button>

        <div className="voy-pd-secondary-actions">
          <button
            type="button"
            className="voy-pd-text-btn"
            onClick={onDownloadItinerary}
          >
            <Download size={14} /> Download Itinerary (PDF)
          </button>
          <button
            type="button"
            className="voy-pd-text-btn"
            onClick={onResetAll}
          >
            <RotateCcw size={14} /> Reset Customizations
          </button>
        </div>
      </div>
    </aside>
  );
};

export default BookingSummary;
