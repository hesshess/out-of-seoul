async function searchTourPlaces(keyword){
const serviceKey = process.env.TOUR_API_KEY;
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
if(!res.ok) throw new Error(res.status);

const {response} = await res.json();
if (response.header.resultCode !== "0000"){
    throw new Error(response.header.resultMsg);
}

const items = response.body.items?.item ?? [];
return items.map(({ title, addr1, contentid }) => ({
  title,
  addr1,
  contentid,
}));
}

const places = await searchTourPlaces("강릉");
console.table(places);
