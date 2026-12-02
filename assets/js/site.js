/* ==========================================================================
   머니노트 랩 — 공통 스크립트
   테마 전환, 모바일 메뉴, 숫자 서식, 연도 표기, 결과 복사
   ========================================================================== */
(function () {
  "use strict";

  var MNL = (window.MNL = window.MNL || {});

  /* --- 숫자 서식 -------------------------------------------------------- */
  MNL.fmt = function (n) {
    if (n === null || n === undefined || isNaN(n)) return "-";
    var v = Math.round(Number(n));
    return v.toLocaleString("ko-KR");
  };

  MNL.won = function (n) {
    if (n === null || n === undefined || isNaN(n)) return "-";
    return MNL.fmt(n) + "원";
  };

  /* 10원 미만 버림(국민건강보험법 제107조) */
  MNL.floor10 = function (n) {
    return Math.floor(Number(n) / 10) * 10;
  };

  MNL.parseNum = function (value) {
    if (value === null || value === undefined) return NaN;
    var cleaned = String(value).replace(/[^0-9.]/g, "");
    if (cleaned === "" || cleaned === ".") return NaN;
    return Number(cleaned);
  };

  MNL.clamp = function (n, min, max) {
    return Math.min(Math.max(n, min), max);
  };

  /* --- 모바일 메뉴 ------------------------------------------------------ */
  function initNav() {
    var toggle = document.querySelector("[data-nav-toggle]");
    var nav = document.querySelector("[data-nav]");
    if (!toggle || !nav) return;

    function setOpen(open) {
      nav.setAttribute("data-open", open ? "true" : "false");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }

    setOpen(false);
    toggle.addEventListener("click", function () {
      setOpen(nav.getAttribute("data-open") !== "true");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setOpen(false);
    });
    document.addEventListener("click", function (e) {
      if (!nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
  }

  /* --- 테마 전환 -------------------------------------------------------- */
  function initTheme() {
    var btn = document.querySelector("[data-theme-toggle]");
    if (!btn) return;
    function sync() {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      btn.setAttribute("aria-pressed", dark ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        dark ? "밝은 화면으로 전환" : "어두운 화면으로 전환"
      );
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", dark ? "#0b1117" : "#f4f7f9");
    }
    sync();
    btn.addEventListener("click", function () {
      var next =
        document.documentElement.getAttribute("data-theme") === "dark"
          ? "light"
          : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("mnl-theme", next);
      } catch (e) {
        /* 저장이 막힌 환경에서는 이번 화면에만 적용 */
      }
      sync();
    });
  }

  /* --- 연도 표기 -------------------------------------------------------- */
  function initYear() {
    var els = document.querySelectorAll("[data-current-year]");
    var y = new Date().getFullYear();
    for (var i = 0; i < els.length; i++) els[i].textContent = String(y);
  }

  /* --- 결과 복사 -------------------------------------------------------- */
  function initCopy() {
    var buttons = document.querySelectorAll("[data-copy-target]");
    for (var i = 0; i < buttons.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var target = document.getElementById(btn.getAttribute("data-copy-target"));
          if (!target) return;
          var text = target.innerText.replace(/\n{3,}/g, "\n\n").trim();
          var done = function () {
            var old = btn.textContent;
            btn.textContent = "복사했어요";
            setTimeout(function () {
              btn.textContent = old;
            }, 1600);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, function () {});
          } else {
            var ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            try {
              document.execCommand("copy");
              done();
            } catch (e) {
              /* 복사를 지원하지 않는 환경 */
            }
            document.body.removeChild(ta);
          }
        });
      })(buttons[i]);
    }
  }

  function boot() {
    initNav();
    initTheme();
    initYear();
    initCopy();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
