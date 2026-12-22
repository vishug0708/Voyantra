export const buildPackagePolicies = (pkg) => {
  const isInternational = pkg?.region === 'international';
  const dest = String(pkg?.destination || '').toLowerCase();
  const titleLower = String(pkg?.title || '').toLowerCase();
  const isKerala = dest.includes('kerala') || titleLower.includes('houseboat');
  const isIsland = ['andaman', 'maldives', 'malé', 'phuket', 'bali', 'goa'].some((k) => dest.includes(k));
  const isAdventure = (pkg?.themes || []).some((t) => /adventure|trek|safari/i.test(t));

  const cancellationTimeline = [
    {
      window: '15+ days before departure',
      refund: '100% refund (demo policy)',
      note: 'Full refund minus non-refundable airfare or third-party permit fees if issued.',
      status: 'green',
    },
    {
      window: '7–14 days before departure',
      refund: '50% refund (demo policy)',
      note: '50% of package cost retained for confirmed hotel & transport blocks.',
      status: 'amber',
    },
    {
      window: 'Less than 7 days before departure',
      refund: 'Non-refundable (demo policy)',
      note: '100% cancellation fee applies inside 7 days or on no-show.',
      status: 'red',
    },
  ];

  const sections = [
    {
      id: 'cancellation',
      title: '1. Cancellation & Refund Policy',
      verified: !pkg?.isSample,
      body:
        pkg?.cancellation_policy ||
        'Demonstration policy: 100% refund 15+ days prior, 50% refund 7–14 days prior, and non-refundable within 7 days. Exact supplier cancellation slabs are confirmed on the final booking voucher.',
    },
    {
      id: 'payment',
      title: '2. Payment Terms',
      verified: !pkg?.isSample,
      body: 'Configurable demo schedule: 20% booking advance upon reservation, 50% second instalment 21 days prior, and 30% balance 7 days before departure. Preview packages do not collect payments.',
    },
    {
      id: 'rescheduling',
      title: '3. Rescheduling Policy',
      verified: false,
      body: 'Date changes are subject to hotel, airline, and transfer availability. Fare differences and supplier amendment charges apply at the time of re-confirmation.',
    },
    {
      id: 'child-bed',
      title: '4. Child & Extra Bed Policy',
      verified: false,
      body: 'Children aged 2–11 are quoted at the configurable child rate (70% of adult base in demo mode) sharing existing bedding unless an extra bed is confirmed with the hotel.',
    },
    {
      id: 'checkin',
      title: '5. Hotel Check-in & Checkout Policy',
      verified: true,
      body: 'Standard hotel check-in is 14:00–15:00 local time and checkout is 11:00–12:00. Early check-in or late checkout is subject to room availability and hotel charges.',
    },
    {
      id: 'flight',
      title: '6. Flight Cancellation Policy',
      verified: false,
      body: isInternational
        ? 'International airfares (where included) follow airline fare-family rules and are typically non-refundable once ticketed.'
        : 'Domestic airfare (if included in your quote) is governed by airline cancellation and rescheduling rules.',
    },
    {
      id: 'vehicle',
      title: '7. Vehicle & Transfer Policy',
      verified: true,
      body: 'Private AC vehicles operate as per itinerary timings. Out-of-route detours or late-night waiting beyond scheduled hours may incur direct driver surcharges.',
    },
    {
      id: 'activity',
      title: '8. Activity Cancellation Policy',
      verified: false,
      body: isAdventure
        ? 'Adventure & safari activities depend on local weather and safety clearances. If cancelled by the operator due to weather, an alternate slot or activity refund is arranged.'
        : 'Optional attraction tickets are non-refundable once issued for a fixed date/time slot.',
    },
    {
      id: 'documents',
      title: '9. Travel Documents',
      verified: true,
      body: isInternational
        ? 'All travellers must carry a valid passport with at least 6 months validity beyond return date, plus applicable tourist visas and travel insurance.'
        : 'All Indian nationals must carry a valid government photo ID (Aadhaar, Passport, Driving Licence, or Voter ID) at check-in.',
    },
    {
      id: 'general',
      title: '10. General Terms & Conditions',
      verified: true,
      body: 'Itinerary sequence may be adjusted locally by the tour operator due to traffic, monument closures, or public holidays without reducing included sightseeing.',
    },
    {
      id: 'weather',
      title: '11. Weather & Unforeseen Events',
      verified: true,
      body: isIsland
        ? 'Ferry, speedboat, and water sports schedules are subject to coast guard and sea conditions. Voyantra coordinates rescheduling where possible.'
        : 'Force majeure events (weather, roadblocks, strikes) are handled on a best-effort basis; additional stay costs due to delays are borne directly.',
    },
    {
      id: 'noshow',
      title: '12. No-show Policy',
      verified: true,
      body: 'Failure to arrive at the pickup point or hotel on the scheduled date without prior written notice is treated as a no-show with 100% forfeiture.',
    },
  ];

  if (isKerala) {
    sections.push({
      id: 'houseboat',
      title: 'Houseboat Cruise Guidelines (Kerala)',
      verified: true,
      body: 'Houseboats check in around 12:00 PM and cruise until 5:30 PM (anchored overnight as per Kerala waterway regulations), resuming briefly at 8:00 AM before 9:00 AM checkout.',
    });
  }

  return {
    cancellationTimeline,
    sections,
    isDemoPolicy: Boolean(pkg?.isSample),
  };
};

