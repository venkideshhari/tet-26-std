# -*- coding: utf-8 -*-
"""Read-only exporter: reads verified Python modules from the frozen TNTET handbook
and writes clean normalized JSON bundles into ../data/ for static GitHub Pages hosting.
"""

import json
import sys
from pathlib import Path

FROZEN_SRC = Path(r"C:\Users\BVE046\.gemini\antigravity\scratch\tntet-2026-paper2-social-science-handbook\src")
WEB_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = WEB_ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(FROZEN_SRC))

import meta_and_strategy as ms  # noqa: E402
from notes_cdp import CDP_QUOTES_AND_AUTHORS, CDP_UNITS  # noqa: E402
from notes_tamil import TAMIL_MODULES  # noqa: E402
from notes_english import ENGLISH_MODULES  # noqa: E402
from notes_social_science import (  # noqa: E402
    CIVICS_MODULES,
    ECONOMICS_MODULES,
    GEOGRAPHY_MODULES,
    HISTORY_MODULES,
    SOCIAL_PEDAGOGY_MODULES,
)
import rapid_revision as rr  # noqa: E402
from pyq_2019_complete import (  # noqa: E402
    CDP_2019,
    ENGLISH_2019,
    JULY_2026_ADDITIONAL,
    SOCIAL_SCIENCE_2019,
    STC26_NOTABLE_PYQS,
    TAMIL_2019,
)
from pyq_part1_cdp_tam import CDP_PYQS, TAMIL_PYQS  # noqa: E402
from pyq_part2_eng_ss import ENGLISH_PYQS, SOCIAL_SCIENCE_PYQS  # noqa: E402
from challenge_bank_cdp_tam_eng import (  # noqa: E402
    CDP_CHALLENGE,
    ENGLISH_CHALLENGE,
    TAMIL_CHALLENGE,
)
from challenge_bank_ss import SS_CHALLENGE  # noqa: E402
from mock2_part1_cdp_tam import MOCK2_CDP, MOCK2_TAMIL  # noqa: E402
from mock2_part2_eng_ss import MOCK2_ENGLISH, MOCK2_SOCIAL_SCIENCE  # noqa: E402
from high_priority_2026 import HIGH_PRIORITY_MCQS  # noqa: E402
from mock_01_fresh import MOCK_TEST_1_FRESH  # noqa: E402
from mock_02_fresh import MOCK_TEST_2_FRESH  # noqa: E402
from mock_03_fresh import MOCK_TEST_3_FRESH  # noqa: E402
from mock_04_fresh import MOCK_TEST_4_FRESH  # noqa: E402
from mock_05_fresh import MOCK_TEST_5_FRESH  # noqa: E402
from mock_06_fresh import MOCK_TEST_6_FRESH  # noqa: E402


def norm_module(mod: dict, idx: int) -> dict:
    return {
        "idx": idx,
        "title": mod.get("title") or mod.get("unit") or "",
        "summary_en": mod.get("summary_en") or mod.get("content_en") or "",
        "summary_ta": mod.get("summary_ta") or mod.get("content_ta") or "",
        "points": [{"heading": k, "body": v} for k, v in (mod.get("points") or mod.get("key_points") or [])],
        "table": mod.get("table"),
        "svg": mod.get("svg") or "",
        "mnemonic": mod.get("memory_trick") or mod.get("mnemonic") or "",
    }


def badge_type(src: str) -> str:
    sl = src.lower()
    if "memory-based" in sl or "jul 2026" in sl:
        return "memory"
    if "tentative-key override" in sl:
        return "override"
    if "tentative key" in sl or "15 feb 2023" in sl:
        return "tentative"
    if "pyq" in sl or "stc-26" in sl or "final key" in sl:
        return "final"
    if "mock" in sl or "high-priority 2026" in sl:
        return "mock"
    return "bank"


