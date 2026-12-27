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

const DESTINATION_ROOM_THEMES = [
  {
    match: /switzerland|interlaken|zurich|lucerne|zermatt|geneva/i,
    viewType: 'Alpine Mountain View',
    image: '/images/voyantra/hotels/alpine-hideaway.webp',
  },
  {
    match: /maldives|male|malé/i,
    viewType: 'Lagoon & Ocean View',
    image: '/images/voyantra/hotels/lagoon-house.webp',
  },
  {
    match: /bali|ubud|seminyak|nusa dua/i,
    viewType: 'Tropical Pool & Garden View',
    image: '/images/voyantra/hotels/aruna-pool-villas.webp',
  },
  {
    match: /jaipur|udaipur|jodhpur|jaisalmer|rajasthan/i,
    viewType: 'Heritage Courtyard View',
    image: '/images/voyantra/hotels/amber-haveli.webp',
  },
  {
    match: /manali|shimla|ladakh|kashmir|gangtok|queenstown|new zealand/i,
    viewType: 'Valley & Peak View',
    image: '/images/voyantra/hotels/pinecrest-lodge.webp',
  },
  {
    match: /kerala|alleppey|kochi|munnar/i,
    viewType: 'Backwater & Palm View',
    image: '/images/voyantra/stay-types/homestays.webp',
  },
];

export const calculateRoomsNeeded = (adults = 2, children = 0, maxOccupancy = 2) => {
  const total = Math.max(1, Number(adults) || 1) + Math.max(0, Number(children) || 0);
  return Math.max(1, Math.ceil(total / Math.max(1, Number(maxOccupancy) || 2)));
};

export const recommendRoomCombination = (
  rooms = [],
  adults = 2,
  children = 0,
  theme = ''
) => {
  const safeRooms = Array.isArray(rooms) && rooms.length > 0 ? rooms : ROOM_TEMPLATES.city;
  const safeAdults = Math.max(1, Number(adults) || 1);
  const safeChildren = Math.max(0, Number(children) || 0);
  const totalGuests = safeAdults + safeChildren;
  const normalizedTheme = String(theme || '').toLowerCase();
  const isHoneymoon = /honeymoon|romantic|couple/.test(normalizedTheme);
  const isFamilyOrGroup =
    safeChildren > 0 || totalGuests >= 3 || /family|friends|group/.test(normalizedTheme);

  let best = safeRooms[0];
  let bestScore = -Infinity;

  for (const room of safeRooms) {
    const maxOcc = Math.max(1, Number(room.maxOccupancy) || 2);
    const roomsCount = calculateRoomsNeeded(safeAdults, safeChildren, maxOcc);
    const capacity = roomsCount * maxOcc;
    const isValid = capacity >= totalGuests;

    let score = isValid ? 100 : -100;
    // Prefer fewer rooms while avoiding oversized upgrades unless theme calls for it
    score -= roomsCount * 20;
    if (isFamilyOrGroup) {
      if (maxOcc >= 3) score += 25;
      if (room.id === 'garden-twin' || room.id === 'skyline-suite' || room.id === 'pool-suite') {
        score += 12;
      }
    } else if (isHoneymoon) {
      if (room.id === 'premier-balcony' || room.id === 'terrace-king' || room.id === 'pool-suite') {
        score += 22;
      }
    } else if (room.isIncluded) {
      score += 15;
    }

    if (score > bestScore) {
      bestScore = score;
      best = room;
    }
  }

  const maxOccupancy = Math.max(1, Number(best?.maxOccupancy) || 2);
  const roomsCount = calculateRoomsNeeded(safeAdults, safeChildren, maxOccupancy);
  const totalCapacity = roomsCount * maxOccupancy;

  return {
    roomId: best?.id || safeRooms[0]?.id,
    roomsCount,
    maxOccupancy,
    totalGuests,
    totalCapacity,
    occupancyValid: totalCapacity >= totalGuests,
    occupancyNote: `${roomsCount} room${roomsCount > 1 ? 's' : ''} recommended for ${totalGuests} guest${totalGuests > 1 ? 's' : ''} (fits up to ${totalCapacity})`,
  };
};

export const getRoomsForHotel = (hotelStyle = 'city', options = {}) => {
  const baseRooms = ROOM_TEMPLATES[hotelStyle] || ROOM_TEMPLATES.city;
  const {
    destination = '',
    country = '',
    theme = '',
    adults = 2,
    children = 0,
  } = options || {};

  const locationText = `${destination} ${country}`.trim();
  const destTheme = DESTINATION_ROOM_THEMES.find((entry) => entry.match.test(locationText));
  const recommendation = recommendRoomCombination(baseRooms, adults, children, theme);

  return baseRooms.map((room, index) => {
    const useDestImage = destTheme && index === baseRooms.length - 1;
    const viewType = destTheme
      ? destTheme.viewType
      : room.isIncluded
      ? 'City / Courtyard View'
      : 'Panoramic View';

    return {
      ...room,
      image: useDestImage ? destTheme.image : room.image,
      viewType,
      isIllustrativeImage: true,
      isRecommended: room.id === recommendation.roomId,
      recommendedNote: room.id === recommendation.roomId ? recommendation.occupancyNote : '',
    };
  });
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