export const FAQ_CATEGORIES = [
  'All FAQs',
  'Accommodation',
  'Meals & Sightseeing',
  'Booking & Payment',
  'Transport & Cab',
  'Cancellation',
  'Activities',
  'Travel Documents',
];

export const buildPackageFaqs = (pkg, hotelStays = [], vehicleName = 'Private AC Sedan') => {
  const dest = pkg?.destination || 'this destination';
  const destLower = dest.toLowerCase();
  const isInternational = pkg?.region === 'international';
  const inclusionsText = (pkg?.inclusions || []).map((i) => (typeof i === 'string' ? i : i.label)).join(', ');
  const hasFlights = /flight/i.test(inclusionsText);
  const hotelNames = hotelStays.map((h) => `${h.hotelName} (${h.nights}N)`).join(', ') || 'curated partner hotels';

  const baseFaqs = [
    {
      id: 'faq-1',
      category: 'Meals & Sightseeing',
      question: 'What is included in this package?',
      answer: `${pkg.title} (${pkg.badge || `${pkg.durationDays}D/${pkg.actualNights}N`}) includes: ${inclusionsText || 'Accommodation, daily breakfast, transfers, and scheduled sightseeing'}.`,
    },
    {
      id: 'faq-2',
      category: 'Transport & Cab',
      question: 'Are flights included?',
      answer: hasFlights
        ? 'Yes, return economy flights are indicated in the package inclusions; exact flight timings and departure airport are confirmed before final payment.'
        : 'Flights are not included in the base land price unless explicitly listed in inclusions. You can arrive at the destination airport on Day 1 for your pickup.',
    },
    {
      id: 'faq-3',
      category: 'Accommodation',
      question: 'Which hotels are included?',
      answer: `Your current stay plan covers ${hotelNames}. All hotel nights match your ${pkg.actualNights}-night itinerary with zero missing nights.`,
    },
    {
      id: 'faq-4',
      category: 'Accommodation',
      question: 'Can I upgrade my room?',
      answer: 'Yes! Open the Stay & Transfers tab to upgrade each hotel stay independently (for example, Premier Balcony, Terrace King, Skyline Suite, or Pool Suite).',
    },
    {
      id: 'faq-5',
      category: 'Accommodation',
      question: 'Can I change my hotel?',
      answer: 'Each hotel property shown in Stay & Transfers offers selectable room tiers. Custom property substitutions can also be requested via Special Requests in the Itinerary tab.',
    },
    {
      id: 'faq-6',
      category: 'Activities',
      question: 'Can I customize my itinerary?',
      answer: 'Yes. In the Itinerary tab, you can add optional activities per day, remove optional add-ons, add timing preferences or special requests, and reset individual days or the entire trip.',
    },
    {
      id: 'faq-7',
      category: 'Transport & Cab',
      question: 'Is airport pickup and drop included?',
      answer: 'Yes, Day 1 airport/station pickup and final-day departure drop are included in your transfer plan.',
    },
    {
      id: 'faq-8',
      category: 'Transport & Cab',
      question: 'Is the sightseeing vehicle private or shared?',
      answer: `Your selected vehicle (${vehicleName}) is a private air-conditioned vehicle reserved exclusively for your party, while specific boat/cruise or safari legs follow operator format.`,
    },
    {
      id: 'faq-9',
      category: 'Transport & Cab',
      question: 'Can I upgrade my vehicle?',
      answer: 'Yes. In Stay & Transfers → Transfers & Sightseeing Vehicle, you can switch between Private AC Sedan, Premium SUV, and Executive Van; vehicle count scales automatically with party size.',
    },
    {
      id: 'faq-10',
      category: 'Meals & Sightseeing',
      question: 'Are meals included?',
      answer: 'Daily breakfast at the hotel is included unless specified otherwise. Specific dinners (such as desert BBQ or houseboat meals) are noted day-by-day in the Itinerary tab.',
    },
    {
      id: 'faq-11',
      category: 'Meals & Sightseeing',
      question: 'Are attraction entry tickets included?',
      answer: 'Entry tickets listed under "What\'s Included" are covered in the base price. Optional experiences added in the Itinerary tab are itemized separately in your quote.',
    },
    {
      id: 'faq-12',
      category: 'Accommodation',
      question: 'How many travellers can share a room?',
      answer: 'Standard pricing assumes 2 guests per room. Upgraded suites support up to 3–4 guests per room depending on property occupancy rules.',
    },
    {
      id: 'faq-13',
      category: 'Cancellation',
      question: 'What is the cancellation policy?',
      answer: 'Demo policy: 100% refund 15+ days prior, 50% refund 7–14 days prior, and non-refundable within 7 days. See the Policies tab for full terms.',
    },
    {
      id: 'faq-14',
      category: 'Booking & Payment',
      question: 'Can I change my travel date?',
      answer: 'Yes! Use "Change Travel Date" in the sticky Booking Summary at any time — all itinerary day dates and hotel check-in/checkout dates recalculate automatically.',
    },
    {
      id: 'faq-15',
      category: 'Booking & Payment',
      question: 'How does advance payment work?',
      answer: pkg?.isSample
        ? 'Preview-only packages allow trip planning and itinerary download without collecting payment until supplier inventory is verified.'
        : 'Verified bookings support a 20% advance payment at confirmation, with the remaining balance scheduled prior to departure.',
    },
    {
      id: 'faq-16',
      category: 'Booking & Payment',
      question: 'Are children allowed?',
      answer: 'Yes, children and infants are welcome. You can adjust Adults and Children in the Booking Summary and the price recalculates immediately.',
    },
    {
      id: 'faq-17',
      category: 'Activities',
      question: 'Are additional activities chargeable?',
      answer: 'Yes, optional experiences show their exact per-person or per-group INR rate before you add them, and appear itemized in the Price Breakdown.',
    },
    {
      id: 'faq-18',
      category: 'Travel Documents',
      question: 'What documents are required?',
      answer: isInternational
        ? 'A valid passport (6+ months validity), visa/entry permit for the destination country, and confirmed flight/hotel vouchers are required.'
        : 'A valid government-issued photo ID (Aadhaar, Passport, Driving Licence, or Voter ID) is required for all adult travellers.',
    },
    {
      id: 'faq-19',
      category: 'Booking & Payment',
      question: 'How is the final package price calculated?',
      answer: 'Final Total = Base Package (Adults + Children) + Room Upgrades (per room × nights) + Vehicle Upgrades + Optional Activities − Coupon Discounts + 5% GST.',
    },
    {
      id: 'faq-20',
      category: 'Booking & Payment',
      question: 'How can I contact customer support?',
      answer: 'Reach Voyantra Support via our Contact Support page (/contact) or email support@voyantra.in for assistance with customizations and bookings.',
    },
  ];

  // Destination-specific FAQ additions
  if (destLower.includes('dubai')) {
    baseFaqs.splice(1, 0, {
      id: 'faq-dubai-burj',
      category: 'Meals & Sightseeing',
      question: 'Is Burj Khalifa entry included?',
      answer: /burj khalifa/i.test(inclusionsText)
        ? 'Yes, Burj Khalifa 124th Floor standard entry is included in this package, and you can upgrade to Prime Sunset slots in the Itinerary tab.'
        : 'Burj Khalifa entry is available as an optional add-on in the Itinerary tab.',
    });
  } else if (destLower.includes('bali')) {
    baseFaqs.splice(3, 0, {
      id: 'faq-bali-pool',
      category: 'Accommodation',
      question: 'Are private pool villas included?',
      answer: 'Garden Twin / Standard rooms are included by default, and you can upgrade your Ubud stay to a Private Pool Suite in the Stay & Transfers tab.',
    });
  } else if (destLower.includes('kerala')) {
    baseFaqs.splice(9, 0, {
      id: 'faq-kerala-houseboat',
      category: 'Meals & Sightseeing',
      question: 'Are houseboat meals included?',
      answer: 'Yes! Overnight Alleppey houseboat stays include welcome drink, traditional Kerala lunch, evening tea & snacks, dinner, and next-morning breakfast.',
    });
  } else if (destLower.includes('goa')) {
    baseFaqs.splice(16, 0, {
      id: 'faq-goa-watersports',
      category: 'Activities',
      question: 'Are water sports included?',
      answer: 'Water sports combos and Grande Island scuba diving can be added per day in the Itinerary tab with transparent INR pricing.',
    });
  } else if (destLower.includes('andaman')) {
    baseFaqs.splice(7, 0, {
      id: 'faq-andaman-ferry',
      category: 'Transport & Cab',
      question: 'Are inter-island ferry tickets included?',
      answer: 'Inter-island ferry legs remain separate from road cab upgrades and are retained as scheduled marine transfers.',
    });
  }

  return baseFaqs;
};
