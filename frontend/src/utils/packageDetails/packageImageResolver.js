import { assetUrl, HERO_IMAGES } from '../../data/catalogData';

const DESTINATION_GALLERIES = {
  goa: [
    assetUrl('images/goa/goa-01.webp'),
    assetUrl('images/goa/goa-02.webp'),
    assetUrl('images/goa/goa-03.webp'),
    assetUrl('images/goa/goa-04.webp'),
    assetUrl('images/voyantra/destinations/goa.webp'),
  ],
  dubai: [
    assetUrl('images/dubai/dubai-01.jpg'),
    assetUrl('images/dubai/dubai-02.jpg'),
    assetUrl('images/dubai/dubai-03.jpg'),
    assetUrl('images/dubai/dubai-04.jpg'),
    assetUrl('images/voyantra/destinations/dubai.webp'),
  ],
  'abu dhabi': [
    assetUrl('images/abu-dhabi/abu-dhabi-01.webp'),
    assetUrl('images/abu-dhabi/abu-dhabi-02.webp'),
    assetUrl('images/abu-dhabi/abu-dhabi-03.webp'),
    assetUrl('images/abu-dhabi/abu-dhabi-04.webp'),
  ],
  fujairah: [
    assetUrl('images/fujairah/fujairah-01.webp'),
    assetUrl('images/fujairah/fujairah-02.webp'),
    assetUrl('images/fujairah/fujairah-03.webp'),
    assetUrl('images/fujairah/fujairah-04.webp'),
  ],
  qatar: [
    assetUrl('images/qatar/qatar-01.webp'),
    assetUrl('images/qatar/qatar-02.webp'),
    assetUrl('images/qatar/qatar-03.webp'),
    assetUrl('images/qatar/qatar-04.webp'),
  ],
  doha: [
    assetUrl('images/qatar/qatar-01.webp'),
    assetUrl('images/qatar/qatar-02.webp'),
    assetUrl('images/qatar/qatar-03.webp'),
    assetUrl('images/qatar/qatar-04.webp'),
  ],
  singapore: [
    assetUrl('images/singapore/singapore-01.webp'),
    assetUrl('images/singapore/singapore-02.webp'),
    assetUrl('images/singapore/singapore-03.webp'),
    assetUrl('images/singapore/singapore-04.webp'),
  ],
  thailand: [
    assetUrl('images/thailand/thailand-01.webp'),
    assetUrl('images/thailand/thailand-02.webp'),
    assetUrl('images/thailand/thailand-03.webp'),
    assetUrl('images/thailand/thailand-04.webp'),
  ],
  vietnam: [
    assetUrl('images/vietnam/vietnam-01.webp'),
    assetUrl('images/vietnam/vietnam-02.webp'),
    assetUrl('images/vietnam/vietnam-03.webp'),
    assetUrl('images/vietnam/vietnam-04.webp'),
  ],
  phuket: [
    assetUrl('images/voyantra/destinations/phuket.webp'),
    assetUrl('images/thailand/thailand-02.webp'),
    assetUrl('images/thailand/thailand-04.webp'),
    assetUrl('images/thailand/thailand-08.webp'),
  ],
  kerala: [
    assetUrl('images/voyantra/destinations/kerala.webp'),
    assetUrl('images/voyantra/card-fix/alleppey.webp'),
    assetUrl('images/voyantra/stay-types/homestays.webp'),
  ],
  manali: [
    assetUrl('images/voyantra/destinations/manali.webp'),
    assetUrl('images/voyantra/packages/solang-trails.webp'),
    assetUrl('images/voyantra/packages/naggar.webp'),
    assetUrl('images/voyantra/hotels/pinecrest-lodge.webp'),
  ],
  bali: [
    assetUrl('images/voyantra/destinations/bali.webp'),
    assetUrl('images/voyantra/hotels/aruna-pool-villas.webp'),
    assetUrl('images/voyantra/stay-types/villas.webp'),
  ],
  ladakh: [
    assetUrl('images/voyantra/destinations/ladakh.webp'),
    assetUrl('images/voyantra/interests/adventure.webp'),
    assetUrl('images/voyantra/heroes/destinations.webp'),
  ],
  kashmir: [
    assetUrl('images/voyantra/card-fix/kashmir.webp'),
    assetUrl('images/voyantra/heroes/destinations.webp'),
    assetUrl('images/voyantra/interests/nature.webp'),
  ],
  jaipur: [
    assetUrl('images/voyantra/card-fix/jaipur.webp'),
    assetUrl('images/voyantra/hotels/amber-haveli.webp'),
    assetUrl('images/voyantra/interests/heritage.webp'),
  ],
  jaisalmer: [
    assetUrl('images/voyantra/destinations/jaisalmer.webp'),
    assetUrl('images/voyantra/packages/desert-safari.webp'),
    assetUrl('images/voyantra/interests/heritage.webp'),
  ],
  interlaken: [
    assetUrl('images/voyantra/destinations/interlaken.webp'),
    assetUrl('images/voyantra/card-fix/switzerland.webp'),
    assetUrl('images/voyantra/hotels/alpine-hideaway.webp'),
  ],
  switzerland: [
    assetUrl('images/voyantra/card-fix/switzerland.webp'),
    assetUrl('images/voyantra/destinations/interlaken.webp'),
    assetUrl('images/voyantra/hotels/alpine-hideaway.webp'),
  ],
  male: [
    assetUrl('images/voyantra/destinations/male.webp'),
    assetUrl('images/voyantra/card-fix/maldives.webp'),
    assetUrl('images/voyantra/hotels/lagoon-house.webp'),
  ],
  maldives: [
    assetUrl('images/voyantra/card-fix/maldives.webp'),
    assetUrl('images/voyantra/destinations/male.webp'),
    assetUrl('images/voyantra/hotels/lagoon-house.webp'),
  ],
  gangtok: [
    assetUrl('images/voyantra/destinations/gangtok.webp'),
    assetUrl('images/voyantra/heroes/destinations.webp'),
    assetUrl('images/voyantra/interests/nature.webp'),
  ],
  queenstown: [
    assetUrl('images/voyantra/destinations/queenstown.webp'),
    assetUrl('images/voyantra/packages/alpine-lakes.webp'),
    assetUrl('images/voyantra/heroes/tour-packages.webp'),
  ],
};

