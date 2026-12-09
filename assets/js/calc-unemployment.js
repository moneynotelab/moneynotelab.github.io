/* ==========================================================================
   머니노트 랩 — 실업급여(구직급여) 계산기 + 실업크레딧·수급 종료 후 연결 (2026년 이직자)

   기준 법령·자료
   - 고용보험법 제45조(기초일액), 제46조(구직급여일액: 기초일액의 60%, 하한은
     최저구직급여일액), 제48조①(수급기간: 이직일 다음 날부터 12개월),
     제49조①(대기기간 7일), 제50조 및 별표 1(피보험기간·연령별 소정급여일수
     120~270일, 장애인은 50세 이상으로 봄), 제58조(수급자격 제한),
     제64조(조기재취업수당)
   - 고용보험법 시행령 제68조① — 급여기초임금일액 상한 113,500원
     (2025.12.23. 개정, 2026.1.1. 이후 이직자부터 적용)
   - 2026년 최저임금 시급 10,320원 → 최저구직급여일액 8시간 66,048원
   - 국민연금법 제19조의2(실업에 대한 가입기간 추가 산입), 시행령 제25조의2·제25조의3,
     보건복지부고시 제2025-230호(인정소득 상한 70만원)·제2026-31호(기준소득월액 하한 41만원)
   - 국민연금법 시행령 제10조 — 임의가입자의 기준소득월액은 전년도 지역가입자 중위수
     소득(2026.4~2027.3 1,013,000원, 국민연금공단 2026. 3. 17. 안내)으로 정해지며,
     지역가입자 최저 기준소득월액 410,000원과는 다르다.
   - 국민건강보험법 제110조(실업자 특례: 최근 12개월 평균 보수월액 × 보험료율,
     전액 본인 부담·최대 36개월), 보험료 경감고시 제9조(보수월액보험료 50% 경감)

   계산 가정
   - 기초일액 = 퇴직 전 3개월 임금 총액 ÷ 그 기간의 일수(원 미만 버림). 실제 수급자격
     결정에서는 상여금·연차수당 지급 시기 등에 따라 달라지므로 고용센터 결정이 기준이다.
   - 1일 소정근로시간이 8시간 미만이면 최저구직급여일액도 시간에 비례해 낮아진다.
   - 실업크레딧 지원액은 재원별(일반회계·기금·고용보험기금) 10원 미만을 버려 계산해,
     본인부담이 정확한 4분의 1보다 몇 원 많아질 수 있다(공단 고지서 기준).
   - 건강보험 임의계속가입 보험료는 법 제110조⑤ 전액 부담에 경감고시 제9조의 50%를
     적용한 값이며, 보수 외 소득월액보험료는 포함하지 않는다.
   ========================================================================== */
var UnemploymentCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    capBaseDaily: 113500,       // 급여기초임금일액 상한
    capDaily: 68100,            // 113,500 × 60%
    minHourly: 10320,           // 2026년 최저임금
    minDailyPerHour: 8256,      // 10,320 × 80%
    waitingDays: 7,
    claimMonths: 12,
    minInsuredDays: 180,
    basisMonths: 18,
    volunteerDailyReason: "별표 2",
    creditRate: 0.095,
    creditIncomeCap: 700000,
    creditIncomeFloor: 410000,
    creditSupportRate: 0.75,
    creditMonthCap: 12,
    npsBaseIncome: 1013000,     // 임의가입 최소 기준소득월액 (시행령 제10조·지역가입자 중위수, 2026.4~2027.3)
    healthRate: 0.0719,
    ltcRate: 0.009448,
    healthDiscount: 0.5,
    earlyMinRemain: 0.5
  };

  var PERIODS = {
    lt1: { label: "1년 미만", under: 120, over: 120 },
    "1to3": { label: "1년 이상 3년 미만", under: 150, over: 180 },
    "3to5": { label: "3년 이상 5년 미만", under: 180, over: 210 },
    "5to10": { label: "5년 이상 10년 미만", under: 210, over: 240 },
    gte10: { label: "10년 이상", under: 240, over: 270 }
  };

  function digits(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, "");
  }

  function int(v) {
    var n = Number(digits(v));
    return isFinite(n) ? Math.round(n) : 0;
  }

  function floor10(n) {
    return Math.floor(Math.floor(n) / 10) * 10;
  }

  /* 이직일 현재 만 나이와 장애인 여부로 소정급여일수 결정 (별표 1) */
  function daysFor(age, disabled, period) {
    var p = PERIODS[period] || PERIODS.gte10;
    var a = int(age);
    if (a >= 50 || disabled) return p.over;
    return p.under;
  }

  /* 기초일액과 1일 구직급여액 (상한 68,100원 · 하한 66,048원/8시간) */
  function dailyRate(totalPay, payDays, hours) {
    var pay = int(totalPay);
    var dayCount = int(payDays) || 92;
    var h = int(hours) || 8;
    if (h > 8) h = 8;
    var floorRate = h * BASE.minDailyPerHour;
    if (pay <= 0) {
      return { base: 0, raw: 0, floor: floorRate, daily: 0, applied: "empty" };
    }
    var base = Math.floor(pay / dayCount);
    var capped = Math.min(base, BASE.capBaseDaily);
    var raw = Math.floor(capped * 6 / 10);
    var daily, applied;
    if (raw < floorRate) {
      daily = floorRate;
      applied = "floor";
    } else if (base >= BASE.capBaseDaily) {
      daily = raw;
      applied = "cap";
    } else {
      daily = raw;
      applied = "normal";
    }
    return { base: base, raw: raw, floor: floorRate, daily: daily, applied: applied };
  }

  /* 실업크레딧: 인정소득 = 기초일액의 월 환산액(×30)의 절반, 41만~70만원 */
  function credit(baseDaily, days, age) {
    if (int(baseDaily) <= 0) {
      return { eligible: false, income: 0, premium: 0, support: 0, own: 0,
        months: 0, supportTotal: 0, ownTotal: 0 };
    }
    var a = int(age);
    var eligible = a >= 18 && a < 60 && int(days) >= 30;
    var income = Math.min(BASE.creditIncomeCap,
      Math.max(BASE.creditIncomeFloor, int(baseDaily) * 15));
    var premium = floor10(income * 95 / 1000);
    var support = 3 * floor10(premium / 4);
    var own = premium - support;
    var months = Math.min(Math.floor(int(days) / 30), BASE.creditMonthCap);
    return {
      eligible: eligible,
      income: income,
      premium: premium,
      support: support,
      own: own,
      months: months,
      supportTotal: support * months,
      ownTotal: own * months
    };
  }

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function isoDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  /* 수급기간: 이직일 다음 날부터 12개월 (제48조①) → 마지막 날 */
  function claimEnd(retireDate) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(retireDate || "").trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var start = new Date(y, mo - 1, d);
    if (start.getMonth() !== mo - 1 || start.getDate() !== d) return null;
    start.setDate(start.getDate() + 1);
    var anniversary = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
    var end = new Date(anniversary.getTime());
    end.setDate(end.getDate() - 1);
    return isoDate(end);
  }

  function calc(input) {
    input = input || {};
    var age = int(input.age);
    if (!age) age = 55;
    if (age < 15) age = 15;
    if (age > 80) age = 80;
    var disabled = !!input.disabled;
    var period = PERIODS[input.period] ? input.period : "gte10";
    var payDays = int(input.payDays) || 92;
    var hours = int(input.hours) || 8;
    if (hours > 8) hours = 8;
    var days = daysFor(age, disabled, period);
    var rate = dailyRate(input.totalPay, payDays, hours);
    var total = rate.daily * days;
    var cr = credit(rate.base, days, age);
    var wageMonth = Math.floor(int(input.totalPay) / 3);
    var healthFull = Math.floor(wageMonth * 719 / 10000);
    var health = floor10(healthFull / 2);
    var ltc = floor10(health * 9448 / 71900);
    var npsMonthly = floor10(BASE.npsBaseIncome * 95 / 1000);
    var end = claimEnd(input.retireDate);
    var reason = input.reason === "voluntary" || input.reason === "justified"
      ? input.reason : "involuntary";
    var insured180 = input.insured180 !== false;

    var warnings = [];
    if (rate.daily <= 0) warnings.push("empty");
    if (reason === "voluntary") warnings.push("voluntary");
    if (!insured180) warnings.push("insured180");
    if (rate.daily > 0 && !cr.eligible) warnings.push("creditAge");
    if (hours < 8) warnings.push("shortHours");
    if (end && Number(end.slice(0, 4)) >= BASE.year + 1) warnings.push("futureYear");

    return {
      age: age,
      disabled: disabled,
      period: period,
      periodLabel: PERIODS[period].label,
      payDays: payDays,
      hours: hours,
      days: days,
      base: rate.base,
      raw: rate.raw,
      floor: rate.floor,
      daily: rate.daily,
      applied: rate.applied,
      monthly: rate.daily * 30,
      total: total,
      creditIncome: cr.income,
      creditPremium: cr.premium,
      creditSupport: cr.support,
      creditOwn: cr.own,
      creditMonths: cr.months,
      creditEligible: cr.eligible,
      creditSupportTotal: cr.supportTotal,
      creditOwnTotal: cr.ownTotal,
      healthWage: wageMonth,
      healthHealth: health,
      healthLtc: ltc,
      healthArbitrary: health + ltc,
      pensionMonthly: npsMonthly,
      pensionYearly: npsMonthly * 12,
      earlyMax: rate.daily * Math.floor(days / 2),
      claimEnd: end,
      reason: reason,
      insured180: insured180,
      warnings: warnings
    };
  }

  var api = {
    BASE: BASE,
    PERIODS: PERIODS,
    daysFor: daysFor,
    dailyRate: dailyRate,
    credit: credit,
    claimEnd: claimEnd,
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
    if (!isFinite(n)) return "—";
    return Math.round(n).toLocaleString("ko-KR");
  }
  function wonText(n) {
    return money(n) + "원";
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
  function read() {
    var reasonEl = $("reason");
    return {
      age: digits($("age") ? $("age").value : "") || "55",
      disabled: !!($("disabled") && $("disabled").checked),
      period: $("period") ? $("period").value : "gte10",
      totalPay: digits($("totalPay") ? $("totalPay").value : "") || "0",
      payDays: digits($("payDays") ? $("payDays").value : "") || "92",
      hours: $("hours") ? $("hours").value : "8",
      reason: reasonEl ? reasonEl.value : "involuntary",
      insured180: !($("insured180") && !$("insured180").checked),
      retireDate: $("retireDate") ? $("retireDate").value : ""
    };
  }

  var APPLIED = {
    floor: "최저 하한액 적용",
    cap: "상한액 적용",
    normal: "기초일액의 60%"
  };

  /* 공유용 진단 카드에 넘길 요약 (계산기마다 문구가 다르므로 여기서 만든다) */
  function publishShare(r, input) {
    if (typeof ShareCard === "undefined") return;
    if (!r || r.daily <= 0) {
      ShareCard.clear();
      return;
    }
    var reasonText =
      r.reason === "voluntary"
        ? "자발적 퇴사(수급 제한 가능)"
        : r.reason === "justified"
          ? "자발적 퇴사(정당한 사유)"
          : "권고사직·계약만료";
    ShareCard.update({
      page: "unemployment",
      title: "실업급여(구직급여) 계산기",
      headline:
        r.age + "세 · " + r.periodLabel + "이면 " + r.days + "일, 하루 " + wonText(r.daily) + "씩",
      bigLabel: "총 예상 수급액",
      big: wonText(r.total),
      conditions: [
        "퇴직 전 3개월 급여 " + wonText(Number(input.totalPay) || 0) + " · " + r.payDays +
          "일 기준 · 1일 " + r.hours + "시간",
        "이직 사유 " + reasonText
      ],
      metrics: [
        { label: "1일 구직급여액", value: wonText(r.daily) },
        { label: "소정급여일수", value: r.days + "일" },
        { label: "월 환산(30일)", value: wonText(r.monthly) }
      ],
      source: "moneynotelab.github.io/calc-unemployment.html"
    });
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    var r = UnemploymentCalc.calc(input);
    var empty = r.daily <= 0;

    setText("daysBadge", r.days + "일");

    setText("verdictLabel", r.age + "세 · " + r.periodLabel + (r.disabled ? " · 장애인" : ""));
    var mainEl = $("verdictMain");
    if (mainEl) {
      if (empty) {
        mainEl.innerHTML = '<span class="verdict__amount">퇴직 전 3개월 급여를</span> 입력하세요';
      } else {
        mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.total) + "</span> · " +
          r.days + "일 기준";
      }
    }
    var sub = $("verdictSub");
    if (sub) {
      if (empty) {
        sub.textContent = "퇴직 전 3개월 임금 총액을 넣으면 1일 구직급여액과 총 예상 수급액을 계산합니다.";
      } else {
        sub.textContent = "1일 " + wonText(r.daily) + "(" + APPLIED[r.applied] + ") × " + r.days +
          "일. 대기기간 7일은 지급되지 않으며, 이직일 다음 날부터 12개월 안에 받아야 합니다.";
      }
    }

    setText("mDays", r.days + "일");
    setText("mDaily", empty ? "—" : wonText(r.daily));
    var mMonthly = $("mMonthly");
    if (mMonthly) mMonthly.textContent = empty ? "—" : wonText(r.monthly);
    setText("mTotal", empty ? "—" : wonText(r.total));

    setText("tBase", empty ? "—" : wonText(r.base));
    setText("tRaw", empty ? "—" : wonText(r.raw));
    setText("tFloor", wonText(r.floor) + " (" + r.hours + "시간)");
    setText("tApplied", empty ? "—" : APPLIED[r.applied]);

    /* 실업크레딧 */
    setText("creditIncome", r.creditIncome ? wonText(r.creditIncome) : "—");
    setText("creditPremium", r.creditPremium ? wonText(r.creditPremium) : "—");
    setText("creditSupport", r.creditSupport ? wonText(r.creditSupport) : "—");
    setText("creditOwn", r.creditOwn ? wonText(r.creditOwn) : "—");
    setText("creditMonths", r.creditMonths ? r.creditMonths + "개월" : "—");
    setText("creditTotal", r.creditSupportTotal ? wonText(r.creditSupportTotal) : "—");
    setText("creditOwnTotal", r.creditOwnTotal ? wonText(r.creditOwnTotal) : "—");
    var creditNote = $("creditNote");
    if (creditNote) {
      if (empty) {
        creditNote.textContent = "급여를 입력하면 실업크레딧 본인부담과 국가지원액을 계산합니다.";
      } else if (!r.creditEligible) {
        creditNote.textContent = "실업크레딧은 만 18세 이상 60세 미만 구직급여 수급자만 신청할 수 있습니다. " +
          "60세 이상이면 국민연금 가입기간이 늘지 않으니 임의가입·납부예외를 따로 확인하세요.";
      } else {
        creditNote.textContent = "인정소득 " + wonText(r.creditIncome) + "의 9.5%(" + wonText(r.creditPremium) +
          ") 가운데 25%를 본인이, 75%를 국가가 냅니다. 30일마다 1회, 생애 12개월까지입니다.";
      }
    }

    /* 수급 종료 후 연결 */
    setText("pensionMonthly", wonText(r.pensionMonthly));
    setText("pensionYearly", wonText(r.pensionYearly));
    setText("healthWage", r.healthWage ? wonText(r.healthWage) : "—");
    setText("healthArbitrary", r.healthArbitrary ? wonText(r.healthArbitrary) : "—");
    setText("healthLtc", r.healthLtc ? wonText(r.healthLtc) : "—");

    /* 조기재취업수당 */
    setText("earlyMax", empty ? "—" : wonText(r.earlyMax));

    /* 수급기간 */
    var endEl = $("claimEnd");
    if (endEl) {
      if (r.claimEnd) {
        var parts = r.claimEnd.split("-");
        endEl.textContent = parts[0] + "년 " + Number(parts[1]) + "월 " + Number(parts[2]) + "일까지";
      } else {
        endEl.textContent = "이직일 다음 날부터 12개월";
      }
    }

    /* 표: 내 조건 행 강조 */
    var tbody = $("daysBody");
    if (tbody) {
      var rows = [];
      var order = ["lt1", "1to3", "3to5", "5to10", "gte10"];
      for (var i = 0; i < order.length; i++) {
        var key = order[i];
        var p = UnemploymentCalc.PERIODS[key];
        var isSel = key === r.period;
        rows.push(
          '<tr class="' + (isSel ? "is-selected" : "") + '"' + (isSel ? ' aria-current="true"' : "") + ">" +
            '<th scope="row"><span class="plan-cell__name">' + p.label + "</span></th>" +
            "<td>" + p.under + "일</td>" +
            "<td>" + p.over + "일</td>" +
          "</tr>"
        );
      }
      tbody.innerHTML = rows.join("");
    }

    /* 경고 */
    var warnBox = $("warnBox");
    var warnList = $("warnList");
    if (warnBox && warnList) {
      var msgs = [];
      for (var w = 0; w < r.warnings.length; w++) {
        var code = r.warnings[w];
        if (code === "voluntary") {
          msgs.push("<strong>자발적 퇴사는 원칙적으로 수급자격이 없습니다.</strong> 임금체불·통근 왕복 3시간 이상·" +
            "질병·간병·육아·직장 내 괴롭힘 등 시행규칙 별표 2의 사유에 해당하고 이를 입증해야 인정됩니다.");
        } else if (code === "insured180") {
          msgs.push("<strong>피보험단위기간 180일</strong>을 채우지 못하면 신청 자체가 어렵습니다. 이직 전 18개월 중 " +
            "보수 지급 기초일수를 고용센터에서 확인하세요.");
        } else if (code === "creditAge") {
          msgs.push("실업크레딧은 <strong>만 18세 이상 60세 미만</strong>만 신청할 수 있습니다. 해당하지 않으면 " +
            "국민연금 임의가입이나 납부예외를 따로 검토하세요.");
        } else if (code === "shortHours") {
          msgs.push("1일 소정근로시간이 8시간 미만이면 <strong>최저구직급여일액도 시간에 비례</strong>해 낮아집니다" +
            "(2026년 시간당 8,256원).");
        } else if (code === "futureYear") {
          msgs.push("이직일이 2027년 이후라면 그 해에 정해진 <strong>상한액·하한액(최저임금 연동)</strong>을 " +
            "다시 확인해야 합니다. 이 계산기는 2026년 이직자 기준입니다.");
        }
      }
      if (msgs.length) {
        warnBox.hidden = false;
        warnList.innerHTML = msgs.map(function (m) { return "<li>" + m + "</li>"; }).join("");
      } else {
        warnBox.hidden = true;
        warnList.innerHTML = "";
      }
    }

    publishShare(r, input);
  }

  function init() {
    var form = $("calcForm");
    if (!form) return;

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.tagName === "SELECT") {
        el.addEventListener("change", render);
      } else if (el.type === "checkbox") {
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
