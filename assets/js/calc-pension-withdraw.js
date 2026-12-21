/* ==========================================================================
   머니노트 랩 — 퇴직연금(IRP·연금저축) 연금수령한도·세금·사적연금 1,500만원 계산기 (2026년 기준)

   이 계산기가 답하는 질문
   - 올해 내 연금계좌에서 얼마까지 꺼내야 연금수령한도를 넘지 않는가
   - 한도 안에서 받으면 세금(연금소득세)이 얼마이고, 넘기면 얼마가 더 나가는가
   - 사적연금 연 1,500만원을 넘으면 16.5% 분리과세와 종합과세 중 어디가 유리한가
   - IRP에 옮긴 퇴직금(이연퇴직소득)을 연금으로 받으면 퇴직소득세가 얼마나 줄어드는가

   근거 (1차 출처, 확인일 2026-12-21)
   - 소득세법 시행령 제40조의2 제3항·제4항: 연금수령 요건(55세 이후 개시 신청, 가입 5년 경과,
     연금수령한도 이내). 연금수령한도 = 연금계좌의 평가액 ÷ (11 − 연금수령연차) × 120/100.
     연금수령연차는 최초로 연금수령할 수 있는 날이 속하는 과세기간이 1년차(기산연차)이고,
     11년 이상이면 계산식을 적용하지 않는다. 2013.3.1. 전 가입 계좌는 6년차 기산.
     제5항: 한도를 초과해 인출한 금액은 연금외수령으로 본다.
   - 소득세법 시행령 제40조의3: 인출 순서(과세제외금액 → 이연퇴직소득 → 세액공제분·운용수익),
     한도를 넘으면 연금수령분이 먼저 인출되고 그 다음 연금외수령분이 인출된 것으로 본다(제3항).
   - 소득세법 제129조 제1항 제5호의2: 연금소득세율 70세 미만 5%·70~80세 미만 4%·80세 이상 3%,
     종신계약 3%(2026.1.1. 이후 연금수령분부터, 종전 4%). 지방소득세 10% 포함 5.5%·4.4%·3.3%.
   - 소득세법 제129조 제1항 제5호의3: 이연퇴직소득의 연금수령 원천징수세율 =
     연금외수령 세율의 70%(실제 수령연차 10년 이하)·60%(10년 초과 20년 이하)·50%(20년 초과,
     2026.1.1. 이후 연금수령분부터).
   - 소득세법 제14조 제3항 제9호, 제20조의3, 제47조의2, 제64조의4: 사적연금 연금소득
     (이연퇴직소득·부득이한 사유 인출 제외) 합계가 연 1,500만원 이하면 나이별 세율로 선택적 분리과세,
     넘으면 종합과세 원칙이며 종합소득세 신고 때 15%(지방세 포함 16.5%) 분리과세 선택 가능.
     연금소득공제 최대 900만원.
   - 소득세법 제21조 제1항 제21호, 제129조 제1항 제6호 나목, 제14조 제3항 제8호 나목:
     세액공제 받은 납입액·운용수익의 연금외수령은 기타소득 15%(지방세 포함 16.5%) 분리과세.
   - 소득세법 시행령 제202조의2 제2항: 이연퇴직소득의 연금외수령은 퇴직소득세 100%(감면 없음).

   계산 가정 (화면에도 같은 내용을 적는다)
   - 입력한 '올해 인출' 금액은 세액공제를 받은 납입액과 운용수익(과세 대상)이다.
     세액공제를 받지 않은 납입 원금(과세제외금액)은 세금도 1,500만원 합산도 없다.
   - 이연퇴직소득이 섞여 있으면 인출 순서(이연퇴직소득 먼저)대로 한도 안에 들어가는 금액을 나눠 계산한다.
   - 1,500만원을 넘으면 이 계좌의 한도 내 금액에도 16.5% 분리과세를 적용해 합계 세금을 보여 주고,
     참고로 '다른 종합소득이 없고 본인 기본공제 150만원만 반영한' 종합과세 세액을 비교한다.
   - 모든 세액은 원 단위 미만을 버린다.
   ========================================================================== */
var PensionWithdrawCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    limitBase: 11,              // 11 − 연금수령연차
    limitPct: 120,              // × 120/100
    limitMaxYear: 10,           // 10년차까지 한도 적용(11년차 이상 미적용)
    minAge: 55,                 // 연금수령 개시 나이
    minJoinYears: 5,            // 가입 후 5년
    splitLimit: 15000000,       // 사적연금 분리과세 한도 연 1,500만원
    splitRate: 0.165,           // 15% + 지방소득세 10%
    otherIncomeRate: 0.165,     // 연금외수령 기타소득세 16.5%
    rateUnder70: 0.055,         // 5% + 지방소득세 10%
    rate70to79: 0.044,          // 4% + 지방세
    rate80plus: 0.033,          // 3% + 지방세
    lifetimeRate: 0.033,        // 종신계약 3% + 지방세 (2026.1.1. 이후)
    localTaxPct: 10,
    basicDeduction: 1500000,    // 본인 기본공제 1인당 150만원(소득세법 제50조)
    pensionDeductionCap: 9000000
  };

  function num(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, ""));
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  /* 1000분의 단위 정수로 세액을 낸다(원 미만 버림) */
  function applyRate(amount, rate) {
    var per1000 = Math.round(rate * 1000);
    return Math.floor((num(amount) * per1000) / 1000);
  }

  /* 연금수령한도. 11년차 이상이면 null(한도 없음) */
  function limitFor(value, year) {
    var v = num(value);
    var y = Math.max(1, Math.min(11, Math.round(num(year)) || 1));
    if (y > BASE.limitMaxYear) return null;
    return Math.floor((v * BASE.limitPct) / (100 * (BASE.limitBase - y)));
  }

  /* 평가액 대비 한도 비율(%) — 표 표시용 */
  function limitPctText(year) {
    var n = Math.max(1, Math.min(11, Math.round(num(year)) || 1));
    if (n > BASE.limitMaxYear) return null;
    return Math.round((BASE.limitPct / (BASE.limitBase - n)) * 100) / 100;
  }

  /* 나이·종신계약에 따른 연금소득세율(지방소득세 포함) */
  function ageRate(age, lifetime) {
    var a = num(age);
    var r;
    if (a < 70) r = BASE.rateUnder70;
    else if (a < 80) r = BASE.rate70to79;
    else r = BASE.rate80plus;
    if (lifetime) r = Math.min(r, BASE.lifetimeRate);
    return r;
  }

  /* 소득세법 제47조의2 — 연금소득공제 (최대 900만원) */
  function pensionDeduction(total) {
    var t = num(total);
    if (t <= 3500000) return t;
    if (t <= 7000000) return 3500000 + Math.floor(((t - 3500000) * 40) / 100);
    if (t <= 14000000) return 4900000 + Math.floor(((t - 7000000) * 20) / 100);
    var d = 6300000 + Math.floor(((t - 14000000) * 10) / 100);
    return Math.min(d, BASE.pensionDeductionCap);
  }

  /* 소득세법 제55조 기본세율 — calc-retirement.js(RetireCalc.bracketFor)가 없을 때의 예비 구현 */
  var FALLBACK_BRACKETS = [
    { limit: 14000000, pct: 6, progressive: 0 },
    { limit: 50000000, pct: 15, progressive: 1260000 },
    { limit: 88000000, pct: 24, progressive: 5760000 },
    { limit: 150000000, pct: 35, progressive: 15440000 },
    { limit: 300000000, pct: 38, progressive: 19940000 },
    { limit: 500000000, pct: 40, progressive: 25940000 },
    { limit: 1000000000, pct: 42, progressive: 35940000 },
    { limit: null, pct: 45, progressive: 65940000 }
  ];
  function ownBracket(taxBase) {
    for (var i = 0; i < FALLBACK_BRACKETS.length; i++) {
      var b = FALLBACK_BRACKETS[i];
      if (b.limit === null || taxBase <= b.limit) {
        return { pct: b.pct, tax: Math.max(0, Math.floor((taxBase * b.pct) / 100) - b.progressive) };
      }
    }
    return { pct: 0, tax: 0 };
  }

  /* 종합과세 참고 세액 — 다른 종합소득 없이 본인 기본공제 150만원만 반영 */
  function comprehensive(eligible) {
    var e = num(eligible);
    var ded = pensionDeduction(e);
    var income = Math.max(0, e - ded);
    var taxBase = Math.max(0, income - BASE.basicDeduction);
    var bracket;
    if (taxBase <= 0) {
      bracket = { pct: 0, tax: 0 };
    } else if (typeof RetireCalc !== "undefined" && RetireCalc.bracketFor) {
      bracket = RetireCalc.bracketFor(taxBase);
    } else {
      bracket = ownBracket(taxBase);
    }
    var incomeTax = bracket.tax;
    var localTax = Math.floor((incomeTax * BASE.localTaxPct) / 100);
    return {
      deduction: ded,
      incomeAmount: income,
      taxBase: taxBase,
      pct: bracket.pct,
      incomeTax: incomeTax,
      localTax: localTax,
      total: incomeTax + localTax
    };
  }

  /* 연금 실제 수령연차(1~10 / 11~20 / 21+) → 원천징수 비율 70/60/50 */
  function retireRatio(actualYear) {
    var y = Math.round(num(actualYear)) || 1;
    if (y <= 10) return 70;
    if (y <= 20) return 60;
    return 50;
  }

  function calc(input) {
    input = input || {};
    var value = num(input.accountValue);
    var year = Math.max(1, Math.min(11, Math.round(num(input.limitYear)) || 1));
    var withdraw = num(input.withdrawAmount);
    var age = num(input.age);
    var lifetime = !!input.lifetime;
    var other = num(input.otherPension);
    var deferred = num(input.deferredWithdraw);
    var deferredTax = num(input.deferredTax);
    var actualYear = Math.round(num(input.actualYear)) || 1;

    var limit = limitFor(value, year);
    var hasLimit = limit !== null;
    var total = withdraw + deferred;
    var withinTotal = hasLimit ? Math.min(total, limit) : total;
    var overTotal = total - withinTotal;

    /* 인출 순서: 이연퇴직소득 → 세액공제분·운용수익 (그 앞의 과세제외금액은 입력 대상이 아님) */
    var deferredWithin = Math.min(deferred, withinTotal);
    var taxableWithin = Math.min(withdraw, withinTotal - deferredWithin);
    var deferredOver = deferred - deferredWithin;
    var taxableOver = withdraw - taxableWithin;

    var rate = ageRate(age, lifetime);
    var eligible = taxableWithin + other;              // 연 1,500만원 판정 대상 (연금수령한 과세 대상 사적연금)
    var splitExceeded = eligible > BASE.splitLimit;

    /* 1,500만원을 넘으면 한도 내 금액도 나이별 세율이 아니라 16.5% 분리과세(또는 종합과세) 대상 */
    var withinRate = splitExceeded ? BASE.splitRate : rate;
    var withinTax = applyRate(taxableWithin, withinRate);
    var otherTax = applyRate(other, withinRate);
    var overTax = applyRate(taxableOver, BASE.otherIncomeRate);

    var ratio = retireRatio(actualYear);
    var deferredTaxWithinBase = deferred > 0 ? Math.floor((deferredTax * deferredWithin) / deferred) : 0;
    var deferredTaxOverBase = deferredTax - deferredTaxWithinBase;
    var deferredTaxWithin = Math.floor((deferredTaxWithinBase * ratio) / 100);
    var deferredTaxOver = deferredTaxOverBase;
    var deferredSaved = deferredTaxWithinBase - deferredTaxWithin;

    var separateTax = applyRate(eligible, BASE.splitRate);
    var comp = comprehensive(eligible);
    var better = null;
    if (eligible > 0) better = comp.total < separateTax ? "종합과세" : "분리과세";

    var totalTax = withinTax + overTax + deferredTaxWithin + deferredTaxOver;
    var net = total - totalTax;

    return {
      value: value,
      year: year,
      withdraw: withdraw,
      age: age,
      lifetime: lifetime,
      other: other,
      deferred: deferred,
      deferredTax: deferredTax,
      actualYear: actualYear,
      limit: limit,
      hasLimit: hasLimit,
      total: total,
      withinTotal: withinTotal,
      overTotal: overTotal,
      deferredWithin: deferredWithin,
      taxableWithin: taxableWithin,
      deferredOver: deferredOver,
      taxableOver: taxableOver,
      rate: rate,
      eligible: eligible,
      splitExceeded: splitExceeded,
      withinRate: withinRate,
      withinTax: withinTax,
      otherTax: otherTax,
      overTax: overTax,
      ratio: ratio,
      deferredTaxWithinBase: deferredTaxWithinBase,
      deferredTaxOverBase: deferredTaxOverBase,
      deferredTaxWithin: deferredTaxWithin,
      deferredTaxOver: deferredTaxOver,
      deferredSaved: deferredSaved,
      separateTax: separateTax,
      comp: comp,
      better: better,
      totalTax: totalTax,
      net: net,
      empty: !(value > 0),
      noWithdraw: !(total > 0),
      ageUnder55: age > 0 && age < BASE.minAge
    };
  }

  var api = {
    BASE: BASE,
    num: num,
    applyRate: applyRate,
    limitFor: limitFor,
    limitPctText: limitPctText,
    ageRate: ageRate,
    pensionDeduction: pensionDeduction,
    comprehensive: comprehensive,
    retireRatio: retireRatio,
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
  function ageRateText(age, lifetime) {
    var a = Number(age) || 0;
    if (lifetime && a < 80) return "종신계약 3.3%";
    if (a < 70) return "70세 미만 5.5%";
    if (a < 80) return "70~79세 4.4%";
    return "80세 이상 3.3%";
  }

  var MONEY_IDS = ["accountValue", "withdrawAmount", "otherPension", "deferredWithdraw", "deferredTax"];

  function read() {
    var yearSel = $("limitYear");
    var actualSel = $("actualYear");
    var life = $("lifetime");
    return {
      accountValue: Number(digits($("accountValue") ? $("accountValue").value : "")) || 0,
      limitYear: Number(digits(yearSel ? yearSel.value : "")) || 1,
      withdrawAmount: Number(digits($("withdrawAmount") ? $("withdrawAmount").value : "")) || 0,
      age: Number(digits($("age") ? $("age").value : "")) || 0,
      lifetime: !!(life && life.checked),
      otherPension: Number(digits($("otherPension") ? $("otherPension").value : "")) || 0,
      deferredWithdraw: Number(digits($("deferredWithdraw") ? $("deferredWithdraw").value : "")) || 0,
      deferredTax: Number(digits($("deferredTax") ? $("deferredTax").value : "")) || 0,
      actualYear: Number(digits(actualSel ? actualSel.value : "")) || 1
    };
  }

  /* 공유용 진단 카드 */
  function publishShare(r) {
    if (typeof ShareCard === "undefined") return;
    if (!r || r.empty || r.noWithdraw) {
      ShareCard.clear();
      return;
    }
    var limitLabel = r.hasLimit ? wonText(r.limit) : "한도 없음(11년차 이상)";
    var rateLabel = r.splitExceeded ? "16.5% 분리과세 기준" : pctText(r.rate);
    var conditionSplit = r.splitExceeded
      ? "사적연금 " + wonText(r.eligible) + " > 1,500만원 → 16.5% 또는 종합과세"
      : "사적연금 " + wonText(r.eligible) + " ≤ 1,500만원 → " + pctText(r.rate) + " 분리과세";
    ShareCard.update({
      page: "pension-withdraw",
      title: "연금 수령 한도·세금 계산기",
      headline:
        "평가액 " + wonText(r.value) + " · " + r.year + "년차 한도 " + limitLabel +
        " / 올해 인출 " + wonText(r.total),
      bigLabel: r.overTotal > 0 ? "한도 초과 (연금외수령)" : "올해 세금 (" + rateLabel + ")",
      big: r.overTotal > 0 ? wonText(r.overTotal) : wonText(r.totalTax),
      conditions: [
        "평가액 " + wonText(r.value) + " · 연금수령연차 " + r.year + "년차 · " + (r.age || "?") + "세" + (r.lifetime ? " · 종신계약" : ""),
        r.hasLimit
          ? "한도 " + wonText(r.limit) + " 중 " + wonText(r.withinTotal) + " 연금수령 · 초과 " + wonText(r.overTotal)
          : "11년차 이상 한도 없음 · 인출 " + wonText(r.total),
        conditionSplit
      ],
      metrics: [
        { label: "연금수령한도", value: r.hasLimit ? wonText(r.limit) : "한도 없음" },
        { label: "한도 초과", value: wonText(r.overTotal) },
        { label: "합계 세금 (이 계좌)", value: wonText(r.totalTax) }
      ],
      source: "moneynotelab.github.io/calc-pension-withdraw.html"
    });
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var r = PensionWithdrawCalc.calc(read());
    var limitLabel = r.hasLimit ? wonText(r.limit) : "한도 없음";

    setText("rateBadge", r.splitExceeded ? "16.5%" : pctText(r.rate));

    /* 판정 */
    var mainEl = $("verdictMain");
    var sub = $("verdictSub");
    if (r.empty) {
      setText("verdictLabel", "연금 수령 한도·세금");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">평가액을 입력하세요</span>';
      if (sub) sub.textContent = "연초(또는 연금수령 개시 신청일) 연금계좌 평가액을 넣으면 그해 연금수령한도와 세금을 계산합니다.";
    } else if (r.noWithdraw) {
      setText("verdictLabel", "그해 연금수령한도");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">' + limitLabel + "</span>" + (r.hasLimit ? " 까지" : "");
      if (sub) sub.textContent = "올해 인출 예정 금액을 넣으면 한도 초과 여부와 연금소득세를 계산합니다.";
    } else if (r.overTotal > 0) {
      setText("verdictLabel", "연금수령한도 초과 — 연금외수령");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.overTotal) + "</span> 한도 초과";
      if (sub) {
        sub.textContent =
          "한도 " + limitLabel + " · 연금수령 인정 " + wonText(r.withinTotal) + " · 한도 초과 " + wonText(r.overTotal) +
          " (기타소득세 16.5% " + wonText(r.overTax) + ") · 합계 세금 " + wonText(r.totalTax) + " (실수령 " + wonText(r.net) + ")";
      }
    } else if (r.splitExceeded) {
      setText("verdictLabel", "사적연금 1,500만원 초과 — 세금");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.totalTax) + "</span> (16.5% 기준)";
      if (sub) {
        sub.textContent =
          "사적연금 " + wonText(r.eligible) + " > 1,500만원 → 16.5% 분리과세 " + wonText(r.separateTax) +
          " · 종합과세(다른 소득 없음 가정) " + wonText(r.comp.total) + " → " + r.better + "가 유리";
      }
    } else {
      setText("verdictLabel", "올해 연금소득세 (한도 내)");
      if (mainEl) mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.totalTax) + "</span>";
      if (sub) {
        sub.textContent =
          "한도 " + limitLabel + " 중 " + wonText(r.withinTotal) + " 인출 · 세율 " + pctText(r.rate) +
          " · 사적연금 " + wonText(r.eligible) + " ≤ 1,500만원 분리과세 · 실수령 " + wonText(r.net);
      }
    }

    /* 지표 */
    setText("mLimit", r.empty ? "—" : (r.hasLimit ? wonText(r.limit) : "한도 없음 (11년차 이상)"));
    setText("mOver", r.empty ? "—" : wonText(r.overTotal));
    setText(
      "mSplit",
      r.empty || r.noWithdraw
        ? "—"
        : (r.splitExceeded
            ? "1,500만원 초과 (" + wonText(r.eligible - PensionWithdrawCalc.BASE.splitLimit) + " 초과)"
            : "1,500만원 이하 · 여유 " + wonText(PensionWithdrawCalc.BASE.splitLimit - r.eligible))
    );
    setText("mTax", r.empty || r.noWithdraw ? "—" : wonText(r.totalTax));

    /* 계산 내역 */
    setText("tValue", r.empty ? "—" : wonText(r.value));
    setText("tYear", r.year + "년차" + (r.hasLimit ? "" : " (한도 미적용)"));
    setText("tLimit", r.empty ? "—" : (r.hasLimit ? wonText(r.limit) + " (평가액 ÷ (11 − " + r.year + ") × 120%)" : "한도 없음 (11년차 이상)"));
    setText("tTotal", r.empty ? "—" : wonText(r.total) + (r.deferred > 0 ? " (과세 대상 " + wonText(r.withdraw) + " + 이연퇴직소득 " + wonText(r.deferred) + ")" : ""));
    setText("tWithin", r.empty ? "—" : wonText(r.withinTotal));
    setText("tOver", r.empty ? "—" : wonText(r.overTotal));
    setText("tRate", ageRateText(r.age, r.lifetime) + (r.splitExceeded ? " → 16.5% 분리과세 기준" : ""));
    setText("tWithinTax", r.empty || r.noWithdraw ? "—" : wonText(r.withinTax) + (r.splitExceeded ? " (16.5% 기준)" : ""));
    setText("tOverTax", r.empty || r.noWithdraw ? "—" : wonText(r.overTax) + (r.overTax > 0 ? " (한도 초과 " + wonText(r.taxableOver) + " × 16.5%)" : ""));
    setText(
      "tDeferred",
      r.empty || r.deferred <= 0
        ? "0원 (이연퇴직소득 없음)"
        : wonText(r.deferredTaxWithin + r.deferredTaxOver) + " (감면 후 " + wonText(r.deferredTaxWithin) + " · 감면 " + wonText(r.deferredSaved) + " · 연금외수령 " + wonText(r.deferredTaxOver) + ")"
    );
    setText("tTotalTax", r.empty || r.noWithdraw ? "—" : wonText(r.totalTax));
    setText("tNet", r.empty || r.noWithdraw ? "—" : wonText(r.net));

    /* 1,500만원 분리과세 판정 */
    setText("tEligible", r.empty || r.noWithdraw ? "—" : wonText(r.eligible) + " (이 계좌 연금수령 " + wonText(r.taxableWithin) + " + 다른 계좌 " + wonText(r.other) + ")");
    setText(
      "tSplitJudge",
      r.empty || r.noWithdraw
        ? "—"
        : (r.splitExceeded
            ? "1,500만원 초과 — 종합과세 또는 16.5% 분리과세 선택"
            : "1,500만원 이하 — " + pctText(r.rate) + " 분리과세로 종결 (여유 " + wonText(PensionWithdrawCalc.BASE.splitLimit - r.eligible) + ")")
    );
    setText(
      "tSeparate",
      r.empty || r.noWithdraw
        ? "—"
        : (r.splitExceeded ? wonText(r.separateTax) + " (1,500만원 초과 → 연금소득 전체 16.5%)" : "해당 없음 (1,500만원 이하)")
    );
    setText(
      "tComp",
      r.empty || r.noWithdraw ? "—" : (r.splitExceeded
        ? wonText(r.comp.total) + " (연금소득공제 " + wonText(r.comp.deduction) + " · 과세표준 " + wonText(r.comp.taxBase) + " · 소득세 " + wonText(r.comp.incomeTax) + " + 지방 " + wonText(r.comp.localTax) + ")"
        : "—")
    );
    setText(
      "tBetter",
      r.empty || r.noWithdraw
        ? "—"
        : (r.splitExceeded
            ? r.better + "가 유리 (다른 종합소득·공제 없음 가정)"
            : "분리과세 " + pctText(r.rate) + "로 종결")
    );

    /* 1,500만원 안내 문단 */
    var splitOut = $("splitOut");
    if (splitOut) {
      if (r.empty || r.noWithdraw) {
        splitOut.textContent = "올해 연금으로 받을 과세 대상 금액을 넣으면 사적연금 1,500만원 기준과 세금을 계산합니다.";
      } else if (r.splitExceeded) {
        splitOut.innerHTML =
          "올해 연금수령한 과세 대상 사적연금이 <strong>" + wonText(r.eligible) + "</strong>으로 연 1,500만원을 넘습니다. " +
          "1원이라도 넘으면 그해 연금소득 <strong>전체</strong>가 분리과세 대상에서 빠져 종합과세 대상이 되고, 다음 해 5월 신고 때 " +
          "<strong>16.5% 분리과세</strong>를 고를 수 있습니다. 16.5% 분리과세 " + wonText(r.separateTax) +
          " · 종합과세(다른 종합소득 없음 가정) " + wonText(r.comp.total) + " → <strong>" + r.better + "가 유리</strong>합니다.";
      } else {
        splitOut.innerHTML =
          "올해 연금수령한 과세 대상 사적연금은 <strong>" + wonText(r.eligible) + "</strong>으로 연 1,500만원 이하입니다. " +
          "나이별 연금소득세율 <strong>" + pctText(r.rate) + "</strong>로 원천징수되고 종결됩니다. 1,500만원까지 <strong>" +
          wonText(PensionWithdrawCalc.BASE.splitLimit - r.eligible) + "</strong> 여유가 있습니다.";
      }
    }

    /* 동적 주의 문구 */
    var trapNote = $("trapNote");
    var trapText = $("trapNoteText");
    if (trapNote && trapText) {
      var bits = [];
      if (!r.empty && r.overTotal > 0) {
        bits.push(
          "<strong>연금수령한도 " + limitLabel + "을 " + wonText(r.overTotal) + " 넘었습니다.</strong> " +
          "초과분은 연금외수령으로 보아, 세액공제 받은 납입액·운용수익이면 기타소득세 16.5%(분리과세), " +
          "이연퇴직소득이면 퇴직소득세 100%(감면 없음)가 붙습니다. 한도 안 금액이 먼저 연금수령으로 인정됩니다."
        );
      }
      if (!r.empty && r.splitExceeded) {
        bits.push(
          "<strong>사적연금 1,500만원 초과.</strong> 초과분만이 아니라 그해 연금소득 전체가 대상입니다. " +
          "다른 소득·공제에 따라 종합과세가 유리할 수 있으니 5월 종합소득세 신고 때 두 방식을 비교하세요."
        );
      }
      if (r.ageUnder55) {
        bits.push(
          "<strong>만 55세 미만.</strong> 연금수령 요건(55세 이후 연금수령 개시 신청)을 충족하지 못하면 연금외수령으로 과세됩니다. " +
          "위 세율은 55세 이후 정상 연금수령을 가정한 참고값입니다."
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

    /* 연차별 한도 시뮬레이션 표 */
    var simBody = $("simBody");
    if (simBody) {
      if (r.empty) {
        simBody.innerHTML = '<tr><td colspan="3">평가액을 입력하면 연차별 연금수령한도를 보여 줍니다.</td></tr>';
      } else {
        var rows = [];
        for (var y = 1; y <= 10; y++) {
          var lim = PensionWithdrawCalc.limitFor(r.value, y);
          var pct = PensionWithdrawCalc.limitPctText(y);
          var label = y + "년차" + (y === r.year ? " (올해)" : "");
          rows.push(
            "<tr><th scope=\"row\">" + (y === r.year ? "<strong>" + label + "</strong>" : label) + "</th>" +
              "<td>" + pct + "%</td><td>" + wonText(lim) + "</td></tr>"
          );
        }
        rows.push(
          "<tr><th scope=\"row\">" + (r.year >= 11 ? "<strong>11년차 이상 (올해)</strong>" : "11년차 이상") + "</th>" +
            "<td>한도 미적용</td><td>제한 없음</td></tr>"
        );
        simBody.innerHTML = rows.join("");
      }
    }
    setText(
      "simNote",
      r.empty
        ? "평가액을 입력하면 연차별 한도를 계산합니다."
        : "현재 평가액 " + wonText(r.value) + " 기준. 연차가 오를수록 한도 비율이 커지고, 11년차 이상은 계산식을 적용하지 않습니다."
    );

    /* 요약 */
    setText(
      "summaryText",
      r.empty
        ? "연금계좌 평가액을 입력하면 계산됩니다."
        : "평가액 " + wonText(r.value) + " · " + r.year + "년차 · 한도 " + limitLabel + " · 인출 " + wonText(r.total) +
            " (한도 초과 " + wonText(r.overTotal) + ") · 세금 " + wonText(r.totalTax) + " · 사적연금 " + wonText(r.eligible) +
            (r.splitExceeded ? " (1,500만원 초과)" : " (1,500만원 이하)")
    );

    /* 이어받기·연관 링크 */
    var toRetire = $("toRetire");
    if (toRetire) toRetire.href = "calc-retirement-tax.html";

    publishShare(r);
  }

  /* 퇴직소득세 계산기에서 넘어온 값 (?value=&rTax=&from=retire) */
  function applyCarry() {
    try {
      if (typeof location === "undefined" || !location || !location.search) return null;
      var q = location.search;
      function val(key) {
        var m = new RegExp("[?&]" + key + "=([^&]*)").exec(q);
        return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
      }
      var hasValue = /[?&]value=([^&]*)/.test(q);
      var hasTax = /[?&]rTax=([^&]*)/.test(q);
      if (!hasValue && !hasTax) return null;
      var value = Number(digits(val("value"))) || 0;
      var rTax = Number(digits(val("rTax"))) || 0;
      if (hasValue && $("accountValue")) $("accountValue").value = value ? value.toLocaleString("ko-KR") : "";
      if (hasTax && $("deferredTax")) $("deferredTax").value = rTax ? rTax.toLocaleString("ko-KR") : "";
      var note = $("carryNote");
      var text = $("carryNoteText");
      if (note) note.hidden = false;
      if (text) {
        text.textContent =
          "퇴직소득세 계산기에서 " +
          (hasValue ? "퇴직급여(평가액) " + wonText(value) : "") +
          (hasValue && hasTax ? ", " : "") +
          (hasTax ? "퇴직소득세 " + wonText(rTax) : "") +
          "을 가져왔습니다. IRP에 퇴직금을 옮겼다면 '이연퇴직소득 올해 인출액'에 인출액을 넣어 보세요.";
      }
      return { value: value, rTax: rTax };
    } catch (e) {
      return null;
    }
  }

  function fillToLimit() {
    var input = read();
    var limit = PensionWithdrawCalc.limitFor(input.accountValue, input.limitYear);
    if (limit === null) return false;
    var target = Math.max(0, limit - input.deferredWithdraw);
    var el = $("withdrawAmount");
    if (!el) return false;
    el.value = target ? target.toLocaleString("ko-KR") : "0";
    render();
    return true;
  }

  function init() {
    var form = $("pwForm");
    if (!form) return;

    applyCarry();

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.tagName === "SELECT") {
        el.addEventListener("change", render);
      } else if (el.type === "checkbox") {
        el.addEventListener("change", render);
      } else if (el.type === "text" || el.type === "number") {
        el.addEventListener("input", function () {
          if (MONEY_IDS.indexOf(this.id) >= 0) formatInput(this);
          else if (this.id === "age") this.value = digits(this.value);
          render();
        });
        el.addEventListener("blur", function () {
          if (MONEY_IDS.indexOf(this.id) >= 0) formatInput(this);
          else if (this.id === "age") this.value = digits(this.value);
          render();
        });
      }
    }

    var fill = $("fillLimit");
    if (fill) {
      fill.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        fillToLimit();
      });
    }

    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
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
