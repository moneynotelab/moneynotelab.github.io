/* ==========================================================================
   머니노트 랩 — 국민연금 조기·연기 수령 손익분기 계산기 (2026년 기준)

   기준 법령·자료
   - 국민연금법 제61조(노령연금 수급권자), 제62조(지급의 연기),
     제63조(급여의 산정), 제63조의2(소득활동에 따른 노령연금액),
     부칙(법률 제8541호) 제8조(출생연도별 지급개시연령)
   - 국민연금공단 「노령연금」 안내(조기 지급률 70/76/82/88/94%,
     연기 1년당 7.2%·월 0.6%, 부분연기 50~90%)
   - 보건복지부 「2026년도 국민연금 재평가율 및 연금액 조정」 고시
     (2026년 A값 3,193,511원, 부양가족연금 배우자 연 306,630원·자녀·부모 연 204,360원)

   계산 가정
   - 입력한 '정상 수령 월액'은 부양가족연금을 포함한 금액으로 본다.
     부양가족연금은 조기 감액·연기 가산의 대상이 아니므로(제63조제2항·제62조제2항)
     먼저 빼고 비율을 곱한 뒤 다시 더한다.
   - 누적 수령액은 단순 합계이며, 물가연동·세금·건강보험료·기회비용은 반영하지 않는다.
   ========================================================================== */
var PensionCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    earlyReductionPerYear: 0.06, // 1년당 6% (1개월 0.5%)
    lateIncreasePerYear: 0.072, // 1년당 7.2% (1개월 0.6%)
    maxShift: 5, // 최대 5년
    aValue: 3193511, // 2026년 A값
    incomeActivityMargin: 2000000, // A값 + 200만원 (2026.6.17 이후 수급자)
    familySpouseYear: 306630,
    familyChildYear: 204360,
    familySpouseMonth: 25550,
    familyChildMonth: 17030,
    lifeMin: 65,
    lifeMax: 100
  };

  function int(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9-]/g, ""));
    return isFinite(n) ? Math.round(n) : 0;
  }

  function won(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, ""));
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  /* 출생연도별 노령연금 지급개시연령 (부칙 제8조) */
  function normalAgeFor(birthYear) {
    var y = int(birthYear);
    if (!y) return 65;
    if (y <= 1952) return 60;
    if (y <= 1956) return 61;
    if (y <= 1960) return 62;
    if (y <= 1964) return 63;
    if (y <= 1968) return 64;
    return 65;
  }

  /* offset: -5(5년 앞당김) ~ 0(정상) ~ +5(5년 늦춤) */
  function rateFor(offset) {
    var p = int(offset);
    if (p < 0) return 1 - BASE.earlyReductionPerYear * Math.abs(p);
    if (p > 0) return 1 + BASE.lateIncreasePerYear * p;
    return 1;
  }

  function labelFor(offset) {
    var p = int(offset);
    if (p < 0) return Math.abs(p) + "년 앞당겨 받기";
    if (p > 0) return p + "년 늦춰 받기";
    return "정상 수령";
  }

  /* 나이를 '76세 8개월' 형태로 (개월 단위 반올림) */
  function ageText(age) {
    if (age === null || !isFinite(age)) return "—";
    var months = Math.round(age * 12);
    return Math.floor(months / 12) + "세 " + (months % 12) + "개월";
  }

  function option(offset, normalAge, main, family, baseMonthly, lifeAge) {
    var startAge = normalAge + int(offset);
    var rate = rateFor(offset);
    var monthly = Math.round(main * rate) + family;
    var diff = monthly - baseMonthly;
    var breakEven = diff === 0 || baseMonthly === 0
      ? null
      : (monthly * startAge - baseMonthly * normalAge) / (monthly - baseMonthly);
    var years = Math.max(0, lifeAge - startAge);
    return {
      offset: int(offset),
      label: labelFor(offset),
      startAge: startAge,
      rate: rate,
      monthly: monthly,
      diff: diff,
      breakEvenAge: breakEven,
      breakEvenText: ageText(breakEven),
      yearsAtLife: years,
      cumulative: monthly * 12 * years
    };
  }

  function calc(input) {
    input = input || {};
    var birthYear = int(input.birthYear);
    var normalAge = normalAgeFor(birthYear);
    var baseMonthly = won(input.monthly);
    var family = Math.min(won(input.family), baseMonthly);
    var main = Math.max(0, baseMonthly - family);
    var lifeAge = int(input.lifeAge) || 85;
    if (lifeAge < BASE.lifeMin) lifeAge = BASE.lifeMin;
    if (lifeAge > BASE.lifeMax) lifeAge = BASE.lifeMax;
    var plan = int(input.plan);
    if (plan < -BASE.maxShift) plan = -BASE.maxShift;
    if (plan > BASE.maxShift) plan = BASE.maxShift;

    var options = [];
    var best = null;
    for (var p = -BASE.maxShift; p <= BASE.maxShift; p++) {
      var o = option(p, normalAge, main, family, baseMonthly, lifeAge);
      options.push(o);
      if (baseMonthly > 0 && o.startAge < lifeAge) {
        if (!best || o.cumulative > best.cumulative) best = o;
      }
    }

    var selected = options[plan + BASE.maxShift] || options[BASE.maxShift];
    var normal = options[BASE.maxShift];

    return {
      birthYear: birthYear,
      normalAge: normalAge,
      earlyAge: normalAge - BASE.maxShift,
      monthly: baseMonthly,
      family: family,
      main: main,
      lifeAge: lifeAge,
      plan: plan,
      selected: selected,
      normal: normal,
      options: options,
      best: baseMonthly > 0 ? best : null,
      bestGain: best ? best.cumulative - normal.cumulative : 0,
      cumulativeGap: selected.cumulative - normal.cumulative
    };
  }

  var api = {
    BASE: BASE,
    normalAgeFor: normalAgeFor,
    rateFor: rateFor,
    ageText: ageText,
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
  function signedWon(n) {
    if (!n) return "0원";
    return (n > 0 ? "+" : "−") + money(Math.abs(n)) + "원";
  }
  function shortMoney(n) {
    if (n >= 100000000) return (n / 100000000).toFixed(1) + "억";
    if (n >= 10000) return Math.round(n / 10000) + "만";
    return String(n);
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
    var planEl = $("plan");
    return {
      birthYear: $("birthYear") ? $("birthYear").value : "",
      monthly: Number(digits($("monthly") ? $("monthly").value : "")) || 0,
      family: Number(digits($("family") ? $("family").value : "")) || 0,
      plan: planEl ? Number(planEl.value) : 0,
      lifeAge: Number(digits($("lifeAge") ? $("lifeAge").value : "")) || 85
    };
  }

  /* 누적 수령액 꺾은선(조기 5년·정상·연기 5년) */
  function chartSvg(r) {
    var minAge = r.normalAge - 5;
    var maxAge = Math.max(95, r.lifeAge);
    var W = 520, H = 210, L = 44, R = 12, T = 14, B = 30;
    var plotW = W - L - R, plotH = H - T - B;
    var series = [
      { o: r.options[0], cls: "chart-line--early" },
      { o: r.options[5], cls: "chart-line--normal" },
      { o: r.options[10], cls: "chart-line--late" }
    ];
    var maxY = 1;
    for (var i = 0; i < series.length; i++) {
      var o = series[i].o;
      maxY = Math.max(maxY, o.monthly * 12 * Math.max(0, maxAge - o.startAge));
    }
    var step = Math.pow(10, Math.floor(Math.log(maxY) / Math.LN10));
    maxY = Math.ceil(maxY / step) * step;

    function x(age) { return L + ((age - minAge) / (maxAge - minAge)) * plotW; }
    function y(v) { return T + plotH - (v / maxY) * plotH; }

    var parts = [];
    parts.push('<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="나이별 누적 수령액 비교 그래프">');
    /* 가로 눈금 */
    for (var g = 0; g <= 2; g++) {
      var gv = (maxY / 2) * g;
      var gy = y(gv);
      parts.push('<line class="chart-grid" x1="' + L + '" y1="' + gy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + gy.toFixed(1) + '"/>');
      parts.push('<text class="chart-label" x="' + (L - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end">' + shortMoney(gv) + "</text>");
    }
    /* 세로 기준선: 지급개시연령, 비교 나이 */
    parts.push('<line class="chart-grid" x1="' + x(r.normalAge).toFixed(1) + '" y1="' + T + '" x2="' + x(r.normalAge).toFixed(1) + '" y2="' + (T + plotH) + '"/>');
    parts.push('<line class="chart-marker" x1="' + x(r.lifeAge).toFixed(1) + '" y1="' + T + '" x2="' + x(r.lifeAge).toFixed(1) + '" y2="' + (T + plotH) + '"/>');
    parts.push('<text class="chart-label chart-label--marker" x="' + (x(r.lifeAge) - 4).toFixed(1) + '" y="' + (T + 10) + '" text-anchor="end">' + r.lifeAge + "세</text>");

    /* 선 */
    for (var s = 0; s < series.length; s++) {
      var opt = series[s].o;
      var pts = [];
      for (var a = opt.startAge; a <= maxAge; a++) {
        pts.push(x(a).toFixed(1) + "," + y(opt.monthly * 12 * (a - opt.startAge)).toFixed(1));
      }
      parts.push('<polyline class="chart-line ' + series[s].cls + '" points="' + pts.join(" ") + '"/>');
    }
    /* x축 나이 눈금 */
    var ticks = [minAge, r.normalAge - 5, r.normalAge, r.normalAge + 5, maxAge];
    var seen = {};
    for (var t = 0; t < ticks.length; t++) {
      var age = ticks[t];
      if (seen[age] || age < minAge || age > maxAge) continue;
      seen[age] = true;
      parts.push('<text class="chart-label" x="' + x(age).toFixed(1) + '" y="' + (T + plotH + 18) + '" text-anchor="middle">' + age + "</text>");
    }
    parts.push("</svg>");
    return parts.join("");
  }

  /* 공유용 진단 카드용 요약 */
  function publishShare(r) {
    if (typeof ShareCard === "undefined") return;
    if (!r || !(r.monthly > 0)) {
      ShareCard.clear();
      return;
    }
    var sel = r.selected;
    ShareCard.update({
      page: "national-pension",
      title: "국민연금 수령 시점 계산기",
      headline:
        sel.label +
        " · " +
        sel.startAge +
        "세부터 평생" +
        (sel.breakEvenAge ? ", 손익분기 " + sel.breakEvenText : ""),
      bigLabel: "월 연금액",
      big: wonText(sel.monthly),
      conditions: [
        r.birthYear + "년생 · 지급개시연령 " + r.normalAge + "세 · 조기 개시 " + r.earlyAge + "세",
        "정상 수령 월 " + wonText(r.monthly) + " · " + r.lifeAge + "세까지 누적 비교"
      ],
      metrics: [
        { label: "손익분기", value: sel.breakEvenAge ? sel.breakEvenText : "정상 수령" },
        { label: "정상 대비 월 차이", value: signedWon(sel.diff) },
        { label: r.lifeAge + "세까지 누적", value: wonText(sel.cumulative) }
      ],
      source: "moneynotelab.github.io/calc-national-pension.html"
    });
  }

  /* 다른 계산기에서 넘겨온 금액 받기 (2026-12-14)
     기본연금 계산기가 calc-national-pension.html?monthly=&family=&birth= 로 넘긴다. */
  function carryFromUrl() {
    try {
      if (typeof location === "undefined" || !location || !location.search) return null;
      var q = location.search;
      function val(key) {
        var m = new RegExp("[?&]" + key + "=([^&]*)").exec(q);
        return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
      }
      var monthly = Number(digits(val("monthly")));
      if (!monthly) return null;
      return {
        monthly: monthly,
        family: Number(digits(val("family"))) || 0,
        birth: digits(val("birth")),
        from: val("from")
      };
    } catch (e) {
      return null;
    }
  }

  function applyCarry() {
    var carry = carryFromUrl();
    if (!carry) return null;
    var mEl = $("monthly");
    if (mEl) mEl.value = carry.monthly.toLocaleString("ko-KR");
    var fEl = $("family");
    if (fEl) fEl.value = carry.family ? carry.family.toLocaleString("ko-KR") : "";
    var bEl = $("birthYear");
    if (bEl && carry.birth) {
      bEl.value = carry.birth;
      if (bEl.value !== carry.birth) {
        bEl.value = Number(carry.birth) >= 1969 ? "1969" : bEl.value;
      }
    }
    var note = $("carryNote");
    var text = $("carryNoteText");
    if (note) note.hidden = false;
    if (text) {
      text.textContent =
        "정상 수령 월 " + wonText(carry.monthly) +
        (carry.family > 0 ? " (부양가족연금 " + wonText(carry.family) + " 포함)" : "") +
        "을 기본연금 계산기에서 가져왔습니다. 금액을 고쳐도 됩니다.";
    }
    return carry;
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var r = PensionCalc.calc(read());
    var sel = r.selected;
    var normal = r.normal;
    var pct = Math.round(sel.rate * 1000) / 10;

    setText("planBadge", "지급률 " + pct + "%");
    setText("planHint", sel.startAge + "세부터 · " + sel.label + " · 지급률 " + pct + "% · 월 " + wonText(sel.monthly));

    /* 판정 */
    setText("verdictLabel", sel.label + " (" + sel.startAge + "세부터)");
    var mainEl = $("verdictMain");
    if (mainEl) {
      if (r.monthly <= 0) {
        mainEl.innerHTML = '<span class="verdict__amount">예상 연금액을</span> 입력하세요';
      } else {
        mainEl.innerHTML = '<span class="verdict__amount">' + wonText(sel.monthly) + "</span> · 평생 매월";
      }
    }
    var sub = $("verdictSub");
    if (sub) {
      if (r.monthly <= 0) {
        sub.textContent = "‘내 곁에 국민연금’ 앱이나 국민연금공단 홈페이지에서 확인한 예상 월 연금액을 넣으면 계산됩니다.";
      } else if (sel.offset === 0) {
        sub.textContent = "정상 수령입니다. " + r.normalAge + "세부터 100% 금액을 평생 받습니다.";
      } else if (sel.breakEvenAge) {
        sub.textContent =
          "정상 수령보다 월 " + money(Math.abs(sel.diff)) + "원 " +
          (sel.diff > 0 ? "많지만 " : "적지만 ") +
          sel.breakEvenText + "부터 누적액이 정상 수령을 앞섭니다.";
      }
    }

    /* 지표 */
    setText("mMonthly", wonText(sel.monthly));
    var mDiff = $("mDiff");
    if (mDiff) {
      mDiff.textContent = signedWon(sel.diff);
      mDiff.className = "metric__value " + (sel.diff > 0 ? "metric__value--good" : sel.diff < 0 ? "metric__value--warn" : "");
    }
    setText("mBreakEven", sel.breakEvenAge ? sel.breakEvenText : "—");
    var mCum = $("mCum");
    if (mCum) {
      mCum.textContent = wonText(sel.cumulative);
      mCum.className = "metric__value " + (r.cumulativeGap > 0 ? "metric__value--good" : r.cumulativeGap < 0 ? "metric__value--warn" : "");
    }

    /* 추천 */
    var recTitle = $("recTitle");
    var recText = $("recText");
    if (recTitle && recText) {
      if (!r.best) {
        recTitle.textContent = "비교할 금액이 없습니다";
        recText.textContent = "예상 연금액을 입력하면 " + r.lifeAge + "세까지 받는 조건에서 어떤 시점이 가장 많은지 계산합니다.";
      } else if (r.best.offset === 0) {
        recTitle.textContent = r.lifeAge + "세까지 받는다면 — 정상 수령이 가장 많아요";
        recText.innerHTML =
          "정상 수령(" + r.normalAge + "세·" + wonText(normal.monthly) + ") 누적 " + wonText(normal.cumulative) +
          "이 가장 큽니다. 앞당기면 월액이 줄고, 늦추면 받는 기간이 짧아지기 때문입니다.";
      } else {
        recTitle.textContent = r.lifeAge + "세까지 받는다면 — " + r.best.label + "가 가장 많아요";
        recText.innerHTML =
          r.best.label + "(" + r.best.startAge + "세·" + wonText(r.best.monthly) + ") 누적 " +
          wonText(r.best.cumulative) + "으로, 정상 수령보다 <strong>" + wonText(r.bestGain) +
          "</strong> 많습니다. 손익분기 " + (r.best.breakEvenText === "—" ? "" : r.best.breakEvenText + "를 넘기면 ") +
          "이 차이는 계속 벌어집니다.";
      }
    }

    /* 전체 표 */
    var tbody = $("planBody");
    if (tbody) {
      var rows = [];
      for (var i = 0; i < r.options.length; i++) {
        var o = r.options[i];
        var isSel = o.offset === sel.offset;
        rows.push(
          '<tr class="' + (isSel ? "is-selected" : "") + '"' + (isSel ? ' aria-current="true"' : "") + ">" +
            "<th scope=\"row\"><span class=\"plan-cell__name\">" + o.label + "</span>" +
            "<span class=\"plan-cell__meta\">" + o.startAge + "세 · " + Math.round(o.rate * 1000) / 10 + "%</span></th>" +
            "<td>" + money(o.monthly) + "원</td>" +
            "<td>" + (o.offset === 0 ? "—" : o.breakEvenText) + "</td>" +
            "<td>" + money(o.cumulative) + "원</td>" +
          "</tr>"
        );
      }
      tbody.innerHTML = rows.join("");
    }

    /* 그래프 */
    var chart = $("chart");
    if (chart) {
      chart.innerHTML = r.monthly > 0 && r.lifeAge > r.earlyAge ? chartSvg(r) : "";
    }

    /* 요약 */
    var summary = $("summaryText");
    if (summary) {
      summary.textContent =
        r.birthYear + "년생 · 지급개시연령 " + r.normalAge + "세 · 조기 개시 " + r.earlyAge +
        "세 · 정상 수령 월 " + wonText(r.monthly) + (r.family > 0 ? " (부양가족연금 " + wonText(r.family) + " 포함)" : "") +
        " · " + r.lifeAge + "세까지 누적 기준";
    }

    publishShare(r);
  }

  function init() {
    var form = $("calcForm");
    if (!form) return;

    applyCarry();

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
