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
export async function collectTravelSketch(
  start: string,
  end = start,
): Promise<Tour[]> {
  const requestedDate = z.iso.date().safeParse(start);

  if (!requestedDate.success) {
    throw new Error("실행 예시: node collectors/merge-tours.ts 2026-12-19");
  }

  const searchUrl = new URL("https://www.toursketch.co.kr/start_item_xox.html");
  searchUrl.searchParams.set("start", requestedDate.data.replaceAll("-", "/"));
  const endDate = z.iso.date().safeParse(end ?? requestedDate.data);

  if (!endDate.success || endDate.data < requestedDate.data) {
    throw new Error("종료일은 시작일과 같거나 그 이후여야 해요.");
  }

  searchUrl.searchParams.set("end", endDate.data.replaceAll("-", "/"));
  const browser = await chromium.launch();
  const collectedTours = [];

  try {
    const page = await browser.newPage();
    await page.goto(searchUrl.toString(), {
      waitUntil: "domcontentloaded",
      timeout: 15_000,
    });
    console.log(await page.title());
    const listItems = await page.locator("tr").evaluateAll((rows) => {
      const items = [];
      let departureDate = "";

      for (const row of rows) {
        // 새 날짜 칸이 나오면 이후 상품 행에도 같은 날짜를 적용해요.
        const dateCell = row.querySelector(":scope > th[rowspan]");
        if (dateCell) {
          const date = dateCell.textContent?.match(/\d{4}\/\d{2}\/\d{2}/)?.[0];
          departureDate = date?.replaceAll("/", "-") ?? "";
        }

        const link = row.querySelector(
          ':scope > td.left > a[href*="detailview.html?tid="]',
        );
        const tourName = link?.textContent?.trim();
        const href = link?.getAttribute("href");

        if (!departureDate || !tourName || !href) continue;

        items.push({
          departureDate,
          tourName,
          detailUrl: new URL(href, document.baseURI).href,
        });
      }

      return items;
    });

    console.table(listItems);
    for (const item of listItems) {
      try {
        await page.goto(item.detailUrl, {
          waitUntil: "domcontentloaded",
          timeout: 15_000,
        });
        const imageUrls = await page
          .locator('.img_info img[src*="public/goods/"]')
          .evaluateAll((images) => {
            const urls = images.map(
              (image) =>
                new URL(image.getAttribute("src") ?? "", document.baseURI).href,
            );

            return [...new Set(urls)].slice(0, 3);
          });

        console.log("여행스케치 상품 사진", item.detailUrl, imageUrls);

        // 상세 페이지에서 성인 가격을 읽어요.
        const priceText = await page.locator("span.adult").innerText({
          timeout: 5000,
        });
        const priceMatch = priceText.trim().match(/^([\d,]+)\s*원$/);
        const adultPriceKrw = priceMatch
          ? Number(priceMatch[1].replaceAll(",", ""))
          : null;

        const pickupText = await page
          .locator('.detail ul:has(img[alt="출발지역"]) .cts')
          .innerText({ timeout: 5000 });

        const result = tourSchema.safeParse({
          ...item,
          agencyId: "toursketch",
          imageUrls,
          adultPriceKrw,
          pickupLocations: pickupText
            .split(",")
            .map((location) => location.trim()),
          remainingSeats: null,
          busType: null,
          mainCityOrCounty: null,
          mainProvince: null,
          itinerary: null,
        });

        if (!result.success) {
          console.warn("상품 검증 실패", item.detailUrl, result.error.issues);
          continue;
        }
        // 검증을 통과한 상품만 수집 결과에 담아요.
        collectedTours.push({
          ...result.data,
          collectedAt: new Date().toISOString(),
        });
      } catch (error) {
        // 한 상품의 상세 조회가 실패해도 다음 상품을 계속 읽어요.
        console.warn(
          "상세 조회 실패",
          item.detailUrl,
          error instanceof Error ? error.message : String(error),
        );
      }
    }

    console.log(
      `목록 ${listItems.length}건 중 ${collectedTours.length}건 검증 성공`,
    );

    if (listItems.length > 0 && collectedTours.length === 0) {
      throw new Error(
        "목록은 찾았지만 상품 상세 정보를 한 건도 수집하지 못했어요.",
      );
    }
  } finally {
    await browser.close();
  }
  return collectedTours;
}
