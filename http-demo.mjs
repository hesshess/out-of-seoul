const url =
  "https://www.themecamp.co.kr/search/depconf_event?startDayFr=2026-12-03&startDayTo=2026-12-17";

const response = await fetch(url);
console.log("HTTP 상태", response.status);

if (!response.ok) {
  throw new Error(`요청 실패. HTTP ${response.status}`);
}

const html = await response.text();
console.log("강릉 상품이 HTML에 있나요", html.includes("강릉 해안선열차"));