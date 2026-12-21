/* ==========================================================================
   머니노트 랩 — 퇴직소득세·퇴직금 실수령액 계산기 (2026년 기준)

   기준 법령·자료
   - 소득세법 제48조(퇴직소득공제) — 근속연수공제·환산급여공제, 1년 미만 기간은 1년으로 본다
   - 소득세법 제55조제1항 — 기본세율(6~45%, 누진공제)
   - 소득세법 제146조제2항 — 연금계좌(IRP) 이체 시 연금외수령 전까지 원천징수하지 않음(60일 이내 입금)
   - 소득세법 제129조제1항제5호의3 — 이연퇴직소득을 연금수령할 때의 원천징수세율
     (연금 실제 수령연차 10년 이하 70% · 10년 초과 20년 이하 60% · 20년 초과 50%,
      20년 초과 50%는 2025.12.23. 개정(법률 제21221호)으로 신설, 2026.1.1. 이후 지급분부터)
   - 소득세법 시행령 제40조의2 — 연금수령 요건(55세·가입 5년·연금수령한도)
   - 지방세법 제103조의13 — 원천징수 소득세의 10% 개인지방소득세 특별징수
   - 지방세법 제103조의16 — 과세이연 시 개인지방소득세도 연금외수령 전까지 징수하지 않음
   - 국세청 「퇴직소득세 계산방법」 — 계산 순서와 사례(퇴직급여 1억원·근속 20년 → 산출세액 112만원)

   계산 가정
   - 근속연수는 정수 연수로 보고, 1년 미만 기간이 있으면 1년으로 올린다(제48조제1항).
   - 환산급여·환산급여공제·산출세액은 단계마다 원 단위 미만을 버린다.
   - 2012년 12월 31일 이전 근속분이 섞인 경우의 경과규정(종전·개정 방식 안분)은 다루지 않는다.
   - IRP 비교는 이연퇴직소득 전액을 같은 수령연차 구간에서 받는다고 가정한 단순 비교다.
   ========================================================================== */
var RetireCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    localTaxPct: 10,
    deferDays: 60,
    pensionStartAge: 55,
    // 소득세법 제55조제1항 기본세율: 과세표준 상한, 세율(%), 누진공제(원)
    taxBrackets: [
      { limit: 14000000, pct: 6, progressive: 0 },
      { limit: 50000000, pct: 15, progressive: 1260000 },
      { limit: 88000000, pct: 24, progressive: 5760000 },
      { limit: 150000000, pct: 35, progressive: 15440000 },
      { limit: 300000000, pct: 38, progressive: 19940000 },
      { limit: 500000000, pct: 40, progressive: 25940000 },
      { limit: 1000000000, pct: 42, progressive: 35940000 },
      { limit: null, pct: 45, progressive: 65940000 }
    ],
    // 소득세법 제129조제1항제5호의3: 연금 실제 수령연차별 원천징수세율(연금외수령 세율의 %)
    pensionRatios: [
      { ratio: 70, label: "연금 1~10년차" },
      { ratio: 60, label: "연금 11~20년차" },
      { ratio: 50, label: "연금 21년차 이후" }
    ]
  };

  function num(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, ""));
    return isFinite(n) ? Math.round(n) : 0;
  }

  /* 근속연수 = 총근속월수 / 12, 1년 미만 기간은 1년으로 올림 */
  function serviceYears(totalMonths) {
    var m = Math.max(1, num(totalMonths));
    return Math.max(1, Math.ceil(m / 12));
  }

  /* 소득세법 제48조제1항제1호 — 근속연수공제 */
  function serviceDeduction(years) {
    var y = Math.max(1, num(years));
    if (y <= 5) return 1000000 * y;
    if (y <= 10) return 5000000 + 2000000 * (y - 5);
    if (y <= 20) return 15000000 + 2500000 * (y - 10);
    return 40000000 + 3000000 * (y - 20);
  }

  /* 소득세법 제48조제1항제2호 — 환산급여공제 (원 단위 미만 절사) */
  function conversionDeduction(conversion) {
    var cp = Math.max(0, num(conversion));
    if (cp <= 8000000) return cp;
    if (cp <= 70000000) return 8000000 + Math.floor((cp - 8000000) * 60 / 100);
    if (cp <= 100000000) return 45200000 + Math.floor((cp - 70000000) * 55 / 100);
    if (cp <= 300000000) return 61700000 + Math.floor((cp - 100000000) * 45 / 100);
    return 151700000 + Math.floor((cp - 300000000) * 35 / 100);
  }

  /* 과세표준 → 기본세율. 과세표준이 0이면 세율·세액 모두 0 */
  function bracketFor(taxBase) {
    var base = Math.max(0, num(taxBase));
    if (base <= 0) return { pct: 0, progressive: 0, tax: 0 };
    for (var i = 0; i < BASE.taxBrackets.length; i++) {
      var b = BASE.taxBrackets[i];
      if (b.limit === null || base <= b.limit) {
        var tax = Math.floor(base * b.pct / 100) - b.progressive;
        return { pct: b.pct, progressive: b.progressive, tax: Math.max(0, tax) };
      }
    }
    return { pct: 0, progressive: 0, tax: 0 };
  }

  function calc(input) {
    input = input || {};
    var amount = num(input.amount);
    var nontax = Math.min(num(input.nontax), amount);
    var years = Math.max(1, num(input.years));
    var income = amount - nontax;
    var service = Math.min(serviceDeduction(years), income);
    var after = income - service;
    var conversion = Math.floor(after * 12 / years);
    var convDeduction = Math.min(conversionDeduction(conversion), conversion);
    var taxBase = Math.max(0, conversion - convDeduction);
    var bracket = bracketFor(taxBase);
    var converted = bracket.tax;
    var incomeTax = Math.floor(converted * years / 12);
    var localTax = Math.floor(incomeTax * BASE.localTaxPct / 100);
    var totalTax = incomeTax + localTax;

    var pension = [];
    for (var i = 0; i < BASE.pensionRatios.length; i++) {
      var r = BASE.pensionRatios[i];
      var it = Math.floor(incomeTax * r.ratio / 100);
      var lt = Math.floor(it * BASE.localTaxPct / 100);
      pension.push({
        ratio: r.ratio,
        label: r.label,
        incomeTax: it,
        localTax: lt,
        total: it + lt,
        saved: totalTax - (it + lt)
      });
    }

    return {
      amount: amount,
      nontax: nontax,
      years: years,
      retirementIncome: income,
      serviceDeduction: service,
      conversionPay: conversion,
      conversionDeduction: convDeduction,
      taxBase: taxBase,
      rate: bracket.pct / 100,
      progressive: bracket.progressive,
      convertedTax: converted,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      netAmount: amount - totalTax,
      effectiveRate: amount > 0 ? Math.floor((totalTax * 10000 * 2 + amount) / (2 * amount)) / 10000 : 0,
      pension: pension,
      pensionTotals: [pension[0].total, pension[1].total, pension[2].total],
      pensionSaved: [pension[0].saved, pension[1].saved, pension[2].saved]
    };
  }

  var api = {
    BASE: BASE,
    serviceYears: serviceYears,
    serviceDeduction: serviceDeduction,
    conversionDeduction: conversionDeduction,
    bracketFor: bracketFor,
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
    return money(n) + "원";
  }
  function digits(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, "");
  }
  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }
  function setHTML(id, html) {
    var el = $(id);
    if (el) el.innerHTML = html;
  }
  function formatInput(el) {
    var d = digits(el.value);
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }
  function read() {
    return {
      amount: Number(digits($("amount") ? $("amount").value : "")) || 0,
      nontax: Number(digits($("nontax") ? $("nontax").value : "")) || 0,
      years: Number(digits($("years") ? $("years").value : "")) || 1
    };
  }

  /* 입사·퇴사 연월(YYYY-MM) → 근속연수 (1년 미만 기간은 1년으로 올림) */
  function yearsFromMonths(startValue, endValue) {
    var s = /^(\d{4})-(\d{1,2})$/.exec(String(startValue || "").trim());
    var e = /^(\d{4})-(\d{1,2})$/.exec(String(endValue || "").trim());
    if (!s || !e) return null;
    var months = (Number(e[1]) - Number(s[1])) * 12 + (Number(e[2]) - Number(s[2])) + 1;
    if (months < 1) return null;
    return { months: months, years: RetireCalc.serviceYears(months) };
  }

  /* 공유용 진단 카드용 요약 */
  function publishShare(r) {
    if (typeof ShareCard === "undefined") return;
    if (!r || !(r.amount > 0)) {
      ShareCard.clear();
      return;
    }
    var p10 = r.pension[0].total;
    var p30 = r.pension[2].total;
    ShareCard.update({
      page: "retirement-tax",
      title: "퇴직소득세·실수령액 계산기",
      headline:
        "퇴직급여 " + wonText(r.amount) + " · 근속 " + r.years + "년이면 세금은 " + wonText(r.totalTax),
      bigLabel: "실수령액",
      big: wonText(r.netAmount),
      conditions: [
        "근속연수공제 " + wonText(r.serviceDeduction) + " · 과세표준 " + wonText(r.taxBase),
        r.totalTax > 0
          ? "IRP로 옮겨 연금으로 받으면 세금 " + wonText(p30) + "~" + wonText(p10)
          : "이 조건에서는 낼 퇴직소득세가 없습니다"
      ],
      metrics: [
        { label: "총 세금(지방세 포함)", value: wonText(r.totalTax) },
        { label: "실효세율", value: Math.round(r.effectiveRate * 10000) / 100 + "%" },
        { label: "IRP 21년차 이후 세금", value: wonText(p30) }
      ],
      source: "moneynotelab.github.io/calc-retirement-tax.html"
    });
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var r = RetireCalc.calc(read());

    /* 배지 */
    setText("rateBadge", r.amount > 0 ? "실효세율 " + (Math.round(r.effectiveRate * 10000) / 100) + "%" : "실효세율 —");

    /* 판정 */
    setText("verdictLabel", "실수령액 (퇴직소득세·개인지방소득세 차감 후)");
    var mainEl = $("verdictMain");
    if (mainEl) {
      if (r.amount <= 0) {
        mainEl.innerHTML = '<span class="verdict__amount">퇴직급여를</span> 입력하세요';
      } else {
        mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.netAmount) + "</span>";
      }
    }
    var sub = $("verdictSub");
    if (sub) {
      if (r.amount <= 0) {
        sub.textContent = "퇴직급여 명세서의 세전 금액을 넣으면 세금과 실수령액을 계산합니다.";
      } else if (r.totalTax <= 0) {
        sub.textContent =
          "퇴직급여 " + wonText(r.amount) + "에서 근속연수공제 " + wonText(r.serviceDeduction) +
          "을 빼면 과세표준이 0원이라 퇴직소득세가 없습니다.";
      } else {
        sub.textContent =
          "퇴직급여 " + wonText(r.amount) + "에서 퇴직소득세 " + wonText(r.incomeTax) +
          "과 개인지방소득세 " + wonText(r.localTax) + ", 합계 " + wonText(r.totalTax) + "을 뺀 금액입니다.";
      }
    }

    /* 지표 */
    setText("mIncomeTax", wonText(r.incomeTax));
    setText("mLocalTax", wonText(r.localTax));
    setText("mTotalTax", wonText(r.totalTax));
    setText("mNet", wonText(r.netAmount));

    /* IRP 비교 */
    var lump = r.totalTax;
    var p10 = r.pension[0].total;
    var p20 = r.pension[1].total;
    var p30 = r.pension[2].total;

    if (r.amount <= 0) {
      setText("irpLead", "퇴직급여를 입력하면 일시금과 IRP 이체 후 연금 수령의 세금 차이를 함께 보여 줍니다.");
      setText("irpNote", "");
    } else if (lump <= 0) {
      setText("irpLead", "이 조건에서는 일시금으로 받아도 낼 퇴직소득세가 0원입니다. IRP로 옮겨도 더 줄일 세금이 없습니다.");
      setText("irpNote", "근속연수공제가 퇴직소득금액보다 크면 과세표준이 0이 되어 세금이 발생하지 않습니다.");
    } else {
      setHTML(
        "irpLead",
        "일시금으로 받으면 지금 <strong>" + wonText(lump) + "</strong>을 냅니다. IRP에 넣으면 이 세금을 바로 내지 않고 " +
          "(과세이연) 연금으로 받을 때 <strong>" + wonText(p30) + "~" + wonText(p10) + "</strong>만 냅니다. " +
          "가장 많이 줄어드는 금액은 <strong>" + wonText(r.pensionSaved[2]) + "</strong>입니다."
      );
      setText(
        "irpNote",
        "IRP 이체는 퇴직일부터 60일 이내(소득세법 제146조제2항), 연금 수령은 55세 이후 개시 신청과 연금수령한도" +
          "(평가액 ÷ (11 − 연금수령연차) × 120%)를 지켜야 인정됩니다. 11~20년차 40%, 21년차 이후 50%는 " +
          "2026년 1월 1일 이후 지급분부터 적용됩니다."
      );
    }

    setHTML("irpLump", wonText(lump) + (lump > 0 ? "" : ""));
    setHTML("irp10", wonText(p10) + (lump > 0 ? '<small>−' + money(r.pensionSaved[0]) + "원</small>" : ""));
    setHTML("irp20", wonText(p20) + (lump > 0 ? '<small>−' + money(r.pensionSaved[1]) + "원</small>" : ""));
    setHTML("irp30", wonText(p30) + (lump > 0 ? '<small>−' + money(r.pensionSaved[2]) + "원</small>" : ""));

    /* 연금 수령 한도·세금 계산기로 퇴직급여·퇴직소득세 넘기기 (2026-12-21) */
    var toWithdraw = $("toWithdraw");
    if (toWithdraw) {
      if (r.amount > 0) {
        toWithdraw.href = "calc-pension-withdraw.html?value=" + r.amount + "&rTax=" + r.totalTax + "&from=retire";
        toWithdraw.textContent = "이 퇴직소득세로 연금 수령 한도·세금 계산하기 →";
      } else {
        toWithdraw.href = "calc-pension-withdraw.html";
        toWithdraw.textContent = "연금 수령 한도·세금 계산기로 가기 →";
      }
    }

    var bars = { barLump: 100, bar10: 70, bar20: 60, bar30: 50 };
    for (var key in bars) {
      var bar = $(key);
      if (bar) bar.style.width = lump > 0 ? bars[key] + "%" : "0%";
    }
    var rows = ["rowLump", "row10", "row20", "row30"];
    for (var i = 0; i < rows.length; i++) {
      var row = $(rows[i]);
      if (!row) continue;
      var win = lump > 0 && i === 3;
      row.className = "compare-row" + (win ? " compare-row--win" : "");
    }

    /* 계산 내역 */
    setText("tAmount", wonText(r.amount));
    var nontaxRow = $("rowNontax");
    if (nontaxRow) nontaxRow.hidden = r.nontax <= 0;
    setText("tNontax", "−" + wonText(r.nontax));
    setText("tIncome", wonText(r.retirementIncome));
    setText("tService", "−" + wonText(r.serviceDeduction));
    setText("tConversion", wonText(r.conversionPay));
    setText("tConversionDeduction", "−" + wonText(r.conversionDeduction));
    setText("tTaxBase", wonText(r.taxBase));
    setText(
      "tBracket",
      r.taxBase > 0
        ? Math.round(r.rate * 1000) / 10 + "% · 누진공제 " + wonText(r.progressive)
        : "—"
    );
    setText("tConverted", wonText(r.convertedTax));
    setText("tIncomeTax", wonText(r.incomeTax));
    setText("tLocal", wonText(r.localTax));
    setText("tTotal", wonText(r.totalTax));
    setText("tNet", wonText(r.netAmount));

    /* 요약 */
    setText(
      "summaryText",
      "퇴직급여 " + wonText(r.amount) + " · 근속 " + r.years + "년 · 근속연수공제 " + wonText(r.serviceDeduction) +
        " · 과세표준 " + wonText(r.taxBase) + " · 총 세금 " + wonText(r.totalTax) + " · 실수령 " + wonText(r.netAmount)
    );

    publishShare(r);
  }

  function init() {
    var form = $("calcForm");
    if (!form) return;

    /* 입사·퇴사 연월(YYYY-MM)을 넣으면 근속연수를 자동으로 채운다 */
    function normalizeYM(value) {
      var raw = String(value === null || value === undefined ? "" : value).trim();
      var d = raw.replace(/[^0-9]/g, "");
      if (d.length === 6) return d.slice(0, 4) + "-" + d.slice(4);
      return raw;
    }

    function dateHandler() {
      var hire = $("hireYM");
      var leave = $("leaveYM");
      if (!hire || !leave) return;
      hire.value = normalizeYM(hire.value);
      leave.value = normalizeYM(leave.value);
      var got = yearsFromMonths(hire.value, leave.value);
      if (got) {
        var yearsEl = $("years");
        if (yearsEl) yearsEl.value = String(got.years);
        setText("dateNote", "총 근속 " + got.months + "개월 → 근속연수 " + got.years + "년으로 계산했습니다.");
      } else {
        setText("dateNote", "입사·퇴사 연월을 모두 넣으면 근속연수를 자동으로 계산합니다.");
      }
      render();
    }

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.id === "hireYM" || el.id === "leaveYM") {
        el.addEventListener("input", dateHandler);
        el.addEventListener("change", dateHandler);
        el.addEventListener("blur", dateHandler);
      } else if (el.tagName === "SELECT") {
        el.addEventListener("change", render);
      } else if (el.tagName === "INPUT" && el.type !== "checkbox" && el.type !== "radio") {
        el.addEventListener("input", function () {
          if (this.type === "text") formatInput(this);
          render();
        });
        el.addEventListener("change", function () {
          if (this.type === "text") formatInput(this);
          render();
        });
      }
    }

    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        form.reset();
        setText("dateNote", "");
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