def detect_subject(src: str, qno: int) -> str:
    sl = src.lower()
    if "cdp" in sl:
        return "CDP"
    if "tamil" in sl or "தமிழ்" in sl:
        return "Tamil"
    if "english" in sl:
        return "English"
    if "history" in sl:
        return "History"
    if "geography" in sl:
        return "Geography"
    if "civics" in sl:
        return "Civics"
    if "economics" in sl:
        return "Economics"
    if "pedagogy" in sl:
        return "SS Pedagogy"
    if 1 <= qno <= 30:
        return "CDP"
    if 31 <= qno <= 60:
        return "Tamil"
    if 61 <= qno <= 90:
        return "English"
    return "Social Science"


def export_chapters() -> dict:
    chapters = [
        {
            "id": "ch3_cdp",
            "chapter": "Chapter 3",
            "title": "Child Development & Pedagogy (Units I–X)",
            "title_ta": "குழந்தை மேம்பாடு மற்றும் கற்பித்தல் முறைகள் (அலகு I–X)",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(CDP_UNITS)],
            "extra_table": {
                "caption": "Verified Educational Psychology Definitions, Scales & Landmarks",
                "headers": ["Definition / Landmark", "Psychologist / Originator", "Tamil Term / Exam Clue"],
                "rows": CDP_QUOTES_AND_AUTHORS,
            },
        },
        {
            "id": "ch4_tamil",
            "chapter": "Chapter 4",
            "title": "Language I — Tamil Mastery Guide",
            "title_ta": "மொழிப் பாடம் I — தமிழ் இலக்கணம், இலக்கியம் & கற்பித்தல்",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(TAMIL_MODULES)],
        },
        {
            "id": "ch5_english",
            "chapter": "Chapter 5",
            "title": "Language II — English Mastery Guide",
            "title_ta": "மொழிப் பாடம் II — ஆங்கில இலக்கணம், இலக்கியம் & கற்பித்தல்",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(ENGLISH_MODULES)],
        },
        {
            "id": "ch6a_history",
            "chapter": "Chapter 6A",
            "title": "Social Science — History (H1–H8)",
            "title_ta": "சமூக அறிவியல் — வரலாறு (H1–H8)",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(HISTORY_MODULES)],
        },
        {
            "id": "ch6b_geography",
            "chapter": "Chapter 6B",
            "title": "Social Science — Geography (G1–G7)",
            "title_ta": "சமூக அறிவியல் — புவியியல் (G1–G7)",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(GEOGRAPHY_MODULES)],
        },
        {
            "id": "ch6c_civics",
            "chapter": "Chapter 6C",
            "title": "Social Science — Civics / Polity (C1–C5)",
            "title_ta": "சமூக அறிவியல் — குடிமையியல் (C1–C5)",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(CIVICS_MODULES)],
        },
        {
            "id": "ch6d_economics",
            "chapter": "Chapter 6D",
            "title": "Social Science — Economics (E1–E4)",
            "title_ta": "சமூக அறிவியல் — பொருளியல் (E1–E4)",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(ECONOMICS_MODULES)],
        },
        {
            "id": "ch6e_pedagogy",
            "chapter": "Chapter 6E",
            "title": "Social Science — Pedagogy (P1–P2)",
            "title_ta": "சமூக அறிவியல் — கற்பித்தல் முறைகள் (P1–P2)",
            "modules": [norm_module(m, i + 1) for i, m in enumerate(SOCIAL_PEDAGOGY_MODULES)],
        },
    ]
    return {"chapters": chapters}


