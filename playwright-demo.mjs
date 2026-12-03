import { chromium } from "playwright";

const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  await page.goto(
  "https://www.themecamp.co.kr/search/depconf_event?startDayFr=2026-12-03&startDayTo=2026-12-17",
  { waitUntil: "domcontentloaded" },
);
  console.log(await page.title());
  const table = page.locator("table").filter({ hasText: "출발일" }).first();
const rows = table.locator("tr");
const detailPage = await browser.newPage();

const tourCount = Math.min(5, (await rows.count()) - 1);
let departureDate = "";
for (let i = 1; i <= tourCount; i++) {
  const row = rows.nth(i);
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

  const price = await detailPage.locator(
    "xpath=/html/body/div/div[2]/div[1]/div[2]/div[1]/div[1]/table[2]/tbody/tr/td[2]/span"
  ).innerText();

  console.log({ departureDate, tourName, detailUrl, price: price.trim() });
}
} finally {
  await browser.close();
}