import { ROOM_TEMPLATES, calculateRoomsNeeded } from './roomCapacityCalculator';
import { getVehicleWithRequirement } from './vehicleCapacityCalculator';

export const COUPONS = {
  SUNSET15: { code: 'SUNSET15', percent: 15, maxDiscount: 12000 },
  FAMILY12: { code: 'FAMILY12', percent: 12, maxDiscount: 10000 },
  POOL10: { code: 'POOL10', percent: 10, maxDiscount: 8000 },
  ALPS10: { code: 'ALPS10', percent: 10, maxDiscount: 15000 },
  BOAT15: { code: 'BOAT15', percent: 15, maxDiscount: 6000 },
};

const GST_RATE = 0.05;

export const formatINR = (amount) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;

export const findRoomById = (roomId) => {
  const all = [...ROOM_TEMPLATES.city, ...ROOM_TEMPLATES.resort];
  return all.find((r) => r.id === roomId) || ROOM_TEMPLATES.city[0];
};

export const calculatePackagePricing = ({
  basePricePerPerson = 0,
  childPriceRate = 0.7,
  adults = 2,
  children = 0,
  hotelStays = [],
  selectedRooms = {},
  selectedVehicleId = 'ac-sedan',
  selectedActivities = [],
  couponCode = '',
  isSample = false,
}) => {
  const safeAdults = Math.max(1, Math.floor(Number(adults) || 1));
  const safeChildren = Math.max(0, Math.floor(Number(children) || 0));
  const totalTravellers = safeAdults + safeChildren;
  const safeBase = Math.max(0, Number(basePricePerPerson) || 0);

  const adultBaseCost = safeAdults * safeBase;
  const childBaseCost = Math.round(safeChildren * safeBase * childPriceRate);
  const basePackageCost = adultBaseCost + childBaseCost;

  const roomsNeeded = calculateRoomsNeeded(safeAdults, safeChildren, 2);

  let roomUpgradeCost = 0;
  const roomBreakdown = [];
  for (const stay of hotelStays) {
    const chosenRoomId = selectedRooms[stay.id] || stay.defaultRoomId || 'classic-queen';
    const room = findRoomById(chosenRoomId);
    const stayRooms = Math.max(
      roomsNeeded,
      calculateRoomsNeeded(safeAdults, safeChildren, room.maxOccupancy || 2)
    );
    const stayUpgrade = (room.upgradePerRoomPerNight || 0) * stayRooms * (stay.nights || 0);
    roomUpgradeCost += stayUpgrade;
    roomBreakdown.push({
      stayId: stay.id,
      hotelName: stay.hotelName,
      nights: stay.nights,
      roomId: room.id,
      roomName: room.name,
      roomsCount: stayRooms,
      upgradePerRoomPerNight: room.upgradePerRoomPerNight || 0,
      totalUpgrade: stayUpgrade,
    });
  }

  const vehicleInfo = getVehicleWithRequirement(selectedVehicleId, safeAdults, safeChildren);
  const vehicleUpgradeCost = vehicleInfo.totalVehicleUpgrade;

  const seenActivityIds = new Set();
  let activitiesCost = 0;
  const activityBreakdown = [];
  for (const act of selectedActivities) {
    if (!act?.id || seenActivityIds.has(act.id)) continue;
    seenActivityIds.add(act.id);
    const unitPrice = Math.max(0, Number(act.price) || 0);
    const lineTotal = act.pricingType === 'per_group' ? unitPrice : unitPrice * totalTravellers;
    activitiesCost += lineTotal;
    activityBreakdown.push({
      id: act.id,
      name: act.name,
      dayNumber: act.dayNumber,
      pricingType: act.pricingType || 'per_person',
      unitPrice,
      lineTotal,
    });
  }

  const subtotalBeforeDiscount = basePackageCost + roomUpgradeCost + vehicleUpgradeCost + activitiesCost;

  let discountAmount = 0;
  let appliedCoupon = null;
  const cleanCode = String(couponCode || '').trim().toUpperCase();
  if (cleanCode && COUPONS[cleanCode]) {
    const c = COUPONS[cleanCode];
    discountAmount = Math.min(c.maxDiscount, Math.round((subtotalBeforeDiscount * c.percent) / 100));
    appliedCoupon = c.code;
  }

  const taxableAmount = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const taxesAmount = Math.round(taxableAmount * GST_RATE);
  const finalTotal = taxableAmount + taxesAmount;
  const perPersonEstimate = Math.round(finalTotal / Math.max(1, totalTravellers));

  return {
    adults: safeAdults,
    children: safeChildren,
    totalTravellers,
    roomsNeeded,
    vehiclesRequired: vehicleInfo.vehiclesRequired,
    selectedVehicleId: vehicleInfo.id,
    selectedVehicleName: vehicleInfo.name,
    basePricePerPerson: safeBase,
    childPriceRate,
    adultBaseCost,
    childBaseCost,
    basePackageCost,
    roomUpgradeCost,
    roomBreakdown,
    vehicleUpgradeCost,
    activitiesCost,
    activityBreakdown,
    subtotalBeforeDiscount,
    discountAmount,
    appliedCoupon,
    taxesAmount,
    gstRatePercent: 5,
    finalTotal,
    perPersonEstimate,
    bookingAdvance: isSample ? 0 : Math.round(finalTotal * 0.2),
    currency: 'INR',
  };
};
