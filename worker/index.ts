import { AIChatAgent } from "@cloudflare/ai-chat";
import { callable, routeAgentRequest } from "agents";
import { convertToModelMessages, isLoopFinished, streamText, tool } from "ai";
import { createWorkersAI } from "workers-ai-provider";
import puppeteer, { type Page, type Browser } from "@cloudflare/puppeteer";
import z from "zod";
import tours from "./tours.json";
import { type UserPreferences } from "../user-preferences";

export class TravelAgent extends AIChatAgent<Env, UserPreferences> {
  browser?: Browser;
  page?: Page;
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
  initialState: UserPreferences = {
    travelerCount: null,
    preferredPickupLocations: null,
    preferredDepartureDays: null,
    preferredBusType: null,
  };
  @callable()
  resetUserPreferences() {
    this.setState({ ...this.initialState });
    return this.state;
  }
  async onChatMessage() {
    const workerAi = createWorkersAI({ binding: this.env.AI });

    const result = streamText({
      model: workerAi("@cf/zai-org/glm-4.7-flash"),
      system:
        "You are Out of Seoul's day trip assistant. Ask for the departure date if it is missing. Use only verified tour information. Never guess prices or seat availability. Reply in the same language as the user's message.Use searchTours to find trips and getTourDetails to answer questions about a selected trip.Describe search results as tours found in the saved list. Only say a tour is available to book if live booking availability has been verified.For itinerary questions, use only the itinerary returned by getTourDetails. If the user asks for details that are missing, say they are not in the saved itinerary. When the user asks to save a travel preference, call the matching tool.Confirm the change only after the tool succeeds.When replying in Korean, call limousine '리무진 버스' and standard '일반버스'.",
      messages: await convertToModelMessages(this.messages),
      tools: {
        searchTours: tool({
          description: "Find saved day trips by departure date.",
          inputSchema: z.object({
            departureDate: z.iso.date(),
          }),
          execute: async ({ departureDate }) => {
            console.log("searchTours called", departureDate);

            return tours
              .filter((tour) => tour.departureDate === departureDate)
              .map(({ tourName, adultPriceKrw, detailUrl }) => ({
                tourName,
                adultPriceKrw,
                detailUrl,
              }));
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
      },
      stopWhen: isLoopFinished(),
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
