import { AIChatAgent } from "@cloudflare/ai-chat";
import { routeAgentRequest } from "agents";
import { convertToModelMessages, isLoopFinished, streamText, tool } from "ai";
import { createWorkersAI } from "workers-ai-provider";
import puppeteer, { type Page, type Browser } from "@cloudflare/puppeteer";
import z from "zod";
import tours from "./tours.json";

export class TravelAgent extends AIChatAgent<Env> {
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

  async onChatMessage() {
    const workerAi = createWorkersAI({ binding: this.env.AI });

    const result = streamText({
      model: workerAi("@cf/zai-org/glm-4.7-flash"),
      system:
        "You are Out of Seoul's day trip assistant. Ask for the departure date if it is missing. Use only verified tour information. Never guess prices or seat availability. Reply in the same language as the user's message.Use searchTours to find trips and getTourDetails to answer questions about a selected trip.Describe search results as tours found in the saved list. Only say a tour is available to book if live booking availability has been verified.For itinerary questions, use only the itinerary returned by getTourDetails. If the user asks for details that are missing, say they are not in the saved itinerary.",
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
