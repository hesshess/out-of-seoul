import { mkdir, writeFile } from "node:fs/promises";
import z from "zod";
import type { Tour } from "../domain/tour.ts";
import { collectThemecamp } from "./themecamp.ts";
import { collectTravelSketch } from "./travel-sketch.ts";

const start = z.iso.date().parse(process.argv[2]);
const end = z.iso.date().parse(process.argv[3] ?? start);

if (end < start) {
  throw new Error("종료일은 시작일과 같거나 그 이후여야 해요.");
}

interface TourCollector {
  name: string;
  collect(start: string, end?: string): Promise<Tour[]>;
}

const collectors: TourCollector[] = [
  { name: "테마캠프", collect: collectThemecamp },
  { name: "여행스케치", collect: collectTravelSketch },
];

// 한 여행사가 실패해도 다른 여행사의 결과를 기다려요.
const results = await Promise.allSettled(
  collectors.map(({ collect }) => collect(start, end)),
);

const tours: Tour[] = [];

for (const [index, result] of results.entries()) {
  const { name } = collectors[index];

  if (result.status === "fulfilled") {
    console.log(`${name} ${result.value.length}건 수집`);
    tours.push(...result.value);
  } else {
    console.warn(`${name} 수집 실패`, result.reason);
  }
}

if (results.every((result) => result.status === "rejected")) {
  throw new Error("두 여행사 모두 수집에 실패했어요. 기존 통합 파일을 유지합니다.");
}

await mkdir(new URL("../data/", import.meta.url), { recursive: true });

const outputFile = new URL("../data/tours-collected.json", import.meta.url);
await writeFile(outputFile, JSON.stringify(tours, null, 2), "utf8");
console.log(`통합 상품 ${tours.length}건 저장`);
