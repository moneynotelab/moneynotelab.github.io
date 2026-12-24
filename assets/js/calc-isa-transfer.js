/* ==========================================================================
   머니노트 랩 — ISA 만기 자금 연금계좌 전환 추가 세액공제 계산기 (2026년 기준)

   이 계산기가 답하는 질문
   - ISA 만기 자금을 연금계좌로 옮기면 세액공제 한도가 얼마나 늘어나는가
   - 지금 소득 구간에서 실제로 얼마를 더 돌려받는가
   - 만기일부터 60일 마감일은 언제이고, 올해 공제를 받으려면 언제까지 넣어야 하는가

   근거 (1차 출처, 확인일 2026-12-24)
   - 소득세법 제59조의3 제1항: 연금계좌 납입액의 12%(종합소득금액 4,500만원 이하 또는
     근로소득만 있는 경우 총급여 5,500만원 이하 15%) 세액공제. 연금저축 600만원,
     연금저축+퇴직연금 합산 900만원 한도.
   - 소득세법 제59조의3 제3항: ISA 계약기간이 만료되고 잔액을 연금계좌로 납입한 경우
     전환금액을 납입한 날이 속하는 과세기간의 연금계좌 납입액에 포함.
   - 소득세법 제59조의3 제4항: 전환금액이 있으면 전환금액의 100분의 10 또는 300만원
     (직전 과세기간과 해당 과세기간에 걸쳐 납입한 경우 300만원에서 직전 과세기간에
     적용된 금액을 차감) 중 적은 금액을 기본 한도에 더한 금액까지 인정.
     ※ 2027. 1. 1. 시행(법률 제22151호, 2026. 12. 22. 공포)부터는 전환 대상에 생산적금융 ISA가
       더해지고, 300만원에서 '직전 2개 과세기간'에 이 항목으로 적용받은 금액 합계를 뺀다.
       부칙 제10조 제2항에 따라 2027. 1. 1. 이후 연금계좌에 납입하는 분부터 적용(2026년 계산 유지).
   - 소득세법 시행령 제118조의2 제3항: 계약기간이 만료된 날부터 60일 이내 납입.
   - 소득세법 시행령 제40조의2 제2항: 전환금액은 연간 1,800만원 한도와 별도
     (연금계좌 누적 납입 1억원 한도에는 포함, ISA 만기일 기준 잔액이 한도).
   - 조세특례제한법 제91조의18: ISA 비과세 한도 일반형 200만원·서민·농어민형 400만원,
     초과분 9% 분리과세(지방소득세 포함 9.9%), 계약기간 3년 이상, 3년 전 중도해지 추징,
     3년 경과 후 연금계좌 납입 시 계약기간 만료로 봄(제11항 — 2027. 1. 1. 시행본은 제12항).
   - 조세특례제한법 제91조의29(2027. 1. 1. 시행, 법률 제22152호, 2026. 12. 22. 공포):
     생산적금융 ISA — 이자·배당 전액 비과세(금액 한도 없음), 총납입한도 2억원,
     연간 납입한도 = 2,000만원 × (1 + 가입 후 경과연수, 최대 9년) − 누적 납입금액,
     계약기간 3년 이상, 청년은 납입금 10%(연 200만원 한도) 소득공제.
     → productionLimit() 이 이 연간 한도만 계산한다(2027년 가입분부터 적용, 계산기 본체는 2026년 기준).

   계산 가정 (화면에도 같은 내용을 적는다)
   - 만기 수령(예정) 금액은 ISA 해지로 원천징수되기 전 잔액(원금+운용수익)이다.
     운용수익을 입력하면 비과세 한도 초과분의 9.9%를 뺀 금액까지 전환할 수 있다고 본다.
   - 공제액은 지방소득세 10%를 포함한 16.5%·13.2%를 곱해 원 단위 미만을 버린다.
   - 추가 환급 세액 = 전환 후 합산 세액공제 − 전환하지 않았을 때의 기본 세액공제.
   ========================================================================== */
var IsaTransferCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    rateLow: 0.165,            // 15% + 지방소득세 10%
    rateHigh: 0.132,           // 12% + 지방소득세 10%
    salaryThreshold: 55000000, // 총급여 5,500만원
    incomeThreshold: 45000000, // 종합소득금액 4,500만원
    pensionLimit: 6000000,     // 연금저축 단독 한도
    baseLimit: 9000000,        // 연금저축 + 퇴직연금(IRP·DC) 합산 한도
    transferRate: 0.10,        // 전환금액의 10%
    transferMax: 3000000,      // 추가 한도 상한 300만원
    transferDays: 60,          // 만기일부터 60일 이내
    isaFreeGeneral: 2000000,   // ISA 일반형 비과세 한도
    isaFreeSeomin: 4000000,    // ISA 서민·농어민형 비과세 한도
    isaTaxPer1000: 99,         // 9% + 지방소득세 10% = 9.9% (1000분의 99)
    isaMinYears: 3,            // 의무가입 3년
    yearEnd: { y: 2026, m: 12, d: 31 },
    // 2027. 1. 1. 시행 조세특례제한법 제91조의29 (생산적금융 ISA) — 연간 한도 계산용
    pfAnnual: 20000000,        // 연간 기준 2,000만원
    pfTotal: 200000000,        // 총납입한도 2억원
    pfMaxYears: 9              // 연간 한도에 반영하는 경과연수 상한(9년 이상은 9년)
  };

  var WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  var MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  function num(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, ""));
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  /* 공제율: 15%·12% + 지방소득세 10% → 16.5%·13.2% */
  function rateFor(type, income) {
    var amount = num(income);
    if (type === "income") {
      return amount > 0 && amount <= BASE.incomeThreshold ? BASE.rateLow : BASE.rateHigh;
    }
    return amount > 0 && amount <= BASE.salaryThreshold ? BASE.rateLow : BASE.rateHigh;
  }

  /* 1000분의 단위로 정수 계산해 부동소수점 오차를 피한다. */
  function applyRate(amount, rate) {
    var per1000 = Math.round(rate * 1000);
    return Math.floor((amount * per1000) / 1000);
  }

  function daysInMonth(y, m) {
    if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
    return MONTH_DAYS[m - 1];
  }

  function weekday(y, m, d) {
    var t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
    var yy = m < 3 ? y - 1 : y;
    var w = (yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) + t[m - 1] + d) % 7;
    return WEEK[w];
  }

  /* "YYYY-MM-DD" → {y,m,d,weekday,text,iso} / 잘못되면 null */
  function parseDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text === null || text === undefined ? "" : text).trim());
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return {
      y: y, m: mo, d: d,
      weekday: weekday(y, mo, d),
      text: y + "년 " + mo + "월 " + d + "일 (" + weekday(y, mo, d) + ")"
    };
  }

  /* 날짜에 일수를 더한다 (만기일 + 60일) */
  function afterDays(text, days) {
    var d0 = parseDate(text);
    if (!d0) return null;
    var y = d0.y, m = d0.m, d = d0.d + Number(days || 0);
    while (d > daysInMonth(y, m)) {
      d -= daysInMonth(y, m);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    var w = weekday(y, m, d);
    return {
      y: y, m: m, d: d, weekday: w,
      text: y + "년 " + m + "월 " + d + "일 (" + w + ")",
      iso: y + "-" + (m < 10 ? "0" + m : m) + "-" + (d < 10 ? "0" + d : d)
    };
  }

  /* 2027년 1월 1일 시행 조세특례제한법 제91조의29 제2항 제4호 — 생산적금융 ISA 연간 납입한도
     연간 한도 = 2,000만원 × (1 + 가입 후 경과연수, 9년 이상은 9년) − 누적 납입금액
     총납입한도 2억원이 별도 상한이다. yearsElapsed 0 = 가입 첫해. */
  function productionLimit(yearsElapsed, cumulativePaid) {
    var ys = String(yearsElapsed === null || yearsElapsed === undefined ? "" : yearsElapsed);
    var neg = ys.indexOf("-") >= 0;
    var raw = ys.replace(/[^0-9]/g, "");
    var years = raw === "" ? 0 : parseInt(raw, 10);
    if (neg || !isFinite(years) || years < 0) years = 0;
    var paid = num(cumulativePaid);
    var counted = Math.min(years, BASE.pfMaxYears);
    var cap = Math.min(BASE.pfAnnual * (1 + counted), BASE.pfTotal);
    var remaining = Math.max(0, BASE.pfTotal - paid);
    var available = Math.max(0, cap - paid);
    if (available > remaining) available = remaining;
    return {
      years: years,
      countedYears: counted,
      cumulativePaid: paid,
      annualCap: cap,
      totalLimit: BASE.pfTotal,
      remainingTotal: remaining,
      available: available,
      empty: paid >= BASE.pfTotal
    };
  }

  /* 2027년 1월 1일 이후 연금계좌 납입분 — 소득세법 제59조의3 제4항 개정
     추가 한도 = min(전환금액 합계 × 10%, 300만원 − 직전 2개 과세기간에 적용받은 금액 합계) */
  function transferAdd2027(transferTotal, usedPrev2Years) {
    var a = num(transferTotal);
    var used = num(usedPrev2Years);
    var cap = Math.max(0, BASE.transferMax - used);
    return Math.min(Math.floor(a / 10), cap);
  }

  /* 전환금액 하나에 대한 한도·공제 계산 */
  function optionFor(amount, existing, rate) {
    var a = num(amount);
    var addLimit = Math.min(Math.floor(a / 10), BASE.transferMax);
    var totalLimit = BASE.baseLimit + addLimit;
    var baseRecognized = Math.min(num(existing), BASE.baseLimit);
    var recognized = Math.min(num(existing) + a, totalLimit);
    var baseDeduction = applyRate(baseRecognized, rate);
    var totalDeduction = applyRate(recognized, rate);
    return {
      amount: a,
      addLimit: addLimit,
      totalLimit: totalLimit,
      recognized: recognized,
      baseDeduction: baseDeduction,
      totalDeduction: totalDeduction,
      extraDeduction: totalDeduction - baseDeduction
    };
  }

  function wonLabel(n) {
    var s = String(Math.round(n / 10000));
    var out = "";
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ",";
      out += s.charAt(i);
    }
    return out;
  }

  /* 전환 금액별 시뮬레이션 행: 1,000만·2,000만·3,000만(가능한 것) + 전액 */
  function buildSim(available, existing, rate) {
    var rows = [];
    var presets = [10000000, 20000000, 30000000];
    var i;
    for (i = 0; i < presets.length; i++) {
      if (presets[i] < available) {
        var o = optionFor(presets[i], existing, rate);
        o.label = wonLabel(presets[i]) + "만원";
        rows.push(o);
      }
    }
    if (available > 0) {
      var full = optionFor(available, existing, rate);
      full.label = "전액";
      rows.push(full);
    }
    return rows;
  }

  function calc(input) {
    input = input || {};
    var maturity = num(input.maturityAmount);
    var requested = num(input.transferAmount);
    var existing = num(input.existingPaid);
    var type = input.type === "income" ? "income" : "salary";
    var income = num(input.income);
    var isaType = input.isaType === "seomin" ? "seomin" : "general";
    var gain = num(input.gain);

    var free = isaType === "seomin" ? BASE.isaFreeSeomin : BASE.isaFreeGeneral;
    var isaTaxable = Math.max(0, gain - free);
    var isaTax = Math.floor((isaTaxable * BASE.isaTaxPer1000) / 1000);
    var netAvailable = Math.max(0, maturity - isaTax);

    var transfer = Math.min(requested, netAvailable);
    var cappedByMaturity = requested > netAvailable;

    var rate = rateFor(type, income);
    var o = optionFor(transfer, existing, rate);

    var deadline = input.maturityDate ? afterDays(input.maturityDate, BASE.transferDays) : null;
    var maturityParsed = parseDate(input.maturityDate);

    var r = optionFor(transfer, existing, rate);
    r.rate = rate;
    r.type = type;
    r.income = income;
    r.isaType = isaType;
    r.free = free;
    r.gain = gain;
    r.isaTaxable = isaTaxable;
    r.isaTax = isaTax;
    r.maturity = maturity;
    r.requested = requested;
    r.transfer = o.amount;
    r.transferAmount = o.amount;
    r.cappedByMaturity = cappedByMaturity;
    r.netAvailable = netAvailable;
    r.existing = existing;
    r.baseRecognized = Math.min(existing, BASE.baseLimit);
    r.existingExcess = Math.max(0, existing - BASE.baseLimit);
    r.unusedLimit = Math.max(0, r.totalLimit - r.recognized);
    r.deadline = deadline;
    r.deadlineText = deadline ? deadline.text : null;
    r.maturityParsed = maturityParsed;
    r.deadlineNextYear = !!(deadline && deadline.y > BASE.year);
    r.sim = buildSim(netAvailable, existing, rate);
    r.empty = !(maturity > 0);
    r.noTransfer = !(o.amount > 0);
    return r;
  }

  var api = {
    BASE: BASE,
    num: num,
    rateFor: rateFor,
    applyRate: applyRate,
    daysInMonth: daysInMonth,
    weekday: weekday,
    parseDate: parseDate,
    afterDays: afterDays,
    optionFor: optionFor,
    buildSim: buildSim,
    productionLimit: productionLimit,
    transferAdd2027: transferAdd2027,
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
  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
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
  function formatInput(el) {
    var d = digits(el.value);
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }
  function pctText(rate) {
    return Math.round(rate * 1000) / 10 + "%";
  }

  var MONEY_IDS = ["maturityAmount", "transferAmount", "existingPaid", "income", "gain"];

  function read() {
    var typeSel = $("incomeType");
    var isaSel = $("isaType");
    return {
      maturityAmount: Number(digits($("maturityAmount") ? $("maturityAmount").value : "")) || 0,
      transferAmount: Number(digits($("transferAmount") ? $("transferAmount").value : "")) || 0,
      existingPaid: Number(digits($("existingPaid") ? $("existingPaid").value : "")) || 0,
      type: typeSel && typeSel.value === "income" ? "income" : "salary",
      income: Number(digits($("income") ? $("income").value : "")) || 0,
      isaType: isaSel && isaSel.value === "seomin" ? "seomin" : "general",
      gain: Number(digits($("gain") ? $("gain").value : "")) || 0,
      maturityDate: $("maturityDate") ? $("maturityDate").value : ""
    };
  }

  /* 2027년 생산적금융 ISA 연간 납입한도 미니 계산 */
  function renderPf() {
    var out = $("pfOut");
    if (!out) return;
    var yearsEl = $("pfYears");
    var paidEl = $("pfPaid");
    var r = IsaTransferCalc.productionLimit(yearsEl ? yearsEl.value : "0", paidEl ? paidEl.value : "0");
    var head = (r.years === 0 ? "가입 첫해" : (r.years + 1) + "년차") + " · 누적 납입 " + wonText(r.cumulativePaid) + " → ";
    var body;
    if (r.empty) {
      body = "<strong>총납입한도 2억원을 다 채웠습니다.</strong> 더 넣을 수 없습니다.";
    } else {
      body = "올해 납입 가능 <strong>" + wonText(r.available) + "</strong> (총 2억원 중 " +
        wonText(r.remainingTotal) + " 남음 · 연간 한도 " + wonText(r.annualCap) +
        (r.years > r.countedYears ? " · 경과연수는 9년으로 계산" : "") + ")";
    }
    out.innerHTML = head + body;
  }

  function syncIncomeLabels() {
    var sel = $("incomeType");
    var isIncome = sel && sel.value === "income";
    var label = $("incomeLabel");
    var hint = $("incomeHint");
    if (label) label.textContent = isIncome ? "종합소득금액 (연)" : "총급여 (연)";
    if (hint) {
      hint.textContent = isIncome
        ? "사업·기타소득이 있다면 종합소득금액을 넣으세요. 4,500만원 이하면 16.5% 구간입니다. 비우면 13.2% 구간으로 계산합니다."
        : "회사에서 받은 총급여(비과세 제외)를 넣으세요. 5,500만원 이하면 16.5% 구간입니다. 비우면 13.2% 구간으로 계산합니다.";
    }
  }

  /* 공유용 진단 카드 */
  function publishShare(r) {
    if (typeof ShareCard === "undefined") return;
    if (!r || r.empty || r.noTransfer) {
      ShareCard.clear();
      return;
    }
    var rateLabel = pctText(r.rate);
    ShareCard.update({
      page: "isa-transfer",
      title: "ISA 만기 연금계좌 전환 세액공제 계산기",
      headline:
        "ISA " + wonText(r.transfer) + "을 연금계좌로 옮기면 추가 한도 " + wonText(r.addLimit) +
        " · 공제율 " + rateLabel,
      bigLabel: "ISA 전환으로 늘어나는 세액공제",
      big: wonText(r.extraDeduction),
      conditions: [
        "만기 수령 " + wonText(r.maturity) + " 중 " + wonText(r.transfer) + " 전환 · 올해 납입 " + wonText(r.existing),
        "기본 한도 900만원 + 추가 한도 " + wonText(r.addLimit) + " = " + wonText(r.totalLimit)
      ],
      metrics: [
        { label: "추가 공제 한도", value: wonText(r.addLimit) },
        { label: "추가 환급 세액", value: wonText(r.extraDeduction) },
        { label: "합산 세액공제", value: wonText(r.totalDeduction) }
      ],
      source: "moneynotelab.github.io/calc-isa-transfer.html"
    });
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    var r = IsaTransferCalc.calc(input);
    var rateLabel = pctText(r.rate);

    setText("rateBadge", rateLabel);

    /* 판정 */
    var mainEl = $("verdictMain");
    var sub = $("verdictSub");
    if (r.empty) {
      setText("verdictLabel", "ISA 만기 자금 전환 세액공제");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">만기 수령 금액을 입력하세요</span>';
      if (sub) sub.textContent = "ISA 계좌의 만기 해지 잔액(원금+운용수익)을 넣으면 추가 세액공제를 계산합니다.";
    } else if (r.noTransfer) {
      setText("verdictLabel", "ISA 만기 자금 전환 세액공제");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">0원</span> · 전환금액 없음';
      if (sub) sub.textContent = "연금계좌로 옮길 금액을 넣으면 추가 한도와 환급액이 계산됩니다.";
    } else {
      setText("verdictLabel", "ISA 전환으로 늘어나는 세액공제");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.extraDeduction) + "</span> 더 돌려받아요";
      if (sub) {
        sub.textContent =
          "기본 세액공제 " + wonText(r.baseDeduction) + " + 추가 " + wonText(r.extraDeduction) +
          " = 합산 " + wonText(r.totalDeduction) + " · 공제 대상 " + wonText(r.recognized) +
          " (한도 " + wonText(r.totalLimit) + ")";
      }
    }

    /* 지표 */
    setText("mAddLimit", r.empty ? "—" : wonText(r.addLimit));
    setText("mExtra", r.empty || r.noTransfer ? "—" : wonText(r.extraDeduction));
    setText("mTotal", r.empty || r.noTransfer ? "—" : wonText(r.totalDeduction));
    setText("mDeadline", r.deadline ? r.deadline.text : "—");

    /* 계산 내역 */
    setText("tMaturity", r.empty ? "—" : wonText(r.maturity));
    setText("tTransfer", r.empty ? "—" : wonText(r.transfer) + (r.cappedByMaturity ? " (만기 잔액 한도)" : ""));
    setText("tAddLimit", r.empty ? "—" : wonText(r.addLimit) + " (전환금액 × 10%, 최대 300만원)");
    setText("tBaseLimit", wonText(IsaTransferCalc.BASE.baseLimit));
    setText("tTotalLimit", r.empty ? "—" : wonText(r.totalLimit));
    setText("tExisting", wonText(r.existing));
    setText("tRecognized", r.empty ? "—" : wonText(r.recognized));
    setText("tRate", rateLabel + " (소득세 " + (r.rate === IsaTransferCalc.BASE.rateLow ? "15%" : "12%") + " + 지방소득세)");
    setText("tBaseDed", wonText(r.baseDeduction));
    setText("tExtraDed", r.empty || r.noTransfer ? "—" : wonText(r.extraDeduction));
    setText("tTotalDed", r.empty || r.noTransfer ? "—" : wonText(r.totalDeduction));
    setText("tIsaTax", r.gain > 0 ? wonText(r.isaTax) + " (운용수익 " + wonText(r.gain) + " 기준)" : "0원 (운용수익 미입력)");

    /* 전환 마감일 안내 */
    var deadlineOut = $("deadlineOut");
    var deadlineNote = $("deadlineNote");
    if (deadlineOut) {
      if (r.deadline && r.maturityParsed) {
        deadlineOut.textContent =
          "만기일 " + r.maturityParsed.text + " → 60일 마감 " + r.deadline.text;
      } else {
        deadlineOut.textContent = "만기일을 YYYY-MM-DD 형식으로 넣으면 60일 마감일과 요일을 계산합니다.";
      }
    }
    if (deadlineNote) {
      if (!r.deadline) {
        deadlineNote.textContent = "만기일을 넣으면 올해 공제를 받으려면 언제까지 입금해야 하는지도 함께 알려 드립니다.";
      } else if (r.deadlineNextYear) {
        deadlineNote.innerHTML =
          "<strong>60일 마감은 " + r.deadline.text + "이지만, 전환금액은 입금한 날이 속한 과세기간에만 공제됩니다.</strong> " +
          "2026년 연말정산에 반영하려면 12월 31일 (목)까지 입금해야 하고, 금융회사 처리 시각을 감안해 12월 26~30일에 옮기세요. " +
          "1월에 옮기면 2027년 연말정산으로 넘어가고, 2027년 1월 1일 이후 납입분부터는 300만원에서 직전 2개 과세기간에 적용받은 추가 한도 합계를 뺍니다.";
      } else {
        deadlineNote.innerHTML =
          "60일 마감 " + r.deadline.text + " 안에 입금하면 2026년 연말정산에 반영됩니다. " +
          "마감일이 12월 하순과 겹치면 금융회사 처리 시각이 늦어질 수 있어 12월 26~30일에 미리 옮기는 편이 안전합니다.";
      }
    }

    /* 동적 주의 문구 */
    var trapNote = $("trapNote");
    var trapText = $("trapNoteText");
    if (trapNote && trapText) {
      var bits = [];
      if (r.cappedByMaturity && !r.empty) {
        bits.push(
          "<strong>전환 예정 금액이 만기 수령액(" + wonText(r.netAvailable) + ")을 넘습니다.</strong> " +
          "ISA 만기일 기준 잔액까지만 전환금액으로 인정되므로 " + wonText(r.transfer) + "으로 계산했습니다."
        );
      }
      if (r.existingExcess > 0) {
        bits.push(
          "<strong>기존 올해 납입액이 기본 한도 900만원을 " + wonText(r.existingExcess) + " 넘습니다.</strong> " +
          "조문상 ISA 전환이 있으면 합산 한도(900만원 + 추가 한도)까지 인정되므로, 초과분 일부가 추가 한도 안에서 되살아납니다."
        );
      }
      if (bits.length) {
        trapNote.hidden = false;
        trapText.innerHTML = bits.join(" ");
      } else {
        trapNote.hidden = true;
        trapText.innerHTML = "";
      }
    }

    /* ISA 자체 세금 안내 */
    var isaTaxNote = $("isaTaxNote");
    var isaTaxText = $("isaTaxText");
    if (isaTaxNote && isaTaxText) {
      if (r.gain > 0) {
        isaTaxNote.hidden = false;
        if (r.isaTaxable > 0) {
          isaTaxText.innerHTML =
            "ISA 운용수익 " + wonText(r.gain) + " 가운데 비과세 한도 " + wonText(r.free) +
            "을 넘는 <strong>" + wonText(r.isaTaxable) + "</strong>에 9.9% 분리과세 → ISA 세금 <strong>" +
            wonText(r.isaTax) + "</strong>. 이 세금을 뺀 " + wonText(r.netAvailable) + "까지 연금계좌로 옮길 수 있습니다.";
        } else {
          isaTaxText.innerHTML =
            "ISA 운용수익 " + wonText(r.gain) + "은 비과세 한도 " + wonText(r.free) +
            " 안이라 ISA 세금이 0원입니다. 만기 수령액 전액을 연금계좌로 옮길 수 있습니다.";
        }
      } else {
        isaTaxNote.hidden = true;
        isaTaxText.innerHTML = "";
      }
    }

    /* 전환 금액별 시뮬레이션 표 */
    var simBody = $("simBody");
    if (simBody) {
      if (!r.sim.length) {
        simBody.innerHTML = '<tr><td colspan="5">만기 수령 금액을 입력하면 전환 금액별로 비교합니다.</td></tr>';
      } else {
        var rows = [];
        for (var i = 0; i < r.sim.length; i++) {
          var s = r.sim[i];
          rows.push(
            "<tr><th scope=\"row\">" + s.label + "<span class=\"plan-cell__meta\">" + wonText(s.amount) + "</span></th>" +
              "<td>" + wonText(s.addLimit) + "</td>" +
              "<td>" + wonText(s.totalLimit) + "</td>" +
              "<td>" + wonText(s.recognized) + "</td>" +
              "<td><strong>" + wonText(s.extraDeduction) + "</strong></td></tr>"
          );
        }
        simBody.innerHTML = rows.join("");
      }
    }
    setText(
      "simNote",
      "기존 올해 납입액 " + wonText(r.existing) + " · 공제율 " + rateLabel + " 기준. 전환금액의 10%(최대 300만원)가 기본 한도 900만원 위에 더해집니다."
    );

    /* 요약 */
    setText(
      "summaryText",
      r.empty
        ? "ISA 만기 수령 금액을 입력하면 계산됩니다."
        : "ISA 만기 " + wonText(r.maturity) + " 중 " + wonText(r.transfer) + " 전환 · 추가 한도 " + wonText(r.addLimit) +
            " · 추가 환급 " + wonText(r.extraDeduction) + " · 합산 세액공제 " + wonText(r.totalDeduction) +
            " (공제율 " + rateLabel + ")"
    );

    /* 연금저축·IRP 계산기로 전환금액 넘기기 */
    var toIrp = $("toIrp");
    if (toIrp) {
      if (r.transfer > 0) {
        toIrp.href =
          "calc-irp-tax.html?isa=" + r.transfer + "&income=" + r.income + "&type=" + r.type + "&from=isa";
        toIrp.textContent = "이 전환금액으로 연금저축·IRP 세액공제 합산해 보기 →";
      } else {
        toIrp.href = "calc-irp-tax.html";
        toIrp.textContent = "연금저축·IRP 세액공제 계산기로 가기 →";
      }
    }

    publishShare(r);
  }

  /* 연금저축·IRP 계산기에서 넘어온 값 (?paid=&income=&type=&from=irp) */
  function applyCarry() {
    try {
      if (typeof location === "undefined" || !location || !location.search) return null;
      var q = location.search;
      function val(key) {
        var m = new RegExp("[?&]" + key + "=([^&]*)").exec(q);
        return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
      }
      var hasPaid = /[?&]paid=([^&]*)/.test(q);
      var hasIncome = /[?&]income=([^&]*)/.test(q);
      if (!hasPaid && !hasIncome) return null;
      var paid = Number(digits(val("paid"))) || 0;
      var income = Number(digits(val("income"))) || 0;
      var type = val("type") === "income" ? "income" : "salary";
      if (hasPaid && $("existingPaid")) $("existingPaid").value = paid ? paid.toLocaleString("ko-KR") : "";
      if (hasIncome && $("income")) $("income").value = income ? income.toLocaleString("ko-KR") : "";
      if ($("incomeType") && (hasIncome || hasPaid)) $("incomeType").value = type;
      syncIncomeLabels();
      var note = $("carryNote");
      var text = $("carryNoteText");
      if (note) note.hidden = false;
      if (text) {
        text.textContent =
          "연금저축·IRP 세액공제 계산기에서 " +
          (hasPaid ? "올해 납입액 " + wonText(paid) : "") +
          (hasPaid && hasIncome ? ", " : "") +
          (hasIncome ? (type === "income" ? "종합소득금액 " : "총급여 ") + wonText(income) : "") +
          "을 가져왔습니다. 금액을 고쳐도 됩니다.";
      }
      return { paid: paid, income: income, type: type };
    } catch (e) {
      return null;
    }
  }

  function init() {
    var form = $("isaForm");
    if (!form) return;

    applyCarry();
    syncIncomeLabels();

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.tagName === "SELECT") {
        el.addEventListener("change", function () {
          if (this.id === "incomeType") syncIncomeLabels();
          render();
        });
      } else if (el.type === "text" || el.type === "number") {
        el.addEventListener("input", function () {
          if (MONEY_IDS.indexOf(this.id) >= 0) formatInput(this);
          render();
        });
        el.addEventListener("blur", function () {
          if (MONEY_IDS.indexOf(this.id) >= 0) formatInput(this);
          render();
        });
      }
    }

    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        form.reset();
        syncIncomeLabels();
        render();
      });
    }

    /* 2027년 생산적금융 ISA 연간 납입한도 미니 계산 (폼 밖) */
    var pfIds = ["pfYears", "pfPaid"];
    for (var j = 0; j < pfIds.length; j++) {
      var pfEl = $(pfIds[j]);
      if (!pfEl) continue;
      pfEl.addEventListener("input", function () {
        if (this.id === "pfPaid") formatInput(this);
        renderPf();
      });
      pfEl.addEventListener("blur", function () {
        if (this.id === "pfPaid") formatInput(this);
        renderPf();
      });
    }
    renderPf();

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
