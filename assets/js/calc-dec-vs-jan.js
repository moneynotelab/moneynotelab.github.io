/* ==========================================================================
   머니노트 랩 — 12월 퇴사 vs 1월 퇴사 비교 계산기

   12월 31일 퇴사(이직일 2026-12-31)와 1월 1·2일 퇴사(이직일 2027-01-01·01-02)를
   실업급여·건강보험 1월분·퇴직소득 귀속연도 세 축으로 나눠 비교한다.

   기준 법령·자료 (확인일 2026-12-10)
   - 고용보험법 제45조(기초일액), 제46조① (구직급여일액 = 기초일액의 60%),
     제46조② (60%가 최저구직급여일액보다 낮으면 최저액 지급 = 하한 우선),
     제46조 (최저구직급여일액 = 이직일 최저임금 × 1일 소정근로시간 × 80%),
     제48조① (수급기간: 이직일 다음 날부터 12개월), 제50조 및 별표 1(소정급여일수)
   - 고용보험법 시행령 제68조① — 급여기초임금일액 상한.
     2026년 이직자 113,500원(2025.12.23. 개정, 2026.1.1. 시행) → 상한액 68,100원.
     2027년 상한은 2026.9.22. 입법예고된 개정령안(공고 제2026-446호)이
     "최저임금 × 8시간 × 1,374/1,000"으로 바꾸는 안이며, 2026.12.10. 기준 공포되지 않아
     확정 금액이 아니다. 이 계산기는 ① 개정 전(113,500원) ② 개정안(117,614원) 두 값을
     함께 계산해 범위로 보여 준다. 원 미만은 버린다.
   - 2026년 최저임금 시급 10,320원 (최저임금위원회 고시) → 하한 8시간 66,048원
   - 2027년 최저임금 시급 10,700원 (고용노동부고시 제2026-60호, 2026.8.5., 시행 2027.1.1.)
     → 하한 8시간 = 10,700 × 8 × 80% = 68,480원
   - 국민건강보험법 제69조② (보험료는 자격을 잃은 날의 전날이 속하는 달까지 징수),
     같은 조 ③ 단서 (자격이 매월 1일에 변동되면 변동 후 자격 기준),
     제76조① (직장가입자 보수월액보험료 50%는 근로자, 50%는 사업주 부담),
     시행령 제44조(보험료율 7.19%), 보험료 경감고시 제9조(임의계속가입 50% 경감)
     → 2027년 보험료율도 7.19% 동결, 재산 부과점수당 211.5원 유지
       (2026.9.8. 건강보험정책심의위원회 의결)
   - 2027년 장기요양보험료율 0.9994%(소득 대비) = 건강보험료의 13.90%
     (보건복지부 2026년 제5차 장기요양위원회 의결, 2026.10.30. / 2026년 0.9448%에서 5.78% 인상)
     → 2027년 1월분 장기요양보험료 = 건강보험료 × (0.009994 ÷ 0.0719).
       2026년 요율(0.9448%)로 계산하는 HealthCalc.localPremium()의 건강보험료를 받아
       장기요양보험료만 2027년 요율로 다시 계산한다(calc-health.js 는 2026년 기준 그대로).
   - 소득세법 제22조① (퇴직소득), 시행령 제50조② (퇴직소득 수입시기 = 퇴직한 날),
     시행령 제49조①1호 (급여의 근로소득 수입시기 = 근로를 제공한 날),
     제128조① (원천징수세액 납부기한 = 징수일이 속한 달의 다음 달 10일)

   계산 가정
   - 이직일 기준으로 적용 연도가 갈린다. 12월 31일 퇴사는 2026년 이직자,
     1월 1·2일 퇴사는 2027년 이직자다.
   - 1월분 건강보험료: 12월 31일 퇴사는 2027년 1월분부터 지역가입자(또는 임의계속가입),
     1월 1·2일 퇴사는 2027년 1월분까지 직장가입자다. 직장가입자 1월분의 근로자 부담은
     보수월액 × 7.19% × 50%이고, 임의계속가입 월 보험료(전액 × 경감 50%)와 같은
     계산식이라 금액이 사실상 같다(10원 미만 절사 차이만 있다).
   - 지역가입자 보험료는 세대 단위이고 소득·재산을 함께 본다. 여기서는 입력한
     '퇴직 후 예상 연 소득'을 근로소득처럼 50%만 반영해 계산한다. 사업소득이면
     100%가 반영되어 실제 고지액이 더 클 수 있고, 첫 고지액은 직전 연도 소득 기준이라
     이 값과 다를 수 있다.
   - 퇴직소득세는 이직일과 무관하게 같은 금액이다(공제·세율은 소득 기준). 달라지는 것은
     귀속연도와 신고·납부 시점이며, 2027년 귀속분은 2027년 세법이 적용된다.
   ========================================================================== */
