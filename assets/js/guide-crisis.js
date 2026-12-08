/* 머니노트 랩 — 경제위기 가정 지원 연결 가이드
   상황(급한 정도) + 가구 형태를 고르면 지금 할 일 1·2·3 과 맞는 제도를 추려 보여 줍니다.
   제도 데이터는 이 파일이 유일한 원본이고, 각 카드의 앵커(#s-...)가 아래 본문과 연결됩니다.
   ※ 전화번호·금리·한도는 2026년 12월 8일 기준 공식 기관 안내입니다. 바뀌면 여기와 본문을 함께 고칩니다. */
(function () {
  "use strict";

  var URGENCY = {
    pre: "연체 전·이자 부담",
    short: "단기 연체(31~89일)",
    long: "장기 연체(90일 이상)·압류",
    living: "생계·월세·공과금 부족",
    illegal: "불법사금융·불법추심"
  };

  var HOUSEHOLD = {
    worker: "근로자·프리랜서",
    biz: "자영업자·소상공인",
    jobless: "구직 중·무직",
    vuln: "취약·위기가구"
  };

  var ALL4 = ["worker", "biz", "jobless", "vuln"];

  var SCHEMES = [
    {
      id: "hub1375", anchor: "s-1375", name: "채무 종합상담 1375",
      org: "신용회복위원회", tel: "1375",
      url: "https://ad.ccrs.or.kr/cms/com/index.do?MENU_ID=2730",
      u: ["pre", "short", "long", "living", "illegal"], f: ALL4, rank: 10,
      why: "빚이 어디서 막혔는지 모르겠다면 여기부터. 채무조정·회생·파산·불법사금융·복지까지 한 번에 연결됩니다."
    },
    {
      id: "quick", anchor: "s-quick", name: "신속채무조정",
      org: "신용회복위원회", tel: "1375",
      url: "https://www.ccrs.or.kr/cms/com/index.do?CONTENTS_NO=2&MENU_ID=520",
      u: ["pre"], f: ALL4, rank: 9,
      why: "연체 30일 이하거나 연체 전이면 이자부터 낮출 수 있습니다. 신청 다음 날부터 추심이 멈춥니다."
    },
    {
      id: "pre", anchor: "s-pre", name: "사전채무조정(프리워크아웃)",
      org: "신용회복위원회", tel: "1375",
      url: "https://www.ccrs.or.kr/cms/com/index.do?CONTENTS_NO=2&MENU_ID=530",
      u: ["short"], f: ALL4, rank: 9,
      why: "31~89일 연체라면 마지막 구간입니다. 이자율을 30~70% 낮추고 최장 10년으로 늘립니다."
    },
    {
      id: "workout", anchor: "s-workout", name: "개인워크아웃(채무조정)",
      org: "신용회복위원회", tel: "1375",
      url: "https://www.ccrs.or.kr/cms/com/index.do?MENU_ID=1930",
      u: ["long"], f: ALL4, rank: 9,
      why: "90일 이상 연체라면 이자 전액 감면에 원금 감면까지 받을 수 있습니다. 원금이 줄어드는 단계입니다."
    },
    {
      id: "newstart", anchor: "s-newstart", name: "새출발기금",
      org: "캠코·신용회복위원회", tel: "1660-1378",
      url: "https://www.newstartfund.or.kr/",
      u: ["short", "long"], f: ["biz"], rank: 8,
      why: "2020년 4월~2025년 6월에 사업한 소상공인·자영업자라면 원금 감면 폭이 가장 큽니다."
    },
    {
      id: "newleap", anchor: "s-newleap", name: "새도약기금",
      org: "한국자산관리공사(캠코)", tel: "1660-0705",
      url: "https://www.newleap.or.kr/",
      u: ["long"], f: ALL4, rank: 7,
      why: "7년 넘게 연체된 5천만원 이하 빚은 신청하지 않아도 기금이 사들여 소각하거나 최대 80% 감면합니다."
    },
    {
      id: "rehab", anchor: "s-rehab", name: "개인회생·파산",
      org: "법원·대한법률구조공단", tel: "132",
      url: "https://www.scourt.go.kr/nm/min_2/min_2_2/min_2_2_2/index.html",
      u: ["long"], f: ALL4, rank: 8,
      why: "계속되는 소득이 있으면 3년(최대 5년) 갚고 남은 빚을 면책받습니다. 132에서 무료 상담과 비용 지원을 받으세요."
    },
    {
      id: "illegal", anchor: "s-illegal", name: "불법사금융·불법추심 대응",
      org: "금감원·대한법률구조공단·경찰", tel: "1332",
      url: "https://www.fss.or.kr/fss/main/contents.do?menuNo=201230",
      u: ["illegal"], f: [], rank: 11,
      why: "연 60%를 넘는 이자는 원금과 이자 모두 무효입니다. 변호사를 무료로 붙여 추심을 멈추게 할 수 있습니다."
    },
    {
      id: "emergency", anchor: "s-emergency", name: "긴급복지지원",
      org: "보건복지부", tel: "129",
      url: "https://www.mohw.go.kr/menu.es?mid=a10708010100",
      u: ["living"], f: ALL4, rank: 11,
      why: "실직·폐업·질병·단전처럼 갑자기 막혔다면 129 전화 한 통으로 생계비·의료비·주거비를 받을 수 있습니다."
    },
    {
      id: "basic", anchor: "s-basic", name: "국민기초생활보장",
      org: "주민센터·복지로", tel: "129",
      url: "https://www.mohw.go.kr/menu.es?mid=a10708010900",
      u: ["living"], f: ["vuln", "jobless"], rank: 9,
      why: "소득이 기준 중위소득 32% 이하라면 매달 생계급여가 나옵니다. 4인 가구 기준 월 207만 8,316원까지입니다."
    },
    {
      id: "energy", anchor: "s-energy", name: "에너지바우처",
      org: "한국에너지공단", tel: "1600-3190",
      url: "https://www.energyv.or.kr/info/support_info.do?tab=1",
      u: ["living"], f: ["vuln"], rank: 7,
      why: "수급자이면서 노인·장애인·한부모 등에 해당하면 냉난방비 29만 5,200~70만 1,300원을 받습니다."
    },
    {
      id: "bill", anchor: "s-bill", name: "전기·통신·가스 요금감면",
      org: "한전·통신사·복지로", tel: "1523",
      url: "https://www.gov.kr/portal/rcvfvrSvc/dtlEx/172100000012",
      u: ["living"], f: ["vuln", "jobless"], rank: 8,
      why: "수급자·차상위라면 전기요금과 휴대폰 요금이 매달 깎입니다. 한 번 신청하면 계속 적용됩니다."
    },
    {
      id: "utility", anchor: "s-utility", name: "통신·전기요금 채무조정",
      org: "신용회복위원회", tel: "1375",
      url: "https://www.ccrs.or.kr/cms/com/index.do?CONTENTS_NO=2&MENU_ID=520",
      u: ["pre", "short", "long"], f: ALL4, rank: 7,
      why: "밀린 통신비·전기요금도 채무조정 대상입니다. 2025년 9월부터 협약에 들어왔습니다."
    },
    {
      id: "job", anchor: "s-job", name: "국민취업지원제도",
      org: "고용노동부", tel: "1350",
      url: "https://www.work24.go.kr/ua/z/z/1300/selectEmssRqutIntro.do",
      u: ["living"], f: ["jobless", "worker", "vuln"], rank: 9,
      why: "구직 중이라면 월 60만원씩 6개월, 부양가족이 있으면 월 최대 40만원을 더 받습니다."
    },
    {
      id: "unemp", anchor: "s-unemp", name: "실업급여(구직급여)",
      org: "고용24·고용센터", tel: "1350",
      url: "https://www.work24.go.kr/",
      u: ["living"], f: ["jobless", "worker"], rank: 8,
      why: "비자발적 퇴사라면 하루 6만 6,048~6만 8,100원을 120~270일 받습니다. 퇴사 후 12개월 안에 신청해야 합니다."
    },
    {
      id: "kinfa", anchor: "s-kinfa", name: "불법사금융예방대출",
      org: "서민금융진흥원", tel: "1397",
      url: "https://mmc.kinfa.or.kr/ipl/KFA_IPL_10000000",
      u: ["pre", "short", "living", "illegal"], f: ["worker", "jobless", "vuln"], rank: 8,
      why: "연체가 있어도 최대 100만원을 연 12.5%(취약계층 9.9%)로 빌릴 수 있습니다. 사채를 쓰기 전에 먼저 확인하세요."
    },
    {
      id: "hessal", anchor: "s-hessal", name: "햇살론(일반·특례·유스)",
      org: "서민금융진흥원", tel: "1397",
      url: "https://mmc.kinfa.or.kr/view/iga/KFA_IGA_01000000",
      u: ["pre", "living"], f: ["worker", "biz", "jobless"], rank: 7,
      why: "소득 3,500만원 이하이거나 신용 하위 20%면 최대 1,500만원을 낮은 금리로 바꿔 탈 수 있습니다."
    },
    {
      id: "chest", anchor: "s-chest", name: "사랑의열매 긴급지원",
      org: "사회복지공동모금회", tel: "02-6262-3000",
      url: "https://www.chest.or.kr/",
      u: ["living"], f: ["vuln", "jobless"], rank: 6,
      why: "정부 기준을 조금 넘어 제외된 가구도 주민센터 추천으로 생계비·의료비를 받을 수 있습니다."
    },
    {
      id: "bss", anchor: "s-bss", name: "사회연대은행",
      org: "사단법인 함께만드는세상", tel: "1800-6751",
      url: "https://www.bss.or.kr/",
      u: ["living"], f: ["jobless", "worker", "vuln"], rank: 6,
      why: "청년·자립준비청년·저소득 근로자에게 무이자나 연 1% 긴급자금을 사업별 공모로 빌려 줍니다."
    },
    {
      id: "merry", anchor: "s-merry", name: "열매나눔재단",
      org: "열매나눔재단", tel: "02-2038-8514",
      url: "https://www.merryyear.org/",
      u: ["living"], f: ["biz", "jobless"], rank: 5,
      why: "창업자금·경영개선자금을 낮은 금리로 빌려 주고 창업 교육과 컨설팅을 함께 지원합니다."
    }
  ];

  function matchScore(scheme, u, h) {
    var mu = !!(u && scheme.u.indexOf(u) >= 0);
    var mh = !!(h && scheme.f.indexOf(h) >= 0);
    if (!mu && !mh) return -1;
    return (mu ? 3 : 0) + (mh ? 2 : 0);
  }

  function recommend(u, h) {
    var rows = [];
    for (var i = 0; i < SCHEMES.length; i++) {
      var score = matchScore(SCHEMES[i], u, h);
      if (score < 0) continue;
      rows.push({ scheme: SCHEMES[i], score: score, idx: i });
    }
    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.scheme.rank !== a.scheme.rank) return b.scheme.rank - a.scheme.rank;
      return a.idx - b.idx;
    });
    return rows.map(function (r) { return r.scheme; });
  }

  /* 1·2·3단계는 점수 순서가 아니라 상황별 편집 순서를 따릅니다.
     "지금 당장" 해야 할 전화·신청을 앞에 두고, 가구 형태가 있으면 세 번째 자리에 맞춤 제도를 넣습니다. */
  var STEP_ORDER = {
    pre: ["hub1375", "quick", "kinfa"],
    short: ["hub1375", "pre", "utility"],
    long: ["hub1375", "workout", "rehab"],
    living: ["emergency", "hub1375", "basic"],
    illegal: ["illegal", "hub1375", "kinfa"]
  };

  var HOUSE_INSERT = {
    worker: ["hessal", "utility", "quick"],
    biz: ["newstart", "hessal", "merry"],
    jobless: ["job", "unemp", "kinfa"],
    vuln: ["basic", "energy", "bill"]
  };

  function findScheme(id) {
    for (var i = 0; i < SCHEMES.length; i++) {
      if (SCHEMES[i].id === id) return SCHEMES[i];
    }
    return null;
  }

  function stepsFor(u, h) {
    var ids = u && STEP_ORDER[u] ? STEP_ORDER[u].slice() : ["hub1375"];
    var extra = HOUSE_INSERT[h] || [];
    if (!u && h) {
      for (var i = 0; i < extra.length; i++) ids.push(extra[i]);
    } else if (u && h && u !== "illegal") {
      if (extra.indexOf(ids[2]) < 0) {
        for (var j = 0; j < extra.length; j++) {
          if (ids.indexOf(extra[j]) < 0) {
            ids[2] = extra[j];
            break;
          }
        }
      }
    }
    var out = [];
    for (var k = 0; k < ids.length; k++) {
      var scheme = findScheme(ids[k]);
      if (scheme && out.indexOf(scheme) < 0) out.push(scheme);
    }
    return out.slice(0, 3);
  }

  var api = {
    URGENCY: URGENCY,
    HOUSEHOLD: HOUSEHOLD,
    SCHEMES: SCHEMES,
    recommend: recommend,
    steps: stepsFor
  };
  if (typeof globalThis !== "undefined") {
    globalThis.CrisisGuide = api;
  } else if (typeof window !== "undefined") {
    window.CrisisGuide = api;
  }

  if (typeof document === "undefined") return;

  var state = { u: null, h: null };
  var U_BTNS = [["u-pre", "pre"], ["u-short", "short"], ["u-long", "long"], ["u-living", "living"], ["u-illegal", "illegal"]];
  var H_BTNS = [["h-worker", "worker"], ["h-biz", "biz"], ["h-jobless", "jobless"], ["h-vuln", "vuln"]];

  function byId(id) { return document.getElementById(id); }

  function esc(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function telHref(tel) { return "tel:" + String(tel).replace(/[^0-9]/g, ""); }

  function syncButtons() {
    var i, btn;
    for (i = 0; i < U_BTNS.length; i++) {
      btn = byId(U_BTNS[i][0]);
      if (btn) btn.setAttribute("aria-pressed", state.u === U_BTNS[i][1] ? "true" : "false");
    }
    for (i = 0; i < H_BTNS.length; i++) {
      btn = byId(H_BTNS[i][0]);
      if (btn) btn.setAttribute("aria-pressed", state.h === H_BTNS[i][1] ? "true" : "false");
    }
  }

  function firstCallHtml() {
    if (state.u === "illegal") {
      return "<strong>112</strong>(경찰)와 <strong>1332</strong>(금감원)로 바로 신고하세요. 협박·심야 추심은 즉시 신고 대상입니다. 무료 변호사는 <strong>132</strong>에서 붙여 줍니다.";
    }
    if (state.u === "living") {
      return "<strong>129</strong>는 24시간 긴급복지 상담을 받습니다. 빚이 겹쳤다면 <strong>1375</strong>(수신자 부담)에서 채무 상담까지 이어서 받으세요.";
    }
    if (state.u) {
      return "<strong>1375</strong>(수신자 부담, 평일 9~18시)로 전화하면 채무조정·개인회생·파산·불법사금융·복지 연계를 한 번에 상담합니다.";
    }
    if (state.h) {
      return "<strong>129</strong>(복지)와 <strong>1375</strong>(채무) 두 번호만 기억하세요. 급한 상황을 함께 고르면 먼저 걸 곳을 알려 드립니다.";
    }
    return "어디에 전화할지 모르겠다면 <strong>129</strong>(복지)와 <strong>1375</strong>(채무) 두 곳이 출발점입니다.";
  }

  function render() {
    syncButtons();
    var call = byId("firstCall");
    if (call) call.innerHTML = firstCallHtml();
    var sub = byId("planSub");
    var steps = byId("planSteps");
    var empty = byId("planEmpty");
    var count = byId("matchCount");
    var list = byId("matchList");
    if (!sub || !steps || !empty || !count || !list) return;

    if (!state.u && !state.h) {
      steps.innerHTML = "";
      list.innerHTML = "";
      list.hidden = true;
      count.textContent = "";
      empty.hidden = false;
      sub.textContent = "아래에서 두 가지만 고르면, 지금 해야 할 순서대로 알려 드립니다.";
      return;
    }

    var rows = recommend(state.u, state.h);
    var top = stepsFor(state.u, state.h);
    for (var t = 0; t < top.length; t++) {
      if (rows.indexOf(top[t]) < 0) rows.unshift(top[t]);
    }
    var labels = [];
    if (state.u) labels.push(URGENCY[state.u]);
    if (state.h) labels.push(HOUSEHOLD[state.h]);
    sub.textContent = labels.join(" · ") + " 기준으로 골랐습니다.";
    empty.hidden = true;
    count.textContent = rows.length + "개 제도가 지금 상황에 맞습니다";

    var html = "";
    for (var i = 0; i < top.length; i++) {
      var s = top[i];
      html += '<li><span class="step-num">' + (i + 1) + "</span><div>" +
        '<a class="plan-step__name" href="#' + s.anchor + '">' + esc(s.name) + "</a>" +
        '<span class="plan-step__tel">' + esc(s.org) + " · <a href=\"" + telHref(s.tel) + "\">" + esc(s.tel) + "</a></span>" +
        "<p>" + esc(s.why) + "</p></div></li>";
    }
    steps.innerHTML = html;

    var listHtml = "";
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      listHtml += '<a class="match-item" href="#' + r.anchor + '">' +
        '<span class="match-item__name">' + esc(r.name) + "</span>" +
        '<span class="match-item__meta">' + esc(r.org) + " · " + esc(r.tel) + "</span>" +
        '<span class="match-item__why">' + esc(r.why) + "</span></a>";
    }
    list.innerHTML = listHtml;
    list.hidden = false;
  }

  function bind(kind, pairs) {
    for (var i = 0; i < pairs.length; i++) {
      (function (id, key) {
        var btn = byId(id);
        if (!btn) return;
        btn.addEventListener("click", function () {
          state[kind] = state[kind] === key ? null : key;
          render();
        });
      })(pairs[i][0], pairs[i][1]);
    }
  }

  function init() {
    bind("u", U_BTNS);
    bind("h", H_BTNS);
    var reset = byId("pickReset");
    if (reset) {
      reset.addEventListener("click", function () {
        state.u = null;
        state.h = null;
        render();
      });
    }
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
