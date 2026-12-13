export type ReservationStatus =
  | "selected"
  | "requested"
  | "departure_confirmed"
  | "awaiting_payment"
  | "paid";

export type Reservation = {
  id: string;
  agencyId: string;
  detailUrl: string;
  tourName: string;
  departureDate: string;
  travelerCount: number;
  totalPriceKrw: number | null;
  status: ReservationStatus;
  userConfirmedAt: string | null;
};