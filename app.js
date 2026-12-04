(() => {
  "use strict";

  const STORAGE_KEY = "tntet2026_ss_web_v2";
  const LEGACY_KEY = "tntet2026_ss_web_v1";

  const DATA = {
    meta: null,
    chapters: null,
    rapid: null,
    questions: null,
    qByUid: new Map(),
  };

  const DEFAULT_STATE = {
    tab: "dashboard",
    theme: "paper",
    font: "md",
    langMode: "bilingual",
    focusMode: false,
    mobSidebarOpen: false,
    ebookId: "ch3_cdp",
    ebookModIdx: 0,
    ebookSearch: "",
    bankPool: "all",
    bankSubject: "All",
    bankBadge: "All",
    bankOnly: "all",
    bankSearch: "",
    bankPage: 1,
    bankFlashMode: false,
    bankFlashIdx: 0,
    bankWeakUids: null,
    rapidIdx: 0,
    rapidBlur: true,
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

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.theme === "light" || parsed.theme === "sepia") parsed.theme = "paper";
        if (parsed.theme === "dark") parsed.theme = "night";
        return { ...DEFAULT_STATE, ...parsed };
      }
    } catch (_) {
      /* ignore corrupt localStorage */
    }
    return { ...DEFAULT_STATE };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      /* ignore storage limit */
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
    let s = String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>");
    s = s.replace(/(^|[^*])\*(?=[^\s*])([^*<\n]*?[^\s*])\*(?!\*)/g, "$1<u><i>$2</i></u>");
    s = s.replace(/(^|[^*])\*([A-Za-z0-9])\*(?!\*)/g, "$1<u><i>$2</i></u>");
    return s.replace(/\n/g, "<br>");
  }

  function formatStudyBody(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    // Split dense inline bullets or explicit newline bullets cleanly into editorial list items
    let parts = [];
    if (raw.includes("•")) {
      parts = raw.split(/\s*•\s*/).filter((x) => x.trim().length > 0);
    } else if (raw.includes("\n")) {
      parts = raw.split(/\n+/).filter((x) => x.trim().length > 0);
    } else if (/\s\d+\)\s/.test(raw) && raw.length > 220) {
      parts = raw.split(/\s+(?=\d+\)\s)/).filter((x) => x.trim().length > 0);
    }
    if (parts.length > 1) {
      const lis = parts
        .map((item) => {
          const clean = item.trim();
          const colonIdx = clean.indexOf(":");
          if (colonIdx > 2 && colonIdx < 68 && !clean.slice(0, colonIdx).includes("http")) {
            const lead = clean.slice(0, colonIdx + 1);
            const rest = clean.slice(colonIdx + 1).trim();
            return `<li><b>${fmt(lead)}</b> ${fmt(rest)}</li>`;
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
    el._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function applyThemeAndPrefs() {
    const validThemes = new Set(["paper", "sage", "night"]);
    if (!validThemes.has(state.theme)) state.theme = "paper";
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-font", state.font);
    document.body.classList.toggle("focus-mode", Boolean(state.focusMode));
    const exitBtn = document.getElementById("btn-exit-focus");
    if (exitBtn) exitBtn.classList.toggle("hidden", !state.focusMode);
    const focusBtn = document.getElementById("btn-focus-mode");
    if (focusBtn) focusBtn.classList.toggle("active", Boolean(state.focusMode));

    document.querySelectorAll("[data-set-theme]").forEach((b) => {
      b.classList.toggle("active", b.dataset.setTheme === state.theme);
    });
    document.querySelectorAll("[data-font]").forEach((b) => {
      b.classList.toggle("active", b.dataset.font === state.font);
    });
  }

  function badgeMeta(type) {
    switch (type) {
      case "final":
        return { cls: "badge-final", label: "Final Key PYQ" };
      case "tentative":
        return { cls: "badge-tentative", label: "2023 Paper (Tentative Matched)" };
      case "override":
        return { cls: "badge-override", label: "2023 Tentative-Key Override" };
      case "memory":
        return { cls: "badge-memory", label: "Jul 2026 Memory-Based" };
      case "mock":
        return { cls: "badge-mock", label: "Mock / Challenge Practice" };
      default:
        return { cls: "badge-bank", label: "Audited Subject Bank" };
    }
  }

  function isAnswerCorrect(q, picked) {
    if (!picked) return false;
    if (q.pool === "2019_pyq" && q.qno === 121) {
      return ["A", "B", "C"].includes(picked);
    }
    return picked === q.ans;
  }

  function seedExamplesIfNeeded() {
    if (state.errorSeeded || !DATA.meta) return;
    state.errorLog = DATA.meta.error_log_examples.map((row, idx) => ({
      id: `seed_${idx}`,
      uid: "",
      qno: row[0],
      subject: row[1],
      topic: row[2],
      myAns: row[3],
      correctAns: row[4],
      reason: row[5],
      revise: row[6],
      resolved: row[7],
    }));
    state.errorSeeded = true;
    saveState();
  }

  async function init() {
    applyThemeAndPrefs();
    bindGlobalControls();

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
    } catch (err) {
      const root = document.getElementById("app-root");
      root.innerHTML = `<div class="card"><h2>Unable to load study files</h2>
        <p>Open via GitHub Pages URL or run <code>python -m http.server</code> in this folder.</p>
        <p style="color:var(--muted);">${esc(String(err))}</p></div>`;
    }
  }

  function switchTab(tab) {
    state.tab = tab;
    state.mobSidebarOpen = false;
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function togglePomo() {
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
    toast("25-min Focus timer started. Look away for 20s every 25 min to protect your eyes.");
    pomoHandle = setInterval(() => {
      pomoSecs = Math.max(0, pomoSecs - 1);
      const m = String(Math.floor(pomoSecs / 60)).padStart(2, "0");
      const s = String(pomoSecs % 60).padStart(2, "0");
      if (btn) btn.textContent = `${m}:${s}`;
      if (pomoSecs === 0) {
        pomoRunning = false;
        clearInterval(pomoHandle);
        btn.classList.remove("active");
        btn.textContent = "Rest!";
        toast("25 min complete! Rest your eyes for 2 minutes before the next sprint.");
      }
    }, 1000);
  }

  function bindGlobalControls() {
    document.getElementById("main-nav").addEventListener("click", (e) => {
      const btn = e.target.closest(".navtab");
      if (btn) switchTab(btn.dataset.tab);
    });

    document.getElementById("mobile-dock").addEventListener("click", (e) => {
      const btn = e.target.closest(".dock-btn");
      if (btn) switchTab(btn.dataset.tab);
    });

    document.querySelectorAll("[data-set-theme]").forEach((b) => {
      b.addEventListener("click", () => {
        state.theme = b.dataset.setTheme;
        applyThemeAndPrefs();
        saveState();
      });
    });

    document.querySelectorAll("[data-font]").forEach((b) => {
      b.addEventListener("click", () => {
        state.font = b.dataset.font;
        applyThemeAndPrefs();
        saveState();
      });
    });

    const toggleFocus = () => {
      state.focusMode = !state.focusMode;
      applyThemeAndPrefs();
      saveState();
    };
    document.getElementById("btn-focus-mode").addEventListener("click", toggleFocus);
    document.getElementById("btn-exit-focus").addEventListener("click", toggleFocus);
    document.getElementById("btn-pomo").addEventListener("click", togglePomo);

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
          if (Array.isArray(parsed.errorLog)) {
            state.errorLog = parsed.errorLog;
            state.errorSeeded = true;
          }
          if (parsed.mockScores && typeof parsed.mockScores === "object") state.mockScores = parsed.mockScores;
          saveState();
          render();
          toast("Backup restored cleanly!");
        } catch {
          toast("Could not read JSON backup file.");
        }
      };
      reader.readAsText(file);
    });

    // Gentle keyboard shortcuts when not typing in inputs
    document.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "f" || e.key === "F") {
        toggleFocus();
      } else if (state.tab === "bank" && state.bankFlashMode) {
        if (e.key === "ArrowLeft") document.getElementById("fc-prev")?.click();
        else if (e.key === "ArrowRight") document.getElementById("fc-next")?.click();
        else if (["1", "2", "3", "4"].includes(e.key)) {
          const opts = document.querySelectorAll(".q-card .opt-btn[data-opt]");
          opts[Number(e.key) - 1]?.click();
        }
      } else if (state.tab === "mock" && state.activeExam) {
        if (e.key === "ArrowLeft") document.getElementById("ex-prev")?.click();
        else if (e.key === "ArrowRight") document.getElementById("ex-next")?.click();
        else if (["1", "2", "3", "4"].includes(e.key)) {
          const opts = document.querySelectorAll(".q-card .exam-opt");
          opts[Number(e.key) - 1]?.click();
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
      errorLog: state.errorLog,
      mockScores: state.mockScores,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tntet2026_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Backup downloaded!");
  }

  function render() {
    if (examTimerHandle) {
      clearInterval(examTimerHandle);
      examTimerHandle = null;
    }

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
   * 1. HOME / DASHBOARD
   * ------------------------------------------------------------------ */
  function renderDashboard(root) {
    const totalMods = DATA.chapters.chapters.reduce((s, c) => s + c.modules.length, 0);
    const doneMods = state.completedModules.length;
    const modPct = Math.round((doneMods / Math.max(1, totalMods)) * 100);
    const doneMocks = Object.keys(state.mockScores).filter((k) => k.startsWith("mock_")).length;
    const openErrors = state.errorLog.filter((e) => !String(e.resolved).toLowerCase().startsWith("yes")).length;

    const daysHtml = DATA.meta.revision_plan_17_days
      .map((row, idx) => {
        const checked = state.completedDays.includes(idx);
        return `<tr>
          <td><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;">
            <input type="checkbox" class="day-cb" data-day="${idx}" ${checked ? "checked" : ""} style="margin-top:5px;transform:scale(1.15);">
            <span><b>${fmt(row[0])}</b></span>
          </label></td>
          <td><b>${fmt(row[1])}</b></td>
          <td>${fmt(row[2])}</td>
          <td>${fmt(row[3])}</td>
        </tr>`;
      })
      .join("");

    root.innerHTML = `
      <div class="hero-card">
        <span class="hero-badge">Calm Eye-Comfort Edition • As of 04 Dec 2026 • Tentative: 20 Dec 2026 FN</span>
        <h1 style="margin:0 0 8px;font-size:1.55em;line-height:1.25;">Ready to Study. Zero Clutter, Pure Focus.</h1>
        <p style="margin:0 0 16px;color:var(--text-soft);max-width:70ch;">
          Switch between <b>Paper</b>, <b>Sage</b>, or <b>Night</b> themes in the top bar anytime, tap <b>Focus</b> for full-screen distraction-free reading, or start the <b>25:00</b> gentle break timer.
        </p>
        <div class="filter-bar" style="margin-bottom:0;">
          <button type="button" class="btn" id="dash-go-ebook">Open E-Book Reader</button>
          <button type="button" class="btn accent" id="dash-go-mock">${state.activeExam ? "Resume Active Mock Test" : "Take Timed 150-Q Mock"}</button>
          <button type="button" class="btn secondary" id="dash-go-rapid">Rapid Recall Quiz (211 Facts)</button>
          <button type="button" class="btn secondary" id="dash-go-overrides">Review 7 Feb-2023 Overrides</button>
        </div>
      </div>

      <div class="grid-stats">
        <div class="stat-tile">
          <div class="val">${doneMods} / ${totalMods}</div>
          <div class="lbl">Syllabus Modules Read (${modPct}%)</div>
          <div class="progress-track"><div class="progress-fill" style="width:${modPct}%"></div></div>
        </div>
        <div class="stat-tile">
          <div class="val">${DATA.questions.questions.length.toLocaleString()}</div>
          <div class="lbl">Audited Bilingual MCQs Ready</div>
        </div>
        <div class="stat-tile">
          <div class="val">${doneMocks} / 6</div>
          <div class="lbl">Fresh 150-MCQ Mocks Completed</div>
        </div>
        <div class="stat-tile">
          <div class="val">${openErrors}</div>
          <div class="lbl">Open Items in Error Log</div>
        </div>
      </div>

      <div class="alert">
        <b>Honest Study Reminder:</b> ${esc(DATA.meta.final_freeze_decision.status)}. Notification 02/2026 marks <b>20 Dec 2026 FN Tentative</b>; 150/150 is an aspirational preparation goal rather than a guarantee; also sit at least Mock 5 or Mock 6 on printed OMR sheets.
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <h2 style="margin:0;font-size:1.2em;">Provisional 17-Day Revision Checklist (${state.completedDays.length} / 17 Done)</h2>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn secondary" id="dash-export">Export Backup JSON</button>
            <button type="button" class="btn secondary" id="dash-import">Import Backup</button>
          </div>
        </div>
        <div class="tbl-wrap"><table><thead><tr><th>Day</th><th>Focus Area</th><th>Daily Syllabus &amp; Mock Targets</th><th>Error-Log Action</th></tr></thead><tbody>${daysHtml}</tbody></table></div>
      </div>
    `;

    root.querySelectorAll(".day-cb").forEach((cb) => {
      cb.addEventListener("change", () => {
        const idx = Number(cb.dataset.day);
        if (cb.checked && !state.completedDays.includes(idx)) state.completedDays.push(idx);
        if (!cb.checked) state.completedDays = state.completedDays.filter((x) => x !== idx);
        saveState();
        renderDashboard(root);
      });
    });

    document.getElementById("dash-go-ebook").onclick = () => switchTab("ebook");
    document.getElementById("dash-go-mock").onclick = () => switchTab("mock");
    document.getElementById("dash-go-rapid").onclick = () => { state.rapidBlur = true; switchTab("rapid"); };
    document.getElementById("dash-go-overrides").onclick = () => {
      state.bankPool = "2023_pyq";
      state.bankBadge = "override";
      state.bankFlashMode = false;
      state.bankPage = 1;
      switchTab("bank");
    };
    document.getElementById("dash-export").onclick = exportProgressBackup;
    document.getElementById("dash-import").onclick = () => document.getElementById("input-import-progress").click();
  }

  /* ------------------------------------------------------------------
   * 2. CALM E-BOOK READER (74ch MEASURE + CLEAN BULLETS)
   * ------------------------------------------------------------------ */
  function buildSpecialSections() {
    return [
      { id: "ch1_pattern", label: "Ch. 1 • Pattern & Flexible Plan" },
      { id: "ch2_syllabus", label: "Ch. 2 • Syllabus Checklist" },
      ...DATA.chapters.chapters.map((c) => ({ id: c.id, label: `${c.chapter} • ${c.title}`, chapterObj: c })),
      { id: "ch14_audit", label: "Ch. 14 • Sources & Audit Verdict" },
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
        ? `<div class="card"><b>Found ${hits.length} matching study units:</b>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
              ${hits.slice(0, 20).map((h) => `<button type="button" class="btn secondary eb-jump" data-ch="${h.chId}" data-mi="${h.mi}">${esc(h.chName)}: ${esc(h.title.slice(0, 44))}</button>`).join("")}
            </div></div>`
        : `<div class="alert warn">No E-Book unit matched "${esc(state.ebookSearch)}". Try Practice Qs search too.</div>`;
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
      <div class="filter-bar" style="max-width:1060px;margin:0 auto 14px;">
        <input type="search" id="eb-search" class="ctrl-input" placeholder="Search study book (e.g., Kuyili, Article 316, புணர்ச்சி, Erikson)..." value="${esc(state.ebookSearch)}">
        <div class="theme-pills" style="border:1px solid var(--border);">
          <button type="button" class="theme-dot eb-lang ${state.langMode === "bilingual" ? "active" : ""}" data-lang="bilingual">EN + தமிழ்</button>
          <button type="button" class="theme-dot eb-lang ${state.langMode === "en" ? "active" : ""}" data-lang="en">English</button>
          <button type="button" class="theme-dot eb-lang ${state.langMode === "ta" ? "active" : ""}" data-lang="ta">தமிழ்</button>
        </div>
      </div>
      ${searchResultsHtml}
      <button type="button" class="btn secondary mobile-drawer-btn" id="mob-ch-toggle">
        ${state.mobSidebarOpen ? "Hide Chapter Index ▲" : `Chapter Index: ${esc(currentSec?.label || "Select")} ▼`}
      </button>
      <div class="reader-shell">
        <aside class="sidebar ${state.mobSidebarOpen ? "" : "mob-collapsed"}">${sidebarHtml}</aside>
        <section>${contentHtml}</section>
      </div>
    `;

    document.getElementById("mob-ch-toggle").onclick = () => {
      state.mobSidebarOpen = !state.mobSidebarOpen;
      renderEbook(root);
    };

    const sInput = document.getElementById("eb-search");
    sInput.oninput = () => {
      state.ebookSearch = sInput.value;
      saveState();
      renderEbook(root);
      const r2 = document.getElementById("eb-search");
      if (r2) { r2.focus(); r2.setSelectionRange(r2.value.length, r2.value.length); }
    };

    root.querySelectorAll(".eb-lang").forEach((b) => {
      b.onclick = () => { state.langMode = b.dataset.lang; saveState(); renderEbook(root); };
    });

    root.querySelectorAll(".tree-ch-btn").forEach((b) => {
      b.onclick = () => {
        state.ebookId = b.dataset.sec;
        state.ebookModIdx = 0;
        state.mobSidebarOpen = false;
        saveState();
        renderEbook(root);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });

    root.querySelectorAll(".tree-mod-btn").forEach((b) => {
      b.onclick = () => {
        state.ebookModIdx = Number(b.dataset.mod);
        state.mobSidebarOpen = false;
        saveState();
        renderEbook(root);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });

    root.querySelectorAll(".eb-jump").forEach((b) => {
      b.onclick = () => {
        state.ebookId = b.dataset.ch;
        state.ebookModIdx = Number(b.dataset.mi);
        state.mobSidebarOpen = false;
        saveState();
        renderEbook(root);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });

    bindModuleButtons(root);
  }

  function renderTableHtml(headers, rows, caption = "") {
    return `${caption ? `<h4 style="margin:16px 0 8px;">${fmt(caption)}</h4>` : ""}
      <div class="tbl-wrap"><table>
        <thead><tr>${headers.map((h) => `<th>${fmt(h)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${fmt(c)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>`;
  }

  function renderCh1Body() {
    const m = DATA.meta;
    return `<article class="reader-article">
      <div class="chapter-kicker">Chapter 1 • Official Pattern</div>
      <h1 class="reader-title">${fmt(m.notification_analysis.title)}</h1>
      ${renderTableHtml(["Official Parameter", "Rule & Strategic Implication"], m.notification_analysis.facts)}
      <h3>1.2A Official TRB Examination Structure (30 / 30 / 30 / 60)</h3>
      ${renderTableHtml(["Section", "Qs", "Marks", "Official Scope Prescribed by TRB", "Status"], m.official_paper_allocation)}
      <div class="alert">TRB Notification No. 02/2026 fixes only the overall 30 / 30 / 30 / 60 allocation. Individual sub-subject splits within the 60 Social Science questions are not officially fixed.</div>
      <h3>1.2B Estimated Subject-Wise Distribution Based on Available Previous-Year Papers</h3>
      ${renderTableHtml(["Sub-Subject", "2019 (60 SS Qs)", "Feb 2023 (60 SS Qs)", "Combined (N=120 SS)", "Caveat"], m.estimated_ss_distribution)}
      <h3>1.3 Observed Question Formats &amp; Examination Cautions</h3>
      ${renderTableHtml(["Pattern", "Verified Counts Across Accessed Papers & Method"], m.observed_pattern_cautions)}
      <h3>1.4 Flexible 180-Minute OMR Exam-Hall Execution Guide</h3>
      ${renderTableHtml(["Adaptive Phase", "Accuracy-First Execution Method"], m.omr_exam_strategy)}
    </article>`;
  }

  function renderCh2Body() {
    const m = DATA.meta;
    return `<article class="reader-article">
      <div class="chapter-kicker">Chapter 2 • Official Syllabus</div>
      <h1 class="reader-title">Complete Official TNTET Paper II Syllabus Checklist</h1>
      <div class="alert">Core syllabus matches TN SCERT Samacheer Kalvi Classes VI–VIII, tested up to Higher Secondary (Classes XI–XII) depth per G.O.Ms.No.181.</div>
      ${renderTableHtml(["Section", "Complete Prescribed Official Scope", "Where to Study"], m.syllabus_checklist)}
      <h3>Official PYQ Empirical Counts (N = 300 Verified Official Questions)</h3>
      ${renderTableHtml(["Section", "2019 Official", "Feb 2023 Official", "Combined Share", "Key Chapters"], m.pyq_frequency_data)}
      <div class="alert warn">${fmt(m.july_2026_qualitative_note)}</div>
    </article>`;
  }

  function renderCh14Body() {
    const m = DATA.meta;
    const srcRows = m.verified_sources.map(
      (s) => `<tr><td><b>${fmt(s[0])}</b></td><td><a href="${esc(s[1])}" target="_blank" rel="noopener noreferrer">${esc(s[1])}</a></td><td>${fmt(s[2])}</td></tr>`
    ).join("");
    return `<article class="reader-article">
      <div class="chapter-kicker">Chapter 14 • Audit &amp; Verification</div>
      <h1 class="reader-title">Primary Sources, Audit Ledger &amp; Version Freeze</h1>
      <div class="alert ok"><b>FINAL VERDICT: ${esc(m.final_freeze_decision.status)}</b></div>
      ${renderTableHtml(["Checkpoint", "Verified Record"], m.final_freeze_decision.summary_rows)}
      <h3>14.1 Primary Official TRB &amp; SCERT Sources</h3>
      <div class="tbl-wrap"><table><thead><tr><th>Source</th><th>Direct URL</th><th>Scope</th></tr></thead><tbody>${srcRows}</tbody></table></div>
      <h3>14.6 Three-Round Validation Ledger</h3>
      ${renderTableHtml(["Round", "Scope", "Checked", "Correction Applied", "Source", "Result"], m.validation_ledger)}
    </article>`;
  }

  function renderStudyModuleBody(sec) {
    const ch = sec.chapterObj;
    const mod = ch.modules[state.ebookModIdx] || ch.modules[0];
    const modKey = `${ch.id}:${state.ebookModIdx}`;
    const isDone = state.completedModules.includes(modKey);
    const words = [mod.summary_en, mod.summary_ta, ...mod.points.map((p) => p.body)].join(" ").split(/\s+/).length;
    const readMins = Math.max(2, Math.round(words / 160));

    let summaryHtml = "";
    if (state.langMode !== "ta" && mod.summary_en) {
      summaryHtml += `<div class="lang-box"><b>Overview (EN):</b> ${fmt(mod.summary_en)}</div>`;
    }
    if (state.langMode !== "en" && mod.summary_ta) {
      summaryHtml += `<div class="lang-box ta"><b>பாடச் சுருக்கம் (தமிழ்):</b> ${fmt(mod.summary_ta)}</div>`;
    }

    const ptsHtml = mod.points
      .map(
        (p) => `<section class="point-section">
          <h3 class="point-heading">${fmt(p.heading)}</h3>
          ${formatStudyBody(p.body)}
        </section>`
      )
      .join("");

    const tblHtml = mod.table ? renderTableHtml(mod.table.headers, mod.table.rows, mod.table.caption) : "";
    const svgHtml = mod.svg ? `<div class="svg-container">${mod.svg}</div>` : "";
    const mnemHtml = mod.mnemonic ? `<div class="mnemonic-card"><b>Memory Key / நினைவுச் சூத்திரம்:</b> ${fmt(mod.mnemonic)}</div>` : "";
    const extraHtml = ch.extra_table && state.ebookModIdx === ch.modules.length - 1
      ? renderTableHtml(ch.extra_table.headers, ch.extra_table.rows, ch.extra_table.caption)
      : "";

    return `<article class="reader-article">
      <div class="chapter-kicker">${esc(ch.chapter)} • Unit ${state.ebookModIdx + 1} of ${ch.modules.length} • ~${readMins} min read</div>
      <h1 class="reader-title">${fmt(mod.title)}</h1>
      <div class="reader-meta">
        <span style="font-size:13.5px;color:var(--muted);">${esc(ch.title_ta)}</span>
        <button type="button" class="btn ${isDone ? "success" : "secondary"}" id="btn-toggle-mod-done" data-key="${modKey}">
          ${isDone ? "✓ Completed" : "Mark Unit Done"}
        </button>
      </div>
      <div class="bilingual-grid">${summaryHtml}</div>
      ${svgHtml}
      ${ptsHtml}
      ${tblHtml}
      ${mnemHtml}
      ${extraHtml}
      <div style="display:flex;justify-content:space-between;margin-top:24px;padding-top:16px;border-top:1px solid var(--border);gap:10px;">
        <button type="button" class="btn secondary" id="btn-mod-prev" ${state.ebookModIdx === 0 ? "disabled" : ""}>← Previous Unit</button>
        <button type="button" class="btn" id="btn-mod-next" ${state.ebookModIdx >= ch.modules.length - 1 ? "disabled" : ""}>Next Unit →</button>
      </div>
    </article>`;
  }

  function bindModuleButtons(root) {
    const doneBtn = document.getElementById("btn-toggle-mod-done");
    if (doneBtn) {
      doneBtn.onclick = () => {
        const k = doneBtn.dataset.key;
        if (state.completedModules.includes(k)) state.completedModules = state.completedModules.filter((x) => x !== k);
        else state.completedModules.push(k);
        saveState();
        renderEbook(root);
      };
    }
    const prevBtn = document.getElementById("btn-mod-prev");
    if (prevBtn) {
      prevBtn.onclick = () => {
        if (state.ebookModIdx > 0) {
          state.ebookModIdx -= 1;
          saveState();
          renderEbook(root);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      };
    }
    const nextBtn = document.getElementById("btn-mod-next");
    if (nextBtn) {
      nextBtn.onclick = () => {
        state.ebookModIdx += 1;
        saveState();
        renderEbook(root);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    }
  }

  /* ------------------------------------------------------------------
   * 3. QUESTION BANK & FLASHCARD DRILLS
   * ------------------------------------------------------------------ */
  function getFilteredBankQuestions() {
    let list = DATA.questions.questions;
    if (Array.isArray(state.bankWeakUids)) {
      const wSet = new Set(state.bankWeakUids);
      list = list.filter((q) => wSet.has(q.uid));
    }
    if (state.bankPool !== "all") list = list.filter((q) => q.pool === state.bankPool);
    if (state.bankSubject !== "All") list = list.filter((q) => q.subject === state.bankSubject);
    if (state.bankBadge !== "All") list = list.filter((q) => q.badge === state.bankBadge);
    if (state.bankOnly === "bookmarks") {
      const bm = new Set(state.bookmarks);
      list = list.filter((q) => bm.has(q.uid));
    }
    const sq = state.bankSearch.trim().toLowerCase();
    if (sq) {
      list = list.filter((q) => (q.q_en + " " + q.q_ta + " " + q.exp + " " + q.source).toLowerCase().includes(sq));
    }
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

    let itemsHtml = "";
    if (!filtered.length) {
      itemsHtml = `<div class="alert warn">No questions matched the active filters. Click Reset to view all 1,663 questions.</div>`;
    } else if (state.bankFlashMode) {
      const q = filtered[state.bankFlashIdx];
      itemsHtml = `
        <div class="q-card" style="padding:12px 18px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span><b>Focus Card ${state.bankFlashIdx + 1} / ${filtered.length}</b> <span style="font-size:12.5px;color:var(--muted);">(Keys 1–4 pick • ←/→ move)</span></span>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn secondary" id="fc-prev" ${state.bankFlashIdx === 0 ? "disabled" : ""}>← Prev</button>
            <button type="button" class="btn" id="fc-next" ${state.bankFlashIdx >= filtered.length - 1 ? "disabled" : ""}>Next →</button>
          </div>
        </div>
        ${renderStudyQuestionCard(q)}
      `;
    } else {
      const slice = filtered.slice((state.bankPage - 1) * perPage, state.bankPage * perPage);
      itemsHtml = slice.map((q) => renderStudyQuestionCard(q)).join("") + renderPager(state.bankPage, totalPages);
    }

    const weakBanner = Array.isArray(state.bankWeakUids)
      ? `<div class="alert ok" style="max-width:74ch;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span><b>Weak-Queue Drill:</b> Re-attempting ${filtered.length} logged errors. Answering right automatically marks Resolved!</span>
          <button type="button" class="btn secondary" id="btn-exit-weak">Exit Queue</button>
        </div>`
      : "";

    root.innerHTML = `
      <div class="card" style="max-width:74ch;margin:0 auto 16px;">
        <div class="filter-bar">
          <select id="bk-pool" class="ctrl-select-light" style="flex:1;">${poolsOpts.join("")}</select>
          <select id="bk-subj" class="ctrl-select-light">
            ${subjects.map((s) => `<option value="${s}" ${state.bankSubject === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <select id="bk-badge" class="ctrl-select-light">
            <option value="All">All Keys &amp; Sources</option>
            <option value="final" ${state.bankBadge === "final" ? "selected" : ""}>2019 / STC-26 Final Key</option>
            <option value="tentative" ${state.bankBadge === "tentative" ? "selected" : ""}>2023 Tentative Matched</option>
            <option value="override" ${state.bankBadge === "override" ? "selected" : ""}>2023 7 Audited Overrides</option>
            <option value="memory" ${state.bankBadge === "memory" ? "selected" : ""}>Jul 2026 Memory-Based</option>
            <option value="bank" ${state.bankBadge === "bank" ? "selected" : ""}>Ch. 8 Core Bank (300)</option>
            <option value="mock" ${state.bankBadge === "mock" ? "selected" : ""}>Mocks &amp; High Priority</option>
          </select>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <input type="search" id="bk-search" class="ctrl-input" placeholder="Search English/Tamil questions..." value="${esc(state.bankSearch)}">
          <button type="button" class="btn ${state.bankOnly === "bookmarks" ? "" : "secondary"}" id="bk-bm-only">★ Saved (${state.bookmarks.length})</button>
          <button type="button" class="btn ${state.bankFlashMode ? "" : "secondary"}" id="bk-flash-toggle">
            ${state.bankFlashMode ? "List View" : "1-Card Focus Mode"}
          </button>
          <button type="button" class="btn secondary" id="bk-reset">Reset</button>
        </div>
      </div>
      ${weakBanner}
      <div style="max-width:74ch;margin:0 auto 12px;color:var(--muted);font-size:13.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <span>Showing <b>${filtered.length}</b> matching MCQs</span>
        <div class="theme-pills" style="border:1px solid var(--border);">
          <button type="button" class="theme-dot q-lang ${state.langMode === "bilingual" ? "active" : ""}" data-lang="bilingual">EN + தமிழ்</button>
          <button type="button" class="theme-dot q-lang ${state.langMode === "en" ? "active" : ""}" data-lang="en">EN</button>
          <button type="button" class="theme-dot q-lang ${state.langMode === "ta" ? "active" : ""}" data-lang="ta">தமிழ்</button>
        </div>
      </div>
      ${itemsHtml}
    `;

    document.getElementById("bk-pool").onchange = (e) => { state.bankPool = e.target.value; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root); };
    document.getElementById("bk-subj").onchange = (e) => { state.bankSubject = e.target.value; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root); };
    document.getElementById("bk-badge").onchange = (e) => { state.bankBadge = e.target.value; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root); };
    document.getElementById("bk-bm-only").onclick = () => {
      state.bankOnly = state.bankOnly === "bookmarks" ? "all" : "bookmarks";
      state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root);
    };
    const bkS = document.getElementById("bk-search");
    bkS.oninput = () => {
      state.bankSearch = bkS.value; state.bankPage = 1; state.bankFlashIdx = 0; saveState(); renderBank(root);
      const r2 = document.getElementById("bk-search");
      if (r2) { r2.focus(); r2.setSelectionRange(r2.value.length, r2.value.length); }
    };
    root.querySelectorAll(".q-lang").forEach((b) => {
      b.onclick = () => { state.langMode = b.dataset.lang; saveState(); renderBank(root); };
    });
    document.getElementById("bk-flash-toggle").onclick = () => { state.bankFlashMode = !state.bankFlashMode; saveState(); renderBank(root); };
    document.getElementById("bk-reset").onclick = () => {
      state.bankPool = "all"; state.bankSubject = "All"; state.bankBadge = "All"; state.bankOnly = "all";
      state.bankSearch = ""; state.bankPage = 1; state.bankFlashIdx = 0; state.bankWeakUids = null;
      saveState(); renderBank(root);
    };

    document.getElementById("btn-exit-weak")?.addEventListener("click", () => { state.bankWeakUids = null; saveState(); renderBank(root); });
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
      <span style="font-size:14px;">Page <b>${page}</b> of ${totalPages}</span>
      <button type="button" class="btn secondary" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>Next →</button>
    </div>`;
  }

  function stripOptPrefix(optText) {
    return String(optText || "").replace(/^[A-D]\)\s*/, "");
  }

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
          <b>Answer: ${esc(q.ans)}</b> — ${fmt(q.exp)}
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn secondary btn-log-err" data-q="${q.uid}" style="font-size:12.5px;padding:6px 10px;">+ Save to Error Log</button>
            <button type="button" class="btn secondary btn-clear-q" data-q="${q.uid}" style="font-size:12.5px;padding:6px 10px;">Try Again</button>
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
        state.bankAnswers[uid] = opt;
        const q = DATA.qByUid.get(uid);
        if (q && Array.isArray(state.bankWeakUids) && isAnswerCorrect(q, opt)) {
          const item = state.errorLog.find((e) => e.uid === uid && !String(e.resolved).toLowerCase().startsWith("yes"));
          if (item) {
            item.resolved = `Yes (${new Date().toLocaleDateString()})`;
            toast("Error Log item solved & marked Yes!");
          }
        }
        saveState();
        rerender();
      };
    });

    container.querySelectorAll(".btn-clear-q").forEach((btn) => {
      btn.onclick = () => { delete state.bankAnswers[btn.dataset.q]; saveState(); rerender(); };
    });

    container.querySelectorAll(".btn-bm").forEach((btn) => {
      btn.onclick = () => {
        const uid = btn.dataset.q;
        if (state.bookmarks.includes(uid)) state.bookmarks = state.bookmarks.filter((x) => x !== uid);
        else state.bookmarks.push(uid);
        saveState();
        rerender();
      };
    });

    container.querySelectorAll(".btn-log-err").forEach((btn) => {
      btn.onclick = () => {
        const q = DATA.qByUid.get(btn.dataset.q);
        if (!q) return;
        addErrorLogItem(q, state.bankAnswers[q.uid] || "-", "Concept Gap / Revise");
        toast("Saved to 8-Column Error Log!");
      };
    });
  }

  function addErrorLogItem(q, myAns, reason) {
    if (state.errorLog.some((e) => e.uid === q.uid && !String(e.resolved).toLowerCase().startsWith("yes"))) return;
    state.errorLog.unshift({
      id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      uid: q.uid,
      qno: `${q.pool.toUpperCase()} Q${q.qno}`,
      subject: q.subject,
      topic: (q.q_en || q.q_ta || q.source).slice(0, 68),
      myAns: myAns || "Blank",
      correctAns: q.ans,
      reason: reason || "Concept Gap",
      revise: q.exp.slice(0, 120),
      resolved: "No (Re-Attempt Pending)",
    });
    saveState();
  }

  /* ------------------------------------------------------------------
   * 4. TIMED MOCK EXAM SIMULATOR
   * ------------------------------------------------------------------ */
  function renderMock(root) {
    if (state.activeExam) { renderActiveExam(root); return; }
    if (state.examResult) { renderExamScorecard(root); return; }

    const fullPools = DATA.questions.pools.filter((p) => p.is_full_exam);
    const cardsHtml = fullPools
      .map((p) => {
        const prev = state.mockScores[p.id];
        const prevBadge = prev
          ? `<span class="badge badge-final">Last Score: ${prev.total} / 150 (Guesses: ${prev.guessed})</span>`
          : `<span class="badge badge-tentative">Ready to Start</span>`;
        return `<div class="card" style="max-width:74ch;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="badge ${p.id.startsWith("mock") ? "badge-mock" : p.id.includes("2019") ? "badge-final" : p.id.includes("2023") ? "badge-tentative" : "badge-bank"}">${esc(p.category)}</span>
              ${prevBadge}
            </div>
            <h3 style="margin:0 0 4px;">${esc(p.title)}</h3>
            <div style="font-size:13px;color:var(--muted);">30 CDP • 30 Tamil • 30 English • 60 Social Science | 180 Mins • Zero Negative Marking</div>
          </div>
          <button type="button" class="btn start-exam-btn" data-pool="${p.id}">Start Exam</button>
        </div>`;
      })
      .join("");

    root.innerHTML = `
      <div class="alert" style="max-width:74ch;margin:0 auto 16px;">
        <b>150-Question CBT Simulator:</b> Tap <b>Mark as Guess</b> when unsure so your Scorecard reveals <b>Sure Marks vs. Lucky Guesses</b> and feeds unmastered topics straight into your Error Log.
      </div>
      ${cardsHtml}
    `;

    root.querySelectorAll(".start-exam-btn").forEach((b) => {
      b.onclick = () => {
        state.activeExam = {
          poolId: b.dataset.pool,
          idx: 0,
          answers: {},
          guesses: [],
          reviews: [],
          remainingSecs: 180 * 60,
          paused: false,
        };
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

    const palHtml = qs
      .map((item, i) => {
        let cls = "pal-btn";
        if (i === ex.idx) cls += " cur";
        if (ex.guesses.includes(i)) cls += " guess";
        else if (ex.reviews.includes(i)) cls += " rev";
        else if (ex.answers[i]) cls += " ans";
        return `<button type="button" class="${cls}" data-pidx="${i}">${item.qno}</button>`;
      })
      .join("");

    const optsHtml = q.options
      .map((opt, oi) => {
        const ltr = String.fromCharCode(65 + oi);
        return `<button type="button" class="opt-btn exam-opt ${picked === ltr ? "selected" : ""}" data-opt="${ltr}">
          <span class="opt-key">${ltr}</span>
          <span>${fmt(stripOptPrefix(opt))}</span>
        </button>`;
      })
      .join("");

    const answeredCount = Object.keys(ex.answers).length;

    root.innerHTML = `
      <div class="card" style="padding:12px 16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div><b>${esc(poolInfo?.title || ex.poolId)}</b> • Answered: <b>${answeredCount} / ${qs.length}</b></div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span id="exam-timer-val" class="timer-pill">${formatMMSS(ex.remainingSecs)}</span>
            <button type="button" class="btn secondary" id="ex-pause">${ex.paused ? "Resume" : "Pause"}</button>
            <button type="button" class="btn accent" id="ex-submit">Submit Exam</button>
            <button type="button" class="btn secondary" id="ex-abort">Quit</button>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="btn secondary ex-sec" data-go="0">I. CDP (1–30)</button>
          <button type="button" class="btn secondary ex-sec" data-go="30">II. Tamil (31–60)</button>
          <button type="button" class="btn secondary ex-sec" data-go="60">III. English (61–90)</button>
          <button type="button" class="btn secondary ex-sec" data-go="90">IV. Social Science (91–150)</button>
        </div>
      </div>

      <div class="exam-layout">
        <div class="q-card" style="max-width:none;">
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
              <button type="button" class="btn" id="ex-next">${ex.idx < qs.length - 1 ? "Next →" : "Submit Exam"}</button>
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

    root.querySelectorAll(".exam-opt").forEach((b) => {
      b.onclick = () => { ex.answers[ex.idx] = b.dataset.opt; saveState(); renderActiveExam(root); };
    });
    document.getElementById("ex-guess-cb").onchange = (e) => {
      if (e.target.checked && !ex.guesses.includes(ex.idx)) ex.guesses.push(ex.idx);
      if (!e.target.checked) ex.guesses = ex.guesses.filter((x) => x !== ex.idx);
      saveState(); renderActiveExam(root);
    };
    document.getElementById("ex-rev-btn").onclick = () => {
      if (isRev) ex.reviews = ex.reviews.filter((x) => x !== ex.idx);
      else ex.reviews.push(ex.idx);
      saveState(); renderActiveExam(root);
    };
    document.getElementById("ex-clear-btn").onclick = () => {
      delete ex.answers[ex.idx]; ex.guesses = ex.guesses.filter((x) => x !== ex.idx); saveState(); renderActiveExam(root);
    };
    document.getElementById("ex-prev").onclick = () => { if (ex.idx > 0) { ex.idx--; saveState(); renderActiveExam(root); } };
    document.getElementById("ex-next").onclick = () => {
      if (ex.idx < qs.length - 1) { ex.idx++; saveState(); renderActiveExam(root); } else submitActiveExam(qs);
    };
    root.querySelectorAll(".ex-sec").forEach((b) => {
      b.onclick = () => { ex.idx = Math.min(qs.length - 1, Number(b.dataset.go)); saveState(); renderActiveExam(root); };
    });
    root.querySelectorAll(".pal-btn").forEach((b) => {
      b.onclick = () => { ex.idx = Number(b.dataset.pidx); saveState(); renderActiveExam(root); };
    });
    document.getElementById("ex-pause").onclick = () => { ex.paused = !ex.paused; saveState(); renderActiveExam(root); };
    document.getElementById("ex-submit").onclick = () => submitActiveExam(qs);
    document.getElementById("ex-abort").onclick = () => {
      if (confirm("Quit active exam without saving score?")) { state.activeExam = null; saveState(); renderMock(root); }
    };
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
        total++;
        if (isG) guessedRight++; else sure++;
        if (q.qno <= 30) cdp++;
        else if (q.qno <= 60) tamil++;
        else if (q.qno <= 90) eng++;
        else ss++;
      }
      return { uid: q.uid, picked, ok, isGuess: isG, isReview: ex.reviews.includes(i) };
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

    const reviewHtml = filtered
      .map((rec) => {
        const q = DATA.qByUid.get(rec.uid);
        if (!q) return "";
        const statusTag = rec.ok
          ? `<span class="badge badge-final">Correct${rec.isGuess ? " (Guessed)" : ""}</span>`
          : `<span class="badge badge-override">Wrong • Your Pick: ${rec.picked || "Blank"}</span>`;
        return `<article class="q-card">
          <div class="q-head">
            <div><span class="q-num">Q${q.qno}.</span> ${statusTag} <span class="badge ${badgeMeta(q.badge).cls}">${esc(q.subject)}</span></div>
          </div>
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
      })
      .join("");

    root.innerHTML = `
      <div class="card" style="max-width:74ch;margin:0 auto 16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <h2 style="margin:0;">Scorecard: ${esc(poolInfo?.title || res.poolId)}</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn accent" id="sc-log-all">Log ${wrongOrGuess.length} Weak Items</button>
            <button type="button" class="btn secondary" id="sc-back">Back to Mocks</button>
          </div>
        </div>
        <div class="grid-stats" style="margin-top:14px;margin-bottom:0;">
          <div class="stat-tile"><div class="val">${res.total} / ${res.records.length}</div><div class="lbl">Time: ${formatMMSS(res.elapsedSecs)}</div></div>
          <div class="stat-tile"><div class="val">${res.sure} Sure + ${res.guessedRight} Guess</div><div class="lbl">${res.guessedTotal} Marked Guesses</div></div>
          <div class="stat-tile"><div class="val">${res.cdp} / ${res.tamil} / ${res.english} / ${res.ss}</div><div class="lbl">CDP • Tamil • Eng • SS</div></div>
        </div>
      </div>

      <div class="filter-bar" style="max-width:74ch;margin:0 auto 14px;">
        <button type="button" class="btn ${state.examReviewTab === "incorrect" ? "" : "secondary"} sc-tab" data-rt="incorrect">Wrong / Blank (${res.records.filter((r) => !r.ok).length})</button>
        <button type="button" class="btn ${state.examReviewTab === "guess" ? "" : "secondary"} sc-tab" data-rt="guess">Guesses (${res.guessedTotal})</button>
        <button type="button" class="btn ${state.examReviewTab === "correct" ? "" : "secondary"} sc-tab" data-rt="correct">Correct (${res.total})</button>
        <button type="button" class="btn ${state.examReviewTab === "all" ? "" : "secondary"} sc-tab" data-rt="all">All (${res.records.length})</button>
      </div>
      ${reviewHtml || `<div class="alert ok" style="max-width:74ch;margin:0 auto;">Zero items in this filter!</div>`}
    `;

    document.getElementById("sc-back").onclick = () => { state.examResult = null; saveState(); renderMock(root); };
    document.getElementById("sc-log-all").onclick = () => {
      wrongOrGuess.forEach((r) => {
        const q = DATA.qByUid.get(r.uid);
        if (q) addErrorLogItem(q, r.picked || "Blank", r.isGuess ? "Guessed" : "Concept Gap / Misread");
      });
      toast(`Saved ${wrongOrGuess.length} items to Error Log!`);
    };
    root.querySelectorAll(".sc-tab").forEach((b) => {
      b.onclick = () => { state.examReviewTab = b.dataset.rt; saveState(); renderExamScorecard(root); };
    });
  }

  /* ------------------------------------------------------------------
   * 5. RAPID REVISION (ACTIVE RECALL BLUR QUIZ)
   * ------------------------------------------------------------------ */
  function renderRapid(root) {
    const secs = DATA.rapid.sections;
    const cur = secs[state.rapidIdx] || secs[0];
    const sq = state.rapidSearch.trim().toLowerCase();
    const rows = sq ? cur.rows.filter((r) => r.join(" ").toLowerCase().includes(sq)) : cur.rows;

    const tabsHtml = secs
      .map((s, i) => `<button type="button" class="btn ${i === state.rapidIdx ? "" : "secondary"} rp-tab" data-ri="${i}" style="font-size:12.5px;padding:6px 11px;">${esc(s.title.split(" ").slice(0, 3).join(" "))}</button>`)
      .join("");

    const rowsHtml = rows
      .map((r) => `<tr>${r.map((cell, ci) => {
        const blur = state.rapidBlur && ci > 0;
        return `<td class="${blur ? "blur-cell" : ""}" title="${blur ? "Tap to reveal answer" : ""}">${fmt(cell)}</td>`;
      }).join("")}</tr>`)
      .join("");

    root.innerHTML = `
      <div class="card">
        <div class="filter-bar">
          <input type="search" id="rp-search" class="ctrl-input" placeholder="Search ${esc(cur.title)}..." value="${esc(state.rapidSearch)}">
          <button type="button" class="btn ${state.rapidBlur ? "" : "secondary"}" id="rp-blur-toggle">
            ${state.rapidBlur ? "Active Recall Blur: ON (Tap answer to reveal)" : "Active Recall Blur: OFF"}
          </button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${tabsHtml}</div>
      </div>

      <div class="card">
        <h2 style="margin-top:0;">${esc(cur.title)} (${rows.length} rows)</h2>
        <div class="tbl-wrap"><table>
          <thead><tr>${cur.headers.map((h) => `<th>${fmt(h)}</th>`).join("")}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table></div>
      </div>
    `;

    const rpS = document.getElementById("rp-search");
    rpS.oninput = () => {
      state.rapidSearch = rpS.value; saveState(); renderRapid(root);
      const r2 = document.getElementById("rp-search");
      if (r2) { r2.focus(); r2.setSelectionRange(r2.value.length, r2.value.length); }
    };
    document.getElementById("rp-blur-toggle").onclick = () => { state.rapidBlur = !state.rapidBlur; saveState(); renderRapid(root); };
    root.querySelectorAll(".rp-tab").forEach((b) => {
      b.onclick = () => { state.rapidIdx = Number(b.dataset.ri); state.rapidSearch = ""; saveState(); renderRapid(root); };
    });
    root.querySelectorAll(".blur-cell").forEach((td) => {
      td.onclick = () => td.classList.toggle("revealed");
    });
  }

  /* ------------------------------------------------------------------
   * 6. 8-COLUMN ERROR LOG & 6-MOCK SCORE TRACKER
   * ------------------------------------------------------------------ */
  function renderTracker(root) {
    const mocks = DATA.questions.pools.filter((p) => p.id.startsWith("mock_"));
    const trackerRows = mocks
      .map((p) => {
        const s = state.mockScores[p.id];
        return `<tr>
          <td><b>${esc(p.title.split(":")[0])}</b></td>
          <td>${s ? `${s.cdp} / 30` : "— / 30"}</td>
          <td>${s ? `${s.tamil} / 30` : "— / 30"}</td>
          <td>${s ? `${s.english} / 30` : "— / 30"}</td>
          <td>${s ? `${s.ss} / 60` : "— / 60"}</td>
          <td><b>${s ? `${s.total} / 150` : "— / 150"}</b></td>
          <td>${s ? s.guessed : "—"}</td>
          <td>${s ? `Done ${esc(s.date)}` : "Take in Mock Tests"}</td>
        </tr>`;
      })
      .join("");

    let errs = state.errorLog;
    if (state.errFilterStatus === "Open") errs = errs.filter((e) => !String(e.resolved).toLowerCase().startsWith("yes"));
    else if (state.errFilterStatus === "Resolved") errs = errs.filter((e) => String(e.resolved).toLowerCase().startsWith("yes"));

    const weakWithUid = errs.filter((e) => e.uid && !String(e.resolved).toLowerCase().startsWith("yes"));

    const errRowsHtml = errs
      .map((e) => {
        const isRes = String(e.resolved).toLowerCase().startsWith("yes");
        return `<tr>
          <td><b>${esc(e.qno)}</b></td>
          <td>${esc(e.subject)}</td>
          <td>${fmt(e.topic)}</td>
          <td>${esc(e.myAns)}</td>
          <td><b>${esc(e.correctAns)}</b></td>
          <td>${esc(e.reason)}</td>
          <td>${fmt(e.revise)}</td>
          <td>
            <div style="display:flex;flex-direction:column;gap:4px;">
              <button type="button" class="btn ${isRes ? "success" : "secondary"} err-toggle" data-id="${e.id}" style="padding:4px 9px;font-size:12px;">
                ${isRes ? esc(e.resolved) : "Mark Yes"}
              </button>
              <button type="button" class="btn secondary err-del" data-id="${e.id}" style="padding:3px 7px;font-size:11.5px;">Remove</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    root.innerHTML = `
      <div class="card">
        <h2 style="margin-top:0;">6-Mock Section-Wise Accuracy &amp; Score Tracker</h2>
        <div class="tbl-wrap"><table>
          <thead><tr><th>Mock #</th><th>CDP / 30</th><th>Tamil / 30</th><th>English / 30</th><th>SS / 60</th><th>Total / 150</th><th>Guessed</th><th>Status</th></tr></thead>
          <tbody>${trackerRows}</tbody>
        </table></div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <h2 style="margin:0;">Interactive 8-Column Practical Error Log (${state.errorLog.length})</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="err-status-filter" class="ctrl-select-light">
              <option value="All" ${state.errFilterStatus === "All" ? "selected" : ""}>All Entries</option>
              <option value="Open" ${state.errFilterStatus === "Open" ? "selected" : ""}>Pending Re-Attempt</option>
              <option value="Resolved" ${state.errFilterStatus === "Resolved" ? "selected" : ""}>Solved Correctly</option>
            </select>
            ${weakWithUid.length ? `<button type="button" class="btn accent" id="err-quiz-btn">Practice ${weakWithUid.length} Weak Items</button>` : ""}
          </div>
        </div>

        <details style="margin-bottom:14px;background:var(--surface-2);padding:10px 14px;border-radius:10px;">
          <summary style="cursor:pointer;font-weight:700;">+ Add Manual Mistake (from Printed OMR / PDF)</summary>
          <div class="filter-bar" style="margin-top:10px;margin-bottom:0;">
            <input id="add-qno" class="ctrl-input" style="min-width:90px;max-width:120px;" placeholder="Q. No.">
            <input id="add-subj" class="ctrl-input" style="min-width:100px;max-width:130px;" placeholder="Subject">
            <input id="add-topic" class="ctrl-input" placeholder="Topic">
            <input id="add-my" class="ctrl-input" style="min-width:70px;max-width:90px;" placeholder="My Ans">
            <input id="add-cor" class="ctrl-input" style="min-width:70px;max-width:95px;" placeholder="Correct">
            <input id="add-why" class="ctrl-input" placeholder="Reason">
            <input id="add-rev" class="ctrl-input" placeholder="What to Revise">
            <button type="button" class="btn" id="btn-add-err">Save Row</button>
          </div>
        </details>

        <div class="tbl-wrap"><table>
          <thead><tr><th>Q. No.</th><th>Subject</th><th>Topic</th><th>My Answer</th><th>Correct</th><th>Reason</th><th>What to Revise</th><th>Solved on Re-Attempt?</th></tr></thead>
          <tbody>${errRowsHtml || `<tr><td colspan="8">No entries in this filter.</td></tr>`}</tbody>
        </table></div>
      </div>
    `;

    document.getElementById("err-status-filter").onchange = (e) => { state.errFilterStatus = e.target.value; saveState(); renderTracker(root); };
    document.getElementById("err-quiz-btn")?.addEventListener("click", () => {
      state.bankWeakUids = weakWithUid.map((e) => e.uid);
      state.bankPool = "all"; state.bankSubject = "All"; state.bankBadge = "All";
      state.bankOnly = "all"; state.bankSearch = ""; state.bankPage = 1;
      state.bankFlashMode = true; state.bankFlashIdx = 0;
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

    root.querySelectorAll(".err-del").forEach((b) => {
      b.onclick = () => { state.errorLog = state.errorLog.filter((x) => x.id !== b.dataset.id); saveState(); renderTracker(root); };
    });

    document.getElementById("btn-add-err").onclick = () => {
      const qno = document.getElementById("add-qno").value.trim();
      const topic = document.getElementById("add-topic").value.trim();
      if (!qno && !topic) { toast("Enter Q. No. or Topic first."); return; }
      state.errorLog.unshift({
        id: `man_${Date.now()}`,
        uid: "",
        qno: qno || "Manual",
        subject: document.getElementById("add-subj").value.trim() || "General",
        topic: topic || "Revision Note",
        myAns: document.getElementById("add-my").value.trim() || "-",
        correctAns: document.getElementById("add-cor").value.trim() || "-",
        reason: document.getElementById("add-why").value.trim() || "Concept Gap",
        revise: document.getElementById("add-rev").value.trim() || "Review Notes",
        resolved: "No (Re-Attempt Pending)",
      });
      saveState(); renderTracker(root); toast("Saved row to Error Log!");
    };
  }

  init();
})();
