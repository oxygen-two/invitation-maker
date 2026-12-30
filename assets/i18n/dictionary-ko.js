/* Korean studio copy.

   Grouped by the surface a string appears on, not by a flat id space, so a
   translator can open one section and see a whole screen's worth of context.
   Keys must stay identical across every dictionary — tests/i18n.test.js
   compares the key sets and fails on any drift.

   Not in here, deliberately: the English words baked into the template
   artwork (INVITATION, DATE, PLACE, HOST, and the MEET/CAFE/WALK/DINNER
   course labels). Those are decorative typography, conventional on Korean
   invitations too, and translating them breaks the layouts they were
   letterspaced for. They are not translation targets. */
(function exposeDictionaryKo(root, factory) {
  const dictionary = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = dictionary;
  }

  root.InvitationI18n?.register("ko", dictionary);
  root.InvitationDictionaryKo = dictionary;
})(typeof globalThis === "object" ? globalThis : this, function createDictionaryKo() {
  return {
    meta: {
      title: "Invitation Studio",
      description: "마음에 드는 디자인에 나만의 이야기를 담아보세요. 생일부터 소중한 모임까지, 나만의 초대장을 만드는 Invitation Studio.",
      ogLocale: "ko_KR",
      ogTitle: "Invitation Studio · 작은 초대, 소중한 순간",
      ogDescription: "마음에 드는 디자인에 나만의 이야기를 담아보세요. 생일부터 소중한 모임까지, 나만의 초대장을 만들어보세요.",
      ogImageAlt: "봉투 로고와 Invitation Studio — 작은 초대, 소중한 순간",
      twitterTitle: "Invitation Studio · 작은 초대, 소중한 순간",
      twitterDescription: "마음에 드는 디자인에 나만의 이야기를 담아 나만의 초대장을 만들어보세요.",
      twitterImageAlt: "봉투 로고와 Invitation Studio — 작은 초대, 소중한 순간",
      schemaDescription: "생일, 결혼, 모임처럼 소중한 날의 모바일 초대장을 무료로 만드는 웹 앱이에요. 회원가입 없이 디자인을 고르고 내용을 채워, 사진이 담긴 HTML 파일로 내려받거나 링크로 공유할 수 있어요."
    },

    lang: {
      switcherDescription: "스튜디오 표시 언어"
    },

    header: {
      tagline: "작은 날도, 특별하게.",
      footerNote: "작은 초대, 소중한 순간.",
      guideLink: "사용법",
      aboutLink: "소개",
      privacyLink: "개인정보처리방침",
      termsLink: "이용약관",
      footerNavLabel: "바닥글 링크"
    },

    /* The cookie / analytics consent banner (assets/site/consent.js). It is
       injected into every page that loads analytics — the studio, the guest
       page and the local viewer included — so its copy lives here rather than
       in the site dictionaries, which only the landing, the guide and the two
       legal pages load. */
    consent: {
      regionLabel: "쿠키 및 분석 동의",
      message: "방문 통계를 켜도 될까요? 초대장에 쓴 내용은 통계로 보내지 않아요.",
      skipLink: "쿠키 설정으로 건너뛰기",
      privacyLink: "개인정보처리방침 보기",
      accept: "분석 허용",
      deny: "필수만 사용"
    },

    nav: {
      skipToContent: "본문으로 건너뛰기",
      stepsLabel: "제작 단계",
      gallery: "01 디자인",
      edit: "02 내용 편집",
      finish: "03 완성",
      library: "보관함",
      viewsLabel: "화면 전환",
      viewEditor: "제작",
      viewPreview: "미리보기",
      viewLibrary: "보관함"
    },

    maker: {
      headingGallery: "어떤 날을 초대할까요?",
      headingEdit: "나만의 초대장을 완성하세요"
    },

    gallery: {
      pickerLabel: "초대장 템플릿 선택",
      occasionListLabel: "행사 유형",
      groupCelebrate: "축하",
      groupMilestone: "인생의 순간",
      groupFamily: "가족",
      groupGather: "모임",
      designLabel: "디자인 선택",
      designListLabel: "템플릿 디자인",
      showAll: "전체 보기",
      showAllCount: "{count}개 전체 보기",
      collapse: "접기",
      apply: "이 디자인으로 만들기",
      continueToEditor: "내용 편집하기",
      undo: "되돌리기",
      start: "이 디자인으로 시작",
      startNamed: "{name} 디자인으로 시작",
      keepDraft: "현재 초안 유지",
      applied: "적용됨",
      selectTemplate: "{name} 템플릿 선택",
      selectTemplateApplied: ", 현재 적용됨",
      summaryApplied: "적용된 디자인: {name}",
      summaryPending: "선택: {name} · 적용하기 전까지 지금 초안은 그대로 있어요.",
      summaryEmpty: "적용할 템플릿을 골라 주세요.",
      dockLabel: "선택한 디자인",
      dockSelected: "선택한 디자인 · {name}",
      dockEmpty: "디자인을 골라 주세요",
      dockBack: "디자인 목록",
      applyFailed: "템플릿을 적용하지 못했어요. 지금 초안은 그대로예요.",
      sheetTitle: "디자인 미리보기",
      sheetFrameTitle: "디자인 샘플 미리보기",
      sheetClose: "닫기"
    },

    editor: {
      detailsTitle: "기본 정보",
      detailsHint: "제목 · 일정 · 메시지",
      title: "제목",
      subtitle: "부제",
      dateTime: "일시",
      dateTimeZone: "시간대",
      dateCustomToggle: "직접 써서 넣을게요",
      dateLabel: "직접 쓴 일시",
      dateCustomPlaceholder: "예: 벚꽃 지는 토요일 저녁",
      dateCustomHint: "여기에 쓰면 위에서 고른 날짜 대신 이 문장이 그대로 나와요. 비워 두면 손님의 언어에 맞춰 날짜를 보여 줘요.",
      host: "보내는 사람",
      message: "메시지",

      locationTitle: "대표 장소",
      locationHint: "장소 · 지도",
      location: "장소 또는 주소",
      mapProvider: "지도 서비스",
      mapProviderNaver: "네이버 지도",
      mapProviderGoogle: "Google 지도",
      mapProviderHint: "국내 장소는 네이버 지도, 해외 장소는 Google 지도가 정확해요. 손님이 누르는 지도 버튼도 이 서비스로 열려요.",
      mapUrl: "지도 링크",
      mapUrlPlaceholder: "네이버 지도 또는 Google 지도 링크 (선택)",
      mapEnabled: "대표 장소에 지도 넣기",

      styleTitle: "스타일과 효과",
      styleHint: "인트로 · 파티클 · 폰트",
      introEffect: "인트로 효과",
      replayIntro: "인트로 다시 보기",
      particleEffect: "파티클 효과",
      particleScale: "파티클 크기",
      particleScaleLabel: "파티클 크기 스케일",
      particleScaleValue: "파티클 크기 {value}",
      particleAmount: "파티클 양",
      particleAmountLabel: "파티클 양 스케일",
      particleAmountValue: "파티클 양 {value}",
      englishFont: "영문 폰트",
      scriptFont: "본문 글꼴",
      scriptFontHint: "초대장 본문 글자에 쓰는 글꼴이에요.",

      heroTitle: "첫 화면 배경",
      heroHint: "사진 · 위치 · 확대",

      contentTitle: "초대장 항목",
      contentHint: "메뉴 · Alt+↑↓로 순서 변경",

      reviewButton: "완성 미리보기"
    },

    effects: {
      introNone: "사용 안 함",
      introGroupClassic: "클래식",
      introEnvelope: "봉투 열기",
      introCardShrink: "전체 화면 카드",
      introGroupCinematic: "시네마틱",
      introDawn: "어둠에서 밝아지기",
      introCurtain: "커튼 열기",
      introSpotlight: "스포트라이트",
      introGroupCelebration: "축하",
      introFireworks: "골드 폭죽",
      introGroupRomantic: "로맨틱",
      introPetals: "꽃잎 사이로",
      introGroupPhoto: "사진",
      introPhotoFocus: "사진 초점 전환",

      particleNone: "효과 없음",
      particleGroupRomantic: "로맨틱",
      particlePetals: "꽃잎",
      particleHearts: "하트",
      particleGroupMood: "분위기",
      particleSparkle: "빛가루",
      particleFireflies: "반딧불",
      particleBubbles: "버블",
      particleGroupSeason: "계절",
      particleSnow: "눈",
      particleLeaves: "나뭇잎",
      particleGroupCelebration: "축하",
      particleConfetti: "컨페티"
    },

    fonts: {
      gowunBatang: "고운바탕",
      notoSerifKr: "노토 명조",
      nanumMyeongjo: "나눔명조",
      nanumGothic: "나눔고딕",
      songMyung: "송명"
    },

    hero: {
      frameLabel: "첫 화면 배경 사진 위치 조정",
      frameRole: "사진 위치 조정 영역",
      movedTo: "배경 사진 위치: 가로 {x}%, 세로 {y}%",
      empty: "템플릿 기본 배경",
      add: "배경 사진 추가",
      change: "사진 변경",
      scale: "확대",
      scaleLabel: "배경 사진 확대",
      scaleValue: "배경 사진 확대 {value}",
      reset: "초기화",
      resetTitle: "배경 사진 위치 초기화",
      remove: "삭제",
      removeTitle: "배경 사진 삭제",
      fileLabel: "첫 화면 배경 사진 파일 선택",
      processing: "{file}: 배경 사진을 다듬고 있어요.",
      added: "{file}: 배경 사진을 넣었어요.",
      wasReset: "배경 사진 위치와 확대를 처음으로 되돌렸어요.",
      wasRemoved: "템플릿 기본 배경으로 되돌렸어요."
    },

    content: {
      sectionLabel: "초대장 항목",
      photoFileLabel: "초대장 사진 파일 선택",
      addCourse: "+ 코스",
      addPhoto: "+ 사진",
      addNotice: "+ 안내",
      addProfile: "+ 인물 소개",
      addLink: "+ 연락처·링크",
      empty: "코스나 사진을 더해 초대장을 채워 보세요.",
      limitReached: "초대장 항목은 최대 {max}개까지 넣을 수 있어요.",

      typeCourse: "코스",
      typePhoto: "사진",
      typeNotice: "안내",
      typeProfile: "인물 소개",
      typeLink: "연락처·링크",

      moveUp: "{type} 항목 위로 이동",
      moveUpTitle: "위로 이동",
      moveDown: "{type} 항목 아래로 이동",
      moveDownTitle: "아래로 이동",
      removeItem: "{type} 항목 삭제",
      removeItemTitle: "이 항목 삭제",
      menu: "더 보기",
      menuLabel: "{type} 항목 작업",
      confirmDelete: "“{name}” 항목을 삭제할까요?",
      cancel: "취소",
      // The title of the studio's own confirmation dialog (B-6). The question
      // itself is written by whoever raises it.
      confirmTitle: "확인해 주세요",

      fallbackCourse: "코스 {index}",
      fallbackPhoto: "사진 {index}",
      fallbackNotice: "안내 {index}",
      fallbackProfile: "인물 소개 {index}",
      fallbackLink: "연락처·링크 {index}",

      summaryCourse: "장소를 적어 주세요",
      summaryPhoto: "설명을 적어 주세요",
      summaryNotice: "안내 내용을 적어 주세요",
      summaryProfile: "소개할 사람을 적어 주세요",
      summaryLink: "연락처나 링크를 적어 주세요",
      timeUnset: "시간 미정",

      courseTime: "시간",
      courseLabel: "라벨",
      courseLabelSelect: "코스 라벨",
      courseLabelCustom: "직접 입력",
      courseLabelPlaceholder: "예: EXHIBITION",
      coursePlace: "장소 또는 주소",
      courseNote: "메모",
      courseMapUrl: "지도 링크",
      courseMapUrlPlaceholder: "네이버 지도 또는 Google 지도 링크 (선택)",
      courseMapEnabled: "이 코스에 지도 넣기",

      photoThumbnailAlt: "선택한 사진 미리보기",
      photoAlt: "대체 텍스트",
      photoCaption: "사진 설명",
      photoProcessing: "{file}: 사진을 다듬고 있어요.",
      photoAdded: "{file}: 사진을 넣었어요.",
      photoFailed: "{file}: {reason}",
      photoOverCapacity: "{file}: 고를 때 남아 있던 자리를 넘어서 건너뛰었어요.",
      photoSkipped: "{file}: 다듬기는 끝났지만 {limit} 개수가 꽉 차서 넣지 못했어요.",
      limitItems: "초대장 항목",
      limitPhotos: "사진",

      noticeHeading: "제목",
      noticeBody: "내용",
      profileName: "이름",
      profileRole: "역할",
      profileDescription: "소개",
      linkLabel: "라벨",
      linkValue: "표시값",
      linkUrl: "URL",
      linkUrlPlaceholder: "https://open.kakao.com/… 또는 tel:010…",
      linkHint: "표시값이나 URL에 전화번호를 적으면 초대장에 전화·문자 버튼이, 카카오톡 링크를 적으면 카카오톡 버튼이 생겨요. 라벨에 '회신'이나 '참석'이 들어가면 문자에 회신 양식이 미리 채워져요.",
      addFamily: "+ 부모님",
      addAccount: "+ 계좌번호",
      typeFamily: "부모님",
      typeAccount: "계좌번호",
      fallbackFamily: "부모님 {index}",
      fallbackAccount: "계좌번호 {index}",
      summaryFamily: "부모님과 자녀 이름을 적어 주세요",
      summaryAccount: "계좌번호를 적어 주세요",
      familyParents: "부모님 성함",
      familyParentsPlaceholder: "김영수 · 박미경",
      familyRelation: "관계",
      familyRelationPlaceholder: "아들, 장녀",
      familyName: "이름",
      familyNamePlaceholder: "민준",
      familyHint: "‘김영수 · 박미경의 아들 민준’처럼 한 줄로 보여요. 신랑과 신부를 하나씩 추가해 주세요. 고인이시면 성함 앞에 故를 적어 주세요.",
      accountLabel: "제목",
      accountLabelPlaceholder: "신랑측 계좌번호",
      accountBank: "은행",
      accountBankPlaceholder: "은행 이름",
      accountHolder: "예금주",
      accountHolderPlaceholder: "받는 분 이름",
      accountNumber: "계좌번호",
      accountNumberPlaceholder: "숫자와 -",
      accountHint: "접힌 상태로 보이고, 손님이 펼쳐서 복사할 수 있어요. 공개 링크를 받은 사람은 누구나 이 계좌번호를 볼 수 있어요."
    },

    /* Failures that reach a person as a sentence. The modules that raise them
       (assets/media/image-tools.js, assets/storage/invitation-storage.js,
       assets/integrations/map-location.js) throw a machine code and nothing
       else; the studio picks the wording here at the moment it prints it, so a
       language switch mid-upload still reads correctly. */
    errors: {
      image: {
        type: "JPEG, PNG, WebP 파일만 쓸 수 있어요.",
        sourceSize: "원본 이미지는 15 MiB까지만 올릴 수 있어요.",
        decode: "이미지를 읽지 못했어요.",
        encodedSize: "이미지를 600 KiB 아래로 줄이지 못했어요.",
        generic: "이미지를 다듬지 못했어요."
      }
    },

    map: {
      loading: "지도를 불러오고 있어요.",
      searching: "지도에서 위치를 찾고 있어요.",
      ready: "지도에서 위치를 찾았어요.",
      empty: "장소나 주소를 적어 주세요.",
      pending: "장소를 다 적으면 지도에서 위치를 찾아 볼게요.",
      notFound: "장소를 찾지 못했어요. 네이버 지도는 주소로만 찾을 수 있어요. 도로명 주소를 적거나, 장소 이름으로 찾고 싶거나 해외 장소라면 지도 서비스를 Google 지도로 바꿔 주세요.",
      notFoundGoogle: "장소를 찾지 못했어요. 주소를 더 자세히 적거나 지도 링크를 붙여 넣어 주세요.",
      serviceUnavailable: "지도 위치 검색을 쓸 수 없어요. NAVER Geocoding 설정을 확인해 주세요.",
      serviceUnavailableGoogle: "지도 위치 검색을 쓸 수 없어요. Google Maps Geocoding API 설정을 확인해 주세요.",
      invalidUrl: "네이버 지도 또는 Google 지도 링크를 확인해 주세요.",
      urlUnavailable: "이 링크로는 위치를 자동으로 찾을 수 없어요. 지도 열기 버튼으로 확인해 주세요.",
      unavailable: "지도를 불러오지 못했어요. 아래 버튼으로 열어 보세요.",
      retry: "지도 다시 시도"
    },

    /* Chrome baked INTO a generated invitation, as opposed to the studio
       around it. These strings are frozen into the downloaded HTML file at the
       moment it is built and cannot adapt afterwards, so they are rendered in
       the author's language and travel with the document. map.loading and
       map.unavailable are reused here rather than duplicated: the invitation
       and the studio say the same sentence about the same map. */
    invitation: {
      metaDate: "일시",
      metaPlace: "장소",
      metaHost: "초대하는 사람",
      familyRelation: "{parents}의 {relation}",
      accountLabel: "마음 전하실 곳",
      accountCopy: "복사",
      accountCopied: "계좌번호를 복사했어요.",
      accountCopyFailed: "복사하지 못했어요. 번호를 길게 눌러 복사해 주세요.",
      noticeEyebrow: "안내",
      mapRegionLabel: "약속 장소 지도",
      openMap: "장소 지도 열기",
      openMainMap: "대표 지도 열기",
      openNaverMap: "네이버 지도",
      openGoogleMap: "구글 지도",
      addToCalendar: "캘린더에 추가",
      addToGoogleCalendar: "Google 캘린더",
      /* Contact buttons on a link item (RSVP phase one). replyDraft is the
         text a guest's message app opens with when the item asks for a
         reply; {title} is the invitation's title. */
      contactCall: "전화하기",
      contactSms: "문자 보내기",
      contactSmsReply: "문자로 회신",
      contactKakao: "카카오톡 열기",
      contactKakaoReply: "카카오톡으로 회신",
      contactOpenLink: "링크 열기",
      replyDraft: "[{title}] 참석 회신드려요.\n이름: \n참석 여부: 참석 / 불참\n인원: ",
      replyDraftUntitled: "초대장",
      /* Shown only to a guest whose own device sits in another zone. {zone} is
         an IANA name and stays untranslated — it is what their calendar app
         calls the same place. */
      timeZoneNote: "{zone} 기준 시간이에요.",
      skipIntro: "건너뛰기",
      skipIntroLabel: "인트로 건너뛰기",

      /* The blank invitation a studio with nothing in it starts from. Not
         chrome: this is placeholder CONTENT, written for the author to
         overwrite, so it is resolved in the language the author is working in
         rather than the language a finished invitation was built in. */
      defaultTitle: "우리의 특별한 하루",
      defaultSubtitle: "당신을 위해 준비한 초대장",
      defaultLocation: "장소 추후 안내",
      defaultMessage: "함께 걷고, 이야기하고, 오래 기억할 하루를 준비했어요.",
      defaultCourseMeetPlace: "만남 장소",
      defaultCourseMeetNote: "여기서 먼저 모여요.",
      defaultCourseCafePlace: "카페",
      defaultCourseCafeNote: "커피 한 잔 하며 이야기 나눠요.",
      defaultCourseWalkPlace: "산책",
      defaultCourseWalkNote: "날씨 좋으면 천천히 걸어요.",
      defaultCourseDinnerPlace: "저녁",
      defaultCourseDinnerNote: "예약해 두었으니 편하게 오세요."
    },

    preview: {
      heading: "미리보기",
      frameTitle: "초대장 미리보기"
    },

    finish: {
      compareLink: "세 가지 방식의 차이 보기",
      persistence: "보관함은 이 브라우저에만 저장돼요. 오래 두려면 파일이나 링크로도 남겨 두세요.",
      saveTitle: "보관함에 저장",
      saveDesc: "이 브라우저의 보관함에 넣어 두고 이어서 고쳐요.",
      downloadTitle: "파일로 저장",
      downloadDesc: "사진이 담긴 HTML 파일 하나로 내려받아요.",
      shareTitle: "링크로 공유",
      shareDesc: "누구나 열어볼 수 있는 공개 페이지를 만들어요.",
      close: "닫기",
      downloadDialogLead: "사진까지 하나로 묶은 HTML 파일을 내려받아요.",
      downloadDialogStrong: "이 파일이 끝까지 남는 사본",
      downloadDialogTail: "이에요 — 브라우저 보관함과 달리 기기를 바꾸거나 저장 공간을 지워도 파일만 있으면 언제든 다시 열 수 있어요.",
      downloadButton: "HTML 다운로드",
      shareLastsDated: "행사가 끝나고 일주일 뒤까지 열려요.",
      shareLastsUndated: "마지막으로 열린 뒤 7일, 길어도 30일까지 열려요.",
      shareDialogMore: "공개 기간과 링크 내리기 자세히 보기",
      shareDialogLead: "공개 링크는 서버에 보관되어 이 브라우저를 지워도 계속 열려요. 다만",
      shareDialogStrong: "링크를 내릴 수 있는 권한은 이 브라우저에만 저장",
      shareDialogTail: "되니, 나중에 링크를 내리려면 지금 이 브라우저로 다시 들어와야 해요.",
      shareDialogPanelLabel: "공개 링크 발행",
      pastDateWarning: "초대장의 일시가 이미 지났어요. 02 내용에서 날짜를 확인해 주세요. 지난 날짜로 발행하면 링크가 오래 열려 있지 않아요.",
      shareDialogPrivacy: "일시를 적은 초대장은 그날이 지나고 일주일 뒤까지 열려요. 일시가 없으면 마지막으로 열린 뒤 7일, 길어도 30일까지 열려요. 그보다 먼저 내리는 건 이 브라우저에서만 할 수 있어요.",
      privacyLink: "개인정보처리방침 보기",
      confirmReplyContact: "회신을 받는 항목에 연락처나 링크가 없어요. 연락할 방법 없이 다운로드할까요?\n취소하면 연락처를 적는 곳으로 돌아가요.",
      confirmReplyContactPublish: "회신을 받는 항목에 연락처나 링크가 없어요. 연락할 방법 없이 공개 링크를 만들까요?\n취소하면 연락처를 적는 곳으로 돌아가요.",
      confirmReplyContinue: "그대로 진행",
      confirmSample: "아직 예시 그대로인 내용이 있어요. 손님에게도 이대로 보여요.\n고칠 내용을 누르면 그 자리로 이동해요.",
      /* Matched against the label and value the AUTHOR typed, to notice an
         RSVP item with no way to reply. Locale-specific because an English
         author writes "RSVP" or "Reply", not "회신". Source string rather
         than a literal so each language contributes its own vocabulary. */
      replyContactPattern: "rsvp|회신|참석|연락"
    },

    /* The publish panel. Spoken by the studio to the author, so it follows the
       studio's language like every other control here. Nothing in this section
       reaches a guest. */
    publish: {
      consent: "주소를 아는 사람은 누구나 볼 수 있어요.",
      limitHint: "사진은 자동으로 압축해서 페이지를 가볍게 유지해요.",
      publishButton: "공개 링크 만들기",
      publishAgain: "새 링크 만들기",
      againHint: "내용을 고쳤다면 새 링크를 만들어 주세요. 이미 보낸 링크의 내용은 바뀌지 않아요.",
      openLink: "링크 열기",
      copyLink: "링크 복사",
      share: "초대장 보내기",
      copyMessage: "초대 메시지 복사",
      qrLabel: "공개 링크 QR 코드",
      revokeLink: "링크 내리기",
      listTitle: "이 브라우저에서 발행한 링크",
      listEmpty: "아직 공개한 초대장이 없어요.",
      cardOpen: "열기",
      cardCopy: "복사",
      cardRevoke: "내리기",
      confirmRevoke: "‘{title}’ 링크를 내릴까요? 이미 보낸 주소로는 더 이상 열리지 않고, 되돌릴 수 없어요.",
      confirmRevokeKeep: "링크 유지",
      confirmRevokeAccept: "링크 내리기",
      defaultTitle: "공개 초대장",

      expiresOn: "{date}까지 열려요",
      noExpiry: "자동 만료 없음",
      expiryUnknown: "만료일 확인 필요",

      busy: "사진 다듬기나 저장이 끝난 뒤에 발행할 수 있어요.",
      invalid: "초대장 내용을 먼저 확인해 주세요.",
      publishing: "공개 링크를 만들고 있어요.",
      published: "공개 링크를 만들었어요.",
      recovering: "이전 발행 요청부터 확인하고 있어요.",
      recovered: "이전 발행 요청을 확인했어요.",
      publishFailed: "발행하지 못했어요. 다시 누르면 같은 요청으로 한 번 더 시도해요.",
      copied: "링크를 복사했어요.",
      copyFailed: "링크를 복사하지 못했어요.",
      messageCopied: "초대 메시지를 복사했어요.",
      messageCopyFailed: "초대 메시지를 복사하지 못했어요.",
      shareFailed: "공유 시트를 열지 못했어요.",
      deleting: "공개 링크를 내리고 있어요.",
      deleted: "공개 링크를 내렸어요.",
      deleteFailed: "공개 링크를 내리지 못했어요.",

      storageUnavailable: "브라우저 저장 공간을 쓸 수 없어요.",
      noStorage: "브라우저 저장 공간에 기록하지 못해 발행하지 못했어요.",
      storeUnreadable: "이 브라우저의 발행 정보를 읽지 못했어요. 이미 만든 링크를 내릴 권한까지 잃지 않도록 새 발행은 멈췄어요.",
      tooLarge: "2MB 이하 초대장만 공개 링크로 발행할 수 있어요.",
      tokenFailed: "보안 토큰을 만들지 못했어요.",
      requestKeyFailed: "요청 키를 만들지 못했어요.",
      badResponse: "발행 응답이 올바르지 않아요.",
      nothingToRevoke: "내릴 수 있는 발행 정보가 없어요.",

      conflict: "이전 발행 요청과 내용이 달라요. 잠시 후 다시 시도해 주세요.",
      serverTooLarge: "초대장이 2MB를 넘었어요. 사진을 줄인 뒤 다시 시도해 주세요.",
      rateLimited: "발행 횟수가 잠시 제한됐어요. 조금 뒤에 다시 시도해 주세요.",
      storeNotReady: "발행 서버가 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요."
    },

    library: {
      heading: "보관함",
      emptyTitle: "보관함이 아직 비어 있어요",
      emptyBody: "여기서 완성한 초대장이나 다운로드한 HTML 파일을 끌어다 놓으면 보관함에 모여요.",
      startNew: "새 초대장 만들기",
      dropzone: "HTML 파일을 여기로 끌어다 놓거나 골라 주세요",
      sourceUpload: "가져옴",
      sourceGenerated: "직접 만듦",
      open: "열기",
      download: "다운로드",
      remove: "삭제",
      confirmRemove: "“{title}” 초대장을 보관함에서 지울까요?",
      untitled: "제목 없는 초대장",
      unknownDate: "날짜 정보 없음",
      publishedTitle: "발행한 링크",
      publishedBody: "이 브라우저에서 만든 공개 링크예요. 링크를 내릴 수 있는 것도 이 브라우저뿐이에요.",
      thumbnailAlt: "{title} 미리보기"
    },

    /* shared.html — the page a GUEST lands on at /i/<id>.

       Everything here is the product talking to a visitor who has never opened
       the studio and made no choice in it, so it follows that visitor's own
       browser language. It is deliberately NOT the author's language: on the
       not-found path there is no author to defer to, and on the loading path
       we do not yet know who wrote what. The invitation inside the frame is a
       separate decision — see assets/publishing/shared-invitation.js. */
    shared: {
      documentTitle: "초대장",
      skipToContent: "본문으로 건너뛰기",
      brandHome: "Invitation Studio 홈",
      headerNote: "마음을 전하는 작은 시작",
      footerNote: "작은 초대, 소중한 순간.",
      loading: "초대장을 불러오고 있어요.",
      frameTitle: "공개 초대장",
      backToStudio: "스튜디오로 돌아가기",
      expires: "만료: {date}",
      inAppCalendar: "카카오톡 안에서는 캘린더 파일 저장이 막힐 수 있어요.",
      openInBrowser: "기본 브라우저로 열기",

      /* The eyebrows stay English on purpose, matching the generated error
         pages (scripts/build-error-pages.cjs) and the decorative small-caps
         typography the panel was designed around. */
      notFoundEyebrow: "A LITTLE DETOUR",
      notFoundTitle: "초대장을 찾을 수 없어요.",
      notFoundDescription: "주소가 달라졌거나, 더 이상 사용할 수 없는 링크일 수 있어요.",
      notFoundHint: "초대장을 받으셨다면 보내 주신 분께 링크를 다시 확인해 달라고 해 주세요.",

      goneEyebrow: "THIS CHAPTER IS CLOSED",
      goneTitle: "초대장이 만료됐어요.",
      goneDescription: "설정된 열람 기간이 지나 더 이상 볼 수 없어요.",
      goneHint: "초대장을 보내 주신 분께 새 링크를 요청해 주세요.",

      failedEyebrow: "A BRIEF PAUSE",
      failedTitle: "초대장을 불러오지 못했어요.",
      failedDescription: "일시적인 오류가 발생했어요. 잠시 후 다시 시도해 주세요.",
      failedHint: "오류가 계속되면 잠시 후 다시 방문해 주세요."
    },

    /* The generated static error pages (400 … 504). scripts/build-error-pages.cjs
       requires this namespace and inlines BOTH languages into every document:
       an error page is the one moment when fetching i18n.js and a dictionary is
       least likely to work. Edit the copy here, run
       `node scripts/build-error-pages.cjs`, and commit the regenerated HTML.

       The eyebrows stay English small-caps on the Korean pages too, matching
       shared.html and the INVITATION / DATE / PLACE words in the template art.
       Only the temporary failures carry a `reload` label, because only they
       show a reload button. */
    errorPages: {
      common: {
        skipToContent: "본문으로 건너뛰기",
        brandHome: "Invitation Studio 홈",
        headerNote: "마음을 전하는 작은 시작",
        footerNote: "작은 초대, 소중한 순간.",
        offline: "인터넷 연결이 끊겨 있어요. 연결을 확인한 뒤 다시 시도해 주세요.",
        reloadHint: "다시 시도하려면 브라우저의 새로고침을 눌러 주세요."
      },

      400: {
        eyebrow: "CHECK THE LINK",
        title: "링크를 다시 확인해 주세요.",
        description: "요청을 이해하지 못했어요. 받으신 링크가 빠짐없이 복사됐는지 확인해 주세요.",
        hint: "링크 전체를 복사해 새 창에서 열어보세요.",
        action: "스튜디오로 돌아가기"
      },

      401: {
        eyebrow: "ACCESS REQUIRED",
        title: "접근 확인이 필요해요.",
        description: "이 페이지를 열려면 인증이 필요해요.",
        hint: "링크를 보내 주신 분께 여는 방법을 물어봐 주세요.",
        action: "스튜디오로 돌아가기"
      },

      403: {
        eyebrow: "PRIVATE INVITATION",
        title: "지금은 열 수 없는 페이지예요.",
        description: "이 요청으로는 페이지를 열 수 없어요.",
        hint: "링크를 보내 주신 분께 누구까지 볼 수 있는지 물어봐 주세요.",
        action: "스튜디오로 돌아가기"
      },

      404: {
        eyebrow: "A LITTLE DETOUR",
        title: "찾으시는 페이지가 없어요.",
        description: "주소가 달라졌거나, 더 이상 사용할 수 없는 링크일 수 있어요.",
        hint: "초대장을 받으셨다면 보내 주신 분께 링크를 다시 확인해 달라고 해 주세요.",
        action: "스튜디오로 돌아가기"
      },

      408: {
        eyebrow: "TAKE A MOMENT",
        title: "연결에 시간이 걸리고 있어요.",
        description: "요청을 제시간에 전달하지 못했어요. 네트워크 연결을 확인하고 다시 시도해 주세요.",
        hint: "Wi-Fi 또는 모바일 데이터 연결을 확인해 주세요.",
        action: "스튜디오로 돌아가기",
        reload: "다시 시도"
      },

      410: {
        eyebrow: "THIS CHAPTER IS CLOSED",
        title: "이 링크는 더 이상 사용할 수 없어요.",
        description: "이 페이지는 더 이상 제공하지 않아요.",
        hint: "초대장을 보내 주신 분께 새 링크를 요청해 주세요.",
        action: "스튜디오로 돌아가기"
      },

      429: {
        eyebrow: "ONE MOMENT, PLEASE",
        title: "잠시 쉬었다가 다시 만나요.",
        description: "짧은 시간에 요청이 많이 들어왔어요. 잠시 후 다시 시도해 주세요.",
        hint: "반복해서 새로고침하지 말고 잠시 기다려 주세요.",
        action: "스튜디오로 돌아가기",
        reload: "다시 시도"
      },

      500: {
        eyebrow: "A BRIEF PAUSE",
        title: "잠시 문제가 생겼어요.",
        description: "페이지를 준비하는 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.",
        hint: "오류가 계속되면 시간을 두고 다시 방문해 주세요.",
        action: "스튜디오로 돌아가기",
        reload: "다시 시도"
      },

      502: {
        eyebrow: "RECONNECTING",
        title: "연결이 잠시 끊겼어요.",
        description: "서버에서 정상적인 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.",
        hint: "입력 내용을 바꿀 필요는 없어요. 잠시 기다려 주세요.",
        action: "스튜디오로 돌아가기",
        reload: "다시 시도"
      },

      503: {
        eyebrow: "WE WILL BE RIGHT BACK",
        title: "잠시 후 다시 만나요.",
        description: "지금은 서비스를 이용하기 어려워요. 잠시 후 다시 방문해 주세요.",
        hint: "오류가 계속되면 시간을 두고 다시 방문해 주세요.",
        action: "스튜디오로 돌아가기",
        reload: "다시 시도"
      },

      504: {
        eyebrow: "A LITTLE MORE TIME",
        title: "응답이 오래 걸리고 있어요.",
        description: "서버 응답을 기다리다 연결이 끊겼어요. 잠시 후 다시 시도해 주세요.",
        hint: "저장 작업 중이었다면 다시 저장하기 전에 결과를 확인해 주세요.",
        action: "스튜디오로 돌아가기",
        reload: "다시 시도"
      }
    },

    /* viewer.html — the author reopening their OWN saved invitation from the
       library, on their own device. Only the author is present, so this page
       chrome follows the author's studio language. The invitation it rebuilds
       keeps the language baked into the saved file. */
    viewer: {
      documentTitle: "초대장 열기",
      loadingTitle: "초대장을 불러오고 있어요.",
      loadingBody: "잠시만 기다려 주세요.",
      footerNote: "작은 초대, 소중한 순간.",
      errorTitle: "초대장을 열 수 없어요.",
      errorBody: "보관함에 아직 있는지 확인한 뒤 다시 시도해 주세요.",
      backToStudio: "스튜디오로 돌아가기"
    },

    status: {
      draftKept: "이 기기에 초안을 보관해요",
      stageChanged: "{stage} 화면으로 이동했어요",

      draftSaving: "초안 저장 중…",
      draftSaved: "이 기기에 초안 저장됨",
      draftFailed: "자동 저장 실패 · HTML로 다운로드해 주세요",
      draftRestored: "이전 초안을 되살렸어요",
      draftUnavailable: "자동 저장 불가 · HTML로 다운로드해 주세요",
      draftKeptShort: "초안",
      draftSavingShort: "저장 중…",
      draftSavedShort: "저장됨",
      draftFailedShort: "저장 실패",
      draftRestoredShort: "복원됨",
      draftUnavailableShort: "자동 저장 불가",

      saved: "보관함에 저장했어요.",
      savedUnsynchronized: "저장은 됐지만 보관함 정리를 마치지 못했어요.",
      saveFailed: "브라우저 저장 공간에 기록하지 못해 저장하지 못했어요.",
      downloadFailed: "초대장 파일을 만들지 못했어요. 잠시 뒤에 다시 시도해 주세요.",

      uploaded: "초대장을 보관함에 담았어요.",
      uploadedUnsynchronized: "불러오기는 됐지만 보관함 정리를 마치지 못했어요.",
      uploadTooLarge: "10MB 이하 초대장 HTML만 보관함에 담을 수 있어요.",
      uploadUnsupported: "이 스튜디오에서 다운로드한 HTML만 보관함에 담을 수 있어요.",

      removed: "보관함에서 초대장을 지웠어요.",
      removedUnsynchronized: "삭제는 됐지만 보관함 새로고침을 마치지 못했어요.",
      removeFailed: "브라우저 저장 공간을 바꾸지 못했어요.",

      storageUnavailable: "보관함 저장소를 열지 못했어요. 만들기와 다운로드는 계속 쓸 수 있어요.",
      migrationUnavailable: "예전 보관함을 옮기는 작업을 시작하지 못했어요. 기존 데이터는 그대로 있어요.",
      migrationIncomplete: "예전 초대장 중 일부를 보관함으로 옮기지 못했어요. 원본은 그대로 있으니 다시 열면 또 시도해요.",
      syncIncomplete: "보관함 동기화를 마치지 못했어요. 만들기와 다운로드는 계속 쓸 수 있어요.",
      syncFailed: "보관함 동기화에 실패했어요. 만들기와 다운로드는 계속 쓸 수 있어요.",

      bootFailedTitle: "초기 데이터를 불러오지 못했어요.",
      bootFailedBody: "별도의 JSON 파일을 읽어야 하니, 로컬 서버나 배포된 주소에서 열어 주세요."
    }
  };
});
