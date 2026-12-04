(() => {
  "use strict";

  const STORAGE_KEY = "tntet2026_studio_v3";
  const FALLBACK_KEYS = ["tntet2026_ss_web_v2", "tntet2026_ss_web_v1"];

  const DATA = {
    meta: null,
    chapters: null,
    rapid: null,
    questions: null,
    qByUid: new Map(),
  };

  const DEFAULT_STATE = {
    tab: "dashboard",
    theme: "ivory",
    font: "md",
    langMode: "bilingual",
    focusMode: false,
    mobSidebarOpen: false,
    hideWelcomePopup: false,
    tourCompleted: false,
    xp: 0,
    dailyGoalMins: 30,
    soundOn: true,
    blurRecall: false,
    studyStreakDays: 1,
    dailyStats: { date: "", secs: 0, units: 0, qSolved: 0, cards: 0 },
    ebookId: "ch3_cdp",
    ebookModIdx: 0,
    ebookStepMode: true,
    ebookTopicStep: 0,
    ebookSearch: "",
    sprintDayIdx: 0,
    bankPool: "all",
    bankSubject: "All",
    bankBadge: "All",
    bankOnly: "all",
    bankSearch: "",
    bankPage: 1,
    bankFlashMode: true,
    bankFlashIdx: 0,
    bankStreak: 0,
    bankWeakUids: null,
    bankPowerUids: null,
    rapidIdx: 0,
    rapidMode: "cards",
    rapidCardIdx: 0,
    rapidCardFlipped: false,
    rapidMastered: [],
    rapidSearch: "",
    errFilterStatus: "All",
    completedModules: [],
    completedDays: [],
    bookmarks: [],
    bankAnswers: {},
    errorLog: [],
    errorSeeded: false,
    mockScores: {},
    activeExam: null,
    examResult: null,
    examReviewTab: "incorrect",
  };

  let state = loadState();
  let examTimerHandle = null;
  let pomoRunning = false;
  let pomoSecs = 25 * 60;
  let pomoHandle = null;
  let audioCtx = null;
  let lastPepIdx = -1;

  const PEP_QUOTES = [
    { tag: "☕ Coffee Wake-Up • Style A", text: "Dei **Nivetha**, sleep mode **OFF** pannu, Teacher mode **ON** pannu! Reels paaka pogadha — oru unit mudichittu po! 📚" },
    { tag: "📰 Breaking News • Style A", text: "**Breaking News:** **Nivetha** has opened the study website! Rumour has it she isn't leaving until she grabs **+50 XP** today. Prove it true! 🏆" },
    { tag: "📱 Scroll Check • Style A", text: "Phone-a summa scroll pannina TNTET pass aaguma **Nivetha**? Dec 20 pakkathula vandhuduchu — just **1 Step Card** right now, easy-aa mudiyum! 🚀" },
    { tag: "🎬 Pillow vs Exam • Style B", text: "**Your Pillow:** *'Vaa konjam thoongalam…'* | **TRB Exam Date:** *'Nivetha, Dec 20 ready-aa?'* — Winner gets the Govt Posting! 🎯" },
    { tag: "🏛️ Exam Hall Alert • Style B", text: "Exam hall-la *'Idhu engayo padicha maari irukke!'* nu muzhikama irukka, ippo just **10 minutes** padichidu **Nivetha**! 😎" },
    { tag: "🔥 Mass Punch • Style B", text: "Oru vaatti decide pannitta (**TNTET 2026 Clear** pannanum-nu), apram thookkam vara koodadhu **Nivetha**! Start with 1 Quick Check! 💪" },
    { tag: "⚡ Instant Energy • Style A", text: "Coffee kudichacha **Nivetha**? Illa-na paravala — **5-Q Brain Wakeup** potta coffee vida fast-aa thookkam odi pogum! ☕" },
    { tag: "👀 Reality Roast • Style B", text: "Neighbor aunty *'Exam enna aachu?'* nu kekkuradhukku munnadi, **Nivetha** ippo **1 Unit + 10 MCQs** lock pannanum. Vaanga start pannalam! 🎯" },
    { tag: "🚫 Sleep Ban • Style A", text: "Dear Sleep, today **Nivetha** is busy collecting **XP** and finishing Social Science. Please come back AFTER **9 PM**! 😴" },
    { tag: "🎓 Choice Check • Style A", text: "Half-hour Instagram = **0 marks**. Half-hour **TNTET Studio** = **+1 Unit & +50 XP**! Choice is yours, **Future Teacher Nivetha**! ✨" },
    { tag: "😉 Friendly Warning • Style A", text: "Warning for **Nivetha**: Leaving this site before finishing **1 topic** may cause unexpected guilt while watching YouTube Shorts! Try 2 minutes! 🌟" },
    { tag: "🏆 Final Push • Style B", text: "150 marks ore naal-la varadhu **Nivetha** — aana **today's 1 Unit** andha Government Teacher order-ukku first step! Let's conquer the next card! 🔥" },
  ];

  function openWelcomeModal(force = false) {
    const modal = document.getElementById("welcome-modal");
    if (!modal || !DATA.chapters) return;
    if (!force && (state.hideWelcomePopup || state.activeExam || sessionStorage.getItem("tntet_pep_shown"))) return;
    sessionStorage.setItem("tntet_pep_shown", "1");

    let idx = Math.floor(Math.random() * PEP_QUOTES.length);
    if (PEP_QUOTES.length > 1 && idx === lastPepIdx) idx = (idx + 1) % PEP_QUOTES.length;
    lastPepIdx = idx;
    const item = PEP_QUOTES[idx];

    const daysLeft = Math.max(0, Math.ceil((new Date("2026-12-20T09:30:00").getTime() - Date.now()) / 86400000));
    const curCh = DATA.chapters.chapters.find((c) => c.id === state.ebookId) || DATA.chapters.chapters[0];
    const curMod = curCh.modules[state.ebookModIdx] || curCh.modules[0];

    document.getElementById("pep-days-badge").textContent = `⏳ ${daysLeft} Days Left • ★ ${state.xp || 0} XP`;
    document.getElementById("pep-greeting").textContent = "👋 Hello Nivetha!";
    document.getElementById("pep-quote-text").innerHTML = fmt(item.text);
    document.getElementById("pep-quote-meta").textContent = `${item.tag} • Up next: ${curCh.chapter} — ${curMod.title}`;
    const muteBox = document.getElementById("pep-mute-startup");
    if (muteBox) muteBox.checked = Boolean(state.hideWelcomePopup);
    modal.classList.remove("hidden");
  }

  function closeWelcomeModal(openFirstGuide = false) {
    document.getElementById("welcome-modal")?.classList.add("hidden");
    if (openFirstGuide && !state.tourCompleted && !state.activeExam && state.tab === "dashboard") {
      openGuideModal();
    }
  }

  let tourStepIdx = 0;
  const TOUR_STEPS = [
    {
      sel: () => (window.innerWidth <= 900 ? '.mobile-dock [data-tab="ebook"]' : '#main-nav [data-tab="ebook"]'),
      title: "📖 Step 1: Learn Book (47 Bite-Sized Units)",
      desc: "Study 8 subjects step by step. Turn ON '👁 Recall Blur' so bold words hide until tapped, and finish each unit with its built-in ⚡ 2-Q Quick Check!",
    },
    {
      sel: () => (window.innerWidth <= 900 ? '.mobile-dock [data-tab="bank"]' : '#main-nav [data-tab="bank"]'),
      title: "⚡ Step 2: Practice & 10-Q Power Drill",
      desc: "Solve 1,663 verified Qs 1 card at a time (use keys 1–4 on laptop), filter by 2019 / 2023 / 2026 papers, or hit ⚡ Power 10 whenever drowsiness hits!",
    },
    {
      sel: () => (window.innerWidth <= 900 ? '.mobile-dock [data-tab="rapid"]' : '#main-nav [data-tab="rapid"]'),
      title: "🗂️ Step 3: Flash Cards, Mocks & Error Log",
      desc: "Flip 211 rapid cards (+10 XP each), take 6 timed 150-Q Mocks with 'Mark as Guess', and re-attempt tricky mistakes saved inside Error Log.",
    },
    {
      sel: () => "#btn-display-settings",
      title: "🎨 Step 4: Eye Comfort (Aa) & Backup",
      desc: "Tap Aa top-right anytime for Night / Sepia / Mint / Ivory themes, font sizes, EN / தமிழ் filter, sound chimes, Focus Mode (F), or Export Backup!",
    },
  ];

  function openGuideModal() {
    closeWelcomeModal(false);
    closePopover();
    document.getElementById("guide-modal")?.classList.remove("hidden");
  }

  function closeGuideModal(markCompleted = false) {
    document.getElementById("guide-modal")?.classList.add("hidden");
    if (markCompleted && !state.tourCompleted) {
      state.tourCompleted = true;
      saveState();
      if (state.tab === "dashboard") renderDashboard(document.getElementById("app-root"));
    }
  }

  function clearTourHighlight() {
    document.querySelectorAll(".tour-highlight").forEach((el) => el.classList.remove("tour-highlight"));
  }

  function endGuidedTour(markDone = true) {
    clearTourHighlight();
    document.getElementById("tour-bubble")?.classList.add("hidden");
    if (markDone) {
      state.tourCompleted = true;
      saveState();
      if (state.tab === "dashboard") renderDashboard(document.getElementById("app-root"));
      playChime("win");
      toast("You're all set! Pick your first unit and stay in your flow.");
    }
  }

  function startGuidedTour(idx = 0) {
    closeGuideModal(false);
    closeWelcomeModal(false);
    closePopover();
    if (idx >= TOUR_STEPS.length) {
      endGuidedTour(true);
      return;
    }
    tourStepIdx = Math.max(0, idx);
    clearTourHighlight();

    const step = TOUR_STEPS[tourStepIdx];
    const target = document.querySelector(step.sel());
    if (target) {
      target.classList.add("tour-highlight");
      target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
    document.getElementById("tour-step-badge").textContent = `Step ${tourStepIdx + 1} of ${TOUR_STEPS.length}`;
    document.getElementById("tour-title").textContent = step.title;
    document.getElementById("tour-desc").textContent = step.desc;
    const prevBtn = document.getElementById("tour-prev-btn");
    const nextBtn = document.getElementById("tour-next-btn");
    if (prevBtn) prevBtn.disabled = tourStepIdx === 0;
    if (nextBtn) nextBtn.textContent = tourStepIdx === TOUR_STEPS.length - 1 ? "Finish & Study 🎉" : "Next →";
    document.getElementById("tour-bubble")?.classList.remove("hidden");
  }

  function todayKey(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function ensureTodayStats() {
    const today = todayKey(0);
    const ds = state.dailyStats || { date: "", secs: 0, units: 0, qSolved: 0, cards: 0 };
    if (ds.date !== today) {
      if (ds.date === todayKey(-1) && (ds.secs >= 60 || ds.qSolved > 0 || ds.units > 0 || ds.cards > 0)) {
        state.studyStreakDays = (state.studyStreakDays || 1) + 1;
      } else if (ds.date && ds.date !== todayKey(-1)) {
        state.studyStreakDays = 1;
      }
      state.dailyStats = { date: today, secs: 0, units: 0, qSolved: 0, cards: 0 };
      saveState();
    }
  }

  function playChime(kind) {
    if (!state.soundOn) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const notes = kind === "win" ? [523.25, 659.25, 783.99] : kind === "bad" ? [246.94] : [587.33, 739.99];
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const t0 = audioCtx.currentTime + idx * 0.065;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(kind === "bad" ? 0.025 : 0.045, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.24);
      });
    } catch (_) {
      /* ignore audio autoplay blocks */
    }
  }

  function updateXpBadge() {
    const el = document.getElementById("xp-badge-label");
    if (el) el.textContent = `★ ${state.xp || 0} XP`;
  }

  function awardXp(pts, msg = "", soundKind = "ok") {
    state.xp = (state.xp || 0) + pts;
    updateXpBadge();
    if (soundKind) playChime(soundKind);
    if (msg) toast(`${msg} (+${pts} XP)`);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
        || FALLBACK_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.theme === "light" || parsed.theme === "paper") parsed.theme = "ivory";
        if (parsed.theme === "sepia") parsed.theme = "cream";
        if (parsed.theme === "sage") parsed.theme = "mint";
        if (parsed.theme === "dark") parsed.theme = "night";
        return { ...DEFAULT_STATE, ...parsed };
      }
    } catch (_) {
      /* ignore corrupt storage */
    }
    return { ...DEFAULT_STATE };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      /* ignore quota */
    }
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmt(str) {
    let s = esc(str);
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>");
    s = s.replace(/(^|[^*])\*(?=[^\s*])([^*<\n]*?[^\s*])\*(?!\*)/g, "$1<u><i>$2</i></u>");
    s = s.replace(/(^|[^*])\*([A-Za-z0-9])\*(?!\*)/g, "$1<u><i>$2</i></u>");
    return s.replace(/\n/g, "<br>");
  }

  function formatStudyBody(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    let parts = [];
    if (raw.includes("•")) {
      parts = raw.split(/\s*•\s*/).filter((x) => x.trim().length > 0);
    } else if (raw.includes("\n")) {
      parts = raw.split(/\n+/).filter((x) => x.trim().length > 0);
    } else if (/\s\d+\)\s/.test(raw) && raw.length > 200) {
      parts = raw.split(/\s+(?=\d+\)\s)/).filter((x) => x.trim().length > 0);
    }
    if (parts.length > 1) {
      const lis = parts
        .map((item) => {
          const clean = item.trim();
          const colonIdx = clean.indexOf(":");
          if (colonIdx > 2 && colonIdx < 68 && !clean.slice(0, colonIdx).includes("http")) {
            return `<li><b>${fmt(clean.slice(0, colonIdx + 1))}</b> ${fmt(clean.slice(colonIdx + 1).trim())}</li>`;
          }
          return `<li>${fmt(clean)}</li>`;
        })
        .join("");
      return `<ul class="study-bullets">${lis}</ul>`;
    }
    return `<p style="margin:0;">${fmt(raw)}</p>`;
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function applyThemeAndPrefs() {
    const validThemes = new Set(["ivory", "cream", "mint", "night"]);
    if (!validThemes.has(state.theme)) state.theme = "ivory";
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-font", state.font);
    document.body.classList.toggle("focus-mode", Boolean(state.focusMode));

    const metaColor = state.theme === "night" ? "#131416" : state.theme === "mint" ? "#E7F0EA" : state.theme === "cream" ? "#EFE4CE" : "#F7F4EC";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", metaColor);

    document.getElementById("btn-exit-focus")?.classList.toggle("hidden", !state.focusMode);
    document.getElementById("btn-focus-mode")?.classList.toggle("active", Boolean(state.focusMode));

    document.querySelectorAll("[data-set-theme]").forEach((b) => b.classList.toggle("active", b.dataset.setTheme === state.theme));
    document.querySelectorAll("[data-font]").forEach((b) => b.classList.toggle("active", b.dataset.font === state.font));
    document.querySelectorAll("[data-global-lang]").forEach((b) => b.classList.toggle("active", b.dataset.globalLang === state.langMode));
    document.querySelectorAll("[data-sound]").forEach((b) => b.classList.toggle("active", (b.dataset.sound === "on") === Boolean(state.soundOn)));
    document.querySelectorAll("[data-daily-goal]").forEach((b) => b.classList.toggle("active", Number(b.dataset.dailyGoal) === Number(state.dailyGoalMins || 30)));
    updateXpBadge();
  }

  function setTopProgress(pct) {
    const line = document.getElementById("top-progress-line");
    if (line) line.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  }

  function badgeMeta(type) {
    switch (type) {
      case "final": return { cls: "badge-final", label: "Final Key PYQ" };
      case "tentative": return { cls: "badge-tentative", label: "2023 Paper (Tentative Matched)" };
      case "override": return { cls: "badge-override", label: "2023 Audited Override" };
      case "memory": return { cls: "badge-memory", label: "Jul 2026 Memory-Based" };
      case "mock": return { cls: "badge-mock", label: "Practice / Mock" };
      default: return { cls: "badge-bank", label: "Audited Bank" };
    }
  }

  function isAnswerCorrect(q, picked) {
    if (!picked) return false;
    if (q.pool === "2019_pyq" && q.qno === 121) return ["A", "B", "C"].includes(picked);
    return picked === q.ans;
  }

  function chapterToPracticeSubject(chId) {
    const map = {
      ch3_cdp: "CDP",
      ch4_tamil: "Tamil",
      ch5_english: "English",
      ch6a_history: "History",
      ch6b_geography: "Geography",
      ch6c_civics: "Civics",
      ch6d_economics: "Economics",
      ch6e_pedagogy: "SS Pedagogy",
    };
    return map[chId] || "All";
  }

  function seedExamplesIfNeeded() {
    if (state.errorSeeded || !DATA.meta) return;
    state.errorLog = DATA.meta.error_log_examples.map((row, idx) => ({
      id: `seed_${idx}`, uid: "", qno: row[0], subject: row[1], topic: row[2],
      myAns: row[3], correctAns: row[4], reason: row[5], revise: row[6], resolved: row[7],
    }));
    state.errorSeeded = true;
    saveState();
  }

  async function init() {
    ensureTodayStats();
    applyThemeAndPrefs();
    bindGlobalControls();
    setInterval(() => {
      if (!document.hidden && DATA.meta) {
        ensureTodayStats();
        state.dailyStats.secs = (state.dailyStats.secs || 0) + 10;
        saveState();
      }
    }, 10000);

    try {
      const [meta, chapters, rapid, questions] = await Promise.all([
        fetch("data/meta_and_audit.json").then((r) => r.json()),
        fetch("data/chapters.json").then((r) => r.json()),
        fetch("data/rapid.json").then((r) => r.json()),
        fetch("data/questions.json").then((r) => r.json()),
      ]);
      DATA.meta = meta;
      DATA.chapters = chapters;
      DATA.rapid = rapid;
      DATA.questions = questions;
      questions.questions.forEach((q) => DATA.qByUid.set(q.uid, q));
      seedExamplesIfNeeded();
      render();
      openWelcomeModal(false);
    } catch (err) {
      document.getElementById("app-root").innerHTML = `<div class="card"><h2>Could not load study files</h2>
        <p>Open via GitHub Pages URL or run <code>python -m http.server</code> in this directory.</p>
        <p style="color:var(--muted);">${esc(String(err))}</p></div>`;
    }
  }

  function switchTab(tab) {
    state.tab = tab;
    state.mobSidebarOpen = false;
    closePopover();
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closePopover() {
    const pop = document.getElementById("display-popover");
    const btn = document.getElementById("btn-display-settings");
    if (pop) pop.classList.add("hidden");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function togglePomo() {
    const lbl = document.getElementById("pomo-label");
    const btn = document.getElementById("btn-pomo");
    if (pomoRunning) {
      pomoRunning = false;
      clearInterval(pomoHandle);
      btn.classList.remove("active");
      toast("Study timer paused");
      return;
    }
    if (pomoSecs <= 0) pomoSecs = 25 * 60;
    pomoRunning = true;
    btn.classList.add("active");
    toast("25-min Focus timer started. Look at a distant object for 20s at every break.");
    pomoHandle = setInterval(() => {
      pomoSecs = Math.max(0, pomoSecs - 1);
      const m = String(Math.floor(pomoSecs / 60)).padStart(2, "0");
      const s = String(pomoSecs % 60).padStart(2, "0");
      if (lbl) lbl.textContent = `${m}:${s}`;
      if (pomoSecs === 0) {
        pomoRunning = false;
        clearInterval(pomoHandle);
        btn.classList.remove("active");
        if (lbl) lbl.textContent = "Break";
        toast("25 min complete! Step back and rest your eyes for 2 minutes.");
      }
    }, 1000);
  }

  function bindGlobalControls() {
    document.getElementById("btn-home-logo").onclick = () => switchTab("dashboard");
    document.getElementById("btn-xp-badge")?.addEventListener("click", () => switchTab("dashboard"));
    document.getElementById("main-nav").addEventListener("click", (e) => {
      const btn = e.target.closest(".navtab");
      if (btn) switchTab(btn.dataset.tab);
    });
    document.getElementById("mobile-dock").addEventListener("click", (e) => {
      const btn = e.target.closest(".dock-btn");
      if (btn) switchTab(btn.dataset.tab);
    });

    const dispBtn = document.getElementById("btn-display-settings");
    const dispPop = document.getElementById("display-popover");
    dispBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isHidden = dispPop.classList.toggle("hidden");
      dispBtn.setAttribute("aria-expanded", String(!isHidden));
    });
    document.addEventListener("click", (e) => {
      if (!dispPop.classList.contains("hidden") && !dispPop.contains(e.target) && e.target !== dispBtn) {
        closePopover();
      }
    });

    document.querySelectorAll("[data-set-theme]").forEach((b) => {
      b.addEventListener("click", () => { state.theme = b.dataset.setTheme; applyThemeAndPrefs(); saveState(); });
    });
    document.querySelectorAll("[data-font]").forEach((b) => {
      b.addEventListener("click", () => { state.font = b.dataset.font; applyThemeAndPrefs(); saveState(); });
    });
    document.querySelectorAll("[data-global-lang]").forEach((b) => {
      b.addEventListener("click", () => { state.langMode = b.dataset.globalLang; applyThemeAndPrefs(); saveState(); render(); });
    });
    document.querySelectorAll("[data-sound]").forEach((b) => {
      b.addEventListener("click", () => {
        state.soundOn = b.dataset.sound === "on";
        applyThemeAndPrefs(); saveState();
        if (state.soundOn) playChime("ok");
      });
    });
    document.querySelectorAll("[data-daily-goal]").forEach((b) => {
      b.addEventListener("click", () => {
        state.dailyGoalMins = Number(b.dataset.dailyGoal) || 30;
        applyThemeAndPrefs(); saveState();
        if (state.tab === "dashboard") renderDashboard(document.getElementById("app-root"));
      });
    });

    document.getElementById("pop-open-pep").onclick = () => {
      closePopover();
      openWelcomeModal(true);
    };
    document.getElementById("pop-open-tour")?.addEventListener("click", openGuideModal);
    document.getElementById("pop-open-guide").onclick = () => {
      state.ebookId = "ch1_pattern";
      switchTab("ebook");
    };
    document.getElementById("pop-export").onclick = exportProgressBackup;
    document.getElementById("pop-import").onclick = () => document.getElementById("input-import-progress").click();

    const wModal = document.getElementById("welcome-modal");
    document.getElementById("pep-close-x")?.addEventListener("click", () => closeWelcomeModal(true));
    wModal?.addEventListener("click", (e) => { if (e.target === wModal) closeWelcomeModal(true); });
    document.getElementById("pep-next-quote")?.addEventListener("click", () => { playChime("ok"); openWelcomeModal(true); });
    document.getElementById("pep-open-guide")?.addEventListener("click", openGuideModal);
    document.getElementById("pep-start-read")?.addEventListener("click", () => {
      closeWelcomeModal(false);
      playChime("ok");
      if (!["ch3_cdp", "ch4_tamil", "ch5_english", "ch6a_history", "ch6b_geography", "ch6c_civics", "ch6d_economics", "ch6e_pedagogy"].includes(state.ebookId)) {
        state.ebookId = "ch3_cdp";
      }
      switchTab("ebook");
    });
    document.getElementById("pep-wakeup-quiz")?.addEventListener("click", () => {
      closeWelcomeModal(false);
      playChime("ok");
      startPowerDrill(5);
    });
    document.getElementById("pep-mute-startup")?.addEventListener("change", (e) => {
      state.hideWelcomePopup = Boolean(e.target.checked);
      saveState();
      toast(state.hideWelcomePopup ? "Startup popup paused (reopen anytime from Aa -> Pep Talk)." : "Startup pep-talk re-enabled!");
    });

    const gModal = document.getElementById("guide-modal");
    document.getElementById("guide-close-x")?.addEventListener("click", () => closeGuideModal(true));
    document.getElementById("btn-close-guide-ok")?.addEventListener("click", () => closeGuideModal(true));
    gModal?.addEventListener("click", (e) => { if (e.target === gModal) closeGuideModal(true); });
    document.getElementById("btn-start-tour")?.addEventListener("click", () => startGuidedTour(0));
    document.getElementById("tour-prev-btn")?.addEventListener("click", () => startGuidedTour(tourStepIdx - 1));
    document.getElementById("tour-next-btn")?.addEventListener("click", () => startGuidedTour(tourStepIdx + 1));
    document.getElementById("tour-skip-btn")?.addEventListener("click", () => endGuidedTour(true));

    const toggleFocus = () => {
      state.focusMode = !state.focusMode;
      closePopover();
      applyThemeAndPrefs();
      saveState();
    };
    document.getElementById("btn-focus-mode").onclick = toggleFocus;
    document.getElementById("btn-exit-focus").onclick = toggleFocus;
    document.getElementById("btn-pomo").onclick = togglePomo;

    document.getElementById("input-import-progress").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (Array.isArray(parsed.completedModules)) state.completedModules = parsed.completedModules;
          if (Array.isArray(parsed.completedDays)) state.completedDays = parsed.completedDays;
          if (Array.isArray(parsed.bookmarks)) state.bookmarks = parsed.bookmarks;
          if (Array.isArray(parsed.rapidMastered)) state.rapidMastered = parsed.rapidMastered;
          if (Array.isArray(parsed.errorLog)) { state.errorLog = parsed.errorLog; state.errorSeeded = true; }
          if (parsed.mockScores && typeof parsed.mockScores === "object") state.mockScores = parsed.mockScores;
          saveState();
          render();
          toast("Study progress restored!");
        } catch {
          toast("Invalid backup JSON file.");
        }
      };
      reader.readAsText(file);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closeWelcomeModal(false); closeGuideModal(false); endGuidedTour(false); closePopover(); return; }
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "f" || e.key === "F") toggleFocus();
      else if (state.tab === "ebook" && state.ebookStepMode) {
        if (e.key === "ArrowLeft") document.getElementById("btn-tstep-prev")?.click();
        else if (e.key === "ArrowRight") document.getElementById("btn-tstep-next")?.click();
      } else if (state.tab === "bank" && state.bankFlashMode) {
        if (e.key === "ArrowLeft") document.getElementById("fc-prev")?.click();
        else if (e.key === "ArrowRight") document.getElementById("fc-next")?.click();
        else if (["1", "2", "3", "4"].includes(e.key)) {
          document.querySelectorAll(".q-card .opt-btn[data-opt]")[Number(e.key) - 1]?.click();
        }
      } else if (state.tab === "rapid" && state.rapidMode === "cards") {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); document.getElementById("rapid-card-box")?.click(); }
        else if (e.key === "ArrowLeft") document.getElementById("rc-prev")?.click();
        else if (e.key === "ArrowRight") document.getElementById("rc-next")?.click();
      } else if (state.tab === "mock" && state.activeExam) {
        if (e.key === "ArrowLeft") document.getElementById("ex-prev")?.click();
        else if (e.key === "ArrowRight") document.getElementById("ex-next")?.click();
        else if (["1", "2", "3", "4"].includes(e.key)) {
          document.querySelectorAll(".q-card .exam-opt")[Number(e.key) - 1]?.click();
        }
      }
    });
  }

  function exportProgressBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      completedModules: state.completedModules,
      completedDays: state.completedDays,
      bookmarks: state.bookmarks,
      rapidMastered: state.rapidMastered,
      errorLog: state.errorLog,
      mockScores: state.mockScores,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tntet2026_progress_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Backup downloaded!");
  }

  function render() {
    if (examTimerHandle) { clearInterval(examTimerHandle); examTimerHandle = null; }
    document.querySelectorAll(".navtab").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));
    document.querySelectorAll(".dock-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));

    const root = document.getElementById("app-root");
    if (state.tab === "dashboard") renderDashboard(root);
    else if (state.tab === "ebook") renderEbook(root);
    else if (state.tab === "bank") renderBank(root);
    else if (state.tab === "mock") renderMock(root);
    else if (state.tab === "rapid") renderRapid(root);
    else if (state.tab === "tracker") renderTracker(root);
  }

  /* ------------------------------------------------------------------
   * 1. HOME / VISUAL SUBJECT COURSE STUDIO
   * ------------------------------------------------------------------ */
  const SUBJECT_META = [
    { icon: "🧠", cls: "subj-0" },
    { icon: "📜", cls: "subj-1" },
    { icon: "📘", cls: "subj-2" },
    { icon: "🏛️", cls: "subj-3" },
    { icon: "🌍", cls: "subj-4" },
    { icon: "⚖️", cls: "subj-5" },
    { icon: "📊", cls: "subj-6" },
    { icon: "🧭", cls: "subj-7" },
  ];

  function startPowerDrill(targetCount = 10) {
    const count = Number(targetCount) || 10;
    const all = DATA.questions.questions;
    const subjects = ["CDP", "Tamil", "English", "History", "Geography", "Civics", "Economics", "SS Pedagogy"]
      .sort(() => Math.random() - 0.5);
    const picked = [];
    const used = new Set();
    subjects.forEach((subj) => {
      if (picked.length >= count) return;
      const pool = all.filter((q) => q.subject === subj && !state.bankAnswers[q.uid]);
      const src = pool.length ? pool : all.filter((q) => q.subject === subj);
      if (src.length) {
        const chosen = src[Math.floor(Math.random() * Math.min(src.length, 30))];
        picked.push(chosen.uid);
        used.add(chosen.uid);
      }
    });
    const extra = all.filter((q) => !used.has(q.uid) && !state.bankAnswers[q.uid]);
    while (picked.length < count && extra.length) {
      const idx = Math.floor(Math.random() * Math.min(extra.length, 40));
      picked.push(extra.splice(idx, 1)[0].uid);
    }
    state.bankPowerUids = picked;
    state.bankWeakUids = null;
    state.bankPool = "all";
    state.bankSubject = "All";
    state.bankBadge = "All";
    state.bankOnly = "all";
    state.bankSearch = "";
    state.bankFlashMode = true;
    state.bankFlashIdx = 0;
    switchTab("bank");
    toast(`⚡ ${picked.length}-Q ${count <= 5 ? "Brain Wakeup" : "Power Drill"} ready! Keep your streak alive.`);
  }

  function renderDashboard(root) {
    ensureTodayStats();
    const totalMods = DATA.chapters.chapters.reduce((s, c) => s + c.modules.length, 0);
    const doneMods = state.completedModules.length;
    const modPct = Math.round((doneMods / Math.max(1, totalMods)) * 100);
    setTopProgress(modPct);

    const curCh = DATA.chapters.chapters.find((c) => c.id === state.ebookId) || DATA.chapters.chapters[0];
    const curMod = curCh.modules[state.ebookModIdx] || curCh.modules[0];

    const doneMocks = Object.keys(state.mockScores).filter((k) => k.startsWith("mock_")).length;
    const practicedCount = Object.keys(state.bankAnswers).length;

    const examMs = new Date("2026-12-20T09:30:00").getTime();
    const nowMs = Date.now();
    const daysLeft = Math.max(0, Math.ceil((examMs - nowMs) / 86400000));
    const ds = state.dailyStats || { secs: 0, units: 0, qSolved: 0, cards: 0 };
    const goalMins = Number(state.dailyGoalMins || 30);
    const minsToday = Math.floor((ds.secs || 0) / 60);
    const ringPct = Math.min(100, Math.round(((ds.secs || 0) / Math.max(60, goalMins * 60)) * 100));
    const dashCircum = 2 * Math.PI * 38;
    const dashOffset = dashCircum * (1 - ringPct / 100);

    const courseCardsHtml = DATA.chapters.chapters
      .map((ch, idx) => {
        const meta = SUBJECT_META[idx] || SUBJECT_META[0];
        const doneInCh = ch.modules.filter((_, i) => state.completedModules.includes(`${ch.id}:${i}`)).length;
        const pct = Math.round((doneInCh / ch.modules.length) * 100);
        const isCur = ch.id === curCh.id;
        const chShort = ch.chapter.replace("Chapter ", "Ch. ");
        return `<button type="button" class="course-card ${meta.cls}" data-open-ch="${ch.id}">
          <div class="course-top">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="course-icon" aria-hidden="true">${meta.icon}</span>
              <span class="course-chip">${esc(chShort)} • ${ch.modules.length}u</span>
            </div>
            <span style="font-size:12px;font-weight:800;color:${isCur ? "var(--subj-color)" : "var(--muted)"};white-space:nowrap;">${isCur ? "▶ " : ""}${doneInCh}/${ch.modules.length}</span>
          </div>
          <div class="course-title">${esc(ch.title)}</div>
          <div class="course-ta">${esc(ch.title_ta)}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </button>`;
      })
      .join("");

    const m1Done = (ds.units || 0) >= 1;
    const m2Done = (ds.qSolved || 0) >= 10;
    const m3Done = (ds.cards || 0) >= 5;
    const missionCompleteCount = [m1Done, m2Done, m3Done].filter(Boolean).length;

    const dayPillsHtml = DATA.meta.revision_plan_17_days
      .map((_, i) => {
        const isDone = state.completedDays.includes(i);
        const isAct = i === state.sprintDayIdx;
        return `<button type="button" class="day-pill ${isDone ? "done" : ""} ${isAct ? "active" : ""}" data-sday="${i}">
          ${isDone ? "✓ " : ""}Day ${i + 1}
        </button>`;
      })
      .join("");

    const curDay = DATA.meta.revision_plan_17_days[state.sprintDayIdx] || DATA.meta.revision_plan_17_days[0];
    const curDayDone = state.completedDays.includes(state.sprintDayIdx);

    root.innerHTML = `
      <section class="hero-banner">
        <div>
          <div class="hero-countdown-row">
            <span class="hero-kicker" style="margin-bottom:0;">⏳ ${daysLeft} Days to Exam • 20 Dec 2026 FN</span>
            <span class="streak-chip">🔥 ${state.studyStreakDays || 1}-Day Streak • ★ ${state.xp || 0} XP</span>
          </div>
          <h1 class="hero-title">Stay in Your Flow. Pass TNTET 2026.</h1>
          <p class="hero-sub">
            Resume <b>${esc(curCh.chapter)} — ${esc(curMod.title)}</b>, finish with the built-in 2-Q Quick Check, or jump straight into a 10-question Power Drill to stay sharp.
          </p>
          <div class="filter-bar" style="margin-bottom:0;">
            <button type="button" class="btn" id="dash-resume-book">Continue Learning →</button>
            <button type="button" class="btn accent" id="dash-power-drill">⚡ 10-Q Power Drill</button>
            <button type="button" class="btn secondary" id="dash-start-mock">${state.activeExam ? "Resume Mock" : "150-Q Mock Test"}</button>
            <button type="button" class="btn secondary" id="dash-open-guide" title="See everything inside & 4-step walkthrough">❓ Guide</button>
          </div>
        </div>
        <div class="hero-ring-card">
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 92 92">
              <circle class="ring-bg" cx="46" cy="46" r="38"></circle>
              <circle class="ring-fg" cx="46" cy="46" r="38" stroke-dasharray="${dashCircum.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle>
            </svg>
            <div class="ring-center">
              <strong style="font-size:19px;color:var(--primary);">${ringPct}%</strong>
              <span style="font-size:10.5px;color:var(--muted);font-weight:700;">TODAY</span>
            </div>
          </div>
          <div style="font-size:13px;font-weight:700;color:var(--text);">${minsToday} / ${goalMins} min Daily Goal</div>
          <div style="font-size:12px;color:var(--muted);margin-top:4px;"><b>${doneMods}/${totalMods}</b> Units • <b>${practicedCount}</b> Qs • <b>${doneMocks}/6</b> Mocks</div>
        </div>
      </section>

      ${!state.tourCompleted ? `<div class="onboarding-strip">
        <div style="flex:1;min-width:220px;">
          <b>🧭 First time visiting, Nivetha?</b>
          <div style="font-size:13px;color:var(--text-soft);">Take 30 seconds to see what's inside (Learn Book, Recall Blur, 1,663 PYQs, 6 Mocks, Flash Cards &amp; Night Mode).</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn secondary" id="onb-open-guide" style="padding:7px 13px;font-size:13px;">❓ Visual Guide</button>
          <button type="button" class="btn" id="onb-start-tour" style="padding:7px 13px;font-size:13px;">🚀 4-Step Tour →</button>
          <button type="button" class="btn secondary" id="onb-dismiss" style="padding:7px 11px;font-size:12.5px;">Dismiss</button>
        </div>
      </div>` : ""}

      <section class="mission-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <h2 style="margin:0;font-size:1.12em;">Today's 3-Step Anti-Sleep Flow (${missionCompleteCount}/3)</h2>
            <span class="section-sub">Read → Test → Recall keeps your brain active and moving forward</span>
          </div>
          ${missionCompleteCount === 3 ? `<span class="badge badge-final">🎉 Daily Mission Complete!</span>` : ""}
        </div>
        <div class="mission-grid">
          <button type="button" class="mission-item ${m1Done ? "done" : ""}" id="mis-read">
            <div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;opacity:0.8;">Step 1 • Learn Book</div>
              <div style="font-weight:700;">Finish 1 Study Unit (${Math.min(1, ds.units || 0)}/1)</div>
            </div>
            <span class="mission-check">${m1Done ? "✓" : "1"}</span>
          </button>
          <button type="button" class="mission-item ${m2Done ? "done" : ""}" id="mis-quiz">
            <div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;opacity:0.8;">Step 2 • Practice</div>
              <div style="font-weight:700;">Solve 10 MCQs (${Math.min(10, ds.qSolved || 0)}/10)</div>
            </div>
            <span class="mission-check">${m2Done ? "✓" : "2"}</span>
          </button>
          <button type="button" class="mission-item ${m3Done ? "done" : ""}" id="mis-cards">
            <div>
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;opacity:0.8;">Step 3 • Flash Cards</div>
              <div style="font-weight:700;">Master 5 Cards (${Math.min(5, ds.cards || 0)}/5)</div>
            </div>
            <span class="mission-check">${m3Done ? "✓" : "3"}</span>
          </button>
        </div>
      </section>

      <div class="section-hdr">
        <h2>Your 8 Subject Studios</h2>
        <span class="section-sub">Color-coded bilingual modules with instant unit Quick Checks</span>
      </div>
      <div class="course-grid">${courseCardsHtml}</div>

      <div class="section-hdr" style="margin-top:28px;">
        <h2>17-Day Revision Sprint</h2>
        <span class="section-sub">${state.completedDays.length} of 17 days checked off</span>
      </div>
      <div class="card">
        <div class="day-pills">${dayPillsHtml}</div>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
          <div style="flex:1;min-width:240px;">
            <div class="chapter-kicker">${fmt(curDay[0])}</div>
            <h3 style="margin:4px 0 8px;">${fmt(curDay[1])}</h3>
            <p style="margin:0 0 8px;color:var(--text-soft);"><b>Today's Plan:</b> ${fmt(curDay[2])}</p>
            <p style="margin:0;color:var(--muted);font-size:0.92em;"><b>Verification:</b> ${fmt(curDay[3])}</p>
          </div>
          <button type="button" class="btn ${curDayDone ? "success" : "secondary"}" id="btn-toggle-sprint-day">
            ${curDayDone ? "✓ Day Completed" : `Mark Day ${state.sprintDayIdx + 1} Done (+30 XP)`}
          </button>
        </div>
      </div>

      <div style="text-align:center;color:var(--muted);font-size:13px;margin-top:16px;">
        150/150 is an aspirational study target rather than guaranteed • Confirm Hall Ticket on trb.tn.gov.in •
        <a href="#" id="foot-open-audit">Official Blueprint, Sources &amp; Audit Verdict</a>
      </div>
    `;

    document.getElementById("dash-resume-book").onclick = () => {
      if (!state.ebookId.startsWith("ch3") && !state.ebookId.startsWith("ch4") && !state.ebookId.startsWith("ch5") && !state.ebookId.startsWith("ch6")) {
        state.ebookId = "ch3_cdp";
      }
      switchTab("ebook");
    };
    document.getElementById("dash-power-drill").onclick = () => startPowerDrill(10);
    document.getElementById("dash-start-mock").onclick = () => switchTab("mock");
    document.getElementById("dash-open-guide").onclick = openGuideModal;
    document.getElementById("onb-open-guide")?.addEventListener("click", openGuideModal);
    document.getElementById("onb-start-tour")?.addEventListener("click", () => startGuidedTour(0));
    document.getElementById("onb-dismiss")?.addEventListener("click", () => {
      state.tourCompleted = true;
      saveState();
      renderDashboard(root);
    });
    document.getElementById("mis-read").onclick = () => switchTab("ebook");
    document.getElementById("mis-quiz").onclick = () => {
      if (!m2Done && !state.bankPowerUids) startPowerDrill(10);
      else switchTab("bank");
    };
    document.getElementById("mis-cards").onclick = () => switchTab("rapid");

    root.querySelectorAll("[data-open-ch]").forEach((card) => {
      card.onclick = () => {
        state.ebookId = card.dataset.openCh;
        state.ebookModIdx = 0;
        state.ebookTopicStep = 0;
        switchTab("ebook");
      };
    });

    root.querySelectorAll("[data-sday]").forEach((p) => {
      p.onclick = () => { state.sprintDayIdx = Number(p.dataset.sday); saveState(); renderDashboard(root); };
    });

    document.getElementById("btn-toggle-sprint-day").onclick = () => {
      const idx = state.sprintDayIdx;
      if (state.completedDays.includes(idx)) {
        state.completedDays = state.completedDays.filter((x) => x !== idx);
      } else {
        state.completedDays.push(idx);
        awardXp(30, `Day ${idx + 1} sprint complete`, "win");
      }
      saveState();
      renderDashboard(root);
    };

    document.getElementById("foot-open-audit").onclick = (e) => {
      e.preventDefault();
      state.ebookId = "ch14_audit";
      switchTab("ebook");
    };
  }

  /* ------------------------------------------------------------------
   * 2. BITE-SIZED EDITORIAL E-BOOK READER
   * ------------------------------------------------------------------ */
  function buildSpecialSections() {
    return [
      ...DATA.chapters.chapters.map((c) => ({ id: c.id, label: `${c.chapter} • ${c.title}`, chapterObj: c })),
      { id: "ch1_pattern", label: "Guide 1 • Official Pattern & Strategy" },
      { id: "ch2_syllabus", label: "Guide 2 • Syllabus Checklist" },
      { id: "ch14_audit", label: "Guide 3 • Sources & Audit Verdict" },
    ];
  }

  function renderEbook(root) {
    const sections = buildSpecialSections();
    if (!sections.some((s) => s.id === state.ebookId)) state.ebookId = "ch3_cdp";

    const searchQ = state.ebookSearch.trim().toLowerCase();
    let searchResultsHtml = "";
    if (searchQ.length >= 2) {
      const hits = [];
      DATA.chapters.chapters.forEach((ch) => {
        ch.modules.forEach((mod, mi) => {
          const blob = [mod.title, mod.summary_en, mod.summary_ta, mod.mnemonic, ...mod.points.map((p) => p.heading + " " + p.body)].join(" ").toLowerCase();
          if (blob.includes(searchQ)) hits.push({ chId: ch.id, chName: ch.chapter, mi, title: mod.title });
        });
      });
      searchResultsHtml = hits.length
        ? `<div class="card" style="max-width:70ch;margin:0 auto 14px;"><b>${hits.length} matching units:</b>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
              ${hits.slice(0, 16).map((h) => `<button type="button" class="btn secondary eb-jump" data-ch="${h.chId}" data-mi="${h.mi}">${esc(h.chName)}: ${esc(h.title.slice(0, 38))}</button>`).join("")}
            </div></div>`
        : `<div class="alert warn" style="max-width:70ch;margin:0 auto 14px;">No units matched "${esc(state.ebookSearch)}".</div>`;
    }

    const sidebarHtml = sections
      .map((s) => {
        const isAct = s.id === state.ebookId;
        let modsHtml = "";
        if (isAct && s.chapterObj) {
          modsHtml = `<div class="tree-mods">${s.chapterObj.modules
            .map((m, mi) => {
              const done = state.completedModules.includes(`${s.id}:${mi}`);
              return `<button type="button" class="tree-mod-btn ${mi === state.ebookModIdx ? "active" : ""}" data-mod="${mi}">${done ? "✓ " : ""}${esc(m.title)}</button>`;
            })
            .join("")}</div>`;
        }
        return `<div class="tree-ch">
          <button type="button" class="tree-ch-btn ${isAct ? "active" : ""}" data-sec="${s.id}">${esc(s.label)}</button>
          ${modsHtml}
        </div>`;
      })
      .join("");

    let contentHtml = "";
    if (state.ebookId === "ch1_pattern") contentHtml = renderCh1Body();
    else if (state.ebookId === "ch2_syllabus") contentHtml = renderCh2Body();
    else if (state.ebookId === "ch14_audit") contentHtml = renderCh14Body();
    else contentHtml = renderStudyModuleBody(sections.find((s) => s.id === state.ebookId));

    const currentSec = sections.find((s) => s.id === state.ebookId);

    root.innerHTML = `
      <div class="filter-bar" style="max-width:1020px;margin:0 auto 14px;">
        <input type="search" id="eb-search" class="ctrl-input" placeholder="Find topic in book (Kuyili, Article 316, புணர்ச்சி, Piaget)..." value="${esc(state.ebookSearch)}">
        <button type="button" class="btn ${state.blurRecall ? "" : "secondary"}" id="eb-blur-toggle" title="Blur bold key terms so your brain actively recalls them instead of skimming">
          ${state.blurRecall ? "👁 Recall Blur: ON" : "👁 Recall Blur"}
        </button>
        <button type="button" class="btn secondary" id="eb-step-toggle" title="Read one focused card at a time vs full scroll">
          ${state.ebookStepMode ? "Reading: Step Cards" : "Reading: Full Scroll"}
        </button>
      </div>
      ${searchResultsHtml}
      <button type="button" class="btn secondary mobile-drawer-btn" id="mob-ch-toggle">
        ${state.mobSidebarOpen ? "Close Contents ▲" : `Contents: ${esc(currentSec?.label || "Chapters")} ▼`}
      </button>
      <div class="reader-shell">
        <aside class="sidebar ${state.mobSidebarOpen ? "" : "mob-collapsed"}">${sidebarHtml}</aside>
        <section>${contentHtml}</section>
      </div>
    `;

    document.getElementById("mob-ch-toggle").onclick = () => { state.mobSidebarOpen = !state.mobSidebarOpen; renderEbook(root); };
    document.getElementById("eb-blur-toggle").onclick = () => {
      state.blurRecall = !state.blurRecall;
      saveState();
      renderEbook(root);
      if (state.blurRecall) toast("Recall Blur ON: tap or hover blurred bold terms to test your memory!");
    };
    document.getElementById("eb-step-toggle").onclick = () => {
      state.ebookStepMode = !state.ebookStepMode;
      state.ebookTopicStep = 0;
      saveState();
      renderEbook(root);
    };

    const sInput = document.getElementById("eb-search");
    sInput.oninput = () => {
      state.ebookSearch = sInput.value; saveState(); renderEbook(root);
      const r2 = document.getElementById("eb-search");
      if (r2) { r2.focus(); r2.setSelectionRange(r2.value.length, r2.value.length); }
    };

    root.querySelectorAll(".tree-ch-btn").forEach((b) => {
      b.onclick = () => {
        state.ebookId = b.dataset.sec; state.ebookModIdx = 0; state.ebookTopicStep = 0; state.mobSidebarOpen = false;
        saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });
    root.querySelectorAll(".tree-mod-btn").forEach((b) => {
      b.onclick = () => {
        state.ebookModIdx = Number(b.dataset.mod); state.ebookTopicStep = 0; state.mobSidebarOpen = false;
        saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });
    root.querySelectorAll(".eb-jump").forEach((b) => {
      b.onclick = () => {
        state.ebookId = b.dataset.ch; state.ebookModIdx = Number(b.dataset.mi); state.ebookTopicStep = 0; state.mobSidebarOpen = false;
        saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });

    bindModuleButtons(root);
  }

  function renderResponsiveTableHtml(headers, rows, caption = "") {
    const desk = `<div class="tbl-wrap resp-table-wrap"><table>
      <thead><tr>${headers.map((h) => `<th>${fmt(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${fmt(c)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;
    const mob = `<div class="fact-cards">${rows.map((r) => `<div class="fact-mini-card">${r.map((c, i) => `<div class="fact-mini-row"><div class="fact-mini-k">${fmt(headers[i] || "")}</div><div>${fmt(c)}</div></div>`).join("")}</div>`).join("")}</div>`;
    return `${caption ? `<h4 style="margin:18px 0 8px;">${fmt(caption)}</h4>` : ""}${desk}${mob}`;
  }

  function renderCh1Body() {
    const m = DATA.meta;
    setTopProgress(100);
    return `<article class="reader-article">
      <div class="chapter-kicker">Exam Reference • Chapter 1</div>
      <h1 class="reader-title">${fmt(m.notification_analysis.title)}</h1>
      ${renderResponsiveTableHtml(["Official Parameter", "Rule & Strategic Implication"], m.notification_analysis.facts)}
      <h3>1.2A Official TRB Examination Structure (30 / 30 / 30 / 60)</h3>
      ${renderResponsiveTableHtml(["Section", "Qs", "Marks", "Official Scope", "Status"], m.official_paper_allocation)}
      <div class="alert">TRB Notification No. 02/2026 fixes only the overall 30 / 30 / 30 / 60 allocation; Social Science sub-subject splits can change.</div>
      <h3>1.2B Estimated Subject-Wise Distribution (Available PYQs, N = 300)</h3>
      ${renderResponsiveTableHtml(["Sub-Subject", "2019 (60 SS Qs)", "Feb 2023 (60 SS Qs)", "Combined", "Caveat"], m.estimated_ss_distribution)}
      <h3>1.3 Observed Question Formats &amp; Cautions</h3>
      ${renderResponsiveTableHtml(["Pattern", "Verified Counts & Approach"], m.observed_pattern_cautions)}
      <h3>1.4 Flexible 180-Minute OMR Execution Guide</h3>
      ${renderResponsiveTableHtml(["Phase", "Accuracy-First Execution"], m.omr_exam_strategy)}
    </article>`;
  }

  function renderCh2Body() {
    const m = DATA.meta;
    setTopProgress(100);
    return `<article class="reader-article">
      <div class="chapter-kicker">Exam Reference • Chapter 2</div>
      <h1 class="reader-title">Official TNTET Paper II Syllabus Checklist</h1>
      <div class="alert">Core syllabus follows TN SCERT Samacheer Kalvi Classes VI–VIII, tested up to Classes XI–XII linkage depth (G.O.Ms.No.181).</div>
      ${renderResponsiveTableHtml(["Section", "Prescribed Scope", "Location"], m.syllabus_checklist)}
      <h3>Verified Official PYQ Distribution (N = 300)</h3>
      ${renderResponsiveTableHtml(["Section", "2019 Official", "Feb 2023 Official", "Share", "Clusters"], m.pyq_frequency_data)}
    </article>`;
  }

  function renderCh14Body() {
    const m = DATA.meta;
    setTopProgress(100);
    const srcRows = m.verified_sources.map((s) => `<tr><td><b>${fmt(s[0])}</b></td><td><a href="${esc(s[1])}" target="_blank" rel="noopener noreferrer">${esc(s[1])}</a></td><td>${fmt(s[2])}</td></tr>`).join("");
    return `<article class="reader-article">
      <div class="chapter-kicker">Audit Record • Chapter 14</div>
      <h1 class="reader-title">Verified Primary Sources &amp; Final Audit</h1>
      <div class="alert ok"><b>${esc(m.final_freeze_decision.status)}</b></div>
      ${renderResponsiveTableHtml(["Checkpoint", "Verified Record"], m.final_freeze_decision.summary_rows)}
      <h3>14.1 Official TRB &amp; SCERT Links</h3>
      <div class="tbl-wrap"><table><thead><tr><th>Source</th><th>Direct URL</th><th>Scope</th></tr></thead><tbody>${srcRows}</tbody></table></div>
      <h3>14.6 Validation Ledger</h3>
      ${renderResponsiveTableHtml(["Round", "Scope", "Checked", "Correction Applied", "Source", "Result"], m.validation_ledger)}
    </article>`;
  }

  function getUnitCheckQuestions(chId, mod) {
    const subj = chapterToPracticeSubject(chId);
    const pool = DATA.questions.questions.filter((q) => q.subject === subj);
    const src = pool.length ? pool : DATA.questions.questions;
    const rawWords = `${mod.title} ${mod.points.map((p) => p.heading).join(" ")}`
      .toLowerCase()
      .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !["unit", "chapter", "social", "science", "study", "tamil", "english"].includes(w));
    const keywords = [...new Set(rawWords)].slice(0, 12);
    const scored = src.map((q, idx) => {
      const hay = `${q.q_en} ${q.q_ta} ${q.source} ${q.exp}`.toLowerCase();
      let score = state.bankAnswers[q.uid] ? 0 : 1;
      keywords.forEach((kw) => { if (hay.includes(kw)) score += 3; });
      return { q, score, idx };
    });
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return scored.slice(0, 2).map((s) => s.q);
  }

  function completeModuleAndAdvance(chId, modIdx, chaptersList, root) {
    const k = `${chId}:${modIdx}`;
    const already = state.completedModules.includes(k);
    if (!already) {
      state.completedModules.push(k);
      ensureTodayStats();
      state.dailyStats.units = (state.dailyStats.units || 0) + 1;
      awardXp(25, "Unit completed", "win");
    } else {
      playChime("ok");
    }
    const chIdx = chaptersList.findIndex((c) => c.id === chId);
    const curCh = chaptersList[chIdx];
    if (curCh && modIdx + 1 < curCh.modules.length) {
      state.ebookModIdx = modIdx + 1;
    } else if (chIdx >= 0 && chIdx + 1 < chaptersList.length) {
      state.ebookId = chaptersList[chIdx + 1].id;
      state.ebookModIdx = 0;
    }
    state.ebookTopicStep = 0;
    saveState();
    renderEbook(root);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderStudyModuleBody(sec) {
    const ch = sec.chapterObj;
    const mod = ch.modules[state.ebookModIdx] || ch.modules[0];
    const modKey = `${ch.id}:${state.ebookModIdx}`;
    const isDone = state.completedModules.includes(modKey);
    const words = [mod.summary_en, mod.summary_ta, ...mod.points.map((p) => p.body)].join(" ").split(/\s+/).length;
    const readMins = Math.max(2, Math.round(words / 160));

    let summaryHtml = "";
    if (state.langMode !== "ta" && mod.summary_en) summaryHtml += `<div class="lang-box"><b>Overview (EN):</b> ${fmt(mod.summary_en)}</div>`;
    if (state.langMode !== "en" && mod.summary_ta) summaryHtml += `<div class="lang-box ta"><b>பாடச் சுருக்கம் (தமிழ்):</b> ${fmt(mod.summary_ta)}</div>`;

    const svgHtml = mod.svg ? `<div class="svg-container">${mod.svg}</div>` : "";
    const tblHtml = mod.table ? renderResponsiveTableHtml(mod.table.headers, mod.table.rows, mod.table.caption) : "";
    const mnemHtml = mod.mnemonic ? `<div class="mnemonic-card"><b>Memory Key / நினைவுச் சூத்திரம்:</b> ${fmt(mod.mnemonic)}</div>` : "";
    const extraHtml = ch.extra_table && state.ebookModIdx === ch.modules.length - 1
      ? renderResponsiveTableHtml(ch.extra_table.headers, ch.extra_table.rows, ch.extra_table.caption)
      : "";

    const hasExtras = Boolean(mod.table || mod.mnemonic || extraHtml);
    const unitQs = getUnitCheckQuestions(ch.id, mod);
    const totalContentSteps = mod.points.length + (hasExtras ? 1 : 0);
    const totalSteps = totalContentSteps + (unitQs.length ? 1 : 0);
    if (state.ebookTopicStep >= totalSteps) state.ebookTopicStep = Math.max(0, totalSteps - 1);

    const checkHtml = unitQs.length
      ? `<div class="inline-check-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <b style="color:var(--primary);">⚡ Instant Unit Quick Check (${unitQs.length} Qs)</b>
            <span style="font-size:12.5px;color:var(--muted);">Lock in what you just read (+5 XP per Q)</span>
          </div>
          ${unitQs.map((q) => renderStudyQuestionCard(q)).join("")}
        </div>
        <div class="flow-victory-banner">
          <div>
            <b>Ready for the next topic?</b>
            <div style="font-size:13px;">Mark <b>${esc(mod.title)}</b> complete (${isDone ? "already completed" : "+25 XP"}) and advance smoothly.</div>
          </div>
          <button type="button" class="btn success" id="btn-complete-next">${isDone ? "Open Next Unit →" : "Complete & Start Next Unit → (+25 XP)"}</button>
        </div>`
      : "";

    let mainLessonHtml = "";
    if (state.ebookStepMode && totalSteps > 0) {
      setTopProgress(Math.round(((state.ebookTopicStep + 1) / totalSteps) * 100));
      const dotsHtml = Array.from({ length: totalSteps }, (_, i) => {
        const isCheckDot = unitQs.length && i === totalSteps - 1;
        return `<button type="button" class="step-dot ${i === state.ebookTopicStep ? "active" : ""}" data-tstep="${i}" title="${isCheckDot ? "Quick Check" : `Card ${i + 1}`}">${isCheckDot ? "⚡" : i + 1}</button>`;
      }).join("");

      const isCheckStep = unitQs.length && state.ebookTopicStep === totalSteps - 1;
      const isExtrasStep = hasExtras && state.ebookTopicStep === mod.points.length;
      const activeContent = isCheckStep
        ? checkHtml
        : isExtrasStep
          ? `${tblHtml}${mnemHtml}${extraHtml}`
          : `<h3 class="point-heading">${fmt(mod.points[state.ebookTopicStep].heading)}</h3>${formatStudyBody(mod.points[state.ebookTopicStep].body)}`;

      mainLessonHtml = `
        ${state.ebookTopicStep === 0 ? `<div class="bilingual-grid">${summaryHtml}</div>${svgHtml}` : ""}
        <div class="topic-stepper">
          <span style="font-size:13px;font-weight:700;color:var(--text-soft);">Step ${state.ebookTopicStep + 1} of ${totalSteps}${isCheckStep ? " • Quick Check" : ""}</span>
          <div class="step-dots">${dotsHtml}</div>
        </div>
        <div class="${isCheckStep ? "" : "point-card-active"} ${state.blurRecall && !isCheckStep ? "blur-recall" : ""}">${activeContent}</div>
        <div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:14px;">
          <button type="button" class="btn secondary" id="btn-tstep-prev" ${state.ebookTopicStep === 0 ? "disabled" : ""}>← Previous Step</button>
          <button type="button" class="btn" id="btn-tstep-next" ${state.ebookTopicStep >= totalSteps - 1 ? "disabled" : ""}>${state.ebookTopicStep === totalSteps - 2 && unitQs.length ? "Take Quick Check ⚡ →" : "Next Step →"}</button>
        </div>
      `;
    } else {
      setTopProgress(Math.round(((state.ebookModIdx + 1) / ch.modules.length) * 100));
      const ptsHtml = mod.points.map((p) => `<section class="point-section"><h3 class="point-heading">${fmt(p.heading)}</h3>${formatStudyBody(p.body)}</section>`).join("");
      mainLessonHtml = `<div class="${state.blurRecall ? "blur-recall" : ""}"><div class="bilingual-grid">${summaryHtml}</div>${svgHtml}${ptsHtml}${tblHtml}${mnemHtml}${extraHtml}</div>${checkHtml}`;
    }

    const subjName = chapterToPracticeSubject(ch.id);

    return `<article class="reader-article">
      <div class="chapter-kicker">${esc(ch.chapter)} • Unit ${state.ebookModIdx + 1} of ${ch.modules.length} • ~${readMins} min read</div>
      <h1 class="reader-title">${fmt(mod.title)}</h1>
      <div class="reader-toolbar">
        <span style="font-size:13.5px;color:var(--muted);font-weight:600;">${esc(ch.title_ta)}</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn secondary" id="btn-quiz-subject" data-subj="${esc(subjName)}" style="padding:7px 12px;font-size:13px;">Quiz ${esc(subjName)} →</button>
          <button type="button" class="btn ${isDone ? "success" : "secondary"}" id="btn-toggle-mod-done" data-key="${modKey}" style="padding:7px 12px;font-size:13px;">
            ${isDone ? "✓ Unit Done" : "Mark Done"}
          </button>
        </div>
      </div>

      ${mainLessonHtml}

      <div style="display:flex;justify-content:space-between;margin-top:20px;padding-top:16px;border-top:1px solid var(--border);gap:10px;">
        <button type="button" class="btn secondary" id="btn-mod-prev" ${state.ebookModIdx === 0 ? "disabled" : ""}>← Prev Unit</button>
        <button type="button" class="btn" id="btn-mod-next" ${state.ebookModIdx >= ch.modules.length - 1 ? "disabled" : ""}>Next Unit →</button>
      </div>
    </article>`;
  }

  function bindModuleButtons(root) {
    root.querySelectorAll("[data-tstep]").forEach((b) => {
      b.onclick = () => { state.ebookTopicStep = Number(b.dataset.tstep); saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" }); };
    });
    document.getElementById("btn-tstep-prev")?.addEventListener("click", () => {
      if (state.ebookTopicStep > 0) { state.ebookTopicStep--; saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" }); }
    });
    document.getElementById("btn-tstep-next")?.addEventListener("click", () => {
      state.ebookTopicStep++; saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" });
    });

    root.querySelectorAll(".blur-recall b").forEach((el) => {
      el.addEventListener("click", () => el.classList.toggle("revealed"));
    });

    document.getElementById("btn-complete-next")?.addEventListener("click", () => {
      completeModuleAndAdvance(state.ebookId, state.ebookModIdx, DATA.chapters.chapters, root);
    });

    bindQuestionCardEvents(root, () => renderEbook(root));

    document.getElementById("btn-quiz-subject")?.addEventListener("click", (e) => {
      state.bankPool = "all"; state.bankSubject = e.currentTarget.dataset.subj;
      state.bankBadge = "All"; state.bankFlashMode = true; state.bankFlashIdx = 0; state.bankWeakUids = null; state.bankPowerUids = null;
      switchTab("bank");
    });

    document.getElementById("btn-toggle-mod-done")?.addEventListener("click", (e) => {
      const k = e.currentTarget.dataset.key;
      if (state.completedModules.includes(k)) {
        state.completedModules = state.completedModules.filter((x) => x !== k);
      } else {
        state.completedModules.push(k);
        ensureTodayStats();
        state.dailyStats.units = (state.dailyStats.units || 0) + 1;
        awardXp(25, "Unit mastered", "win");
      }
      saveState();
      renderEbook(root);
    });

    document.getElementById("btn-mod-prev")?.addEventListener("click", () => {
      if (state.ebookModIdx > 0) { state.ebookModIdx--; state.ebookTopicStep = 0; saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" }); }
    });
    document.getElementById("btn-mod-next")?.addEventListener("click", () => {
      state.ebookModIdx++; state.ebookTopicStep = 0; saveState(); renderEbook(root); window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ------------------------------------------------------------------
   * 3. ENGAGING PRACTICE QUIZ STAGE (1-CARD FOCUS BY DEFAULT)
   * ------------------------------------------------------------------ */
  function getFilteredBankQuestions() {
    let list = DATA.questions.questions;
    if (Array.isArray(state.bankWeakUids)) {
      const wSet = new Set(state.bankWeakUids);
      list = list.filter((q) => wSet.has(q.uid));
    } else if (Array.isArray(state.bankPowerUids)) {
      const pSet = new Set(state.bankPowerUids);
      list = list.filter((q) => pSet.has(q.uid));
    }
    if (state.bankPool !== "all") list = list.filter((q) => q.pool === state.bankPool);
    if (state.bankSubject !== "All") list = list.filter((q) => q.subject === state.bankSubject);
    if (state.bankBadge !== "All") list = list.filter((q) => q.badge === state.bankBadge);
    if (state.bankOnly === "bookmarks") {
      const bm = new Set(state.bookmarks);
      list = list.filter((q) => bm.has(q.uid));
    }
    const sq = state.bankSearch.trim().toLowerCase();
    if (sq) list = list.filter((q) => (q.q_en + " " + q.q_ta + " " + q.exp + " " + q.source).toLowerCase().includes(sq));
    return list;
  }

  function renderBank(root) {
    const filtered = getFilteredBankQuestions();
    const subjects = ["All", "CDP", "Tamil", "English", "History", "Geography", "Civics", "Economics", "SS Pedagogy", "Social Science"];
    const poolsOpts = [
      `<option value="all">All Pools (${DATA.questions.questions.length} Qs)</option>`,
      ...DATA.questions.pools.map((p) => `<option value="${p.id}" ${state.bankPool === p.id ? "selected" : ""}>${esc(p.title)}</option>`),
    ];

    const perPage = 15;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (state.bankPage > totalPages) state.bankPage = totalPages;
    if (state.bankFlashIdx >= filtered.length) state.bankFlashIdx = Math.max(0, filtered.length - 1);

    setTopProgress(filtered.length && state.bankFlashMode ? Math.round(((state.bankFlashIdx + 1) / filtered.length) * 100) : 0);

    let itemsHtml = "";
    if (!filtered.length) {
      itemsHtml = `<div class="alert warn">No questions match the current filters. Tap Reset to return to all questions.</div>`;
    } else if (state.bankFlashMode) {
      const q = filtered[state.bankFlashIdx];
      itemsHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;">
          <span style="font-weight:700;font-size:14px;color:var(--text-soft);">Card ${state.bankFlashIdx + 1} of ${filtered.length} ${state.bankStreak > 1 ? `• Streak: ${state.bankStreak}` : ""}</span>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn secondary" id="fc-prev" ${state.bankFlashIdx === 0 ? "disabled" : ""} style="padding:7px 14px;">← Prev</button>
            <button type="button" class="btn" id="fc-next" ${state.bankFlashIdx >= filtered.length - 1 ? "disabled" : ""} style="padding:7px 14px;">Next →</button>
          </div>
        </div>
        ${renderStudyQuestionCard(q)}
      `;
    } else {
      const slice = filtered.slice((state.bankPage - 1) * perPage, state.bankPage * perPage);
      itemsHtml = slice.map((q) => renderStudyQuestionCard(q)).join("") + renderPager(state.bankPage, totalPages);
    }

    const weakBanner = Array.isArray(state.bankWeakUids)
      ? `<div class="alert ok" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span><b>Weak-Queue Practice:</b> Solving ${filtered.length} logged mistakes. Answering right marks them Solved!</span>
          <button type="button" class="btn secondary" id="btn-exit-weak">Exit Queue</button>
        </div>`
      : Array.isArray(state.bankPowerUids)
        ? `<div class="session-banner">
            <span><b>⚡ ${filtered.length}-Q ${filtered.length <= 5 ? "Brain Wakeup" : "Power Drill"}</b> • Stay sharp with balanced questions across subjects!</span>
            <button type="button" class="btn secondary" id="btn-exit-power" style="padding:5px 11px;font-size:12.5px;">Back to Full Bank</button>
          </div>`
        : "";

    const totalAnswered = Object.keys(state.bankAnswers).length;
    const totalCorrect = Object.entries(state.bankAnswers).filter(([uid, ans]) => {
      const qq = DATA.qByUid.get(uid);
      return qq && isAnswerCorrect(qq, ans);
    }).length;
    const accPct = totalAnswered ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

    root.innerHTML = `
      <div class="quiz-stage">
        <div class="session-banner">
          <span><b>${totalAnswered}</b> Solved${totalAnswered ? ` • Accuracy: <b>${accPct}%</b>` : ""}</span>
          <span>${state.bankStreak >= 2 ? `🔥 <b>${state.bankStreak} Streak!</b>` : `Goal today: <b>${Math.min(10, state.dailyStats?.qSolved || 0)}/10 Qs</b>`}</span>
        </div>
        <div class="card" style="padding:14px 16px;">
          <div class="filter-bar">
            <select id="bk-pool" class="ctrl-select-light" style="flex:1 1 220px;">${poolsOpts.join("")}</select>
            <select id="bk-subj" class="ctrl-select-light">
              ${subjects.map((s) => `<option value="${s}" ${state.bankSubject === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
            <select id="bk-badge" class="ctrl-select-light">
              <option value="All">All Provenance</option>
              <option value="final" ${state.bankBadge === "final" ? "selected" : ""}>2019 / STC-26 Final Key</option>
              <option value="tentative" ${state.bankBadge === "tentative" ? "selected" : ""}>2023 Tentative Matched</option>
              <option value="override" ${state.bankBadge === "override" ? "selected" : ""}>2023 7 Audited Overrides</option>
              <option value="memory" ${state.bankBadge === "memory" ? "selected" : ""}>Jul 2026 Memory-Based</option>
              <option value="bank" ${state.bankBadge === "bank" ? "selected" : ""}>Ch. 8 Core Bank (300)</option>
              <option value="mock" ${state.bankBadge === "mock" ? "selected" : ""}>Mocks &amp; High Priority</option>
            </select>
          </div>
          <div class="filter-bar" style="margin-bottom:0;">
            <input type="search" id="bk-search" class="ctrl-input" placeholder="Search questions or keywords..." value="${esc(state.bankSearch)}">
            <button type="button" class="btn accent" id="bk-power-drill" style="padding:8px 12px;">⚡ Power 10</button>
            <button type="button" class="btn ${state.bankOnly === "bookmarks" ? "" : "secondary"}" id="bk-bm-only" style="padding:8px 12px;">★ Saved (${state.bookmarks.length})</button>
            <button type="button" class="btn secondary" id="bk-flash-toggle" style="padding:8px 12px;">${state.bankFlashMode ? "List View" : "1-Card Mode"}</button>
            <button type="button" class="btn secondary" id="bk-reset" style="padding:8px 12px;">Reset</button>
          </div>
        </div>
        ${weakBanner}
        ${itemsHtml}
      </div>
    `;

    document.getElementById("bk-pool").onchange = (e) => { state.bankPool = e.target.value; state.bankPowerUids = null; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root); };
    document.getElementById("bk-subj").onchange = (e) => { state.bankSubject = e.target.value; state.bankPowerUids = null; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root); };
    document.getElementById("bk-badge").onchange = (e) => { state.bankBadge = e.target.value; state.bankPowerUids = null; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root); };
    document.getElementById("bk-power-drill").onclick = () => startPowerDrill(10);
    document.getElementById("bk-bm-only").onclick = () => {
      state.bankOnly = state.bankOnly === "bookmarks" ? "all" : "bookmarks"; state.bankPowerUids = null; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root);
    };
    const bkS = document.getElementById("bk-search");
    bkS.oninput = () => {
      state.bankSearch = bkS.value; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root);
      const r2 = document.getElementById("bk-search");
      if (r2) { r2.focus(); r2.setSelectionRange(r2.value.length, r2.value.length); }
    };
    document.getElementById("bk-flash-toggle").onclick = () => { state.bankFlashMode = !state.bankFlashMode; saveState(); renderBank(root); };
    document.getElementById("bk-reset").onclick = () => {
      state.bankPool = "all"; state.bankSubject = "All"; state.bankBadge = "All"; state.bankOnly = "all";
      state.bankSearch = ""; state.bankPage = 1; state.bankFlashIdx = 0; state.bankWeakUids = null; state.bankPowerUids = null; saveState(); renderBank(root);
    };
    document.getElementById("btn-exit-weak")?.addEventListener("click", () => { state.bankWeakUids = null; saveState(); renderBank(root); });
    document.getElementById("btn-exit-power")?.addEventListener("click", () => { state.bankPowerUids = null; saveState(); renderBank(root); });
    document.getElementById("fc-prev")?.addEventListener("click", () => { if (state.bankFlashIdx > 0) { state.bankFlashIdx--; saveState(); renderBank(root); } });
    document.getElementById("fc-next")?.addEventListener("click", () => { if (state.bankFlashIdx < filtered.length - 1) { state.bankFlashIdx++; saveState(); renderBank(root); } });
    root.querySelectorAll("[data-page]").forEach((b) => {
      b.onclick = () => { state.bankPage = Number(b.dataset.page); saveState(); renderBank(root); window.scrollTo({ top: 0, behavior: "smooth" }); };
    });

    bindQuestionCardEvents(root, () => renderBank(root));
  }

  function renderPager(page, totalPages) {
    if (totalPages <= 1) return "";
    return `<div style="display:flex;justify-content:center;gap:10px;margin-top:18px;align-items:center;">
      <button type="button" class="btn secondary" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>← Prev</button>
      <span style="font-size:14px;">Page <b>${page}</b> / ${totalPages}</span>
      <button type="button" class="btn secondary" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>Next →</button>
    </div>`;
  }

  function stripOptPrefix(optText) { return String(optText || "").replace(/^[A-D]\)\s*/, ""); }

  function renderStudyQuestionCard(q) {
    const bm = badgeMeta(q.badge);
    const picked = state.bankAnswers[q.uid];
    const bookmarked = state.bookmarks.includes(q.uid);
    const showEn = state.langMode !== "ta" && q.q_en;
    const showTa = state.langMode !== "en" && q.q_ta;

    const optsHtml = q.options
      .map((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        let cls = "opt-btn";
        if (picked) {
          if (isAnswerCorrect(q, letter)) cls += " correct";
          else if (picked === letter) cls += " wrong";
        }
        return `<button type="button" class="${cls}" data-q="${q.uid}" data-opt="${letter}">
          <span class="opt-key">${letter}</span>
          <span>${fmt(stripOptPrefix(opt))}</span>
        </button>`;
      })
      .join("");

    const expHtml = picked
      ? `<div class="exp-box">
          <b>${isAnswerCorrect(q, picked) ? "✓ Spot On!" : `Answer: ${esc(q.ans)}`}</b> — ${fmt(q.exp)}
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
            ${state.tab === "bank" && state.bankFlashMode ? `<button type="button" class="btn btn-exp-next" style="font-size:12.5px;padding:6px 13px;">Next Question →</button>` : ""}
            <button type="button" class="btn secondary btn-log-err" data-q="${q.uid}" style="font-size:12.5px;padding:6px 11px;">+ Save to Error Log</button>
            <button type="button" class="btn secondary btn-clear-q" data-q="${q.uid}" style="font-size:12.5px;padding:6px 11px;">Reset Q</button>
          </div>
        </div>`
      : "";

    return `<article class="q-card" data-uid="${q.uid}">
      <div class="q-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="q-num">Q${q.qno}.</span>
          <span class="badge ${bm.cls}">${esc(q.source)}</span>
        </div>
        <button type="button" class="btn secondary btn-bm" data-q="${q.uid}" style="padding:4px 10px;font-size:12.5px;">
          ${bookmarked ? "★ Saved" : "☆ Save"}
        </button>
      </div>
      ${showEn ? `<div class="q-en">${fmt(q.q_en)}</div>` : ""}
      ${showTa ? `<div class="q-ta">${fmt(q.q_ta)}</div>` : ""}
      <div class="opts-list">${optsHtml}</div>
      ${expHtml}
    </article>`;
  }

  function bindQuestionCardEvents(container, rerender) {
    container.querySelectorAll(".opt-btn[data-q]").forEach((btn) => {
      btn.onclick = () => {
        const uid = btn.dataset.q;
        const opt = btn.dataset.opt;
        const q = DATA.qByUid.get(uid);
        const firstTry = !state.bankAnswers[uid];
        state.bankAnswers[uid] = opt;
        if (q && firstTry) {
          ensureTodayStats();
          state.dailyStats.qSolved = (state.dailyStats.qSolved || 0) + 1;
          if (isAnswerCorrect(q, opt)) {
            state.bankStreak = (state.bankStreak || 0) + 1;
            if (state.bankStreak > 0 && state.bankStreak % 5 === 0) {
              awardXp(15, `🔥 ${state.bankStreak} streak`, "win");
            } else {
              awardXp(5, "", "ok");
            }
          } else {
            state.bankStreak = 0;
            playChime("bad");
          }
        }
        if (q && Array.isArray(state.bankWeakUids) && isAnswerCorrect(q, opt)) {
          const item = state.errorLog.find((e) => e.uid === uid && !String(e.resolved).toLowerCase().startsWith("yes"));
          if (item) { item.resolved = `Yes (${new Date().toLocaleDateString()})`; toast("Weak item solved!"); }
        }
        saveState();
        rerender();
      };
    });
    container.querySelectorAll(".btn-exp-next").forEach((b) => { b.onclick = () => document.getElementById("fc-next")?.click(); });
    container.querySelectorAll(".btn-clear-q").forEach((b) => { b.onclick = () => { delete state.bankAnswers[b.dataset.q]; saveState(); rerender(); }; });
    container.querySelectorAll(".btn-bm").forEach((b) => {
      b.onclick = () => {
        const uid = b.dataset.q;
        if (state.bookmarks.includes(uid)) state.bookmarks = state.bookmarks.filter((x) => x !== uid);
        else state.bookmarks.push(uid);
        saveState(); rerender();
      };
    });
    container.querySelectorAll(".btn-log-err").forEach((b) => {
      b.onclick = () => { const q = DATA.qByUid.get(b.dataset.q); if (q) { addErrorLogItem(q, state.bankAnswers[q.uid] || "-", "Concept Gap"); toast("Added to Error Log"); } };
    });
  }

  function addErrorLogItem(q, myAns, reason) {
    if (state.errorLog.some((e) => e.uid === q.uid && !String(e.resolved).toLowerCase().startsWith("yes"))) return;
    state.errorLog.unshift({
      id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      uid: q.uid, qno: `${q.pool.toUpperCase()} Q${q.qno}`, subject: q.subject,
      topic: (q.q_en || q.q_ta || q.source).slice(0, 68), myAns: myAns || "Blank",
      correctAns: q.ans, reason: reason || "Concept Gap", revise: q.exp.slice(0, 120), resolved: "No (Re-Attempt Pending)",
    });
    saveState();
  }

  /* ------------------------------------------------------------------
   * 4. MOCK TESTS
   * ------------------------------------------------------------------ */
  function renderMock(root) {
    setTopProgress(0);
    if (state.activeExam) { renderActiveExam(root); return; }
    if (state.examResult) { renderExamScorecard(root); return; }

    const fullPools = DATA.questions.pools.filter((p) => p.is_full_exam);
    const cardsHtml = fullPools
      .map((p) => {
        const prev = state.mockScores[p.id];
        const prevBadge = prev ? `<span class="badge badge-final">Score: ${prev.total} / 150</span>` : `<span class="badge badge-tentative">Ready</span>`;
        return `<div class="card" style="max-width:68ch;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="badge ${p.id.startsWith("mock") ? "badge-mock" : p.id.includes("2019") ? "badge-final" : p.id.includes("2023") ? "badge-tentative" : "badge-bank"}">${esc(p.category)}</span>
              ${prevBadge}
            </div>
            <h3 style="margin:0 0 4px;">${esc(p.title)}</h3>
            <div style="font-size:13px;color:var(--muted);">150 Qs • 180 Mins • Track guesses separately</div>
          </div>
          <button type="button" class="btn start-exam-btn" data-pool="${p.id}">Start Test</button>
        </div>`;
      })
      .join("");

    root.innerHTML = `
      <div class="alert" style="max-width:68ch;margin:0 auto 16px;">
        <b>180-Minute Timed Exam Mode:</b> Use <b>Mark as Guess</b> on uncertain items so your scorecard separates <b>Sure Marks</b> from <b>Lucky Guesses</b>.
      </div>
      ${cardsHtml}
    `;

    root.querySelectorAll(".start-exam-btn").forEach((b) => {
      b.onclick = () => {
        state.activeExam = { poolId: b.dataset.pool, idx: 0, answers: {}, guesses: [], reviews: [], remainingSecs: 180 * 60, paused: false };
        state.examResult = null;
        saveState();
        renderMock(root);
      };
    });
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(h)}:${pad(m)}:${pad(r)}`;
  }

  function renderActiveExam(root) {
    const ex = state.activeExam;
    const qs = DATA.questions.questions.filter((q) => q.pool === ex.poolId);
    const q = qs[ex.idx] || qs[0];
    const poolInfo = DATA.questions.pools.find((p) => p.id === ex.poolId);
    const picked = ex.answers[ex.idx];
    const isGuess = ex.guesses.includes(ex.idx);
    const isRev = ex.reviews.includes(ex.idx);
    const answeredCount = Object.keys(ex.answers).length;
    setTopProgress(Math.round((answeredCount / qs.length) * 100));

    const palHtml = qs.map((item, i) => {
      let cls = "pal-btn";
      if (i === ex.idx) cls += " cur";
      if (ex.guesses.includes(i)) cls += " guess";
      else if (ex.reviews.includes(i)) cls += " rev";
      else if (ex.answers[i]) cls += " ans";
      return `<button type="button" class="${cls}" data-pidx="${i}">${item.qno}</button>`;
    }).join("");

    const optsHtml = q.options.map((opt, oi) => {
      const ltr = String.fromCharCode(65 + oi);
      return `<button type="button" class="opt-btn exam-opt ${picked === ltr ? "selected" : ""}" data-opt="${ltr}">
        <span class="opt-key">${ltr}</span><span>${fmt(stripOptPrefix(opt))}</span>
      </button>`;
    }).join("");

    root.innerHTML = `
      <div class="card" style="padding:12px 16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div><b>${esc(poolInfo?.title || ex.poolId)}</b> • Answered: <b>${answeredCount} / ${qs.length}</b></div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span id="exam-timer-val" class="timer-pill">${formatMMSS(ex.remainingSecs)}</span>
            <button type="button" class="btn secondary" id="ex-pause">${ex.paused ? "Resume" : "Pause"}</button>
            <button type="button" class="btn accent" id="ex-submit">Submit Test</button>
            <button type="button" class="btn secondary" id="ex-abort">Quit</button>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="btn secondary ex-sec" data-go="0">I. CDP (1–30)</button>
          <button type="button" class="btn secondary ex-sec" data-go="30">II. Tamil (31–60)</button>
          <button type="button" class="btn secondary ex-sec" data-go="60">III. English (61–90)</button>
          <button type="button" class="btn secondary ex-sec" data-go="90">IV. SS (91–150)</button>
        </div>
      </div>

      <div class="exam-layout">
        <div class="q-card">
          <div class="q-head">
            <span class="q-num">Question ${q.qno} of ${qs.length} (${esc(q.subject)})</span>
            <span class="badge ${badgeMeta(q.badge).cls}">${esc(q.source)}</span>
          </div>
          ${q.q_en ? `<div class="q-en">${fmt(q.q_en)}</div>` : ""}
          ${q.q_ta ? `<div class="q-ta">${fmt(q.q_ta)}</div>` : ""}
          <div class="opts-list">${optsHtml}</div>
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:16px;padding-top:12px;border-top:1px solid var(--border);">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:14px;font-weight:700;">
                <input type="checkbox" id="ex-guess-cb" ${isGuess ? "checked" : ""}> Mark as Guess
              </label>
              <button type="button" class="btn secondary" id="ex-rev-btn">${isRev ? "Unmark Review" : "Review Later"}</button>
              <button type="button" class="btn secondary" id="ex-clear-btn">Clear</button>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn secondary" id="ex-prev" ${ex.idx === 0 ? "disabled" : ""}>← Prev</button>
              <button type="button" class="btn" id="ex-next">${ex.idx < qs.length - 1 ? "Next →" : "Submit"}</button>
            </div>
          </div>
        </div>
        <aside class="palette-box">
          <b>Question Palette</b>
          <div style="font-size:12px;color:var(--muted);margin-top:4px;">
            <span style="color:var(--ok-bd);">●</span> Answered &nbsp;
            <span style="color:var(--warn-bd);">●</span> Guess &nbsp;
            <span style="color:#6d4aff;">●</span> Review
          </div>
          <div class="palette-grid">${palHtml}</div>
        </aside>
      </div>
    `;

    examTimerHandle = setInterval(() => {
      if (!state.activeExam || state.activeExam.paused) return;
      state.activeExam.remainingSecs = Math.max(0, state.activeExam.remainingSecs - 1);
      const tv = document.getElementById("exam-timer-val");
      if (tv) tv.textContent = formatMMSS(state.activeExam.remainingSecs);
      if (state.activeExam.remainingSecs % 10 === 0) saveState();
      if (state.activeExam.remainingSecs === 0) submitActiveExam(qs);
    }, 1000);

    root.querySelectorAll(".exam-opt").forEach((b) => { b.onclick = () => { ex.answers[ex.idx] = b.dataset.opt; saveState(); renderActiveExam(root); }; });
    document.getElementById("ex-guess-cb").onchange = (e) => {
      if (e.target.checked && !ex.guesses.includes(ex.idx)) ex.guesses.push(ex.idx);
      if (!e.target.checked) ex.guesses = ex.guesses.filter((x) => x !== ex.idx);
      saveState(); renderActiveExam(root);
    };
    document.getElementById("ex-rev-btn").onclick = () => {
      if (isRev) ex.reviews = ex.reviews.filter((x) => x !== ex.idx); else ex.reviews.push(ex.idx);
      saveState(); renderActiveExam(root);
    };
    document.getElementById("ex-clear-btn").onclick = () => {
      delete ex.answers[ex.idx]; ex.guesses = ex.guesses.filter((x) => x !== ex.idx); saveState(); renderActiveExam(root);
    };
    document.getElementById("ex-prev").onclick = () => { if (ex.idx > 0) { ex.idx--; saveState(); renderActiveExam(root); } };
    document.getElementById("ex-next").onclick = () => { if (ex.idx < qs.length - 1) { ex.idx++; saveState(); renderActiveExam(root); } else submitActiveExam(qs); };
    root.querySelectorAll(".ex-sec").forEach((b) => { b.onclick = () => { ex.idx = Math.min(qs.length - 1, Number(b.dataset.go)); saveState(); renderActiveExam(root); }; });
    root.querySelectorAll(".pal-btn").forEach((b) => { b.onclick = () => { ex.idx = Number(b.dataset.pidx); saveState(); renderActiveExam(root); }; });
    document.getElementById("ex-pause").onclick = () => { ex.paused = !ex.paused; saveState(); renderActiveExam(root); };
    document.getElementById("ex-submit").onclick = () => submitActiveExam(qs);
    document.getElementById("ex-abort").onclick = () => { if (confirm("Quit active test?")) { state.activeExam = null; saveState(); renderMock(root); } };
  }

  function submitActiveExam(qs) {
    if (examTimerHandle) { clearInterval(examTimerHandle); examTimerHandle = null; }
    const ex = state.activeExam;
    let total = 0, sure = 0, guessedRight = 0, cdp = 0, tamil = 0, eng = 0, ss = 0;
    const records = qs.map((q, i) => {
      const picked = ex.answers[i] || "";
      const ok = isAnswerCorrect(q, picked);
      const isG = ex.guesses.includes(i);
      if (ok) {
        total++; if (isG) guessedRight++; else sure++;
        if (q.qno <= 30) cdp++; else if (q.qno <= 60) tamil++; else if (q.qno <= 90) eng++; else ss++;
      }
      return { uid: q.uid, picked, ok, isGuess: isG };
    });

    const elapsedSecs = 180 * 60 - ex.remainingSecs;
    state.mockScores[ex.poolId] = { cdp, tamil, english: eng, ss, total, guessed: ex.guesses.length, timeSecs: elapsedSecs, date: new Date().toLocaleDateString() };
    state.examResult = { poolId: ex.poolId, cdp, tamil, english: eng, ss, total, sure, guessedRight, guessedTotal: ex.guesses.length, elapsedSecs, records };
    state.activeExam = null;
    saveState();
    render();
  }

  function renderExamScorecard(root) {
    const res = state.examResult;
    const poolInfo = DATA.questions.pools.find((p) => p.id === res.poolId);
    const wrongOrGuess = res.records.filter((r) => !r.ok || r.isGuess);
    let filtered = res.records;
    if (state.examReviewTab === "incorrect") filtered = res.records.filter((r) => !r.ok);
    else if (state.examReviewTab === "guess") filtered = res.records.filter((r) => r.isGuess);
    else if (state.examReviewTab === "correct") filtered = res.records.filter((r) => r.ok);

    const reviewHtml = filtered.map((rec) => {
      const q = DATA.qByUid.get(rec.uid);
      if (!q) return "";
      const statusTag = rec.ok ? `<span class="badge badge-final">Correct${rec.isGuess ? " (Guess)" : ""}</span>` : `<span class="badge badge-override">Wrong • Picked: ${rec.picked || "Blank"}</span>`;
      return `<article class="q-card">
        <div class="q-head"><div><span class="q-num">Q${q.qno}.</span> ${statusTag} <span class="badge ${badgeMeta(q.badge).cls}">${esc(q.subject)}</span></div></div>
        ${q.q_en ? `<div class="q-en">${fmt(q.q_en)}</div>` : ""}
        ${q.q_ta ? `<div class="q-ta">${fmt(q.q_ta)}</div>` : ""}
        <div class="opts-list">${q.options.map((o, oi) => {
          const ltr = String.fromCharCode(65 + oi);
          let cls = "opt-btn";
          if (isAnswerCorrect(q, ltr)) cls += " correct";
          else if (rec.picked === ltr && !rec.ok) cls += " wrong";
          return `<div class="${cls}"><span class="opt-key">${ltr}</span><span>${fmt(stripOptPrefix(o))}</span></div>`;
        }).join("")}</div>
        <div class="exp-box"><b>Answer: ${esc(q.ans)}</b> — ${fmt(q.exp)}</div>
      </article>`;
    }).join("");

    root.innerHTML = `
      <div class="quiz-stage">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <h2 style="margin:0;">Score: ${res.total} / ${res.records.length}</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn accent" id="sc-log-all">Save ${wrongOrGuess.length} Weak Qs to Error Log</button>
              <button type="button" class="btn secondary" id="sc-back">Back</button>
            </div>
          </div>
          <p style="margin:8px 0 0;color:var(--text-soft);">${esc(poolInfo?.title || res.poolId)} • <b>${res.sure}</b> Sure + <b>${res.guessedRight}</b> Lucky Guesses (${res.guessedTotal} marked) • CDP ${res.cdp}/30 • Tamil ${res.tamil}/30 • Eng ${res.english}/30 • SS ${res.ss}/60</p>
        </div>
        <div class="filter-bar">
          <button type="button" class="btn ${state.examReviewTab === "incorrect" ? "" : "secondary"} sc-tab" data-rt="incorrect">Wrong (${res.records.filter((r) => !r.ok).length})</button>
          <button type="button" class="btn ${state.examReviewTab === "guess" ? "" : "secondary"} sc-tab" data-rt="guess">Guesses (${res.guessedTotal})</button>
          <button type="button" class="btn ${state.examReviewTab === "correct" ? "" : "secondary"} sc-tab" data-rt="correct">Correct (${res.total})</button>
          <button type="button" class="btn ${state.examReviewTab === "all" ? "" : "secondary"} sc-tab" data-rt="all">All</button>
        </div>
        ${reviewHtml || `<div class="alert ok">Nothing in this filter!</div>`}
      </div>
    `;

    document.getElementById("sc-back").onclick = () => { state.examResult = null; saveState(); renderMock(root); };
    document.getElementById("sc-log-all").onclick = () => {
      wrongOrGuess.forEach((r) => { const q = DATA.qByUid.get(r.uid); if (q) addErrorLogItem(q, r.picked || "Blank", r.isGuess ? "Guessed" : "Concept Gap"); });
      toast(`Logged ${wrongOrGuess.length} items!`);
    };
    root.querySelectorAll(".sc-tab").forEach((b) => { b.onclick = () => { state.examReviewTab = b.dataset.rt; saveState(); renderExamScorecard(root); }; });
  }

  /* ------------------------------------------------------------------
   * 5. INTERACTIVE FLIP FLASH CARDS (RAPID REVISION)
   * ------------------------------------------------------------------ */
  function renderRapid(root) {
    const secs = DATA.rapid.sections;
    const cur = secs[state.rapidIdx] || secs[0];
    const sq = state.rapidSearch.trim().toLowerCase();
    const rows = sq ? cur.rows.filter((r) => r.join(" ").toLowerCase().includes(sq)) : cur.rows;

    if (state.rapidCardIdx >= rows.length) state.rapidCardIdx = Math.max(0, rows.length - 1);
    setTopProgress(rows.length && state.rapidMode === "cards" ? Math.round(((state.rapidCardIdx + 1) / rows.length) * 100) : 0);

    const shortSecLabel = (t) => String(t || "").replace(/,.*$/, "").split(" ").slice(0, 4).join(" ").replace(/\s*[&,\/–-]\s*$/, "");
    const tabsHtml = secs.map((s, i) => `<button type="button" class="btn ${i === state.rapidIdx ? "" : "secondary"} rp-tab" data-ri="${i}" style="font-size:12.5px;padding:6px 11px;">${esc(shortSecLabel(s.title))}</button>`).join("");

    let bodyHtml = "";
    if (!rows.length) {
      bodyHtml = `<div class="alert warn">No cards match "${esc(state.rapidSearch)}".</div>`;
    } else if (state.rapidMode === "cards") {
      const row = rows[state.rapidCardIdx];
      const cardUid = `${cur.id}:${row[0].slice(0, 28)}`;
      const isMastered = state.rapidMastered.includes(cardUid);
      const backHtml = row.slice(1).map((col, idx) => `<div style="margin-bottom:8px;"><b>${fmt(cur.headers[idx + 1] || "")}:</b> ${fmt(col)}</div>`).join("");

      const masteredInSec = cur.rows.filter((r) => state.rapidMastered.includes(`${cur.id}:${r[0].slice(0, 28)}`)).length;
      const deckDoneBanner = masteredInSec === cur.rows.length && state.rapidIdx < secs.length - 1
        ? `<div class="flow-victory-banner">
            <div><b>🎉 Deck Mastered (${masteredInSec}/${cur.rows.length})!</b> Ready for the next flash card deck?</div>
            <button type="button" class="btn success" id="rc-next-deck">Start Next Deck →</button>
          </div>`
        : "";

      bodyHtml = `
        <div class="flashcard-wrap">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;color:var(--muted);font-size:13.5px;flex-wrap:wrap;gap:6px;">
            <span><b>${esc(cur.title)}</b> • Card ${state.rapidCardIdx + 1} / ${rows.length} (Mastered: ${masteredInSec}/${cur.rows.length})</span>
            <span>${isMastered ? "✓ Mastered" : "Tap card or Space to flip"}</span>
          </div>
          <div class="flashcard ${state.rapidCardFlipped ? "flipped" : ""}" id="rapid-card-box">
            <div class="fc-side-tag">${state.rapidCardFlipped ? "Verified Fact / Answer" : fmt(cur.headers[0] || "Prompt")}</div>
            <div class="${state.rapidCardFlipped ? "fc-answer" : "fc-prompt"}">${state.rapidCardFlipped ? backHtml : fmt(row[0])}</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;flex-wrap:wrap;">
            <button type="button" class="btn secondary" id="rc-prev" ${state.rapidCardIdx === 0 ? "disabled" : ""}>← Prev</button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn secondary" id="rc-flip">Flip Card</button>
              <button type="button" class="btn ${isMastered ? "success" : ""}" id="rc-got-it">${isMastered ? "✓ Mastered" : "Got It ✓ & Next (+10 XP)"}</button>
            </div>
            <button type="button" class="btn secondary" id="rc-next" ${state.rapidCardIdx >= rows.length - 1 ? "disabled" : ""}>Next →</button>
          </div>
          ${deckDoneBanner}
        </div>
      `;
    } else {
      bodyHtml = `<div class="card"><h3 style="margin-top:0;">${esc(cur.title)} (${rows.length})</h3>${renderResponsiveTableHtml(cur.headers, rows)}</div>`;
    }

    root.innerHTML = `
      <div class="card" style="max-width:74ch;margin:0 auto 18px;">
        <div class="filter-bar">
          <input type="search" id="rp-search" class="ctrl-input" placeholder="Search ${esc(cur.title)}..." value="${esc(state.rapidSearch)}">
          <button type="button" class="btn secondary" id="rp-mode-toggle">${state.rapidMode === "cards" ? "Switch to Table" : "Switch to Flash Cards"}</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${tabsHtml}</div>
      </div>
      ${bodyHtml}
    `;

    const rpS = document.getElementById("rp-search");
    rpS.oninput = () => {
      state.rapidSearch = rpS.value; state.rapidCardIdx = 0; state.rapidCardFlipped = false; saveState(); renderRapid(root);
      const r2 = document.getElementById("rp-search");
      if (r2) { r2.focus(); r2.setSelectionRange(r2.value.length, r2.value.length); }
    };
    document.getElementById("rp-mode-toggle").onclick = () => {
      state.rapidMode = state.rapidMode === "cards" ? "table" : "cards"; saveState(); renderRapid(root);
    };
    root.querySelectorAll(".rp-tab").forEach((b) => {
      b.onclick = () => { state.rapidIdx = Number(b.dataset.ri); state.rapidCardIdx = 0; state.rapidCardFlipped = false; state.rapidSearch = ""; saveState(); renderRapid(root); };
    });

    const flipFn = () => { state.rapidCardFlipped = !state.rapidCardFlipped; saveState(); renderRapid(root); };
    document.getElementById("rapid-card-box")?.addEventListener("click", flipFn);
    document.getElementById("rc-flip")?.addEventListener("click", flipFn);
    document.getElementById("rc-prev")?.addEventListener("click", () => { if (state.rapidCardIdx > 0) { state.rapidCardIdx--; state.rapidCardFlipped = false; saveState(); renderRapid(root); } });
    document.getElementById("rc-next")?.addEventListener("click", () => { if (state.rapidCardIdx < rows.length - 1) { state.rapidCardIdx++; state.rapidCardFlipped = false; saveState(); renderRapid(root); } });
    document.getElementById("rc-got-it")?.addEventListener("click", () => {
      const row = rows[state.rapidCardIdx];
      const cardUid = `${cur.id}:${row[0].slice(0, 28)}`;
      if (!state.rapidMastered.includes(cardUid)) {
        state.rapidMastered.push(cardUid);
        ensureTodayStats();
        state.dailyStats.cards = (state.dailyStats.cards || 0) + 1;
        awardXp(10, "", "ok");
      }
      if (state.rapidCardIdx < rows.length - 1) state.rapidCardIdx++;
      state.rapidCardFlipped = false;
      saveState();
      renderRapid(root);
    });
    document.getElementById("rc-next-deck")?.addEventListener("click", () => {
      if (state.rapidIdx < secs.length - 1) {
        state.rapidIdx++;
        state.rapidCardIdx = 0;
        state.rapidCardFlipped = false;
        state.rapidSearch = "";
        saveState();
        renderRapid(root);
      }
    });
  }

  /* ------------------------------------------------------------------
   * 6. 8-COLUMN ERROR LOG & 6-MOCK TRACKER
   * ------------------------------------------------------------------ */
  function renderTracker(root) {
    setTopProgress(0);
    const mocks = DATA.questions.pools.filter((p) => p.id.startsWith("mock_"));
    const trackerRows = mocks.map((p) => {
      const s = state.mockScores[p.id];
      return [
        p.title.split(":")[0],
        s ? `${s.cdp} / 30` : "— / 30", s ? `${s.tamil} / 30` : "— / 30",
        s ? `${s.english} / 30` : "— / 30", s ? `${s.ss} / 60` : "— / 60",
        s ? `${s.total} / 150` : "— / 150", s ? String(s.guessed) : "—",
        s ? `Done ${s.date}` : "Pending",
      ];
    });

    let errs = state.errorLog;
    if (state.errFilterStatus === "Open") errs = errs.filter((e) => !String(e.resolved).toLowerCase().startsWith("yes"));
    else if (state.errFilterStatus === "Resolved") errs = errs.filter((e) => String(e.resolved).toLowerCase().startsWith("yes"));
    const weakWithUid = errs.filter((e) => e.uid && !String(e.resolved).toLowerCase().startsWith("yes"));

    const errCardsHtml = errs.map((e) => {
      const isRes = String(e.resolved).toLowerCase().startsWith("yes");
      return `<div class="fact-mini-card">
        <div class="fact-mini-row"><span class="fact-mini-k">${esc(e.qno)} • ${esc(e.subject)}</span><div><b>${fmt(e.topic)}</b></div></div>
        <div class="fact-mini-row"><span class="fact-mini-k">My Ans / Correct</span><div>${esc(e.myAns)} → <b>${esc(e.correctAns)}</b> (${esc(e.reason)})</div></div>
        <div class="fact-mini-row"><span class="fact-mini-k">Revise</span><div>${fmt(e.revise)}</div></div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button type="button" class="btn ${isRes ? "success" : "secondary"} err-toggle" data-id="${e.id}" style="padding:5px 10px;font-size:12px;">${isRes ? esc(e.resolved) : "Mark Yes"}</button>
          <button type="button" class="btn secondary err-del" data-id="${e.id}" style="padding:5px 10px;font-size:12px;">Remove</button>
        </div>
      </div>`;
    }).join("");
    const errRowsHtml = errs.map((e) => {
      const isRes = String(e.resolved).toLowerCase().startsWith("yes");
      return `<tr>
        <td><b>${esc(e.qno)}</b></td><td>${esc(e.subject)}</td><td>${fmt(e.topic)}</td>
        <td>${esc(e.myAns)}</td><td><b>${esc(e.correctAns)}</b></td><td>${esc(e.reason)}</td><td>${fmt(e.revise)}</td>
        <td>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <button type="button" class="btn ${isRes ? "success" : "secondary"} err-toggle" data-id="${e.id}" style="padding:4px 9px;font-size:12px;">${isRes ? esc(e.resolved) : "Mark Yes"}</button>
            <button type="button" class="btn secondary err-del" data-id="${e.id}" style="padding:3px 7px;font-size:11.5px;">Remove</button>
          </div>
        </td>
      </tr>`;
    }).join("");

    root.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:8px;">
          <h2 style="margin:0;">6-Mock Section Score Tracker</h2>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn secondary" id="tr-export">Export JSON</button>
            <button type="button" class="btn secondary" id="tr-import">Import JSON</button>
          </div>
        </div>
        ${renderResponsiveTableHtml(["Mock #", "CDP/30", "Tamil/30", "Eng/30", "SS/60", "Total/150", "Guesses", "Status"], trackerRows)}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:8px;">
          <h2 style="margin:0;">8-Column Practical Error Log (${state.errorLog.length})</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="err-status-filter" class="ctrl-select-light">
              <option value="All" ${state.errFilterStatus === "All" ? "selected" : ""}>All Entries</option>
              <option value="Open" ${state.errFilterStatus === "Open" ? "selected" : ""}>Open / Pending</option>
              <option value="Resolved" ${state.errFilterStatus === "Resolved" ? "selected" : ""}>Solved Yes</option>
            </select>
            ${weakWithUid.length ? `<button type="button" class="btn accent" id="err-quiz-btn">Re-Attempt ${weakWithUid.length} Open Errors</button>` : ""}
          </div>
        </div>
        <p style="margin:0 0 12px;font-size:13px;color:var(--muted);">Tip: Tap <b>+ Save to Error Log</b> below any Practice or Quick Check answer to automatically log tricky questions for re-attempting here.</p>
        <details style="margin-bottom:14px;background:var(--surface-2);padding:10px 14px;border-radius:12px;">
          <summary style="cursor:pointer;font-weight:700;">+ Add Mistake Row Manually (from OMR / PDF)</summary>
          <div class="filter-bar" style="margin-top:10px;margin-bottom:0;">
            <input id="add-qno" class="ctrl-input" style="min-width:90px;max-width:120px;" placeholder="Q. No.">
            <input id="add-subj" class="ctrl-input" style="min-width:100px;max-width:130px;" placeholder="Subject">
            <input id="add-topic" class="ctrl-input" placeholder="Topic">
            <input id="add-my" class="ctrl-input" style="min-width:70px;max-width:90px;" placeholder="My Ans">
            <input id="add-cor" class="ctrl-input" style="min-width:70px;max-width:95px;" placeholder="Correct">
            <input id="add-why" class="ctrl-input" placeholder="Reason">
            <input id="add-rev" class="ctrl-input" placeholder="Revise Note">
            <button type="button" class="btn" id="btn-add-err">Save</button>
          </div>
        </details>
        <div class="tbl-wrap resp-table-wrap"><table>
          <thead><tr><th>Q. No.</th><th>Subject</th><th>Topic</th><th>My Ans</th><th>Correct</th><th>Reason</th><th>What to Revise</th><th>Solved on Re-Attempt?</th></tr></thead>
          <tbody>${errRowsHtml || `<tr><td colspan="8">No entries in this filter.</td></tr>`}</tbody>
        </table></div>
        <div class="fact-cards">${errCardsHtml || `<div class="fact-mini-card">No entries in this filter.</div>`}</div>
      </div>
    `;

    document.getElementById("tr-export").onclick = exportProgressBackup;
    document.getElementById("tr-import").onclick = () => document.getElementById("input-import-progress").click();
    document.getElementById("err-status-filter").onchange = (e) => { state.errFilterStatus = e.target.value; saveState(); renderTracker(root); };
    document.getElementById("err-quiz-btn")?.addEventListener("click", () => {
      state.bankWeakUids = weakWithUid.map((e) => e.uid);
      state.bankPool = "all"; state.bankSubject = "All"; state.bankBadge = "All"; state.bankOnly = "all";
      state.bankSearch = ""; state.bankPage = 1; state.bankFlashMode = true; state.bankFlashIdx = 0;
      switchTab("bank");
    });
    root.querySelectorAll(".err-toggle").forEach((b) => {
      b.onclick = () => {
        const item = state.errorLog.find((x) => x.id === b.dataset.id);
        if (!item) return;
        const isRes = String(item.resolved).toLowerCase().startsWith("yes");
        item.resolved = isRes ? "No (Re-Attempt Pending)" : `Yes (${new Date().toLocaleDateString()})`;
        saveState(); renderTracker(root);
      };
    });
    root.querySelectorAll(".err-del").forEach((b) => { b.onclick = () => { state.errorLog = state.errorLog.filter((x) => x.id !== b.dataset.id); saveState(); renderTracker(root); }; });
    document.getElementById("btn-add-err").onclick = () => {
      const qno = document.getElementById("add-qno").value.trim();
      const topic = document.getElementById("add-topic").value.trim();
      if (!qno && !topic) { toast("Enter Q. No. or Topic first."); return; }
      state.errorLog.unshift({
        id: `man_${Date.now()}`, uid: "", qno: qno || "Manual",
        subject: document.getElementById("add-subj").value.trim() || "General",
        topic: topic || "Revision Note", myAns: document.getElementById("add-my").value.trim() || "-",
        correctAns: document.getElementById("add-cor").value.trim() || "-", reason: document.getElementById("add-why").value.trim() || "Concept Gap",
        revise: document.getElementById("add-rev").value.trim() || "Review Notes", resolved: "No (Re-Attempt Pending)",
      });
      saveState(); renderTracker(root); toast("Saved row to Error Log!");
    };
  }

  init();
})();
