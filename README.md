# Out of Seoul

엄마가 서울에서 출발하는 당일 버스여행을 더 쉽게 찾을 수 있도록 만드는 AI 에이전트입니다.

## 누구를 위한 에이전트인가요

서울에서 출발하는 당일 버스여행을 즐기는 **저희 엄마**를 위해 만들고 있습니다. 여행 한 번을 고르려면 여러 여행사 사이트를 열어 출발일, 가격, 탑승 장소, 일정을 하나씩 확인해야 합니다.

Out of Seoul은 이 검색과 확인 과정을 대신합니다. 엄마가 채팅으로 “12월 12일에 출발하는 당일여행 찾아줘”라고 말하면 해당 날짜의 상품을 찾아주고, “이 여행은 어디서 타?”라고 물으면 탑승 장소와 일정을 보여줍니다.

## 지금 되는 것

- **테마캠프 상품 수집.** 별도의 Playwright 데모 스크립트에서 여행사 사이트의 상품 정보를 수집하고, Zod로 데이터 형식을 검증합니다.
- **채팅으로 상품 검색 및 상세 조회.** 에이전트는 미리 저장한 테마캠프 샘플 데이터에서 출발일로 상품을 찾고, 탑승 장소와 일정을 보여줍니다.
- **여행 선호도 저장 및 조회.** 여행 인원, 선호 탑승 장소, 출발 요일, 버스 종류를 저장하고 다시 불러올 수 있습니다.
- **과거 여행 기록 등록 및 조회.** TourAPI에서 일치하는 관광지를 찾으면 지역명과 관광지명을 정리하고 관광지 ID를 함께 저장합니다. 예를 들어 `강릉`, `경포대`는 `강릉시`, `강릉 경포대`로 저장됩니다.

## 아직 안 되는 것

- **최신 상품과 잔여 좌석 확인.** 채팅 검색은 저장된 샘플 데이터를 사용합니다. 채팅 요청이 들어올 때 여행사 사이트에서 최신 정보를 가져오는 기능은 아직 연결하지 않았습니다.
- **여러 여행사 통합 검색.** 현재 수집과 검색은 테마캠프 데이터로 테스트하고 있습니다.
- **개인화 추천.** 선호도와 방문 기록을 저장하는 단계까지 구현했습니다. 다음 단계에서는 선호 탑승 장소와 맞는 상품을 우선 보여주고, 이미 다녀온 관광지가 포함된 상품은 추천 순위를 낮출 계획입니다.






---------------------------------------------------
# Out of Seoul

*There's more to Korea.*

## Project Basics

**Agent name**

Out of Seoul

**One-sentence description**

Out of Seoul is an AI agent that searches multiple tour operators for day trips by bus from Seoul, recommends trips based on traveler preferences and visit history, and helps travelers book tours and track payment deadlines and departure confirmations.

**Tools**

- TypeScript
- Cloudflare Workers
- Cloudflare Agents SDK
- Cloudflare Browser Rendering
- Durable Objects
- Structured Outputs
- Cloudflare Workflows
- AI Gateway
- React
- Claude Code
- MCP Apps, optional

## Section 1. Understand the Client

### Who is your client?

My first user is my mother. She takes day trips by bus with a friend almost every week. I help them search several tour operator websites, compare trips, and book for two.

### What is her routine like?

She enjoys exploring different parts of Korea and likes to visit somewhere new each week. Tour listings are spread across several websites, and each operator presents trip details and handles bookings differently. She asks me to find suitable options and help book the trip she chooses.

## Section 2. Understand the Work

### What task will the agent take on?

The agent will find and compare trips that match the traveler's requirements and preferences. It will also explain how to book the selected tour and help keep track of payment deadlines, departure confirmation, and final pickup details.

### How often does the task come up, and how long does it take?

It comes up at least once a week. Finding and comparing suitable tours across multiple websites currently takes up to 30 minutes.

### How is the task handled today?

1. Choose a travel date.
2. Visit each tour operator's website and look for day trips on that date.
3. Check the destinations against past trips, paying particular attention to recent visits.
4. Check pickup points and compare travel distance, bus type, price, and itinerary.
5. Shortlist suitable trips for two people and check availability.
6. Choose a tour and book it with the operator.
7. Follow the operator's payment instructions and track the deadline.
8. Check whether the departure is confirmed and verify the final pickup details.

### Which steps take the most effort?

