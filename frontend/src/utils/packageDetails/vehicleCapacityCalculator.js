import { VEHICLE_IMAGES } from './packageImageResolver';

export const VEHICLE_OPTIONS = [
  {
    id: 'ac-sedan',
    name: 'Private AC Sedan',
    category: 'Sedan (Dzire / Etios / Similar)',
    capacity: 3,
    luggageCapacity: '2 Medium Bags',
    isAc: true,
    isPrivate: true,
    isIncluded: true,
    upgradePerVehicle: 0,
    image: VEHICLE_IMAGES['ac-sedan'],
    highlights: ['Air conditioning', 'Private chauffeur', 'Airport & sightseeing transfers'],
  },
  {
    id: 'premium-suv',
    name: 'Premium SUV',
    category: 'SUV (Innova Crysta / Similar)',
    capacity: 5,
    luggageCapacity: '4 Large Bags',
    isAc: true,
    isPrivate: true,
    isIncluded: false,
    upgradePerVehicle: 2400,
    image: VEHICLE_IMAGES['premium-suv'],
    highlights: ['Extra legroom & luggage space', 'Captain seats', 'Private chauffeur'],
  },
  {
    id: 'executive-van',
    name: 'Executive Van',
    category: 'Tempo Traveller / Van',
    capacity: 10,
    luggageCapacity: '8 Large Bags',
    isAc: true,
    isPrivate: true,
    isIncluded: false,
    upgradePerVehicle: 4200,
    image: VEHICLE_IMAGES['executive-van'],
    highlights: ['Ideal for families & groups', 'High-roof cabin', 'Dedicated luggage bay'],
  },
];

export const calculateVehiclesRequired = (totalTravellers, capacity) => {
  const pax = Math.max(1, Number(totalTravellers) || 1);
  return Math.max(1, Math.ceil(pax / Math.max(1, Number(capacity) || 3)));
};

export const getVehicleWithRequirement = (vehicleId, adults = 2, children = 0) => {
  const totalTravellers = Math.max(1, Number(adults) || 1) + Math.max(0, Number(children) || 0);
  const vehicle = VEHICLE_OPTIONS.find((v) => v.id === vehicleId) || VEHICLE_OPTIONS[0];
  const vehiclesRequired = calculateVehiclesRequired(totalTravellers, vehicle.capacity);
  return {
    ...vehicle,
    vehiclesRequired,
    totalVehicleUpgrade: vehicle.upgradePerVehicle * vehiclesRequired,
    fitsSingleVehicle: totalTravellers <= vehicle.capacity,
  };
};
