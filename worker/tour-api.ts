
import z from "zod";

const tourApiResponseSchema = z.object({
  response: z.object({
    header: z.object({
      resultCode: z.string(),
      resultMsg: z.string(),
    }),
    body: z.object({
      items: z.union([
        z.literal(""),
        z.object({
          item: z.array(z.object({
            title: z.string(),
            addr1: z.string(),
            contentid: z.string(),
          })),
        }),
      ]),
    }).optional(),
  }),
});


export async function searchTourPlaces(keyword: string, serviceKey: string){

if(!serviceKey) throw new Error("Missing TOUR_API_KEY");

const url = new URL("https://apis.data.go.kr/B551011/KorService2/searchKeyword2");
url.search = new URLSearchParams({
    serviceKey,
    MobileOS:"ETC",
    MobileApp: "OutOfSeoul",
    _type:"json",
    keyword:keyword,
    numOfRows:"5",
    pageNo:"1",
}).toString();

const res = await fetch(url);
if (!res.ok) throw new Error(`HTTP 오류 ${res.status}`);

const { response } = tourApiResponseSchema.parse(await res.json());

if (response.header.resultCode !== "0000") {
  throw new Error(response.header.resultMsg);
}

const items = response.body?.items;
return items && typeof items === "object" ? items.item : [];
}