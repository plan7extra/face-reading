/* =========================================================================
 * 「AI 관상 × 혈액형 리포트」 결정론적 해석 엔진 (face_data.js)
 *  - 얼굴 사진은 서버로 보내지 않는다. 브라우저 안에서 MediaPipe Face
 *    Landmarker가 뽑은 478개(468개 핵심 + 홍채) 랜드마크 좌표만으로
 *    삼정·얼굴형·오관 지표를 계산하고, 그 수치 + 혈액형 조합으로
 *    매번 같은 해석 문구를 만든다.
 *  - 전통 인상학과 혈액형 성향을 결합한 재미·참고용 콘텐츠이며
 *    의학적·법적·전문적 판단의 근거가 아니다.
 * ========================================================================= */
(function (global) {
  "use strict";

  // -------------------------------------------------------------------------
  // 1. 얼굴형 5종
  // -------------------------------------------------------------------------
  var FACE_TYPES = {
    oval: {
      name: "계란형",
      alias: "황금비율 균형형",
      emoji: "✨",
      tagline: "부드러운 곡선과 균형 잡힌 비율",
      freeLine: "이마·광대·턱의 흐름이 고르게 떨어지는 계란형으로, 어떤 자리에서도 부담 없이 어울리는 ‘균형의 인상’입니다.",
      keywords: [
        { word: "온화한 카리스마", line: "부드럽지만 가만히 있어도 시선을 모으는 인상입니다." },
        { word: "조화", line: "사람과 상황 사이에서 균형을 잡아 주는 역할이 잘 맞습니다." }
      ],
      habit: "장점을 보여 주는 데 익숙해 서둘러 판단하는 습관 — 결정 전에 하루 쉬어 가는 여유를 가져 보세요.",
      advice2027: "인간관계: 사람을 먼저 챙기세요. 작은 호의가 2027년의 큰 기회로 돌아옵니다.",
      jobs: ["기획·전략", "마케팅·홍보", "서비스·상담"]
    },
    round: {
      name: "둥근형",
      alias: "복덕 가득 온화형",
      emoji: "🌕",
      tagline: "둥글고 풍만한 윤곽에서 읽히는 편안함",
      freeLine: "광대와 턱이 둥글게 이어지는 둥근형으로, 보는 사람의 마음을 풀어 주는 ‘복덕의 인상’입니다.",
      keywords: [
        { word: "복덕", line: "사람이 모이고 일이 풀리는 따뜻한 기운이 인상에 담겨 있습니다." },
        { word: "포용", line: "누구와도 어울리며 분위기를 부드럽게 만드는 힘이 있습니다." }
      ],
      habit: "거절을 못 해 일을 떠안는 습관 — 우선순위를 종이에 적고 시작해 보세요.",
      advice2027: "대인운: 주변의 부탁에 지치지 않도록 ‘쉬는 날’을 일정에 먼저 넣어 두세요.",
      jobs: ["영업·관계관리", "요식·서비스업", "교육·복지"]
    },
    square: {
      name: "각진형",
      alias: "카리스마 리더형",
      emoji: "🔥",
      tagline: "뚜렷한 턱선과 반듯한 이마",
      freeLine: "턱선이 각지고 넓게 자리한 각진형으로, 신뢰와 추진력이 또렷하게 읽히는 ‘리더의 인상’입니다.",
      keywords: [
        { word: "신뢰", line: "한 번 맡은 일은 끝까지 해내는 사람으로 보입니다." },
        { word: "추진력", line: "결정이 필요한 순간에 앞장서는 힘이 있습니다." }
      ],
      habit: "고집을 부려 상대 의견을 놓치는 습관 — ‘어떻게 하면 더 좋을까?’를 먼저 물어보세요.",
      advice2027: "일·사업: 추진력이 강한 해이니, 의견이 다른 사람의 말을 한 번 더 들어 주면 협업의 질이 좋아집니다.",
      jobs: ["관리·경영", "법무·행정", "엔지니어링·제조"]
    },
    heart: {
      name: "역삼각형",
      alias: "재치 만점 지략형",
      emoji: "⚡",
      tagline: "넓은 이마와 갸름한 턱선",
      freeLine: "이마가 넓고 턱으로 갈수록 좁아지는 역삼각형으로, 영민함과 재치가 반짝이는 ‘지략의 인상’입니다.",
      keywords: [
        { word: "재치", line: "머리 회전이 빠르고 말솜씨로 분위기를 살리는 타입입니다." },
        { word: "영민함", line: "남들이 놓친 포인트를 빠르게 짚어냅니다." }
      ],
      habit: "머리가 빨리 돌아 말이 앞서는 습관 — 상대가 말을 마칠 때까지 들어 보세요.",
      advice2027: "기회: 새 프로젝트·새 인연이 들어오기 좋은 해입니다. 말보다 실행으로 보여 주세요.",
      jobs: ["미디어·콘텐츠", "디자인·기획", "창업·영업"]
    },
    long: {
      name: "긴형",
      alias: "지혜 깊은 사색형",
      emoji: "🌿",
      tagline: "세로로 긴 균형에서 읽히는 차분함",
      freeLine: "얼굴의 세로 길이가 가로보다 긴 긴형으로, 차분한 사색과 집중력이 읽히는 ‘지혜의 인상’입니다.",
      keywords: [
        { word: "사색", line: "혼자 생각을 정리하는 시간에서 답을 찾는 타입입니다." },
        { word: "집중력", line: "한 우물을 깊게 파는 힘이 있습니다." }
      ],
      habit: "생각만 오래 하다 일을 미루는 습관 — 오늘 할 일 하나만 먼저 끝내 보세요.",
      advice2027: "공부·성장: 자격증, 연구, 글이 잘 풀리는 해입니다. 하나를 깊게 파면 타이틀이 따라옵니다.",
      jobs: ["연구·개발", "회계·분석", "작가·교육"]
    }
  };

  // -------------------------------------------------------------------------
  // 2. 혈액형 5종 (A / B / O / AB / 잘 모름)
  // -------------------------------------------------------------------------
  var BLOOD_TYPES = {
    A: {
      label: "A형",
      alias: "성실한 완벽주의자",
      emoji: "🅰️",
      freeLine: "여기에 A형 특유의 꼼꼼함과 책임감이 더해져, 주변에서 ‘믿고 맡길 수 있는 사람’이라는 인상을 줍니다.",
      synergy: "성실하고 꼼꼼한 A형의 기질은 이 관상의 안정감과 잘 맞물립니다. 맡은 일을 끝까지 해내는 책임감이 신뢰를 만들고, 주변 사람들이 당신을 ‘믿고 맡길 수 있는 사람’으로 기억하게 합니다.",
      habits: [
        "남의 부탁을 다 받아 안고 혼자 삭이는 습관 — ‘안 돼요’ 한마디를 연습해 보세요.",
        "완벽한 때를 기다리다 타이밍을 놓치는 습관 — 70%만 준비됐어도 일단 시작해 보세요."
      ],
      todayWord: { word: "차분함", line: "서두르지 않고 하나씩 정리하면 오늘의 운이 따릅니다." },
      advice2027: "컨디션: 긴장을 내려놓는 시간을 하루 10분 확보하세요. 잠들기 전 오늘 잘한 일 한 가지를 적어 보면 좋습니다.",
      bonus: { wealth: 0, love: 1, social: -1, career: 2 }
    },
    B: {
      label: "B형",
      alias: "자유로운 영혼",
      emoji: "🅱️",
      freeLine: "여기에 B형의 자유로운 영혼이 더해져, 틀에 박히지 않은 아이디어와 유머로 시선을 끄는 인상입니다.",
      synergy: "자유롭고 호기심 많은 B형의 기질은 이 관상의 개성과 시너지를 냅니다. 틀에 갇히지 않는 발상이 인상에 생기를 더하고, 새로운 시도에서 예상 밖의 성과를 만듭니다.",
      habits: [
        "즉흥적인 결정과 잦은 약속 변경 — 중요한 일은 하루만 묵혔다가 결정해 보세요.",
        "기분에 따라 말투가 급변하는 습관 — 메시지는 한 번 더 읽고 보내 보세요."
      ],
      todayWord: { word: "새로움", line: "낯선 시도 하나가 오늘의 기회를 엽니다." },
      advice2027: "컨디션: 약속과 일정은 메모로 확인하는 습관이 2027년의 실수를 막아 줍니다.",
      bonus: { wealth: 0, love: 2, social: 1, career: 0 }
    },
    O: {
      label: "O형",
      alias: "열정적인 승부사",
      emoji: "🅾️",
      freeLine: "여기에 O형의 뜨거운 추진력이 더해져, 어디서든 존재감이 살아 있는 인상입니다.",
      synergy: "추진력과 승부욕이 강한 O형의 기질은 이 관상의 존재감을 더욱 키워 줍니다. 결정이 필요한 순간에 앞장서는 힘이 있고, 사람들이 자연스럽게 당신을 중심으로 모입니다.",
      habits: [
        "빨리 결론 내고 밀어붙이는 습관 — 반대 의견을 끝까지 들어 보세요.",
        "디테일을 건너뛰는 습관 — 중요한 일은 체크리스트를 한 장 써 두세요."
      ],
      todayWord: { word: "추진력", line: "미뤄 둔 일 하나를 오늘 안에 끝내 보세요." },
      advice2027: "컨디션: 무리한 운동·음주·야식은 금물. 11시 전에 잠드는 습관이 운을 받쳐 줍니다.",
      bonus: { wealth: 2, love: 1, social: 2, career: 1 }
    },
    AB: {
      label: "AB형",
      alias: "냉철한 이중지성",
      emoji: "🆎",
      freeLine: "여기에 AB형의 이중적인 매력이 더해져, 차갑고도 섬세한 독특한 인상이 완성됩니다.",
      synergy: "이성과 감성을 오가는 AB형의 기질은 이 관상의 섬세함과 만나 독특한 매력을 만듭니다. 남들이 놓치는 포인트를 짚어내는 관찰력으로 기획·분석 자리에서 빛납니다.",
      habits: [
        "생각이 많아 행동이 늦어지는 습관 — 5분 타이머를 두고 일단 손을 움직여 보세요.",
        "감정 표현이 적어 차갑게 보이는 습관 — 하루 한 번 마음을 말로 표현해 보세요."
      ],
      todayWord: { word: "직관", line: "첫 느낌을 믿고 메모해 두면 답이 보입니다." },
      advice2027: "컨디션: 생각이 많은 밤이 많아지니, 잠들기 30분 전엔 휴대폰을 내려놓으세요.",
      bonus: { wealth: 1, love: 0, social: -1, career: 3 }
    },
    none: {
      label: "혈액형 미입력",
      alias: "관상 중심",
      emoji: "🔮",
      freeLine: "혈액형은 선택하지 않으셨으니, 오직 관상만으로 풀이한 결과입니다.",
      synergy: "혈액형을 선택하지 않아 관상만으로 풀이했습니다. 관상의 기운에 맞춰 혈액형을 함께 넣으면 시너지와 주의할 습관을 더 구체적으로 볼 수 있습니다.",
      habits: [
        "피로가 쌓이면 표정이 굳어 보이는 습관 — 거울을 보고 어깨와 턱 힘을 풀어 보세요.",
        "생각을 혼자 안고 가는 습관 — 믿을 만한 사람에게 먼저 털어놓아 보세요."
      ],
      todayWord: { word: "관찰", line: "주변을 한 번 더 살피면 좋은 기회가 보입니다." },
      advice2027: "컨디션: 규칙적인 수면과 가벼운 산책이 2027년의 운을 고르게 받쳐 줍니다.",
      bonus: { wealth: 0, love: 0, social: 0, career: 0 }
    }
  };

  // -------------------------------------------------------------------------
  // 2-1. MBTI 16유형 (선택 입력 — 가볍게 한 문단씩만 반영)
  // -------------------------------------------------------------------------
  var MBTI_TYPES = {
    ISTJ: { label: "ISTJ", alias: "청렴한 현실주의자", freeLine: "현실감각과 책임감이 강한 ISTJ의 기질이 더해지면, 말보다 행동으로 신뢰를 증명하는 인상이 됩니다.", synergy: "MBTI로 보면 ISTJ — 계획을 세우고 차근차근 실행하는 힘이 이 관상의 안정감과 잘 어울립니다. 약속과 규칙을 지키는 태도가 신뢰를 오래 붙잡아 주며, 맡은 일을 끝까지 해내는 책임감이 가장 큰 무기입니다." },
    ISFJ: { label: "ISFJ", alias: "용감한 수호자", freeLine: "다정하고 헌신적인 ISFJ의 기질이 더해져, 곁에 있는 사람을 조용히 챙기는 따뜻한 인상이 완성됩니다.", synergy: "MBTI로 보면 ISFJ — 상대의 필요를 먼저 알아채고 챙기는 배려심이 이 관상의 부드러운 기운과 맞물립니다. 다만 혼자 다 짊어지기보다, 고마움을 표현해 주는 사람 곁에 있을 때 에너지가 잘 유지됩니다." },
    INFJ: { label: "INFJ", alias: "선의의 옹호자", freeLine: "통찰력과 이상을 품은 INFJ의 기질이 더해져, 사람의 마음을 꿰뚫는 깊이 있는 인상이 됩니다.", synergy: "MBTI로 보면 INFJ — 겉으로 드러난 말보다 그 안의 의미를 읽어내는 통찰력이 이 관상의 섬세함과 시너지를 냅니다. 신념을 가지고 오래 밀고 나가는 힘이 있으니, 혼자 고민을 쌓기보다 마음을 나눌 사람을 곁에 두세요." },
    INTJ: { label: "INTJ", alias: "용의주도한 전략가", freeLine: "전략적 사고와 독립심이 강한 INTJ의 기질이 더해져, 큰 그림을 그리는 단호한 인상이 됩니다.", synergy: "MBTI로 보면 INTJ — 목표를 정하면 거꾸로 계획을 세워 실행하는 전략가의 기질이 이 관상의 추진력과 잘 맞습니다. 독립적으로 판단하는 힘이 강점이니, 주변의 의견을 한 번 더 귀담아들을 때 더 큰 성과를 만듭니다." },
    ISTP: { label: "ISTP", alias: "만능 재주꾼", freeLine: "상황에 맞게 유연하게 움직이는 ISTP의 기질이 더해져, 손재주와 순발력이 살아 있는 인상이 됩니다.", synergy: "MBTI로 보면 ISTP — 말보다 손을 먼저 움직여 문제를 해결하는 기질이 이 관상의 현실감각과 잘 어울립니다. 위기 순간에 침착하게 답을 찾는 힘이 있으니, 장기 목표도 하나쯤 세워 두면 좋습니다." },
    ISFP: { label: "ISFP", alias: "호기심 많은 예술가", freeLine: "감각적이고 자유로운 ISFP의 기질이 더해져, 자기만의 색을 가진 부드러운 인상이 됩니다.", synergy: "MBTI로 보면 ISFP — 눈에 보이는 아름다움과 분위기를 읽는 감각이 이 관상의 섬세한 기운과 시너지를 냅니다. 자기 페이스를 지키는 만큼, 중요한 순간에는 한발 먼저 마음을 표현해 보세요." },
    INFP: { label: "INFP", alias: "열정적인 중재자", freeLine: "이상과 공감을 품은 INFP의 기질이 더해져, 조용하지만 속이 깊은 인상이 됩니다.", synergy: "MBTI로 보면 INFP — 사람과 세상을 향한 따뜻한 시선이 이 관상의 부드러운 기운을 한층 깊게 만듭니다. 상상력이 풍부한 만큼 생각을 글이나 말로 꺼내 보면 사람들이 그 진심을 알아봅니다." },
    INTP: { label: "INTP", alias: "논리적인 사색가", freeLine: "호기심과 분석력이 뛰어난 INTP의 기질이 더해져, 지적인 매력이 묻어나는 인상이 됩니다.", synergy: "MBTI로 보면 INTP — 원리를 파고드는 분석력과 독창적 아이디어가 이 관상의 영민함과 잘 맞물립니다. 머릿속 완벽한 답을 기다리기보다, 생각을 한 줄이라도 밖으로 꺼내 보세요." },
    ESTP: { label: "ESTP", alias: "모험을 즐기는 사업가", freeLine: "순발력과 행동력이 강한 ESTP의 기질이 더해져, 현장에서 빛나는 활기찬 인상이 됩니다.", synergy: "MBTI로 보면 ESTP — 눈앞의 기회를 재빠르게 잡는 승부사 기질이 이 관상의 추진력과 시너지를 냅니다. 큰 계획도 함께 세워 두면, 순간의 베팅이 더 큰 결과로 이어집니다." },
    ESFP: { label: "ESFP", alias: "자유로운 영혼의 연예인", freeLine: "활기와 사교성이 넘치는 ESFP의 기질이 더해져, 어디서든 분위기를 살리는 인상이 됩니다.", synergy: "MBTI로 보면 ESFP — 사람들 사이에서 자연스럽게 웃음을 만드는 에너지가 이 관상의 친화력과 잘 어울립니다. 즐거움을 나누는 만큼, 중요한 약속은 미리 적어 두는 습관이 든든한 버팀목이 됩니다." },
    ENFP: { label: "ENFP", alias: "재기발랄한 활동가", freeLine: "열정과 아이디어가 샘솟는 ENFP의 기질이 더해져, 사람을 끌어당기는 생기 있는 인상이 됩니다.", synergy: "MBTI로 보면 ENFP — 새로운 가능성을 찾아내는 상상력과 에너지가 이 관상의 온화함과 만나 매력을 더합니다. 아이디어를 하나 고르면 끝까지 밀고 나가는 연습이 2027년의 열쇠입니다." },
    ENTP: { label: "ENTP", alias: "뜨거운 논쟁을 즐기는 변론가", freeLine: "재치 있는 토론과 혁신을 즐기는 ENTP의 기질이 더해져, 말솜씨가 살아 있는 인상이 됩니다.", synergy: "MBTI로 보면 ENTP — 틀을 깨는 발상과 순발력이 이 관상의 재치와 시너지를 냅니다. 사람마다 다르게 보는 법이 있는 만큼, 상대의 말을 끝까지 들으면 설득력이 두 배가 됩니다." },
    ESTJ: { label: "ESTJ", alias: "엄격한 관리자", freeLine: "조직과 추진력이 강한 ESTJ의 기질이 더해져, 맡은 일을 정확히 해내는 신뢰형 인상이 됩니다.", synergy: "MBTI로 보면 ESTJ — 일을 정리하고 사람을 이끄는 기질이 이 관상의 리더십과 잘 맞물립니다. 효율을 챙기는 만큼, 가끔은 방향보다 사람의 사정을 먼저 살펴볼 때 팀이 더 단단해집니다." },
    ESFJ: { label: "ESFJ", alias: "사교적인 외교관", freeLine: "배려와 조화를 중시하는 ESFJ의 기질이 더해져, 주변을 편안하게 하는 인상이 됩니다.", synergy: "MBTI로 보면 ESFJ — 사람들의 마음을 살피고 분위기를 맞춰 주는 기질이 이 관상의 친화력과 시너지를 냅니다. 모두를 챙기다 지치지 않도록, 나를 위한 시간도 일정에 꼭 넣어 두세요." },
    ENFJ: { label: "ENFJ", alias: "정의로운 사회운동가", freeLine: "카리스마와 영감으로 사람을 이끄는 ENFJ의 기질이 더해져, 믿음을 주는 리더의 인상이 됩니다.", synergy: "MBTI로 보면 ENFJ — 사람의 가능성을 보고 북돋워 주는 기질이 이 관상의 존재감과 잘 어울립니다. 남을 위해 애쓰는 만큼, 내 이야기를 털어놓을 사람을 곁에 두면 마음이 더 오래 단단해집니다." },
    ENTJ: { label: "ENTJ", alias: "대담한 통솔자", freeLine: "결단력과 리더십이 강한 ENTJ의 기질이 더해져, 앞장서서 길을 여는 대담한 인상이 됩니다.", synergy: "MBTI로 보면 ENTJ — 목표를 향해 사람을 이끌고 밀고 나가는 기질이 이 관상의 추진력과 시너지를 냅니다. 빠른 결단이 강점이니, 주변의 속도를 한 번쯤 맞춰 줄 때 더 큰 성과가 따라옵니다." }
  };

  // -------------------------------------------------------------------------
  // 3. 삼정 우세 영역 4종
  // -------------------------------------------------------------------------
  var DOMINANT = {
    upper: {
      label: "상정 우세",
      short: "이마가 발달한 지략형",
      line: "상정이 가장 두터운 ‘상정 우세’ 얼굴로, 머리로 판을 그리는 지략과 초년의 좋은 기운이 강점입니다.",
      keyword: { word: "기획", line: "머릿속 아이디어를 한 장의 계획서로 꺼내 보세요." },
      habit: "머리로만 계획을 세우다 실행이 늦어지는 습관 — 오늘 할 일 하나만 먼저 끝내 보세요.",
      advice2027: "재물: 아이디어를 수익으로 연결할 계획을 3월 전에 세워 두면 좋습니다.",
      lifeLead: "상정이 가장 두터워 초년의 기운이 앞서는 흐름입니다."
    },
    middle: {
      label: "중정 우세",
      short: "실행과 성취의 중년형",
      line: "중정이 가장 두터운 ‘중정 우세’ 얼굴로, 코와 광대의 기운이 살아 활동력과 중년의 성취가 돋보입니다.",
      keyword: { word: "실행", line: "생각을 행동으로 옮기는 속도가 2027년의 열쇠입니다." },
      habit: "일단 벌여 놓고 마무리를 미루는 습관 — 시작한 일 중 하나는 오늘 끝내 보세요.",
      advice2027: "재물: 5~8월에 성과가 몰립니다. 상반기에 결정한 일을 끝까지 밀고 나가세요.",
      lifeLead: "중정이 가장 두터워 중년의 성취가 중심이 되는 흐름입니다."
    },
    lower: {
      label: "하정 우세",
      short: "말년 대기만성형",
      line: "하정이 가장 두터운 ‘하정 우세’ 얼굴로, 턱과 입의 기운이 받쳐 주어 나이가 들수록 복이 모이는 상입니다.",
      keyword: { word: "신뢰", line: "한 사람을 오래 챙길수록 2027년의 복이 커집니다." },
      habit: "주변 사람의 부탁을 다 떠안는 습관 — 내 일인지 한 번 물어보고 시작하세요.",
      advice2027: "재물: 부동산·장기 적립처럼 시간을 이겨 주는 곳에 두면 안정적입니다.",
      lifeLead: "하정이 가장 두터워 나이가 들수록 복이 모이는 대기만성의 흐름입니다."
    },
    balanced: {
      label: "삼정 균형",
      short: "삼정 균형형",
      line: "상·중·하정이 고르게 나뉜 ‘삼정 균형’ 얼굴로, 한 시기에 치우침 없이 평생 고르게 흐르는 안정형입니다.",
      keyword: { word: "균형", line: "무리하지 않는 꾸준함이 2027년에도 가장 큰 무기가 됩니다." },
      habit: "무난함에 안주해 변화를 미루는 습관 — 작은 새로움 하나를 달력에 적어 보세요.",
      advice2027: "재물: 크지 않아도 꾸준한 현금 흐름을 만드는 데 집중하세요.",
      lifeLead: "삼정이 고르게 균형을 이뤄 어느 시기에도 치우침 없는 흐름입니다."
    }
  };

  // -------------------------------------------------------------------------
  // 4. 초년·중년·말년 인생 흐름 (단계 × 삼정 두께 3단계)
  // -------------------------------------------------------------------------
  var LIFE_FLOW = {
    early: {
      title: "초년운 (1~25세) · 상정(上停)",
      tier: {
        strong: "초년운을 상징하는 상정이 넉넉합니다. 어릴 때부터 배움과 기회가 일찍 찾아오고, 부모·스승 같은 윗사람의 도움을 받기 쉬운 흐름입니다. 다만 머리로만 그리다 실행이 늦지 않도록 주의하세요.",
        normal: "초년운의 상정이 균형을 지킵니다. 학창 시절에는 크게 튀지 않아도 꾸준히 실력을 쌓아, 20대 후반부터 차분히 결실을 맺는 흐름입니다.",
        light: "초년운의 상정이 다소 아담해 일찍부터 세상과 부딪혀 배우는 흐름입니다. 20대의 시행착오가 나중에 큰 자산이 되니, 실패를 두려워하지 말고 경험을 넓히세요."
      }
    },
    middle: {
      title: "중년운 (26~50세) · 중정(中停)",
      tier: {
        strong: "중년운을 상징하는 중정이 두터워, 사회활동과 재물이 본격적으로 꽃피는 시기입니다. 코와 광대의 기운이 살아나며, 사람을 이끄는 자리나 사업에서 성과를 내기 좋습니다.",
        normal: "중년운의 중정이 균형을 지켜, 30~40대에 안정적인 성장을 이루는 흐름입니다. 급격한 변화보다 한 우물을 깊게 파는 전략이 잘 맞습니다.",
        light: "중년운의 중정이 다소 가벼워, 30~40대에는 역할이 자주 바뀌거나 옮겨 다니는 흐름이 있을 수 있습니다. 한 가지 전문성을 끝까지 다듬으면 오히려 후반에 큰 힘이 됩니다."
      }
    },
    late: {
      title: "말년운 (51세 이후) · 하정(下停)",
      tier: {
        strong: "말년운을 상징하는 하정이 두터워, 나이가 들수록 재물과 존경이 함께 모이는 대기만성의 흐름입니다. 후배·자식에게 베푸는 만큼 복이 돌아옵니다.",
        normal: "말년운의 하정이 균형을 지켜, 은퇴 후에도 안정적인 관계와 생활을 유지하는 흐름입니다. 건강한 습관과 가족과의 시간이 노후의 가장 큰 자산이 됩니다.",
        light: "말년운의 하정이 다소 가벼워, 젊을 때의 저축과 건강 관리가 노후의 질을 좌우합니다. 40대부터 노후 계획을 차근차근 세워 두면 훨씬 편안한 말년을 보냅니다."
      }
    }
  };

  // -------------------------------------------------------------------------
  // 5. 운세 4종 문구 (점수 3구간)
  // -------------------------------------------------------------------------
  var FORTUNE = {
    wealth: {
      label: "재물운",
      emoji: "💰",
      tier: {
        high: "재물궁인 코가 풍만하고 하정이 받쳐 주어, 돈이 들어오는 통로가 넓은 얼굴입니다. 다만 들어오는 만큼 지출도 커질 수 있으니, 일정 비율을 자동으로 저축하는 습관이 재물을 지켜 줍니다.",
        good: "코와 턱의 균형이 좋아 꾸준히 벌고 꾸준히 모으는 재물 흐름입니다. 큰 횡재보다 쌓아 가는 방식에서 강하며, 부업이나 자산 관리처럼 반복 수익을 만드는 쪽이 잘 맞습니다.",
        steady: "재물은 크기보다 관리에서 갈리는 얼굴입니다. 충동 결제를 줄이고 새는 돈을 막는 것만으로도 1년 뒤 통장이 달라집니다. 자신감을 갖고 조건을 협상하는 연습도 재물운을 키웁니다."
      }
    },
    love: {
      label: "연애운",
      emoji: "💞",
      tier: {
        high: "눈과 입의 기운이 살아 있어 감정 표현이 풍부하고, 이성·배우자를 끄는 힘이 큰 얼굴입니다. 마음에 드는 사람에게는 한발 먼저 다가가는 용기가 행운을 부릅니다.",
        good: "눈매와 입술의 균형이 좋아 관계에서 따뜻함과 신뢰를 함께 주는 타입입니다. 서두르기보다 상대의 속도를 맞춰 주면 인연이 오래갑니다.",
        steady: "표정에서 배려가 묻어나는 얼굴이지만 속마음을 잘 드러내지 않아 오해를 받기 쉽습니다. 좋아하는 마음은 말과 행동으로 한 번 더 표현할수록 연애운이 열립니다."
      }
    },
    social: {
      label: "대인운",
      emoji: "🤝",
      tier: {
        high: "얼굴의 인상이 부드럽고 개방적이라 처음 만난 사람도 금세 편해지는 대인운입니다. 모임이나 네트워크의 중심에 서기 좋고, 사람을 통해 기회가 들어옵니다.",
        good: "인상이 단정하고 신뢰감이 있어, 한 번 맺은 인연을 오래 가져가는 대인운입니다. 깊은 관계를 선호하는 만큼 소수의 좋은 사람을 잘 챙기세요.",
        steady: "낯을 가리는 인상이지만 알면 다정한 사람입니다. 먼저 인사를 건네는 작은 용기가 대인운의 문을 열어 줍니다."
      }
    },
    career: {
      label: "직업 적성",
      emoji: "🧭",
      tier: {
        high: "지략과 실행력이 함께 보이는 얼굴로, 기획·경영·창업처럼 판을 짜는 자리에서 역량이 빛납니다. 맡은 일을 스스로 판단하는 자율성이 큰 일터가 잘 맞습니다.",
        good: "균형 잡힌 인상으로 어떤 조직에서도 적응력이 좋고, 전문성을 쌓아 가는 자리에서 꾸준히 인정받습니다.",
        steady: "조용히 실력을 쌓아 뒤에서 판을 받치는 자리, 섬세함이 필요한 전문직에서 강점이 살아납니다."
      }
    }
  };

  // -------------------------------------------------------------------------
  // 6. 오관(五官) 부위별 문구
  // -------------------------------------------------------------------------
  var OG = {
    forehead: {
      high: "상정이 전체의 {upper}%로 넉넉한 편입니다. 생각의 폭이 넓고 미리 판을 그리는 지략형 이마로, 새로운 것을 배우고 기획하는 자리에서 강점을 보입니다. 관상에서 이마는 천정(天庭)이라 하여 초년운과 윗사람 덕이 넓게 열린 상으로 봅니다.",
      medium: "상정이 전체의 {upper}%로 균형을 지키는 이마입니다. 한쪽으로 치우치지 않는 판단력으로 상황을 차분히 정리하는 힘이 있고, 주변의 신뢰를 쌓아 안정적인 발판을 만들기 좋습니다.",
      low: "상정이 전체의 {upper}%로 다소 아담한 이마입니다. 머리로 오래 고민하기보다 몸으로 부딪혀 배우는 실행형이며, 경험이 쌓일수록 중·장년에 판단의 폭이 넓어지는 유형입니다."
    },
    foreheadWidth: {
      wide: "이마 폭도 넓어 시야가 넓고 큰 그림을 그리는 데 익숙합니다.",
      medium: "이마 폭은 무난한 편으로, 이성과 감성의 균형이 좋습니다.",
      narrow: "이마 폭은 아담한 편이라 섬세하고 집중력 있는 분야에서 재능을 발휘합니다."
    },
    eyeSize: {
      large: "눈이 또렷하고 크게 열린 편이라 감정 표현이 풍부하고, 상대의 마음을 읽는 눈썰미가 좋습니다. 관상에서 눈은 ‘마음의 창’이라 하여 이런 눈은 정(情)과 끌림이 많은 인상으로 봅니다.",
      medium: "눈의 크기가 균형 잡혀 있어 감정과 이성을 함께 읽는 눈입니다. 필요할 때는 차분하게, 관계에서는 따뜻하게 온도를 조절하는 데 강합니다.",
      small: "눈매가 가늘고 길게 자리해 관찰력과 집중력이 뛰어난 인상입니다. 겉으로는 담담해 보여도 속으로 많은 것을 기억하고 챙기는 사람으로 읽힙니다."
    },
    eyeTilt: {
      upturned: "눈꼬리가 살짝 올라간 눈매라 첫인상에 활기와 자신감이 묻어나고, 기회를 잡을 때 과감한 편입니다.",
      neutral: "눈매가 비교적 평평해 어떤 표정에서도 차분한 인상을 줍니다.",
      downturned: "눈꼬리가 부드럽게 내려앉은 눈매라 좋은 사람과의 관계에 마음이 쏠리고, 어색함을 풀어 주는 친화력이 있습니다."
    },
    eyeSpacing: {
      wide: "두 눈 사이(미간)가 여유 있게 벌어진 편으로, 판단이 유연하고 사람 사이의 여백을 이해하는 대인감각이 좋습니다.",
      normal: "미간이 적당한 간격이라 사람을 대하는 거리감이 안정적이고 신뢰를 쌓는 데 무리가 없습니다.",
      narrow: "미간이 가까운 편이라 목표에 집중하는 힘이 강하고, 한번 마음먹은 일을 밀어붙이는 추진력이 있습니다."
    },
    browGap: {
      wide: "눈썹과 눈 사이가 넓어 마음에 여유가 있고, 감정을 급하게 드러내지 않는 안정감이 보입니다.",
      normal: "눈썹과 눈의 거리가 적당해 생각과 행동의 속도가 균형을 이룹니다.",
      close: "눈썹과 눈이 가까워 결단력과 즉각적인 행동력이 강점으로 읽힙니다."
    },
    noseLength: {
      long: "코 길이가 얼굴 비율에 비해 긴 편으로, 목표가 분명하고 한 번 방향을 잡으면 끝까지 밀고 나가는 추진력을 가진 코입니다. 관상에서 코는 재물궁이라 하여 기수가 긴 코는 중장년 재물의 자리가 넓다고 봅니다.",
      medium: "코 길이가 얼굴에 비해 균형 잡힌 편이라, 벌이와 지출의 균형 감각이 좋고 무리하지 않는 재물 관리가 강점입니다.",
      short: "코가 아담하고 짧은 편이라 즉각적인 반응과 실행이 빠르며, 손에 잡히는 성과에서 만족을 잘 느끼는 유형입니다."
    },
    noseWidth: {
      wide: "콧날개가 풍만하고 넓게 자리해 재물을 담는 그릇이 크고, 사람을 포용하는 여유가 있는 인상입니다.",
      medium: "코 폭이 무난해 어떤 자리에서도 무리 없이 어울리고, 재물운도 꾸준하게 쌓아 가는 편입니다.",
      narrow: "코 날개가 다소 좁은 편이라 쓸 곳에 정확히 쓰는 알뜰함과 집중력이 돋보입니다."
    },
    mouthWidth: {
      wide: "입폭이 넓은 편이라 표현이 솔직하고, 사람들 사이에서 중심 역할을 맡기 쉬운 입입니다.",
      medium: "입 폭이 무난해 말과 침묵의 균형을 잘 맞추고, 필요할 때만 힘 있게 말하는 신뢰형 입매입니다.",
      small: "입이 아담한 편이라 말을 아끼고 신중하게 꺼내는 편이며, 섬세한 표현으로 상대의 마음을 움직입니다."
    },
    lips: {
      full: "입술에 볼륨이 있어 정이 많고 좋아하는 사람에게 아낌없이 표현하는 타입입니다.",
      medium: "입술 두께가 적당해 감정 표현이 무난하며, 상대를 배려하는 말투가 자연스럽게 나옵니다.",
      thin: "입술이 얇은 편이라 감정을 절제하고 논리적으로 말하는 데 강하며, 약속을 지키는 신뢰감을 줍니다."
    },
    jaw: {
      wide: "턱선이 각지고 넓은 편이라 의지력과 책임감이 강하고, 어떤 일이든 끝까지 완수하는 저력이 있습니다.",
      medium: "턱선이 부드럽게 좁아지는 균형형으로, 고집을 부리기보다 상황에 맞게 유연하게 대응합니다.",
      narrow: "턱선이 갸름한 편이라 감각이 세련되고 섬세한 일에 재능을 보입니다."
    },
    lowerShare: {
      strong: "하정이 두터워 말년운과 후배·자식 복이 좋고, 시간이 지날수록 재물과 사람이 모이는 인상입니다.",
      normal: "하정이 균형을 지켜 주어 안정적인 노후와 꾸준한 관계 운을 기대할 수 있습니다.",
      light: "하정이 다소 가벼운 편이라 젊은 시절의 아이디어와 체력을 잘 활용하는 것이 중요하고, 노후 준비를 일찍 시작할수록 유리합니다."
    }
  };

  var FEATURE_LABELS = {
    forehead: { high: "넉넉함", medium: "균형", low: "아담함" },
    foreheadWidth: { wide: "넓음", medium: "보통", narrow: "아담함" },
    eyeSize: { large: "큰 편", medium: "중간", small: "가늘고 긴 편" },
    eyeTilt: { upturned: "올라감", neutral: "평평함", downturned: "부드럽게 내려앉음" },
    eyeSpacing: { wide: "넓음", normal: "보통", narrow: "좁음" },
    browGap: { wide: "넓음", normal: "보통", close: "가까움" },
    noseLength: { long: "긴 편", medium: "보통", short: "아담한 편" },
    noseWidth: { wide: "넓음", medium: "보통", narrow: "좁은 편" },
    mouthWidth: { wide: "넓은 편", medium: "보통", small: "아담한 편" },
    lips: { full: "도톰함", medium: "보통", thin: "얇은 편" },
    jaw: { wide: "넓고 각짐", medium: "균형", narrow: "갸름함" },
    lowerShare: { strong: "두터움", normal: "균형", light: "가벼운 편" }
  };

  // 2027 정미년 리드 문구 (삼정 우세별)
  var ADVICE_LEAD_2027 = {
    upper: "2027 정미년은 불(丁)과 흙(未)의 기운이 함께하는 해입니다. 머리로 그린 계획을 현실의 땅에 내려놓는 ‘실행의 한 해’가 될 것이라 봅니다.",
    middle: "2027 정미년은 활동의 기운이 살아나는 해입니다. 중정의 실행력으로 그동안 미뤄 둔 일을 밀고 나가기 좋습니다.",
    lower: "2027 정미년은 사람과 신뢰가 재물로 이어지는 해입니다. 하정의 포용력으로 사람을 챙길수록 좋은 결과가 따릅니다.",
    balanced: "2027 정미년은 균형을 지키며 한 걸음씩 쌓기 좋은 해입니다. 무리한 확장보다 내실을 다질수록 운이 따라옵니다."
  };
  var ADVICE_2027_UNIVERSAL = "2027년 한 줄 조언: 말은 부드럽게, 약속은 분명하게. 신뢰가 쌓이는 곳에 운이 따릅니다.";

  // -------------------------------------------------------------------------
  // 7. 수치 계산
  // -------------------------------------------------------------------------
  function round1(v) { return Math.round(v * 10) / 10; }
  function round3(v) { return Math.round(v * 1000) / 1000; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function mean(arr) { var s = 0; for (var i = 0; i < arr.length; i++) s += arr[i]; return s / arr.length; }

  // 랜드마크 인덱스(MediaPipe Face Mesh 468 + 홍채 10 = 478)
  var IDX = {
    foreheadTop: 10,
    glabella: 168,
    noseTip: 4,
    subnasale: 2,
    chin: 152,
    cheekL: 234, cheekR: 454,
    templeL: 127, templeR: 356,
    foreheadL: 103, foreheadR: 332,
    jawL: 172, jawR: 397,
    brow: [105, 334, 70, 300, 46, 276],
    eyeUpper: [159, 386], eyeLower: [145, 374],
    eyeOuter: [33, 263], eyeInner: [133, 362],
    nostril: [98, 327],
    mouthCorner: [61, 291],
    lipTop: 0, lipBottom: 17,
    chinSide: [148, 377]
  };

  /**
   * 랜드마크(정규화 0~1) + 이미지 크기 → 측정 지표(JSON 직렬화 가능한 수치)
   */
  function computeMetrics(landmarks, imgW, imgH) {
    var W = imgW || 1, H = imgH || 1;
    var px = function (i) { return landmarks[i][0] * W; };
    var py = function (i) { return landmarks[i][1] * H; };
    var dist = function (a, b) {
      var dx = px(a) - px(b), dy = py(a) - py(b);
      return Math.sqrt(dx * dx + dy * dy);
    };

    var browY = mean(IDX.brow.map(py));
    var topY = py(IDX.foreheadTop);
    var chinY = py(IDX.chin);
    var noseTipY = py(IDX.noseTip);
    var eyeY = mean(IDX.eyeUpper.concat(IDX.eyeLower).map(py));

    // 상정(이마)의 발제선(헤어라인)은 랜드마크에 없으므로, 이마 상단 점(10)에서
    // 눈썹선까지 거리의 0.75배만큼 위쪽을 발제선으로 추정한다.
    var hairlineY = topY - 0.75 * (browY - topY);
    var upperPx = browY - hairlineY;
    var middlePx = noseTipY - browY;
    var lowerPx = chinY - noseTipY;
    var sjTotal = upperPx + middlePx + lowerPx;
    var upperPct = round1((upperPx / sjTotal) * 100);
    var middlePct = round1((middlePx / sjTotal) * 100);
    var lowerPct = round1(100 - upperPct - middlePct);

    var cheekW = Math.abs(px(IDX.cheekR) - px(IDX.cheekL));
    var jawW = Math.abs(px(IDX.jawR) - px(IDX.jawL));
    var templeW = Math.abs(px(IDX.templeR) - px(IDX.templeL));
    var foreheadW = Math.abs(px(IDX.foreheadR) - px(IDX.foreheadL));
    var faceLen = chinY - topY; // 10 → 152 (발제선 추정 전 기준)
    var hairToChin = chinY - hairlineY;

    var heightRatio = cheekW / faceLen;
    var jawRatio = jawW / cheekW;
    var templeRatio = templeW / cheekW;
    var foreheadRatio = foreheadW / cheekW;

    var eyeWR = dist(IDX.eyeOuter[0], IDX.eyeInner[0]);
    var eyeWL = dist(IDX.eyeOuter[1], IDX.eyeInner[1]);
    var eyeW = (eyeWR + eyeWL) / 2;
    var eyeH = (Math.abs(py(IDX.eyeUpper[0]) - py(IDX.eyeLower[0])) + Math.abs(py(IDX.eyeUpper[1]) - py(IDX.eyeLower[1]))) / 2;
    var eyeAspect = eyeH / eyeW;
    var interEye = dist(IDX.eyeInner[0], IDX.eyeInner[1]);
    var eyeSpacingRatio = interEye / eyeW;

    // 눈꼬리 기울기: 바깥 눈꼬리 → 안쪽 눈꼬리 선이 아래로 향하면 +(올라간 눈매)
    var tiltR = Math.atan2(py(IDX.eyeInner[0]) - py(IDX.eyeOuter[0]), Math.abs(px(IDX.eyeInner[0]) - px(IDX.eyeOuter[0]))) * 180 / Math.PI;
    var tiltL = Math.atan2(py(IDX.eyeInner[1]) - py(IDX.eyeOuter[1]), Math.abs(px(IDX.eyeInner[1]) - px(IDX.eyeOuter[1]))) * 180 / Math.PI;
    var eyeTiltDeg = (tiltR + tiltL) / 2;

    var browEyeGap = eyeY - browY;
    var browGapRatio = browEyeGap / eyeW;

    var noseLength = py(IDX.noseTip) - py(IDX.glabella);
    var noseW = dist(IDX.nostril[0], IDX.nostril[1]);
    var noseLengthRatio = noseLength / hairToChin;
    var noseWidthRatio = noseW / cheekW;

    var mouthW = dist(IDX.mouthCorner[0], IDX.mouthCorner[1]);
    var lipH = py(IDX.lipBottom) - py(IDX.lipTop);
    var mouthWidthRatio = mouthW / cheekW;
    var lipFullness = lipH / mouthW;

    var faceShape = classifyFaceShape({ heightRatio: heightRatio, jawRatio: jawRatio });

    // 얼굴 전체 박스 (오버레이 크롭용)
    var minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (var i = 0; i < landmarks.length; i++) {
      var x = landmarks[i][0], y = landmarks[i][1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }

    return {
      v: 1,
      faceShape: faceShape,
      samjeong: { upper: upperPct, middle: middlePct, lower: lowerPct },
      heightRatio: round3(heightRatio),
      jawRatio: round3(jawRatio),
      templeRatio: round3(templeRatio),
      foreheadRatio: round3(foreheadRatio),
      eyeAspect: round3(eyeAspect),
      eyeSpacingRatio: round3(eyeSpacingRatio),
      eyeTiltDeg: round1(eyeTiltDeg),
      browGapRatio: round3(browGapRatio),
      noseLengthRatio: round3(noseLengthRatio),
      noseWidthRatio: round3(noseWidthRatio),
      mouthWidthRatio: round3(mouthWidthRatio),
      lipFullness: round3(lipFullness),
      faceLengthRatio: round3(cheekW / hairToChin),
      hairlineFactor: 0.75,
      box: { x0: round3(minX), y0: round3(minY), x1: round3(maxX), y1: round3(maxY) },
      landmarkCount: landmarks.length
    };
  }

  function classifyFaceShape(m) {
    if (m.jawRatio >= 0.78 && m.heightRatio < 0.87) return "square";
    if (m.jawRatio <= 0.70) return "heart";
    if (m.heightRatio <= 0.80) return "long";
    if (m.heightRatio >= 0.87) return "round";
    return "oval";
  }

  /**
   * 오버레이(삼정 구분선) 그리기에 필요한 좌표계 정보.
   * computeMetrics와 같은 추정식(발제선 = 10번점 - 0.75 × (눈썹선 - 10번점))을 쓴다.
   */
  function geometry(landmarks, imgW, imgH) {
    var W = imgW || 1, H = imgH || 1;
    var px = function (i) { return landmarks[i][0] * W; };
    var py = function (i) { return landmarks[i][1] * H; };
    var browY = mean(IDX.brow.map(py));
    var topY = py(IDX.foreheadTop);
    var chinY = py(IDX.chin);
    var hairlineY = topY - 0.75 * (browY - topY);
    var minX = Infinity, maxX = -Infinity;
    for (var i = 0; i < landmarks.length; i++) {
      var x = landmarks[i][0] * W;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    return {
      px: px, py: py,
      topY: topY, browY: browY, hairlineY: hairlineY,
      noseTipY: py(IDX.noseTip), chinY: chinY,
      minX: minX, maxX: maxX
    };
  }

  function tierOf(share) {
    if (share >= 36) return "strong";
    if (share <= 30.5) return "light";
    return "normal";
  }
  function dominantOf(sj) {
    var arr = [["upper", sj.upper], ["middle", sj.middle], ["lower", sj.lower]];
    arr.sort(function (a, b) { return b[1] - a[1]; });
    if (arr[0][1] >= 35.5) return arr[0][0];
    return "balanced";
  }

  function deriveFeatures(m) {
    var sj = m.samjeong;
    return {
      forehead: sj.upper >= 36 ? "high" : sj.upper <= 30.5 ? "low" : "medium",
      foreheadWidth: m.foreheadRatio >= 0.76 ? "wide" : m.foreheadRatio <= 0.65 ? "narrow" : "medium",
      eyeSize: m.eyeAspect >= 0.36 ? "large" : m.eyeAspect >= 0.31 ? "medium" : "small",
      eyeTilt: m.eyeTiltDeg >= 7 ? "upturned" : m.eyeTiltDeg <= 2 ? "downturned" : "neutral",
      eyeSpacing: m.eyeSpacingRatio >= 1.25 ? "wide" : m.eyeSpacingRatio <= 0.95 ? "narrow" : "normal",
      browGap: m.browGapRatio >= 0.58 ? "wide" : m.browGapRatio <= 0.45 ? "close" : "normal",
      noseLength: m.noseLengthRatio >= 0.205 ? "long" : m.noseLengthRatio <= 0.175 ? "short" : "medium",
      noseWidth: m.noseWidthRatio >= 0.245 ? "wide" : m.noseWidthRatio <= 0.21 ? "narrow" : "medium",
      mouthWidth: m.mouthWidthRatio >= 0.40 ? "wide" : m.mouthWidthRatio <= 0.34 ? "small" : "medium",
      lips: m.lipFullness >= 0.36 ? "full" : m.lipFullness <= 0.26 ? "thin" : "medium",
      jaw: m.jawRatio >= 0.78 ? "wide" : m.jawRatio <= 0.72 ? "narrow" : "medium",
      lowerShare: tierOf(sj.lower)
    };
  }

  var SHAPE_BONUS = {
    oval: { social: 4, career: 5 },
    round: { social: 6, love: 3, career: -2 },
    square: { career: 5, wealth: 2, social: -1 },
    heart: { career: 3, love: 3, social: 2 },
    long: { career: 4, wealth: 1, social: -2 }
  };

  function computeScores(m, shapeKey, bloodKey, dom) {
    var b = SHAPE_BONUS[shapeKey] || {};
    var bb = (BLOOD_TYPES[bloodKey] || BLOOD_TYPES.none).bonus;
    var sj = m.samjeong;
    var wealth = 62 + (sj.lower - 33) * 0.9 + (m.noseWidthRatio - 0.225) * 220 + (m.jawRatio - 0.75) * 40 + (b.wealth || 0) + bb.wealth;
    var love = 62 + (sj.middle - 30) * 0.8 + (m.eyeAspect - 0.34) * 120 + (m.lipFullness - 0.32) * 150 + (b.love || 0) + bb.love;
    var social = 60 + (m.eyeSpacingRatio - 1.2) * 40 + (m.mouthWidthRatio - 0.37) * 150 + (m.browGapRatio - 0.58) * 80 + (b.social || 0) + bb.social;
    var career = 62 + (sj.upper - 33) * 0.9 + (sj.middle - 30) * 0.4 + (b.career || 0) + bb.career;
    return {
      wealth: Math.round(clamp(wealth, 45, 96)),
      love: Math.round(clamp(love, 45, 96)),
      social: Math.round(clamp(social, 45, 96)),
      career: Math.round(clamp(career, 45, 96))
    };
  }
  function scoreTier(score) {
    if (score >= 78) return "high";
    if (score >= 66) return "good";
    return "steady";
  }

  function fillUpper(tpl, sj) {
    return tpl.replace("{upper}", sj.upper.toFixed(1));
  }

  function sentences(text) {
    // "마침표 + 공백" 기준으로 문장 분리 (32.9% 같은 소수점은 자르지 않음)
    var out = [];
    var idx = 0;
    while (idx < text.length) {
      var j = text.indexOf(". ", idx);
      if (j === -1) {
        out.push(text.slice(idx).trim());
        break;
      }
      out.push(text.slice(idx, j + 1).trim());
      idx = j + 2;
    }
    return out.filter(Boolean);
  }

  function genderLabel(g) {
    if (g === "F") return "여성";
    if (g === "M") return "남성";
    return "선택 안 함";
  }

  // -------------------------------------------------------------------------
  // 8. 분석: 측정 지표 + 혈액형 → 무료/유료 해석
  // -------------------------------------------------------------------------
  function analyze(record) {
    var m = record.metrics || record;
    var bloodKey = BLOOD_TYPES[record.blood] ? record.blood : "none";
    var mbtiKey = MBTI_TYPES[record.mbti] ? record.mbti : "";
    var mbti = mbtiKey ? MBTI_TYPES[mbtiKey] : null;
    var shapeKey = FACE_TYPES[m.faceShape] ? m.faceShape : "oval";
    var shape = FACE_TYPES[shapeKey];
    var blood = BLOOD_TYPES[bloodKey];
    var sj = m.samjeong;
    var dom = dominantOf(sj);
    var domInfo = DOMINANT[dom];
    var tiers = { upper: tierOf(sj.upper), middle: tierOf(sj.middle), lower: tierOf(sj.lower) };
    var feat = deriveFeatures(m);
    var scores = computeScores(m, shapeKey, bloodKey, dom);

    // --- 무료: 핵심 인상기질 요약 (혈액형·MBTI 선택 시 문장 추가) ---
    var summary = [shape.freeLine, domInfo.line, blood.freeLine, mbti ? mbti.freeLine : ""].filter(Boolean).join(" ");

    // --- 무료: 키워드 3개 ---
    var shapeKeyword = shape.keywords[0];
    if (shapeKeyword.word === domInfo.keyword.word && shape.keywords.length > 1) {
      shapeKeyword = shape.keywords[1];
    }
    var keywords = [
      { label: "오늘의 기운", word: blood.todayWord.word, line: blood.todayWord.line },
      { label: "2027 정미년 키워드", word: domInfo.keyword.word, line: domInfo.keyword.line },
      { label: "인상 키워드", word: shapeKeyword.word, line: shapeKeyword.line }
    ];

    // --- 유료 ① 오관 정밀 풀이 ---
    var foreheadText = fillUpper(OG.forehead[feat.forehead], sj) + " " + OG.foreheadWidth[feat.foreheadWidth];
    var eyesText = [
      OG.eyeSize[feat.eyeSize],
      OG.eyeTilt[feat.eyeTilt],
      OG.eyeSpacing[feat.eyeSpacing],
      OG.browGap[feat.browGap]
    ].join(" ");
    var noseText = OG.noseLength[feat.noseLength] + " " + OG.noseWidth[feat.noseWidth];
    var mouthText = [
      OG.mouthWidth[feat.mouthWidth],
      OG.lips[feat.lips],
      OG.jaw[feat.jaw],
      OG.lowerShare[feat.lowerShare]
    ].join(" ");

    var ogwan = {
      forehead: {
        title: "이마 · 상정(上停)",
        measure: "상정 " + sj.upper.toFixed(1) + "% · 이마 폭 " + FEATURE_LABELS.foreheadWidth[feat.foreheadWidth],
        text: foreheadText
      },
      eyes: {
        title: "눈·미간",
        measure: "눈 크기 " + FEATURE_LABELS.eyeSize[feat.eyeSize] + " · 눈꼬리 " + FEATURE_LABELS.eyeTilt[feat.eyeTilt] + " · 미간 " + FEATURE_LABELS.eyeSpacing[feat.eyeSpacing] + " · 눈썹-눈 " + FEATURE_LABELS.browGap[feat.browGap],
        text: eyesText
      },
      nose: {
        title: "코 · 재물궁",
        measure: "코 길이 " + FEATURE_LABELS.noseLength[feat.noseLength] + " · 코 폭 " + FEATURE_LABELS.noseWidth[feat.noseWidth],
        text: noseText
      },
      mouth: {
        title: "입·턱 · 하정(下停)",
        measure: "입폭 " + FEATURE_LABELS.mouthWidth[feat.mouthWidth] + " · 입술 " + FEATURE_LABELS.lips[feat.lips] + " · 턱선 " + FEATURE_LABELS.jaw[feat.jaw] + " · 하정 " + sj.lower.toFixed(1) + "%",
        text: mouthText
      }
    };

    // 잠금 카드 미리보기 2줄 (첫 항목인 ‘이마’ 풀이의 첫 두 문장)
    var previewSentences = sentences(foreheadText);
    var previewLines = previewSentences.slice(0, 2);

    // --- 유료 ② 초년·중년·말년 인생 흐름 ---
    var lifeFlow = {
      lead: domInfo.lifeLead,
      early: { title: LIFE_FLOW.early.title, text: LIFE_FLOW.early.tier[tiers.upper] },
      middle: { title: LIFE_FLOW.middle.title, text: LIFE_FLOW.middle.tier[tiers.middle] },
      late: { title: LIFE_FLOW.late.title, text: LIFE_FLOW.late.tier[tiers.lower] }
    };

    // --- 유료 ③ 재물운 · 연애운 · 대인운 · 직업 적성 ---
    var fortunes = ["wealth", "love", "social", "career"].map(function (key) {
      var f = FORTUNE[key];
      var sc = scores[key];
      var t = scoreTier(sc);
      return { key: key, label: f.label, emoji: f.emoji, score: sc, tier: t, text: f.tier[t] };
    });

    // --- 유료 ④ 혈액형 × 관상 시너지 & 주의할 습관 ---
    var habits;
    if (bloodKey === "none") {
      habits = [domInfo.habit, shape.habit, blood.habits[0]];
    } else {
      habits = [blood.habits[0], blood.habits[1], shape.habit];
    }
    var synergy = {
      title: shape.alias + " × " + (bloodKey === "none" ? "관상 중심" : blood.label + " " + blood.alias),
      text: blood.synergy,
      habits: habits,
      mbti: mbti ? {
        code: mbti.label,
        alias: mbti.alias,
        title: "MBTI × 관상 · " + mbti.label + " " + mbti.alias,
        text: mbti.synergy
      } : null
    };

    // --- 유료 ⑤ 2027 정미년 대인·운세 조언 ---
    var advice2027 = {
      title: "2027 정미년 대인·운세 조언",
      lead: ADVICE_LEAD_2027[dom],
      tips: [shape.advice2027, domInfo.advice2027, blood.advice2027, ADVICE_2027_UNIVERSAL]
    };

    var result = {
      v: 1,
      badge: {
        faceName: shape.name,
        faceAlias: shape.alias,
        bloodLabel: blood.label,
        bloodAlias: blood.alias,
        mbtiCode: mbtiKey || "none",
        mbtiAlias: mbti ? mbti.alias : "",
        combo: shape.alias + " × " + (bloodKey === "none" ? "관상 중심" : blood.label + " " + blood.alias) + (mbti ? " × " + mbti.label : ""),
        emoji: shape.emoji
      },
      meta: {
        bloodKey: bloodKey,
        mbtiKey: mbtiKey || "none",
        mbtiLabel: mbti ? mbti.label + " " + mbti.alias : "선택 안 함",
        gender: record.gender || "none",
        genderLabel: genderLabel(record.gender),
        source: record.source || "photo",
        sourceLabel: record.source === "sample" ? "샘플 얼굴 (AI 생성)" : "내 얼굴 사진",
        date: record.date || ""
      },
      free: {
        samjeong: {
          upper: sj.upper, middle: sj.middle, lower: sj.lower,
          dominant: dom,
          dominantLabel: domInfo.label,
          dominantShort: domInfo.short
        },
        summary: summary,
        keywords: keywords
      },
      paid: {
        ogwan: ogwan,
        previewLines: previewLines,
        lifeFlow: lifeFlow,
        fortunes: fortunes,
        careerJobs: shape.jobs.slice(),
        synergy: synergy,
        advice2027: advice2027
      },
      debug: { metrics: m, features: feat, tiers: tiers, scores: scores, mbti: mbtiKey || null }
    };
    return result;
  }

  // -------------------------------------------------------------------------
  // 9. 공유/복사용 텍스트
  // -------------------------------------------------------------------------
  function buildShareText(result, url, unlocked) {
    var b = result.badge;
    var f = result.free;
    var lines = [];
    lines.push("[AI 관상 × 혈액형 리포트] " + b.combo);
    if (result.meta && result.meta.mbtiKey && result.meta.mbtiKey !== "none") {
      lines.push("MBTI: " + result.meta.mbtiLabel);
    }
    lines.push("삼정: 상정 " + f.samjeong.upper + "% · 중정 " + f.samjeong.middle + "% · 하정 " + f.samjeong.lower + "% (" + f.samjeong.dominantLabel + ")");
    lines.push("핵심 인상: " + f.summary);
    lines.push("오늘의 기운: " + f.keywords[0].word + " — " + f.keywords[0].line);
    lines.push("2027 키워드: " + f.keywords[1].word + " — " + f.keywords[1].line);
    lines.push("인상 키워드: " + f.keywords[2].word + " — " + f.keywords[2].line);
    if (unlocked) {
      var p = result.paid;
      lines.push("");
      lines.push("— 오관 정밀 풀이 —");
      lines.push("· 이마: " + p.ogwan.forehead.text);
      lines.push("· 눈·미간: " + p.ogwan.eyes.text);
      lines.push("· 코: " + p.ogwan.nose.text);
      lines.push("· 입·턱: " + p.ogwan.mouth.text);
      lines.push("");
      lines.push("— 인생 흐름 —");
      lines.push("· " + p.lifeFlow.early.title + ": " + p.lifeFlow.early.text);
      lines.push("· " + p.lifeFlow.middle.title + ": " + p.lifeFlow.middle.text);
      lines.push("· " + p.lifeFlow.late.title + ": " + p.lifeFlow.late.text);
      lines.push("");
      lines.push("— 운세 4종 —");
      p.fortunes.forEach(function (x) {
        lines.push("· " + x.label + " " + x.score + "점: " + x.text);
      });
      lines.push("· 직업 적성 키워드: " + p.careerJobs.join(", "));
      lines.push("");
      lines.push("— 혈액형 × 관상 시너지 —");
      lines.push(p.synergy.text);
      if (p.synergy.mbti) {
        lines.push("");
        lines.push("— " + p.synergy.mbti.title + " —");
        lines.push(p.synergy.mbti.text);
      }
      p.synergy.habits.forEach(function (h) { lines.push("  - 주의 습관: " + h); });
      lines.push("");
      lines.push("— 2027 정미년 조언 —");
      lines.push(p.advice2027.lead);
      p.advice2027.tips.forEach(function (t) { lines.push("  · " + t); });
    }
    lines.push("");
    lines.push("👉 내 얼굴 관상도 확인해 보기: " + (url || "https://plan7extra.github.io/face-reading/"));
    return lines.join("\n");
  }

  // 결과 카드(이미지)용 짧은 캡션
  function buildCardCaption(result) {
    var b = result.badge;
    var f = result.free;
    return {
      title: "AI 관상 × 혈액형 리포트",
      combo: b.combo,
      samjeong: "상정 " + f.samjeong.upper + "% · 중정 " + f.samjeong.middle + "% · 하정 " + f.samjeong.lower + "%",
      summary: f.summary,
      keywords: f.keywords.map(function (k) { return k.word; }),
      fortunes: result.paid.fortunes.map(function (x) { return x.label + " " + x.score + "점"; })
    };
  }

  var FaceEngine = {
    VERSION: "1.0",
    FACE_TYPES: FACE_TYPES,
    BLOOD_TYPES: BLOOD_TYPES,
    MBTI_TYPES: MBTI_TYPES,
    DOMINANT: DOMINANT,
    computeMetrics: computeMetrics,
    geometry: geometry,
    deriveFeatures: deriveFeatures,
    analyze: analyze,
    buildShareText: buildShareText,
    buildCardCaption: buildCardCaption,
    _internal: { tierOf: tierOf, dominantOf: dominantOf, scoreTier: scoreTier }
  };

  global.FaceEngine = FaceEngine;
})(typeof window !== "undefined" ? window : globalThis);