def export_rapid() -> dict:
    sections = [
        {"id": "dates", "title": "12.1 Important History Dates & Chronology", "headers": ["Period / Date", "Landmark Historical Event & Exam Link"], "rows": rr.HISTORY_DATES},
        {"id": "personalities", "title": "12.2 Important Personalities, Books & Founders", "headers": ["Personality / Scholar", "Major Works, Contributions & Theories"], "rows": rr.PERSONALITIES_TABLE},
        {"id": "constitution", "title": "12.3 Constitutional Articles, Amendments & Defence Facts", "headers": ["Provision / Amendment", "Verified Rule & Exam Trap Clue"], "rows": rr.CONSTITUTION_RAPID},
        {"id": "geography", "title": "12.4 Geography Facts, Extremes & Map Locations", "headers": ["Geography Theme", "Verified Values, Layers, Rocks, Rivers & Acts"], "rows": rr.GEOGRAPHY_MAP_RAPID},
        {"id": "economics", "title": "12.5 Economics Concepts, Formulas & TN Economy Data", "headers": ["Economic Pillar", "Key Formulas, Laws, Taxes & Tamil Nadu Stats"], "rows": rr.ECONOMICS_RAPID},
        {"id": "cdp_theories", "title": "12.6 Child Development & Psychology Theories Matrix", "headers": ["Theory / Domain", "Originator, Stages, Scales & Exam Distinctions"], "rows": rr.CDP_THEORIES_RAPID},
        {"id": "grammar", "title": "12.7 Tamil & English Grammar One-Shot Rules", "headers": ["Grammar Pillar", "High-Frequency Sutra / Usage Rules"], "rows": rr.GRAMMAR_ONE_SHOT},
        {"id": "pedagogy", "title": "12.8 Teaching Methodology & Educational Evaluation", "headers": ["Pedagogy Domain", "Core Method, Sequence & Classroom Role"], "rows": rr.TEACHING_METHODOLOGY_RAPID},
        {"id": "confused", "title": "12.9 Frequently Confused Facts & TRB Discrepancy Alerts", "headers": ["Trap Topic", "Exact Truth vs Exam Misconception"], "rows": rr.CONFUSED_FACTS_TRAPS},
        {"id": "oneliners", "title": "12.10 105 High-Yield Rapid One-Liner Q&As", "headers": ["Rapid Question", "Direct Verified Answer"], "rows": rr.ONE_LINER_QA},
    ]
    return {"sections": sections}


def export_meta() -> dict:
    return {
        "notification_analysis": ms.NOTIFICATION_ANALYSIS,
        "official_paper_allocation": ms.OFFICIAL_PAPER_ALLOCATION,
        "estimated_ss_distribution": ms.ESTIMATED_SS_DISTRIBUTION,
        "observed_pattern_cautions": ms.OBSERVED_PATTERN_CAUTIONS,
        "omr_exam_strategy": ms.OMR_EXAM_STRATEGY,
        "syllabus_checklist": ms.SYLLABUS_CHECKLIST,
        "pyq_frequency_data": ms.PYQ_FREQUENCY_DATA,
        "july_2026_qualitative_note": ms.JULY_2026_QUALITATIVE_NOTE,
        "mock_variation_summary": ms.MOCK_VARIATION_SUMMARY,
        "strategy_reality_guide": ms.STRATEGY_REALITY_AND_ACCURACY_GUIDE,
        "error_log_examples": [r for r in ms.ERROR_LOG_TEMPLATE if any(str(c).strip() for c in r)],
        "revision_plan_17_days": ms.REVISION_PLAN_17_DAYS,
        "final_exam_day_checklist": ms.FINAL_EXAM_DAY_CHECKLIST,
        "verified_sources": ms.VERIFIED_SOURCES,
        "validation_ledger": ms.VALIDATION_THREE_ROUND_LEDGER,
        "audit_report": ms.AUDIT_REPORT,
        "final_freeze_decision": ms.FINAL_FREEZE_DECISION,
    }


