/* ==========================================================================
   머니노트 랩 — 국민연금 예상 수령액(기본연금액) 계산기 (2026년 기준)

   이 계산기가 답하는 질문
   - 가입기간과 가입기간 평균 소득(B값)으로 노령연금 월액이 얼마인가
   - 공단 앱에 찍히는 숫자가 어떤 식으로 나오는가
   - 1년을 더 채우면 월 얼마가 늘어나는가 / 10년을 못 채우면 어떻게 되는가

   근거 (1차 출처, 확인일 2026-12-14)
   - 국민연금법 제51조(기본연금액): A·B를 합한 금액 × 1,290/1,000,
     가입기간 20년 초과 1년(1개월은 1/12년)마다 그 금액의 50/1,000 가산
   - 국민연금공단 「급여액 산정」 연도별 비례상수
     1988~1998년 2.4(A+0.75B) · 1999~2007년 1.8(A+B) ·
     2008년 1.5에서 매년 0.015씩 감소(2025년 0.245… 실제 1.245) · 2026년 이후 1.29(A+B)
   - 국민연금법 제63조제1항(지급률): 10년 50%, 10년 초과 1년마다 5% 가산 → 20년 100%
   - 보건복지부 고시 제2026-12호: 2026년 A값 3,193,511원,
     부양가족연금 배우자 연 306,630원(월 25,550원)·자녀·부모 연 204,360원(월 17,030원)
   - 기준소득월액 하한 410,000원·상한 6,590,000원 (2026년 7월~2027년 6월)

   계산 가정 (화면에도 같은 내용을 적는다)
   - 가입 시작 연월부터 끊기지 않고 낸 것으로 본다. 중간에 빠진 기간이 있으면
     시작 연월을 실제보다 늦춰 총 가입월수와 맞춘다.
   - B값은 재평가율로 현재 가치로 환산한 평균액을 그대로 받는다(계산기가 재평가하지 않는다).
   - 월지급액 상한은 '최종 5년 평균 기준소득월액'을 모르므로 B값으로 보수적으로 적용한다.
   - 2026년 이전 가입분의 연도별 재평가·물가 반영은 하지 않는다(계수만 연도별로 적용).
   ========================================================================== */
