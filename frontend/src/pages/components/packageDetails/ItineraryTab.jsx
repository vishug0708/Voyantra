import { useState } from 'react';
import {
  BedDouble,
  Car,
  Check,
  ChevronDown,
  Clock,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { formatCalendarDate } from '../../../utils/packageDetails/itineraryGenerator';
import { formatINR } from '../../../utils/packageDetails/pricingCalculator';

const ItineraryTab = ({
  itineraryDays = [],
  optionalActivities = [],
  selectedActivitiesByDay = {},
  timingRequestsByDay = {},
  specialRequestsByDay = {},
  totalTravellers = 2,
  selectedVehicleName = 'Private AC Sedan',
  onAddActivity,
  onRemoveActivity,
  onTimingChange,
  onSpecialRequestChange,
  onResetDay,
  onResetAllItinerary,
}) => {
  const [expandedDays, setExpandedDays] = useState(() => ({ 1: true }));

  const toggleDay = (dayNum) => {
    setExpandedDays((prev) => ({ ...prev, [dayNum]: !prev[dayNum] }));
  };

  // Track globally selected activity IDs across all days to prevent duplicate bookings
  const allSelectedIds = new Set(
    Object.values(selectedActivitiesByDay)
      .flat()
      .map((a) => a.id)
  );

  const totalSelectedActivities = allSelectedIds.size;

  return (
    <div className="voy-pd-section-stack">
      <div className="voy-pd-card voy-pd-itin-summary-bar">
        <div>
          <h2 className="voy-pd-section-title" style={{ marginBottom: 4 }}>
            Day-by-Day Itinerary &amp; Activity Customization
          </h2>
          <p className="voy-pd-muted-meta">
            {itineraryDays.length} days planned · Vehicle: <strong>{selectedVehicleName}</strong> ·{' '}
            <strong>{totalSelectedActivities}</strong> optional{' '}
            {totalSelectedActivities === 1 ? 'experience' : 'experiences'} added
          </p>
        </div>
        <button
          type="button"
          className="btn-outline-teal"
          onClick={onResetAllItinerary}
        >
          <RotateCcw size={14} /> Restore Default Itinerary
        </button>
      </div>

      <div className="voy-pd-timeline">
        {itineraryDays.map((day) => {
          const isOpen = Boolean(expandedDays[day.dayNumber]);
          const dayActivities = selectedActivitiesByDay[day.dayNumber] || [];
          const timingVal = timingRequestsByDay[day.dayNumber] || 'Standard schedule (09:00 AM)';
          const requestVal = specialRequestsByDay[day.dayNumber] || '';
          const isDepartureDay = day.dayNumber === itineraryDays.length;

          return (
            <article key={day.dayNumber} className="voy-pd-day-card">
              <div className="voy-pd-day-marker" aria-hidden="true">
                D{day.dayNumber}
              </div>

              <div className="voy-pd-day-content">
                <button
                  type="button"
                  className="voy-pd-day-header"
                  aria-expanded={isOpen}
                  onClick={() => toggleDay(day.dayNumber)}
                >
                  <div className="voy-pd-day-header-text">
                    <span className="voy-pd-day-date">
                      Day {day.dayNumber} · {formatCalendarDate(day.calendarDate)} ·{' '}
                      <MapPin size={12} style={{ display: 'inline', verticalAlign: '-1px' }} /> {day.location}
                    </span>
                    <h3>{day.title}</h3>
                  </div>
                  <div className="voy-pd-day-header-right">
                    {dayActivities.length > 0 && (
                      <span className="voy-pd-day-addon-badge">
                        +{dayActivities.length} add-on
                      </span>
                    )}
                    <ChevronDown
                      size={18}
                      style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                    />
                  </div>
                </button>

                {isOpen && (
                  <div className="voy-pd-day-body">
                    <div className="voy-pd-day-schedule">
                      <div className="voy-pd-schedule-slot">
                        <span className="voy-pd-slot-label">Morning</span>
                        <p>{day.morning}</p>
                      </div>
                      <div className="voy-pd-schedule-slot">
                        <span className="voy-pd-slot-label">Afternoon</span>
                        <p>{day.afternoon}</p>
                      </div>
                      <div className="voy-pd-schedule-slot">
                        <span className="voy-pd-slot-label">Evening</span>
                        <p>{day.evening}</p>
                      </div>
                    </div>

                    <div className="voy-pd-day-meta-strip">
                      <span>
                        <BedDouble size={14} /> <strong>Stay:</strong> {day.overnightStay}
                      </span>
                      <span>
                        <Utensils size={14} /> <strong>Meals:</strong> {day.meals}
                      </span>
                      <span>
                        <Car size={14} /> <strong>Transfer:</strong> {day.transferDetails}
                      </span>
                    </div>

                    {dayActivities.length > 0 && (
                      <div className="voy-pd-selected-acts-box">
                        <h4>Added Optional Experiences (Day {day.dayNumber})</h4>
                        <div className="voy-pd-selected-acts-list">
                          {dayActivities.map((act) => (
                            <div key={act.id} className="voy-pd-selected-act-pill">
                              <div>
                                <strong>{act.name}</strong>
                                <span>
                                  {act.duration} · {formatINR(act.price)}{' '}
                                  {act.pricingType === 'per_group'
                                    ? 'per group'
                                    : `per person (${formatINR(act.price * totalTravellers)} total)`}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="voy-pd-remove-act-btn"
                                onClick={() => onRemoveActivity(day.dayNumber, act.id)}
                                aria-label={`Remove ${act.name}`}
                              >
                                <Trash2 size={14} /> Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!isDepartureDay && optionalActivities.length > 0 && (
                      <div className="voy-pd-optional-acts-section">
                        <h4 className="voy-pd-sub-label">
                          <Sparkles size={14} /> Optional Experiences for Day {day.dayNumber}
                        </h4>
                        <div className="voy-pd-opt-acts-grid">
                          {optionalActivities.map((act) => {
                            const selectedOnThisDay = dayActivities.some((a) => a.id === act.id);
                            const selectedOnAnotherDay =
                              !selectedOnThisDay && allSelectedIds.has(act.id);

                            return (
                              <div
                                key={act.id}
                                className={`voy-pd-opt-act-card ${selectedOnThisDay ? 'is-selected' : ''}`}
                              >
                                {act.image && (
                                  <img
                                    src={act.image}
                                    alt={act.name}
                                    className="voy-pd-opt-act-img"
                                    loading="lazy"
                                  />
                                )}
                                <div className="voy-pd-opt-act-body">
                                  <h5>{act.name}</h5>
                                  <p>{act.description}</p>
                                  <div className="voy-pd-opt-act-meta">
                                    <span>
                                      <Clock size={12} /> {act.duration}
                                    </span>
                                    <strong>
                                      {formatINR(act.price)}{' '}
                                      <small>
                                        {act.pricingType === 'per_group' ? '/ group' : '/ person'}
                                      </small>
                                    </strong>
                                  </div>
                                  {selectedOnThisDay ? (
                                    <button
                                      type="button"
                                      className="voy-pd-act-btn is-added"
                                      onClick={() => onRemoveActivity(day.dayNumber, act.id)}
                                    >
                                      <Check size={14} /> Added · Remove
                                    </button>
                                  ) : (
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        className="voy-pd-act-btn"
                                        disabled={selectedOnAnotherDay}
                                        onClick={() =>
                                          onAddActivity(day.dayNumber, {
                                            ...act,
                                            dayNumber: day.dayNumber,
                                          })
                                        }
                                      >
                                        <Plus size={14} />{' '}
                                        {selectedOnAnotherDay ? 'Added on another day' : 'Add Activity'}
                                      </button>
                                      {!selectedOnAnotherDay &&
                                        (selectedActivitiesByDay?.[day.dayNumber] || []).length > 0 && (
                                          <button
                                            type="button"
                                            className="voy-pd-act-btn"
                                            onClick={() => {
                                              const currentDayActs = selectedActivitiesByDay?.[day.dayNumber] || [];
                                              if (currentDayActs[0]) {
                                                onRemoveActivity(day.dayNumber, currentDayActs[0].id);
                                              }
                                              onAddActivity(day.dayNumber, {
                                                ...act,
                                                dayNumber: day.dayNumber,
                                              });
                                            }}
                                          >
                                            Replace
                                          </button>
                                        )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="voy-pd-day-requests-grid">
                      <div className="voy-pd-field-group">
                        <label htmlFor={`timing-day-${day.dayNumber}`}>
                          Preferred Pickup / Activity Timing
                        </label>
                        <select
                          id={`timing-day-${day.dayNumber}`}
                          value={timingVal}
                          onChange={(e) => onTimingChange(day.dayNumber, e.target.value)}
                        >
                          <option value="Standard schedule (09:00 AM)">Standard schedule (09:00 AM)</option>
                          <option value="Early morning start (07:30 AM)">Early morning start (07:30 AM)</option>
                          <option value="Relaxed late start (10:30 AM)">Relaxed late start (10:30 AM)</option>
                        </select>
                      </div>
                      <div className="voy-pd-field-group">
                        <label htmlFor={`req-day-${day.dayNumber}`}>
                          Special Request (Subject to confirmation)
                        </label>
                        <input
                          id={`req-day-${day.dayNumber}`}
                          type="text"
                          placeholder="e.g. Vegetarian meals, wheelchair access, late check-in"
                          value={requestVal}
                          onChange={(e) => onSpecialRequestChange(day.dayNumber, e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="voy-pd-day-footer-actions">
                      <button
                        type="button"
                        className="voy-pd-text-btn"
                        onClick={() => onResetDay(day.dayNumber)}
                      >
                        <RotateCcw size={13} /> Reset Day {day.dayNumber}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

export default ItineraryTab;
