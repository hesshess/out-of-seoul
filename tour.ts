export type Tour = {
  agencyId: string
  tourName: string
  departureDate: string
  detailUrl: string
  imageUrls?: string[]
  adultPriceKrw: number | null
  pickupLocations: string[] | null
  busType: string | null
  mainCityOrCounty: string | null
  mainProvince: string | null
  itinerary: string | null
  remainingSeats: number | null
  attractionIds?: string[]
  collectedAt?: string;
}
