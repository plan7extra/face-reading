/* =========================================================================
 * 「AI 관상 × 혈액형 리포트」 app.js
 *  - 얼굴 사진은 서버로 절대 전송하지 않는다.
 *  - MediaPipe Tasks Vision(Face Landmarker)을 CDN에서 동적으로 불러와
 *    브라우저 안에서 478개(핵심 468개) 랜드마크를 뽑고, 비율 지표만 계산한다.
 *  - 계산된 수치(JSON)와 혈액형만 localStorage/sessionStorage에 임시 저장해
 *    PayApp 결제 후 ?paid=1 복귀 시 사진 없이도 결과를 복원한다. (사진 원본 저장 X)
 * ========================================================================= */
(function () {
  "use strict";

  // =========================================================================
  // 🔥 1/15 한정 특가 프로모션 (2027-01-15 23:59:59 KST 마감 → 이후 자동 정가 복귀)
  // =========================================================================
  var PROMO_END_AT = new Date("2027-01-15T23:59:59+09:00").getTime();
  var IS_PROMO_ACTIVE = Date.now() <= PROMO_END_AT;
  // 마감일(1/15)을 D-DAY로 두는 계산: 2026-12-23 기준 D-23
  var PROMO_DDAY = Math.max(0, Math.ceil((PROMO_END_AT - Date.now()) / 86400000) - 1);
  var REGULAR_PRICE = 1900;
  var PROMO_PRICE = 1000;

  // 할인 중일 때만 특가 배너·취소선·특가 문구를 노출 (종료 후엔 원래 문구 그대로)
  function applyPromoUI() {
    if (!IS_PROMO_ACTIVE) return;
    document.body.classList.add("promo-active");
    var els = document.querySelectorAll("[data-promo-dday]");
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = PROMO_DDAY > 0 ? "D-" + PROMO_DDAY : "D-DAY";
    }
  }
  applyPromoUI();

  var $ = function (id) { return document.getElementById(id); };
  var FE = window.FaceEngine;

  // -------------------------------------------------------------------------
  // PayApp 결제 설정 (web_saju / web_gunghap 과 동일한 실결제 설정)
  // -------------------------------------------------------------------------
  var PAYAPP_CONFIG = {
    userid: "plan7extra",
    shopname: "AI 관상×혈액형 리포트",
    goodname: "AI 관상×혈액형 정밀 리포트",
    price: IS_PROMO_ACTIVE ? PROMO_PRICE : REGULAR_PRICE
  };
  var UNLOCK_KEY = "face2027_unlocked";
  var RECORD_KEY = "face2027_record";
  var MAX_FILE_BYTES = 15 * 1024 * 1024;
  var WORK_MAX_SIDE = 1024;

  // MediaPipe Tasks Vision (CDN 동적 로드)
  var VISION_VERSION = "0.10.14";
  var VISION_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + VISION_VERSION + "/vision_bundle.mjs";
  var VISION_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + VISION_VERSION + "/wasm";
  var MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
  var LOAD_TIMEOUT_MS = 25000;

  // -------------------------------------------------------------------------
  // 상태
  // -------------------------------------------------------------------------
  var state = { blood: "A", gender: "none", mbti: "" };
  var unlocked = false;
  try { unlocked = localStorage.getItem(UNLOCK_KEY) === "1"; } catch (e) { unlocked = false; }

  var currentRecord = null;   // 측정 수치 JSON (사진 없음)
  var currentResult = null;   // 해석 결과
  var busy = false;
  var toastTimer = null;
  var pendingPaidRestore = false;

  // -------------------------------------------------------------------------
  // 저장소 (측정 수치 JSON + 혈액형만 — 사진 원본은 저장하지 않음)
  // -------------------------------------------------------------------------
  function saveRecord(record) {
    var json = JSON.stringify(record);
    try { localStorage.setItem(RECORD_KEY, json); } catch (e) {}
    try { sessionStorage.setItem(RECORD_KEY, json); } catch (e) {}
  }
  function loadRecord() {
    try {
      var a = localStorage.getItem(RECORD_KEY);
      if (a) return JSON.parse(a);
    } catch (e) {}
    try {
      var b = sessionStorage.getItem(RECORD_KEY);
      if (b) return JSON.parse(b);
    } catch (e) {}
    return null;
  }
  function hasRecord() {
    var r = loadRecord();
    return !!(r && r.metrics && r.landmarks && r.metrics.v);
  }

  // -------------------------------------------------------------------------
  // 잠금 / 결제
  // -------------------------------------------------------------------------
  function applyLockState() {
    var locked = !unlocked;
    document.querySelectorAll(".paid-zone").forEach(function (zone) {
      zone.classList.toggle("is-locked", locked);
    });
    document.querySelectorAll(".paid-content").forEach(function (el) {
      el.setAttribute("aria-hidden", locked ? "true" : "false");
      if ("inert" in el) el.inert = locked;
    });
    document.querySelectorAll("[data-lock-overlay]").forEach(function (el) {
      el.classList.toggle("hidden", !locked);
    });
    var badge = $("unlocked-badge");
    if (badge) badge.classList.toggle("hidden", locked);
    var adBottom = $("ad-bottom");
    if (adBottom) adBottom.classList.toggle("hidden", !locked);
  }

  function unlockAccess() {
    unlocked = true;
    try { localStorage.setItem(UNLOCK_KEY, "1"); } catch (e) {}
    applyLockState();
  }

  window.addEventListener("storage", function (e) {
    if (e.key === UNLOCK_KEY && e.newValue === "1") {
      unlocked = true;
      applyLockState();
    }
  });

  // 페이앱 결제 완료 후 returnurl(?paid=1)로 돌아오면 잠금 해제 + 저장된 결과 복원
  (function handlePaidReturn() {
    var params = new URLSearchParams(location.search);
    if (params.get("paid") !== "1") return;
    unlockAccess();
    pendingPaidRestore = true;
    params.delete("paid");
    var rest = params.toString();
    history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
  })();

  function buildReturnUrl() {
    return location.origin + location.pathname + "?paid=1";
  }
  function shareUrl() {
    return location.origin + location.pathname;
  }

  // 결제 안내 모달
  var payModal = $("pay-modal");
  function showPayModal(title, desc) {
    $("pay-modal-title").textContent = title;
    $("pay-modal-desc").textContent = desc;
    payModal.classList.remove("hidden");
  }
  function hidePayModal() { payModal.classList.add("hidden"); }
  $("pay-modal-close").addEventListener("click", hidePayModal);
  $("pay-modal-backdrop").addEventListener("click", hidePayModal);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") hidePayModal(); });

  function requestPayment() {
    if (unlocked) return;
    if (!PAYAPP_CONFIG.userid) {
      showPayModal("페이앱 결제 연동 준비 중입니다", "판매자 계정이 연결되면 카드·카카오페이·네이버페이로 바로 결제하고 정밀 리포트를 열 수 있어요.");
      return;
    }
    if (typeof PayApp === "undefined") {
      showPayModal("결제 모듈을 불러오는 중입니다", "인터넷 연결을 확인하신 뒤 잠시 후 다시 시도해 주세요.");
      return;
    }
    // GA4: 결제 버튼 클릭 이벤트 (gtag가 없거나 오류가 나도 결제 흐름에는 영향 없음)
    try {
      if (typeof gtag === "function") {
        gtag("event", "begin_checkout", { item_name: PAYAPP_CONFIG.goodname, value: PAYAPP_CONFIG.price, currency: "KRW" });
      }
    } catch (e) {}
    try {
      PayApp.payrequest({
        userid: PAYAPP_CONFIG.userid,
        shopname: PAYAPP_CONFIG.shopname,
        goodname: PAYAPP_CONFIG.goodname,
        price: PAYAPP_CONFIG.price,
        openpaytype: "card,kakaopay,naverpay",
        returnurl: buildReturnUrl(),
        charset: "utf-8",
        var1: "face2027_unlock"
      });
    } catch (err) {
      showPayModal("결제창을 열지 못했습니다", "잠시 후 다시 시도해 주세요.");
    }
  }
  document.querySelectorAll("[data-pay-btn]").forEach(function (btn) {
    btn.addEventListener("click", requestPayment);
  });
  applyLockState();

  // -------------------------------------------------------------------------
  // 입력 UI (혈액형 · 성별)
  // -------------------------------------------------------------------------
  document.querySelectorAll("#blood-chips .chip-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll("#blood-chips .chip-btn").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      state.blood = btn.dataset.blood;
    });
  });
  document.querySelectorAll("#gender-group .seg-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll("#gender-group .seg-btn").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      state.gender = btn.dataset.gender;
    });
  });
  var mbtiSelect = $("mbti-select");
  if (mbtiSelect) {
    mbtiSelect.addEventListener("change", function () {
      state.mbti = mbtiSelect.value || "";
    });
  }

  var formError = $("form-error");
  var formStatus = $("form-status");

  function showError(msg) {
    formStatus.classList.add("hidden");
    formError.textContent = msg;
    formError.classList.remove("hidden");
  }
  function hideMessages() {
    formError.classList.add("hidden");
    formStatus.classList.add("hidden");
  }
  function showStatus(msg) {
    formError.classList.add("hidden");
    formStatus.textContent = msg;
    formStatus.classList.remove("hidden");
  }
  function setBusy(isBusy, msg) {
    busy = isBusy;
    ["btn-upload", "btn-camera", "btn-sample", "btn-resume"].forEach(function (id) {
      var el = $(id);
      if (el) el.disabled = isBusy;
    });
    if (isBusy) {
      formError.classList.add("hidden");
      formStatus.textContent = msg || "분석 중…";
      formStatus.classList.remove("hidden");
    }
  }

  // -------------------------------------------------------------------------
  // MediaPipe Face Landmarker 로드 (CDN 동적 import)
  // -------------------------------------------------------------------------
  var landmarkerPromise = null;

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error("TIMEOUT")); }, ms);
      promise.then(
        function (v) { clearTimeout(timer); resolve(v); },
        function (e) { clearTimeout(timer); reject(e); }
      );
    });
  }

  function loadFaceLandmarker() {
    if (landmarkerPromise) return landmarkerPromise;
    landmarkerPromise = (function () {
      var loader = (async function () {
        var vision = await import(VISION_ESM);
        var fileset = await vision.FilesetResolver.forVisionTasks(VISION_WASM);
        var opts = {
          runningMode: "IMAGE",
          numFaces: 2,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        };
        try {
          return await vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
            runningMode: opts.runningMode,
            numFaces: opts.numFaces,
            minFaceDetectionConfidence: opts.minFaceDetectionConfidence,
            minFacePresenceConfidence: opts.minFacePresenceConfidence,
            minTrackingConfidence: opts.minTrackingConfidence
          });
        } catch (gpuErr) {
          // GPU(WebGL) 델리게이트를 못 쓰는 환경에서는 CPU로 다시 시도
          return await vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
            runningMode: opts.runningMode,
            numFaces: opts.numFaces,
            minFaceDetectionConfidence: opts.minFaceDetectionConfidence,
            minFacePresenceConfidence: opts.minFacePresenceConfidence,
            minTrackingConfidence: opts.minTrackingConfidence
          });
        }
      })();
      return withTimeout(loader, LOAD_TIMEOUT_MS);
    })();
    landmarkerPromise.catch(function () { landmarkerPromise = null; });
    return landmarkerPromise;
  }

  function detectFaces(source) {
    return loadFaceLandmarker().then(function (lm) {
      var res = lm.detect(source);
      return (res && res.faceLandmarks) ? res.faceLandmarks : [];
    });
  }

  // -------------------------------------------------------------------------
  // 이미지 준비 (브라우저 메모리 안에서만)
  // -------------------------------------------------------------------------
  function round4(v) { return Math.round(v * 10000) / 10000; }

  function makeWorkCanvas(img, maxSide) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    var ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, cw, ch);
    return { canvas: c, w: cw, h: ch };
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("BAD_IMAGE"));
      };
      img.src = url;
    });
  }

  function loadImageFromUrl(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("BAD_IMAGE")); };
      img.src = url;
    });
  }

  // -------------------------------------------------------------------------
  // 분석 실행
  // -------------------------------------------------------------------------
  function analyzeError(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  function runAnalysis(sourceCanvas, w, h, source, extraNote) {
    return detectFaces(sourceCanvas).then(function (faces) {
      if (!faces || faces.length === 0) throw analyzeError("NO_FACE");
      if (faces.length > 1) throw analyzeError("MULTI_FACE");
      var landmarks = faces[0].map(function (p) { return [round4(p.x), round4(p.y)]; });
      if (landmarks.length < 468) throw analyzeError("NO_FACE");
      var metrics = FE.computeMetrics(landmarks, w, h);
      var record = {
        v: 1,
        source: source,
        blood: state.blood,
        mbti: state.mbti || "",
        gender: state.gender,
        date: new Date().toISOString(),
        image: { w: w, h: h },
        metrics: metrics,
        landmarks: landmarks
      };
      showResultFromRecord(record, { photoCanvas: sourceCanvas, note: extraNote || "" });
    });
  }

  function handleAnalyzeError(err, opts) {
    var code = err && err.code ? err.code : "";
    if (code === "NO_FACE") {
      showError("얼굴을 찾지 못했어요. 정면을 바라보고 얼굴이 크게 나온 사진으로 다시 시도해 주세요. (모자·마스크·옆모습 사진은 인식이 어려울 수 있어요)");
    } else if (code === "MULTI_FACE") {
      showError("두 명 이상의 얼굴이 인식됐어요. 한 사람만 나온 정면 사진으로 다시 시도해 주세요.");
    } else if (code === "BAD_IMAGE") {
      showError("이미지를 불러오지 못했어요. jpg·png 형식의 사진으로 다시 시도해 주세요.");
    } else if (code === "TOO_BIG") {
      showError("사진 용량이 15MB를 넘습니다. 더 작은 사진으로 다시 시도해 주세요.");
    } else if (code === "LOAD_FAIL" || (err && err.message === "TIMEOUT")) {
      showError("분석 모듈을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요. ‘샘플 얼굴로 먼저 체험하기’는 내장된 샘플 측정값으로도 열립니다.");
    } else {
      showError("분석 중 문제가 생겼어요. 다른 사진으로 다시 시도해 주세요.");
    }
    if (opts && opts.fallback) {
      opts.fallback();
    }
  }

  function analyzeFile(file) {
    if (busy) return;
    hideMessages();
    if (!file) return;
    if (!file.type || file.type.indexOf("image/") !== 0) {
      showError("이미지 파일(jpg·png 등)만 올릴 수 있어요.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showError("사진 용량이 15MB를 넘습니다. 더 작은 사진으로 다시 시도해 주세요.");
      return;
    }
    setBusy(true, "⏳ 얼굴 특징점 478개를 분석하는 중… (사진은 브라우저 밖으로 나가지 않아요)");
    loadImageFromFile(file)
      .then(function (img) {
        var work = makeWorkCanvas(img, WORK_MAX_SIDE);
        try { img.src = ""; } catch (e) {}
        return runAnalysis(work.canvas, work.w, work.h, "photo").then(function () {
          // 분석 직후 작업 캔버스(사진 픽셀) 해제 — 결과 오버레이 캔버스에만 남고 원본은 버림
          work.canvas.width = 0;
          work.canvas.height = 0;
        });
      })
      .catch(function (err) {
        if (err && err.code) {
          handleAnalyzeError(err);
        } else {
          // detectFaces의 CDN/모델 로드 실패 (일반 Error · TIMEOUT)
          handleAnalyzeError(analyzeError("LOAD_FAIL"));
        }
      })
      .then(function () {
        setBusy(false);
        hideMessagesIfSuccess();
      });
  }

  var analysisSucceeded = false;
  function hideMessagesIfSuccess() {
    if (analysisSucceeded) {
      hideMessages();
      analysisSucceeded = false;
    }
  }

  function sampleFallbackRecord() {
    var data = window.FACE_SAMPLE_DATA;
    if (!data || !data.landmarks) return null;
    var metrics = FE.computeMetrics(data.landmarks, data.w, data.h);
    return {
      v: 1,
      source: "sample",
      blood: state.blood,
      mbti: state.mbti || "",
      gender: state.gender,
      date: new Date().toISOString(),
      image: { w: data.w, h: data.h },
      metrics: metrics,
      landmarks: data.landmarks,
      fallback: true
    };
  }

  function analyzeSample() {
    if (busy) return;
    hideMessages();
    setBusy(true, "⏳ 샘플 얼굴의 특징점 478개를 분석하는 중…");
    var sampleUrl = "sample_face.jpg";
    loadImageFromUrl(sampleUrl)
      .then(function (img) {
        var work = makeWorkCanvas(img, WORK_MAX_SIDE);
        return runAnalysis(work.canvas, work.w, work.h, "sample")
          .then(function () {
            work.canvas.width = 0;
            work.canvas.height = 0;
          })
          .catch(function (err) {
            // 샘플은 CDN 로딩 실패·검출 실패 시 내장 샘플 측정값으로 폴백
            var rec = sampleFallbackRecord();
            if (!rec) { handleAnalyzeError(err); return; }
            rec.fallback = true;
            showResultFromRecord(rec, { photoCanvas: null, note: "fallback", fallbackPhotoUrl: sampleUrl });
            showStatus("⚠️ 분석 모듈을 불러오지 못해 내장된 샘플 측정값으로 체험 결과를 열었어요.");
          });
      })
      .catch(function (err) {
        handleAnalyzeError(err, {
          fallback: function () {
            var rec = sampleFallbackRecord();
            if (!rec) return;
            rec.fallback = true;
            showResultFromRecord(rec, { photoCanvas: null, note: "fallback", fallbackPhotoUrl: sampleUrl });
          }
        });
      })
      .then(function () { setBusy(false); });
  }

  // 파일 선택 이벤트
  $("btn-upload").addEventListener("click", function () { $("face-file").click(); });
  $("btn-camera").addEventListener("click", function () { $("face-camera").click(); });
  ["face-file", "face-camera"].forEach(function (id) {
    $(id).addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      // 같은 파일을 다시 골라도 change가 오도록 값 비우기 (파일 객체는 file 변수에만 잠시 유지)
      ev.target.value = "";
      if (file) analyzeFile(file);
    });
  });
  $("btn-sample").addEventListener("click", analyzeSample);

  // -------------------------------------------------------------------------
  // 결과 렌더링
  // -------------------------------------------------------------------------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderKeywordList(keywords) {
    return keywords.map(function (k) {
      return (
        '<div class="keyword-item">' +
        '<span class="kw-label">' + esc(k.label) + "</span>" +
        '<span class="kw-body"><span class="kw-word">' + esc(k.word) + "</span>" + esc(k.line) + "</span>" +
        "</div>"
      );
    }).join("");
  }

  function renderFortunes(fortunes) {
    return fortunes.map(function (f) {
      return (
        '<div class="fortune-item">' +
        '<div class="fortune-head"><span class="fortune-name">' + esc(f.emoji + " " + f.label) + '</span><span class="fortune-score">' + f.score + "점</span></div>" +
        '<div class="fortune-bar"><div class="fortune-fill" style="width:' + f.score + '%"></div></div>' +
        "<p>" + esc(f.text) + "</p>" +
        "</div>"
      );
    }).join("");
  }

  function showResultFromRecord(record, opts) {
    opts = opts || {};
    currentRecord = record;
    saveRecord(record);
    // 다시 열 때는 사진 원본 없이도 복원되도록 수치 JSON만 저장한다.
    var result = FE.analyze(record);
    currentResult = result;
    analysisSucceeded = true;

    $("input-section").classList.add("hidden");
    $("result-section").classList.remove("hidden");
    hideMessages();

    var b = result.badge;
    var meta = result.meta;
    $("res-badge").textContent = b.emoji + " " + b.faceName + " · " + b.faceAlias;
    $("res-meta").textContent = (meta.bloodKey === "none" ? "혈액형 미입력" : b.bloodLabel) + (meta.mbtiKey && meta.mbtiKey !== "none" ? " · MBTI " + b.mbtiCode : "") + " · 성별 " + meta.genderLabel + " · " + meta.sourceLabel;
    $("res-title").textContent = b.combo;

    var sj = result.free.samjeong;
    $("res-samjeong-dom").textContent = sj.dominantLabel + " · " + sj.dominantShort;
    $("sj-upper-bar").style.width = sj.upper + "%";
    $("sj-middle-bar").style.width = sj.middle + "%";
    $("sj-lower-bar").style.width = sj.lower + "%";
    $("sj-upper-val").textContent = sj.upper + "%";
    $("sj-middle-val").textContent = sj.middle + "%";
    $("sj-lower-val").textContent = sj.lower + "%";
    $("res-samjeong-note").textContent = "삼정은 상정(이마) · 중정(눈썹~코끝) · 하정(코끝~턱끝)의 세 구간 비율입니다. 이마의 발제선은 랜드마크에서 추정해 계산합니다.";

    $("res-summary").textContent = result.free.summary;
    $("res-keywords").innerHTML = renderKeywordList(result.free.keywords);

    var p = result.paid;
    $("r-ogwan-lead").textContent = "측정된 삼정 비율과 오관 특징을 부위별로 풀었습니다. 숫자는 랜드마크에서 실제로 잰 값입니다.";
    $("r-forehead-title").textContent = p.ogwan.forehead.title;
    $("r-forehead-measure").textContent = p.ogwan.forehead.measure;
    $("r-forehead-text").textContent = p.ogwan.forehead.text;
    $("r-eyes-title").textContent = p.ogwan.eyes.title;
    $("r-eyes-measure").textContent = p.ogwan.eyes.measure;
    $("r-eyes-text").textContent = p.ogwan.eyes.text;
    $("r-nose-title").textContent = p.ogwan.nose.title;
    $("r-nose-measure").textContent = p.ogwan.nose.measure;
    $("r-nose-text").textContent = p.ogwan.nose.text;
    $("r-mouth-title").textContent = p.ogwan.mouth.title;
    $("r-mouth-measure").textContent = p.ogwan.mouth.measure;
    $("r-mouth-text").textContent = p.ogwan.mouth.text;

    $("lock-preview-text").textContent = p.previewLines.join(" ");

    $("r-life-lead").textContent = p.lifeFlow.lead;
    $("r-life-early-title").textContent = p.lifeFlow.early.title;
    $("r-life-early-text").textContent = p.lifeFlow.early.text;
    $("r-life-middle-title").textContent = p.lifeFlow.middle.title;
    $("r-life-middle-text").textContent = p.lifeFlow.middle.text;
    $("r-life-late-title").textContent = p.lifeFlow.late.title;
    $("r-life-late-text").textContent = p.lifeFlow.late.text;

    $("r-fortunes").innerHTML = renderFortunes(p.fortunes);
    $("r-jobs").innerHTML = p.careerJobs.map(function (j) { return '<span class="job-chip">' + esc(j) + "</span>"; }).join("");

    $("r-synergy-title").textContent = p.synergy.title;
    $("r-synergy-text").textContent = p.synergy.text;
    var mbtiBox = $("r-synergy-mbti-box");
    if (p.synergy.mbti) {
      $("r-synergy-mbti-title").textContent = p.synergy.mbti.title;
      $("r-synergy-mbti-text").textContent = p.synergy.mbti.text;
      mbtiBox.classList.remove("hidden");
    } else {
      mbtiBox.classList.add("hidden");
      $("r-synergy-mbti-title").textContent = "";
      $("r-synergy-mbti-text").textContent = "";
    }
    $("r-habits").innerHTML = p.synergy.habits.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("");

    $("r-advice-title").textContent = p.advice2027.title;
    $("r-advice-lead").textContent = p.advice2027.lead;
    $("r-advice-tips").innerHTML = p.advice2027.tips.map(function (t) { return '<div class="tip-item">' + esc(t) + "</div>"; }).join("");

    applyLockState();

    // 오버레이 캔버스: 사진이 있으면 사진 + 측정 가이드, 없으면 측정 좌표만으로 도식
    var photoSource = opts.photoCanvas || null;
    var note = opts.note || "";
    var needSamplePhoto = !photoSource && record.source === "sample" && (opts.fallbackPhotoUrl || !record.fallback);

    function drawNow() {
      drawFaceOverlay($("face-canvas"), record, {
        photoCanvas: photoSource,
        note: note
      });
      drawShareCard($("share-card-canvas"), result, record);
      window.scrollTo({ top: 0, behavior: "auto" });
      // 분석에 쓴 작업 캔버스 참조 해제 (사진 원본 픽셀은 오버레이 캔버스 밖에 남기지 않음)
      opts.photoCanvas = null;
    }

    if (needSamplePhoto) {
      loadImageFromUrl(opts.fallbackPhotoUrl || "sample_face.jpg").then(function (img) {
        var work = makeWorkCanvas(img, WORK_MAX_SIDE);
        photoSource = work.canvas;
        drawNow();
      }).catch(function () { drawNow(); });
    } else {
      drawNow();
    }
  }

  // -------------------------------------------------------------------------
  // 얼굴 오버레이 캔버스 (랜드마크 가이드 + 삼정 구분선)
  // -------------------------------------------------------------------------
  var FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10];
  var EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263];
  var EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33];
  var LIPS_OUT = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 61];
  var BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
  var BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
  var NOSE_BRIDGE = [168, 6, 197, 195, 5, 4];
  var NOSE_BASE = [98, 97, 2, 326, 327];

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawFaceOverlay(canvas, record, opts) {
    opts = opts || {};
    var S = 720;
    canvas.width = S;
    canvas.height = S;
    var ctx = canvas.getContext("2d");
    var landmarks = record.landmarks;
    var w = record.image.w, h = record.image.h;
    var g = FE.geometry(landmarks, w, h);
    var samj = record.metrics.samjeong;
    var hasPhoto = !!opts.photoCanvas;

    // 크롭(정사각형) 계산: 이마(추정 발제선)부터 턱까지 + 여유
    var faceW = g.maxX - g.minX;
    var span = Math.max(faceW, g.chinY - g.hairlineY);
    var side = span * 1.3;
    var cx = (g.minX + g.maxX) / 2;
    var cy = (g.hairlineY + g.chinY) / 2;
    var x0 = cx - side / 2, y0 = cy - side / 2;
    var scale = S / side;
    var u = S / 720;

    ctx.clearRect(0, 0, S, S);
    var bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, "#1a1d28");
    bg.addColorStop(1, "#0c0e14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    if (hasPhoto) {
      var photo = opts.photoCanvas;
      // 원본 사진 픽셀 크기와 record.image 크기를 맞춘다 (작업 캔버스는 같은 비율로 축소됨)
      var srcW = photo.width, srcH = photo.height;
      var kx = srcW / w, ky = srcH / h;
      var sx0 = Math.max(0, x0 * kx), sy0 = Math.max(0, y0 * ky);
      var sx1 = Math.min(srcW, (x0 + side) * kx), sy1 = Math.min(srcH, (y0 + side) * ky);
      if (sx1 > sx0 && sy1 > sy0) {
        var dx = (sx0 / kx - x0) * scale;
        var dy = (sy0 / ky - y0) * scale;
        var dw = (sx1 / kx - sx0 / kx) * scale;
        var dh = (sy1 / ky - sy0 / ky) * scale;
        ctx.drawImage(photo, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, dw, dh);
      }
    }

    // 랜드마크 → 캔버스 좌표
    function TX(v) { return (v - x0) * scale; }
    function TY(v) { return (v - y0) * scale; }
    function cxOf(i) { return TX(landmarks[i][0] * w); }
    function cyOf(i) { return TY(landmarks[i][1] * h); }

    // 도식 모드: 얼굴형 실루엣 강조
    if (!hasPhoto) {
      ctx.save();
      ctx.beginPath();
      FACE_OVAL.forEach(function (i, k) {
        if (k === 0) ctx.moveTo(cxOf(i), cyOf(i));
        else ctx.lineTo(cxOf(i), cyOf(i));
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(228, 184, 98, 0.08)";
      ctx.fill();
      ctx.restore();
    }

    // 468개 특징점 (아주 작은 점)
    ctx.save();
    ctx.fillStyle = "rgba(255, 233, 180, 0.30)";
    for (var i = 0; i < Math.min(468, landmarks.length); i++) {
      ctx.beginPath();
      ctx.arc(cxOf(i), cyOf(i), 1.3 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 주요 윤곽선
    function strokeChain(chain, width, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width * u;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      chain.forEach(function (idx, k) {
        if (k === 0) ctx.moveTo(cxOf(idx), cyOf(idx));
        else ctx.lineTo(cxOf(idx), cyOf(idx));
      });
      ctx.stroke();
      ctx.restore();
    }
    strokeChain(FACE_OVAL, 2.2, "rgba(228, 184, 98, 0.85)");
    strokeChain(EYE_L, 1.8, "rgba(255, 232, 168, 0.85)");
    strokeChain(EYE_R, 1.8, "rgba(255, 232, 168, 0.85)");
    strokeChain(LIPS_OUT, 1.8, "rgba(255, 170, 178, 0.85)");
    strokeChain(BROW_R, 1.6, "rgba(228, 184, 98, 0.7)");
    strokeChain(BROW_L, 1.6, "rgba(228, 184, 98, 0.7)");
    strokeChain(NOSE_BRIDGE, 1.5, "rgba(228, 184, 98, 0.7)");
    strokeChain(NOSE_BASE, 1.5, "rgba(228, 184, 98, 0.7)");

    // 삼정 구분선 4개 + 구간 라벨
    var leftX = TX(Math.max(g.minX - 18, x0 + 6));
    var rightX = TX(Math.min(g.maxX + 18, x0 + side - 6));
    function hline(ySrc, color) {
      var y = TY(ySrc);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 * u;
      ctx.setLineDash([10 * u, 7 * u]);
      ctx.beginPath();
      ctx.moveTo(leftX, y);
      ctx.lineTo(rightX, y);
      ctx.stroke();
      ctx.restore();
    }
    hline(g.hairlineY, "#6bc7ff");
    hline(g.browY, "#ffd27a");
    hline(g.noseTipY, "#ffd27a");
    hline(g.chinY, "#7fe3aa");

    var bands = [
      { label: "상정", pct: samj.upper, y1: g.hairlineY, y2: g.browY, color: "#6bc7ff" },
      { label: "중정", pct: samj.middle, y1: g.browY, y2: g.noseTipY, color: "#ffd27a" },
      { label: "하정", pct: samj.lower, y1: g.noseTipY, y2: g.chinY, color: "#7fe3aa" }
    ];
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    bands.forEach(function (band) {
      var yMid = TY((band.y1 + band.y2) / 2);
      var text = band.label + " " + band.pct + "%";
      ctx.font = "700 " + Math.round(21 * u) + "px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
      var tw = ctx.measureText(text).width;
      var padX = 10 * u, bh = 34 * u;
      var bx = 12 * u;
      roundRect(ctx, bx, yMid - bh / 2, tw + padX * 2, bh, 9 * u);
      ctx.fillStyle = "rgba(9, 11, 17, 0.78)";
      ctx.fill();
      ctx.strokeStyle = band.color;
      ctx.lineWidth = 1.5 * u;
      ctx.stroke();
      ctx.fillStyle = band.color;
      ctx.fillText(text, bx + padX, yMid + 1);
    });
    ctx.restore();

    // "정면 삼정 구분선" 상단 안내
    ctx.save();
    ctx.font = "600 " + Math.round(16 * u) + "px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    var badgeTxt = hasPhoto ? "MediaPipe 랜드마크 468 포인트 측정" : "저장된 측정 좌표로 다시 그린 도식";
    var bw = ctx.measureText(badgeTxt).width + 22 * u, bh2 = 30 * u;
    roundRect(ctx, 12 * u, 12 * u, bw, bh2, 8 * u);
    ctx.fillStyle = "rgba(9, 11, 17, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(228, 184, 98, 0.45)";
    ctx.lineWidth = 1.2 * u;
    ctx.stroke();
    ctx.fillStyle = "#e4b862";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeTxt, 23 * u, 12 * u + bh2 / 2 + 1);
    ctx.restore();

    // 캡션 문구
    var meta = record.meta || {};
    var caption;
    if (opts.note === "fallback") {
      caption = "분석 모듈을 불러오지 못해 내장된 샘플 측정값으로 그린 삼정 구분선입니다.";
    } else if (hasPhoto && record.source === "sample") {
      caption = "AI 생성 샘플 얼굴로 실제 측정한 삼정 구분선입니다. 내 사진도 이 브라우저 안에서만 분석됩니다.";
    } else if (hasPhoto) {
      caption = "랜드마크 478개(핵심 468개)로 잰 삼정 구분선입니다. 원본 사진은 브라우저 밖으로 전송·저장되지 않으며, 분석 직후 메모리에서 해제됩니다.";
    } else if (record.source === "sample") {
      caption = "사진은 저장되지 않아, 저장된 측정 좌표로 다시 그린 삼정 구분선입니다. (샘플 얼굴)";
    } else {
      caption = "사진은 저장되지 않아, 저장된 측정 좌표로 다시 그린 삼정 구분선입니다.";
    }
    $("canvas-caption").textContent = caption;
  }

  // -------------------------------------------------------------------------
  // 결과 카드 이미지 (공유용 720×900)
  // -------------------------------------------------------------------------
  function wrapLines(ctx, text, maxWidth) {
    var lines = [];
    var line = "";
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === "\n") { lines.push(line); line = ""; continue; }
      var test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawShareCard(canvas, result, record) {
    var W = 720, H = 1000;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext("2d");
    var b = result.badge;
    var f = result.free;
    var p = result.paid;

    // 배경
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#232637");
    bg.addColorStop(0.55, "#151823");
    bg.addColorStop(1, "#0c0e14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 테두리
    roundRect(ctx, 22, 22, W - 44, H - 44, 26);
    ctx.strokeStyle = "rgba(228, 184, 98, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#e4b862";
    ctx.font = "600 20px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    ctx.fillText("AI 관상 × 혈액형 리포트", 52, 78);

    // 조합 별칭
    ctx.fillStyle = "#f3f1ea";
    ctx.font = "700 36px 'Noto Serif KR', 'Noto Sans CJK KR', serif";
    var comboLines = wrapLines(ctx, b.combo, W - 104);
    var y = 128;
    comboLines.slice(0, 2).forEach(function (ln) { ctx.fillText(ln, 52, y); y += 46; });

    ctx.fillStyle = "#a6a9b6";
    ctx.font = "500 20px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    ctx.fillText("얼굴형 " + b.faceName + " · " + f.samjeong.dominantLabel + " (" + f.samjeong.dominantShort + ")", 52, y - 4);
    ctx.fillText("상정 " + f.samjeong.upper + "% · 중정 " + f.samjeong.middle + "% · 하정 " + f.samjeong.lower + "%", 52, y + 28);

    // 삼정 바
    var barY = y + 58;
    var bars = [
      { label: "상정", pct: f.samjeong.upper, color: "#6bc7ff" },
      { label: "중정", pct: f.samjeong.middle, color: "#ffd27a" },
      { label: "하정", pct: f.samjeong.lower, color: "#7fe3aa" }
    ];
    bars.forEach(function (bar, k) {
      var bx = 52, byy = barY + k * 34;
      ctx.fillStyle = "#a6a9b6";
      ctx.font = "600 17px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
      ctx.fillText(bar.label, bx, byy + 14);
      roundRect(ctx, bx + 56, byy, 420, 18, 9);
      ctx.fillStyle = "#101219";
      ctx.fill();
      roundRect(ctx, bx + 56, byy, Math.max(18, 420 * bar.pct / 100), 18, 9);
      ctx.fillStyle = bar.color;
      ctx.fill();
      ctx.fillStyle = "#f3f1ea";
      ctx.font = "700 17px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
      ctx.fillText(bar.pct + "%", bx + 490, byy + 15);
    });

    // 핵심 요약
    var sumY = barY + 3 * 34 + 26;
    ctx.fillStyle = "#e4b862";
    ctx.font = "700 20px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    ctx.fillText("핵심 인상기질", 52, sumY);
    ctx.fillStyle = "#f3f1ea";
    ctx.font = "500 21px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    var sumLines = wrapLines(ctx, f.summary, W - 104);
    if (sumLines.length > 6) {
      sumLines = sumLines.slice(0, 6);
      sumLines[5] = sumLines[5].slice(0, -1) + "…";
    }
    var sy = sumY + 34;
    sumLines.forEach(function (ln) { ctx.fillText(ln, 52, sy); sy += 31; });

    // 키워드 칩 3개
    var kwY = sy + 16;
    var kwX = 52;
    f.keywords.forEach(function (k) {
      ctx.font = "700 19px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
      var txt = k.word;
      var tw = ctx.measureText(txt).width + 30;
      roundRect(ctx, kwX, kwY, tw, 40, 20);
      ctx.fillStyle = "rgba(228, 184, 98, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(228, 184, 98, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#e4b862";
      ctx.fillText(txt, kwX + 15, kwY + 27);
      kwX += tw + 10;
      if (kwX > W - 180) { kwX = 52; kwY += 48; }
    });

    // 운세 4종 점수
    var fy = kwY + 74;
    ctx.fillStyle = "#e4b862";
    ctx.font = "700 20px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    ctx.fillText("운세 4종", 52, fy);
    var fx = 52, fyy = fy + 18;
    p.fortunes.forEach(function (ft, idx) {
      var col = idx % 2, row = Math.floor(idx / 2);
      var bx = 52 + col * 322, by = fyy + row * 84;
      roundRect(ctx, bx, by, 302, 72, 14);
      ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#a6a9b6";
      ctx.font = "600 18px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
      ctx.fillText(ft.label, bx + 16, by + 30);
      ctx.fillStyle = "#e4b862";
      ctx.font = "700 30px 'Noto Serif KR', 'Noto Sans CJK KR', serif";
      ctx.fillText(ft.score + "점", bx + 16, by + 60);
    });

    // 푸터
    ctx.fillStyle = "#8a8fa6";
    ctx.font = "500 16px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    ctx.fillText("내 얼굴 관상도 무료로 확인해 보세요 · plan7extra.github.io/face-reading", 52, H - 58);
    ctx.fillStyle = "#6d7287";
    ctx.font = "400 13px 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";
    ctx.fillText("전통 인상학·혈액형 성향 기반 재미·참고용 콘텐츠 · 사진은 서버에 전송·저장되지 않습니다", 52, H - 34);
  }

  // -------------------------------------------------------------------------
  // 복사 · 공유 · 결과 카드 저장
  // -------------------------------------------------------------------------
  var toast = $("share-toast");
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.add("hidden"); }, 3200);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  $("share-btn").addEventListener("click", function () {
    if (!currentResult) return;
    var text = FE.buildShareText(currentResult, shareUrl(), unlocked);
    if (navigator.share) {
      navigator.share({ title: "AI 관상 × 혈액형 리포트", text: text, url: shareUrl() }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        copyText(text).then(function (ok) { showToast(ok ? "결과가 복사되었습니다! 카톡에 붙여넣어 보내 보세요." : "복사에 실패했어요. 길게 눌러 복사해 주세요."); });
      });
      return;
    }
    copyText(text).then(function (ok) {
      showToast(ok ? "결과가 복사되었습니다! 카톡에 붙여넣어 보내 보세요." : "복사에 실패했어요. 길게 눌러 복사해 주세요.");
    });
  });

  $("card-copy-btn").addEventListener("click", function () {
    if (!currentResult || !unlocked) return;
    var text = FE.buildShareText(currentResult, shareUrl(), true);
    copyText(text).then(function (ok) {
      showToast(ok ? "리포트 전체 텍스트가 복사되었습니다!" : "복사에 실패했어요. 길게 눌러 복사해 주세요.");
    });
  });

  $("card-save-btn").addEventListener("click", function () {
    if (!currentResult || !unlocked) return;
    var canvas = $("share-card-canvas");
    function save(blobOrUrl) {
      var a = document.createElement("a");
      a.download = "face-reading-card.png";
      var isBlob = typeof blobOrUrl !== "string";
      a.href = isBlob ? URL.createObjectURL(blobOrUrl) : blobOrUrl;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (isBlob) setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      showToast("결과 카드 이미지를 저장했어요! 카톡·SNS에 공유해 보세요.");
    }
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (blob) save(blob);
        else save(canvas.toDataURL("image/png"));
      }, "image/png");
    } else {
      save(canvas.toDataURL("image/png"));
    }
  });

  // -------------------------------------------------------------------------
  // 다시 하기 · 이어보기
  // -------------------------------------------------------------------------
  function resetToInput() {
    $("result-section").classList.add("hidden");
    $("input-section").classList.remove("hidden");
    // 오버레이 캔버스에 남은 사진 픽셀도 즉시 해제
    var cv = $("face-canvas");
    cv.width = 1;
    cv.height = 1;
    currentResult = null;
    currentRecord = null;
    hideMessages();
    updateResumeButton();
    window.scrollTo({ top: 0, behavior: "auto" });
  }
  $("reset-btn").addEventListener("click", resetToInput);

  function updateResumeButton() {
    var btn = $("btn-resume");
    if (hasRecord()) btn.classList.remove("hidden");
    else btn.classList.add("hidden");
  }

  function restoreRecord(record, opts) {
    opts = opts || {};
    var done = function () {
      showResultFromRecord(record, opts);
    };
    // 샘플 기록이면 저장된 수치와 함께 동일한 샘플 사진을 다시 불러와 오버레이를 그린다.
    if (!opts.photoCanvas && record.source === "sample" && !opts.disableSamplePhoto) {
      loadImageFromUrl("sample_face.jpg").then(function (img) {
        var work = makeWorkCanvas(img, WORK_MAX_SIDE);
        opts.photoCanvas = work.canvas;
        done();
      }).catch(function () { done(); });
    } else {
      done();
    }
  }

  $("btn-resume").addEventListener("click", function () {
    var rec = loadRecord();
    if (!rec) { showError("이어볼 결과가 없어요. 사진을 올리거나 샘플로 체험해 주세요."); return; }
    restoreRecord(rec, {});
  });

  // -------------------------------------------------------------------------
  // 초기화
  // -------------------------------------------------------------------------
  (function init() {
    updateResumeButton();
    if (pendingPaidRestore) {
      var rec = loadRecord();
      if (rec && rec.metrics && rec.landmarks) {
        restoreRecord(rec, { restored: true });
      } else {
        showStatus("결제 확인 완료 — 정밀 리포트가 열렸어요. 얼굴 사진을 올리거나 ‘샘플 얼굴로 먼저 체험하기’로 결과를 볼 수 있습니다.");
      }
    }
  })();

  // 외부 검증용
  window.FaceApp = {
    PAYAPP_CONFIG: PAYAPP_CONFIG,
    requestPayment: requestPayment,
    unlockAccess: unlockAccess,
    applyLockState: applyLockState,
    PROMO_END_AT: PROMO_END_AT,
    IS_PROMO_ACTIVE: IS_PROMO_ACTIVE,
    PROMO_DDAY: PROMO_DDAY,
    analyzeSample: analyzeSample,
    analyzeFile: analyzeFile,
    restoreRecord: restoreRecord,
    getLastResult: function () { return currentResult; },
    getLastRecord: function () { return currentRecord; },
    isUnlocked: function () { return unlocked; },
    _drawFaceOverlay: drawFaceOverlay,
    _drawShareCard: drawShareCard
  };
})();
