import { useState } from 'react';
import {
  BedDouble,
  Briefcase,
  Calendar,
  Car,
  Check,
  MapPin,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  calculateRoomsNeeded,
  getRoomsForHotel,
} from '../../../utils/packageDetails/roomCapacityCalculator';
import {
  VEHICLE_OPTIONS,
  calculateVehiclesRequired,
} from '../../../utils/packageDetails/vehicleCapacityCalculator';
import { formatCalendarDate } from '../../../utils/packageDetails/itineraryGenerator';
import { formatINR } from '../../../utils/packageDetails/pricingCalculator';

const StayAndTransfersTab = ({
  hotelStays = [],
  selectedRooms = {},
  selectedVehicleId = 'ac-sedan',
  adults = 2,
  children = 0,
  onSelectRoom,
  onSelectVehicle,
}) => {
  const [previewItem, setPreviewItem] = useState(null);
  const totalTravellers = Math.max(1, Number(adults) || 1) + Math.max(0, Number(children) || 0);
  const roomsNeeded = calculateRoomsNeeded(adults, children, 2);

  return (
    <div className="voy-pd-section-stack">
      <div className="voy-pd-card">
        <h2 className="voy-pd-section-title" style={{ marginBottom: 4 }}>
          Accommodation &amp; Vehicle Choices
        </h2>
        <p className="voy-pd-muted-meta">
          Choose your preferred rooms and transfers to personalize your journey. Room upgrades apply independently per hotel stay for{' '}
          <strong>
            {roomsNeeded} {roomsNeeded === 1 ? 'room' : 'rooms'}
          </strong>{' '}
          ({totalTravellers} {totalTravellers === 1 ? 'traveller' : 'travellers'}).
        </p>
      </div>

      {hotelStays.map((stay, stayIdx) => {
        const roomOptions = getRoomsForHotel(stay.hotelStyle);
        const activeRoomId = selectedRooms[stay.id] || stay.defaultRoomId;

        return (
          <section key={stay.id} className="voy-pd-card voy-pd-hotel-stay-card">
            <div className="voy-pd-hotel-header">
              <img
                src={stay.image}
                alt={`${stay.hotelName} representative illustration`}
                className="voy-pd-hotel-thumb"
                loading="lazy"
              />
              <div className="voy-pd-hotel-meta">
                <div className="voy-pd-hotel-title-row">
                  <span className="voy-pd-stay-badge">
                    Stay {stayIdx + 1} · {stay.nights} {stay.nights === 1 ? 'Night' : 'Nights'}
                  </span>
                  <span className="voy-pd-hotel-stars" aria-label={`${stay.starRating} star hotel`}>
                    {Array.from({ length: stay.starRating }).map((_, idx) => (
                      <Star key={idx} size={13} fill="currentColor" />
                    ))}
                  </span>
                </div>
                <h3>{stay.hotelName}</h3>
                <p className="voy-pd-hotel-loc">
                  <MapPin size={14} aria-hidden="true" /> {stay.location} · {stay.mealPlan}
                </p>
                <p className="voy-pd-hotel-dates">
                  <Calendar size={14} aria-hidden="true" /> Check-in:{' '}
                  <strong>{formatCalendarDate(stay.checkInDate)}</strong> → Checkout:{' '}
                  <strong>{formatCalendarDate(stay.checkOutDate)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="btn-outline-teal"
                onClick={() =>
                  setPreviewItem({
                    type: 'hotel',
                    title: stay.hotelName,
                    subtitle: `${stay.location} · ${stay.nights} Nights`,
                    image: stay.image,
                    description: `${stay.mealPlan}. ${stay.cancellationNote}`,
                    tags: stay.facilities,
                  })
                }
              >
                View Hotel Details
              </button>
            </div>

            <div className="voy-pd-rooms-grid">
              {roomOptions.map((room) => {
                const isSelected = activeRoomId === room.id;
                const maxOcc = Math.max(1, Number(room.maxOccupancy) || 2);
                const stayRooms = Math.max(
                  roomsNeeded,
                  calculateRoomsNeeded(adults, children, maxOcc)
                );
                const totalGuests = Math.max(1, Number(adults) || 1) + Math.max(0, Number(children) || 0);
                const totalCapacity = stayRooms * maxOcc;
                const totalStayDiff = room.upgradePerRoomPerNight * stayRooms * stay.nights;

                return (
                  <div
                    key={room.id}
                    className={`voy-pd-room-card ${isSelected ? 'is-selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="voy-pd-room-img-btn"
                      onClick={() =>
                        setPreviewItem({
                          type: 'room',
                          title: room.name,
                          subtitle: `${stay.hotelName} · ${room.bedType} · Max ${maxOcc} guests`,
                          image: room.image,
                          description: `${room.description} (Illustrative room photo)`,
                          tags: room.amenities,
                        })
                      }
                      aria-label={`Preview ${room.name} photo`}
                    >
                      <img src={room.image} alt={`${room.name} illustration`} loading="lazy" />
                      <span
                        className={`voy-pd-room-badge ${room.isIncluded ? 'is-included' : 'is-upgrade'}`}
                      >
                        {room.badge}
                      </span>
                    </button>

                    <div className="voy-pd-room-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                        <h4 style={{ margin: 0 }}>{room.name}</h4>
                        {room.isRecommended && (
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#00484b', background: '#e6f4f4', padding: '2px 7px', borderRadius: '999px', whiteSpace: 'nowrap' }}>
                            Recommended
                          </span>
                        )}
                      </div>
                      <div className="voy-pd-room-specs">
                        <span>
                          <BedDouble size={13} /> {room.bedType}
                        </span>
                        <span>
                          <Users size={13} /> Max {maxOcc} · {stayRooms} {stayRooms === 1 ? 'room' : 'rooms'} (fits {totalCapacity}/{totalGuests})
                        </span>
                        {room.viewType && <span>{room.viewType}</span>}
                        {room.roomSize && <span>{room.roomSize}</span>}
                      </div>

                      <div className="voy-pd-room-amenities">
                        {room.amenities.slice(0, 3).map((am) => (
                          <span key={am}>{am}</span>
                        ))}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: '#6b7280' }}>
                        Illustrative room photo
                      </span>

                      <div className="voy-pd-room-footer">
                        <div className="voy-pd-room-price">
                          {room.upgradePerRoomPerNight === 0 ? (
                            <strong>Included in base</strong>
                          ) : (
                            <>
                              <strong>+{formatINR(totalStayDiff)}</strong>
                              <span>
                                +{formatINR(room.upgradePerRoomPerNight)} / room / night
                              </span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          className={`voy-pd-select-btn ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => onSelectRoom(stay.id, room.id)}
                        >
                          {isSelected ? (
                            <>
                              <Check size={14} /> Selected
                            </>
                          ) : (
                            'Select Room'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="voy-pd-card">
        <h2 className="voy-pd-section-title" style={{ marginBottom: 4 }}>
          Transfers &amp; Sightseeing Vehicle
        </h2>
        <p className="voy-pd-muted-meta" style={{ marginBottom: 16 }}>
          Road vehicle for airport pickup, drop &amp; local sightseeing. Mandatory ferries, flights, and cruises remain unchanged.
        </p>

        <div className="voy-pd-vehicles-grid">
          {VEHICLE_OPTIONS.map((v) => {
            const isSelected = selectedVehicleId === v.id;
            const vehiclesRequired = calculateVehiclesRequired(totalTravellers, v.capacity);
            const totalUpgrade = v.upgradePerVehicle * vehiclesRequired;

            return (
              <div
                key={v.id}
                className={`voy-pd-vehicle-card ${isSelected ? 'is-selected' : ''}`}
              >
                <div className="voy-pd-vehicle-img-wrap">
                  <img src={v.image} alt={`${v.name} illustration`} loading="lazy" />
                  <span
                    className={`voy-pd-room-badge ${v.isIncluded ? 'is-included' : 'is-upgrade'}`}
                  >
                    {v.isIncluded ? 'Included' : 'Upgrade'}
                  </span>
                </div>
                <div className="voy-pd-vehicle-body">
                  <h4>{v.name}</h4>
                  <p className="voy-pd-vehicle-cat">{v.category}</p>
                  <div className="voy-pd-room-specs">
                    <span>
                      <Users size={13} /> Up to {v.capacity} pax
                    </span>
                    <span>
                      <Briefcase size={13} /> {v.luggageCapacity}
                    </span>
                    <span>
                      <Car size={13} /> {vehiclesRequired} {vehiclesRequired === 1 ? 'vehicle' : 'vehicles'}
                    </span>
                  </div>
                  <div className="voy-pd-room-footer">
                    <div className="voy-pd-room-price">
                      {totalUpgrade === 0 ? (
                        <strong>Included in base</strong>
                      ) : (
                        <>
                          <strong>+{formatINR(totalUpgrade)}</strong>
                          <span>
                            +{formatINR(v.upgradePerVehicle)} × {vehiclesRequired}{' '}
                            {vehiclesRequired === 1 ? 'vehicle' : 'vehicles'}
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`voy-pd-select-btn ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => onSelectVehicle(v.id)}
                    >
                      {isSelected ? (
                        <>
                          <Check size={14} /> Selected
                        </>
                      ) : (
                        'Select Vehicle'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {previewItem && (
        <div
          className="voy-pd-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.title}
          onClick={() => setPreviewItem(null)}
        >
          <div className="voy-pd-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="voy-pd-modal-close"
              onClick={() => setPreviewItem(null)}
              aria-label="Close preview"
            >
              <X size={18} />
            </button>
            <img src={previewItem.image} alt={previewItem.title} className="voy-pd-preview-img" />
            <div className="voy-pd-preview-body">
              <h3>{previewItem.title}</h3>
              <p className="voy-pd-muted-meta">{previewItem.subtitle}</p>
              <p style={{ margin: '10px 0' }}>{previewItem.description}</p>
              <div className="voy-pd-room-amenities">
                {(previewItem.tags || []).map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StayAndTransfersTab;
