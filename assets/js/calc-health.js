/* ==========================================================================
   머니노트 랩 — 퇴직 후 건강보험료 비교 계산기
   임의계속가입 vs 지역가입자 (2026년 기준)

   기준
   - 건강보험료율 7.19%, 장기요양보험료율 0.9448%
   - 장기요양보험료 = 건강보험료 × (0.9448 ÷ 7.19)  [2023.1.부터]
   - 지역가입자 재산 부과점수당 211.5원, 월별 보험료 하한 20,160원 / 상한 4,591,740원
   - 재산 기본공제 1억원, 60등급표(국민건강보험법 시행령 별표 4)
   - 10원 미만 버림(국민건강보험법 제107조)
   ========================================================================== */
var HealthCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    healthRate: 0.0719,
    ltcRate: 0.009448,
    pointValue: 211.5,
    minMonthly: 20160,
    maxMonthly: 4591740,
    propertyDeduction: 100000000, // 1억원
    lowIncomeThreshold: 3360000, // 연 336만원 이하 → 소득분 하한
    ltcRate2027: 0.009994,       // 2027년 장기요양보험료율(소득 대비) — 보건복지부 2026.10.30. 장기요양위원회 의결
    healthRate2027: 0.0719,      // 2027년 건강보험료율 동결 — 2026.9.8. 제15차 건정심
    pointValue2027: 211.5        // 2027년 재산 부과점수당 금액 동결 — 같은 건정심
  };
  BASE.ltcRatio = BASE.ltcRate / BASE.healthRate; // 0.1314047...
  BASE.ltcRatio2027 = BASE.ltcRate2027 / BASE.healthRate2027; // 0.139 (건강보험료의 13.90%)

  /* 재산등급별 점수표 — [등급 상한(만원), 점수]. 마지막은 상한 없음(null). */
  var PROPERTY_GRADES = [
    [450, 22], [900, 44], [1350, 66], [1800, 97], [2250, 122],
    [2700, 146], [3150, 171], [3600, 195], [4050, 219], [4500, 244],
    [5020, 268], [5590, 294], [6220, 320], [6930, 344], [7710, 365],
    [8590, 386], [9570, 412], [10700, 439], [11900, 465], [13300, 490],
    [14800, 516], [16400, 535], [18300, 559], [20400, 586], [22700, 611],
    [25300, 637], [28100, 659], [31300, 681], [34900, 706], [38800, 731],
    [43200, 757], [48100, 785], [53600, 812], [59700, 841], [66500, 881],
    [74000, 921], [82400, 961], [91800, 1001], [103000, 1041], [114000, 1091],
    [127000, 1141], [142000, 1191], [158000, 1241], [176000, 1291], [196000, 1341],
    [218000, 1391], [242000, 1451], [270000, 1511], [300000, 1571], [330000, 1641],
    [363000, 1711], [399300, 1781], [439230, 1851], [483153, 1921], [531468, 1991],
    [584615, 2061], [643077, 2131], [707385, 2201], [778124, 2271], [null, 2341]
  ];

  function floor10(n) {
    return Math.floor(n / 10) * 10;
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /* 재산(원, 기본공제 전) → 등급·점수. 공제 후 금액이 0 이하면 0점. */
  function propertyGrade(propertyWon) {
    var net = num(propertyWon) - BASE.propertyDeduction;
    if (net <= 0) return { grade: 0, points: 0, net: 0 };
    var man = net / 10000;
    for (var i = 0; i < PROPERTY_GRADES.length; i++) {
      var cap = PROPERTY_GRADES[i][0];
      if (cap === null || man <= cap) {
        return { grade: i + 1, points: PROPERTY_GRADES[i][1], net: net };
      }
    }
    return {
      grade: PROPERTY_GRADES.length,
      points: PROPERTY_GRADES[PROPERTY_GRADES.length - 1][1],
      net: net
    };
  }

  /* 건강보험에 반영되는 연 소득 */
  function reflectedIncome(input) {
    input = input || {};
    var pension = num(input.pension) * 0.5; // 연금소득 50%
    var salary = num(input.salary) * 0.5; // 근로소득 50%
    var business = num(input.business); // 사업·기타소득 100%
    var finance = num(input.finance); // 이자·배당: 1,000만원 초과분 있을 때만
    var financeApplied = finance > 10000000 ? finance : 0;
    return {
      pension: pension,
      salary: salary,
      business: business,
      finance: financeApplied,
      total: pension + salary + business + financeApplied
    };
  }

  /* 임의계속가입 월 보험료 */
  function arbitraryPremium(avgMonthlyWage) {
    var wage = num(avgMonthlyWage);
    var health = floor10(wage * BASE.healthRate * 0.5); // 보수월액보험료 50% 경감
    var ltc = floor10(health * BASE.ltcRatio);
    return { wage: wage, health: health, ltc: ltc, total: health + ltc };
  }

  /* 지역가입자 월 보험료 */
  function localPremium(input) {
    input = input || {};
    var income = reflectedIncome(input);
    var monthlyIncome = income.total / 12;

    var incomePremium =
      income.total <= BASE.lowIncomeThreshold
        ? BASE.minMonthly
        : monthlyIncome * BASE.healthRate;

    var property = input.pointsOverride
      ? { grade: 0, points: num(input.pointsOverride), net: 0 }
      : propertyGrade(input.propertyTaxBase);
    var propertyPremium = property.points * BASE.pointValue;

    var raw = incomePremium + propertyPremium;
    var health = floor10(raw);
    if (health < BASE.minMonthly) health = BASE.minMonthly;
    if (health > BASE.maxMonthly) health = BASE.maxMonthly;
    var ltc = floor10(health * BASE.ltcRatio);

    return {
      reflectedAnnual: income.total,
      monthlyIncome: monthlyIncome,
      incomePremium: incomePremium,
      grade: property.grade,
      points: property.points,
      propertyNet: property.net,
      propertyPremium: propertyPremium,
      health: health,
      ltc: ltc,
      total: health + ltc,
      capped: raw > BASE.maxMonthly
    };
  }

  /* 2027년 1월분 미리보기 — 확정된 2027년 값(건강보험료율 7.19% 동결·재산 점수당 211.5원 동결·
     장기요양보험료율 0.9994% = 건강보험료의 13.90%)만 반영한다. 건강보험료는 같으므로
     장기요양보험료만 2027년 비율(13.90%)로 다시 계산한다. */
  function preview2027(input) {
    var arb = arbitraryPremium(input.avgMonthlyWage);
    var loc = localPremium(input);
    var arbLtc = floor10(arb.health * BASE.ltcRatio2027);
    var locLtc = floor10(loc.health * BASE.ltcRatio2027);
    return {
      arbitrary: { health: arb.health, ltc: arbLtc, total: arb.health + arbLtc, delta: arbLtc - arb.ltc },
      local: { health: loc.health, ltc: locLtc, total: loc.health + locLtc, delta: locLtc - loc.ltc },
      ratio: BASE.ltcRatio2027
    };
  }

  /* 두 제도 비교 */
  function compare(input) {
    var arb = arbitraryPremium(input.avgMonthlyWage);
    var loc = localPremium(input);
    var diff = loc.total - arb.total; // 양수면 임의계속가입이 유리
    return {
      arbitrary: arb,
      local: loc,
      diff: diff,
      absDiff: Math.abs(diff),
      cheaper: diff > 0 ? "arbitrary" : diff < 0 ? "local" : "tie",
      annualDiff: Math.abs(diff) * 12,
      threeYearDiff: Math.abs(diff) * 36
    };
  }

  /* --- 신청 마감일: 첫 지역보험료 납부기한 + 2개월 (2026-12-14) ---------- */
  var WEEK = ["일", "월", "화", "수", "목", "금", "토"];

  function isLeap(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function daysInMonth(y, m) {
    var d = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return d[m - 1] || 0;
  }

  function weekday(y, m, d) {
    var t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
    var yy = m < 3 ? y - 1 : y;
    var w = (yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) + t[m - 1] + d) % 7;
    return WEEK[w];
  }

  function deadlineFor(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text === null || text === undefined ? "" : text).trim());
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    var ny = y;
    var nm = mo + 2;
    if (nm > 12) {
      ny += 1;
      nm -= 12;
    }
    var nd = Math.min(d, daysInMonth(ny, nm));
    var w = weekday(ny, nm, nd);
    return {
      y: ny,
      m: nm,
      d: nd,
      weekday: w,
      text: ny + "년 " + nm + "월 " + nd + "일 (" + w + ")"
    };
  }

  var api = {
    BASE: BASE,
    PROPERTY_GRADES: PROPERTY_GRADES,
    propertyGrade: propertyGrade,
    reflectedIncome: reflectedIncome,
    arbitraryPremium: arbitraryPremium,
    localPremium: localPremium,
    compare: compare,
    preview2027: preview2027,
    deadlineFor: deadlineFor,
    weekday: weekday,
    floor10: floor10,
    num: num
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  return api;
})();