var DecJanCalc = (function () {
  "use strict";

  var BASE = {
    y2026: {
      year: 2026,
      minHourly: 10320,        // 2026년 최저임금
      capBaseDaily: 113500,    // 급여기초임금일액 상한 (시행령 제68조①)
      capDaily: 68100          // 113,500 × 60%
    },
    y2027: {
      year: 2027,
      minHourly: 10700,        // 고용노동부고시 제2026-60호
      capBaseDaily: 113500,    // 개정 전 상한 (그대로면 상·하한 역전)
      capBaseProposal: 117614, // 개정안: 10,700 × 8 × 1.374 (원 미만 버림)
      capDailyRef: 68100,      // 개정 전 상한액
      capDailyProposal: 70568  // 117,614 × 60% (원 미만 버림)
    },
    minRate: 0.8,
    healthRate: 0.0719,
    ltcRate: 0.009448,         // 2026년 장기요양보험료율(참고값)
    ltcRate2027: 0.009994,     // 2027년 장기요양보험료율(소득 대비) = 건강보험료의 13.90%
    startMonthDec: 1,          // 12/31 퇴사 → 2027년 1월분부터 지역
    startMonthJan: 2           // 1/1 이후 퇴사 → 2027년 2월분부터 지역
  };
  BASE.ltcRatio = BASE.ltcRate / BASE.healthRate;                 // 2026년: 13.14%
  BASE.ltcRatio2027 = BASE.ltcRate2027 / BASE.healthRate;         // 2027년: 13.90%

  var PERIODS = {
    lt1: { label: "1년 미만", under: 120, over: 120 },
    "1to3": { label: "1년 이상 3년 미만", under: 150, over: 180 },
    "3to5": { label: "3년 이상 5년 미만", under: 180, over: 210 },
    "5to10": { label: "5년 이상 10년 미만", under: 210, over: 240 },
    gte10: { label: "10년 이상", under: 240, over: 270 }
  };

  /* 이직일 선택지 — 12월 31일 / 1월 1일 / 1월 2일 */
  var DAYS = {
    "12-31": { key: "12-31", label: "12월 31일", iso: "2026-12-31", year: 2026, dec: true },
    "01-01": { key: "01-01", label: "1월 1일", iso: "2027-01-01", year: 2027, dec: false },
    "01-02": { key: "01-02", label: "1월 2일", iso: "2027-01-02", year: 2027, dec: false }
  };

  function digits(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, "");
  }

  function int(v) {
    var n = Number(digits(v));
    return isFinite(n) ? Math.round(n) : 0;
  }

  function num(v) {
    var n = Number(digits(v));
    return isFinite(n) ? n : 0;
  }

  function floor10(n) {
    return Math.floor(Math.floor(n) / 10) * 10;
  }

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  /* 이직일 현재 만 나이·장애인 여부 → 소정급여일수 (고용보험법 별표 1) */
  function daysFor(age, disabled, period) {
    var p = PERIODS[period] || PERIODS.gte10;
    var a = int(age);
    if (a >= 50 || disabled) return p.over;
    return p.under;
  }

  /* 1시간당 최저구직급여일액 = 최저임금 × 80% */
  function minPerHour(year) {
    var y = year === 2027 ? BASE.y2027 : BASE.y2026;
    return Math.round(y.minHourly * BASE.minRate);
  }

  /* 1일 최저구직급여일액 = 1일 소정근로시간 × 최저임금 × 80% */
  function floorDaily(hours, year) {
    var h = int(hours) || 8;
    if (h > 8) h = 8;
    return h * minPerHour(year);
  }

  /* 기초일액 = 퇴직 전 3개월 임금 총액 ÷ 그 기간 일수 (원 미만 버림) */
  function baseDaily(totalPay, payDays) {
    var pay = int(totalPay);
    var days = int(payDays) || 92;
    if (pay <= 0) return 0;
    return Math.floor(pay / days);
  }

  /* 구직급여일액 — cap: "2026" | "2027low" | "2027high" */
  function dailyFor(base, hours, cap) {
    var b = int(base);
    if (b <= 0) return { daily: 0, applied: "empty", capBase: 0, raw: 0, floor: floorDaily(hours, cap === "2026" ? 2026 : 2027) };
    var year = cap === "2026" ? 2026 : 2027;
    var floor = floorDaily(hours, year);
    var capBase = cap === "2027high" ? BASE.y2027.capBaseProposal : BASE.y2026.capBaseDaily;
    var capped = Math.min(b, capBase);
    var raw = Math.floor(capped * 6 / 10);
    if (raw < floor) return { daily: floor, applied: "floor", capBase: capBase, raw: raw, floor: floor };
    return {
      daily: raw,
      applied: b >= capBase ? "cap" : "normal",
      capBase: capBase,
      raw: raw,
      floor: floor
    };
  }

  /* 직장가입자 1월분 근로자 부담 = 임의계속가입 월 보험료와 같은 계산식 (2027년 요율) */
  function jobJanuary(wage) {
    var w = num(wage);
    var health = floor10(w * BASE.healthRate * 0.5);
    var ltc = floor10(health * BASE.ltcRatio2027);
    return { wage: w, health: health, ltc: ltc, total: health + ltc };
  }

  /* 지역가입자 1월분 — 건강보험료는 HealthCalc(2026년 요율)를 쓰고, 장기요양은 2027년 요율로 다시 계산한다 */
  function localJanuary(income, property) {
    if (typeof HealthCalc === "undefined" || !HealthCalc.localPremium) return null;
    var r = HealthCalc.localPremium({
      salary: num(income),
      propertyTaxBase: num(property)
    });
    var ltc = floor10(r.health * BASE.ltcRatio2027);
    return {
      health: r.health,
      ltc: ltc,
      total: r.health + ltc,
      points: r.points,
      grade: r.grade,
      incomePremium: r.incomePremium,
      propertyPremium: r.propertyPremium
    };
  }

  function isoAddDays(iso, n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  /* 수급기간 마지막 날 = 이직일 다음 날부터 12개월 (제48조①) */
  function claimEnd(iso) {
    var start = isoAddDays(iso, 1);
    if (!start) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
    var y = Number(m[1]), mo = Number(m[2]), dd = Number(m[3]);
    /* 2월 29일은 다음 해에 3월 1일로 넘어간 뒤 하루를 빼 2월 28일이 된다(브라우저 Date 와 같은 방식) */
    var anniversary = new Date(y + 1, mo - 1, dd);
    anniversary.setDate(anniversary.getDate() - 1);
    return anniversary.getFullYear() + "-" + pad(anniversary.getMonth() + 1) + "-" + pad(anniversary.getDate());
  }

  /* 첫 지역보험료 납부기한(다음 달 10일) + 2개월 = 임의계속가입 신청 기한 */
  function arbitraryDeadline(startMonth) {
    // startMonth 월분 지역보험료의 납부기한은 그 다음 달 10일
    var m = startMonth + 1;   // 1월분 → 2월 10일
    var y = 2027;
    if (m > 12) { m -= 12; y += 1; }
    // +2개월
    var m2 = m + 2;
    if (m2 > 12) { m2 -= 12; y += 1; }
    return y + "-" + pad(m2) + "-10";
  }

  function calc(input) {
    input = input || {};

    var dayKey = DAYS[input.retireDay] ? input.retireDay : "12-31";
    var day = DAYS[dayKey];
    var age = int(input.age);
    if (!age) age = 55;
    if (age < 15) age = 15;
    if (age > 80) age = 80;
    var disabled = !!input.disabled;
    var period = PERIODS[input.period] ? input.period : "gte10";
    var hours = int(input.hours) || 8;
    if (hours > 8) hours = 8;
    if (hours < 1) hours = 1;
    var payDays = int(input.payDays) || 92;

    var days = daysFor(age, disabled, period);
    var base = baseDaily(input.totalPay, payDays);

    var d2026 = dailyFor(base, hours, "2026");
    var d2027Low = dailyFor(base, hours, "2027low");
    var d2027High = dailyFor(base, hours, "2027high");

    var total2026 = d2026.daily * days;
    var total2027Low = d2027Low.daily * days;
    var total2027High = d2027High.daily * days;

    /* 1월로 넘겼을 때 실업급여가 늘어나는 폭 */
    var gainLow = total2027Low - total2026;
    var gainHigh = total2027High - total2026;
    var gainDailyLow = d2027Low.daily - d2026.daily;
    var gainDailyHigh = d2027High.daily - d2026.daily;

    /* 건강보험 1월분 */
    var job = jobJanuary(input.wage);
    var loc = localJanuary(input.income, input.property);
    var healthDiffLocal = loc ? job.total - loc.total : null; // 양수면 1월 퇴사(직장)가 손해
    var startMonth = day.dec ? BASE.startMonthDec : BASE.startMonthJan;

    /* 퇴직소득세 — 이직일과 무관하게 같은 금액, 귀속연도만 다르다 */
    var retireTax = null;
    if (typeof RetireCalc !== "undefined" && RetireCalc.calc) {
      var amount = int(input.amount);
      if (amount > 0) {
        retireTax = RetireCalc.calc({ amount: amount, years: int(input.years) || 20 });
      }
    }

    /* 이직일 기준 연도 — 12/31 은 2026년, 1/1·1/2 는 2027년 이직자 */
    var unempYear = day.year;

    /* 1월로 넘겼을 때의 순차이 (지역가입자를 고른 경우) */
    var netLow = healthDiffLocal === null ? gainLow : gainLow - healthDiffLocal;
    var netHigh = healthDiffLocal === null ? gainHigh : gainHigh - healthDiffLocal;

    return {
      retireDay: dayKey,
      retireDayLabel: day.label,
      retireIso: day.iso,
      isDecember: day.dec,
      unempYear: unempYear,
      age: age,
      disabled: disabled,
      period: period,
      periodLabel: PERIODS[period].label,
      hours: hours,
      payDays: payDays,
      days: days,
      base: base,

      daily2026: d2026.daily,
      applied2026: d2026.applied,
      floor2026: d2026.floor,
      cap2026: BASE.y2026.capDaily,

      daily2027Low: d2027Low.daily,
      daily2027High: d2027High.daily,
      applied2027Low: d2027Low.applied,
      applied2027High: d2027High.applied,
      floor2027: d2027Low.floor,
      cap2027Ref: BASE.y2027.capDailyRef,
      cap2027Proposal: BASE.y2027.capDailyProposal,

      total2026: total2026,
      total2027Low: total2027Low,
      total2027High: total2027High,
      gainLow: gainLow,
      gainHigh: gainHigh,
      gainDailyLow: gainDailyLow,
      gainDailyHigh: gainDailyHigh,

      wage: job.wage,
      jobHealth: job.health,
      jobLtc: job.ltc,
      jobTotal: job.total,
      locHealth: loc ? loc.health : null,
      locLtc: loc ? loc.ltc : null,
      locTotal: loc ? loc.total : null,
      locPoints: loc ? loc.points : null,
      healthDiffLocal: healthDiffLocal,
      jobStartMonth: startMonth,
      claimEnd: claimEnd(day.iso),
      arbitraryDeadline: arbitraryDeadline(startMonth),

      retireTax: retireTax ? retireTax.totalTax : null,
      retireNet: retireTax ? retireTax.netAmount : null,
      retireRate: retireTax ? retireTax.effectiveRate : null,
      attributionYear: day.dec ? 2026 : 2027,

      netLow: netLow,
      netHigh: netHigh
    };
  }

  var api = {
    BASE: BASE,
    PERIODS: PERIODS,
    DAYS: DAYS,
    daysFor: daysFor,
    minPerHour: minPerHour,
    floorDaily: floorDaily,
    baseDaily: baseDaily,
    dailyFor: dailyFor,
    jobJanuary: jobJanuary,
    localJanuary: localJanuary,
    claimEnd: claimEnd,
    arbitraryDeadline: arbitraryDeadline,
    calc: calc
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
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString("ko-KR");
  }
  function wonText(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return money(n) + "원";
  }
  function rangeText(low, high) {
    if (low === high) return wonText(low);
    return wonText(low) + " ~ " + wonText(high);
  }
  function digits(v) {
    return String(v || "").replace(/[^0-9]/g, "");
  }
  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }
  function formatInput(el) {
    var d = digits(el.value);
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }
  function dateText(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "—";
    return m[1] + "년 " + Number(m[2]) + "월 " + Number(m[3]) + "일";
  }

  function read() {
    return {
      retireDay: $("retireDay") ? $("retireDay").value : "12-31",
      age: digits($("age") ? $("age").value : "") || "55",
      period: $("period") ? $("period").value : "gte10",
      totalPay: digits($("totalPay") ? $("totalPay").value : "") || "0",
      payDays: digits($("payDays") ? $("payDays").value : "") || "92",
      hours: $("hours") ? $("hours").value : "8",
      wage: digits($("wage") ? $("wage").value : "") || "0",
      income: digits($("income") ? $("income").value : "") || "0",
      property: digits($("property") ? $("property").value : "") || "0",
      amount: digits($("amount") ? $("amount").value : "") || "0",
      years: digits($("years") ? $("years").value : "") || "20"
    };
  }

  var APPLIED = {
    floor: "최저 하한액",
    cap: "상한액",
    normal: "기초일액의 60%"
  };

  function publishShare(r, input) {
    if (typeof ShareCard === "undefined") return;
    if (!r || r.days <= 0 || r.base <= 0) {
      ShareCard.clear();
      return;
    }
    var gain = rangeText(r.gainLow, r.gainHigh);
    ShareCard.update({
      page: "dec-vs-jan",
      title: "12월 퇴사 vs 1월 퇴사 비교",
      headline:
        r.retireDayLabel + " 퇴사 기준 · " + r.age + "세 · " + r.periodLabel + " " + r.days + "일",
      bigLabel: "1월로 넘기면 실업급여",
      big: "+" + gain,
      conditions: [
        "퇴직 전 3개월 급여 " + wonText(Number(digits(input.totalPay)) || 0) + " · 1일 " + r.hours + "시간",
        "2027년 상한 미확정 → 하한 68,480원 / 개정안 70,568원"
      ],
      metrics: [
        { label: "2026년 이직자 총액", value: wonText(r.total2026) },
        { label: "2027년 하한 총액", value: wonText(r.total2027Low) },
        { label: "1월분 건강보험(직장)", value: wonText(r.jobTotal) }
      ],
      source: "moneynotelab.github.io/calc-dec-vs-jan.html"
    });
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    var r = DecJanCalc.calc(input);
    var empty = r.base <= 0;

    setText("daysBadge", r.days + "일");

    var mainEl = $("verdictMain");
    if (mainEl) {
      if (empty) {
        mainEl.innerHTML = '<span class="verdict__amount">퇴직 전 3개월 급여를</span> 입력하세요';
      } else {
        mainEl.innerHTML = '<span class="verdict__amount">+' + rangeText(r.gainLow, r.gainHigh) + "</span> 실업급여";
      }
    }
    setText("verdictLabel", r.retireDayLabel + " 퇴사 · " + r.age + "세 · " + r.periodLabel);
    var sub = $("verdictSub");
    if (sub) {
      if (empty) {
        sub.textContent = "퇴직 전 3개월 임금 총액을 넣으면 두 이직일의 실업급여를 나란히 계산합니다.";
      } else {
        sub.textContent =
          "1월로 넘기면 하루 " + wonText(r.gainDailyLow) +
          (r.gainDailyLow !== r.gainDailyHigh ? " ~ " + wonText(r.gainDailyHigh) : "") +
          "씩, " + r.days + "일이면 " + rangeText(r.gainLow, r.gainHigh) + " 더 받습니다.";
      }
    }

    setText("mDaily2026", empty ? "—" : wonText(r.daily2026));
    setText("mDaily2027", empty ? "—" : rangeText(r.daily2027Low, r.daily2027High));
    setText("mGainDay", empty ? "—" : rangeText(r.gainDailyLow, r.gainDailyHigh));
    setText("mGainTotal", empty ? "—" : rangeText(r.gainLow, r.gainHigh));

    setText("tBase", empty ? "—" : wonText(r.base));
    setText("tFloor2026", wonText(r.floor2026) + " (" + r.hours + "시간 × 10,320원 × 80%)");
    setText("tFloor2027", wonText(r.floor2027) + " (" + r.hours + "시간 × 10,700원 × 80%)");
    setText("tApplied2026", empty ? "—" : APPLIED[r.applied2026]);
    var a27 = $("tApplied2027");
    if (a27) {
      if (empty) {
        a27.textContent = "—";
      } else if (r.daily2027Low === r.daily2027High) {
        a27.textContent = APPLIED[r.applied2027Low];
      } else {
        a27.textContent = "개정 전 " + APPLIED[r.applied2027Low] + " / 개정안 " + APPLIED[r.applied2027High];
      }
    }

    /* 건강보험 1월분 */
    setText("hJob", wonText(r.jobTotal) + " (건강 " + wonText(r.jobHealth) + " + 장기요양 " + wonText(r.jobLtc) + ")");
    setText("hLoc", r.locTotal === null ? "계산 불가" : wonText(r.locTotal) + " (건강 " + wonText(r.locHealth) + " + 장기요양 " + wonText(r.locLtc) + ")");
    var hDiff = $("hDiff");
    if (hDiff) {
      if (r.healthDiffLocal === null) {
        hDiff.textContent = "—";
      } else if (r.healthDiffLocal > 0) {
        hDiff.textContent = "12월 31일 퇴사가 " + wonText(r.healthDiffLocal) + " 유리";
      } else if (r.healthDiffLocal < 0) {
        hDiff.textContent = "1월 퇴사가 " + wonText(Math.abs(r.healthDiffLocal)) + " 유리";
      } else {
        hDiff.textContent = "같음";
      }
    }
    setText("hDeadlineDec", dateText(r.arbitraryDeadline));

    /* 퇴직소득세 */
    setText("rTax", r.retireTax === null ? "—" : wonText(r.retireTax));
    setText("rNet", r.retireNet === null ? "—" : wonText(r.retireNet));
    setText("rRate", r.retireRate === null ? "—" : (r.retireRate * 100).toFixed(2) + "%");
    setText("attrYear", r.attributionYear + "년 귀속");
    var attrNote = $("attrNote");
    if (attrNote) {
      attrNote.textContent = r.isDecember
        ? "12월 31일 퇴사 → 퇴직소득은 2026년 귀속입니다. 원천징수세액은 지급일이 속한 달의 다음 달 10일까지 납부합니다."
        : r.retireDayLabel + " 퇴사 → 퇴직소득은 2027년 귀속입니다. 2027년 세법이 적용되고, 원천징수세액은 지급일이 속한 달의 다음 달 10일까지 납부합니다.";
    }

    /* 순차이 */
    setText("nNet", empty ? "—" : rangeText(r.netLow, r.netHigh));
    var nNote = $("nNote");
    if (nNote) {
      if (empty) {
        nNote.textContent = "급여를 입력하면 실제 차액을 계산합니다.";
      } else if (r.healthDiffLocal === null) {
        nNote.textContent = "1월분 지역보험료를 계산하지 못해 실업급여 차이만 더했습니다.";
      } else {
        nNote.textContent =
          "실업급여 차이 " + rangeText(r.gainLow, r.gainHigh) + "에서 1월분 건강보험 차이 " +
          wonText(r.healthDiffLocal) + "을 뺀 값입니다. 임의계속가입을 고르면 1월분은 직장가입자와 같은 금액이라 " +
          "건강보험 차이가 0원이 됩니다.";
      }
    }

    var locGap = $("locGap");
    if (locGap) {
      locGap.textContent = r.locTotal === null
        ? "—"
        : wonText(Math.abs(r.jobTotal - r.locTotal)) + (r.jobTotal > r.locTotal ? " (지역이 저렴)" : r.jobTotal < r.locTotal ? " (직장이 저렴)" : " (같음)");
    }

    /* 비교 표 */
    var tbody = $("cmpBody");
    if (tbody) {
      var rows = [
        ["적용 연도", "2026년 이직자", "2027년 이직자"],
        ["1일 구직급여액", empty ? "—" : wonText(r.daily2026), empty ? "—" : rangeText(r.daily2027Low, r.daily2027High)],
        ["총 예상 수급액(" + r.days + "일)", empty ? "—" : wonText(r.total2026), empty ? "—" : rangeText(r.total2027Low, r.total2027High)],
        ["2027년 1월분 건강보험", r.locTotal === null ? "—" : wonText(r.locTotal) + " (지역)", wonText(r.jobTotal) + " (직장·근로자 부담)"],
        ["퇴직소득 귀속연도", "2026년", "2027년"],
        ["퇴직소득세", r.retireTax === null ? "—" : wonText(r.retireTax), r.retireTax === null ? "—" : wonText(r.retireTax)]
      ];
      var html = [];
      for (var i = 0; i < rows.length; i++) {
        html.push(
          "<tr><th scope=\"row\">" + rows[i][0] + "</th><td>" + rows[i][1] + "</td><td>" + rows[i][2] + "</td></tr>"
        );
      }
      tbody.innerHTML = html.join("");
    }

    publishShare(r, input);
  }

  function init() {
    var form = $("dvjForm");
    if (!form) return;

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.tagName === "SELECT" || el.type === "checkbox") {
        el.addEventListener("change", render);
      } else {
        el.addEventListener("input", function () {
          if (this.getAttribute("data-money") === "true") formatInput(this);
          render();
        });
        el.addEventListener("blur", function () {
          if (this.getAttribute("data-money") === "true") formatInput(this);
          render();
        });
      }
    }

    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        form.reset();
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
