/* ==========================================================================
   머니노트 랩 — 연금저축·IRP 세액공제 계산기 (2026년 기준)

   기준: 소득세법 제59조의3(연금계좌세액공제)
   - 납입 한도: 연금저축 600만원, 연금저축+IRP 합산 900만원
   - 공제율: 총급여 5,500만원 이하 또는 종합소득금액 4,500만원 이하 15%,
             그 외 12% (지방소득세 10% 포함 시 16.5% / 13.2%)
   - ISA 만기 후 60일 이내 이전: 이전금액의 10%와 300만원 중 적은 금액 한도 추가
   - 퇴직금 이연분, 계좌 간 이전금액, DC형 회사 부담금은 공제 대상 제외
   ========================================================================== */
var IrpCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    rateLow: 0.165, // 15% + 지방소득세 10%
    rateHigh: 0.132, // 12% + 지방소득세 10%
    salaryThreshold: 55000000, // 총급여 5,500만원
    incomeThreshold: 45000000, // 종합소득금액 4,500만원
    pensionLimit: 6000000,
    combinedLimit: 9000000,
    isaRate: 0.1,
    isaMax: 3000000
  };

  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function floorWon(n) {
    return Math.floor(n);
  }

  /* 공제율 결정 */
  function rateFor(type, income) {
    var amount = num(income);
    if (type === "income") {
      return amount > 0 && amount <= BASE.incomeThreshold
        ? BASE.rateLow
        : BASE.rateHigh;
    }
    return amount > 0 && amount <= BASE.salaryThreshold
      ? BASE.rateLow
      : BASE.rateHigh;
  }

  function calc(input) {
    input = input || {};
    var type = input.type === "income" ? "income" : "salary";
    var income = num(input.income);
    var pension = num(input.pension);
    var irp = num(input.irp);
    var isaTransfer = num(input.isaTransfer);
    var taxDue = input.taxDue === null || input.taxDue === undefined || input.taxDue === ""
      ? null
      : num(input.taxDue);

    var rate = rateFor(type, income);

    var isaExtra = Math.min(isaTransfer * BASE.isaRate, BASE.isaMax);
    var combinedLimit = BASE.combinedLimit + isaExtra;

    var pensionRecognized = Math.min(pension, BASE.pensionLimit);
    var pensionExcess = Math.max(0, pension - BASE.pensionLimit);
    var totalPaid = pension + irp;
    var recognized = Math.min(pensionRecognized + irp, combinedLimit);
    var overLimit = Math.max(0, pensionRecognized + irp - combinedLimit);

    var deduction = floorWon(recognized * rate);
    var effective = taxDue === null ? deduction : Math.min(deduction, taxDue);
    var lost = deduction - effective;

    var remainingLimit = Math.max(0, combinedLimit - recognized);
    var remainingPension = Math.max(0, BASE.pensionLimit - pensionRecognized);
    var nextDeduction = floorWon(remainingLimit * rate);

    var neededForTaxDue =
      taxDue !== null && taxDue > 0 ? Math.ceil(taxDue / rate) : null;

    return {
      type: type,
      income: income,
      rate: rate,
      pension: pension,
      irp: irp,
      isaTransfer: isaTransfer,
      isaExtra: isaExtra,
      pensionLimit: BASE.pensionLimit,
      combinedLimit: combinedLimit,
      pensionRecognized: pensionRecognized,
      pensionExcess: pensionExcess,
      totalPaid: totalPaid,
      recognized: recognized,
      overLimit: overLimit,
      deduction: deduction,
      taxDue: taxDue,
      effective: effective,
      lost: lost,
      remainingLimit: remainingLimit,
      remainingPension: remainingPension,
      nextDeduction: nextDeduction,
      neededForTaxDue: neededForTaxDue,
      usage: combinedLimit > 0 ? recognized / combinedLimit : 0,
      maxDeduction: floorWon(combinedLimit * rate)
    };
  }

  var api = { BASE: BASE, rateFor: rateFor, calc: calc };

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

  function currentType() {
    var sel = $("incomeType");
    return sel && sel.value === "income" ? "income" : "salary";
  }

  function read() {
    return {
      type: currentType(),
      income: Number(digits($("income") ? $("income").value : "")) || 0,
      pension: Number(digits($("pension") ? $("pension").value : "")) || 0,
      irp: Number(digits($("irp") ? $("irp").value : "")) || 0,
      isaTransfer: Number(digits($("isa") ? $("isa").value : "")) || 0,
      taxDue: $("taxDue") && $("taxDue").value ? Number(digits($("taxDue").value)) : null
    };
  }

  /* 카드 문구용 짧은 금액 표기 (5,000만원 · 1억 2,000만원) */
  function shortWon(n) {
    var v = Math.round(Number(n) || 0);
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000);
      var man = Math.round((v % 100000000) / 10000);
      return eok + "억" + (man ? " " + man.toLocaleString("ko-KR") + "만원" : "원");
    }
    if (v >= 10000) return Math.round(v / 10000).toLocaleString("ko-KR") + "만원";
    return money(v) + "원";
  }

  /* 공유용 진단 카드용 요약 */
  function publishShare(r) {
    if (typeof ShareCard === "undefined") return;
    if (!r || !(r.recognized > 0)) {
      ShareCard.clear();
      return;
    }
    var rateLabel = r.rate === IrpCalc.BASE.rateLow ? "16.5%" : "13.2%";
    ShareCard.update({
      page: "irp-tax",
      title: "연금저축·IRP 세액공제 계산기",
      headline:
        (r.type === "income" ? "종합소득금액 " : "총급여 ") +
        shortWon(r.income) +
        "이면 공제율 " +
        rateLabel +
        (r.remainingLimit > 0 ? " · 한도 " + shortWon(r.remainingLimit) + " 남음" : " · 한도 소진"),
      bigLabel: "올해 예상 세액공제",
      big: money(r.deduction) + "원",
      conditions: [
        "연금저축 " + shortWon(r.pension) + " · IRP " + shortWon(r.irp),
        "공제 대상 납입액 " + shortWon(r.recognized) + " · 적용 한도 " + shortWon(r.combinedLimit)
      ],
      metrics: [
        { label: "공제율", value: rateLabel },
        { label: "공제 대상 납입액", value: money(r.recognized) + "원" },
        { label: "남은 한도", value: money(r.remainingLimit) + "원" }
      ],
      source: "moneynotelab.github.io/calc-irp-tax.html"
    });
  }

  /* 소득 종류 선택에 따라 라벨·힌트를 바꾼다 */
  function syncIncomeTypeLabel() {
    var typeSel = $("incomeType");
    var isIncome = typeSel && typeSel.value === "income";
    var label = $("incomeLabel");
    var hint = $("incomeHint");
    if (label) label.textContent = isIncome ? "종합소득금액 (연)" : "총급여 (연)";
    if (hint)
      hint.textContent = isIncome
        ? "사업·기타소득이 있다면 종합소득금액을 넣으세요. 4,500만원 이하면 16.5% 구간입니다."
        : "회사에서 받은 총급여(비과세 제외)를 넣으세요. 5,500만원 이하면 16.5% 구간입니다. 비우면 13.2% 구간으로 계산합니다.";
  }

  /* ISA 만기 전환 계산기에서 넘어온 값 (?isa=&income=&type=&from=isa) */
  function carryFromUrl() {
    try {
      if (typeof location === "undefined" || !location || !location.search) return null;
      var q = location.search;
      function val(key) {
        var m = new RegExp("[?&]" + key + "=([^&]*)").exec(q);
        return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
      }
      var hasIsa = /[?&]isa=([^&]*)/.test(q);
      var hasIncome = /[?&]income=([^&]*)/.test(q);
      if (!hasIsa && !hasIncome) return null;
      return {
        isa: Number(digits(val("isa"))) || 0,
        income: Number(digits(val("income"))) || 0,
        type: val("type") === "income" ? "income" : "salary",
        hasIsa: hasIsa,
        hasIncome: hasIncome
      };
    } catch (e) {
      return null;
    }
  }

  function applyCarry() {
    var carry = carryFromUrl();
    if (!carry) return null;
    if (carry.hasIsa && $("isa")) {
      $("isa").value = carry.isa ? carry.isa.toLocaleString("ko-KR") : "";
      if ($("isa").closest) {
        var box = $("isa").closest("details");
        if (box) box.open = true;
      }
    }
    if (carry.hasIncome && $("income")) $("income").value = carry.income ? carry.income.toLocaleString("ko-KR") : "";
    if ($("incomeType")) $("incomeType").value = carry.type;
    syncIncomeTypeLabel();
    var note = $("carryNote");
    var text = $("carryNoteText");
    if (note) note.hidden = false;
    if (text) {
      text.textContent =
        "ISA 만기 전환 계산기에서 " +
        (carry.hasIsa ? "전환금액 " + money(carry.isa) + "원" : "") +
        (carry.hasIsa && carry.hasIncome ? ", " : "") +
        (carry.hasIncome ? (carry.type === "income" ? "종합소득금액 " : "총급여 ") + money(carry.income) + "원" : "") +
        "을 가져왔습니다. ‘더 정확하게 계산하기’ 안에 전환금액이 들어 있습니다.";
    }
    return carry;
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    var r = IrpCalc.calc(input);

    /* 공제율 표시 */
    var rateLabel = r.rate === IrpCalc.BASE.rateLow ? "16.5%" : "13.2%";
    var baseLabel = r.rate === IrpCalc.BASE.rateLow ? "15%" : "12%";
    setText("rateBadge", rateLabel);
    setText("tRate", rateLabel + " (소득세 " + baseLabel + " + 지방소득세)");

    /* 판정 문구 */
    setText(
      "verdictLabel",
      input.taxDue !== null && r.lost > 0 ? "공제 한도는 남아 있어요" : "올해 예상 세액공제"
    );
    var main = $("verdictMain");
    if (main) {
      var shown = input.taxDue !== null && r.lost > 0 ? r.effective : r.deduction;
      main.innerHTML =
        '<span class="verdict__amount">' + money(shown) + "원</span>" +
        (input.taxDue !== null && r.lost > 0 ? "" : " 돌려받아요");
    }
    var sub = $("verdictSub");
    if (sub) {
      if (input.taxDue !== null && r.lost > 0) {
        sub.textContent =
          "산출세액(" + money(r.taxDue) + "원)보다 공제액이 커서 " +
          money(r.lost) + "원은 쓰지 못합니다.";
      } else if (r.recognized === 0) {
        sub.textContent = "연금저축·IRP 납입액을 입력하면 예상 공제액이 계산됩니다.";
      } else if (r.remainingLimit > 0) {
        sub.textContent =
          "한도가 " + money(r.remainingLimit) + "원 남았습니다. 더 넣으면 " +
          money(r.nextDeduction) + "원을 더 돌려받아요.";
      } else {
        sub.textContent = "올해 공제 한도를 모두 채웠습니다.";
      }
    }

    /* 한도 사용률 */
    var pct = Math.round(Math.min(1, r.usage) * 100);
    var fill = $("usageBar");
    if (fill) fill.style.width = pct + "%";
    setText("usageText", pct + "% 사용 (" + money(r.recognized) + " / " + money(r.combinedLimit) + "원)");

    /* 지표 */
    setText("mRate", rateLabel);
    setText("mRecognized", money(r.recognized) + "원");
    setText("mRemaining", money(r.remainingLimit) + "원");
    var mNext = $("mNext");
    if (mNext) {
      mNext.textContent = "+" + money(r.nextDeduction) + "원";
      mNext.className =
        "metric__value " + (r.nextDeduction > 0 ? "metric__value--good" : "");
    }

    /* 산출세액 기반 안내 */
    var taxNote = $("taxNote");
    var taxNoteText = $("taxNoteText");
    if (taxNote && taxNoteText) {
      if (r.taxDue !== null && r.lost > 0) {
        taxNote.hidden = false;
        taxNoteText.innerHTML =
          "<strong>낼 세금보다 공제가 큽니다.</strong> 세액공제는 산출세액에서 빼 주는 방식이라, 남는 공제액은 다음 해로 넘어가지 않고 사라집니다. " +
          (r.neededForTaxDue
            ? "산출세액 " + money(r.taxDue) + "원을 모두 줄이려면 약 " +
              money(r.neededForTaxDue) + "원을 넣으면 됩니다."
            : "");
      } else {
        taxNote.hidden = true;
      }
    }

    /* 표 */
    setText("tPension", money(r.pension) + "원");
    setText("tPensionRecognized", money(r.pensionRecognized) + "원");
    setText("tIrp", money(r.irp) + "원");
    setText("tTotalPaid", money(r.totalPaid) + "원");
    setText("tLimit", money(r.combinedLimit) + "원" + (r.isaExtra > 0 ? " (ISA 추가 한도 포함)" : ""));
    setText("tRecognized", money(r.recognized) + "원");
    setText("tDeduction", money(r.deduction) + "원");

    var excessNote = $("excessNote");
    var excessNoteText = $("excessNoteText");
    if (excessNote && excessNoteText) {
      if (r.pensionExcess > 0 && r.overLimit === 0) {
        excessNote.hidden = false;
        excessNoteText.innerHTML =
          "<strong>연금저축 600만원 초과분 " + money(r.pensionExcess) +
          "원</strong>은 연금저축만으로는 공제되지 않습니다. IRP에 넣으면 합산 900만원 한도 안에서 공제받을 수 있어요.";
      } else if (r.overLimit > 0) {
        excessNote.hidden = false;
        excessNoteText.innerHTML =
          "<strong>한도를 " + money(r.overLimit) +
          "원 넘었습니다.</strong> 넘는 금액은 올해 공제되지 않고, 다음 해 한도로 넘어가지도 않습니다.";
      } else {
        excessNote.hidden = true;
      }
    }

    /* 사용자 눈높이 요약 */
    var summary = $("summaryText");
    if (summary) {
      summary.textContent =
        (r.type === "income" ? "종합소득금액 " : "총급여 ") +
        money(r.income) + "원 기준 · 공제율 " + rateLabel +
        " · 공제 대상 " + money(r.recognized) + "원";
    }

    /* ISA 만기 전환 계산기로 공제 대상 납입액·소득 넘기기 */
    var toIsa = $("toIsa");
    if (toIsa) {
      toIsa.href =
        "calc-isa-transfer.html?paid=" + r.recognized + "&income=" + r.income +
        "&type=" + r.type + "&from=irp";
    }

    publishShare(r);
  }

  function init() {
    var form = $("calcForm");
    if (!form) return;

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.tagName === "SELECT") {
        el.addEventListener("change", render);
      } else if (el.type === "text" || el.type === "number") {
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

    var typeSel = $("incomeType");
    if (typeSel) {
      typeSel.addEventListener("change", function () {
        syncIncomeTypeLabel();
        render();
      });
    }

    var reset = $("resetBtn");
    if (reset) {
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        form.reset();
        syncIncomeTypeLabel();
        render();
      });
    }

    applyCarry();
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
