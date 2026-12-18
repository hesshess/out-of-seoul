import { AIChatAgent } from "@cloudflare/ai-chat";
import { callable, routeAgentRequest } from "agents";
import { convertToModelMessages, isLoopFinished, streamText, tool } from "ai";
import { createWorkersAI } from "workers-ai-provider";
import puppeteer, { type Page, type Browser } from "@cloudflare/puppeteer";
import z from "zod";
import type { Tour } from "../domain/tour";
import { type UserPreferences } from "../domain/user-preferences";
import { searchTourPlaces } from "./tour-api";
import { hasVisitedPlace, type TravelHistory } from "../domain/travel-history";
import { scoreTourFit } from "./jev";

type TravelAgentState = UserPreferences & {
  travelHistory?: TravelHistory;
};

export class TravelAgent extends AIChatAgent<Env, TravelAgentState> {
  browser?: Browser;
  page?: Page;

  private async loadTours(): Promise<Tour[]> {
    const object = await this.env.TOURS_BUCKET.get("tours-collected.json");

    if (!object) {
      throw new Error("No tours-collected.json in R2.");
    }

    return object.json<Tour[]>();
  }

  async getPage() {
    if (this.page && this.browser?.connected) return this.page;
    this.browser = await puppeteer.launch(this.env.BROWSER);
    this.page = await this.browser.newPage();
    await this.page.setViewport({
      width: 1280,
      height: 720,
    });
    return this.page;
  }

  async closeBrowser() {
    await this.browser?.close();
    this.browser = undefined;
    this.page = undefined;
  }
  initialState: TravelAgentState = {
    travelerCount: null,
    preferredPickupLocations: null,
    preferredDepartureDays: null,
    preferredBusType: null,
  };

  @callable()
  resetUserPreferences() {
    this.setState({ ...this.state, ...this.initialState });
    return this.state;
  }

  @callable()
  clearTravelHistory() {
    this.setState({ ...this.state, travelHistory: [] });
  }

