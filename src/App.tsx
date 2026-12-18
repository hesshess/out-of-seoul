import { useAgentChat } from "@cloudflare/ai-chat/react";
import { useAgent } from "agents/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";

function App() {
  const [selectedTour, setSelectedTour] = useState<{
    tourName: string;
    departureDate: string;
    detailUrl: string;
    travelerCount: number;
    totalPriceKrw: number | null;
  } | null>(null);

  const agent = useAgent({ agent: "TravelAgent" });

  const {
    messages,
    sendMessage,
    clearHistory,
    status,
    stop,
    addToolApprovalResponse,
  } = useAgentChat({ agent });

  const chatEndRef = useRef<HTMLDivElement>(null);
  const pendingResponse = useRef<{
    startedAt: number;
    messageIndex: number;
  } | null>(null);
  const [firstResponseMs, setFirstResponseMs] = useState<number | null>(null);
  const [dateNotice, setDateNotice] = useState("");

  useEffect(() => {
    const pending = pendingResponse.current;
    if (!pending) return;

    // 전송 이후에 생긴 답변에서 첫 문장이나 검색 결과를 찾아요.
    const hasResponse = messages
      .slice(pending.messageIndex)
      .some(
        (message) =>
          message.role === "assistant" &&
          message.parts.some(
            (part) =>
              (part.type === "text" && part.text.trim().length > 0) ||
              (part.type === "tool-searchTours" &&
                (part.state === "output-error" ||
                  (part.state === "output-available" &&
                    Array.isArray(part.output) &&
                    part.output.length > 0))),
          ),
      );

    if (!hasResponse) return;

    setFirstResponseMs(performance.now() - pending.startedAt);
    pendingResponse.current = null;
  }, [messages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const message = formData.get("input") as string;
    if (!message?.trim()) return;
    setDateNotice("");

    const date = message
      .trim()
      .match(
        /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일에?\s+[^0-9~～]+출발[^0-9~～]*당일여행[^0-9~～]*$/,
      );

    if (date) {
      const [, year, month, day] = date;
      const departureDate = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      const todayInKorea = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());

      if (departureDate < todayInKorea) {
        setDateNotice(
          "요청하신 출발일은 이미 지났어요. 새로운 출발일을 입력해 주세요.",
        );
        return;
      }
    }
    pendingResponse.current = {
      startedAt: performance.now(),
      messageIndex: messages.length,
    };
    setFirstResponseMs(null);
    sendMessage({ text: message });
    e.currentTarget.reset();
  };

  function renderMessage(msg: UIMessage, locale: "ko" | "en") {
    const isKorean = locale === "ko";
    const formatPrice = (price: number | null) =>
      price == null
        ? isKorean
          ? "가격 미확인"
          : "Price unconfirmed"
        : isKorean
          ? `${price.toLocaleString("ko-KR")}원`
          : `₩${price.toLocaleString("en")}`;
    const hasTourResults = msg.parts.some(
      (part) =>
        part.type === "tool-searchTours" &&
        part.state === "output-available" &&
        Array.isArray(part.output) &&
        part.output.length > 0,
    );
    for (const part of msg.parts) {
      if (
        hasTourResults ||
        part.type !== "tool-searchTours" ||
        part.state !== "output-available" ||
        typeof part.output !== "object" ||
        part.output === null ||
        !("error" in part.output)
      ) {
        continue;
      }

      if (part.output.error === "PAST_DEPARTURE_DATE") {
        return (
          <p>
            {isKorean
              ? "요청하신 출발일은 이미 지났어요. 새로운 출발일을 알려주세요."
              : "That departure date has already passed. Please choose a new date."}
          </p>
        );
      }

      if (part.output.error === "INVALID_DATE_RANGE") {
        return (
          <p>
            {isKorean
              ? "종료일은 시작일과 같거나 이후여야 해요. 날짜 범위를 다시 알려주세요."
              : "The end date must be on or after the start date. Please enter a new date range."}
          </p>
        );
      }
    }
    return msg.parts.map((part, i) => {
      if (
        part.type === "tool-searchTours" &&
        part.state === "output-available" &&
        Array.isArray(part.output) &&
        part.output.length > 0
      ) {
        return (
          <ul key={i} className="space-y-3">
            <li>
              {isKorean
                ? `조건에 맞는 당일여행 ${part.output.length}건을 찾았어요.`
                : `Found ${part.output.length} matching day ${part.output.length === 1 ? "trip" : "trips"}.`}
            </li>
            {part.output.map((tour) => (
              <li
                key={tour.detailUrl}
                className="rounded-lg border border-zinc-200 p-4"
              >
                <p className="text-xs font-medium text-zinc-500">
                  {tour.agencyId === "themecamp"
                    ? isKorean
                      ? "테마캠프"
                      : "ThemeCamp"
                    : tour.agencyId === "toursketch"
                      ? isKorean
                        ? "여행스케치"
                        : "Travel Sketch"
                      : isKorean
                        ? "여행사 미확인"
                        : "Agency unconfirmed"}
                </p>
                <a
                  href={tour.detailUrl}
                  target="_blank"
                  rel="noopener"
                  className="font-semibold underline"
                >
                  {tour.tourName}
                </a>
                {tour.agencyId !== "toursketch" &&
                  tour.imageUrls?.length > 0 && (
                    <div className="my-2 grid grid-cols-3 gap-2">
                      {tour.imageUrls.slice(0, 3).map((imageUrl: string) => (
                        <img
                          key={imageUrl}
                          src={imageUrl}
                          referrerPolicy={
                            tour.agencyId === "toursketch"
                              ? "no-referrer"
                              : undefined
                          }
                          alt=""
                          loading="lazy"
                          className="aspect-video w-full rounded object-cover"
                        />
                      ))}
                    </div>
                  )}
                <p>
                  {isKorean ? "출발일" : "Departure date"} {tour.departureDate}
                </p>
                <p>
                  {isKorean ? "성인 1인" : "Per adult"}{" "}
                  {formatPrice(tour.adultPriceKrw)}
                </p>
                <p>
                  {isKorean
                    ? `성인 ${tour.travelerCount}명 총액`
                    : `Total for ${tour.travelerCount} ${tour.travelerCount === 1 ? "adult" : "adults"}`}{" "}
                  {formatPrice(tour.totalPriceKrw)}
                </p>
                <p>
                  {isKorean ? "버스 종류" : "Bus type"}{" "}
                  {tour.busType === "리무진" && !isKorean
                    ? "Limousine coach"
                    : (tour.busType ?? (isKorean ? "미확인" : "Unconfirmed"))}
                </p>
                <p>
                  {isKorean ? "탑승 장소" : "Pickup locations"}{" "}
                  {tour.pickupLocations?.length
                    ? tour.pickupLocations.join(", ")
                    : isKorean
                      ? "미확인"
                      : "Unconfirmed"}
                </p>
                {(tour.matchesBusPreference ||
                  tour.matchesRequestedPickup ||
                  tour.matchesRequestedBudget) && (
                  <ul className="mt-2 list-inside list-disc text-sm text-zinc-600">
                    {tour.matchesBusPreference && (
                      <li>
                        {isKorean
                          ? "선호하는 버스 종류와 일치"
                          : "Matches your preferred bus type"}
                      </li>
                    )}
                    {tour.matchesRequestedPickup && (
                      <li>
                        {isKorean
                          ? "요청한 장소에서 탑승 가능"
                          : "Matches your requested pickup location"}
                      </li>
                    )}
                    {tour.matchesRequestedBudget && (
                      <li>
                        {isKorean
                          ? "요청한 총예산 이내"
                          : "Within your total budget"}
                      </li>
                    )}
                  </ul>
                )}
                <p>
                  {tour.collectedAt && tour.remainingSeats != null
                    ? isKorean
                      ? `수집 당시 ${tour.remainingSeats}석`
                      : `${tour.remainingSeats} ${tour.remainingSeats === 1 ? "seat" : "seats"} at time of collection`
                    : isKorean
                      ? "잔여 좌석 확인 필요"
                      : "Seat availability unconfirmed"}
                </p>
                {tour.collectedAt && (
                  <p className="mt-1 text-xs text-zinc-500">
                    {isKorean ? "정보 확인 시각" : "Data checked"}{" "}
                    {new Date(tour.collectedAt).toLocaleString(
                      isKorean ? "ko-KR" : "en",
                      {
                        timeZone: "Asia/Seoul",
                        dateStyle: "medium",
                        timeStyle: "short",
                      },
                    )}{" "}
                    (KST)
                  </p>
                )}
                <div className="mt-3 border-t border-zinc-200 pt-3">
                  <button
                    type="button"
                    className="mb-2 block rounded bg-zinc-900 px-3 py-2 text-white"
                    onClick={() => setSelectedTour(tour)}
                  >
                    {isKorean ? "이 상품 선택" : "Select this trip"}
                  </button>
                  <a
                    href={tour.detailUrl}
                    className="font-medium underline"
                    target="_blank"
                    rel="noopener"
                  >
                    {isKorean
                      ? "여행사에서 예약 확인"
                      : "Check booking on the agency site"}
                  </a>
                  <p className="mt-1 text-sm text-zinc-600">
                    {isKorean
                      ? "결제 방법은 여행사에서 확인해 주세요."
                      : "Check payment options with the agency."}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        );
      }
      if (hasTourResults && part.type === "text") return null;
      if (part.type === "text")
        return (
          <p key={i} className="whitespace-pre-wrap leading-relaxed">
            {part.text}
          </p>
        );
      if (part.type === "reasoning") return null;
      if (
        part.type === "tool-searchTours" &&
        part.state === "output-available" &&
        Array.isArray(part.output) &&
        part.output.length === 0
      ) {
        return null;
      }
      if (part.type === "tool-searchTours" && part.state === "output-error") {
        return (
          <p key={i} role="alert" className="text-sm text-red-700">
            {isKorean
              ? "저장된 여행 일정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."
              : "Couldn’t load saved trips. Please try again in a moment."}
          </p>
        );
      }
      // 날짜 오류는 모델의 안내 문장으로 보여줘요.
      if (
        part.type === "tool-searchTours" &&
        part.state === "output-available" &&
        typeof part.output === "object" &&
        part.output !== null &&
        "error" in part.output &&
        (part.output.error === "PAST_DEPARTURE_DATE" ||
          part.output.error === "INVALID_DATE_RANGE")
      ) {
        return null;
      }
      if (isToolUIPart(part)) {
        if ("approval" in part && part.state === "approval-requested") {
          return (
            <div
              key={i}
              className="text-sm bg-yellow-50 border border-yellow-300 p-2 rounded my-1"
            >
              <div>
                <strong>Approve {getToolName(part)}?</strong>
              </div>
              {"input" in part && part.input != null && (
                <pre className="mt-1">
                  {JSON.stringify(part.input, null, 2)}
                </pre>
              )}
              <div className="mt-2 flex gap-2">
                <button
                  className="px-3 py-1 bg-green-500 text-white rounded"
                  onClick={() =>
                    addToolApprovalResponse({
                      id: part.approval.id,
                      approved: true,
                    })
                  }
                >
                  Approve
                </button>
                <button
                  className="px-3 py-1 bg-red-500 text-white rounded"
                  onClick={() =>
                    addToolApprovalResponse({
                      id: part.approval.id,
                      approved: false,
                    })
                  }
                >
                  Reject
                </button>
              </div>
            </div>
          );
        }

        if (part.state === "output-denied") {
          return (
            <div
              key={i}
              className="text-sm bg-red-50 border border-red-300 p-2 rounded my-1"
            >
              <strong>{getToolName(part)}</strong> — Rejected
            </div>
          );
        }

        return (
          <div
            key={i}
            className="mt-2 rounded-md border border-zinc-200 bg-zinc-50 p-2 text-xs"
          >
            <div className="flex items-center gap-2">
              <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
                {getToolName(part)}
              </span>
              <span className="text-zinc-500">{part.state}</span>
            </div>
            {"input" in part && part.input != null && (
              <pre className="mt-1 overflow-x-auto text-zinc-600">
                {JSON.stringify(part.input, null, 2)}
              </pre>
            )}
            {part.state === "output-available" && (
              <pre className="mt-1 overflow-x-auto text-zinc-600">
                {JSON.stringify(part.output, null, 2)}
              </pre>
            )}
          </div>
        );
      }
      return null;
    });
  }
  const isWaitingForReply =
    (status === "submitted" || status === "streaming") &&
    firstResponseMs === null;

  const loadingContent = (
    <span
      role="status"
      className="flex items-center gap-2 text-sm text-zinc-600"
    >
      <span
        aria-hidden="true"
        className="h-4 w-4 shrink-0 rounded-full border-2 border-zinc-300 border-t-zinc-700 motion-safe:animate-spin"
      />
      답변을 준비하고 있어요.
    </span>
  );
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <h1 className="shrink-0 text-sm font-semibold tracking-tight">
            🇰🇷 Out of Seoul
          </h1>
          <button
            onClick={clearHistory}
            className="shrink-0 rounded-md px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
          >
            Clear
          </button>

          <button
            onClick={stop}
            className="shrink-0 rounded-md px-2 py-1 text-xs text-red-500 transition hover:bg-red-100 hover:text-red-900"
          >
            Stop
          </button>
          <span className="shrink-0 text-xs text-zinc-500">{status}</span>
          <button
            type="button"
            onClick={async () => {
              try {
                await agent.call("resetUserPreferences", []);
                window.alert("Travel preferences cleared.");
              } catch {
                window.alert(
                  "Could not clear travel preferences. Please try again.",
                );
              }
            }}
          >
            Reset preferences
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!window.confirm("Delete all saved travel history?")) return;

              try {
                await agent.call("clearTravelHistory", []);
                window.alert("Travel history deleted.");
              } catch {
                window.alert(
                  "Could not delete travel history. Please try again.",
                );
              }
            }}
          >
            Delete travel history
          </button>
        </div>
      </header>

      <main className="grid w-full flex-1 items-start gap-4 px-4 pb-24 pt-6 lg:grid-cols-[16rem_minmax(0,1fr)_16rem] lg:px-0">
        <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4 lg:col-start-2 lg:row-start-1">
          {messages.length === 0 && (
            <div className="flex h-full min-h-[40vh] items-center justify-center text-sm text-zinc-400">
              Say something to get started.
            </div>
          )}
          {messages.map((message, index) => {
            // 각 답변 직전의 사용자 메시지로 카드 언어를 정해요.
            const previousUserMessage = messages
              .slice(0, index)
              .findLast((item) => item.role === "user");
            const userText =
              previousUserMessage?.parts
                .flatMap((part) => (part.type === "text" ? [part.text] : []))
                .join(" ") ?? "";
            const locale = /[가-힣]/.test(userText) ? "ko" : "en";
            const isUser = message.role === "user";
            return (
              <div
                key={message.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    isUser
                      ? "bg-zinc-900 text-white"
                      : "border border-zinc-200 bg-white text-zinc-900"
                  }`}
                >
                  {!isUser && index === messages.length - 1 && isWaitingForReply
                    ? loadingContent
                    : renderMessage(message, locale)}
                </div>
              </div>
            );
          })}
          {isWaitingForReply && messages.at(-1)?.role === "user" && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-2.5">
                {loadingContent}
              </div>
            </div>
          )}
          <p className="text-center text-sm text-zinc-600">
            {firstResponseMs === null
              ? "첫 응답 시간 미측정"
              : `첫 응답 ${(firstResponseMs / 1000).toFixed(1)}초`}
          </p>
          <div ref={chatEndRef} className="scroll-mb-24" />
        </div>
        {selectedTour && (
          <aside
            aria-label="선택한 상품"
            className="rounded-lg border border-zinc-200 bg-white p-4 lg:sticky lg:top-28 lg:col-start-1 lg:row-start-1"
          >
            <p className="font-semibold">선택한 상품</p>
            <p>{selectedTour.tourName}</p>
            <p>출발일 {selectedTour.departureDate}</p>
            <p>성인 {selectedTour.travelerCount}명</p>
            <p>
              총액{" "}
              {selectedTour.totalPriceKrw == null
                ? "미확인"
                : `${selectedTour.totalPriceKrw.toLocaleString("ko-KR")}원`}
            </p>
            <a
              href={selectedTour.detailUrl}
              target="_blank"
              rel="noopener"
              className="mt-3 block rounded bg-zinc-900 px-3 py-2 text-center text-white"
            >
              여행사에서 예약 확인
            </a>
          </aside>
        )}
      </main>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white px-4 py-3">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex w-full max-w-2xl gap-2"
        >
          <input
            name="input"
            placeholder="Type a message..."
            autoComplete="off"
            className="min-w-0 flex-1 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-sm"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
          >
            Send
          </button>
        </form>
        {dateNotice && (
          <p
            role="alert"
            className="mx-auto mt-2 max-w-2xl text-sm text-red-700"
          >
            {dateNotice}
          </p>
        )}
      </footer>
    </div>
  );
}

export default App;