def export_questions() -> dict:
    pyq_23_cdp = [q for q in CDP_PYQS if "15 Feb 2023" in q["source"]]
    pyq_23_ss = [q for q in SOCIAL_SCIENCE_PYQS if "15 Feb 2023" in q["source"]]
    jul_26 = (
        [q for q in CDP_PYQS if "05 Jul 2026" in q["source"]]
        + [q for q in SOCIAL_SCIENCE_PYQS if "05 Jul 2026" in q["source"]]
        + JULY_2026_ADDITIONAL
    )
    pyq_2019 = CDP_2019 + TAMIL_2019 + ENGLISH_2019 + SOCIAL_SCIENCE_2019
    pyq_2023 = pyq_23_cdp + TAMIL_PYQS + ENGLISH_PYQS + pyq_23_ss
    ch8_bank = CDP_CHALLENGE + MOCK2_CDP + TAMIL_CHALLENGE + MOCK2_TAMIL + ENGLISH_CHALLENGE + MOCK2_ENGLISH + SS_CHALLENGE + MOCK2_SOCIAL_SCIENCE

    pool_defs = [
        ("mock_1", "Mock Test 1: Blueprint & Conceptual Simulation (150 Qs)", "Mock", True, MOCK_TEST_1_FRESH),
        ("mock_2", "Mock Test 2: Standard Difficulty Mix & SCERT VI–VIII (150 Qs)", "Mock", True, MOCK_TEST_2_FRESH),
        ("mock_3", "Mock Test 3: Concept Application & SCERT VIII–X (150 Qs)", "Mock", True, MOCK_TEST_3_FRESH),
        ("mock_4", "Mock Test 4: Samacheer Boxes, Numbers & Maps (150 Qs)", "Mock", True, MOCK_TEST_4_FRESH),
        ("mock_5", "Mock Test 5: Match-the-Following, Numericals & Scenarios (150 Qs)", "Mock", True, MOCK_TEST_5_FRESH),
        ("mock_6", "Mock Test 6: Statement & Assertion–Reason Finale (150 Qs)", "Mock", True, MOCK_TEST_6_FRESH),
        ("ch9_highpri", "High-Priority Expected 2026 Challenge (150 Qs)", "Challenge", True, HIGH_PRIORITY_MCQS),
        ("2019_pyq", "Official 09-Jun-2019 Paper II — Final Key Set D (150 Qs)", "Official PYQ", True, pyq_2019),
        ("2023_pyq", "Official 15-Feb-2023 FN Paper II — Tentative Key & 7 Overrides (150 Qs)", "Official Paper (Tentative Key)", True, pyq_2023),
        ("ch8_bank", "Audited Core Subject Question Bank (300 Qs)", "Practice Bank", False, ch8_bank),
        ("jul26_mem", "05-Jul-2026 Memory-Based Recollections (8 Qs — Non-Official)", "Memory-Based", False, jul_26),
        ("stc26_sample", "TRB STC-26 Official Sample Paper (5 Qs)", "Official Sample", False, STC26_NOTABLE_PYQS),
    ]

    pools_meta = []
    questions_out = []
    global_idx = 0
    for pid, title, cat, is_full_exam, lst in pool_defs:
        pools_meta.append({
            "id": pid,
            "title": title,
            "category": cat,
            "count": len(lst),
            "is_full_exam": is_full_exam,
        })
        for seq_i, q in enumerate(lst, 1):
            global_idx += 1
            qno = q.get("qno", seq_i)
            src = q.get("source", "")
            questions_out.append({
                "uid": f"{pid}:{seq_i}",
                "idx": global_idx,
                "pool": pid,
                "seq": seq_i,
                "qno": qno,
                "subject": detect_subject(src, qno if is_full_exam else 0),
                "badge": badge_type(src),
                "source": src,
                "q_en": q.get("q_en", ""),
                "q_ta": q.get("q_ta", ""),
                "options": q["options"],
                "ans": q["ans"],
                "exp": q["exp"],
            })

    return {"pools": pools_meta, "questions": questions_out}


def main():
    ch = export_chapters()
    rp = export_rapid()
    mt = export_meta()
    qs = export_questions()

    (DATA_DIR / "chapters.json").write_text(json.dumps(ch, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "rapid.json").write_text(json.dumps(rp, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "meta_and_audit.json").write_text(json.dumps(mt, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA_DIR / "questions.json").write_text(json.dumps(qs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(
        f"Exported OK -> chapters={len(ch['chapters'])}, rapid_sections={len(rp['sections'])}, "
        f"pools={len(qs['pools'])}, questions={len(qs['questions'])}"
    )
    for fn in ("chapters.json", "rapid.json", "meta_and_audit.json", "questions.json"):
        fp = DATA_DIR / fn
        print(f"  {fn}: {fp.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
