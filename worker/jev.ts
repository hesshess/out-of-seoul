import z from "zod";

export async function scoreTourFit(
  state: {
    matchesBusPreference: boolean;
    includesVisitedPlace: boolean;
  },
  apiKey: string,
): Promise<number> {
  const response = await fetch("https://api.typesafe.ai/v1/systemone", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "jev-latest",
      state,
      questions: {
        tour_fit: {
          type: "score",
          instructions:
            "이 상품이 버스 선호와 방문 기록에 얼마나 잘 맞는지 평가하세요. matchesBusPreference는 선호 버스 일치 여부, includesVisitedPlace는 방문한 관광지 포함 여부",
          criteria: [
            "선호 버스가 아니고, 이미 방문한 관광지가 포함됨",
            "선호 버스이거나 이미 방문한 관광지가 없음. 두 조건 중 하나만 충족함",
            "선호 버스이고, 이미 방문한 관광지가 없음",
          ],
        },
      },
    }),
  });

  if (!response.ok) throw new Error(`Jev API 오류 ${response.status}`);

  const result = z
    .object({
      answers: z.object({
        tour_fit: z.object({
          score: z.number(),
        }),
      }),
    })
    .parse(await response.json());

  return result.answers.tour_fit.score;
}
