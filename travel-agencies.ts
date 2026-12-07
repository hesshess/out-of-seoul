export type TravelAgency = {
  id: string
  name: string
  requiresMembership: boolean
  bankTransfer: boolean
  cardPayment: {
    acceptedForeignCardBrands: string[] | null
  } | null
}

export const travelAgencies: Record<string, TravelAgency> = {
  themecamp: {
    id: "themecamp",
    name: "테마캠프",
    requiresMembership: false,
    bankTransfer: true,
    cardPayment: { acceptedForeignCardBrands: [] },
  },
  toursketch: {
    id: "toursketch",
    name: "여행스케치",
    requiresMembership: false,
    bankTransfer: true,
    cardPayment: { acceptedForeignCardBrands: ["UnionPay"] },
  },
  goodmorning: {
    id: "goodmorning",
    name: "굿모닝여행사",
    requiresMembership: false,
    bankTransfer: true,
    cardPayment: null,
  },
  honored: {
    id: "honored",
    name: "아너드",
    requiresMembership: true,
    bankTransfer: true,
    cardPayment: { acceptedForeignCardBrands: ["Visa", "Mastercard", "JCB"] },
  },
}