const apiKey = process.env.TYPESAFE_API_KEY;
if (!apiKey) throw new Error("TYPESAFE_API_KEY를 먼저 설정하세요.");
async function scoreTourFit({ matchesBusPreference, includesVisitedPlace }) {
  const response = await fetch("https://api.typesafe.ai/v1/systemone", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "jev-latest",
      state: {
        "선호 버스와 일치": matchesBusPreference,
        "이미 방문한 관광지가 포함됨": includesVisitedPlace,
      },
      questions: {
        tour_fit: {
          type: "score",
          instructions:
            "이 상품이 버스 선호와 방문 기록에 얼마나 잘 맞는지 평가하세요.",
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

  const result = await response.json();
  return result.answers.tour_fit.score;
}

const scoreA = await scoreTourFit({
  matchesBusPreference: true,
  includesVisitedPlace: false,
});

const scoreB = await scoreTourFit({
  matchesBusPreference: false,
  includesVisitedPlace: true,
});

console.log("테스트 A", scoreA);
console.log("테스트 B", scoreB);