/* --------------------------------------------------------------------------
   화면 연결 (브라우저에서만 실행)
   -------------------------------------------------------------------------- */
(function () {
  "use strict";
  if (typeof document === "undefined") return;

  function $(id) {
    return document.getElementById(id);
  }

  function money(n) {
    if (!isFinite(n)) return "-";
    return Math.round(n).toLocaleString("ko-KR");
  }

  function digits(value) {
    return String(value || "").replace(/[^0-9]/g, "");
  }

  /* 받침 유무에 따라 조사 선택 (임의계속가입이 / 지역가입자가) */
  function withJosa(word, withBatchim, withoutBatchim) {
    var code = word.charCodeAt(word.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3) {
      return word + ((code - 0xac00) % 28 !== 0 ? withBatchim : withoutBatchim);
    }
    return word + withoutBatchim;
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  /* 입력값에 천 단위 쉼표 (커서 위치는 끝으로) */
  function formatInput(el) {
    var d = digits(el.value);
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }

  function read() {
    var mode = document.querySelector('input[name="propertyMode"]:checked');
    var usesPoints = mode && mode.value === "points";
    return {
      avgMonthlyWage: Number(digits($("avgWage") ? $("avgWage").value : "")) || 0,
      pension: Number(digits($("pension") ? $("pension").value : "")) || 0,
      salary: Number(digits($("salary") ? $("salary").value : "")) || 0,
      business: Number(digits($("business") ? $("business").value : "")) || 0,
      finance: Number(digits($("finance") ? $("finance").value : "")) || 0,
      propertyTaxBase: usesPoints
        ? 0
        : Number(digits($("property") ? $("property").value : "")) || 0,
      pointsOverride: usesPoints
        ? Number(digits($("points") ? $("points").value : "")) || 0
        : 0
    };
  }

  function renderEmpty() {
    setText("verdictLabel", "계산 대기");
    var main = $("verdictMain");
    if (main)
      main.innerHTML =
        "퇴직 전 보수월액을 입력하면<br>두 제도의 월 보험료를 비교합니다.";
    setText("verdictSub", "비워 둔 항목은 0원으로 계산합니다.");
    ["barsBox", "metricsBox", "tableBox"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
    setText("preview2027", "");
    if (typeof ShareCard !== "undefined") ShareCard.clear();
  }

  /* 공유용 진단 카드용 요약 */
  function publishShare(r, input) {
    if (typeof ShareCard === "undefined") return;
    if (!r || !(input.avgMonthlyWage > 0)) {
      ShareCard.clear();
      return;
    }
    var winner =
      r.cheaper === "arbitrary"
        ? withJosa("임의계속가입", "이", "가")
        : withJosa("지역가입자", "이", "가");
    ShareCard.update({
      page: "health-insurance",
      title: "퇴직 후 건강보험료 비교 계산기",
      headline:
        r.cheaper === "tie"
          ? "이 조건에서는 두 제도 보험료가 같습니다"
          : winner + " 유리 · 월 " + money(r.absDiff) + "원 차이",
      bigLabel: "36개월 누적 차이",
      big: money(r.threeYearDiff) + "원",
      conditions: [
        "퇴직 전 평균 보수월액 " + money(r.arbitrary.wage) + "원",
        input.propertyTaxBase
          ? "재산 과세표준 " + money(input.propertyTaxBase) + "원"
          : "재산 과세표준 없음"
      ],
      metrics: [
        { label: "임의계속가입 월", value: money(r.arbitrary.total) + "원" },
        { label: "지역가입자 월", value: money(r.local.total) + "원" },
        { label: "연간 차이", value: money(r.annualDiff) + "원" }
      ],
      source: "moneynotelab.github.io/calc-health-insurance.html"
    });
  }

  function renderDeadline() {
    var el = $("billDue");
    var out = $("deadlineOut");
    if (!out || !el) return;
    var r = HealthCalc.deadlineFor(el.value);
    if (!r) {
      out.textContent = "고지서의 납부기한을 넣으면 신청 마감일을 계산합니다.";
      return;
    }
    out.textContent =
      "신청 마감 " + r.text + " — 이 날까지 공단에 임의계속가입을 신청해야 합니다.";
  }

  function render() {
    renderDeadline();
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    var wageEl = $("avgWage");
    var wageError = $("avgWageError");

    if (!input.avgMonthlyWage) {
      if (wageEl) wageEl.setAttribute("aria-invalid", "true");
      if (wageError) wageError.setAttribute("data-show", "true");
      renderEmpty();
      return;
    }
    if (wageEl) wageEl.removeAttribute("aria-invalid");
    if (wageError) wageError.setAttribute("data-show", "false");

    ["barsBox", "metricsBox", "tableBox"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = false;
    });

    var r = HealthCalc.compare(input);
    var arb = r.arbitrary;
    var loc = r.local;

    /* 판정 */
    var verdictLabel = $("verdictLabel");
    var verdictMain = $("verdictMain");
    var verdictSub = $("verdictSub");
    if (verdictLabel) {
      verdictLabel.textContent =
        r.cheaper === "tie" ? "거의 같아요" : "이번 조건에서는";
    }
    if (verdictMain) {
      if (r.cheaper === "tie") {
        verdictMain.innerHTML =
          "두 제도의 월 보험료가 같습니다.<br><span class=\"verdict__amount\">" +
          money(arb.total) +
          "원</span>";
      } else {
        verdictMain.innerHTML =
          (r.cheaper === "arbitrary"
            ? withJosa("임의계속가입", "이", "가")
            : withJosa("지역가입자", "이", "가")) +
          " 월 <span class=\"verdict__amount\">" +
          money(r.absDiff) +
          "원</span> 유리해요";
      }
    }
    if (verdictSub) {
      verdictSub.textContent =
        r.cheaper === "tie"
          ? "차이가 없다면 가족을 피부양자로 올릴 수 있는지부터 확인해 보세요."
          : "연 " +
            money(r.annualDiff) +
            "원, 36개월이면 약 " +
            money(r.threeYearDiff) +
            "원 차이입니다(같은 조건이 유지될 때).";
    }

    /* 막대 */
    var max = Math.max(arb.total, loc.total) || 1;
    var arbFill = $("arbBar");
    var locFill = $("locBar");
    if (arbFill) arbFill.style.width = Math.round((arb.total / max) * 100) + "%";
    if (locFill) locFill.style.width = Math.round((loc.total / max) * 100) + "%";
    setText("arbValue", money(arb.total) + "원");
    setText("locValue", money(loc.total) + "원");
    var arbRow = $("arbRow");
    var locRow = $("locRow");
    if (arbRow) arbRow.classList.toggle("compare-row--win", r.cheaper === "arbitrary");
    if (locRow) locRow.classList.toggle("compare-row--win", r.cheaper === "local");

    /* 지표 */
    setText("metricHealth", money(arb.health) + "원");
    setText("metricLtc", money(arb.ltc) + "원");
    setText("metricLocal", money(loc.total) + "원");
    var savingEl = $("metricSaving");
    if (savingEl) {
      savingEl.textContent = money(r.cheaper === "tie" ? 0 : r.absDiff * 12) + "원";
      savingEl.className =
        "metric__value " + (r.cheaper === "tie" ? "" : "metric__value--good");
    }

    /* 내역 표 */
    setText("tArbHealth", money(arb.health) + "원");
    setText("tArbLtc", money(arb.ltc) + "원");
    setText("tArbTotal", money(arb.total) + "원");
    setText("tLocIncome", money(loc.incomePremium) + "원");
    setText(
      "tLocProperty",
      money(Math.floor(loc.propertyPremium)) +
        "원" +
        (loc.points ? " (" + money(loc.points) + "점)" : " (공제 후 0점)")
    );
    setText("tLocHealth", money(loc.health) + "원");
    setText("tLocLtc", money(loc.ltc) + "원");
    setText("tLocTotal", money(loc.total) + "원");
    setText("tWage", money(arb.wage) + "원");

    /* 지역가입자 소득 구성 안내 */
    var inc = HealthCalc.reflectedIncome(input);
    var incomeNote = $("incomeNote");
    if (incomeNote) {
      if (inc.total <= 0) {
        incomeNote.textContent =
          "반영 소득이 없어 소득분은 하한액 20,160원으로 계산했습니다.";
      } else {
        incomeNote.textContent =
          "건강보험 반영 연 소득 " +
          money(inc.total) +
          "원 → 소득월액 " +
          money(Math.round(loc.monthlyIncome)) +
          "원(소득분 " +
          money(loc.incomePremium) +
          "원)";
      }
      if (loc.capped) {
        incomeNote.textContent +=
          " 월별 보험료 상한(4,591,740원)이 적용되었습니다.";
      }
    }

    /* 2027년 1월분 미리보기 (장기요양보험료율만 0.9994% = 건강보험료의 13.90%로 바뀜) */
    var p27 = HealthCalc.preview2027(input);
    setText(
      "preview2027",
      "2027년 1월분 미리보기(장기요양보험료율 0.9994% = 건강보험료의 13.90%, 건강보험료율 7.19%는 그대로): " +
        "임의계속가입 " + money(p27.arbitrary.total) + "원(지금보다 +" + money(p27.arbitrary.delta) + "원) · " +
        "지역가입자 " + money(p27.local.total) + "원(+" + money(p27.local.delta) + "원)."
    );

    publishShare(r, input);
  }

  function init() {
    var form = $("calcForm");
    if (!form) return;

    renderDeadline();

    var inputs = form.querySelectorAll("input");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.type === "text" || el.type === "number") {
        el.addEventListener("input", function () {
          formatInput(this);
          render();
        });
        el.addEventListener("blur", function () {
          formatInput(this);
          render();
        });
      } else {
        el.addEventListener("change", render);
      }
    }

    /* 재산 입력 방식 전환 */
    var modes = form.querySelectorAll('input[name="propertyMode"]');
    for (var m = 0; m < modes.length; m++) {
      modes[m].addEventListener("change", function () {
        var usesPoints = this.value === "points";
        var pEl = $("propertyField");
        var ptEl = $("pointsField");
        if (pEl) pEl.hidden = usesPoints;
        if (ptEl) ptEl.hidden = !usesPoints;
        render();
      });
    }

    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        form.reset();
        var pEl = $("propertyField");
        var ptEl = $("pointsField");
        if (pEl) pEl.hidden = false;
        if (ptEl) ptEl.hidden = true;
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
