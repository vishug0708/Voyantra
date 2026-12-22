import { ROOM_IMAGES } from './packageImageResolver';

export const ROOM_TEMPLATES = {
  city: [
    {
      id: 'classic-queen',
      name: 'Classic Queen Room',
      badge: 'Included',
      isIncluded: true,
      upgradePerRoomPerNight: 0,
      bedType: '1 Queen Bed',
      maxOccupancy: 3,
      roomSize: '260 sq.ft',
      image: ROOM_IMAGES['classic-queen'],
      amenities: ['Free Wi-Fi', 'Air conditioning', 'Smart TV', 'Private bathroom'],
      description: 'Comfortable city-view room included in the base package with modern essentials.',
    },
    {
      id: 'premier-balcony',
      name: 'Premier Balcony Room',
      badge: 'Upgrade',
      isIncluded: false,
      upgradePerRoomPerNight: 1400,
      bedType: '1 King Bed',
      maxOccupancy: 3,
      roomSize: '340 sq.ft',
      image: ROOM_IMAGES['premier-balcony'],
      amenities: ['Private balcony', 'Lounge seating', 'Tea & coffee maker', 'Free Wi-Fi'],
      description: 'Spacious corner room with private balcony and expanded lounge seating.',
    },
    {
      id: 'skyline-suite',
      name: 'Skyline Suite',
      badge: 'Luxury Upgrade',
      isIncluded: false,
      upgradePerRoomPerNight: 2750,
      bedType: '1 King Bed + Sofa',
      maxOccupancy: 4,
      roomSize: '510 sq.ft',
      image: ROOM_IMAGES['skyline-suite'],
      amenities: ['Separate living area', 'Panoramic view', 'Mini refrigerator', 'Bathtub'],
      description: 'Top-floor suite with dedicated living space and panoramic skyline views.',
    },
  ],
  resort: [
    {
      id: 'garden-twin',
      name: 'Garden Twin Room',
      badge: 'Included',
      isIncluded: true,
      upgradePerRoomPerNight: 0,
      bedType: '2 Twin Beds',
      maxOccupancy: 3,
      roomSize: '290 sq.ft',
      image: ROOM_IMAGES['garden-twin'],
      amenities: ['Garden view', 'Free Wi-Fi', 'Air conditioning', 'Rain shower'],
      description: 'Serene garden-facing room surrounded by lush resort landscaping.',
    },
    {
      id: 'terrace-king',
      name: 'Terrace King Room',
      badge: 'Upgrade',
      isIncluded: false,
      upgradePerRoomPerNight: 1400,
      bedType: '1 King Bed',
      maxOccupancy: 3,
      roomSize: '370 sq.ft',
      image: ROOM_IMAGES['terrace-king'],
      amenities: ['Private terrace', 'King-size bed', 'Tea & coffee maker', 'Hair dryer'],
      description: 'Upgraded resort room opening onto a private sit-out terrace.',
    },
    {
      id: 'pool-suite',
      name: 'Private Pool Suite',
      badge: 'Luxury Upgrade',
      isIncluded: false,
      upgradePerRoomPerNight: 2750,
      bedType: '1 King Bed',
      maxOccupancy: 4,
      roomSize: '580 sq.ft',
      image: ROOM_IMAGES['pool-suite'],
      amenities: ['Private plunge pool', 'Lounge deck', 'Mini refrigerator', 'Spa bath'],
      description: 'Exclusive villa-style suite with private plunge pool and sun loungers.',
    },
  ],
};

export const getRoomsForHotel = (hotelStyle = 'city') => {
  return ROOM_TEMPLATES[hotelStyle] || ROOM_TEMPLATES.city;
};

export const calculateRoomsNeeded = (adults = 2, children = 0, maxOccupancy = 2) => {
  const total = Math.max(1, Number(adults) || 1) + Math.max(0, Number(children) || 0);
  return Math.max(1, Math.ceil(total / Math.max(1, Number(maxOccupancy) || 2)));
};

export const validateRoomSelectionForStay = (roomOption, adults, children) => {
  const total = Math.max(1, Number(adults) || 1) + Math.max(0, Number(children) || 0);
  const roomsNeeded = calculateRoomsNeeded(adults, children, 2);
  const maxPerRoom = Number(roomOption?.maxOccupancy || 3);
  const totalCapacity = roomsNeeded * maxPerRoom;
  return {
    isValid: totalCapacity >= total,
    roomsNeeded,
    totalCapacity,
  };
};
