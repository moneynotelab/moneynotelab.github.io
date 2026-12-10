/* ==========================================================================
   머니노트 랩 — 결과 진단 카드 (공유용 1장 PNG · 한 줄 요약 복사)

   계산 결과를 1080×1080 PNG 한 장과 '한 줄 요약'으로 만들어 저장·복사한다.
   - 외부 라이브러리 없이 Canvas 2D API만 쓴다. 서버 전송·로그인·추적 없음.
   - 이름·주민번호·연락처 같은 개인 식별 정보는 받지도, 카드에 넣지도 않는다.
     카드에는 사용자가 직접 넣은 조건과 계산 결과, 출처(moneynotelab.github.io),
     '참고용' 고지만 담는다.
   - 카드·복사문에는 항상 기준 연도와 출처 주소를 넣어, 단톡방·커뮤니티에
     캡처로 돌아다녀도 사이트를 찾을 수 있게 한다.

   화면 계약 (모든 계산기 페이지에 같은 블록이 있다)
     #shareCard            블록 전체
     #shareCardEmpty       계산 전 안내
     #shareCardPreview     카드 미리보기 <img>
     #shareCardDownload    PNG 저장 버튼
     #shareCardCopy        한 줄 복사 버튼
     #shareCardStatus      상태·법적 고지 (aria-live)

   각 계산기 스크립트는 render() 끝에서
     ShareCard.update({ page, title, headline, bigLabel, big, conditions, metrics, source })
   를 부르고, 입력이 비어 결과가 없으면 ShareCard.clear() 를 부른다.
   ========================================================================== */