  async onChatMessage() {
    // 모델 호출 전에 데모의 채팅 요청 횟수를 확인해요.
    const { success } = await this.env.CHAT_RATE_LIMITER.limit({
      key: "out-of-seoul-demo",
    });

    if (!success) {
      return new Response("Too many requests. Please try again in a minute.", {
        status: 429,
      });
    }
    const workerAi = createWorkersAI({ binding: this.env.AI });

    const result = streamText({
      model: workerAi("@cf/zai-org/glm-4.7-flash"),
      system: `You are Out of Seoul's day trip assistant. Reply in the language of the user's latest message. If the user explicitly requests a response language, use that language.

Dates and search
- Ask for the departure date if it is missing. Carry forward the search criteria already given when the user answers a follow-up question.
- Preserve the year the user explicitly gives. In Korean departure dates, "26년 12월 19일" means "2026-12-19". Apply this rule to date ranges and short follow-up messages.
- Use searchTours to search saved listings. For a continuous range, call it once with the first and last dates.
- Pass a pickup location or total budget only if the user specifies one for this search. When the user says any pickup location is fine, omit pickupLocation.
-If a Korean request contains an invalid date, reply in Korean and ask only for a valid departure date, unless the user explicitly requests another response language.

Search responses
- On success, the interface displays the tour cards. Keep any reply to a short summary of the result count and matching dates. Do not repeat the card details.
- If no results match, say no saved listings match the requested filters.
- For PAST_DEPARTURE_DATE, ask for a new departure date. For INVALID_DATE_RANGE, ask for a corrected date range.
- If the search fails, say the saved listings could not be searched. Describe seat counts as snapshots of collected data. Confirm current availability only when it has been checked live.
- If the user gives one departure date, search that date only. Use a date range only when the user explicitly gives one.
- If searchTours fails to load saved listings, tell the user to try again later and stop for this turn. Do not retry, call other tools, or ask for more search criteria after this error.
- Call preference-setting tools only when the user explicitly asks to save or change a preference.

Trip details
- Use getTourDetails for questions about a selected trip. Answer using the returned information and say when a detail is unavailable.
- If the itinerary gives a time for the requested pickup stop, report it even if the stop is labeled 경유. If asked only for the pickup time, answer in one sentence.

Preferences and travel history
- When asked to save a preference, call the matching tool and confirm after it succeeds.
- If a past visit has a month and day but no year, ask for the year before calling addTravelHistory.`,
      messages: await convertToModelMessages(this.messages),
      tools: {
        searchTours: tool({
          description:
            "Find saved day trips by date. Use pickupLocation for the boarding stop, travelerCount for the number of adults, and maxTotalBudgetKrw for the whole group's budget in Korean won. For a continuous date range, call searchTours once. Pass the first day as departureDate and the last day as departureDateTo.",
          inputSchema: z.object({
            departureDate: z.iso.date(),
            pickupLocation: z.string().trim().min(1).optional(),
            travelerCount: z.number().int().positive().optional(),
            maxTotalBudgetKrw: z.number().int().nonnegative().optional(),
            departureDateTo: z.iso.date().optional(),
          }),
          execute: async ({
            departureDate,
            pickupLocation,
            travelerCount,
            maxTotalBudgetKrw,
            departureDateTo,
          }) => {
            // 한국 시간 기준 오늘 날짜를 YYYY-MM-DD로 구해요.
            const todayInKorea = new Intl.DateTimeFormat("sv-SE", {
              timeZone: "Asia/Seoul",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).format(new Date());

            if (departureDate < todayInKorea) {
              return {
                error: "PAST_DEPARTURE_DATE",
              };
            }
            // 종료일을 생략하면 출발일 하루만 검색해요.
            const endDate = departureDateTo ?? departureDate;

            if (endDate < departureDate) {
              return { error: "INVALID_DATE_RANGE" };
            }
            const adultCount = travelerCount ?? this.state.travelerCount ?? 1;
            const preferredBusType = this.state.preferredBusType;
            const travelHistory = this.state.travelHistory ?? [];

            // 검색어에서 공백을 제거해요.
            const pickupQuery = pickupLocation?.replace(/\s+/g, "");
            const tours = await this.loadTours();
            const candidates = tours
              .filter(
                (tour) =>
                  tour.departureDate >= departureDate &&
                  tour.departureDate <= endDate,
              )
              .filter(
                (tour) =>
                  !pickupQuery ||
                  tour.pickupLocations?.some((location) =>
                    location.replace(/\s+/g, "").includes(pickupQuery),
                  ),
              )
              .filter(
                (tour) =>
                  tour.remainingSeats == null ||
                  tour.remainingSeats >= adultCount,
              )
              .map((tour) => {
                const matchesBusPreference =
                  preferredBusType != null && tour.busType === preferredBusType;

                const includesVisitedPlace = (tour.attractionIds ?? []).some(
                  (id) => hasVisitedPlace(travelHistory, id),
                );

                return {
                  agencyId: tour.agencyId,
                  tourName: tour.tourName,
                  departureDate: tour.departureDate,
                  detailUrl: tour.detailUrl,
                  imageUrls: tour.imageUrls ?? [],
                  adultPriceKrw: tour.adultPriceKrw,
                  travelerCount: adultCount,
                  totalPriceKrw:
                    tour.adultPriceKrw === null
                      ? null
                      : tour.adultPriceKrw * adultCount,
                  matchesBusPreference,
                  matchesRequestedPickup: Boolean(pickupQuery),
                  matchesRequestedBudget: maxTotalBudgetKrw !== undefined,
                  includesVisitedPlace,
                  score:
                    Number(matchesBusPreference) - Number(includesVisitedPlace),
                  busType: tour.busType ?? null,
                  pickupLocations: tour.pickupLocations ?? [],
                  collectedAt: tour.collectedAt ?? null,
                  remainingSeats: tour.remainingSeats ?? null,
                };
              })
              .filter(({ totalPriceKrw }) => {
                if (maxTotalBudgetKrw === undefined) return true;
                if (totalPriceKrw === null) return false;
                return totalPriceKrw <= maxTotalBudgetKrw;
              });
            try {
              const scoredTours = await Promise.all(
                candidates.map(async (tour) => ({
                  ...tour,
                  jevScore: await scoreTourFit(
                    {
                      matchesBusPreference: tour.matchesBusPreference,
                      includesVisitedPlace: tour.includesVisitedPlace,
                    },
                    this.env.TYPESAFE_API_KEY,
                  ),
                })),
              );

              return scoredTours.sort((a, b) => b.jevScore - a.jevScore);
            } catch {
              // Jev 호출이 실패하면 기존 점수로 정렬해요.
              return candidates.sort((a, b) => b.score - a.score);
            }
          },
        }),
        setTravelerCount: tool({
          description:
            "Save the user's usual group size when they ask to remember it.",
          inputSchema: z.object({
            travelerCount: z.number().int().positive(),
          }),
          execute: async ({ travelerCount }) => {
            this.setState({ ...this.state, travelerCount });
            console.log("Saved traveler count", this.state.travelerCount);
            return { travelerCount };
          },
        }),
        setPreferredPickupLocations: tool({
          description:
            "Save the four pickup locations the user explicitly asks to remember.",
          inputSchema: z.object({
            preferredPickupLocations: z
              .array(z.string().trim().min(1))
              .length(4),
          }),
          execute: async ({ preferredPickupLocations }) => {
            this.setState({ ...this.state, preferredPickupLocations });
            return { preferredPickupLocations };
          },
        }),
        setPreferredBusType: tool({
          description:
            "Save the user's preferred bus type when they ask to remember it.",
          inputSchema: z.object({
            preferredBusType: z.enum(["standard", "limousine"]),
          }),
          execute: async ({ preferredBusType }) => {
            this.setState({ ...this.state, preferredBusType });
            return { preferredBusType };
          },
        }),
        setPreferredDepartureDays: tool({
          description:
            "Save the user's preferred departure days when asked. For weekends, use sat and sun.",
          inputSchema: z.object({
            preferredDepartureDays: z
              .array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]))
              .min(1)
              .max(7),
          }),
          execute: async ({ preferredDepartureDays }) => {
            this.setState({ ...this.state, preferredDepartureDays });
            return { preferredDepartureDays };
          },
        }),
        resetUserPreferences: tool({
          description:
            "Clear all saved travel preferences only when the user explicitly asks.",
          inputSchema: z.object({}),
          execute: async () => this.resetUserPreferences(),
        }),
        getUserPreferences: tool({
          description: "Read the user's saved travel preferences when asked.",
          inputSchema: z.object({}),
          execute: async () => this.state,
        }),
        getTourDetails: tool({
          description:
            "Get pickup locations and itinerary using the detail URL from searchTours.",
          inputSchema: z.object({
            detailUrl: z.url(),
          }),
          execute: async ({ detailUrl }) => {
            console.log("getTourDetails called", detailUrl);
            const tours = await this.loadTours();
            const tour = tours.find((tour) => tour.detailUrl === detailUrl);
            return tour ?? null;
          },
        }),
        navigate: tool({
          description: "Navigate to a website",
          inputSchema: z.object({
            url: z.url().meta({
              description:
                "The url of the page that you want to go to with http://",
            }),
          }),
          execute: async ({ url }) => {
            const page = await this.getPage();
            await page.goto(url);
            return { ok: true, title: await page.title() };
          },
        }),
        closeBrowser: tool({
          description: "Close the browser session",
          inputSchema: z.object({}),
          execute: async () => {
            await this.closeBrowser();
            return { ok: true };
          },
        }),
        addTravelHistory: tool({
          description:
            "Record a past trip when the user asks. Use null if the visit date is unknown, and an empty list if attractions are not provied.",
          inputSchema: z.object({
            visitedOn: z.iso.date().nullable(),
            region: z.string().trim().min(1),
            attractions: z.array(z.string().trim().min(1)),
          }),
          execute: async (entry) => {
            let region = entry.region;
            const attractionIds: Record<string, string> = {};

            // 강릉시와 강릉을 같은 지역으로 비교해요.
            const regionName = entry.region.replace(/[시군구]$/, "");

            const attractions = await Promise.all(
              entry.attractions.map(async (name) => {
                const candidates = await searchTourPlaces(
                  name,
                  this.env.TOUR_API_KEY,
                );

                const matches = candidates.filter(
                  ({ title, addr1 }) =>
                    (title === name || title === `${regionName} ${name}`) &&
                    addr1
                      .split(/\s+/)
                      .some(
                        (part) => part.replace(/[시군구]$/, "") === regionName,
                      ),
                );

                // 후보가 하나로 좁혀지지 않으면 입력한 이름을 보관해요.
                if (matches.length !== 1) return name;

                const { title, addr1, contentid } = matches[0];
                region =
                  addr1
                    .split(/\s+/)
                    .find(
                      (part) => part.replace(/[시군구]$/, "") === regionName,
                    ) ?? region;
                attractionIds[title] = contentid;
                return title;
              }),
            );

            const normalizedEntry = {
              ...entry,
              region,
              attractions,
              attractionIds,
            };
            const travelHistory = [
              ...(this.state.travelHistory ?? []),
              normalizedEntry,
            ];

            this.setState({ ...this.state, travelHistory });
            return normalizedEntry;
          },
        }),
        getTravelHistory: tool({
          description: "Read the user's saved travel history when asked.",
          inputSchema: z.object({}),
          execute: async () => this.state.travelHistory ?? [],
        }),
        searchTourPlaces: tool({
          description:
            "Search TourAPI for tourist places by name. Return matching candidates.",
          inputSchema: z.object({
            keyword: z.string().trim().min(1),
          }),
          execute: ({ keyword }) =>
            searchTourPlaces(keyword, this.env.TOUR_API_KEY),
        }),
        deleteTravelHistory: tool({
          description:
            "Delete all travel history entries matching the visit date and TourAPI ID. Only call when the user explicitly asks to delete them.",
          inputSchema: z.object({
            visitedOn: z.iso.date(),
            contentId: z.string().min(1),
          }),
          execute: ({ visitedOn, contentId }) => {
            const history = this.state.travelHistory ?? [];

            // 날짜와 관광지 ID가 모두 일치하는 기록을 제외해요.
            const travelHistory = history.filter(
              (entry) =>
                !(
                  entry.visitedOn === visitedOn &&
                  Object.values(entry.attractionIds ?? {}).includes(contentId)
                ),
            );

            this.setState({ ...this.state, travelHistory });
            return { deletedCount: history.length - travelHistory.length };
          },
        }),
      },
      onFinish: ({ steps, totalUsage }) => {
        console.log("[LLM usage]", {
          steps: steps.length,
          inputTokens: totalUsage.inputTokens,
          outputTokens: totalUsage.outputTokens,
        });
      },
      stopWhen: [
        isLoopFinished(),
        ({ steps }) =>
          steps.at(-1)?.content.some((part) => {
            if (part.type === "tool-error") {
              return part.toolName === "searchTours";
            }

            return (
              part.type === "tool-result" &&
              part.toolName === "searchTours" &&
              Array.isArray(part.output) &&
              part.output.length > 0
            );
          }) ?? false,
      ],
    });

    return result.toUIMessageStreamResponse();
  }
}

export default {
  async fetch(request, env) {
    return (
      (await routeAgentRequest(request, env)) ??
      new Response(null, { status: 404 })
    );
  },
} satisfies ExportedHandler<Env>;
