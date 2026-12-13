export type TravelHistoryEntry = {
  visitedOn: string | null;
  region: string;
  attractions: string[];
  attractionIds?: Record<string, string>;
};

export type TravelHistory = TravelHistoryEntry[];

export function hasVisitedPlace(
  travelHistory: TravelHistory,
  contentId: string,
): boolean {
  return travelHistory.some((entry) =>
    Object.values(entry.attractionIds ?? {}).includes(contentId)
  );
}