var PensionBaseCalc = (function () {
  "use strict";

  var BASE = {
    year: 2026,
    aValue: 3193511,        // 2026년 A값 (고시 제2026-12호)
    minMonths: 120,         // 노령연금 최소 가입기간 10년
    baseMonths: 240,        // 지급률 100% 기준 20년
    overRate: 0.05,         // 20년 초과 1년마다 5%
    spouse: 25550,          // 배우자 부양가족연금 월액
    child: 17030,           // 자녀·부모 1인당 월액
    floorIncome: 410000,    // 기준소득월액 하한 (2026.7~2027.6)
    capIncome: 6590000,     // 기준소득월액 상한 (2026.7~2027.6)
    startYear: 1988,        // 국민연금제도 시작
    maxMonths: 600
  };

  var ERA_LABEL = [
    { from: 1988, to: 1998, label: "1988~1998년 가입분", note: "2.4 × (A + 0.75B)" },
    { from: 1999, to: 2007, label: "1999~2007년 가입분", note: "1.8 × (A + B)" },
    { from: 2008, to: 2025, label: "2008~2025년 가입분", note: "1.5에서 매년 0.015씩 감소" },
    { from: 2026, to: 9999, label: "2026년 이후 가입분", note: "1.29 × (A + B)" }
  ];

  function int(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9-]/g, ""));
    return isFinite(n) ? Math.round(n) : 0;
  }

  function won(v) {
    var n = Number(String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, ""));
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  function floor10(n) {
    return Math.floor(n / 10) * 10;
  }

  /* 가입 연도별 비례상수 */
  function coefFor(year) {
    var y = int(year);
    if (y <= 1998) return 2.4;
    if (y <= 2007) return 1.8;
    if (y <= 2025) return Math.round((1.5 - 0.015 * (y - 2008)) * 1000) / 1000;
    return 1.29;
  }

  /* 1988~1998년 가입분은 B에 0.75를 곱한다 */
  function bFactorFor(year) {
    return int(year) <= 1998 ? 0.75 : 1;
  }

  /* "1999-04" → {y:1999, m:4, idx:1999*12+3} — 1988년 이전은 1988년 1월로 본다 */
  function parseYm(text) {
    var m = /^(\d{4})-(\d{1,2})$/.exec(String(text === null || text === undefined ? "" : text).trim());
    if (!m) return null;
    var y = int(m[1]);
    var mo = int(m[2]);
    if (y > 2100 || mo < 1 || mo > 12) return null;
    if (y < BASE.startYear) {
      y = BASE.startYear;
      mo = 1;
    }
    return { y: y, m: mo, idx: y * 12 + (mo - 1) };
  }

  function ymText(idx) {
    var y = Math.floor(idx / 12);
    var m = (idx % 12) + 1;
    return y + "년 " + m + "월";
  }

  function yearsText(months) {
    var m = int(months);
    if (!m) return "0개월";
    return Math.floor(m / 12) + "년 " + (m % 12) + "개월";
  }

  /* 핵심 계산 — 가입 시작, 가입월수, B값, 부양가족연금 월액 */
  function core(startIdx, months, b, family) {
    var P = Math.max(0, Math.min(BASE.maxMonths, int(months)));
    var B = Math.max(0, won(b));
    var eras = [];
    var acc = 0;
    var i, e;
    for (i = 0; i < ERA_LABEL.length; i++) {
      e = ERA_LABEL[i];
      eras.push({ from: e.from, to: e.to, label: e.label, note: e.note, months: 0, perMonth: 0, sum: 0 });
    }
    /* 연도별로 정확히 더한다 (2008~2025년은 해마다 계수가 다르다) */
    var byYear = {};
    for (i = 0; i < P; i++) {
      var year = Math.floor((startIdx + i) / 12);
      byYear[year] = (byYear[year] || 0) + 1;
    }
    for (var y in byYear) {
      if (!byYear.hasOwnProperty(y)) continue;
      var yr = int(y);
      var cnt = byYear[y];
      var baseForYear = BASE.aValue + bFactorFor(yr) * B;
      var contrib = cnt * coefFor(yr) * baseForYear;
      acc += contrib;
      for (var j = 0; j < eras.length; j++) {
        if (yr >= eras[j].from && yr <= eras[j].to) {
          eras[j].months += cnt;
          eras[j].sum += contrib;
          break;
        }
      }
    }
    var weighted = P > 0 ? acc / P : 0;
    var overMonths = Math.max(0, P - BASE.baseMonths);
    var overFactor = 1 + (BASE.overRate * overMonths) / 12;
    var annual = weighted * overFactor;
    var monthlyBase = annual / 12;
    var rate;
    if (P >= BASE.baseMonths) rate = 1;
    else if (P >= BASE.minMonths) rate = 0.5 + (BASE.overRate * (P - BASE.minMonths)) / 12;
    else rate = 0;
    var monthly = P >= BASE.minMonths ? floor10(monthlyBase * rate) : 0;
    var fam = P >= BASE.minMonths ? Math.max(0, int(family)) : 0;
    var total = monthly + fam;
    var capped = false;
    /* 월지급액 상한: 최종 5년 평균과 재평가된 전체 평균 중 큰 금액을 넘지 못한다.
       최종 5년 평균을 모르므로 B값으로 보수적으로 막는다. */
    if (P >= BASE.minMonths && B > 0 && total > B) {
      total = B;
      capped = true;
    }
    for (var q = 0; q < eras.length; q++) {
      eras[q].perMonth = P > 0 ? floor10((eras[q].sum * overFactor) / P) : 0;
    }
    return {
      months: P,
      overMonths: overMonths,
      overFactor: overFactor,
      weighted: weighted,
      annual: annual,
      monthlyBase: monthlyBase,
      rate: rate,
      monthly: monthly,
      family: fam,
      total: total,
      capped: capped,
      eras: eras
    };
  }

  function calc(input) {
    input = input || {};
    var start = parseYm(input.start);
    if (!start) start = parseYm("1999-01");
    var total = int(input.months);
    if (!total) total = int(input.years) * 12 + int(input.extraMonths);
    total = Math.max(0, Math.min(BASE.maxMonths, total));
    var b = won(input.b);
    var family =
      (input.spouse ? BASE.spouse : 0) + BASE.child * Math.max(0, Math.min(6, int(input.children)));
    var r = core(start.idx, total, b, family);
    var plus = core(start.idx, total + 12, b, family);
    var reachable = core(start.idx, BASE.minMonths, b, family);

    r.start = start;
    r.startText = ymText(start.idx);
    r.endText = total > 0 ? ymText(start.idx + total - 1) : "—";
    r.b = b;
    r.family = family;
    r.plusTotal = plus.total;
    r.plusDelta = plus.total - r.total;
    r.plusMonths = Math.min(BASE.maxMonths, total + 12);
    r.shortMonths = Math.max(0, BASE.minMonths - total);
    r.atMinMonths = reachable;
    r.incomeOutOfRange = b > 0 && (b < BASE.floorIncome || b > BASE.capIncome);
    /* B값을 비우면 미계산 상태로 둔다 — A값만으로 숫자가 나오면 오해를 산다 */
    r.empty = !(b > 0);
    if (r.empty) {
      r.monthlyBase = 0;
      r.monthly = 0;
      r.family = 0;
      r.total = 0;
      r.rate = 0;
      r.plusDelta = 0;
      r.plusTotal = 0;
      for (var q = 0; q < r.eras.length; q++) {
        r.eras[q].sum = 0;
        r.eras[q].perMonth = 0;
      }
    }
    return r;
  }

  var api = {
    BASE: BASE,
    ERA_LABEL: ERA_LABEL,
    coefFor: coefFor,
    bFactorFor: bFactorFor,
    parseYm: parseYm,
    ymText: ymText,
    yearsText: yearsText,
    core: core,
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
  function floor10(n) {
    return Math.floor(n / 10) * 10;
  }
  function pctText(rate) {
    return Math.round(rate * 1000) / 10 + "%";
  }
  function digits(v) {
    return String(v || "").replace(/[^0-9]/g, "");
  }
  function formatInput(el) {
    var d = digits(el.value);
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }

  function read() {
    var total = intOf("years") * 12 + intOf("extraMonths");
    var spouseEl = $("spouse");
    var childrenEl = $("children");
    var birthEl = $("birthYear");
    return {
      start: $("startYm") ? $("startYm").value : "",
      months: total,
      b: Number(digits($("bValue") ? $("bValue").value : "")) || 0,
      spouse: spouseEl ? !!spouseEl.checked : false,
      children: childrenEl ? Number(childrenEl.value) || 0 : 0,
      birthYear: birthEl ? Number(birthEl.value) || 1969 : 1969
    };
  }
  function intOf(id) {
    var el = $(id);
    return el ? Number(digits(el.value)) || 0 : 0;
  }

  /* 공유 카드 문구 */
  function publishShare(r) {
    if (typeof ShareCard === "undefined") return;
    if (!r || !(r.total > 0)) {
      ShareCard.clear();
      return;
    }
    ShareCard.update({
      page: "pension-base",
      title: "국민연금 예상 수령액 계산기",
      headline:
        "가입 " +
        PensionBaseCalc.yearsText(r.months) +
        "이면 " +
        (r.lifeAge || 65) +
        "세부터 월 " +
        wonText(r.total),
      bigLabel: "노령연금 월 수령액",
      big: wonText(r.total),
      conditions: [
        "가입 " + r.startText + " ~ " + r.endText + " (B값 " + wonText(r.b) + ")",
        "지급률 " + pctText(r.rate) +
          (r.overMonths > 0 ? " · 20년 초과 " + PensionBaseCalc.yearsText(r.overMonths) + " 가산" : "") +
          (r.family > 0 ? " · 부양가족연금 " + wonText(r.family) + " 포함" : "")
      ],
      metrics: [
        { label: "기본연금액(월)", value: wonText(floor10(r.monthlyBase)) },
        { label: "지급률", value: pctText(r.rate) },
        { label: "20년 초과 가산", value: pctText(r.overFactor) }
      ],
      source: "moneynotelab.github.io/calc-pension-base.html"
    });
  }

  function render() {
    var body = $("resultBody");
    if (!body) return;

    var input = read();
    var r = PensionBaseCalc.calc({ start: input.start, months: input.months, b: input.b, spouse: input.spouse, children: input.children });
    var lifeAge = 65;
    if (typeof PensionCalc !== "undefined" && input.birthYear) {
      lifeAge = PensionCalc.normalAgeFor(input.birthYear);
    }
    r.lifeAge = lifeAge;

    /* 판정 */
    setText("verdictLabel", "정상 수령 · " + lifeAge + "세부터");
    var mainEl = $("verdictMain");
    if (mainEl) {
      if (!r.b) {
        mainEl.innerHTML = '<span class="verdict__amount">B값을 입력하세요</span>';
      } else if (r.months < PensionBaseCalc.BASE.minMonths) {
        mainEl.innerHTML = '<span class="verdict__amount">노령연금 없음</span> · 10년 미만';
      } else {
        mainEl.innerHTML = '<span class="verdict__amount">' + wonText(r.total) + "</span> · 평생 매월";
      }
    }
    var sub = $("verdictSub");
    if (sub) {
      if (!r.b) {
        sub.textContent =
          "가입기간 중 평균 기준소득월액(B값)을 넣으면 계산됩니다. 공단 ‘내 연금 알아보기’에서 B값을 확인할 수 있습니다.";
      } else if (r.months < PensionBaseCalc.BASE.minMonths) {
        sub.textContent =
          "가입기간이 " + r.months + "개월로 10년(120개월)에 " + r.shortMonths +
          "개월 모자랍니다. 추납·임의가입으로 채우면 월 " + wonText(r.atMinMonths.total) + "이 나옵니다(같은 B값 기준).";
      } else {
        var bits = [];
        bits.push("기본연금액 월 " + wonText(floor10(r.monthlyBase)));
        if (r.rate < 1) bits.push("지급률 " + pctText(r.rate) + "(20년까지 " + PensionBaseCalc.yearsText(240 - r.months) + " 남음)");
        if (r.overMonths > 0) bits.push("20년 초과 가산 " + pctText(r.overFactor));
        if (r.family > 0) bits.push("부양가족연금 " + wonText(r.family) + " 포함");
        if (r.capped) bits.push("월지급액 상한(최종 5년 평균) 적용");
        sub.textContent = bits.join(" · ");
      }
    }

    /* 지표 */
    setText("mBase", r.empty ? "—" : wonText(floor10(r.monthlyBase)));
    setText("mRate", r.empty ? "—" : pctText(r.rate) + (r.rate < 1 ? " (20년 미만)" : " (20년 이상)"));
    setText(
      "mOver",
      r.empty ? "—" : r.overMonths > 0 ? "+" + pctText(r.overFactor) + " · " + PensionBaseCalc.yearsText(r.overMonths) : "없음"
    );
    setText("mFamily", r.empty ? "—" : wonText(r.family));

    /* 계산 내역 */
    setText("tA", wonText(PensionBaseCalc.BASE.aValue));
    setText("tB", r.empty ? "입력 필요" : wonText(r.b));
    setText("tMonths", r.months + "개월 (" + PensionBaseCalc.yearsText(r.months) + ")");
    setText("tStartEnd", r.months > 0 ? r.startText + " ~ " + r.endText : "—");
    setText("tWeighted", r.empty ? "—" : wonText(Math.round(r.weighted)) + " (1개월 평균)");
    setText("tAnnual", r.empty ? "—" : wonText(Math.round(r.annual)));
    setText("tBaseMonthly", r.empty ? "—" : wonText(floor10(r.monthlyBase)));
    setText("tRateRow", r.empty ? "—" : pctText(r.rate));
    setText("tFamily", r.empty ? "—" : wonText(r.family));
    setText("tTotal", r.empty ? "—" : wonText(r.total));

    /* 연도 구간별 표 */
    var eraBody = $("eraBody");
    if (eraBody) {
      var rows = [];
      for (var i = 0; i < r.eras.length; i++) {
        var e = r.eras[i];
        if (!e.months) continue;
        rows.push(
          "<tr><th scope=\"row\">" + e.label + "<span class=\"plan-cell__meta\">" + e.note + "</span></th>" +
            "<td>" + e.months + "개월</td>" +
            "<td>" + (e.from === 2008 ? "1.5~1.245" : String(PensionBaseCalc.coefFor(e.from))) + "</td>" +
            "<td>" + (r.empty ? "—" : money(Math.round((e.sum * (r.months ? r.overFactor : 1)) / (r.months || 1))) + "원") + "</td></tr>"
        );
      }
      eraBody.innerHTML = rows.length
        ? rows.join("")
        : "<tr><td colspan=\"4\">가입기간을 입력하면 연도 구간별로 나눠 보여 줍니다.</td></tr>";
    }

    /* 다음 행동 카드 */
    var addTitle = $("addTitle");
    var addText = $("addText");
    if (addTitle && addText) {
      if (!r.b) {
        addTitle.textContent = "B값을 넣으면 1년 더 채울 때의 차이를 계산합니다";
        addText.textContent = "가입기간과 평균 소득을 넣으면, 1년을 더 채웠을 때 월 연금이 얼마나 늘어나는지 같은 조건으로 계산합니다.";
      } else if (r.months < PensionBaseCalc.BASE.minMonths) {
        addTitle.textContent = "10년(120개월)을 못 채우면 노령연금이 나오지 않습니다";
        addText.innerHTML =
          "지금 <strong>" + r.months + "개월</strong>로 " + r.shortMonths + "개월 부족합니다. 추납·임의가입으로 120개월을 채우면 " +
          "같은 B값에서 월 <strong>" + wonText(r.atMinMonths.total) + "</strong>이 됩니다. " +
          "10년을 채우지 못하면 노령연금 대신 반환일시금(본인 부담금 + 이자)을 받습니다.";
      } else if (r.capped) {
        addTitle.textContent = "이미 월지급액 상한에 걸려 있습니다";
        addText.innerHTML =
          "계산된 기본연금액은 월 " + wonText(floor10(r.monthlyBase)) + "이지만, 월지급액은 최종 5년 평균 기준소득월액을 넘을 수 없어 " +
          wonText(r.total) + "에서 멈춥니다. 가입기간을 더 늘려도 이 상한 아래에서는 금액이 늘지 않습니다.";
      } else {
        addTitle.textContent = "1년(12개월)을 더 채우면 월 " + wonText(r.plusDelta) + " 증가";
        addText.innerHTML =
          "가입 " + r.months + "개월 → " + r.plusMonths + "개월이 되면 월 <strong>" + wonText(r.total) + "</strong>에서 " +
          "<strong>" + wonText(r.plusTotal) + "</strong>으로 늘어납니다. 연 " + wonText(r.plusDelta * 12) +
          " 차이이고, 20년을 넘긴 기간은 1년마다 5%씩 가산되기 때문에 뒤로 갈수록 1개월의 값이 커집니다.";
      }
    }

    /* 요약 */
    setText(
      "summaryText",
      r.empty
        ? r.startText + " ~ " + r.endText + " · " + r.months + "개월 · B값을 넣으면 계산됩니다 (A값 " + wonText(PensionBaseCalc.BASE.aValue) + " 적용)"
        : r.startText + " ~ " + r.endText + " · " + r.months + "개월 · B값 " + wonText(r.b) +
            " · 지급률 " + pctText(r.rate) + " · 월 " + wonText(r.total) + " (A값 " + wonText(PensionBaseCalc.BASE.aValue) + " 적용)"
    );

    /* 이어서 계산 링크 */
    var carry = $("carryLink");
    if (carry) {
      if (r.total > 0) {
        carry.href =
          "calc-national-pension.html?monthly=" + r.total + "&family=" + r.family + "&birth=" + (input.birthYear || 1969) + "&from=base";
        carry.textContent = "이 금액으로 조기·연기 손익분기 계산하기 →";
      } else {
        carry.href = "calc-national-pension.html";
        carry.textContent = "국민연금 수령 시점 계산기로 가기 →";
      }
    }

    /* B값 안내 */
    var bHint = $("bHint");
    if (bHint) {
      if (r.incomeOutOfRange) {
        bHint.hidden = false;
        bHint.textContent =
          "입력한 B값이 2026년 기준소득월액 " + wonText(PensionBaseCalc.BASE.floorIncome) + "~" +
          wonText(PensionBaseCalc.BASE.capIncome) + " 범위 밖입니다. 과거 소득을 재평가율로 환산한 값이라면 정상일 수 있습니다.";
      } else {
        bHint.hidden = true;
        bHint.textContent = "";
      }
    }

    /* 가입기간 표기 도우미 */
    setText(
      "monthsHint",
      r.months > 0 ? "총 " + r.months + "개월 (" + PensionBaseCalc.yearsText(r.months) + ") · " + r.startText + " ~ " + r.endText : "총 0개월"
    );

    publishShare(r);
  }

  function init() {
    var form = $("pbForm");
    if (!form) return;

    var inputs = form.querySelectorAll("input, select");
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.tagName === "SELECT" || el.type === "checkbox") {
        el.addEventListener("change", render);
      } else if (el.type === "text" || el.type === "number") {
        el.addEventListener("input", function () {
          if (this.id === "bValue") formatInput(this);
          render();
        });
        el.addEventListener("blur", function () {
          if (this.id === "bValue") formatInput(this);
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