export const ROOM_IMAGES = {
  'classic-queen': assetUrl('images/rooms/classic-queen.webp'),
  'premier-balcony': assetUrl('images/rooms/premier-balcony.webp'),
  'skyline-suite': assetUrl('images/rooms/skyline-suite.webp'),
  'garden-twin': assetUrl('images/rooms/garden-twin.webp'),
  'terrace-king': assetUrl('images/rooms/terrace-king.webp'),
  'pool-suite': assetUrl('images/rooms/pool-suite.webp'),
};

export const VEHICLE_IMAGES = {
  'ac-sedan': assetUrl('images/vehicles/ac-sedan.webp'),
  'premium-suv': assetUrl('images/vehicles/premium-suv.webp'),
  'executive-van': assetUrl('images/vehicles/executive-van.webp'),
};

export const resolvePackageGallery = (pkg) => {
  const destKey = String(pkg?.destination || pkg?.destination_name || '').trim().toLowerCase();
  const primary = pkg?.image || pkg?.hero_image_url;
  const matchedList = DESTINATION_GALLERIES[destKey] || [];
  const combined = [primary, ...matchedList].filter(Boolean);
  const unique = Array.from(new Set(combined));

  while (unique.length < 3) {
    const fallback = unique[0] || HERO_IMAGES.tourPackages;
    unique.push(fallback);
  }

  return unique.map((url, idx) => ({
    url,
    alt: `${pkg?.title || pkg?.destination || 'Package'} — view ${idx + 1}`,
    caption: idx === 0 ? pkg?.title || 'Package highlight' : `${pkg?.destination || 'Destination'} view ${idx + 1}`,
  }));
};
