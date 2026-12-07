import { chromium } from "playwright";
import z from "zod";

const tourSchema = z.object({
  agencyId: z.string(),
  tourName: z.string(),
  departureDate: z.iso.date(),
  detailUrl: z.url(),
  remainingSeats: z.number().int().nonnegative().nullable(),
  adultPriceKrw: z.number().int().nonnegative().nullable(),
  pickupLocations: z.array(z.string()).nullable(),
  busType: z.string().nullable(),
  mainCityOrCounty: z.string().nullable(),
  mainProvince: z.string().nullable(),
  itinerary: z.string().nullable(),
});

const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  await page.goto(
    "https://www.themecamp.co.kr/search/depconf_event?startDayFr=2026-12-19&startDayTo=2026-12-19",
    { waitUntil: "domcontentloaded" },
  );
  console.log(await page.title());
  const table = page.locator("table").filter({ hasText: "출발일" }).first();
  const rows = table.locator("tr");

  const detailPage = await browser.newPage();

  const tourCount = Math.min(3, (await rows.count()) - 1);
  let departureDate = "";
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

    const detailUrl = new URL(href, page.url()).href;
    await detailPage.goto(detailUrl, { waitUntil: "domcontentloaded" });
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
    const busType =
      agencyId === "honored" || tourName.includes("리무진") ? "리무진" : null;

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
      console.log("Validation passed", result.data);
    } else {
      console.warn("Validationfailed", result.error.issues);
    }
  }
} finally {
  await browser.close();
}