var ShareCard = (function () {
  "use strict";

  var SITE = "머니노트 랩";
  var SITE_URL = "moneynotelab.github.io";
  var BASIS = "2026년 기준";
  var NOTICE = "참고용 시뮬레이션입니다. 실제 결정은 공단·국세청 확인이 필요합니다.";

  var C = {
    ink: "#0e1720",
    ink2: "#3d4c5b",
    ink3: "#66788a",
    faint: "#8b9dae",
    brand: "#0b6b52",
    brand2: "#109375",
    brandSoft: "#e4f3ee",
    line: "#e3eaef",
    surface: "#ffffff"
  };

  /* 카드 다크 테마 (2026-12-10) — 단톡방·커뮤니티 다크 화면에서 잘 보이도록 */
  var DARK = {
    ink: "#eaf1f6",
    ink2: "#c2cfda",
    ink3: "#93a5b4",
    faint: "#7c8d9a",
    brand: "#3ed3a6",
    brand2: "#2fbd92",
    brandSoft: "#14332b",
    line: "#24313d",
    surface: "#0f1a22"
  };

  var THEME_KEY = "mnl-card-theme";

  function normalizeTheme(theme) {
    return theme === "dark" ? "dark" : "light";
  }

  function palette(theme) {
    return normalizeTheme(theme) === "dark" ? DARK : C;
  }

  var FONT =
    '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", ' +
    '"Malgun Gothic", system-ui, sans-serif';

  /* --- 값 다듬기 --------------------------------------------------------- */
  function trim(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/\s+/g, " ")
      .trim();
  }

  /* --- 카드 모델 (그리기·복사에 공통으로 쓰는 정규화된 값) ---------------- */
  function buildModel(data) {
    if (!data) return null;
    var title = trim(data.title);
    var big = trim(data.big);
    if (!title || !big) return null;

    var conditions = [];
    var rawC = data.conditions || [];
    for (var i = 0; i < rawC.length && conditions.length < 3; i++) {
      var c = trim(rawC[i]);
      if (c) conditions.push(c);
    }

    var metrics = [];
    var rawM = data.metrics || [];
    for (var j = 0; j < rawM.length && metrics.length < 3; j++) {
      var item = rawM[j] || {};
      var label = trim(item.label);
      var value = trim(item.value);
      if (label && value) metrics.push({ label: label, value: value });
    }

    return {
      page: trim(data.page) || "result",
      title: title,
      headline: trim(data.headline),
      bigLabel: trim(data.bigLabel),
      big: big,
      conditions: conditions,
      metrics: metrics,
      source: trim(data.source) || SITE_URL,
      basis: trim(data.basis) || BASIS,
      notice: NOTICE
    };
  }

  /* --- 한 줄 복사문 ------------------------------------------------------ */
  function buildText(data) {
    var m = buildModel(data);
    if (!m) return "";
    var parts = ["[" + SITE + "] " + m.title];
    if (m.headline) parts.push(m.headline);
    parts.push((m.bigLabel ? m.bigLabel + " " : "") + m.big);
    var nums = [];
    for (var i = 0; i < m.metrics.length; i++) {
      nums.push(m.metrics[i].label + " " + m.metrics[i].value);
    }
    if (nums.length) parts.push(nums.join(" · "));
    parts.push("참고용 · " + m.source);
    return parts.join(" · ").replace(/\s*\n\s*/g, " ");
  }

  /* --- Canvas 그리기 ----------------------------------------------------- */
  function setFont(ctx, size, weight) {
    ctx.font = (weight || 700) + " " + size + "px " + FONT;
  }

  function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    var words = String(text).split(" ");
    var lines = [];
    var cur = "";
    for (var i = 0; i < words.length; i++) {
      var next = cur ? cur + " " + words[i] : words[i];
      if (!cur || ctx.measureText(next).width <= maxWidth) {
        cur = next;
      } else {
        lines.push(cur);
        cur = words[i];
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  /* 주어진 폭에 들어갈 때까지 글자 크기를 줄인다 */
  function fitFont(ctx, text, maxWidth, start, min, weight) {
    var size = start;
    while (size > min) {
      setFont(ctx, size, weight);
      if (ctx.measureText(text).width <= maxWidth) return size;
      size -= 2;
    }
    setFont(ctx, min, weight);
    return min;
  }

  function drawCard(canvas, model, theme) {
    var m = buildModel(model);
    if (!canvas || !m) return false;
    if (typeof canvas.getContext !== "function") return false;
    var ctx = canvas.getContext("2d");
    if (!ctx) return false;
    var C = palette(theme || state.theme);

    var W = 1080;
    var H = 1080;
    var PAD = 72;
    var inner = W - PAD * 2; // 936

    canvas.width = W;
    canvas.height = H;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";

    /* 배경 */
    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, W, H);
    var grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, C.brand);
    grad.addColorStop(1, C.brand2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 12);

    /* 머리글 — 로고 마크 + 사이트 이름 + 기준 연도 */
    var markY = 66;
    var markS = 44;
    roundRect(ctx, PAD, markY, markS, markS, 12);
    ctx.fillStyle = C.brandSoft;
    ctx.fill();
    ctx.fillStyle = C.brand;
    var bars = [
      [9, 18],
      [18, 28],
      [27, 12],
      [34, 22]
    ];
    for (var b = 0; b < bars.length; b++) {
      var bh = bars[b][1];
      ctx.fillRect(PAD + bars[b][0], markY + markS - 10 - bh, 5, bh);
    }
    setFont(ctx, 34, 800);
    ctx.fillStyle = C.ink;
    ctx.fillText(SITE, PAD + markS + 18, markY + 31);
    ctx.textAlign = "left";
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    line(ctx, PAD, 142, W - PAD, 142);

    /* 계산기 이름 알약 */
    var pillY = 174;
    var pillH = 48;
    var pillSize = fitFont(ctx, m.title, inner - 44, 24, 17, 700);
    setFont(ctx, pillSize, 700);
    var pillW = ctx.measureText(m.title).width + 44;
    roundRect(ctx, PAD, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = C.brandSoft;
    ctx.fill();
    ctx.fillStyle = C.brand;
    ctx.fillText(m.title, PAD + 22, pillY + pillH / 2 + pillSize * 0.35);

    /* 큰 숫자 */
    var labelY = pillY + pillH + 42;
    if (m.bigLabel) {
      setFont(ctx, 23, 600);
      ctx.fillStyle = C.ink3;
      ctx.fillText(m.bigLabel, PAD, labelY);
    }
    var numY = labelY + 88;
    var numSize = fitFont(ctx, m.big, inner, 86, 42, 800);
    setFont(ctx, numSize, 800);
    ctx.fillStyle = C.brand;
    ctx.fillText(m.big, PAD, numY);

    /* 핵심 한 줄 진단 */
    var cursor = numY + 42;
    if (m.headline) {
      setFont(ctx, 34, 700);
      ctx.fillStyle = C.ink;
      var hLines = wrapText(ctx, m.headline, inner).slice(0, 2);
      for (var h = 0; h < hLines.length; h++) {
        ctx.fillText(hLines[h], PAD, cursor + 40 + h * 46);
      }
      cursor += 40 + hLines.length * 46;
    }

    /* 입력 조건 요약 — 조건마다 한 줄, 넘치면 그 줄만 글자를 줄인다 */
    var condEnd = cursor;
    if (m.conditions.length) {
      for (var c = 0; c < m.conditions.length; c++) {
        var lineY = cursor + 46 + c * 36;
        var cSize = fitFont(ctx, m.conditions[c], inner, 23, 17, 500);
        setFont(ctx, cSize, 500);
        ctx.fillStyle = C.ink2;
        ctx.fillText(m.conditions[c], PAD, lineY);
        condEnd = lineY;
      }
    }

    /* 아래 블록(비교 수치·출처·고지)은 바닥에 맞추고, 수치 표는 남는 공간에 가운데로 둔다 */
    var bottom = H - PAD;
    setFont(ctx, 20, 500);
    var noticeLines = wrapText(ctx, m.notice, inner).slice(0, 2);
    var srcBaseline = bottom - noticeLines.length * 28 - 24;
    var dividerY = srcBaseline - 38;

    var rows = m.metrics.length;
    var spaceTop = condEnd + 30;
    var spaceBottom = dividerY - 16;
    var rowH = Math.min(76, Math.floor((spaceBottom - spaceTop) / Math.max(1, rows)));
    if (rowH < 56) rowH = 56;
    var metricsTop = spaceTop;
    if (spaceBottom - spaceTop > rows * rowH + 36) {
      metricsTop = spaceTop + Math.round((spaceBottom - spaceTop - rows * rowH) / 2);
    }

    for (var r = 0; r < rows; r++) {
      var rowTop = metricsTop + r * rowH;
      if (r > 0) {
        ctx.strokeStyle = C.line;
        line(ctx, PAD, rowTop, W - PAD, rowTop);
      }
      setFont(ctx, 24, 600);
      ctx.fillStyle = C.ink3;
      ctx.textAlign = "left";
      ctx.fillText(m.metrics[r].label, PAD, rowTop + Math.round(rowH / 2) + 10);
      var vs = fitFont(ctx, m.metrics[r].value, inner * 0.62, 29, 19, 800);
      setFont(ctx, vs, 800);
      ctx.fillStyle = C.ink;
      ctx.textAlign = "right";
      ctx.fillText(m.metrics[r].value, W - PAD, rowTop + Math.round(rowH / 2) + 10);
      ctx.textAlign = "left";
    }

    /* 출처 · 기준 · 고지 */
    ctx.strokeStyle = C.line;
    line(ctx, PAD, dividerY, W - PAD, dividerY);
    setFont(ctx, 22, 700);
    ctx.fillStyle = C.brand;
    ctx.textAlign = "left";
    ctx.fillText(m.source, PAD, srcBaseline);
    setFont(ctx, 20, 600);
    ctx.fillStyle = C.ink3;
    ctx.textAlign = "right";
    ctx.fillText(m.basis, W - PAD, srcBaseline);
    setFont(ctx, 20, 500);
    ctx.fillStyle = C.faint;
    ctx.textAlign = "left";
    for (var n = 0; n < noticeLines.length; n++) {
      ctx.fillText(noticeLines[n], PAD, bottom - (noticeLines.length - 1 - n) * 28);
    }
    return true;
  }

  /* --- 화면 연결 --------------------------------------------------------- */
  var state = { model: null, timer: null, noteTimer: null, url: null, theme: "light" };

  function $(id) {
    return typeof document === "undefined" ? null : document.getElementById(id);
  }

  function status(text, revertAfter) {
    var el = $("shareCardStatus");
    if (!el) return;
    el.textContent = text;
    if (state.noteTimer && typeof clearTimeout === "function") {
      clearTimeout(state.noteTimer);
      state.noteTimer = null;
    }
    if (revertAfter && typeof setTimeout === "function") {
      state.noteTimer = setTimeout(function () {
        state.noteTimer = null;
        var again = $("shareCardStatus");
        if (again) again.textContent = NOTICE;
      }, revertAfter);
    }
  }

  function applyState() {
    var model = state.model;
    var dl = $("shareCardDownload");
    var cp = $("shareCardCopy");
    var empty = $("shareCardEmpty");
    var img = $("shareCardPreview");
    if (dl) dl.disabled = !model;
    if (cp) cp.disabled = !model;
    if (empty) empty.hidden = !!model;
    if (img && !model) {
      img.hidden = true;
      state.url = null;
      if (img.removeAttribute) img.removeAttribute("src");
    }
  }

  function makeCanvas() {
    if (typeof document === "undefined" || !document.createElement) return null;
    var canvas = document.createElement("canvas");
    if (!canvas || typeof canvas.getContext !== "function") return null;
    return canvas;
  }

  function renderPreview() {
    var img = $("shareCardPreview");
    if (!img || !state.model) return;
    var canvas = makeCanvas();
    if (!canvas || !drawCard(canvas, state.model, state.theme)) return;
    if (typeof canvas.toDataURL !== "function") return;
    var url;
    try {
      url = canvas.toDataURL("image/png");
    } catch (e) {
      return;
    }
    if (!url) return;
    state.url = url;
    img.setAttribute("src", url);
    img.hidden = false;
  }

  function schedulePreview() {
    if (!state.model) return;
    if (state.timer && typeof clearTimeout === "function") {
      clearTimeout(state.timer);
      state.timer = null;
    }
    var run = function () {
      state.timer = null;
      renderPreview();
    };
    if (typeof setTimeout === "function") state.timer = setTimeout(run, 300);
    else run();
  }

  function stamp() {
    var d = new Date();
    function p(n) {
      return (n < 10 ? "0" : "") + n;
    }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }

  function saveLink(href, name, revoke) {
    var a = document.createElement("a");
    if (!a) return false;
    a.setAttribute("href", href);
    a.setAttribute("download", name);
    a.style.display = "none";
    if (document.body && document.body.appendChild) document.body.appendChild(a);
    if (typeof a.click === "function") a.click();
    else return false;
    var clean = function () {
      if (a.parentNode && a.parentNode.removeChild) a.parentNode.removeChild(a);
      if (revoke && typeof URL !== "undefined" && URL.revokeObjectURL) URL.revokeObjectURL(href);
    };
    if (typeof setTimeout === "function") setTimeout(clean, 4000);
    else clean();
    return true;
  }

  function saveDataUrl(canvas, name) {
    var href = "";
    try {
      href = canvas.toDataURL("image/png");
    } catch (e) {
      href = "";
    }
    if (!href) {
      status("카드 이미지를 만들지 못했습니다. ‘결과 한 줄 복사’를 이용해 주세요.");
      return false;
    }
    if (!saveLink(href, name)) {
      status("이 브라우저에서는 저장이 막혀 있습니다. 미리보기를 길게 눌러 저장해 주세요.");
      return false;
    }
    status("이미지를 저장했습니다. 카카오톡·커뮤니티에 붙여 넣어 보세요.", 4200);
    return true;
  }

  function download() {
    if (!state.model) {
      status(NOTICE);
      return false;
    }
    var canvas = makeCanvas();
    if (!canvas || !drawCard(canvas, state.model, state.theme)) {
      status("이 브라우저에서는 카드 이미지를 만들 수 없습니다. ‘결과 한 줄 복사’를 이용해 주세요.");
      return false;
    }
    var name = "moneynotelab-" + state.model.page + "-" + stamp() + ".png";
    if (
      typeof canvas.toBlob === "function" &&
      typeof URL !== "undefined" &&
      URL.createObjectURL
    ) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          saveDataUrl(canvas, name);
          return;
        }
        if (!saveLink(URL.createObjectURL(blob), name, true)) {
          saveDataUrl(canvas, name);
          return;
        }
        status("이미지를 저장했습니다. 카카오톡·커뮤니티에 붙여 넣어 보세요.", 4200);
      }, "image/png");
      return true;
    }
    return saveDataUrl(canvas, name);
  }

  function legacyCopy(text) {
    if (
      typeof document === "undefined" ||
      !document.createElement ||
      typeof document.execCommand !== "function"
    ) {
      return false;
    }
    var ta = document.createElement("textarea");
    if (!ta || typeof ta.select !== "function") return false;
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    if (document.body && document.body.appendChild) document.body.appendChild(ta);
    ta.select();
    var done = false;
    try {
      done = document.execCommand("copy");
    } catch (e) {
      done = false;
    }
    if (ta.parentNode && ta.parentNode.removeChild) ta.parentNode.removeChild(ta);
    return !!done;
  }

  function copy() {
    var text = state.model ? buildText(state.model) : "";
    if (!text) {
      status(NOTICE);
      return false;
    }
    var ok = function () {
      status("결과 한 줄을 복사했습니다. 붙여 넣기 하세요.", 3000);
    };
    var fallback = function () {
      if (legacyCopy(text)) ok();
      else status("복사가 막혀 있습니다. 위의 ‘이미지로 저장’을 이용해 주세요.");
    };
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else {
      fallback();
    }
    return true;
  }

  /* 카드 배경 테마 — 페이지에 #cardThemeLight / #cardThemeDark 버튼이 있으면 연결 */
  function applyThemeButtons() {
    var light = $("cardThemeLight");
    var dark = $("cardThemeDark");
    if (light) light.setAttribute("aria-pressed", state.theme === "light" ? "true" : "false");
    if (dark) dark.setAttribute("aria-pressed", state.theme === "dark" ? "true" : "false");
  }

  function setTheme(theme) {
    state.theme = normalizeTheme(theme);
    applyThemeButtons();
    try {
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(THEME_KEY, state.theme);
      }
    } catch (e) {
      /* 저장이 막힌 브라우저에서는 이번 화면에만 적용 */
    }
    if (state.model) renderPreview();
    return state.theme;
  }

  function loadTheme() {
    var saved = "";
    try {
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        saved = localStorage.getItem(THEME_KEY) || "";
      }
    } catch (e) {
      saved = "";
    }
    return normalizeTheme(saved);
  }

  /* 계산기 스크립트가 render() 끝에서 부른다 */
  function update(data) {
    state.model = buildModel(data);
    applyState();
    if (state.model) schedulePreview();
  }

  function clear() {
    state.model = null;
    applyState();
    status(NOTICE);
  }

  function boot() {
    if (typeof document === "undefined" || !$("shareCard")) return;
    state.theme = loadTheme();
    applyThemeButtons();
    var light = $("cardThemeLight");
    var dark = $("cardThemeDark");
    if (light && light.addEventListener) {
      light.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        setTheme("light");
      });
    }
    if (dark && dark.addEventListener) {
      dark.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        setTheme("dark");
      });
    }
    var dl = $("shareCardDownload");
    var cp = $("shareCardCopy");
    if (dl && dl.addEventListener) {
      dl.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        download();
      });
    }
    if (cp && cp.addEventListener) {
      cp.addEventListener("click", function (e) {
        if (e && e.preventDefault) e.preventDefault();
        copy();
      });
    }
    applyState();
  }

  if (typeof document !== "undefined" && document.getElementById) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  }

  return {
    SITE: SITE,
    SITE_URL: SITE_URL,
    NOTICE: NOTICE,
    buildModel: buildModel,
    buildText: buildText,
    drawCard: drawCard,
    normalizeTheme: normalizeTheme,
    setTheme: setTheme,
    theme: function () {
      return state.theme;
    },
    update: update,
    clear: clear,
    download: download,
    copy: copy
  };
})();

if (typeof window !== "undefined") window.ShareCard = ShareCard;
