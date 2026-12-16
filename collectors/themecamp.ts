import { chromium } from "playwright";
import z from "zod";
import type { Tour } from "../domain/tour.ts";

const tourSchema = z.object({
  agencyId: z.string(),
  tourName: z.string(),
  departureDate: z.iso.date(),
  detailUrl: z.url(),
  imageUrls: z.array(z.url()).max(3),
  remainingSeats: z.number().int().nonnegative().nullable(),
  adultPriceKrw: z.number().int().nonnegative().nullable(),
  pickupLocations: z.array(z.string()).nullable(),
  busType: z.string().nullable(),
  mainCityOrCounty: z.string().nullable(),
  mainProvince: z.string().nullable(),
  itinerary: z.string().nullable(),
});
export async function collectThemecamp(
  start: string,
  end = start,
): Promise<Tour[]> {
  const requestedDate = z.iso.date().safeParse(start);

  if (!requestedDate.success) {
    throw new Error("실행 예시: node collectors/merge-tours.ts 2026-12-19");
  }

  const searchUrl = new URL("https://www.themecamp.co.kr/search/depconf_event");
  searchUrl.searchParams.set("startDayFr", requestedDate.data);
  // 종료일을 생략하면 시작일 하루만 수집해요.
  const endDate = z.iso.date().safeParse(end ?? requestedDate.data);

  if (!endDate.success || endDate.data < requestedDate.data) {
    throw new Error("종료일은 시작일과 같거나 그 이후여야 해요.");
  }

  searchUrl.searchParams.set("startDayTo", endDate.data);
  const browser = await chromium.launch();
  const collectedTours = [];

  try {
    const page = await browser.newPage();
    await page.goto(searchUrl.toString(), {
      waitUntil: "domcontentloaded",
      timeout: 15_000,
    });
    console.log(await page.title());
    const table = page.locator("table").filter({ hasText: "출발일" }).first();
    const rows = table.locator("tr");

    const detailPage = await browser.newPage();

    const tourCount = Math.min(10, (await rows.count()) - 1);
    let departureDate = "";
    let foundTourCount = 0;

    for (let i = 1; i <= tourCount; i++) {
      const row = rows.nth(i);
      const seatsText = (await row.locator("td").last().innerText()).trim();
      const remainingSeats = /^\d+$/.test(seatsText) ? Number(seatsText) : null;
      const dateCell = row.locator("td[rowspan]").filter({
        hasText: /\d{4}\.\d{2}\.\d{2}/,
      });

      if (await dateCell.count()) {
        departureDate = (await dateCell.first().innerText()).trim();
      }

      const link = row.locator('a[href*="/goods/goods_view"]');
      if (!(await link.count())) continue;

      const tourName = (await link.innerText()).trim();
      const href = await link.getAttribute("href");

      if (!href) continue;
      foundTourCount++;
      const detailUrl = new URL(href, page.url()).href;
      await detailPage.goto(detailUrl, {
        waitUntil: "domcontentloaded",
        timeout: 15_000,
      });
      const imageUrls = await detailPage
        .locator(
          '.slick-track .slick-slide:not(.slick-cloned) img[src^="/upload/image/goods/main/"]',
        )
        .evaluateAll((images) => {
          const urls = images.map((image) => {
            // 상대 경로를 카드에서 열 수 있는 전체 주소로 바꿔요.
            const src = image.getAttribute("src") ?? "";
            return new URL(src, document.baseURI).href;
          });

          return [...new Set(urls)].slice(0, 3);
        });

      console.log("테마캠프 상품 사진", imageUrls);
      const pickupCell = detailPage
        .locator("tr")
        .filter({ has: detailPage.getByText("승차장소", { exact: true }) })
        .locator("td");

      let pickupLocations = null;

      if ((await pickupCell.count()) === 1) {
        const pickupText = await pickupCell.innerText();
        const locations = pickupText
          .split(",")
          .map((text) => text.trim())
          .filter(Boolean);

        pickupLocations = locations.length > 0 ? locations : null;
      }

      const adultPrices = detailPage.locator('input[name="selectAdultPrice"]');
      const checkedPrice = detailPage
        .locator("tr")
        .filter({ has: detailPage.locator('input[name="opt01"]:checked') })
        .locator('input[name="selectAdultPrice"]');

      const priceField =
        (await adultPrices.count()) === 1 ? adultPrices : checkedPrice;

      const rawPrice =
        (await priceField.count()) === 1
          ? await priceField.getAttribute("value")
          : null;

      const adultPriceKrw =
        rawPrice && /^\d+$/.test(rawPrice) ? Number(rawPrice) : null;
      const itineraryTab = detailPage.locator('a[data-key="linkschedule"]');
      const itinerarySection = detailPage.locator("#linkschedule");

      let itinerary = null;

      if (
        (await itineraryTab.count()) > 0 &&
        (await itinerarySection.count()) > 0
      ) {
        await itineraryTab.click();
        itinerary = (await itinerarySection.innerText()).trim() || null;
      }
      const agencyId = "themecamp";
      const busType = tourName.includes("리무진") ? "리무진" : null;

      const dateText = departureDate.match(/^\d{4}\.\d{2}\.\d{2}/)?.[0];

      if (!dateText) {
        console.warn("출발일을 읽지 못한 상품", tourName);
        continue;
      }

      const normalizedDate = dateText.replaceAll(".", "-");
      const tour = {
        agencyId,
        tourName,
        departureDate: normalizedDate,
        detailUrl,
        imageUrls,
        remainingSeats,
        adultPriceKrw,
        pickupLocations,
        busType,
        mainCityOrCounty: null,
        mainProvince: null,
        itinerary,
      };

      const result = tourSchema.safeParse(tour);

      if (result.success) {
        collectedTours.push({
          ...result.data,
          collectedAt: new Date().toISOString(),
        });
        console.log("Validation passed", result.data);
      } else {
        console.warn("Validationfailed", result.error.issues);
      }
    }
    if (foundTourCount > 0 && collectedTours.length === 0) {
      throw new Error(
        "목록은 찾았지만 상품 상세 정보를 한 건도 수집하지 못했어요.",
      );
    }
  } finally {
    await browser.close();
  }
  return collectedTours;
}
