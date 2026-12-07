/* ==========================================================================
   머니노트 랩 — AI 검색(GEO) 준비도 진단 + llms.txt / JSON-LD 생성기
   - 계산 로직은 화면과 분리된 GeoKit 객체에 두고, init() 이 화면을 연결한다.
   - 외부 전송 없음. 입력값은 이 브라우저 안에서만 쓰인다.
   ========================================================================== */
(function () {
  "use strict";

  var GeoKit = (globalThis.GeoKit = globalThis.GeoKit || {});

  /* --- 1. 자가 진단 8항목 (가중치 합계 100) ------------------------------ */
  GeoKit.CHECKS = [
    {
      id: "crawl",
      weight: 15,
      title: "검색엔진·AI 크롤러를 막지 않았어요",
      desc: "robots.txt에서 Googlebot·Bingbot을 허용하고, AI 검색 크롤러(GPTBot·OAI-SearchBot·ClaudeBot·PerplexityBot)도 차단하지 않았습니다.",
      fix: "Search Console이나 사이트주소/robots.txt에서 'User-agent: *' 아래 'Allow: /'가 있는지 확인하세요. AI 검색은 대부분 검색엔진 색인을 거쳐 인용되므로 Googlebot·Bingbot 차단이 가장 큰 손실입니다. AI 학습은 막아도 검색용 크롤러(OAI-SearchBot·Claude-SearchBot·PerplexityBot)는 따로 열어 둘 수 있습니다."
    },
    {
      id: "facts",
      weight: 20,
      title: "가격·영업시간·서비스 범위가 본문 글자로 적혀 있어요",
      desc: "이미지·표 안에만 있거나 '문의'로 비워 두지 않고, 숫자와 조건을 문장으로도 적었습니다.",
      fix: "가격표를 이미지로만 올렸다면 같은 내용을 표나 문장으로도 적으세요. 주소·영업시간·배송비·최소 주문 수량처럼 고객이 반복해서 묻는 값을 숫자와 조건까지 본문에 쓰면 AI가 인용할 수 있는 문장이 됩니다."
    },
    {
      id: "schema",
      weight: 15,
      title: "구조화 데이터(JSON-LD)가 있어요",
      desc: "Organization·LocalBusiness·FAQPage 같은 schema.org 형식으로 상호·서비스·질문을 기계가 읽는 형태로 표시합니다.",
      fix: "아래 생성기로 Organization·WebSite·FAQPage JSON-LD를 만들어 <head> 안에 붙이면 됩니다. 매장이면 LocalBusiness로 바꾸고 주소·전화·영업시간을 채우세요. 구조화 데이터가 화면 내용과 다르면 검색엔진이 스팸으로 볼 수 있으니 보이는 내용과 똑같이 적어야 합니다."
    },
    {
      id: "faq",
      weight: 12,
      title: "고객이 실제로 묻는 질문과 답이 Q&A 형식으로 있어요",
      desc: "상담에서 반복되는 질문을 'Q. / A.' 형태로 한 페이지에 정리했습니다.",
      fix: "실제 상담·채팅에서 되풀이되는 질문 10개를 골라 질문과 답을 그대로 적으세요. 질문은 고객이 검색창에 치는 말투로 쓰고, 답에는 숫자·기간·조건을 넣는 편이 인용되기 좋습니다."
    },
    {
      id: "meta",
      weight: 10,
      title: "페이지마다 고유한 title·description·canonical이 있어요",
      desc: "복사한 페이지가 아니라 페이지별 제목과 설명이 다르고, 대표 주소(canonical)를 지정했습니다.",
      fix: "제목과 설명이 같은 페이지가 여러 개면 검색엔진이 대표 페이지를 고르지 못합니다. 페이지마다 다른 제목(30자 안팎)과 설명(80~120자)을 넣고, 같은 내용이 여러 주소로 열리면 canonical로 하나를 지정하세요."
    },
    {
      id: "source",
      weight: 10,
      title: "정보의 출처·기준일·운영 주체를 밝히고 있어요",
      desc: "가격·비교·효능 정보에 기준일과 근거를 적고, 사업자 정보·개인정보처리방침으로 신뢰를 보였습니다.",
      fix: "가격과 비교 정보에는 '2026년 12월 기준' 같은 기준일과 근거를 붙이세요. AI는 서로 다른 문서를 대조해 인용하므로 기준일이 없는 정보는 오래된 값으로 취급되기 쉽습니다. 사업자등록번호·주소·개인정보처리방침 링크도 신뢰 신호로 쓰입니다."
    },
    {
      id: "sitemap",
      weight: 10,
      title: "sitemap.xml을 제출했고 최근 페이지가 반영돼 있어요",
      desc: "Google Search Console·Bing Webmaster Tools·네이버 서치어드바이저에 사이트맵을 제출했습니다.",
      fix: "sitemap.xml에 새 페이지가 들어 있는지 확인하고 검색엔진 웹마스터 도구에 주소를 제출하세요. lastmod(수정일)가 실제 갱신일과 맞아야 하며, 없는 페이지가 들어 있으면 색인 평가에 불리합니다."
    },
    {
      id: "llms",
      weight: 8,
      title: "llms.txt(또는 llms-full.txt)를 제공해요",
      desc: "AI에게 사이트 구조와 핵심 정보를 알려 주는 Markdown 파일입니다. 아직 표준이 아닌 제안 형식입니다.",
      fix: "아래 생성기로 1분이면 만들 수 있습니다. 다만 구글 검색은 llms.txt를 쓰지 않는다고 공식 문서에 밝혔고, 주요 AI 검색이 이 파일을 읽는다는 공식 확인도 아직 없습니다. 기대는 낮게 잡고 본문·구조화 데이터를 먼저 손보세요."
    }
  ];

  /* --- 2. 점수 계산 ------------------------------------------------------ */
  GeoKit.score = function (checked) {
    checked = checked || {};
    var total = 0;
    var max = 0;
    var count = 0;
    var missing = [];
    var passed = [];
    for (var i = 0; i < GeoKit.CHECKS.length; i++) {
      var c = GeoKit.CHECKS[i];
      max += c.weight;
      if (checked[c.id]) {
        total += c.weight;
        count++;
        passed.push(c);
      } else {
        missing.push(c);
      }
    }
    var band;
    if (total >= 80) {
      band = {
        key: "good",
        title: "AI 검색 준비 양호",
        advice: "핵심 항목이 갖춰졌습니다. 남은 항목을 채우고, 인용되는 문장을 주기적으로 점검하세요."
      };
    } else if (total >= 50) {
      band = {
        key: "mid",
        title: "보완 필요",
        advice: "기본은 있지만 AI가 값을 읽지 못하는 구간이 있습니다. 아래 부족한 항목부터 고치세요."
      };
    } else {
      band = {
        key: "low",
        title: "기초부터 보강",
        advice: "본문 글자와 구조화 데이터부터 손봐야 합니다. 진단 점수보다 '부족한 항목' 순서대로 하나씩 처리하세요."
      };
    }
    return {
      score: total,
      max: max,
      checked: count,
      totalItems: GeoKit.CHECKS.length,
      band: band,
      missing: missing,
      passed: passed
    };
  };

  /* --- 3. llms.txt 생성 -------------------------------------------------- */
  function trim(s) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  }
  function oneLine(s) {
    return String(s == null ? "" : s).replace(/\r\n?/g, "\n").trim();
  }
  function nonEmpty(list) {
    var out = [];
    for (var i = 0; i < (list || []).length; i++) {
      var v = trim(list[i]);
      if (v) out.push(v);
    }
    return out;
  }

  GeoKit.todayText = function (d) {
    d = d || new Date();
    return d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " + d.getDate() + "일";
  };

  GeoKit.cleanInput = function (input) {
    input = input || {};
    var qa = [];
    for (var i = 0; i < (input.qa || []).length; i++) {
      var pair = input.qa[i] || {};
      var q = trim(pair.q);
      var a = trim(pair.a);
      if (q) qa.push({ q: q, a: a });
    }
    return {
      brand: trim(input.brand),
      url: trim(input.url),
      summary: trim(input.summary),
      services: nonEmpty(input.services),
      qa: qa
    };
  };

  GeoKit.buildLlms = function (input, dateText) {
    var v = GeoKit.cleanInput(input);
    if (!v.brand) return "";
    var date = dateText || GeoKit.todayText();
    var out = ["# " + v.brand, ""];
    if (v.summary) {
      out.push("> " + v.summary, "");
    }
    out.push("공식 사이트: " + v.url);
    out.push("기준일: " + date);
    out.push("");
    if (v.services.length) {
      out.push("## 핵심 서비스·상품");
      for (var i = 0; i < v.services.length; i++) out.push("- " + v.services[i]);
      out.push("");
    }
    if (v.qa.length) {
      out.push("## 자주 묻는 질문");
      for (var j = 0; j < v.qa.length; j++) {
        out.push("### Q. " + v.qa[j].q);
        out.push("A. " + (v.qa[j].a || "자세한 내용은 사이트에서 확인해 주세요."));
        out.push("");
      }
    }
    out.push("## 주요 링크");
    out.push("- [홈페이지](" + v.url + "): " + (v.summary || v.brand));
    out.push("- [문의](" + v.url + "#contact): 서비스·견적 문의");
    out.push("");
    out.push("## 인용 안내");
    out.push("- 이 문서는 " + v.brand + "가 AI 검색엔진용으로 정리한 공식 요약이며 기준일은 " + date + "입니다.");
    out.push("- 인용할 때 사이트 주소(" + v.url + ")와 기준일을 함께 표기해 주세요.");
    out.push("- AI 검색 결과에서의 노출·인용을 보장하지 않습니다. 최신 정보는 사이트에서 확인하세요.");
    return out.join("\n") + "\n";
  };

  /* --- 4. JSON-LD 생성 --------------------------------------------------- */
  GeoKit.jsonLdObject = function (input) {
    var v = GeoKit.cleanInput(input);
    if (!v.brand) return null;
    var graph = [
      {
        "@type": "Organization",
        name: v.brand,
        url: v.url,
        description: v.summary
      },
      {
        "@type": "WebSite",
        name: v.brand,
        url: v.url,
        inLanguage: "ko-KR"
      }
    ];
    var answered = [];
    for (var i = 0; i < v.qa.length; i++) {
      if (!v.qa[i].a) continue;
      answered.push({
        "@type": "Question",
        name: v.qa[i].q,
        acceptedAnswer: { "@type": "Answer", text: v.qa[i].a }
      });
    }
    if (answered.length) {
      graph.push({ "@type": "FAQPage", mainEntity: answered });
    }
    return { "@context": "https://schema.org", "@graph": graph };
  };

  GeoKit.buildJsonText = function (input) {
    var obj = GeoKit.jsonLdObject(input);
    if (!obj) return "";
    var text = JSON.stringify(obj, null, 2);
    /* <script> 안에서 문서를 깨뜨리지 않도록 <, U+2028/2029 를 이스케이프한다. */
    return text
      .replace(/</g, "\\u003c")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  };

  GeoKit.buildJsonLd = function (input) {
    var text = GeoKit.buildJsonText(input);
    if (!text) return "";
    return '<script type="application/ld+json">\n' + text + "\n</script>";
  };

  /* --- 5. 입력 검증 ------------------------------------------------------ */
  GeoKit.validate = function (input) {
    var v = GeoKit.cleanInput(input);
    var errors = {};
    if (!v.brand) errors.brand = "상호·브랜드명을 입력하세요.";
    else if (v.brand.length > 80) errors.brand = "80자 이내로 줄여 주세요.";
    if (!v.url) errors.url = "사이트 주소를 입력하세요.";
    else if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v.url)) errors.url = "http:// 또는 https://로 시작하는 주소를 넣어 주세요.";
    if (!v.summary) errors.summary = "한 줄 소개를 입력하세요.";
    else if (v.summary.length > 200) errors.summary = "200자 이내로 줄여 주세요.";
    var ok = true;
    for (var k in errors) {
      if (Object.prototype.hasOwnProperty.call(errors, k)) ok = false;
    }
    return { ok: ok, errors: errors };
  };

  /* --- 6. 화면 연결 ------------------------------------------------------ */
  var state = { llms: "", json: "", jsonText: "", score: null, tab: "llms" };

  function byId(id) {
    return document.getElementById(id);
  }
  function val(id) {
    var el = byId(id);
    return el ? el.value : "";
  }
  function setText(id, text) {
    var el = byId(id);
    if (el) el.textContent = text;
  }
  function setError(id, message) {
    var el = byId(id);
    if (!el) return;
    el.textContent = message || "";
    el.setAttribute("data-show", message ? "true" : "false");
  }

  function readChecks() {
    var map = {};
    for (var i = 0; i < GeoKit.CHECKS.length; i++) {
      var el = byId("geo-" + GeoKit.CHECKS[i].id);
      map[GeoKit.CHECKS[i].id] = !!(el && el.checked);
    }
    return map;
  }

  function readInput() {
    return {
      brand: val("brand"),
      url: val("url"),
      summary: val("summary"),
      services: [val("service1"), val("service2"), val("service3")],
      qa: [
        { q: val("q1"), a: val("a1") },
        { q: val("q2"), a: val("a2") }
      ]
    };
  }

  function renderScore() {
    var r = GeoKit.score(readChecks());
    state.score = r;
    setText("scoreValue", String(r.score));
    setText("scoreBand", r.band.title);
    setText("scoreAdvice", r.band.advice);
    setText(
      "scoreMeta",
      GeoKit.CHECKS.length + "개 항목 중 " + r.checked + "개 확인 · 부족한 항목 " + r.missing.length + "개"
    );
    var bar = byId("scoreBar");
    if (bar) bar.style.width = r.score + "%";
    var box = byId("scoreBox");
    if (box) box.setAttribute("data-band", r.band.key);
    var title = byId("gapTitle");
    if (title) {
      title.textContent = r.missing.length
        ? "부족한 항목 " + r.missing.length + "개 — 위에서부터 고쳐 보세요"
        : "체크한 항목이 모두 준비됐어요";
    }
    var list = byId("gapList");
    if (list) {
      if (!r.missing.length) {
        list.innerHTML =
          '<li class="gap__none">8개 항목을 모두 갖췄습니다. 이제 인용되는 문장을 주기적으로 확인하고, 바뀐 정보를 갱신하는 일만 남았습니다.</li>';
      } else {
        var html = "";
        for (var i = 0; i < r.missing.length; i++) {
          var c = r.missing[i];
          html +=
            '<li class="gap"><strong class="gap__title">' +
            c.title +
            " <span class=\"chip chip--xs\">" +
            c.weight +
            '점</span></strong><span class="gap__body">' +
            c.fix +
            "</span></li>";
        }
        list.innerHTML = html;
      }
    }
    renderSummary();
  }

  function renderGen() {
    var input = readInput();
    var v = GeoKit.validate(input);
    setError("errBrand", v.errors.brand);
    setError("errUrl", v.errors.url);
    setError("errSummary", v.errors.summary);

    var okBrand = !v.errors.brand && !v.errors.url && !v.errors.summary;
    state.llms = okBrand ? GeoKit.buildLlms(input) : "";
    state.jsonText = okBrand ? GeoKit.buildJsonText(input) : "";
    state.json = okBrand ? GeoKit.buildJsonLd(input) : "";

    setText(
      "llmsOut",
      state.llms || "상호·사이트 주소·한 줄 소개를 입력하면 여기에 llms.txt가 생성됩니다."
    );
    setText(
      "jsonOut",
      state.json || "입력이 끝나면 Organization·WebSite·FAQPage JSON-LD가 여기에 생성됩니다."
    );

    var clean = GeoKit.cleanInput(input);
    var note = "";
    if (okBrand) {
      note =
        "서비스 " +
        clean.services.length +
        "개(최대 3개) · Q&A " +
        clean.qa.length +
        "쌍(최대 2쌍)이 생성 파일에 들어갔습니다.";
      if (!clean.qa.length) note += " 대표 Q&A를 넣으면 FAQPage 구조화 데이터까지 함께 만들어집니다.";
    } else {
      note = "입력 오류: " + (v.errors.brand || v.errors.url || v.errors.summary);
    }
    setText("genNote", note);

    var disabled = !okBrand;
    var dlL = byId("dlLlms");
    var dlJ = byId("dlJson");
    if (dlL) dlL.disabled = disabled;
    if (dlJ) dlJ.disabled = disabled;
    renderSummary();
  }

  function renderSummary() {
    var r = state.score;
    if (!r) return;
    var lines = [];
    lines.push("AI 검색 준비도: " + r.score + "점 / 100 (" + r.band.title + ")");
    lines.push("확인 " + r.checked + "개 · 부족 " + r.missing.length + "개");
    if (r.missing.length) {
      var names = [];
      for (var i = 0; i < r.missing.length; i++) names.push(r.missing[i].title);
      lines.push("부족한 항목: " + names.join(", "));
    } else {
      lines.push("부족한 항목: 없음");
    }
    if (state.llms) {
      lines.push("생성 파일: llms.txt (약 " + state.llms.length + "자) · JSON-LD " + (state.json ? "포함" : "미포함"));
    }
    lines.push("진단일: " + GeoKit.todayText());
    setText("diagSummary", lines.join("\n"));
  }

  function setTab(which) {
    state.tab = which;
    var panels = { llms: "panelLlms", json: "panelJson" };
    for (var key in panels) {
      if (!Object.prototype.hasOwnProperty.call(panels, key)) continue;
      var panel = byId(panels[key]);
      if (panel) panel.hidden = key !== which;
    }
    var tabs = { llms: "tabLlms", json: "tabJson" };
    for (var k in tabs) {
      if (!Object.prototype.hasOwnProperty.call(tabs, k)) continue;
      var btn = byId(tabs[k]);
      if (btn) btn.setAttribute("aria-selected", k === which ? "true" : "false");
    }
  }

  function download(name, text, type) {
    if (!text) return;
    try {
      var blob = new Blob([text], { type: type });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
        document.body.removeChild(a);
      }, 0);
    } catch (e) {
      /* 다운로드를 막는 브라우저에서는 복사 버튼을 쓰도록 안내 */
    }
  }

  GeoKit.init = function () {
    for (var i = 0; i < GeoKit.CHECKS.length; i++) {
      var el = byId("geo-" + GeoKit.CHECKS[i].id);
      if (el) el.addEventListener("change", renderScore);
    }
    var fields = ["brand", "url", "summary", "service1", "service2", "service3", "q1", "a1", "q2", "a2"];
    for (var j = 0; j < fields.length; j++) {
      var f = byId(fields[j]);
      if (f) {
        f.addEventListener("input", renderGen);
        f.addEventListener("change", renderGen);
      }
    }
    var tabLlms = byId("tabLlms");
    var tabJson = byId("tabJson");
    if (tabLlms) tabLlms.addEventListener("click", function () { setTab("llms"); });
    if (tabJson) tabJson.addEventListener("click", function () { setTab("json"); });
    var dlL = byId("dlLlms");
    var dlJ = byId("dlJson");
    if (dlL) dlL.addEventListener("click", function () { download("llms.txt", state.llms, "text/plain;charset=utf-8"); });
    if (dlJ) dlJ.addEventListener("click", function () { download("structured-data.json", state.jsonText, "application/json;charset=utf-8"); });

    renderScore();
    renderGen();
    setTab("llms");
  };

  GeoKit.state = state;

  if (typeof document === "undefined") return;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", GeoKit.init);
  } else {
    GeoKit.init();
  }
})();
