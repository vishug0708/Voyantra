import { assetUrl } from '../../data/catalogData';
import { getRoomsForHotel } from './roomCapacityCalculator';

export const addDaysLocal = (dateStr, offsetDays) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + Number(offsetDays || 0));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
};

export const formatCalendarDate = (dateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return 'Date flexible';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const DESTINATION_PROFILES = {
  dubai: {
    airport: 'Dubai International Airport (DXB)',
    hotels: [
      { name: 'Downtown Boulevard Hotel', location: 'Downtown Dubai', stars: 4, style: 'city', image: assetUrl('images/dubai/dubai-01.jpg') },
      { name: 'Marina Waterfront Suites', location: 'Dubai Marina', stars: 5, style: 'city', image: assetUrl('images/dubai/dubai-03.jpg') },
      { name: 'Al Maha Desert Dunes Camp', location: 'Dubai Desert Conservation Reserve', stars: 5, style: 'resort', image: assetUrl('images/dubai/dubai-02.jpg') },
    ],
    dayTemplates: [
      { title: 'Arrival in Dubai & Marina Dhow Promenade', morning: 'Arrive at Dubai International Airport (DXB) and meet your private chauffeur for hotel transfer.', afternoon: 'Check in, refresh, and explore the nearby boulevard or beach promenade at your own pace.', evening: 'Optional Marina Dhow Dinner Cruise or JBR waterfront walk.' },
      { title: 'Iconic Dubai City Tour & Burj Khalifa 124th Floor', morning: 'Guided panoramic tour covering Jumeirah Mosque, Al Fahidi Historic District, and Burj Al Arab photo stop.', afternoon: 'Visit Dubai Mall and ascend to At The Top — Burj Khalifa 124th Floor observation deck.', evening: 'Watch the Dubai Fountain evening show and dine along Sheikh Mohammed bin Rashid Boulevard.' },
      { title: 'Red Dunes Desert Safari & Cultural BBQ Dinner', morning: 'Leisurely breakfast and morning at Palm Jumeirah or Museum of the Future.', afternoon: '4x4 Land Cruiser dune bashing across Lahbab red dunes with sandboarding and camel ride.', evening: 'Starlit desert camp BBQ dinner with Tanoura and fire performances.' },
      { title: 'Dubai Frame, Old Souks & Atlantis Waterfront', morning: 'Cross Dubai Creek by traditional abra to Gold & Spice Souks and visit Dubai Frame.', afternoon: 'Explore Palm West Beach or Aquaventure waterpark attractions.', evening: 'Sunset views over Palm Jumeirah crescent and waterfront dining.' },
      { title: 'Miracle Garden, Global Village & Shopping', morning: 'Stroll through Dubai Miracle Garden floral installations (seasonal) or Butterfly Garden.', afternoon: 'Free time for tax-free shopping at Mall of the Emirates.', evening: 'Explore Global Village cultural pavilions and street food.' },
      { title: 'Departure from Dubai', morning: 'Enjoy breakfast at the hotel and pack your souvenirs.', afternoon: 'Check out and private transfer to Dubai International Airport (DXB) for your return flight.', evening: 'Board your onward flight with unforgettable memories.' },
    ],
    optionalActivities: [
      { id: 'dubai-opt-safari', name: 'Desert Safari & VIP BBQ Upgrade', description: 'Private 4x4 dune bashing with VIP majlis seating and BBQ dinner.', duration: '6 hrs', price: 3200, pricingType: 'per_person', image: assetUrl('images/dubai/dubai-02.jpg') },
      { id: 'dubai-opt-burj-prime', name: 'Burj Khalifa Prime Sunset Slot (124+125)', description: 'Guaranteed sunset entry to Levels 124 & 125 observation decks.', duration: '2 hrs', price: 2450, pricingType: 'per_person', image: assetUrl('images/dubai/dubai-01.jpg') },
      { id: 'dubai-opt-yacht', name: 'Dubai Marina Shared Yacht Cruise', description: '2-hour luxury yacht cruise past Ain Dubai and Atlantis.', duration: '2 hrs', price: 2800, pricingType: 'per_person', image: assetUrl('images/dubai/dubai-03.jpg') },
      { id: 'dubai-opt-future', name: 'Museum of the Future Entry', description: 'Timed admission ticket to the iconic Museum of the Future.', duration: '2.5 hrs', price: 3400, pricingType: 'per_person', image: assetUrl('images/dubai/dubai-04.jpg') },
      { id: 'dubai-opt-aquaventure', name: 'Atlantis Aquaventure Day Pass', description: 'Full-day access to Aquaventure Waterpark & Lost Chambers.', duration: '6 hrs', price: 6200, pricingType: 'per_person', image: assetUrl('images/dubai/dubai-05.jpg') },
    ],
  },
  goa: {
    airport: 'Manohar International Airport (GOX) / Dabolim (GOI)',
    hotels: [
      { name: 'Casa Maré Coastal Retreat', location: 'Calangute / Candolim, North Goa', stars: 4, style: 'resort', image: assetUrl('images/voyantra/hotels/casa-mare.webp') },
      { name: 'Palolem Cove Beachfront Resort', location: 'South Goa', stars: 4, style: 'resort', image: assetUrl('images/goa/goa-03.webp') },
    ],
    dayTemplates: [
      { title: 'Goa Arrival & Coastal Sunset', morning: 'Arrive at Goa Airport and transfer in your private AC cab to your beach resort.', afternoon: 'Check in, unwind by the pool, and stroll along the palm-lined shoreline.', evening: 'Enjoy sunset views and authentic Goan coastal cuisine at a beachfront shack.' },
      { title: 'North Goa Forts & Heritage Quarter', morning: 'Visit Aguada Fort, Sinquerim Ramparts, and Chapora Fort overlooking Vagator.', afternoon: 'Walk through Fontainhas Latin Quarter in Panaji and Basilica of Bom Jesus in Old Goa.', evening: 'Optional Mandovi River sunset dinner cruise with live music.' },
      { title: 'Beach Hopping, Spice Farm & Water Sports', morning: 'Head out for optional water sports or a guided dolphin-spotting boat trip.', afternoon: 'Tour a lush Sahyadri spice plantation with traditional Goan lunch.', evening: 'Relaxed evening at Anjuna or South Goa serene coves.' },
      { title: 'South Goa Serenity & Cabo de Rama', morning: 'Explore Cabo de Rama cliff fort and Cola Beach lagoon.', afternoon: 'Leisurely afternoon at Benaulim or Palolem golden sands.', evening: 'Candlelight beachside dinner or spa wellness session.' },
      { title: 'Departure from Goa', morning: 'Breakfast at the resort and souvenir shopping for cashew & feni.', afternoon: 'Check out and private airport transfer for your journey home.', evening: 'Fly back refreshed.' },
    ],
    optionalActivities: [
      { id: 'goa-opt-scuba', name: 'Grande Island Scuba Diving & Snorkeling', description: 'Boat transfer, PADI-certified instructor dive, and underwater photos.', duration: '5 hrs', price: 2999, pricingType: 'per_person', image: assetUrl('images/goa/goa-04.webp') },
      { id: 'goa-opt-cruise', name: 'Mandovi Sunset Dinner Cruise', description: '2-hour river cruise with Goan folk dance, DJ, and buffet dinner.', duration: '2.5 hrs', price: 1450, pricingType: 'per_person', image: assetUrl('images/goa/goa-02.webp') },
      { id: 'goa-opt-watersports', name: 'Calangute Water Sports Combo', description: 'Parasailing, jet ski, banana boat, and bumper ride combo.', duration: '2 hrs', price: 1850, pricingType: 'per_person', image: assetUrl('images/goa/goa-01.webp') },
      { id: 'goa-opt-dinner', name: 'Private Romantic Beach Dinner', description: 'Curated 4-course seafood or vegetarian table setup by the waves.', duration: '2 hrs', price: 4200, pricingType: 'per_group', image: assetUrl('images/goa/goa-03.webp') },
    ],
  },
  kerala: {
    airport: 'Cochin International Airport (COK)',
    hotels: [
      { name: 'Munnar Mist Tea Estate Resort', location: 'Munnar Hills', stars: 4, style: 'resort', image: assetUrl('images/voyantra/destinations/kerala.webp') },
      { name: 'Periyar Spice Ridge Retreat', location: 'Thekkady', stars: 4, style: 'resort', image: assetUrl('images/voyantra/stay-types/homestays.webp') },
      { name: 'Alleppey Heritage Kettuvallam Houseboat', location: 'Alleppey Backwaters', stars: 4, style: 'resort', image: assetUrl('images/voyantra/card-fix/alleppey.webp') },
    ],
    dayTemplates: [
      { title: 'Cochin Arrival & Scenic Drive to Munnar', morning: 'Arrive at Cochin (COK) and drive past Cheeyappara & Valara waterfalls into Munnar.', afternoon: 'Check into your hill resort overlooking emerald tea plantations.', evening: 'Evening walk through Munnar town market and hot masala chai.' },
      { title: 'Munnar Tea Gardens, Eravikulam & Mattupetty', morning: 'Visit Eravikulam National Park (subject to seasonal opening) and Tea Museum.', afternoon: 'Explore Mattupetty Dam, Echo Point, and Kundala Lake.', evening: 'Optional Kathakali classical dance performance.' },
      { title: 'Thekkady Spice Plantations & Periyar Lake', morning: 'Scenic drive from Munnar to Thekkady through cardamom hills.', afternoon: 'Guided spice plantation walk and optional Periyar Lake wildlife boat safari.', evening: 'Watch Kalaripayattu martial arts showcase and stay in Thekkady.' },
      { title: 'Alleppey Backwaters & Houseboat Cruise', morning: 'Drive down to Alleppey jetty and board your private Kerala houseboat at noon.', afternoon: 'Cruise palm-fringed Vembanad canals while enjoying freshly cooked Kerala sadya lunch.', evening: 'Anchor at sunset for candlelit dinner and overnight stay aboard the houseboat.' },
      { title: 'Fort Kochi & Departure', morning: 'Disembark after breakfast and drive to Kochi.', afternoon: 'Visit Chinese Fishing Nets and Jew Town if flight timing permits, then drop at COK.', evening: 'Board your return flight.' },
    ],
    optionalActivities: [
      { id: 'kerala-opt-kathakali', name: 'Traditional Kathakali & Kalaripayattu Show', description: 'Reserved front-row cultural performance tickets in Munnar/Thekkady.', duration: '2 hrs', price: 750, pricingType: 'per_person', image: assetUrl('images/voyantra/destinations/kerala.webp') },
      { id: 'kerala-opt-ayurveda', name: 'Authentic Kerala Abhyanga Spa Session', description: '60-minute traditional Ayurvedic herbal oil massage.', duration: '1 hr', price: 2200, pricingType: 'per_person', image: assetUrl('images/voyantra/stay-types/homestays.webp') },
      { id: 'kerala-opt-shikara', name: 'Sunrise Shikara Canal Ride', description: 'Early morning narrow-canal boat glide through village backwaters.', duration: '2 hrs', price: 1600, pricingType: 'per_group', image: assetUrl('images/voyantra/card-fix/alleppey.webp') },
    ],
  },
  bali: {
    airport: 'Ngurah Rai International Airport (DPS), Denpasar',
    hotels: [
      { name: 'Seminyak Palm Courtyard Resort', location: 'Seminyak Beach, Bali', stars: 4, style: 'resort', image: assetUrl('images/voyantra/destinations/bali.webp') },
      { name: 'Aruna Pool Villas Ubud', location: 'Ubud Rice Terraces, Bali', stars: 5, style: 'resort', image: assetUrl('images/voyantra/hotels/aruna-pool-villas.webp') },
    ],
    dayTemplates: [
      { title: 'Bali Arrival & Seminyak Sunset', morning: 'Arrive at Denpasar (DPS) and meet your private Balinese driver.', afternoon: 'Check into your Seminyak resort and relax beside the pool.', evening: 'Sunset cocktails and dinner along Seminyak beachfront.' },
      { title: 'Tanah Lot, Uluwatu Cliff Temple & Kecak Dance', morning: 'Visit sea temple Tanah Lot and coastal viewpoints.', afternoon: 'Head south to Uluwatu Temple perched above the Indian Ocean.', evening: 'Watch the traditional Kecak fire dance at sunset and Jimbaran seafood dinner.' },
      { title: 'Transfer to Ubud, Tegallalang & Monkey Forest', morning: 'Check out from Seminyak and transfer inland to lush Ubud.', afternoon: 'Explore Tegallalang Rice Terraces, Bali Swing, and Sacred Monkey Forest.', evening: 'Check into your Ubud villa retreat and unwind.' },
      { title: 'Mount Batur Sunrise or Kintamani Volcano Trails', morning: 'Visit Kintamani caldera viewpoint overlooking Mount Batur and Lake Batur.', afternoon: 'Stop at Tirta Empul holy water temple and Luwak coffee tasting.', evening: 'Optional Balinese couples spa or Ubud Art Market stroll.' },
      { title: 'Departure from Denpasar', morning: 'Enjoy floating breakfast or villa dining and pack up.', afternoon: 'Private transfer to Ngurah Rai Airport (DPS) for your departure flight.', evening: 'Fly home with island memories.' },
    ],
    optionalActivities: [
      { id: 'bali-opt-nusa', name: 'Nusa Penida West Island Day Trip', description: 'Fast boat transfers, Kelingking Beach, Angel Billabong & lunch.', duration: '9 hrs', price: 4200, pricingType: 'per_person', image: assetUrl('images/voyantra/destinations/bali.webp') },
      { id: 'bali-opt-batur', name: 'Mount Batur Sunrise Jeep Trek', description: 'Early morning 4WD volcano ridge sunrise with hot breakfast.', duration: '5 hrs', price: 3100, pricingType: 'per_person', image: assetUrl('images/voyantra/hotels/aruna-pool-villas.webp') },
      { id: 'bali-opt-spa', name: 'Balinese Flower Bath & 90-Min Spa', description: 'Aromatic flower bath and deep-tissue Balinese massage in Ubud.', duration: '1.5 hrs', price: 2400, pricingType: 'per_person', image: assetUrl('images/voyantra/stay-types/villas.webp') },
    ],
  },
  manali: {
    airport: 'Bhuntar Airport (KUU) / Chandigarh (IXC)',
    hotels: [
      { name: 'Pinecrest Cedar Lodge', location: 'Old Manali', stars: 4, style: 'resort', image: assetUrl('images/voyantra/hotels/pinecrest-lodge.webp') },
      { name: 'Solang Alpine Meadow Resort', location: 'Solang Valley Road', stars: 4, style: 'resort', image: assetUrl('images/voyantra/packages/solang-trails.webp') },
    ],
    dayTemplates: [
      { title: 'Arrival in Manali & Mall Road Evening', morning: 'Arrive in Manali and check into your mountain lodge.', afternoon: 'Visit Hadimba Devi Temple nestled in cedar woods and Manu Temple.', evening: 'Stroll Old Manali cafes and Mall Road.' },
      { title: 'Solang Valley Adventure & Atal Tunnel', morning: 'Drive to Solang Valley for ropeway cable car views and snow activities.', afternoon: 'Optional drive through Atal Tunnel to Sissu Valley waterfall.', evening: 'Return to lodge for bonfire dinner.' },
      { title: 'Naggar Castle, Jogini Falls & Vashisht', morning: 'Guided hike to Jogini Waterfall and Vashisht hot springs.', afternoon: 'Visit historic Naggar Castle and Nicholas Roerich Art Gallery.', evening: 'Leisure evening by the Beas River.' },
      { title: 'Kullu Valley & Departure', morning: 'Breakfast overlooking snow-dusted peaks and check out.', afternoon: 'Optional Kullu river rafting en route to Bhuntar / Chandigarh.', evening: 'Departure for onward journey.' },
    ],
    optionalActivities: [
      { id: 'manali-opt-para', name: 'Solang Valley Paragliding', description: 'Tandem glide with certified pilot over Solang meadows (weather permitting).', duration: '1 hr', price: 2600, pricingType: 'per_person', image: assetUrl('images/voyantra/packages/solang-trails.webp') },
      { id: 'manali-opt-atal', name: 'Atal Tunnel & Sissu Excursion', description: 'Scenic trans-Himalayan drive to Lahaul & Sissu waterfall.', duration: '5 hrs', price: 3200, pricingType: 'per_group', image: assetUrl('images/voyantra/destinations/manali.webp') },
    ],
  },
};

const getGenericProfile = (pkg) => {
  const dest = pkg?.destination || pkg?.destination_name || 'Destination';
  const region = pkg?.region === 'international' ? 'International Airport' : 'Airport / Railway Station';
  const primaryImg = pkg?.image || pkg?.hero_image_url || assetUrl('images/voyantra/heroes/tour-packages.webp');
  return {
    airport: `${dest} ${region}`,
    hotels: [
      {
        name: `${dest} Grand Heritage & Comfort Stay`,
        location: `Central ${dest}`,
        stars: 4,
        style: pkg?.region === 'india' ? 'resort' : 'city',
        image: primaryImg,
      },
      {
        name: `${dest} Waterfront / Scenic Retreat`,
        location: `${dest} Scenic District`,
        stars: 5,
        style: 'resort',
        image: primaryImg,
      },
    ],
    dayTemplates: [
      {
        title: `Arrival in ${dest} & Hotel Check-in`,
        morning: `Arrive at ${dest} and meet your local representative for private transfer.`,
        afternoon: `Check in to your ${dest} accommodation and refresh.`,
        evening: `Orientation walk through ${dest}'s signature waterfront or central promenade.`,
      },
      {
        title: `${dest} Signature Landmarks & Cultural Discovery`,
        morning: `Guided morning sightseeing covering ${dest}'s headline landmarks and heritage quarters.`,
        afternoon: `Continue exploring iconic attractions, markets, and local cuisine.`,
        evening: `Evening leisure or optional curated cultural show.`,
      },
      {
        title: `${dest} Scenic Excursions & Curated Experiences`,
        morning: `Set out for ${dest}'s signature scenic excursion or island/mountain highlight.`,
        afternoon: `Enjoy free time for photography, local crafts, or optional adventure activities.`,
        evening: `Relaxed evening dinner at a recommended local restaurant.`,
      },
      {
        title: `${dest} Leisure & Hidden Gems`,
        morning: `Unwind with a late breakfast and explore boutique cafes or coastal/valley trails.`,
        afternoon: `Customize your afternoon with optional tours or spa relaxation.`,
        evening: `Farewell evening in ${dest}.`,
      },
      {
        title: `${dest} Checkout & Departure`,
        morning: `Breakfast at your hotel and final packing.`,
        afternoon: `Private transfer to ${dest} airport/station for your onward journey.`,
        evening: `Return home with curated memories.`,
      },
    ],
    optionalActivities: [
      {
        id: `${pkg.id}-opt-guided`,
        name: `${dest} Private Local Guide Half-Day`,
        description: `Dedicated local expert for hidden heritage lanes and culinary stops in ${dest}.`,
        duration: '4 hrs',
        price: 2200,
        pricingType: 'per_group',
        image: primaryImg,
      },
      {
        id: `${pkg.id}-opt-dinner`,
        name: `${dest} Signature Culinary Dinner`,
        description: `Curated regional tasting dinner at a top-rated local venue.`,
        duration: '2 hrs',
        price: 1800,
        pricingType: 'per_person',
        image: primaryImg,
      },
      {
        id: `${pkg.id}-opt-photo`,
        name: `${dest} Sunrise / Sunset Excursion`,
        description: `Golden-hour scenic transfer to ${dest}'s best panoramic viewpoint.`,
        duration: '3 hrs',
        price: 1500,
        pricingType: 'per_person',
        image: primaryImg,
      },
    ],
  };
};

export const resolveDestinationProfile = (pkg) => {
  const destKey = String(pkg?.destination || pkg?.destination_name || '').trim().toLowerCase();
  if (DESTINATION_PROFILES[destKey]) return DESTINATION_PROFILES[destKey];
  if (destKey === 'doha') return DESTINATION_PROFILES.dubai;
  return getGenericProfile(pkg);
};

export const buildPackageHotelStays = (pkg, travelDate) => {
  const totalNights = Math.max(1, Number(pkg?.actualNights ?? pkg?.durationNights ?? pkg?.duration_nights ?? 3));
  const profile = resolveDestinationProfile(pkg);
  const hotels = profile.hotels || [];
  const dest = pkg?.destination || pkg?.destination_name || 'Destination';
  const titleLower = String(pkg?.title || '').toLowerCase();

  let allocations = [];

  if (dest.toLowerCase() === 'kerala' && totalNights >= 4) {
    const munnarNights = 2;
    const thekkadyNights = totalNights >= 4 ? 1 : 0;
    const alleppeyNights = Math.max(1, totalNights - munnarNights - thekkadyNights);
    allocations = [
      { hotel: hotels[0], nights: munnarNights },
      ...(thekkadyNights > 0 ? [{ hotel: hotels[1], nights: thekkadyNights }] : []),
      { hotel: hotels[2], nights: alleppeyNights },
    ];
  } else if (dest.toLowerCase() === 'dubai' && titleLower.includes('desert') && totalNights >= 3) {
    const cityNights = totalNights - 1;
    allocations = [
      { hotel: hotels[0], nights: cityNights },
      { hotel: hotels[2], nights: 1 },
    ];
  } else if (totalNights >= 4 && hotels.length >= 2) {
    const firstNights = Math.ceil(totalNights / 2);
    const secondNights = totalNights - firstNights;
    allocations = [
      { hotel: hotels[0], nights: firstNights },
      { hotel: hotels[1], nights: secondNights },
    ];
  } else {
    allocations = [{ hotel: hotels[0], nights: totalNights }];
  }

  // Guarantee exact night sum === totalNights with zero gaps or overlaps
  let runningNightOffset = 0;
  return allocations.map((alloc, idx) => {
    const checkIn = addDaysLocal(travelDate, runningNightOffset);
    runningNightOffset += alloc.nights;
    const checkOut = addDaysLocal(travelDate, runningNightOffset);
    const style = alloc.hotel.style || 'city';
    const rooms = getRoomsForHotel(style);
    return {
      id: `stay-${idx + 1}`,
      hotelName: alloc.hotel.name,
      location: alloc.hotel.location,
      starRating: alloc.hotel.stars || 4,
      nights: alloc.nights,
      startNightZeroBased: runningNightOffset - alloc.nights,
      endNightExclusive: runningNightOffset,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      image: alloc.hotel.image,
      hotelStyle: style,
      defaultRoomId: rooms[0].id,
      mealPlan: idx === allocations.length - 1 && dest.toLowerCase() === 'kerala'
        ? 'All Meals Included on Houseboat'
        : 'Daily Breakfast Included',
      facilities: ['24x7 Reception', 'Luggage Storage', 'Free Wi-Fi', 'Travel Assistance', 'Room Service'],
      amenities: rooms[0].amenities,
      cancellationNote: 'Subject to confirmed supplier room inventory.',
    };
  });
};

export const generatePackageItinerary = (pkg, travelDate, hotelStays = []) => {
  const durationDays = Math.max(2, Number(pkg?.durationDays ?? pkg?.duration_days ?? 4));
  const profile = resolveDestinationProfile(pkg);
  const templates = profile.dayTemplates || [];
  const dest = pkg?.destination || pkg?.destination_name || 'Destination';
  const packageInclusions = Array.isArray(pkg?.inclusions)
    ? pkg.inclusions.map((i) => (typeof i === 'string' ? i : i.label))
    : ['Accommodation', 'Breakfast', 'Transfers'];

  // If DB itinerary rows exist, enrich them with dates & hotel stays
  if (Array.isArray(pkg?.itinerary) && pkg.itinerary.length === durationDays) {
    return pkg.itinerary.map((row, idx) => {
      const dayNum = idx + 1;
      const nightIndex = idx;
      const stayForNight =
        nightIndex < durationDays - 1
          ? hotelStays.find(
              (s) => nightIndex >= s.startNightZeroBased && nightIndex < s.endNightExclusive
            )
          : null;
      return {
        dayNumber: dayNum,
        calendarDate: addDaysLocal(travelDate, idx),
        title: row.title,
        location: stayForNight?.location || dest,
        morning: row.description || `Explore ${dest} highlights.`,
        afternoon: 'Afternoon sightseeing & local leisure.',
        evening: stayForNight ? `Overnight stay at ${stayForNight.hotelName}.` : 'Departure transfer.',
        includedSightseeing: packageInclusions.slice(0, 3),
        meals: row.meals_included || (dayNum === 1 ? 'Dinner (optional)' : 'Breakfast'),
        hotelName: stayForNight?.hotelName || row.stay_info || 'Checkout / Departure',
        overnightStay: stayForNight ? `${stayForNight.hotelName} (${stayForNight.location})` : 'Departure day',
        transferDetails: dayNum === 1 ? `Arrival transfer from ${profile.airport}` : dayNum === durationDays ? `Departure drop to ${profile.airport}` : 'Private AC sightseeing vehicle',
        image: stayForNight?.image || pkg?.image,
      };
    });
  }

  // Generate unique package-specific days matching durationDays
  const days = [];
  for (let i = 0; i < durationDays; i++) {
    const dayNum = i + 1;
    const isFirst = i === 0;
    const isLast = i === durationDays - 1;
    const stayForNight = !isLast
      ? hotelStays.find((s) => i >= s.startNightZeroBased && i < s.endNightExclusive) || hotelStays[0]
      : null;

    let tpl;
    if (isFirst) {
      tpl = templates[0];
    } else if (isLast) {
      tpl = templates[templates.length - 1];
    } else {
      const middlePool = templates.slice(1, Math.max(2, templates.length - 1));
      tpl = middlePool[(i - 1) % middlePool.length] || templates[1] || templates[0];
    }

    const packageHighlight = Array.isArray(pkg?.attractions) && pkg.attractions[i - 1]
      ? ` — Featuring ${pkg.attractions[i - 1]}`
      : '';

    days.push({
      dayNumber: dayNum,
      calendarDate: addDaysLocal(travelDate, i),
      title: `${tpl.title}${isFirst || isLast ? '' : packageHighlight}`,
      location: stayForNight?.location || dest,
      morning: tpl.morning,
      afternoon: tpl.afternoon,
      evening: tpl.evening,
      includedSightseeing: isLast
        ? ['Hotel Checkout', 'Airport / Station Drop']
        : packageInclusions.slice(0, 4),
      meals: isFirst ? 'Welcome Refreshments' : isLast ? 'Breakfast' : stayForNight?.mealPlan || 'Daily Breakfast',
      hotelName: stayForNight?.hotelName || 'Departure Day',
      overnightStay: stayForNight
        ? `${stayForNight.hotelName} (${stayForNight.location})`
        : 'No overnight stay (Departure)',
      transferDetails: isFirst
        ? `Private pickup from ${profile.airport}`
        : isLast
          ? `Private drop to ${profile.airport}`
          : 'Included AC sightseeing & intercity transfers',
      image: stayForNight?.image || pkg?.image,
    });
  }

  return days;
};
