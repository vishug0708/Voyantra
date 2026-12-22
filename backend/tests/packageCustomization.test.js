import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateServerPackageQuote,
  createBookingDraft,
} from '../services/packageCustomizationService.js';

test('Server quote calculates base, multi-hotel room upgrades, vehicle capacity, deduplicated activities, and 5% GST', () => {
  const quote = calculateServerPackageQuote({
    basePricePerPerson: 18499,
    adults: 2,
    children: 0,
    durationNights: 4,
    hotelStays: [
      { id: 'stay-1', nights: 2, defaultRoomId: 'classic-queen' },
      { id: 'stay-2', nights: 2, defaultRoomId: 'garden-twin' },
    ],
    selectedRooms: {
      'stay-1': 'premier-balcony', // +1400 * 1 room * 2 nights = 2800
      'stay-2': 'garden-twin', // +0
    },
    selectedVehicleId: 'premium-suv', // +2400 * 1 vehicle
    selectedActivities: [
      { id: 'act-1', price: 1850, pricingType: 'per_person' }, // 1850 * 2 = 3700
      { id: 'act-1', price: 1850, pricingType: 'per_person' }, // duplicate ignored
    ],
  });

  assert.equal(quote.basePackageCost, 36998);
  assert.equal(quote.roomUpgradeCost, 2800);
  assert.equal(quote.vehicleUpgradeCost, 2400);
  assert.equal(quote.activitiesCost, 3700);
  assert.equal(quote.subtotalBeforeDiscount, 45898);
  assert.equal(quote.taxesAmount, Math.round(45898 * 0.05));
  assert.equal(quote.finalTotal, 45898 + quote.taxesAmount);
});

test('Vehicle count scales automatically when party exceeds vehicle capacity', () => {
  const quote = calculateServerPackageQuote({
    basePricePerPerson: 10000,
    adults: 4,
    children: 0,
    durationNights: 2,
    hotelStays: [{ id: 'stay-1', nights: 2, defaultRoomId: 'classic-queen' }],
    selectedRooms: { 'stay-1': 'classic-queen' },
    selectedVehicleId: 'ac-sedan', // capacity 3 -> requires 2 vehicles for 4 pax
    selectedActivities: [],
  });

  assert.equal(quote.roomsNeeded, 2);
  assert.equal(quote.vehiclesRequired, 2);
});

test('Mismatched hotel nights throws operational 400 error', () => {
  assert.throws(
    () =>
      calculateServerPackageQuote({
        basePricePerPerson: 15000,
        adults: 2,
        children: 0,
        durationNights: 4,
        hotelStays: [{ id: 'stay-1', nights: 3, defaultRoomId: 'classic-queen' }],
      }),
    /do not match package duration/
  );
});

test('Preview-only sample packages block reservation draft creation', async () => {
  await assert.rejects(
    () =>
      createBookingDraft({
        userId: 1,
        packageKey: 'dubai-01',
        packageTitle: 'Dubai Highlights Express',
        destination: 'Dubai',
        travelDate: '2027-11-15',
        durationDays: 4,
        durationNights: 3,
        isSample: true,
        customization: {},
        quote: { adults: 2, children: 0, finalTotal: 100000 },
      }),
    /preview fixture/i
  );
});
