export const mockEvents = [
  {
    id: "evt-lagos-tech",
    title: "Lagos Tech Meetup",
    city: "Lagos",
    venue: "Landmark Centre",
    startsAt: "2026-12-05T17:00:00Z",
    status: "published",
    tiers: [
      { id: "tier-gen", name: "General", priceCents: 250000, capacity: 100, sold: 20, seatsLeft: 80 },
      { id: "tier-vip", name: "VIP", priceCents: 1000000, capacity: 30, sold: 25, seatsLeft: 5 },
      { id: "tier-early", name: "Early Bird", priceCents: 150000, capacity: 50, sold: 50, seatsLeft: 0 }
    ]
  },
  {
    id: "evt-abuja-jazz",
    title: "Abuja Sunset Jazz Night",
    city: "Abuja",
    venue: "Transcorp Hilton Gardens",
    startsAt: "2026-12-12T19:00:00Z",
    status: "published",
    tiers: [
      { id: "tier-jazz-std", name: "Standard", priceCents: 500000, capacity: 120, sold: 40, seatsLeft: 80 },
      { id: "tier-jazz-tbl", name: "Front Table", priceCents: 1500000, capacity: 10, sold: 10, seatsLeft: 0 }
    ]
  },
  {
    id: "evt-ph-art",
    title: "Port Harcourt Art & Culture Fair",
    city: "Port Harcourt",
    venue: "Aztech Arcum",
    startsAt: "2026-12-19T12:00:00Z",
    status: "published",
    tiers: [
      { id: "tier-art-pass", name: "Day Pass", priceCents: 100000, capacity: 200, sold: 85, seatsLeft: 115 }
    ]
  }
];
