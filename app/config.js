// 여기에 값을 넣어 두면 친구 폰에서도 따로 설정할 필요가 없어요.
// (앱 안의 [여행 › 동기화·지도 설정]에서 입력해도 됩니다. 앱에서 입력한 값이 우선해요.)
window.TRAVEL_CONFIG = {
  // Firebase 콘솔 › 프로젝트 설정 › 내 앱(웹)에서 복사한 firebaseConfig 객체
  // 예) { apiKey: "AIza...", authDomain: "xxx.firebaseapp.com", projectId: "xxx", appId: "1:..." }
  firebase: {
    apiKey: "AIzaSyBu96E8SkAHnRt7mnr4CNLWZ9CmmhPl-ps",
    authDomain: "travel-planner-b317d.firebaseapp.com",
    projectId: "travel-planner-b317d",
    storageBucket: "travel-planner-b317d.firebasestorage.app",
    messagingSenderId: "39016257246",
    appId: "1:39016257246:web:920a45b69a98fe6cf0d44f",
  },

  // Google Cloud 콘솔에서 만든 지도 키 (Maps JavaScript API + Places API (New) 사용 설정)
  // 비워 두면 무료 지도(OpenStreetMap)와 무료 장소검색(Photon)으로 동작해요.
  googleMapsApiKey: 'AIzaSyCcZEVZGTPiTAThWPH6KNsRS4MzhnfD46M',
};
