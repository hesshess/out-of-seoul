export type UserPreferences = {
  travelerCount: number | null
  preferredPickupLocations: string[] | null;
  preferredDepartureDays: (
    | "mon"
    | "tue"
    | "wed"
    | "thu"
    | "fri"
    | "sat"
    | "sun"
  )[] | null;
  preferredBusType: "standard" | "limousine" | null;
};

