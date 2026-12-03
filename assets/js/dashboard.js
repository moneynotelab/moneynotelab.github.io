/* ==========================================================================
   머니노트 랩 — 오늘의 금융지표 대시보드
   data/daily-metrics.json 을 읽어 숫자를 채운다.
   · 파일이 없거나 깨져도 페이지의 설명·제도 기준 표는 그대로 남는다.
   · 값이 오래된 지표(status="stale")는 '이전 값' 배지를 단다.
   ========================================================================== */
(function () {
  "use strict";

  var DATA_URL = "data/daily-metrics.json";
  var root = document.querySelector("[data-metrics-root]");
  if (!root) return;

  function fmt(n, decimals) {
    if (n === null || n === undefined || isNaN(n)) return "-";
    var d = typeof decimals === "number" ? decimals : 0;
    return Number(n).toLocaleString("ko-KR", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function pct(n, decimals) {
    if (n === null || n === undefined || isNaN(n)) return "-";
    return fmt(n, typeof decimals === "number" ? decimals : 2) + "%";
  }

  function display(m) {
    if (m.value === null || m.value === undefined) return "-";
    if (m.unit === "%") return pct(m.value, m.decimals);
    return fmt(m.value, m.decimals) + m.unit;
  }

  /* --- 카드 채우기 ------------------------------------------------------ */
  function fillKpi(m) {
    var card = root.querySelector('[data-kpi="' + m.id + '"]');
    if (!card) return;

    var valueEl = card.querySelector("[data-field='value']");
    if (valueEl) valueEl.textContent = display(m);

    var changeEl = card.querySelector("[data-field='change']");
    if (changeEl) {
      if (m.change === null || m.change === undefined) {
        changeEl.textContent = "비교할 이전 값 없음";
        changeEl.removeAttribute("data-dir");
      } else if (m.change === 0) {
        changeEl.textContent = "변동 없음";
        changeEl.setAttribute("data-dir", "flat");
      } else {
        var dir = m.change > 0 ? "up" : "down";
        var arrow = m.change > 0 ? "▲" : "▼";
        var diff = fmt(Math.abs(m.change), m.group === "fx" ? m.decimals : 1);
        if (m.change_unit === "%p") {
          changeEl.textContent = arrow + " " + diff + "%p (전월 대비)";
        } else {
          var pctText = "";
          if (m.change_pct !== null && m.change_pct !== undefined && Math.abs(m.change_pct) >= 0.005) {
            pctText = " (" + fmt(Math.abs(m.change_pct), 2) + "%)";
          }
          changeEl.textContent = arrow + " " + diff + (m.unit || "") + pctText + " (전일 대비)";
        }
        changeEl.setAttribute("data-dir", dir);
      }
    }

    var asofEl = card.querySelector("[data-field='asof']");
    if (asofEl) {
      var label = m.group === "fx" ? "고시일" : "기준 월";
      asofEl.textContent = m.as_of ? label + " " + m.as_of : "기준일 없음";
    }

    var flagEl = card.querySelector("[data-field='flag']");
    if (flagEl) {
      if (m.status === "stale") {
        flagEl.textContent = "이전 값";
        flagEl.hidden = false;
      } else if (m.status === "unavailable") {
        flagEl.textContent = "수집 실패";
        flagEl.hidden = false;
      } else {
        flagEl.hidden = true;
      }
    }
  }

  /* --- 원/달러 흐름 그래프 ---------------------------------------------- */
  function drawSpark(history) {
    var svg = root.querySelector("[data-spark]");
    if (!svg || !history || history.length < 2) return;
    var W = 640, H = 180, PAD = 14;
    var values = history.map(function (p) { return p.v; });
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    if (min === max) { min -= 1; max += 1; }
    var span = max - min;
    var step = (W - PAD * 2) / (history.length - 1);

    var points = history.map(function (p, i) {
      var x = PAD + i * step;
      var y = PAD + (H - PAD * 2) * (1 - (p.v - min) / span);
      return [x, y];
    });

    var line = points.map(function (pt, i) {
      return (i === 0 ? "M" : "L") + pt[0].toFixed(1) + " " + pt[1].toFixed(1);
    }).join(" ");

    var area = line + " L" + points[points.length - 1][0].toFixed(1) + " " + (H - PAD) +
      " L" + points[0][0].toFixed(1) + " " + (H - PAD) + " Z";

    var lineEl = svg.querySelector("[data-spark-line]");
    var areaEl = svg.querySelector("[data-spark-area]");
    var dotEl = svg.querySelector("[data-spark-dot]");
    if (lineEl) lineEl.setAttribute("d", line);
    if (areaEl) areaEl.setAttribute("d", area);
    if (dotEl) {
      var last = points[points.length - 1];
      dotEl.setAttribute("cx", last[0].toFixed(1));
      dotEl.setAttribute("cy", last[1].toFixed(1));
    }

    var firstEl = root.querySelector("[data-spark-first]");
    var lastEl = root.querySelector("[data-spark-last]");
    var minEl = root.querySelector("[data-spark-min]");
    var maxEl = root.querySelector("[data-spark-max]");
    var countEl = root.querySelector("[data-spark-count]");
    if (firstEl) firstEl.textContent = history[0].d;
    if (lastEl) lastEl.textContent = history[history.length - 1].d;
    if (minEl) minEl.textContent = fmt(min, 2) + "원";
    if (maxEl) maxEl.textContent = fmt(max, 2) + "원";
    if (countEl) countEl.textContent = history.length + "영업일";
    svg.setAttribute("aria-label",
      "원/달러 최근 " + history.length + "영업일 흐름. 최저 " + fmt(min, 2) +
      "원, 최고 " + fmt(max, 2) + "원, 마지막 " + fmt(values[values.length - 1], 2) + "원");
  }

  /* --- 갱신 상태 -------------------------------------------------------- */
  function renderRun(doc) {
    var summary = root.querySelector("[data-run-summary]");
    var rows = root.querySelector("[data-run-rows]");
    var updated = root.querySelector("[data-run-updated]");
    var stamp = doc.generated_at ? new Date(doc.generated_at) : null;

    if (updated && stamp && !isNaN(stamp.getTime())) {
      var pad = function (n) { return String(n).padStart(2, "0"); };
      updated.textContent = stamp.getFullYear() + "년 " + (stamp.getMonth() + 1) + "월 " +
        stamp.getDate() + "일 " + pad(stamp.getHours()) + ":" + pad(stamp.getMinutes()) + " (한국시간)";
      updated.setAttribute("datetime", doc.generated_at);
    }

    if (summary) {
      var run = doc.run || {};
      if (run.status === "ok") {
        summary.textContent = "정상 — " + run.total + "개 지표 모두 새로 받았습니다.";
        summary.setAttribute("data-state", "ok");
      } else if (run.status === "partial") {
        summary.textContent = "일부 지표만 갱신 — " + (run.stale || 0) + "개는 이전 값을 표시합니다.";
        summary.setAttribute("data-state", "warn");
      } else {
        summary.textContent = "수집 실패 — 마지막 정상 값을 그대로 두었습니다.";
        summary.setAttribute("data-state", "bad");
      }
    }

    if (rows) {
      rows.innerHTML = "";
      (doc.sources || []).forEach(function (s) {
        var tr = document.createElement("tr");
        var state = s.status === "ok" ? "정상" : s.status === "skipped" ? "호출 안 함" : "실패";
        var cells = [s.name, state, s.elapsed_ms ? s.elapsed_ms + "ms" : "-"];
        cells.forEach(function (text, i) {
          var td = document.createElement(i === 0 ? "th" : "td");
          if (i === 0) td.setAttribute("scope", "row");
          if (i === 1) td.setAttribute("data-state", s.status === "ok" ? "ok" : s.status === "skipped" ? "flat" : "bad");
          td.textContent = text;
          tr.appendChild(td);
        });
        rows.appendChild(tr);
      });
    }
  }

  function showError() {
    var box = root.querySelector("[data-error]");
    if (box) box.hidden = false;
    var summary = root.querySelector("[data-run-summary]");
    if (summary) {
      summary.textContent = "지표 파일을 불러오지 못했습니다.";
      summary.setAttribute("data-state", "bad");
    }
  }

  function render(doc) {
    (doc.metrics || []).forEach(fillKpi);
    drawSpark((doc.history || {}).usd_krw);
    renderRun(doc);
  }

  function load(attempt) {
    var url = DATA_URL + "?t=" + Date.now();
    fetch(url, { cache: "no-store", credentials: "omit" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (doc) {
        if (!doc || !doc.metrics) throw new Error("형식 오류");
        render(doc);
      })
      .catch(function (err) {
        if (attempt === 0) {
          window.setTimeout(function () { load(1); }, 4000);
          return;
        }
        if (window.console && console.warn) console.warn("[dashboard]", err);
        showError();
      });
  }

  load(0);
})();