Comparing tours across websites takes the most effort. Each listing has a different combination of price, destination, bus type, and pickup point, and I also have to check whether the travelers have already visited the destination. After booking, I still need to track payment and departure confirmation according to the operator's process.

### What tools are used today?

- [Theme Camp](https://www.themecamp.co.kr/)
- [Tour Sketch](https://www.toursketch.co.kr/start_item_xox.html)
- [Honored](https://honored.kr/schedule-calendar?boardingAreaIds=8,5,3)
- [Good Morning Travel](https://gmtr.co.kr/html2/index.html)

In my experience, Theme Camp, Tour Sketch, and Good Morning Travel sometimes let travelers reserve first and pay by bank transfer after the departure is confirmed. Honored has required payment at booking. The agent will check the terms for each listing.

### Why this task?

It is a recurring task with clear requirements and preferences. The agent needs to gather information from multiple sources, compare it against a traveler's preferences and history, and explain its recommendations well enough for the traveler to choose and book a trip. I can test the workflow with someone who already takes these trips regularly and get direct feedback.

## Section 3. Describe the Finished Experience

### What does it look like when the traveler uses the agent?

My mother asks for a day trip she can take with a friend the following week. The agent checks her saved preferences and visit history, searches tour listings, and compares the matching options. Each recommendation explains why the trip fits and shows the booking and payment terms the agent was able to verify.

Once she chooses a trip, the agent guides her through the operator's booking process. It saves the reservation details she confirms and reminds her when payment, departure confirmation, or pickup details need attention.

### Before and after

**Before**

The traveler checks each website individually, compares trip details and past destinations, and keeps track of each operator's payment and departure confirmation process.

**After**

The traveler describes the trip she wants and receives a ranked shortlist with booking links. After choosing a trip and booking with the operator, she can record the reservation and keep track of follow-up dates in the same place.

### Example requests

> "Find a day trip for me and a friend next Saturday. Leave out places we've visited recently."

> "I'd like an inexpensive trip to Gyeonggi or Chungcheong this time. A standard coach is fine if the ride is short."

> "Find day trips on a limousine coach for next week."

### Example result

These tours are fictional. The example shows how the agent might answer a request for an inexpensive trip with a short ride.

| Detail | Tour A | Tour B | Tour C |
|---|---|---|---|
| Destination | Yesan, South Chungcheong | Gangneung, Gangwon | Jecheon, North Chungcheong |
| Pickup point | Yangjae Station | Jamsil Station | Gyodae Station |
| Bus type | Standard coach | Limousine coach | Limousine coach |
| Price per person | KRW 39,000 | KRW 69,000 | KRW 59,000 |
| Total for two | KRW 78,000 | KRW 138,000 | KRW 118,000 |
| Visited recently | No | Yes | No |
| Payment | Bank transfer later | Payment at booking | Bank transfer later |

**Recommendation**

Tour A, the Yesan day trip, is the best fit for this request. It has the lowest price at KRW 78,000 for two, the travelers have not visited Yesan recently, and the relatively short ride makes a standard coach a reasonable choice.

Live results also include the original listing link, when the listing was checked, booking availability, and the detailed itinerary where available.

## Section 4. Work Backward from the Finished Experience

### Required travel conditions

- The tour must depart from Seoul by bus and return the same day.
- The departure date must match the traveler's requested date. Saturday is the usual choice.
- In the lead-up to major holidays and peak vacation periods, exclude Gangwon Province and other destinations that require a long drive because of traffic congestion.

### Ranking preferences

- **Price.** Prefer tours that cost KRW 100,000 or less per person.
- **Bus type and ride time.** Prefer limousine coaches and shorter stretches of continuous riding to reduce back discomfort. Longer trips remain eligible outside the periods covered by the destination exclusions. A standard coach is acceptable on a shorter route when the price is attractive.
- **Pickup point.** Express Bus Terminal comes first, followed by Gyodae Station. Jamsil Station and Seoul Station share the next rank, followed by Yangjae Station.
- **Visit history.** Prioritize destinations the travelers have not visited recently. Exclude recent destinations when the traveler explicitly asks to leave them out.

### Workflow

1. Accept a natural-language travel request and extract the date, party size, budget, destinations of interest, and any explicit requirements.
2. Retrieve the traveler's saved preferences and visit history.
3. Search the supported operators and convert their listings into a common data structure.
4. Filter listings against the required conditions and rank the matches using the traveler's preferences.
5. Present a shortlist with recommendation reasons, original listing links, and verified booking and payment terms.
6. Let the traveler choose a tour and guide them through the operator's booking process.
7. Save the reservation status and payment dates the traveler confirms.
8. Remind the traveler when payment, departure confirmation, or final pickup details need attention.

### Where does the traveler stay in control?

The traveler makes the final selection. Any external booking, payment, or cancellation action requires explicit approval. If availability or payment terms cannot be verified, the agent marks them as needing confirmation.

### What information and tools does the agent need?

**Traveler information**

- Default party size of two.
- Requested date, budget, and any requirements or preferences for the current trip.
- Saved travel preferences.
- Past destinations and visit dates.

**Tour information**

- Operator, tour name, and departure date.
- Destinations, attractions, and detailed itinerary.
- Pickup points and times, bus type, and ride time when available.
- Price per person and total cost for the party.
- Booking availability, departure confirmation status, and booking and payment terms.
- Original listing URL and time last checked.

**Agent tools**

| Tool | Purpose |
|---|---|
| `searchTours` | Search listings from supported tour operators. |
| `getTourDetails` | Retrieve details from an individual listing. |
| `getUserPreferences` | Retrieve saved traveler preferences. |
| `getTravelHistory` | Retrieve past destinations and visit dates. |
| `compareTours` | Check requirements and rank matching tours. |
| `saveReservation` | Save reservation details and status confirmed by the traveler. |
| `updateTravelHistory` | Record a completed visit. |
| `scheduleReminder` | Schedule reminders for payment and departure checks. |

### Minimum viable product

1. Search and extract live tour listings from at least one operator.
2. Convert the listings into a common data structure.
3. Save traveler preferences and visit history.
4. Filter and compare tours against the traveler's requirements.
5. Explain why each recommended tour fits.
6. Link to the operator's booking page.
7. Record the selected tour and any confirmed reservation status.

Once this workflow is working, add more tour operators and expand reservation tracking and reminders.

### Project scope

The challenge excludes automatic card payments and bank transfers, bookings or cancellations without approval, automated calls to tour operators, automatic reading of text messages, bypassing CAPTCHAs or website access restrictions, international and overnight trip searches, flight and accommodation booking, multilingual support, and a commercial service for multiple users.

Booking automation may be considered later, depending on each operator's booking system and terms of use.

## Section 5. Verify the Results

### How will you check the output?

Each recommendation will include the original listing link and the time the agent checked it. I will compare key fields, including price, departure date, pickup point, and bus type, with the source page. I will also ask my first user to evaluate whether the recommendations fit her preferences and make it easier to choose and book a tour.

### Success criteria

- Collect live listings from at least one tour operator.
- Compare at least 20 listings against their original pages and aim for at least 95 percent extraction accuracy across key fields.
- Recommend tours that meet the traveler's required conditions.
- Exclude recently visited destinations when requested or rank them lower when visit history is a preference.
- Clearly flag unverified booking availability.
- Reduce search and comparison time by at least 50 percent compared with a manual search using the same requirements.
- Enable the first user to choose a recommended tour and proceed with booking through the operator.

### How will the agent handle unclear requests or missing information?

If the date or another required condition is unclear, the agent asks a follow-up question. If no tours match, it asks which condition the traveler would consider relaxing.

If an operator's website is unavailable, the agent identifies the operator it could not check and shows results from the sources it could access. Missing prices, bus types, availability, or payment terms are marked as unverified. The agent records a reservation as confirmed only after the booking has been verified.

## Section 6. Understand Why People Would Keep Using It

### Why would travelers come back?

The agent saves time on a task that comes up every week. As visit history grows, it can suggest places the traveler has yet to explore. Saved preferences make it easier to start each search, and reservation tracking keeps payment deadlines and departure updates from different operators in one place.

### Who might pay for it?

Initial users include frequent day-trip travelers and people who help family members find and book tours. A future audience includes international residents in Seoul and visitors who want to explore other parts of Korea. English-language search, comparison, and booking guidance could make Korean-language tour sites easier to use. Booking eligibility and payment options for international travelers would need to be verified with each operator.

A subscription of KRW 5,000 to 10,000 per month is one possible model for frequent users. User interviews would help assess demand and willingness to pay.

## Questions for the Forum

**Product question**

Would personalized search and comparison give travelers enough reason to use Out of Seoul regularly? How much value would tracking payment deadlines and departure confirmations add after booking?

**Technical question**

The tour operators use different website structures. For extracting tour details, how would operator-specific extractors compare with a general-purpose browser agent in terms of accuracy, operating cost, and maintenance?
