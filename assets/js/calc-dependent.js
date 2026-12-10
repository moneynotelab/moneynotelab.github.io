/* ==========================================================================
   머니노트 랩 — 건강보험 피부양자 자격·탈락 위험 셀프 체크 (2026년 기준)

   근거
   - 국민건강보험법 시행규칙 제2조, 별표 1(부양요건), 별표 1의2(소득·재산요건)
   - 국민건강보험법 시행령 제41조(소득월액 — 소득 6종, 공적연금 전액, 반영시기),
     제42조(재산), 제41조의2(소득 조정)
   - 국민건강보험법 시행규칙 제44조 제1항(소득 산정 — 이자·배당 1,000만원 이하 합산 제외)

   기준값 (2026년 12월)
   - 소득 합계 연 2,000만원 이하
   - 사업소득: 사업자등록이 있으면 0원, 없으면 연 500만원 이하
   - 재산세 과세표준 5억 4,000만원 이하 /
     5억 4,000만원 초과 9억원 이하이면 연 소득 1,000만원 이하 / 9억원 초과는 불가
   - 형제·자매는 재산세 과세표준 1억 8,000만원 이하
   - 기혼자는 부부 모두 소득요건 충족

   탈락 시 지역가입자 보험료는 calc-health.js 의 HealthCalc.localPremium 을 그대로 쓴다
   (요율·재산 60등급표·하한을 두 곳에서 따로 관리하지 않기 위해).
   ========================================================================== */
var DependentCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    incomeLimit: 20000000,          // 연간 합산소득 기준
    businessLimit: 5000000,         // 사업자등록이 없을 때 사업소득 허용액
    financeCut: 10000000,           // 이자·배당 합계가 이 금액 이하면 합산 제외
    propertyGeneral: 540000000,     // 5억 4,000만원
    propertyUpper: 900000000,       // 9억원
    propertyUpperIncome: 10000000,  // 5.4억 초과 구간의 소득 상한
    propertySibling: 180000000,     // 형제·자매 1억 8,000만원
    pensionGrowth: 0.021            // 공적연금 물가연동 인상률 가정(2026년 2.1%)
  };

  var RELATIONS = {
    spouse: "배우자",
    parent: "부모(직계존속)",
    child: "자녀(직계비속)",
    sibling: "형제·자매"
  };

  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /* QuickJS·구형 브라우저에서도 같은 결과가 나오도록 Intl 없이 쉼표를 붙인다 */
  function comma(n) {
    var s = String(Math.round(n));
    var neg = s.charAt(0) === "-";
    if (neg) s = s.slice(1);
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + s;
  }

  function won(n) {
    return comma(n) + "원";
  }

  function normalize(raw) {
    raw = raw || {};
    var relation = raw.relation;
    if (!RELATIONS[relation]) relation = "spouse";
    var n = {
      relation: relation,
      liveApart: !!raw.liveApart,
      married: !!raw.married,
      bizRegistered: !!raw.bizRegistered,
      rental: !!raw.rental,
      pension: num(raw.pension),
      salary: num(raw.salary),
      business: num(raw.business),
      finance: num(raw.finance),
      other: num(raw.other),
      propertyTaxBase: num(raw.propertyTaxBase),
      spouseIncome: num(raw.spouseIncome)
    };
    n.financeIncluded = n.finance > BASE.financeCut ? n.finance : 0;
    n.total =
      n.pension + n.salary + n.business + n.financeIncluded + n.other;
    n.propertyLimit =
      relation === "sibling" ? BASE.propertySibling : BASE.propertyGeneral;
    return n;
  }

  function businessRule(n) {
    if (n.business <= 0) {
      return { state: "none", detail: "사업소득이 없습니다." };
    }
    if (n.rental) {
      return {
        state: "fail",
        detail:
          "주택임대소득은 사업자등록이 없어도 500만원 예외를 받지 못합니다. " +
          "사업자등록 없이 주택임대소득이 연 " + won(n.business) + " 있습니다."
      };
    }
    if (n.bizRegistered) {
      return {
        state: "fail",
        detail:
          "사업자등록이 있으면 사업소득이 1원이라도 발생할 때 사업소득 요건을 채우지 못합니다(현재 " +
          won(n.business) + ")."
      };
    }
    if (n.business <= BASE.businessLimit) {
      return {
        state: "ok",
        detail:
          "사업자등록이 없고 사업소득 " + won(n.business) +
          " — 연 500만원 이하라 사업소득이 없는 것으로 봅니다."
      };
    }
    return {
      state: "fail",
      detail:
        "사업자등록이 없어도 사업소득이 연 500만원을 넘으면 탈락합니다(현재 " +
        won(n.business) + ")."
    };
  }

  function propertyRule(n) {
    var base = n.propertyTaxBase;
    if (n.relation === "sibling") {
      if (base <= BASE.propertySibling) {
        return {
          state: "pass",
          detail:
            "과세표준 " + won(base) + " — 형제·자매 기준 1억 8,000만원 이하입니다."
        };
      }
      return {
        state: "fail",
        detail:
          "과세표준 " + won(base) +
          " — 형제·자매는 1억 8,000만원 이하여야 합니다."
      };
    }
    if (base <= BASE.propertyGeneral) {
      return {
        state: "pass",
        detail: "과세표준 " + won(base) + " — 5억 4,000만원 이하입니다."
      };
    }
    if (base <= BASE.propertyUpper) {
      if (n.total <= BASE.propertyUpperIncome) {
        return {
          state: "pass",
          detail:
            "과세표준 " + won(base) +
            " — 5억 4,000만원 초과 구간이라 소득 1,000만원 이하 조건이 붙고, 현재 소득 " +
            won(n.total) + "으로 충족합니다."
        };
      }
      return {
        state: "fail",
        detail:
          "과세표준 " + won(base) +
          " — 5억 4,000만원을 넘으면 소득이 1,000만원 이하여야 하는데 현재 " +
          won(n.total) + "입니다."
      };
    }
    return {
      state: "fail",
      detail:
        "과세표준 " + won(base) + " — 9억원을 넘으면 피부양자 재산요건을 채울 수 없습니다."
    };
  }

  function coupleRule(n) {
    if (!n.married) {
      return {
        state: "skip",
        detail: "기혼자가 아니면 해당하지 않습니다. 배우자가 있으면 체크해 주세요."
      };
    }
    if (n.spouseIncome <= BASE.incomeLimit) {
      return {
        state: "pass",
        detail:
          "배우자 소득 " + won(n.spouseIncome) +
          " — 부부 모두 2,000만원 이하입니다(배우자 사업소득은 별도 확인)."
      };
    }
    return {
      state: "fail",
      detail:
        "배우자 소득 " + won(n.spouseIncome) +
        " — 배우자가 기준을 넘으면 본인도 함께 자격을 잃습니다."
    };
  }

  function supportRule(n) {
    if (n.relation === "spouse") {
      return {
        state: "pass",
        detail: "배우자는 동거 여부와 관계없이 부양요건을 충족합니다(별표 1 제1호)."
      };
    }
    if (n.relation === "parent") {
      if (!n.liveApart) {
        return {
          state: "pass",
          detail: "부모와 동거하면 부양요건을 충족합니다(별표 1 제2호)."
        };
      }
      return {
        state: "check",
        detail:
          "따로 산다면 부모와 동거하는 형제자매가 없거나, 있어도 보수·소득이 없어야 합니다(별표 1 제2호)."
      };
    }
    if (n.relation === "child") {
      if (!n.liveApart) {
        return {
          state: "pass",
          detail: "자녀와 동거하면 부양요건을 충족합니다(별표 1 제3호)."
        };
      }
      return {
        state: "check",
        detail:
          "따로 산다면 자녀가 미혼(이혼·사별 포함)이어야 합니다(별표 1 제3호)."
      };
    }
    return {
      state: "check",
      detail:
        "형제·자매는 미혼이면서 30세 미만·65세 이상·등록 장애인·국가유공 상이자 중 하나에 해당해야 합니다(별표 1 제10호)."
    };
  }

  /* 공적연금만 매년 2.1% 오른다고 보고, 기준을 넘는 해를 센다 */
  function yearsToLimit(n) {
    if (n.pension <= 0) return null;
    var other = n.total - n.pension;
    var p = n.pension;
    for (var y = 1; y <= 30; y++) {
      p = p * (1 + BASE.pensionGrowth);
      if (other + p > BASE.incomeLimit) return y;
    }
    return null;
  }

  /* 탈락했을 때의 지역가입자 월 보험료(약식) — calc-health.js 가 있으면 그 계산을 쓴다 */
  function estimateLocal(n) {
    if (typeof HealthCalc === "undefined" || !HealthCalc.localPremium) return null;
    try {
      var r = HealthCalc.localPremium({
        pension: n.pension,
        salary: n.salary,
        business: n.business + n.other,
        finance: n.finance,
        propertyTaxBase: n.propertyTaxBase
      });
      return {
        health: r.health,
        ltc: r.ltc,
        total: r.total,
        points: r.points,
        incomePremium: r.incomePremium,
        propertyPremium: r.propertyPremium
      };
    } catch (e) {
      return null;
    }
  }

  function assess(raw) {
    var n = normalize(raw);
    var checks = [];
    var warns = [];
    var primary = null;

    /* 1. 소득 합계 */
    var incomePass = n.total <= BASE.incomeLimit;
    checks.push({
      key: "income",
      state: incomePass ? "pass" : "fail",
      label: "소득 합계",
      detail: incomePass
        ? "연 " + won(n.total) + " — 기준 2,000만원보다 " + won(BASE.incomeLimit - n.total) + " 적습니다."
        : "연 " + won(n.total) + " — 기준 2,000만원을 " + won(n.total - BASE.incomeLimit) + " 넘습니다."
    });
    if (!incomePass) primary = primary || { key: "income", amount: n.total - BASE.incomeLimit };

    /* 2. 사업소득 */
    var biz = businessRule(n);
    checks.push({
      key: "business",
      state: biz.state === "fail" ? "fail" : "pass",
      label: "사업소득",
      detail: biz.detail
    });
    if (biz.state === "fail") {
      primary = primary || { key: "business", amount: n.business };
    }

    /* 3. 재산 */
    var prop = propertyRule(n);
    checks.push({
      key: "property",
      state: prop.state === "fail" ? "fail" : "pass",
      label: "재산 과세표준",
      detail: prop.detail
    });
    if (prop.state === "fail") {
      primary = primary || { key: "property", amount: n.propertyTaxBase };
    }

    /* 4. 부부 소득요건 */
    var couple = coupleRule(n);
    checks.push({
      key: "couple",
      state: couple.state === "fail" ? "fail" : couple.state === "pass" ? "pass" : "skip",
      label: "부부 소득요건",
      detail: couple.detail
    });
    if (couple.state === "fail") {
      primary = primary || { key: "couple", amount: n.spouseIncome };
    }

    /* 5. 부양요건 */
    var support = supportRule(n);
    checks.push({
      key: "support",
      state: support.state,
      label: "부양요건(관계·동거)",
      detail: support.detail
    });

    var fails = 0;
    for (var i = 0; i < checks.length; i++) {
      if (checks[i].state === "fail") fails += 1;
    }

    /* 기준에 붙어 있는 경우 — 통과해도 다음 달에 뒤집힐 수 있다 */
    if (incomePass && n.total > 18000000) {
      warns.push(
        "2,000만원까지 " + won(BASE.incomeLimit - n.total) + " 남았습니다. 공적연금이 오르면 넘을 수 있습니다."
      );
    }
    if (n.finance > 9000000 && n.finance <= BASE.financeCut) {
      warns.push(
        "이자·배당이 " + won(n.finance) + "입니다. 1,000만원을 넘으면 전액이 소득에 합산됩니다."
      );
    }
    if (prop.state === "pass" && n.relation !== "sibling") {
      if (n.propertyTaxBase > BASE.propertyGeneral) {
        warns.push("재산세 과세표준이 5억 4,000만원을 넘은 구간이라 소득 1,000만원 상한이 붙습니다.");
      } else if (n.propertyTaxBase > BASE.propertyGeneral - 20000000) {
        warns.push(
          "재산 과세표준이 5억 4,000만원까지 " + won(BASE.propertyGeneral - n.propertyTaxBase) + " 남았습니다."
        );
      }
    }
    if (biz.state === "ok" && n.business > 0) {
      warns.push("사업소득 500만원 이하 예외를 적용 중입니다. 이 금액이 늘면 바로 탈락합니다.");
    }
    if (support.state === "check") {
      warns.push("부양요건(관계·동거)을 공단 기준으로 한 번 더 확인해야 합니다.");
    }
    var years = yearsToLimit(n);
    if (incomePass && years !== null && years <= 10) {
      warns.push(
        "공적연금이 매년 2.1% 오르면 " + years + "년 뒤 2,000만원을 넘습니다(다른 소득이 그대로일 때)."
      );
    }

    var verdict = fails > 0 ? "risk" : warns.length ? "check" : "ok";

    return {
      input: n,
      checks: checks,
      warns: warns,
      failCount: fails,
      primary: primary,
      verdict: verdict,
      slackIncome: BASE.incomeLimit - n.total,
      slackProperty: n.propertyLimit - n.propertyTaxBase,
      yearsToLimit: years,
      local: estimateLocal(n)
    };
  }

  function headline(result) {
    if (!result) return "";
    var p = result.primary;
    if (result.verdict === "risk" && p) {
      if (p.key === "income") return "합산소득이 연 2,000만원을 넘습니다";
      if (p.key === "business") return "사업소득 요건을 채우지 못합니다";
      if (p.key === "property") return "재산 과세표준이 재산 기준을 넘습니다";
      if (p.key === "couple") return "배우자 소득이 기준을 넘어 부부 모두 탈락합니다";
    }
    if (result.verdict === "check") return "지금은 요건 충족, 다만 여유가 없습니다";
    return "피부양자 요건을 모두 충족합니다";
  }

  var api = {
    BASE: BASE,
    RELATIONS: RELATIONS,
    normalize: normalize,
    businessRule: businessRule,
    propertyRule: propertyRule,
    coupleRule: coupleRule,
    supportRule: supportRule,
    yearsToLimit: yearsToLimit,
    assess: assess,
    headline: headline,
    estimateLocal: estimateLocal,
    comma: comma,
    won: won,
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

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function digits(value) {
    return String(value || "").replace(/[^0-9]/g, "");
  }

  function formatInput(el) {
    var d = digits(el.value);
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }

  function readRadios() {
    var order = ["relSpouse", "relParent", "relChild", "relSibling"];
    var keys = ["spouse", "parent", "child", "sibling"];
    for (var i = 0; i < order.length; i++) {
      var el = $(order[i]);
      if (el && el.checked) return keys[i];
    }
    return "spouse";
  }

  function checked(id) {
    var el = $(id);
    return !!(el && el.checked);
  }

  function valueOf(id) {
    var el = $(id);
    return el ? Number(digits(el.value)) || 0 : 0;
  }

  function read() {
    return {
      relation: readRadios(),
      liveApart: checked("liveApart"),
      married: checked("married"),
      bizRegistered: checked("bizRegistered"),
      rental: checked("rental"),
      pension: valueOf("pension"),
      salary: valueOf("salary"),
      business: valueOf("business"),
      finance: valueOf("finance"),
      other: valueOf("other"),
      propertyTaxBase: valueOf("property"),
      spouseIncome: valueOf("spouseIncome")
    };
  }

  function hasAny(input) {
    return !!(
      input.pension ||
      input.salary ||
      input.business ||
      input.finance ||
      input.other ||
      input.propertyTaxBase ||
      (input.married && input.spouseIncome)
    );
  }

  function renderEmpty() {
    setText("verdictLabel", "입력 대기");
    var main = $("verdictMain");
    if (main) {
      main.innerHTML =
        "소득이나 재산을 입력하면<br>피부양자 요건과 탈락 위험을 판정합니다.";
    }
    setText("verdictSub", "비워 둔 항목은 0원으로 봅니다. 재산은 재산세 과세표준을 넣으세요.");
    var list = $("reqList");
    if (list) list.innerHTML = "";
    ["metricsBox", "tableBox", "nextAction"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
    if (typeof ShareCard !== "undefined") ShareCard.clear();
  }

  function badge(state) {
    if (state === "fail") return "미충족";
    if (state === "check") return "확인";
    if (state === "skip") return "－";
    return "충족";
  }

  function renderChecks(checks) {
    var list = $("reqList");
    if (!list) return;
    var html = "";
    for (var i = 0; i < checks.length; i++) {
      var c = checks[i];
      html +=
        '<li class="req-item req-item--' + c.state + '">' +
        '<span class="req-item__badge">' + badge(c.state) + "</span>" +
        '<span class="req-item__body"><strong>' + c.label + "</strong> " + c.detail + "</span>" +
        "</li>";
    }
    list.innerHTML = html;
  }

  function verdictBrief(input, r) {
    var p = r.primary;
    if (r.verdict === "risk" && p) {
      if (p.key === "income") {
        return { amount: DependentCalc.won(r.input.total), note: "기준을 " + DependentCalc.won(p.amount) + " 넘었습니다." };
      }
      if (p.key === "business") {
        return { amount: DependentCalc.won(r.input.business), note: "사업소득이 0원이어야 합니다." };
      }
      if (p.key === "property") {
        return { amount: DependentCalc.won(r.input.propertyTaxBase), note: "재산세 과세표준 기준을 넘었습니다." };
      }
      return { amount: DependentCalc.won(r.input.spouseIncome), note: "배우자 소득이 기준을 넘었습니다." };
    }
    if (r.verdict === "check") {
      return {
        amount: DependentCalc.won(r.slackIncome),
        note: "2,000만원까지 남은 소득입니다."
      };
    }
    return {
      amount: DependentCalc.won(r.slackIncome),
      note: "2,000만원까지 남은 소득입니다."
    };
  }

  function publishShare(input, r) {
    if (typeof ShareCard === "undefined") return;
    var brief = verdictBrief(input, r);
    var bigLabel = r.verdict === "risk" ? "탈락 시 지역보험료(월)" : "2,000만원까지 남은 소득";
    var big = r.verdict === "risk" && r.local ? DependentCalc.won(r.local.total) : brief.amount;
    var metrics = [
      { label: "합산소득", value: DependentCalc.won(r.input.total) },
      { label: "재산세 과세표준", value: DependentCalc.won(r.input.propertyTaxBase) },
      {
        label: "탈락 시 지역보험료(월)",
        value: r.local ? DependentCalc.won(r.local.total) : "-"
      }
    ];
    ShareCard.update({
      page: "dependent",
      title: "건강보험 피부양자 자격 셀프 체크",
      headline: DependentCalc.headline(r),
      bigLabel: bigLabel,
      big: big,
      conditions: [
        "관계: " + DependentCalc.RELATIONS[r.input.relation] + (r.input.liveApart ? " · 따로 거주" : ""),
        "소득 합계 연 " + DependentCalc.won(r.input.total),
        "재산세 과세표준 " + DependentCalc.won(r.input.propertyTaxBase)
      ],
      metrics: metrics,
      source: "moneynotelab.github.io/calc-dependent.html"
    });
  }

  function renderNext(input, r) {
    var box = $("nextAction");
    var title = $("nextTitle");
    var text = $("nextText");
    var link = $("nextLink");
    if (!box) return;
    box.hidden = false;

    var localText = r.local
      ? "지역가입자로 바뀌면 소득·재산 기준으로 월 약 " + DependentCalc.won(r.local.total) + "(건강보험료 " +
        DependentCalc.won(r.local.health) + " + 장기요양 " + DependentCalc.won(r.local.ltc) + ")이 됩니다."
      : "";

    if (r.verdict === "risk") {
      if (title) title.textContent = "다음에 할 일 — 탈락하면 지역가입자입니다";
      if (text) {
        text.textContent =
          "공단이 요건 미충족을 확인한 날의 다음 날 자격을 잃고, 그때부터 지역가입자 보험료가 부과됩니다. " +
          localText +
          " 소득이 실제보다 높게 잡혔다면 공단에 소득 조정을 신청하고, 조정 신청일부터 90일 안에 피부양자 취득을 신고하세요.";
      }
      if (link) link.textContent = "지역가입자 보험료 계산기로 비교하기";
    } else if (r.verdict === "check") {
      if (title) title.textContent = "다음에 할 일 — 넘어가면 얼마인지 미리 보기";
      if (text) {
        text.textContent =
          "지금은 기준 안이지만 여유가 크지 않습니다. " + localText +
          " 다음 11월에 소득·재산 자료가 바뀌기 전에 지역보험료를 미리 계산해 두면 대비할 수 있습니다.";
      }
      if (link) link.textContent = "지역가입자 보험료 계산하기";
    } else {
      if (title) title.textContent = "다음에 할 일 — 매년 11월에 다시 확인";
      if (text) {
        text.textContent =
          "지금은 세 요건을 모두 채웠습니다. 다만 소득·재산 자료는 매년 11월분부터 새 값으로 바뀌고, " +
          "공적연금은 1월분부터 전년도 지급액으로 다시 봅니다. " + localText;
      }
      if (link) link.textContent = "탈락 시 지역보험료 계산하기";
    }
    if (link) link.setAttribute("href", "calc-health-insurance.html");
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    if (!hasAny(input)) {
      renderEmpty();
      return;
    }

    var r = DependentCalc.assess(input);
    var brief = verdictBrief(input, r);

    ["metricsBox", "tableBox"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = false;
    });
    var list = $("reqList");
    if (list) list.hidden = false;

    setText(
      "verdictLabel",
      r.verdict === "risk" ? "탈락 위험" : r.verdict === "check" ? "확인 필요" : "유지 가능"
    );
    var main = $("verdictMain");
    if (main) {
      main.innerHTML =
        DependentCalc.headline(r) +
        '<br><span class="verdict__amount">' + brief.amount + "</span>";
    }
    var subText;
    if (r.verdict === "risk") {
      subText =
        "요건을 채우지 못하면 공단이 확인한 날의 다음 날 자격을 잃고 지역가입자 보험료가 부과됩니다.";
      if (r.local) {
        subText += " 지금 조건이면 월 약 " + DependentCalc.won(r.local.total) + "입니다.";
      }
    } else if (r.verdict === "check") {
      subText = r.warns[0] || "";
    } else {
      subText =
        "소득·사업소득·재산·부양요건을 모두 채웠습니다. 다만 매년 11월에 자료가 바뀌니 그때 다시 확인하세요.";
    }
    setText("verdictSub", subText);

    renderChecks(r.checks);

    setText("mIncome", DependentCalc.won(r.input.total));
    setText(
      "mSlack",
      r.slackIncome >= 0
        ? DependentCalc.won(r.slackIncome)
        : "초과 " + DependentCalc.won(-r.slackIncome)
    );
    setText(
      "mProperty",
      r.slackProperty >= 0
        ? DependentCalc.won(r.slackProperty)
        : "초과 " + DependentCalc.won(-r.slackProperty)
    );
    setText(
      "mLocal",
      r.local ? DependentCalc.won(r.local.total) : "-"
    );

    setText("tPension", DependentCalc.won(r.input.pension));
    setText("tSalary", DependentCalc.won(r.input.salary));
    setText("tBusiness", DependentCalc.won(r.input.business));
    setText(
      "tFinance",
      r.input.financeIncluded
        ? DependentCalc.won(r.input.financeIncluded) + " (전액 합산)"
        : DependentCalc.won(0) + (r.input.finance ? " (1,000만원 이하 제외)" : "")
    );
    setText("tOther", DependentCalc.won(r.input.other));
    setText("tTotal", DependentCalc.won(r.input.total));
    setText(
      "tBizRule",
      r.checks[1].state === "fail" ? "미충족" : "충족"
    );
    setText("tProperty", DependentCalc.won(r.input.propertyTaxBase));
    setText(
      "tPropertyLimit",
      r.input.relation === "sibling" ? "1억 8,000만원" : "5억 4,000만원 / 9억원"
    );
    setText("tPropertyRule", r.checks[2].state === "fail" ? "미충족" : "충족");
    setText(
      "tSpouse",
      r.input.married ? DependentCalc.won(r.input.spouseIncome) : "－"
    );
    setText("tLocalHealth", r.local ? DependentCalc.won(r.local.health) : "-");
    setText("tLocalLtc", r.local ? DependentCalc.won(r.local.ltc) : "-");
    setText("tLocalTotal", r.local ? DependentCalc.won(r.local.total) : "-");

    renderNext(input, r);
    publishShare(input, r);
  }

  function init() {
    var form = $("dependentForm");
    if (!form) return;

    var inputs = form.querySelectorAll("input");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.type === "radio" || el.type === "checkbox") {
        el.addEventListener("change", render);
      } else {
        el.addEventListener("input", function () {
          formatInput(this);
          render();
        });
        el.addEventListener("blur", function () {
          formatInput(this);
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
