// 앱 사용법을 익히기 위한 예시 데이터 (개인정보 없음 · 공개된 장소 정보만)
// 날짜는 불러오는 날 기준 한 달 뒤 3박 4일로 자동 설정돼요.
export function makeSample() {
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const s = new Date(); s.setDate(s.getDate() + 30);
  const e = new Date(s); e.setDate(s.getDate() + 3);
  return {
    trip: { title: '도쿄 예시 여행', subtitle: '샘플 데이터 · 자유롭게 지워도 돼요', destination: '도쿄', startDate: ymd(s), endDate: ymd(e), people: 2 },
    items: [
      { key: 'flight', cat: 'flight', status: '후보', name: '인천 ⇄ 나리타 왕복 직항 (예시)', price: '1인 왕복 가격 입력', route: 'ICN T2 ⇄ NRT T1',
        outbound: '1일차 18:00 → 20:20', inbound: '4일차 19:35 → 22:15', detail: '위탁수하물 포함 여부 메모',
        lat: 35.763604, lng: 140.385935, address: 'Narita Airport Terminal 1, Chiba', mapsUrl: 'https://maps.google.com/?cid=15370193527846146809' },
      { key: 'stay', cat: 'stay', status: '후보', name: 'GAFU Tokyo', detail: '오쓰카역 도보 8분', checkin: '15:00~22:00',
        url: 'https://www.booking.com/hotel/jp/gafu-tokyo.ko.html',
        lat: 35.728018, lng: 139.734087, address: '1-chōme-14-11 Minamiōtsuka, Toshima City, Tokyo', mapsUrl: 'https://maps.google.com/?cid=10384820543659533967' },
      { cat: 'stay', status: '후보', name: 'COMMA HOTEL Otsuka', detail: '오쓰카역 도보 8분 · 주방', checkin: '16:00~23:00',
        url: 'https://www.booking.com/hotel/jp/comma-hotel-otsuka.ko.html',
        lat: 35.730080, lng: 139.734116, address: '도쿄도 도시마구 미나미오쓰카 1-36', mapsUrl: 'https://maps.google.com/?cid=9232577667054883466' },
      { cat: 'cafe', status: '후보', name: 'ARUKU COFFEE & GALLERY', detail: '갤러리 카페', hours: '월~토 11:00~18:00 (일 휴무)',
        lat: 35.732626, lng: 139.729713, address: 'Kitaōtsuka 2-chōme-27-4, Toshima', mapsUrl: 'https://maps.google.com/?cid=15805753362098851212' },
      { cat: 'cafe', status: '후보', name: 'noi coffee and bakery', detail: '스페셜티 & 베이커리', hours: '목~화 09:30~18:00 (수 휴무)',
        lat: 35.730015, lng: 139.727141, address: 'Minamiōtsuka 3-chōme-38-14, Toshima', mapsUrl: 'https://maps.google.com/?cid=3059610031555837832' },
    ],
    stops: [
      { day: 1, order: 1, time: '18:00', title: '인천 출발 → 나리타 도착', cat: 'flight', itemKey: 'flight', memo: '입국 심사 후 공항철도로 이동',
        lat: 35.763604, lng: 140.385935, address: 'Narita Airport Terminal 1' },
      { day: 1, order: 2, time: '22:00', title: '숙소 체크인', cat: 'stay', itemKey: 'stay', memo: '늦은 체크인은 미리 문의',
        lat: 35.728018, lng: 139.734087, address: '1-chōme-14-11 Minamiōtsuka, Toshima City, Tokyo' },
      { day: 2, order: 1, time: '09:30', title: 'noi coffee and bakery', cat: 'cafe', memo: '아침 겸 커피',
        lat: 35.730015, lng: 139.727141, address: 'Minamiōtsuka 3-chōme-38-14, Toshima' },
      { day: 4, order: 1, time: '17:30', title: '나리타 출발 → 인천 도착', cat: 'flight', itemKey: 'flight',
        lat: 35.763604, lng: 140.385935, address: 'Narita Airport Terminal 1' },
    ],
  };
}
