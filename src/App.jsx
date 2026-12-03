import React, { useState, useEffect, useMemo, useRef } from "react";
import { BookOpen, Plus, Star, X, Library, ListChecks, Users, ChevronRight, BookMarked, RotateCcw, Search, Flag, Barcode, Heart, Pencil, Trash2, Sparkles, RefreshCw, AlertTriangle, TrendingUp, Award, MessageSquare, Archive } from "lucide-react";
import { watchAuthState, signInWithGoogle, signOutUser, SCHOOL_DOMAIN } from "./firebase";
import {
  ensureStudentDoc, subscribeStudents, addToSomeday, removeFromSomeday, addToSomedayExtra, removeFromSomedayExtra,
  subscribeReadingLog, addLogEntry, finishEntry, abandonEntry, editEntry, deleteEntry,
  subscribeLibraryBooks, subscribeCopies, addLibraryBook as fsAddLibraryBook, checkOutCopy, checkInCopy, bulkCheckIn as fsBulkCheckIn,
  updateLibraryBook, addCopiesToBook, deleteCopy, deleteLibraryBook,
  subscribeWishlist, addWishlistRequest, voteWishlist as fsVoteWishlist,
  lookupISBN, searchByTitle, isTeacherEmail, subscribeReadingStatus, addReadingStatus,
  subscribeVaultEntries, addVaultEntry, deleteVaultEntry, subscribeVaultComments, addVaultComment, updateVaultComment, deleteVaultComment,
  subscribeStatusNotes, addStatusNote, subscribeProofreadingLists, subscribeMyProofreadingList, saveProofreadingList,
  subscribeRoster, setRoster, dismissStall,
  subscribeVaultConfig, saveVaultConfig, resetVaultConfig,
} from "./firestore-data-layer";

// TODO: once you're running more than one class period through this, swap this
// constant for a real class-switcher (e.g. a code students enter, or a
// subdomain/query-param per class). Every Firestore doc is already tagged with
// classId, so the data model doesn't need to change — only this line does.
const CLASS_ID = "default";

// ---------- Design tokens ----------
const STYLES = `
  .rl-root {
    --paper: #EDE6D6;
    --paper-card: #F7F2E6;
    --ink: #2B2E26;
    --ink-soft: #5B5A4E;
    --green: #3F5B4F;
    --green-deep: #2C4239;
    --brass: #A9803F;
    --brass-light: #C9A56A;
    --rust: #A64B2A;
    --line: #C9BFA6;
    font-family: Georgia, 'Times New Roman', serif;
    background: var(--paper);
    color: var(--ink);
    min-height: 100%;
    padding: 0;
  }
  .rl-shell { max-width: 1020px; margin: 0 auto; padding: 28px 20px 60px; }
  .rl-header { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 12px; border-bottom: 3px double var(--green-deep); padding-bottom: 14px; margin-bottom: 4px; }
  .rl-title { font-size: 28px; font-weight: 700; letter-spacing: 0.3px; color: var(--green-deep); }
  .rl-title small { display: block; font-family: 'Courier New', monospace; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--brass); margin-top: 2px; }
  .rl-student { font-family: 'Courier New', monospace; font-size: 12px; color: var(--ink-soft); }

  .rl-shelf { display: flex; gap: 6px; margin: 22px 0 24px; border-bottom: 4px solid var(--green-deep); }
  .rl-spine {
    flex: 1; cursor: pointer; border: none; border-top-left-radius: 4px; border-top-right-radius: 4px;
    padding: 14px 6px 10px; font-family: 'Courier New', monospace; font-size: 12px; letter-spacing: 1px;
    text-transform: uppercase; display: flex; flex-direction: column; align-items: center; gap: 6px;
    color: var(--paper-card); background: var(--ink-soft); opacity: 0.55; transition: opacity 0.15s, transform 0.1s;
  }
  .rl-spine:hover { opacity: 0.8; }
  .rl-spine.active { opacity: 1; background: var(--green-deep); transform: translateY(-2px); }
  .rl-spine svg { width: 16px; height: 16px; }

  .rl-note { font-family: 'Courier New', monospace; font-size: 11.5px; color: var(--ink-soft); background: var(--paper-card); border: 1px dashed var(--line); padding: 8px 12px; border-radius: 3px; margin-bottom: 20px; }

  .rl-section-title { display: flex; align-items: center; gap: 8px; font-size: 15px; text-transform: uppercase; letter-spacing: 1.5px; color: var(--green-deep); margin: 26px 0 12px; font-family: 'Courier New', monospace; }
  .rl-section-title .rl-count { background: var(--brass); color: var(--paper-card); font-size: 10px; padding: 1px 7px; border-radius: 10px; }

  .rl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }

  .rl-card {
    background: var(--paper-card); border: 1px solid var(--line); border-left: 5px solid var(--green);
    border-radius: 3px; padding: 12px 14px 12px; box-shadow: 1px 2px 0 rgba(43,46,38,0.05);
  }
  .rl-card.abandoned { border-left-color: var(--rust); opacity: 0.9; }
  .rl-card-body { display: flex; gap: 10px; }
  .rl-cover { width: 44px; height: 64px; object-fit: cover; border: 1px solid var(--line); border-radius: 2px; background: #ddd6c4; flex-shrink: 0; }
  .rl-cover-fallback { width: 44px; height: 64px; flex-shrink: 0; border: 1px solid var(--line); border-radius: 2px; background: var(--green); color: var(--paper-card); display: flex; align-items: center; justify-content: center; font-family: Georgia, serif; font-weight: 700; font-size: 18px; }
  .rl-card-text { flex: 1; min-width: 0; }
  .rl-card-title { font-weight: 700; font-size: 15px; line-height: 1.25; }
  .rl-card-author { font-size: 12.5px; color: var(--ink-soft); margin-top: 1px; }
  .rl-tagrow { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; font-family: 'Courier New', monospace; font-size: 10.5px; color: var(--ink-soft); flex-wrap: wrap; gap: 4px; }
  .rl-genre-tag { background: var(--green); color: var(--paper-card); padding: 2px 7px; border-radius: 2px; text-transform: uppercase; letter-spacing: 0.5px; }
  .rl-reason-tag { background: var(--rust); color: var(--paper-card); padding: 2px 7px; border-radius: 2px; text-transform: uppercase; letter-spacing: 0.5px; font-size: 10px; margin-top: 6px; display: inline-block; }
  .rl-flag { background: var(--rust); color: #fff; font-family: 'Courier New', monospace; font-size: 10px; padding: 3px 7px; border-radius: 2px; margin-top: 8px; display: inline-flex; align-items: center; gap: 4px; }
  .rl-btnrow { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }

  .rl-btn { font-family: 'Courier New', monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid var(--green-deep); background: transparent; color: var(--green-deep); padding: 6px 9px; border-radius: 2px; cursor: pointer; display: flex; align-items: center; gap: 5px; }
  .rl-btn:hover { background: var(--green-deep); color: var(--paper-card); }
  .rl-btn.solid { background: var(--green-deep); color: var(--paper-card); }
  .rl-btn.solid:hover { background: var(--green); }
  .rl-btn.rust { border-color: var(--rust); color: var(--rust); }
  .rl-btn.rust:hover { background: var(--rust); color: var(--paper-card); }
  .rl-btn.small { padding: 4px 7px; font-size: 10px; }
  .rl-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .rl-btn:disabled:hover { background: transparent; color: var(--green-deep); }

  .rl-stars { display: flex; align-items: center; gap: 2px; margin-top: 8px; }
  .rl-stars span { font-family: 'Courier New', monospace; font-size: 11px; color: var(--brass); margin-left: 4px; }
  .rl-review { font-size: 12.5px; line-height: 1.5; margin-top: 8px; font-style: italic; color: var(--ink); border-top: 1px dotted var(--line); padding-top: 8px; }

  .rl-empty { font-family: 'Courier New', monospace; font-size: 12px; color: var(--ink-soft); padding: 18px; border: 1px dashed var(--line); border-radius: 3px; text-align: center; }

  .rl-overlay { position: fixed; inset: 0; background: rgba(43,46,38,0.45); display: flex; align-items: center; justify-content: center; z-index: 40; padding: 16px; overflow-y: auto; }
  .rl-modal { background: var(--paper-card); border: 1px solid var(--line); border-top: 6px solid var(--green-deep); width: 100%; max-width: 440px; padding: 20px; border-radius: 3px; position: relative; margin: auto; }
  .rl-modal h3 { font-size: 17px; margin-bottom: 12px; color: var(--green-deep); }
  .rl-close { position: absolute; top: 12px; right: 12px; cursor: pointer; color: var(--ink-soft); background: none; border: none; }
  .rl-field { margin-bottom: 12px; }
  .rl-field label { display: block; font-family: 'Courier New', monospace; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--ink-soft); margin-bottom: 4px; }
  .rl-field input, .rl-field select, .rl-field textarea { width: 100%; padding: 7px 9px; border: 1px solid var(--line); border-radius: 2px; background: #fff; font-family: Georgia, serif; font-size: 13.5px; color: var(--ink); }
  .rl-field textarea { min-height: 70px; resize: vertical; }
  .rl-isbn-row { display: flex; gap: 6px; }
  .rl-isbn-row input { flex: 1; }
  .rl-isbn-status { font-family: 'Courier New', monospace; font-size: 10.5px; margin-top: 5px; color: var(--ink-soft); }
  .rl-autocomplete-wrap { position: relative; }
  .rl-autocomplete-list { position: absolute; top: 100%; left: 0; right: 0; z-index: 30; background: #fff; border: 1px solid var(--line); border-top: none; border-radius: 0 0 3px 3px; max-height: 220px; overflow-y: auto; box-shadow: 0 4px 10px rgba(43,46,38,0.15); }
  .rl-autocomplete-item { display: flex; align-items: center; gap: 8px; padding: 7px 9px; cursor: pointer; font-size: 13px; border-bottom: 1px solid var(--paper); }
  .rl-autocomplete-item:last-child { border-bottom: none; }
  .rl-autocomplete-item:hover { background: var(--paper); }
  .rl-autocomplete-item img { width: 24px; height: 34px; object-fit: cover; flex-shrink: 0; background: #ddd6c4; }
  .rl-autocomplete-item .a { color: var(--ink-soft); font-size: 11.5px; }
  .rl-rating-row { display: flex; gap: 4px; flex-wrap: wrap; }
  .rl-rate-pip { width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--brass); background: transparent; color: var(--brass); font-family: 'Courier New', monospace; font-size: 11px; cursor: pointer; }
  .rl-rate-pip.on { background: var(--brass); color: #fff; }

  .rl-lib-recos { background: var(--green-deep); color: var(--paper-card); border-radius: 4px; padding: 14px 16px; margin-bottom: 20px; }
  .rl-lib-recos h4 { font-family: 'Courier New', monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: var(--brass-light); margin-bottom: 8px; }
  .rl-reco-list { display: flex; gap: 10px; flex-wrap: wrap; }
  .rl-reco-pill { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.25); padding: 6px 10px; border-radius: 3px; font-size: 12.5px; display: flex; align-items: center; gap: 8px; }

  .rl-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 22px; }
  .rl-stat { background: var(--paper-card); border: 1px solid var(--line); border-radius: 3px; padding: 12px 14px; }
  .rl-stat.clickable { cursor: pointer; transition: border-color 0.15s; }
  .rl-stat.clickable:hover { border-color: var(--green-deep); }
  .rl-stat .num { font-size: 24px; font-weight: 700; color: var(--green-deep); }
  .rl-stat .label { font-family: 'Courier New', monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--ink-soft); }

  .rl-bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; font-family: 'Courier New', monospace; font-size: 11.5px; }
  .rl-bar-label { width: 150px; flex-shrink: 0; color: var(--ink-soft); }
  .rl-bar-track { flex: 1; background: var(--line); height: 12px; border-radius: 2px; overflow: hidden; }
  .rl-bar-fill { background: var(--green); height: 100%; }
  .rl-bar-fill.rust { background: var(--rust); }
  .rl-bar-val { width: 24px; text-align: right; color: var(--ink-soft); }

  .rl-student-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 12px; background: var(--paper-card); border: 1px solid var(--line); border-radius: 3px; margin-bottom: 6px; font-size: 13px; }
  .rl-student-row .name { font-weight: 700; }
  .rl-student-row .meta { font-family: 'Courier New', monospace; font-size: 10.5px; color: var(--ink-soft); }

  .rl-filter-bar { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }
  .rl-filter-bar input, .rl-filter-bar select { font-family: 'Courier New', monospace; font-size: 12px; padding: 7px 9px; border: 1px solid var(--line); border-radius: 2px; background: var(--paper-card); color: var(--ink); }
  .rl-filter-bar label { font-family: 'Courier New', monospace; font-size: 11px; color: var(--ink-soft); display: flex; align-items: center; gap: 5px; }

  .rl-copy-dots { display: flex; gap: 4px; margin-top: 8px; }
  .rl-dot { width: 11px; height: 11px; border-radius: 50%; background: var(--line); border: 1px solid var(--ink-soft); }
  .rl-dot.avail { background: var(--green); border-color: var(--green-deep); }
  .rl-dot.out { background: var(--brass); border-color: var(--brass); }

  .rl-wish-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--paper-card); border: 1px solid var(--line); border-left: 4px solid var(--brass); border-radius: 3px; padding: 10px 12px; margin-bottom: 8px; flex-wrap: wrap; }
  .rl-wish-row .info { font-size: 13px; }
  .rl-wish-row .info .t { font-weight: 700; }
  .rl-wish-row .info .a { color: var(--ink-soft); font-size: 12px; }
  .rl-wish-row .votes { font-family: 'Courier New', monospace; font-size: 11px; color: var(--brass); display: flex; align-items: center; gap: 6px; }

  .rl-checkout-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px; border-bottom: 1px dotted var(--line); font-size: 12.5px; }
  .rl-checkout-row:last-child { border-bottom: none; }
  .rl-checkout-row .who { font-weight: 700; }
  .rl-checkout-row .days { font-family: 'Courier New', monospace; font-size: 11px; color: var(--rust); }

  .rl-icon-btn { border: 1px solid var(--line); background: var(--paper-card); color: var(--ink-soft); width: 24px; height: 24px; border-radius: 2px; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
  .rl-icon-btn:hover { border-color: var(--green-deep); color: var(--green-deep); }
  .rl-icon-btn.danger:hover { border-color: var(--rust); color: var(--rust); }
  .rl-card-corner { display: flex; gap: 4px; margin-left: auto; }

  .rl-identity { background: linear-gradient(135deg, var(--green-deep), var(--green)); color: var(--paper-card); border-radius: 4px; padding: 16px 18px; margin-bottom: 22px; display: flex; flex-wrap: wrap; gap: 22px; align-items: center; }
  .rl-identity h4 { font-family: 'Courier New', monospace; font-size: 10.5px; text-transform: uppercase; letter-spacing: 1.5px; color: var(--brass-light); margin-bottom: 10px; width: 100%; display: flex; align-items: center; gap: 6px; }
  .rl-identity-stat { text-align: left; }
  .rl-identity-stat .num { font-size: 20px; font-weight: 700; }
  .rl-identity-stat .label { font-family: 'Courier New', monospace; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.85; }

  .rl-social-proof { font-family: 'Courier New', monospace; font-size: 10px; color: var(--brass); margin-top: 6px; display: flex; align-items: center; gap: 4px; }

  .rl-spoiler-hint { display: flex; align-items: flex-start; gap: 6px; font-family: 'Courier New', monospace; font-size: 10px; color: var(--ink-soft); margin-top: 5px; }
  .rl-spoiler-hint.warn { color: var(--rust); }

  .rl-bulk-bar { display: flex; justify-content: flex-end; margin-bottom: 4px; }

  .rl-gate { min-height: 60vh; display: flex; align-items: center; justify-content: center; }

  .rl-poster-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px; margin-bottom: 24px; }
  .rl-poster-card { background: var(--paper-card); border: 1px solid var(--line); border-radius: 4px; overflow: hidden; box-shadow: 2px 3px 0 rgba(43,46,38,0.08); text-align: center; }
  .rl-poster-rank { background: var(--green-deep); color: var(--paper-card); font-family: 'Courier New', monospace; font-size: 11px; padding: 3px; letter-spacing: 1px; }
  .rl-poster-cover { width: 100%; height: 180px; object-fit: cover; background: #ddd6c4; display: block; }
  .rl-poster-cover-fallback { width: 100%; height: 180px; background: var(--green); color: var(--paper-card); display: flex; align-items: center; justify-content: center; font-size: 34px; font-weight: 700; font-family: Georgia, serif; }
  .rl-poster-info { padding: 10px 10px 12px; }
  .rl-poster-info .t { font-weight: 700; font-size: 13px; line-height: 1.3; }
  .rl-poster-info .a { font-size: 11px; color: var(--ink-soft); margin-top: 2px; }

  .rl-rank-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-bottom: 1px dotted var(--line); }
  .rl-rank-row:last-child { border-bottom: none; }
  .rl-rank-num { font-family: 'Courier New', monospace; font-size: 13px; color: var(--brass); width: 22px; flex-shrink: 0; }
  .rl-rank-row .t { font-weight: 700; font-size: 13.5px; }
  .rl-rank-row .a { color: var(--ink-soft); font-size: 12px; margin-left: 4px; }
  .rl-rank-row .score { margin-left: auto; font-family: 'Courier New', monospace; font-size: 12px; color: var(--green-deep); white-space: nowrap; }

  .rl-review-item { border-bottom: 1px dotted var(--line); padding: 10px 0; }
  .rl-review-item:last-child { border-bottom: none; }
  .rl-review-item .who { font-weight: 700; font-size: 13px; }

  .rl-locked { text-align: center; padding: 40px 20px; font-family: 'Courier New', monospace; font-size: 12.5px; color: var(--ink-soft); }
`;

const GENRES = ["Realistic Fiction", "Fantasy", "Sci-Fi", "Mystery/Thriller", "Historical Fiction", "Graphic Novel", "Memoir/Nonfiction", "Horror", "Poetry", "Adventure"];
const ABANDON_REASONS = [
  "Didn't interview the book properly",
  "Peer-pressure read (friends were reading it)",
  "Loyalty read (liked the author's other work)",
  "Too early — too challenging for me right now",
  "Series-loyalty read",
  "Parent read (gift or recommendation)",
  "Author spread the series thin",
  "Reading in too-small chunks",
  "Theme didn't match my mood",
  "Other (write your own)",
];
const ABANDON_OTHER = "Other (write your own)";

const INTERVIEW_TECHNIQUES = [
  "Read the blurb",
  "Sampled a page or two",
  "Checked for tough vocabulary",
  "Asked a friend or teacher",
  "Recognized the author",
  "Continuing a series",
  "Cover or title caught my eye",
];

const PRE_ABANDON_CHECKLIST = [
  "Read at least 25 pages",
  "Asked a friend or teacher if it gets better",
  "Skipped or skimmed ahead",
  "Read the last two chapters",
  "Checked the chapter titles",
  "Re-read the blurb",
  "Pushed through unfamiliar names",
];

const MOOD_OPTIONS = [
  { emoji: "🔥", label: "Love it! Can't put it down." },
  { emoji: "😁", label: "It's good, I want to read it." },
  { emoji: "😐", label: "It's ok, but I drift a little or have to be reminded." },
  { emoji: "😴", label: "It's really boring, I need a new book." },
];

// Check-in: a short monitoring-for-meaning moment. Students first rate how well
// the reading is making sense, then practice one strategy with a prompt.
const MEANING_OPTIONS = [
  { label: "Making sense", hint: "I understand what I just read." },
  { label: "A little fuzzy", hint: "Some parts are unclear." },
  { label: "Lost", hint: "I'm not following this." },
];
const SELF_CHECK_LINE = "Ask yourself: Do I understand what I just read? Can I put it in my own words? Does it match what I already know?";
const FIXUP_MOVES = [
  "Find exactly where I got confused",
  "Reread it more slowly",
  "Read ahead to see if it clears up",
  "Look up or break apart unfamiliar words",
  "Use the picture, map or chart",
  "Ask someone or check a reference",
];
const CHECKIN_STRATEGIES = [
  { key: "Visualize", prompts: [
    "What picture forms in your mind as you read this part?",
    "Which sensory details (sights, sounds, smells) stand out right now?",
    "Sketch or describe what this setting looks like in 60 seconds.",
  ] },
  { key: "Summarize", prompts: [
    "What were the most important events or facts in this section?",
    "How would you explain the main idea to someone who hasn't read it?",
    "In your own words, what happened from beginning to end?",
  ] },
  { key: "Ask a question", prompts: [
    "What is one 'thin' question (answered right in the text) and one 'thick' question (needs deeper thought) you have?",
    "What is confusing or unclear that you need answered?",
    "Why do you think the author chose to write it this way?",
  ] },
  { key: "Predict", prompts: [
    "Based on the title, cover or what you've read, what do you think happens next?",
    "What clues in the text led you to that guess?",
    "Was your prediction correct, or did the story turn out differently? What changed your mind?",
  ] },
  { key: "Infer", prompts: [
    "What is the author suggesting without saying it directly?",
    "How is the character feeling right now, and which clues show you that?",
    "Why do you think the character acted that way?",
  ] },
  { key: "Connect", prompts: [
    "How does this remind you of something in your own life (text-to-self)?",
    "How is this similar to another book, movie or article you know (text-to-text)?",
    "How does this relate to a real-world event or issue (text-to-world)?",
  ] },
  { key: "Look back", prompts: [
    "Can you retell the main events or facts in your own words?",
    "What details were most important, and what could you leave out?",
    "How did your predictions change as you read?",
    "What is one question you still have?",
  ] },
];

// Thought Vault: "Tracking Your Thinking" categories. Source: Tracking Your
// Thinking Over the Course of a Book (Santman / Gallagher, adapted).
//   - starters:  sentence starters offered while the student writes the entry
//   - questions: the teacher-authored "Ask yourself" list; the required
//                follow-up is drawn from here (never AI-generated)
// The category's name is what gets saved as the entry's tag.
// Code-managed for now: to change any of this, edit it here (or ask in chat).
const VAULT_TRACKING = [
  {
    name: "Character Tracking", short: "Char",
    questions: [
      "How does the character change? What causes the change?",
      "What does the character want? What is standing in the way?",
      "What insights or realizations does the character gain?",
      "What does this scene or event mean to the character?",
      "What questions does the character ask about themselves or about what is happening around them?",
      "What advice does the character receive? Do they listen to it? Why or why not?",
      "What choice does the character make here, and what does it reveal about them?",
      "How do other characters see this character? Are they right?",
    ],
    starters: [
      "This is significant to the character because . . .",
      "At first, _____ seemed . . ., but now . . .",
      "_____ wants . . ., but . . .",
      "_____’s choice to . . . shows that . . .",
      "When _____ says “. . . ,” it reveals . . .",
      "_____ is starting to realize . . .",
      "The relationship between _____ and _____ is changing because . . .",
      "I don’t trust _____ because . . .",
      "If I were _____, I would . . . because . . .",
    ],
  },
  {
    name: "Thought Tracking", short: "TT",
    questions: [
      "What is confusing at the beginning of the book? Does the confusion remain, or does it clear up?",
      "What passages, sentences, or words do you find confusing? Show evidence that you are dealing with the confusion.",
      "What predictions have you made? Were they right?",
      "Where has your thinking about a character, event, or idea shifted?",
    ],
    starters: [
      "I used to think . . ., but now I think . . .",
      "I still think . . ., but I’d like to add . . .",
      "Others think . . ., but I think . . .",
      "This passage makes me think that . . .",
      "I was confused when . . . Now I understand that . . .",
      "I am confused by . . ., so I . . . (reread, looked back at…, kept reading to see…)",
      "I predicted . . ., and it turned out . . .",
      "I’m changing my mind about . . . because . . .",
      "At first I didn’t notice . . ., but now I see . . .",
      "This connects to an earlier part of the book when . . .",
      "I’m starting to see a pattern: . . .",
      "A question I still have is . . .",
    ],
  },
  {
    name: "Big Ideas and Plot Tracking", short: "Plot",
    questions: [
      "What is the problem or conflict? How does the reader know?",
      "What was the inciting incident? What does it tell us about the conflict?",
      "What is at stake? Who stands to win or lose?",
      "How has the conflict grown or shifted since the beginning?",
      "Whose story is this? Whose voices or perspectives are missing?",
    ],
    starters: [
      "This is a “triangle” of rising action, and it fits into the larger plot by . . .",
      "This scene is the moment of truth (climax) because . . .",
      "The shape of the plot so far is . . .",
      "The conflict is really between _____ and _____ because . . .",
      "The stakes just got higher because . . .",
      "This event is a consequence of . . .",
      "This turning point changes everything because . . .",
      "The central issue is . . .",
      "The author is suggesting that . . .",
      "This scene shows that one of the themes might be . . .",
      "One message the book is sending about _____ is that . . .",
      "The title connects to the story because . . .",
      "The ending suggests that . . .",
    ],
  },
  {
    name: "Technique Tracking", short: "Tech",
    questions: [
      "What literary devices are used (e.g., foreshadowing, metaphor, flashback, flash-forward)? Why is the author using them here?",
      "Who is telling the story? How does that shape what we know and don’t know?",
      "How does the author’s word choice create mood or tone?",
      "What does the setting add to the story?",
      "Why might the author begin or end a chapter at this moment?",
    ],
    starters: [
      "The author is using this plot device (Chekhov’s gun, red herring, deus ex machina, MacGuffin, etc.) to . . .",
      "The author is repeating this image, event, object, or phrase because . . .",
      "A possible symbol is . . . It might stand for . . .",
      "This comparison of _____ to _____ suggests . . .",
      "The author’s word choice (“. . .”) creates a mood of . . .",
      "The tone shifts from _____ to _____ when . . .",
      "The author tells this part from _____’s point of view so that . . .",
      "The author slows down (or speeds up) here to . . .",
      "The author ends the chapter here to . . .",
      "The author keeps information about . . . hidden in order to . . .",
      "This setting matters because . . .",
    ],
  },
  {
    // Not part of Tracking Your Thinking; kept from the earlier Hero's Journey
    // tag set. Shown as a separate, optional lens. Delete this block to remove it.
    name: "Hero's Journey", short: "", separate: true,
    questions: [
      "What details show you what this character's everyday life is like?",
      "What, if anything, does this character want that they don't have yet?",
      "What event or message is pulling this character out of their everyday life?",
      "How does the character react at first, and what does that tell you about them?",
      "What is holding this character back from saying yes?",
      "What would they have to give up or risk if they went?",
      "Who is guiding or helping this character here, and what are they offering?",
      "What does the character still have to figure out on their own?",
      "What line is this character crossing, and what are they leaving behind?",
      "How is this new world different from the one they came from?",
      "Who is standing with this character, and who is against them? How can you tell?",
      "What is this challenge teaching the character about the new world?",
      "What is this character preparing for, and how are they getting ready?",
      "What do they seem most afraid of facing?",
      "What is the hardest moment the character faces here?",
      "What does this moment cost them?",
      "What does the character gain from getting through the ordeal?",
      "Is this something they were seeking, or something unexpected?",
      "What is pushing the character to head home or move on?",
      "What from the ordeal is still following them?",
      "What final test is the character facing, and how is it different from the earlier ones?",
      "What can the character do now that they could not have done at the start?",
      "What does the character bring back, and who benefits from it?",
      "How is the character's ordinary world different now that they're back?",
    ],
    starters: [
      "Ordinary World", "Call to Adventure", "Refusal of the Call", "Meeting the Mentor",
      "Crossing the Threshold", "Tests, Allies & Enemies", "Approach to the Inmost Cave",
      "The Ordeal", "The Reward", "The Road Back", "Resurrection", "Return with the Elixir",
    ].map((stage) => `This moment is the “${stage}” stage of the hero’s journey because . . .`),
  },
];

// Offered under "More starters" while writing an entry, for any category.
const QUICK_STARTERS = [
  "I noticed . . .", "I wonder . . .", "I was reminded of . . .", "I think . . .", "I predict . . .",
  "I’m surprised that . . .", "I’d like to know . . .", "I realized . . .", "I can picture . . .",
  "I’m not sure . . .", "I disagree with . . . because . . .", "I’m beginning to suspect . . .",
  "What if . . .", "If I were . . .", "If _____, then . . .", "One consequence of _____ could be . . .",
  "The central issue(s) here is (are) . . .", "Although it seems . . ., maybe . . .", "This matters because . . .",
];

// The required LAST step of every Vault entry. They push past retelling and
// into interpretation: the student must finish the sentence with a claim
// about meaning.
const THAT_STATEMENTS = [
  "This passage makes me think that . . .",
  "This makes me feel that . . .",
  "The author is suggesting that . . .",
  "This shows that . . .",
  "This suggests that . . .",
  "This reveals that . . .",
  "It’s significant that . . . because . . .",
  "The evidence points to the idea that . . .",
  "I’m beginning to believe that . . .",
];

// True while a starter still has unfilled blanks (". . ." or "_____").
const hasBlanks = (text) => /_{3,}|\. \. \./.test(text);
// Number of real words in a starter, ignoring the blanks.
const starterWordCount = (s) => s.replace(/\. \. \.|_{3,}/g, " ").trim().split(/\s+/).filter(Boolean).length;
const countWords = (t) => (t || "").trim().split(/\s+/).filter(Boolean).length;
// A student whose "Your thinking" + "that" statement reach this many words
// skips the follow-up question. Teachers can change it (0 = always ask) in the
// Vault editor; this is the default until they do.
const DEFAULT_FOLLOWUP_MIN_WORDS = 150;

const todayStr = () => new Date().toISOString().slice(0, 10);
const daysSince = (dateStr) => Math.floor((Date.now() - new Date(dateStr + "T00:00:00").getTime()) / 86400000);
const STALL_DAYS = 10;
// A book counts as stalled when nothing has been logged on it for STALL_DAYS —
// measured from its most recent Reading Status or Vault entry (or the start
// date, if it has none), not from the day it was started.

// Picks up to `count` random questions from the chosen tracking category's
// teacher-authored "Ask yourself" list, for the required follow-up step.
function pickFollowUpQuestions(categories, trackingName, count = 3) {
  const cat = categories.find((t) => t.name === trackingName);
  if (!cat) return [];
  return [...cat.questions].sort(() => Math.random() - 0.5).slice(0, count);
}

// Firestore Timestamps come through as objects with .toMillis()/.seconds, not
// plain numbers — this normalizes that (and tolerates a still-pending
// serverTimestamp(), which briefly reads as null right after a write).
function tsMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  return 0;
}

// Sorts status check-ins newest-first: by date, then by the exact moment
// they were created (so same-day entries land in true chronological order
// instead of whatever arbitrary order Firestore happened to return).
function sortStatusDesc(entries) {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return tsMillis(b.createdAt) - tsMillis(a.createdAt);
  });
}
function sortStatusAsc(entries) {
  return [...sortStatusDesc(entries)].reverse();
}

function guessGenre(subjects = []) {
  const s = subjects.join(" ").toLowerCase();
  if (s.includes("fantasy")) return "Fantasy";
  if (s.includes("science fiction")) return "Sci-Fi";
  if (s.includes("mystery") || s.includes("thriller")) return "Mystery/Thriller";
  if (s.includes("historical")) return "Historical Fiction";
  if (s.includes("graphic novel") || s.includes("comic")) return "Graphic Novel";
  if (s.includes("biography") || s.includes("memoir") || s.includes("nonfiction")) return "Memoir/Nonfiction";
  if (s.includes("horror")) return "Horror";
  if (s.includes("poetry")) return "Poetry";
  if (s.includes("adventure")) return "Adventure";
  return "Realistic Fiction";
}

const SPOILER_PHRASES = ["at the end", "in the end", "turns out", "dies", "kills", "the ending", "spoiler", "twist is"];
function spoilerCheck(text) {
  const low = text.toLowerCase();
  return SPOILER_PHRASES.find((p) => low.includes(p)) || null;
}

function countSentences(text) {
  const matches = (text || "").match(/[^.!?]+[.!?]+/g);
  if (matches) return matches.length;
  return (text || "").trim() ? 1 : 0;
}

// Booktalks are stored as four parts (hook/setup/stakes/pitch) so each can be
// checked separately, but read as one flowing paragraph. Falls back to the
// old single "review" field for entries saved before this existed.
function composeBookTalk(entry) {
  if (entry.hook || entry.setup || entry.stakes || entry.pitch) {
    return [entry.hook, entry.setup, entry.stakes, entry.pitch].filter(Boolean).join(" ");
  }
  return entry.review || "";
}

function Cover({ src, title }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <div className="rl-cover-fallback">{title?.[0] || "?"}</div>;
  }
  return <img className="rl-cover" src={src} alt="" onError={() => setFailed(true)} />;
}

function Stars({ value }) {
  return (
    <div className="rl-stars">
      {"★".repeat(Math.round(value / 2)).padEnd(5, "☆").split("").map((c, i) => (
        <span key={i} style={{ fontSize: 14, marginLeft: i === 0 ? 0 : -2 }}>{c}</span>
      ))}
      <span>{value}/10</span>
    </div>
  );
}

function LibraryBookCard({ book, uid, communityReadCounts, reviewCountsByTitle, mySomeday, onToggleSomeday, onCheckIn, onCheckOut, onShowReviews, onEdit }) {
  const b = book;
  const available = b.copies.filter((c) => c.status === "available").length;
  const myCopy = b.copies.find((c) => c.holderStudentId === uid);
  return (
    <div className="rl-card">
      <div className="rl-card-body">
        <Cover src={b.cover} title={b.title} />
        <div className="rl-card-text">
          <div className="rl-card-title">{b.title}</div>
          <div className="rl-card-author">{b.author}</div>
          <div className="rl-tagrow"><span className="rl-genre-tag">{b.genre}</span><span>{available}/{b.copies.length} on shelf</span></div>
          {b.location && <div className="rl-isbn-status" style={{ marginTop: 3 }}>📍 {b.location}</div>}
          <div className="rl-copy-dots">
            {b.copies.map((c) => <div key={c.id} className={`rl-dot ${c.status === "available" ? "avail" : "out"}`} title={c.status === "available" ? "Available" : "Checked out"} />)}
          </div>
          {communityReadCounts[b.title] > 0 && (
            <div className="rl-social-proof"><Users size={10} /> {communityReadCounts[b.title]} {communityReadCounts[b.title] === 1 ? "classmate has" : "classmates have"} read this</div>
          )}
          {reviewCountsByTitle[b.title] > 0 && (
            <button className="rl-btn small" style={{ marginTop: 6 }} onClick={() => onShowReviews(b.title)}>
              <MessageSquare size={11} /> {reviewCountsByTitle[b.title]} review{reviewCountsByTitle[b.title] > 1 ? "s" : ""}
            </button>
          )}
        </div>
      </div>
      <div className="rl-btnrow">
        {myCopy ? (
          <button className="rl-btn" onClick={() => onCheckIn(b.id)}>Return My Copy</button>
        ) : (
          <button className="rl-btn" disabled={available === 0} onClick={() => onCheckOut(b.id)}>{available === 0 ? "All checked out" : "Check Out"}</button>
        )}
        <button className="rl-btn small" onClick={() => onToggleSomeday(b.id)}>{mySomeday.includes(b.id) ? "★" : "☆"}</button>
        <span className="rl-card-corner">
          <button className="rl-icon-btn" title="Edit" onClick={() => onEdit(b)}><Pencil size={12} /></button>
        </span>
      </div>
    </div>
  );
}

// ---------- Teacher export (CSV) ----------
// Builds CSV text from what the page has already loaded, so it costs no extra
// Firestore reads and always reflects the log as it is right now. The columns
// match the Google Sheet tabs so the two can be compared side by side.
const csvCell = (v) => {
  const t = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
function downloadCsv(filename, rows) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Vault CSV columns, shared by the class export and the per-student download.
const VAULT_CSV_HEADER = ["Student", "Section", "Title", "Author", "Page", "Date", "Quote", "Idea", "Tags",
  "Follow-Up Question", "Follow-Up Answer", "That Statement", "Comments",
  "Entry Type", "Strategy", "Prompt", "Meaning Check", "Fix-Ups", "Proofreading Checked"];
const vaultCsvRow = (e, studentName, section, thread) => [
  studentName, section, e.title, e.author || "", e.page ?? "", e.date || "",
  e.quote || "", e.idea || "", (e.tags || []).join(", "),
  e.followUpQuestion || "", e.followUpAnswer || "", e.thatStatement || "", thread,
  e.kind === "checkin" ? "Check-in" : e.kind === "booktalk" ? "Booktalk" : "Thinking",
  e.strategy || "", e.prompt || "", e.meaning || "", (e.fixUps || []).join("; "),
  (e.proofItems || []).length ? `${(e.proofChecked || []).length} of ${e.proofItems.length}: ${(e.proofChecked || []).join("; ")}` : "",
];
const commentThread = (comments, entryId) => comments
  .filter((c) => c.entryId === entryId)
  .sort((a, b) => ((a.createdAt?.seconds ?? 9e12) - (b.createdAt?.seconds ?? 9e12)) || ((a.date || "") < (b.date || "") ? -1 : 1))
  .map((c) => `${c.authorName || (c.authorRole === "teacher" ? "Teacher" : "Student")} (${c.authorRole}, ${c.date || ""}): ${c.text}`)
  .join(" || ");
function exportReadingData({ students, roster, readingLog, vaultEntries, vaultComments = [], statusEntries = [], statusNotes = [], only = ["log", "vault", "status"] }) {
  // One cell per Vault entry: its comment thread, oldest first, e.g.
  // "Mr. Powers (teacher, 2026-11-06): ... || Ben (student, 2026-11-07): ..."
  const threadFor = (entryId) => vaultComments
    .filter((c) => c.entryId === entryId)
    .sort((a, b) => ((a.createdAt?.seconds ?? 9e12) - (b.createdAt?.seconds ?? 9e12)) || ((a.date || "") < (b.date || "") ? -1 : 1))
    .map((c) => `${c.authorName || (c.authorRole === "teacher" ? "Teacher" : "Student")} (${c.authorRole}, ${c.date || ""}): ${c.text}`)
    .join(" || ");
  const nameFor = (id) => students.find((s) => s.id === id)?.name || "Unknown";
  const sectionByEmail = {};
  roster.forEach((r) => { if (r.email) sectionByEmail[r.email.toLowerCase()] = r.section || ""; });
  const sectionFor = (id) => sectionByEmail[(students.find((s) => s.id === id)?.email || "").toLowerCase()] || "";
  const bookTalk = (e) => (e.hook || e.setup || e.stakes || e.pitch)
    ? [e.hook, e.setup, e.stakes, e.pitch].filter(Boolean).join(" ")
    : (e.review || "");
  const logRows = [
    ["Student", "Section", "Title", "Author", "Genre", "Status", "Date Started", "Date Finished", "Date Abandoned",
      "Rating", "Booktalk", "Abandon Reason", "Pages Read at Abandon", "Reflection to Author", "Reflection Next Time",
      "Why This Book", "Interviewing Techniques", "Prior Knowledge", "From Home"],
    ...readingLog.map((e) => [
      nameFor(e.studentId), sectionFor(e.studentId), e.title, e.author, e.genre, e.status,
      e.dateStarted || "", e.dateFinished || "", e.dateAbandoned || "", e.rating || "", bookTalk(e),
      e.reason || "", e.pagesReadAtAbandon ?? "", e.reflectionToAuthor || "", e.reflectionNextTime || "",
      e.whyThisBook || "", (e.interviewTechniques || []).join(", "), e.priorKnowledge || "", e.fromHome ? "Yes" : "",
    ]),
  ];
  const vaultRows = [
    VAULT_CSV_HEADER,
    ...vaultEntries.map((e) => vaultCsvRow(e, nameFor(e.studentId), sectionFor(e.studentId), threadFor(e.id))),
  ];
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  // Browsers can block several simultaneous downloads, so stagger them.
  let delay = 0;
  const send = (name, rows) => { const t = delay; delay += 400; setTimeout(() => downloadCsv(name, rows), t); };
  if (only.includes("log")) send(`reading-log_${stamp}.csv`, logRows);
  if (only.includes("vault")) send(`vault_${stamp}.csv`, vaultRows);
  // Conference check-ins with their private notes (teacher export only).
  const statusRows = [
    ["Student", "Section", "Title", "Page", "Date", "Mood", "Entered By", "Conference Note"],
    ...[...statusEntries]
      .sort((a, b) => ((a.date || "") < (b.date || "") ? -1 : 1))
      .map((e) => [
        nameFor(e.studentId), sectionFor(e.studentId), e.title || "", e.page ?? "", e.date || "",
        e.mood || "", e.enteredByName || "",
        [e.note, ...statusNotes.filter((n) => n.statusId === e.id).map((n) => n.text)].filter(Boolean).join(" || "),
      ]),
  ];
  if (only.includes("status")) send(`status-notes_${stamp}.csv`, statusRows);
  return { books: logRows.length - 1, vault: vaultRows.length - 1, status: statusRows.length - 1 };
}

export default function ReadingLogApp() {
  const [user, setUser] = useState(null); // Firebase Auth user object, or null
  const [authChecked, setAuthChecked] = useState(false);
  const [signInError, setSignInError] = useState("");
  const [isTeacher, setIsTeacher] = useState(false);

  const [students, setStudents] = useState([]);
  // Teachers load the whole class; a student loads their own entries plus every
  // classmate's finished books (two small listeners, merged below).
  const [logAll, setLogAll] = useState([]);
  const [logOwn, setLogOwn] = useState([]);
  const [logFinished, setLogFinished] = useState([]);
  const [libraryBooks, setLibraryBooks] = useState([]);
  const [copies, setCopies] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [statusEntries, setStatusEntries] = useState([]);
  const [vaultEntries, setVaultEntries] = useState([]);
  const [vaultComments, setVaultComments] = useState([]);
  const [statusNotes, setStatusNotes] = useState([]); // teacher-only conference notes
  const [proofLists, setProofLists] = useState([]); // teacher: every student's proofreading list
  const [myProofItems, setMyProofItems] = useState([]); // student: their own (max 3)
  const [roster, setRosterState] = useState([]);
  const readingLog = useMemo(() => {
    if (isTeacher) return logAll;
    const byId = new Map();
    [...logFinished, ...logOwn].forEach((e) => byId.set(e.id, e));
    return [...byId.values()];
  }, [isTeacher, logAll, logOwn, logFinished]);
  const [exportMsg, setExportMsg] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  const [copying, setCopying] = useState(false);
  const [studentGrouping, setStudentGrouping] = useState("block"); // "block" or "all"
  const [vaultConfig, setVaultConfig] = useState(null); // teacher-edited Vault lists, or null = built-in

  const [view, setView] = useState("log");
  const [addOpen, setAddOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(null);
  const [libAddOpen, setLibAddOpen] = useState(false);
  const [editLibraryBookId, setEditLibraryBookId] = useState(null); // library book id, or null
  const [editEntryState, setEditEntryState] = useState(null);
  const [reviewsFor, setReviewsFor] = useState(null); // title string, or null
  const [studentDetailId, setStudentDetailId] = useState(null); // student id, or null
  const [showFinishedList, setShowFinishedList] = useState(false);
  const [statusFor, setStatusFor] = useState(null); // book entry, or null
  const [vaultFor, setVaultFor] = useState(null); // book entry, or null
  const [exportOpen, setExportOpen] = useState(false); // student "Export my Vault" modal
  const [teacherExportOpen, setTeacherExportOpen] = useState(false);
  const [vaultPreview, setVaultPreview] = useState(null); // teacher "preview as student": { items, mode }
  const [teacherSection, setTeacherSection] = useState(""); // "" = all sections (teacher page filter)

  const [search, setSearch] = useState("");
  const [genreFilter, setGenreFilter] = useState("All");
  const [availOnly, setAvailOnly] = useState(false);

  const uid = user?.uid || null;

  // Watch auth state. Once signed in, create/update their student profile
  // from their Google account, check teacher status, then subscribe to
  // everything for the class.
  useEffect(() => {
    let dataUnsubs = [];
    const authUnsub = watchAuthState((u) => {
      setUser(u);
      setAuthChecked(true);
      dataUnsubs.forEach((fn) => fn && fn());
      dataUnsubs = [];
      if (u) {
        ensureStudentDoc(u.uid, u.displayName || u.email, u.email, CLASS_ID);
        isTeacherEmail(u.email).then(setIsTeacher);
        dataUnsubs = [
          subscribeStudents(CLASS_ID, setStudents),
          subscribeLibraryBooks(CLASS_ID, setLibraryBooks),
          subscribeCopies(CLASS_ID, setCopies),
          subscribeWishlist(CLASS_ID, setWishlist),
          subscribeVaultConfig(CLASS_ID, setVaultConfig),
        ];
      } else {
        setIsTeacher(false);
      }
    });
    return () => {
      authUnsub && authUnsub();
      dataUnsubs.forEach((fn) => fn && fn());
    };
  }, []);

  async function handleSignIn() {
    setSignInError("");
    try {
      await signInWithGoogle();
    } catch (err) {
      setSignInError(err.message || "Sign-in failed. Try again.");
    }
  }

  const me = students.find((s) => s.id === uid);
  const myName = me?.name || user?.displayName || null;
  const mySomeday = me?.someday || [];
  // Books saved from Books We Love that aren't on the class library shelf.
  const mySomedayExtra = me?.somedayExtra || [];
  const normTitle = (t) => (t || "").trim().toLowerCase();

  const library = useMemo(
    () => libraryBooks.map((b) => ({ ...b, copies: copies.filter((c) => c.bookId === b.id) })),
    [libraryBooks, copies]
  );

  const current = readingLog.filter((e) => e.studentId === uid);
  const reading = current.filter((b) => b.status === "reading");
  const finished = current.filter((b) => b.status === "finished");
  const abandoned = current.filter((b) => b.status === "abandoned");

  // "Top Genre" and recommendations are now driven by how a student actually
  // RATED finished books, not just how often they picked a genre — a genre
  // read five times at a 4/10 shouldn't outrank one read twice at 9/10.
  const genreRatings = useMemo(() => {
    const scores = {};
    finished.forEach((b) => {
      if (!scores[b.genre]) scores[b.genre] = { total: 0, count: 0 };
      scores[b.genre].total += b.rating;
      scores[b.genre].count += 1;
    });
    return Object.entries(scores)
      .map(([genre, s]) => ({ genre, avg: s.total / s.count, count: s.count }))
      .sort((a, b) => b.avg - a.avg || b.count - a.count);
  }, [finished]);
  const favoriteGenre = genreRatings[0]?.genre || null;

  const authorRatings = useMemo(() => {
    const scores = {};
    finished.forEach((b) => {
      if (!scores[b.author]) scores[b.author] = { total: 0, count: 0 };
      scores[b.author].total += b.rating;
      scores[b.author].count += 1;
    });
    return Object.entries(scores)
      .map(([author, s]) => ({ author, avg: s.total / s.count, count: s.count }))
      .sort((a, b) => b.avg - a.avg || b.count - a.count);
  }, [finished]);
  const favoriteAuthor = authorRatings[0]?.author || null;

  // Don't recommend anything already logged OR already sitting on the someday list.
  const readTitles = new Set(current.map((b) => b.title));
  const somedayTitles = new Set([
    ...mySomeday.map((id) => library.find((b) => b.id === id)?.title).filter(Boolean),
    ...mySomedayExtra.map((x) => x.title),
  ]);
  const excludedTitles = new Set([...readTitles, ...somedayTitles]);

  const recos = library
    .filter((b) => !excludedTitles.has(b.title) && (b.genre === favoriteGenre || b.author === favoriteAuthor))
    .sort((a, b) => (b.author === favoriteAuthor ? 1 : 0) - (a.author === favoriteAuthor ? 1 : 0))
    .slice(0, 3);

  const communityReadCounts = useMemo(() => {
    const counts = {};
    const seenPerStudent = {};
    readingLog.forEach((e) => {
      if (e.studentId === uid) return;
      if (e.status !== "finished") return; // classmates' in-progress books are private
      seenPerStudent[e.studentId] = seenPerStudent[e.studentId] || new Set();
      if (!seenPerStudent[e.studentId].has(e.title)) {
        seenPerStudent[e.studentId].add(e.title);
        counts[e.title] = (counts[e.title] || 0) + 1;
      }
    });
    return counts;
  }, [readingLog, uid]);

  // Reviews are per book TITLE across the whole class, not just what you
  // wrote yourself — this is what powers the "See reviews" buttons.
  const reviewCountsByTitle = useMemo(() => {
    const counts = {};
    readingLog.forEach((e) => {
      if (e.status === "finished" && composeBookTalk(e)) counts[e.title] = (counts[e.title] || 0) + 1;
    });
    return counts;
  }, [readingLog]);

  function getReviewsForTitle(title) {
    return readingLog
      .filter((e) => e.title === title && e.status === "finished" && composeBookTalk(e))
      .map((e) => ({ ...e, studentName: students.find((s) => s.id === e.studentId)?.name || "A classmate" }))
      .sort((a, b) => b.rating - a.rating);
  }

  // Note: starting a book only writes a reading-log entry. It never creates a
  // library title or copy — fromHome just records that the book isn't the
  // classroom's, so it can be told apart in the log and the Sheet.
  async function addBook({ title, author, genre, dateStarted, isbn, cover, whyThisBook, interviewTechniques, priorKnowledge, totalPages, fromHome }) {
    await addLogEntry(uid, CLASS_ID, { title, author, genre, dateStarted, isbn, cover, whyThisBook, interviewTechniques, priorKnowledge, totalPages, fromHome });
    setAddOpen(false);
  }

  async function closeBook(id, mode, data) {
    if (mode === "finish") {
      // Claim this book's booktalk BEFORE saving the finish. Saving makes the
      // book "finished" on screen right away, and the catch-up effect would
      // otherwise see a finished book with no Vault entry yet and add a second one.
      booktalkSaved.current.add(id);
      await finishEntry(id, { dateFinished: data.date, rating: data.rating, hook: data.hook, setup: data.setup, stakes: data.stakes, pitch: data.pitch });
      // The booktalk also lives in the student's Vault. (The log keeps its copy
      // so class reviews, the export and the Sheet keep working.)
      const book = readingLog.find((e) => e.id === id);
      const talk = composeBookTalk({ hook: data.hook, setup: data.setup, stakes: data.stakes, pitch: data.pitch });
      if (book && talk.trim()) {
        await addVaultEntry(CLASS_ID, {
          studentId: uid, enteredByName: myName, logEntryId: id, title: book.title, author: book.author,
          page: book.totalPages || null, date: data.date, quote: "", idea: talk, tags: ["Booktalk"],
          kind: "booktalk", hook: data.hook, setup: data.setup, stakes: data.stakes, pitch: data.pitch,
        }).catch(() => {}); // already has one, so nothing to add
      }
    } else {
      await abandonEntry(id, {
        dateAbandoned: data.date, reason: data.reason, pagesReadAtAbandon: data.pagesRead,
        reflectionToAuthor: data.reflectionToAuthor, reflectionNextTime: data.reflectionNextTime,
      });
    }
    setCloseOpen(null);
  }

  async function deleteBook(id) {
    if (!window.confirm("Delete this entry from your log? This can't be undone.")) return;
    await deleteEntry(id);
  }

  async function saveEditedEntry(id, updates) {
    await editEntry(id, updates);
    setEditEntryState(null);
  }

  async function toggleSomeday(bookId) {
    if (mySomeday.includes(bookId)) await removeFromSomeday(uid, bookId);
    else await addToSomeday(uid, bookId);
  }

  // Books We Love: save a title to Someday. If the class shelf has it, use the
  // shelf book (so Start Reading can check out a copy); otherwise keep a simple
  // title card on the student's own list.
  const shelfMatch = (title) => library.find((b) => normTitle(b.title) === normTitle(title));
  const isOnSomeday = (b) => {
    const m = shelfMatch(b.title);
    return m ? mySomeday.includes(m.id) : mySomedayExtra.some((x) => normTitle(x.title) === normTitle(b.title));
  };
  const alreadyRead = (b) => current.some((e) => normTitle(e.title) === normTitle(b.title));
  async function toggleLovedSomeday(b) {
    const m = shelfMatch(b.title);
    if (m) return toggleSomeday(m.id);
    const existing = mySomedayExtra.find((x) => normTitle(x.title) === normTitle(b.title));
    if (existing) return removeFromSomedayExtra(uid, existing);
    return addToSomedayExtra(uid, { title: b.title, author: b.author || "", genre: b.genre || "", cover: b.cover || "" });
  }
  async function startFromSomedayExtra(item) {
    await addLogEntry(uid, CLASS_ID, { title: item.title, author: item.author, genre: item.genre || "Realistic Fiction", dateStarted: todayStr(), cover: item.cover || "" });
    await removeFromSomedayExtra(uid, item);
    setView("log");
  }

  async function startFromSomeday(bookId) {
    const book = library.find((b) => b.id === bookId);
    if (!book) return;
    await addLogEntry(uid, CLASS_ID, { title: book.title, author: book.author, genre: book.genre, dateStarted: todayStr(), isbn: book.isbn, cover: book.cover });
    await doCheckOut(bookId);
    await removeFromSomeday(uid, bookId);
    setView("log");
  }

  async function doCheckOut(bookId) {
    const book = library.find((b) => b.id === bookId);
    const avail = book?.copies.find((c) => c.status === "available");
    if (!avail) return;
    await checkOutCopy(avail.id, uid, todayStr());
  }

  async function doCheckIn(bookId) {
    const book = library.find((b) => b.id === bookId);
    const mine = book?.copies.find((c) => c.holderStudentId === uid);
    if (!mine) return;
    await checkInCopy(mine.id);
  }

  async function doBulkCheckIn() {
    if (!window.confirm("Check in every copy currently checked out across the whole shelf?")) return;
    const out = copies.filter((c) => c.status === "checked_out");
    await fsBulkCheckIn(out);
  }

  async function handleUpdateLibraryBook(bookId, updates) {
    await updateLibraryBook(bookId, updates);
  }

  async function handleAddCopies(bookId, n) {
    await addCopiesToBook(bookId, CLASS_ID, n);
  }

  async function handleRemoveCopy(copyId) {
    await deleteCopy(copyId);
  }

  async function handleDeleteLibraryBook(bookId, copyIds) {
    await deleteLibraryBook(bookId, copyIds);
    setEditLibraryBookId(null);
  }

  async function handleAddLibraryBook({ title, author, genre, isbn, cover, copies: n, totalPages, location }) {
    await fsAddLibraryBook(CLASS_ID, { title, author, genre, isbn, cover, copies: n, totalPages, location });
    setLibAddOpen(false);
  }

  // Same as above but doesn't close the modal — used by the batch-add panel,
  // which needs to add many titles in a row while staying open to show progress.
  async function addLibraryBookQuiet({ title, author, genre, isbn, cover, copies: n, totalPages, location }) {
    await fsAddLibraryBook(CLASS_ID, { title, author, genre, isbn, cover, copies: n, totalPages, location });
  }

  async function requestWishlist(title, author) {
    const existing = wishlist.find((w) => w.title.toLowerCase() === title.toLowerCase());
    if (existing) {
      if (!existing.votes.includes(uid)) await fsVoteWishlist(existing.id, uid);
    } else {
      await addWishlistRequest(CLASS_ID, title, author, uid);
    }
  }

  async function doVoteWishlist(id) {
    await fsVoteWishlist(id, uid);
  }

  // Safety net: hides Teacher View's data even if view state were ever forced
  // to "teacher" some other way (e.g. browser back/forward through history).
  useEffect(() => {
    if ((view === "teacher" || view === "status") && !isTeacher) setView("log");
  }, [view, isTeacher]);

  // Conference notes only ever go to the teacher-only statusNotes collection,
  // never onto the readingStatus doc that students can read.
  useEffect(() => {
    if (!uid || !isTeacher) { setStatusNotes([]); return undefined; }
    return subscribeStatusNotes(CLASS_ID, setStatusNotes);
  }, [uid, isTeacher]);

  // Teachers load every student's Vault entries; a student loads only their own.
  useEffect(() => {
    if (!uid) return undefined;
    return subscribeVaultEntries(CLASS_ID, isTeacher ? null : uid, setVaultEntries);
  }, [uid, isTeacher]);

  // Reading log: teachers get everything; students get their own entries plus
  // classmates' finished books. Check-ins: students get only their own.
  useEffect(() => {
    if (!uid) return undefined;
    if (isTeacher) return subscribeReadingLog(CLASS_ID, setLogAll);
    const offOwn = subscribeReadingLog(CLASS_ID, setLogOwn, { studentId: uid });
    const offFinished = subscribeReadingLog(CLASS_ID, setLogFinished, { status: "finished" });
    return () => { offOwn(); offFinished(); };
  }, [uid, isTeacher]);
  useEffect(() => {
    if (!uid) return undefined;
    return subscribeReadingStatus(CLASS_ID, isTeacher ? null : uid, setStatusEntries);
  }, [uid, isTeacher]);
  useEffect(() => {
    if (!uid || !isTeacher) return undefined; // the roster lists everyone's email: teachers only
    return subscribeRoster(CLASS_ID, setRosterState);
  }, [uid, isTeacher]);

  useEffect(() => {
    if (!uid) return undefined;
    return isTeacher ? subscribeProofreadingLists(CLASS_ID, setProofLists) : subscribeMyProofreadingList(uid, setMyProofItems);
  }, [uid, isTeacher]);

  async function handleAddReadingStatus(payload) {
    const { note, ...rest } = payload;
    const ref = await addReadingStatus(CLASS_ID, rest);
    if (isTeacher && note && note.trim()) {
      await addStatusNote(CLASS_ID, {
        statusId: ref.id, studentId: payload.studentId, logEntryId: payload.logEntryId,
        title: payload.title, date: payload.date, text: note.trim(), authorName: myName,
      });
    }
  }

  // A check-in saves the page + meaning meter as a status update (so progress
  // tracking is unchanged) and the strategy response as a Vault entry.
  async function handleQuickStatus({ logEntryId, title, author, page, meaning, fixUps, strategy, prompt, text }) {
    await addReadingStatus(CLASS_ID, { studentId: uid, logEntryId, title, page, date: todayStr(), mood: meaning, enteredByName: myName });
    if ((text && text.trim()) || (fixUps && fixUps.length)) {
      await addVaultEntry(CLASS_ID, {
        studentId: uid, enteredByName: myName, logEntryId, title, author: author || "", page, date: todayStr(),
        quote: "", idea: (text || "").trim(), tags: ["Check-in", strategy].filter(Boolean),
        kind: "checkin", strategy, prompt, meaning, fixUps,
      });
    }
    setStatusFor(null);
  }

  // Teacher button: file every student's existing booktalk in their Vault.
  // Safe to press more than once; books that already have one are skipped.
  async function copyBooktalksToVaults() {
    const have = new Set(vaultEntries.filter((v) => v.kind === "booktalk").map((v) => v.logEntryId));
    const todo = readingLog.filter((b) => b.status === "finished" && composeBookTalk(b).trim() && !have.has(b.id) && !booktalkSaved.current.has(b.id));
    if (todo.length === 0) { setCopyMsg("Every finished booktalk is already in a Vault."); return; }
    if (!window.confirm(`Copy ${todo.length} booktalks into students' Vaults?`)) return;
    setCopying(true);
    let done = 0;
    try {
      for (const b of todo) {
        booktalkSaved.current.add(b.id);
        await addVaultEntry(CLASS_ID, {
          studentId: b.studentId, enteredByName: students.find((s) => s.id === b.studentId)?.name || "",
          logEntryId: b.id, title: b.title, author: b.author, page: b.totalPages || null,
          date: b.dateFinished || todayStr(), quote: "", idea: composeBookTalk(b), tags: ["Booktalk"],
          kind: "booktalk", hook: b.hook, setup: b.setup, stakes: b.stakes, pitch: b.pitch,
        }).catch(() => {}); // one already exists for this book, so skip it
        done += 1;
        setCopyMsg(`Copied ${done} of ${todo.length}...`);
      }
      setCopyMsg(`Done. Copied ${done} booktalks into Vaults.`);
    } catch (err) {
      setCopyMsg(`Stopped after ${done} of ${todo.length}: ${err.message || "something went wrong"}. Press the button again to continue.`);
    } finally {
      setCopying(false);
    }
  }

  // Teacher button: if a book ended up with more than one booktalk entry in the
  // Vault, keep one (the oldest) and delete the rest.
  function findDuplicateBooktalks() {
    const byBook = {};
    vaultEntries.filter((v) => v.kind === "booktalk" && v.logEntryId).forEach((v) => { (byBook[v.logEntryId] ||= []).push(v); });
    const extras = [];
    Object.values(byBook).forEach((list) => {
      if (list.length < 2) return;
      const sorted = [...list].sort((a, b) =>
        (a.id.startsWith("booktalk_") ? -1 : 0) - (b.id.startsWith("booktalk_") ? -1 : 0)
        || (a.createdAt?.seconds ?? 9e12) - (b.createdAt?.seconds ?? 9e12));
      extras.push(...sorted.slice(1));
    });
    return extras;
  }
  async function removeDuplicateBooktalks() {
    const extras = findDuplicateBooktalks();
    if (extras.length === 0) { setCopyMsg("No duplicate booktalks found."); return; }
    if (!window.confirm(`Delete ${extras.length} duplicate booktalk entries? One copy of each stays.`)) return;
    setCopying(true);
    let done = 0;
    try {
      for (const v of extras) { await deleteVaultEntry(v.id); done += 1; setCopyMsg(`Removed ${done} of ${extras.length}...`); }
      setCopyMsg(`Done. Removed ${done} duplicates.`);
    } catch (err) {
      setCopyMsg(`Stopped after ${done} of ${extras.length}: ${err.message || "something went wrong"}.`);
    } finally { setCopying(false); }
  }

  // Comments: teachers see the whole class, students only comments on their own entries.
  useEffect(() => {
    if (!uid) { setVaultComments([]); return undefined; }
    return subscribeVaultComments(CLASS_ID, isTeacher ? null : uid, setVaultComments);
  }, [uid, isTeacher]);

  async function handleAddComment(entry, text) {
    const t = (text || "").trim();
    if (!t) return;
    await addVaultComment(CLASS_ID, {
      entryId: entry.id, studentId: entry.studentId, authorId: uid, authorName: myName,
      authorRole: isTeacher ? "teacher" : "student", text: t, date: todayStr(),
    });
  }

  async function handleEditComment(comment, text) {
    const t = (text || "").trim();
    if (!t) return;
    try { await updateVaultComment(comment.id, t); }
    catch (err) { window.alert("Couldn't save the edit. The Firestore rules may not be published yet. (" + (err.code || err.message) + ")"); }
  }
  async function handleDeleteComment(comment) {
    if (!window.confirm("Delete this comment? This can't be undone.")) return;
    try { await deleteVaultComment(comment.id); }
    catch (err) { window.alert("Couldn't delete. The Firestore rules may not be published yet. (" + (err.code || err.message) + ")"); }
  }

  async function handleAddVaultEntry(payload) {
    await addVaultEntry(CLASS_ID, { studentId: uid, enteredByName: myName, ...payload });
    setVaultFor(null);
  }

  // Teacher: hide stalled flags. Counts as activity, so a book returns to the
  // list only after STALL_DAYS more days of silence.
  async function handleDismissStalls(entries) {
    try {
      await dismissStall(entries.map((b) => b.id), todayStr());
    } catch (err) {
      window.alert("Couldn't dismiss — the Firestore rules may not be published yet. (" + (err.code || err.message) + ")");
    }
  }

  async function handleSaveRoster(rows) {
    await setRoster(CLASS_ID, rows);
  }

  const filteredLibrary = library.filter((b) => {
    const matchesSearch = !search || b.title.toLowerCase().includes(search.toLowerCase()) || b.author.toLowerCase().includes(search.toLowerCase());
    const matchesGenre = genreFilter === "All" || b.genre === genreFilter;
    const matchesAvail = !availOnly || b.copies.some((c) => c.status === "available");
    return matchesSearch && matchesGenre && matchesAvail;
  });

  const myCheckedOut = library.filter((b) => b.copies.some((c) => c.holderStudentId === uid));
  const myVaultEntries = vaultEntries.filter((e) => e.studentId === uid);

  // One-time copy of a student's earlier booktalks into their Vault. Runs when
  // the student opens the app, so it needs no teacher permissions, and skips any
  // book that already has a booktalk entry.
  const booktalkSaved = useRef(new Set());
  const vaultLoaded = vaultEntries.length > 0;
  useEffect(() => {
    if (!uid || isTeacher || !vaultLoaded || !readingLog.length) return;
    const have = new Set(vaultEntries.filter((v) => v.kind === "booktalk" && v.studentId === uid).map((v) => v.logEntryId));
    readingLog
      .filter((b) => b.studentId === uid && b.status === "finished" && composeBookTalk(b).trim())
      .filter((b) => !have.has(b.id) && !booktalkSaved.current.has(b.id))
      .forEach((b) => {
        booktalkSaved.current.add(b.id);
        addVaultEntry(CLASS_ID, {
          studentId: uid, enteredByName: myName, logEntryId: b.id, title: b.title, author: b.author,
          page: b.totalPages || null, date: b.dateFinished || todayStr(), quote: "", idea: composeBookTalk(b), tags: ["Booktalk"],
          kind: "booktalk", hook: b.hook, setup: b.setup, stakes: b.stakes, pitch: b.pitch,
        }).catch(() => booktalkSaved.current.delete(b.id));
      });
  }, [uid, isTeacher, vaultLoaded, readingLog, vaultEntries]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every rated book across the WHOLE class, most-rated first (ties: higher average), for Books We Love.
  const topRatedBooks = useMemo(() => {
    const map = {};
    readingLog.forEach((e) => {
      if (e.status !== "finished" || !e.rating) return;
      if (!map[e.title]) map[e.title] = { title: e.title, author: e.author, genre: e.genre, cover: e.cover, total: 0, count: 0 };
      map[e.title].total += e.rating;
      map[e.title].count += 1;
      if (!map[e.title].cover && e.cover) map[e.title].cover = e.cover;
    });
    return Object.values(map)
      .map((t) => ({ ...t, avg: t.total / t.count }))
      .sort((a, b) => b.count - a.count || b.avg - a.avg || a.title.localeCompare(b.title));
  }, [readingLog]);

  // Most recent activity date per log entry (start date, status check-ins, vault entries).
  const lastActivityByEntry = useMemo(() => {
    const map = {};
    const bump = (id, date) => {
      if (!id || !date) return;
      if (!map[id] || date > map[id]) map[id] = date;
    };
    readingLog.forEach((e) => { bump(e.id, e.dateStarted); bump(e.id, e.stallDismissedAt); });
    statusEntries.forEach((s) => bump(s.logEntryId, s.date));
    vaultEntries.forEach((v) => bump(v.logEntryId, v.date));
    return map;
  }, [readingLog, statusEntries, vaultEntries]);
  const staleDays = (b) => daysSince(lastActivityByEntry[b.id] || b.dateStarted);

  // Vault lists: the teacher's saved version if there is one, else the built-in
  // lists. Students only get categories that are switched on and complete.
  const isCustomVault = !!(vaultConfig && vaultConfig.tracking && vaultConfig.tracking.length);
  const vaultCategoriesAll = isCustomVault ? vaultConfig.tracking : VAULT_TRACKING;
  const vaultCategoriesShown = vaultCategoriesAll.filter((c) => !c.hidden && c.starters?.length && c.questions?.length);
  const vaultCategories = vaultCategoriesShown.length ? vaultCategoriesShown : VAULT_TRACKING; // never leave students with none
  const vaultQuickStarters = vaultConfig?.quickStarters?.length ? vaultConfig.quickStarters : QUICK_STARTERS;
  const vaultThatStatements = vaultConfig?.thatStatements?.length ? vaultConfig.thatStatements : THAT_STATEMENTS;
  const vaultFollowUpMinWords = typeof vaultConfig?.followUpMinWords === "number" ? vaultConfig.followUpMinWords : DEFAULT_FOLLOWUP_MIN_WORDS;

  // Teacher aggregate stats. The section picker narrows everything below to one
  // block; sections come from the roster ("email, name, section").
  const sectionByEmailAll = {};
  roster.forEach((r) => { if (r.email) sectionByEmailAll[r.email.toLowerCase()] = (r.section || "").trim(); });
  const sectionOfStudent = (id) => sectionByEmailAll[(students.find((s) => s.id === id)?.email || "").toLowerCase()] || "";
  const sectionList = [...new Set(roster.map((r) => (r.section || "").trim()).filter(Boolean))].sort();
  const inTeacherScope = (studentId) => !teacherSection || sectionOfStudent(studentId) === teacherSection;
  const scopedStudents = students.filter((s) => inTeacherScope(s.id));
  const allEntries = readingLog.filter((b) => inTeacherScope(b.studentId));
  const genreCounts = {};
  allEntries.forEach((b) => { genreCounts[b.genre] = (genreCounts[b.genre] || 0) + 1; });
  const maxGenreCount = Math.max(1, ...Object.values(genreCounts));
  const finishedAll = allEntries.filter((b) => b.status === "finished");
  const avgRating = finishedAll.length ? (finishedAll.reduce((a, b) => a + b.rating, 0) / finishedAll.length).toFixed(1) : "—";
  const abandonRate = allEntries.length ? Math.round((allEntries.filter((b) => b.status === "abandoned").length / allEntries.length) * 100) : 0;
  const stalledAll = allEntries
    .filter((b) => b.status === "reading" && staleDays(b) >= STALL_DAYS)
    .sort((a, b) => staleDays(b) - staleDays(a));
  const reasonCounts = {};
  allEntries.filter((b) => b.status === "abandoned" && b.reason).forEach((b) => { reasonCounts[b.reason] = (reasonCounts[b.reason] || 0) + 1; });
  const maxReasonCount = Math.max(1, ...Object.values(reasonCounts), 0);
  const checkedOutCopies = library.flatMap((b) => b.copies.filter((c) => c.status === "checked_out").map((c) => ({ ...c, title: b.title, holderName: students.find((s) => s.id === c.holderStudentId)?.name || "Unknown" }))).sort((a, b) => (daysSince(a.since) < daysSince(b.since) ? 1 : -1));

  const shelfGenreCounts = {};
  const outGenreCounts = {};
  library.forEach((b) => {
    shelfGenreCounts[b.genre] = (shelfGenreCounts[b.genre] || 0) + b.copies.length;
    outGenreCounts[b.genre] = (outGenreCounts[b.genre] || 0) + b.copies.filter((c) => c.status === "checked_out").length;
  });
  const maxShelfCount = Math.max(1, ...Object.values(shelfGenreCounts));

  if (!authChecked) {
    return (
      <div className="rl-root">
        <style>{STYLES}</style>
        <div className="rl-gate"><div className="rl-note">Connecting...</div></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rl-root">
        <style>{STYLES}</style>
        <div className="rl-gate">
          <div className="rl-modal" style={{ position: "static" }}>
            <h3>Welcome to The Reading Log</h3>
            <div className="rl-note" style={{ marginBottom: 14 }}>
              Sign in with your school Google account (@{SCHOOL_DOMAIN}) to see your reading log
              and someday list from any device.
            </div>
            <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} onClick={handleSignIn}>
              Sign in with Google <ChevronRight size={14} />
            </button>
            {signInError && <div className="rl-spoiler-hint warn" style={{ marginTop: 10 }}><AlertTriangle size={12} /> {signInError}</div>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rl-root">
      <style>{STYLES}</style>
      <div className="rl-shell">
        <div className="rl-header">
          <div className="rl-title">The Reading Log<small>Independent Reading &middot; Workshop Edition</small></div>
          <div className="rl-student">
            Reading as <strong>{myName}</strong>
            <button className="rl-btn small" style={{ marginLeft: 10 }} onClick={signOutUser}>Sign out</button>
          </div>
        </div>

        <nav className="rl-shelf">
          <button className={`rl-spine ${view === "log" ? "active" : ""}`} onClick={() => setView("log")}><BookOpen /> My Log</button>
          <button className={`rl-spine ${view === "library" ? "active" : ""}`} onClick={() => setView("library")}><Library /> Library Shelf</button>
          <button className={`rl-spine ${view === "someday" ? "active" : ""}`} onClick={() => setView("someday")}><ListChecks /> Someday List{(mySomeday.length + mySomedayExtra.length) ? ` (${mySomeday.length + mySomedayExtra.length})` : ""}</button>
          <button className={`rl-spine ${view === "loved" ? "active" : ""}`} onClick={() => setView("loved")}><Award /> Books We Love</button>
          <button className={`rl-spine ${view === "myvault" ? "active" : ""}`} onClick={() => setView("myvault")}><Archive /> My Vault</button>
          {isTeacher && <button className={`rl-spine ${view === "status" ? "active" : ""}`} onClick={() => setView("status")}><TrendingUp /> Conference Notes</button>}
          {isTeacher && <button className={`rl-spine ${view === "teacher" ? "active" : ""}`} onClick={() => setView("teacher")}><Users /> Teacher View</button>}
        </nav>

        {view === "log" && (
          <>
            {current.length > 0 && (
              <div className="rl-identity">
                <h4><Sparkles size={12} /> {myName}'s Reading Log</h4>
                <div className="rl-identity-stat"><div className="num">{current.length}</div><div className="label">Books Logged</div></div>
                <div className="rl-identity-stat"><div className="num">{finished.length}</div><div className="label">Finished</div></div>
                <div className="rl-identity-stat"><div className="num">{finished.length ? (finished.reduce((a, b) => a + b.rating, 0) / finished.length).toFixed(1) : "—"}</div><div className="label">Avg. Rating</div></div>
                <div className="rl-identity-stat"><div className="num" style={{ fontSize: 15 }}>{favoriteGenre || "—"}</div><div className="label">Best-Rated Genre</div></div>
              </div>
            )}
            <div className="rl-section-title">
              Currently Reading <span className="rl-count">{reading.length}</span>
              <span style={{ marginLeft: "auto" }}>
                <button className="rl-btn solid" onClick={() => setAddOpen(true)}><Plus size={13} /> Start a New Book</button>
              </span>
            </div>
            {reading.length === 0 ? (
              <div className="rl-empty">Nothing in progress. Start a new book above.</div>
            ) : (
              <div className="rl-grid">
                {reading.map((b) => {
                  const stalled = staleDays(b) >= STALL_DAYS;
                  return (
                    <div className="rl-card" key={b.id}>
                      <div className="rl-card-body">
                        <Cover src={b.cover} title={b.title} />
                        <div className="rl-card-text">
                          <div className="rl-card-title">{b.title}</div>
                          <div className="rl-card-author">{b.author}</div>
                          <div className="rl-tagrow"><span className="rl-genre-tag">{b.genre}</span><span>started {b.dateStarted}</span>{b.fromHome && <span>&middot; from home</span>}</div>
                          {stalled && <div className="rl-flag"><Flag size={10} /> {staleDays(b)} days, no update — check in?</div>}
                        </div>
                      </div>
                      <div className="rl-btnrow">
                        <button className="rl-btn" onClick={() => setStatusFor(b)}><TrendingUp size={13} /> Check-in</button>
                        <button className="rl-btn" onClick={() => setVaultFor(b)}><Archive size={13} /> Vault</button>
                        <button className="rl-btn" onClick={() => setCloseOpen({ id: b.id, mode: "finish" })}><BookMarked size={13} /> Finish</button>
                        <button className="rl-btn rust" onClick={() => setCloseOpen({ id: b.id, mode: "abandon" })}><RotateCcw size={13} /> Abandon</button>
                        <span className="rl-card-corner">
                          <button className="rl-icon-btn" title="Edit" onClick={() => setEditEntryState(b)}><Pencil size={12} /></button>
                          <button className="rl-icon-btn danger" title="Delete" onClick={() => deleteBook(b.id)}><Trash2 size={12} /></button>
                        </span>
                      </div>
                      {(() => {
                        const fromStatus = statusEntries.filter((s) => s.logEntryId === b.id && s.page != null);
                        const fromVault = vaultEntries
                          .filter((v) => v.logEntryId === b.id && v.page != null)
                          .map((v) => ({ date: v.date, page: v.page, createdAt: v.createdAt }));
                        const latest = sortStatusDesc([...fromStatus, ...fromVault])[0];
                        if (!b.totalPages || !latest) return null;
                        const pct = Math.min(100, Math.round((latest.page / b.totalPages) * 100));
                        return (
                          <div style={{ marginTop: 10 }}>
                            <div className="rl-isbn-status" style={{ marginBottom: 4 }}>{pct}% through — page {latest.page} of {b.totalPages}</div>
                            <div className="rl-bar-track" style={{ height: 8 }}><div className="rl-bar-fill" style={{ width: `${pct}%` }} /></div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="rl-section-title">Finished <span className="rl-count">{finished.length}</span></div>
            {finished.length === 0 ? <div className="rl-empty">No finished books yet.</div> : (
              <div className="rl-grid">
                {finished.map((b) => (
                  <div className="rl-card" key={b.id}>
                    <div className="rl-card-body">
                      <Cover src={b.cover} title={b.title} />
                      <div className="rl-card-text">
                        <div className="rl-card-title">{b.title}</div>
                        <div className="rl-card-author">{b.author}</div>
                        <div className="rl-tagrow"><span className="rl-genre-tag">{b.genre}</span><span>{b.dateStarted} → {b.dateFinished}</span></div>
                        <Stars value={b.rating} />
                      </div>
                    </div>
                    <div className="rl-review">&ldquo;{composeBookTalk(b)}&rdquo;</div>
                    <div className="rl-btnrow">
                      <span className="rl-card-corner">
                        <button className="rl-icon-btn" title="Edit" onClick={() => setEditEntryState(b)}><Pencil size={12} /></button>
                        <button className="rl-icon-btn danger" title="Delete" onClick={() => deleteBook(b.id)}><Trash2 size={12} /></button>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rl-section-title">Abandoned <span className="rl-count">{abandoned.length}</span></div>
            {abandoned.length === 0 ? <div className="rl-empty">No abandoned books.</div> : (
              <div className="rl-grid">
                {abandoned.map((b) => (
                  <div className="rl-card abandoned" key={b.id}>
                    <div className="rl-card-body">
                      <Cover src={b.cover} title={b.title} />
                      <div className="rl-card-text">
                        <div className="rl-card-title">{b.title}</div>
                        <div className="rl-card-author">{b.author}</div>
                        <div className="rl-tagrow"><span className="rl-genre-tag">{b.genre}</span><span>{b.dateStarted} → {b.dateAbandoned}</span></div>
                        {b.reason && <span className="rl-reason-tag">{b.reason}</span>}
                      </div>
                    </div>
                    <div className="rl-btnrow">
                      <span className="rl-card-corner">
                        <button className="rl-icon-btn" title="Edit" onClick={() => setEditEntryState(b)}><Pencil size={12} /></button>
                        <button className="rl-icon-btn danger" title="Delete" onClick={() => deleteBook(b.id)}><Trash2 size={12} /></button>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {view === "library" && (
          <>
            {recos.length > 0 && (
              <div className="rl-lib-recos">
                <h4>Because you've rated {favoriteGenre} books highly{favoriteAuthor ? ` (and love ${favoriteAuthor})` : ""}</h4>
                <div className="rl-reco-list">
                  {recos.map((b) => (
                    <div className="rl-reco-pill" key={b.id}>
                      {b.title} — {b.author}
                      <button className="rl-btn small" style={{ borderColor: "rgba(255,255,255,0.4)", color: "#fff" }} onClick={() => toggleSomeday(b.id)}>
                        {mySomeday.includes(b.id) ? "Added" : "+ Someday"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {myCheckedOut.length > 0 && (
              <>
                <div className="rl-section-title">Currently Checked Out <span className="rl-count">{myCheckedOut.length}</span></div>
                <div className="rl-grid" style={{ marginBottom: 24 }}>
                  {myCheckedOut.map((b) => (
                    <LibraryBookCard
                      key={b.id} book={b} uid={uid}
                      communityReadCounts={communityReadCounts} reviewCountsByTitle={reviewCountsByTitle}
                      mySomeday={mySomeday} onToggleSomeday={toggleSomeday}
                      onCheckIn={doCheckIn} onCheckOut={doCheckOut} onShowReviews={setReviewsFor}
                      onEdit={(b) => setEditLibraryBookId(b.id)}
                    />
                  ))}
                </div>
              </>
            )}

            <div className="rl-section-title">
              Classroom Shelf <span className="rl-count">{filteredLibrary.length} of {library.length}</span>
              <span style={{ marginLeft: "auto" }}>
                <button className="rl-btn solid" onClick={() => setLibAddOpen(true)}><Barcode size={13} /> Add Title to Shelf</button>
              </span>
            </div>

            <div className="rl-filter-bar">
              <input placeholder="Search title or author..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 200 }} />
              <select value={genreFilter} onChange={(e) => setGenreFilter(e.target.value)}>
                <option>All</option>
                {GENRES.map((g) => <option key={g}>{g}</option>)}
              </select>
              <label><input type="checkbox" checked={availOnly} onChange={(e) => setAvailOnly(e.target.checked)} /> Available only</label>
            </div>

            {filteredLibrary.length === 0 ? <div className="rl-empty">No titles yet. Use "Add Title to Shelf" above to get started.</div> : (
              <div className="rl-grid">
                {filteredLibrary.map((b) => (
                  <LibraryBookCard
                    key={b.id} book={b} uid={uid}
                    communityReadCounts={communityReadCounts} reviewCountsByTitle={reviewCountsByTitle}
                    mySomeday={mySomeday} onToggleSomeday={toggleSomeday}
                    onCheckIn={doCheckIn} onCheckOut={doCheckOut} onShowReviews={setReviewsFor}
                    onEdit={(b) => setEditLibraryBookId(b.id)}
                  />
                ))}
              </div>
            )}

            <div className="rl-section-title">Class Wishlist <span className="rl-count">{wishlist.length}</span></div>
            <div className="rl-note" style={{ marginBottom: 12 }}>Don't see a book you want on the shelf? Request it — if someone already has, add your vote instead.</div>
            {[...wishlist].sort((a, b) => b.votes.length - a.votes.length).map((w) => (
              <div className="rl-wish-row" key={w.id}>
                <div className="info"><span className="t">{w.title}</span>{w.author && <span className="a"> — {w.author}</span>}</div>
                <div className="votes">
                  <Heart size={12} /> {w.votes.length} {w.votes.length === 1 ? "student wants this" : "students want this"}
                  <button className="rl-btn small" disabled={w.votes.includes(uid)} onClick={() => doVoteWishlist(w.id)}>{w.votes.includes(uid) ? "You voted" : "+1 Me too"}</button>
                </div>
              </div>
            ))}
            <WishlistForm onSubmit={requestWishlist} />
          </>
        )}

        {view === "someday" && (
          <>
            <div className="rl-section-title">Someday List <span className="rl-count">{mySomeday.length + mySomedayExtra.length}</span></div>
            {mySomeday.length + mySomedayExtra.length === 0 ? (
              <div className="rl-empty">Nothing saved yet. Browse the Library Shelf and tap the star, or save a title from Books We Love.</div>
            ) : (
              <div className="rl-grid">
                {mySomeday.map((id) => {
                  const b = library.find((x) => x.id === id);
                  if (!b) return null;
                  const available = b.copies.filter((c) => c.status === "available").length;
                  return (
                    <div className="rl-card" key={id}>
                      <div className="rl-card-body">
                        <Cover src={b.cover} title={b.title} />
                        <div className="rl-card-text">
                          <div className="rl-card-title">{b.title}</div>
                          <div className="rl-card-author">{b.author}</div>
                          <div className="rl-tagrow"><span className="rl-genre-tag">{b.genre}</span><span>{available}/{b.copies.length} available</span></div>
                        </div>
                      </div>
                      <div className="rl-btnrow">
                        <button className="rl-btn solid" disabled={available === 0} onClick={() => startFromSomeday(id)}>{available === 0 ? "All checked out" : "Start Reading"}</button>
                        <button className="rl-btn small" onClick={() => toggleSomeday(id)}><X size={12} /></button>
                      </div>
                    </div>
                  );
                })}
                {mySomedayExtra.map((item) => (
                  <div className="rl-card" key={`extra-${item.title}`}>
                    <div className="rl-card-body">
                      <Cover src={item.cover} title={item.title} />
                      <div className="rl-card-text">
                        <div className="rl-card-title">{item.title}</div>
                        <div className="rl-card-author">{item.author}</div>
                        <div className="rl-tagrow"><span className="rl-genre-tag">{item.genre || "From Books We Love"}</span><span>Not on our shelf</span></div>
                      </div>
                    </div>
                    <div className="rl-btnrow">
                      <button className="rl-btn solid" onClick={() => startFromSomedayExtra(item)}>Start Reading</button>
                      <button className="rl-btn small" onClick={() => removeFromSomedayExtra(uid, item)}><X size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {view === "loved" && (
          <>
            <div className="rl-section-title">Books We Love <span className="rl-count">{topRatedBooks.length} book{topRatedBooks.length === 1 ? "" : "s"}, most-rated first</span></div>
            {topRatedBooks.length === 0 ? (
              <div className="rl-empty">No rated books yet — once a few finished reviews come in, the class favorites will show up here.</div>
            ) : (
              <>
                <div className="rl-poster-grid">
                  {topRatedBooks.slice(0, 5).map((b, i) => (
                    <div className="rl-poster-card" key={b.title}>
                      <div className="rl-poster-rank">#{i + 1}</div>
                      {b.cover ? <img className="rl-poster-cover" src={b.cover} alt="" /> : <div className="rl-poster-cover-fallback">{b.title[0]}</div>}
                      <div className="rl-poster-info">
                        <div className="t">{b.title}</div>
                        <div className="a">{b.author}</div>
                        <Stars value={Math.round(b.avg * 10) / 10} />
                        <div className="rl-isbn-status">{b.count} rating{b.count > 1 ? "s" : ""}</div>
                        {reviewCountsByTitle[b.title] > 0 && (
                          <button className="rl-btn small" style={{ marginTop: 6, width: "100%", justifyContent: "center" }} onClick={() => setReviewsFor(b.title)}>
                            <MessageSquare size={11} /> Reviews
                          </button>
                        )}
                        {!isTeacher && (
                          <button
                            className="rl-btn small" style={{ marginTop: 6, width: "100%", justifyContent: "center" }}
                            disabled={alreadyRead(b)} onClick={() => toggleLovedSomeday(b)}
                          >
                            {alreadyRead(b) ? "Already read" : isOnSomeday(b) ? "★ On my list" : "☆ Someday"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {topRatedBooks.length > 5 && (
                  <div className="rl-card" style={{ padding: "4px 12px" }}>
                    {topRatedBooks.slice(5).map((b, i) => (
                      <div className="rl-rank-row" key={b.title}>
                        <span className="rl-rank-num">#{i + 6}</span>
                        <span><span className="t">{b.title}</span><span className="a">— {b.author}</span></span>
                        <span className="score">
                          {b.avg.toFixed(1)}/10 ({b.count})
                          {reviewCountsByTitle[b.title] > 0 && (
                            <button className="rl-btn small" style={{ marginLeft: 8 }} onClick={() => setReviewsFor(b.title)}>
                              <MessageSquare size={11} /> Reviews
                            </button>
                          )}
                          {!isTeacher && (
                            <button
                              className="rl-btn small" style={{ marginLeft: 8 }}
                              disabled={alreadyRead(b)} onClick={() => toggleLovedSomeday(b)}
                            >
                              {alreadyRead(b) ? "Read" : isOnSomeday(b) ? "★" : "☆"}
                            </button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {view === "myvault" && (
          <>
            <div className="rl-section-title">
              My Vault <span className="rl-count">{myVaultEntries.length}</span>
              {myVaultEntries.length > 0 && (
                <button className="rl-btn small" style={{ marginLeft: 12 }} onClick={() => setExportOpen(true)}>Export</button>
              )}
            </div>
            {myVaultEntries.length === 0 ? (
              <div className="rl-empty">Nothing here yet. Tap "Vault" on a book you're reading to capture your first idea, question, or noticing.</div>
            ) : (
              <VaultEntryList entries={myVaultEntries} maxHeight={520} comments={vaultComments} onAddComment={handleAddComment} replyLabel="Reply to your teacher" />
            )}
          </>
        )}

        {view === "status" && !isTeacher && (
          <div className="rl-locked">Conference Notes is only available to teacher accounts. Use the "Check-in" button on a book you're reading instead.</div>
        )}

        {view === "status" && isTeacher && (
          <ReadingStatusPanel
            uid={uid}
            myName={myName}
            isTeacher={isTeacher}
            students={students}
            readingLog={readingLog}
            statusEntries={statusEntries}
            statusNotes={statusNotes}
            onAdd={handleAddReadingStatus}
          />
        )}

        {view === "teacher" && !isTeacher && (
          <div className="rl-locked">Teacher View is only available to teacher accounts.</div>
        )}

        {view === "teacher" && isTeacher && (
          <>
            <div className="rl-section-title">Export</div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
              <button className="rl-btn solid" onClick={() => setTeacherExportOpen(true)}>Export data…</button>
              {exportMsg && <span style={{ fontSize: 13, color: "var(--ink-soft, #555)" }}>{exportMsg}</span>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
              <button className="rl-btn" disabled={copying} onClick={copyBooktalksToVaults}>
                {copying ? "Working..." : "Copy all booktalks to Vaults"}
              </button>
              <button className="rl-btn" disabled={copying} onClick={removeDuplicateBooktalks}>Remove duplicate booktalks</button>
              {copyMsg && <span style={{ fontSize: 13, color: "var(--ink-soft, #555)" }}>{copyMsg}</span>}
            </div>

            <RosterPanel roster={roster} students={students} onSave={handleSaveRoster} />

            <ProofreadingPanel
              students={students} lists={proofLists} roster={roster}
              onSave={(studentId, items) => saveProofreadingList(CLASS_ID, studentId, items)}
              onPreview={(items, mode) => setVaultPreview({ items, mode })}
            />

            <VaultEditorPanel
              categories={vaultCategoriesAll}
              quickStarters={vaultQuickStarters}
              thatStatements={vaultThatStatements}
              followUpMinWords={vaultFollowUpMinWords}
              isCustom={isCustomVault}
              onSave={(cfg) => saveVaultConfig(CLASS_ID, cfg)}
              onReset={() => resetVaultConfig(CLASS_ID)}
            />

            <div className="rl-section-title">Class Snapshot{teacherSection ? ` — ${/block/i.test(teacherSection) ? teacherSection : `${teacherSection} Block`}` : ""}</div>
            {sectionList.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "0 0 12px" }}>
                <button type="button" className={`rl-btn small ${teacherSection === "" ? "solid" : ""}`} onClick={() => setTeacherSection("")}>All sections</button>
                {sectionList.map((sc) => (
                  <button type="button" key={sc} className={`rl-btn small ${teacherSection === sc ? "solid" : ""}`} onClick={() => setTeacherSection(sc)}>
                    {/block/i.test(sc) ? sc : `${sc} Block`}
                  </button>
                ))}
              </div>
            )}
            <div className="rl-stat-grid">
              <div className="rl-stat"><div className="num">{scopedStudents.length}</div><div className="label">Students Logging</div></div>
              <div className="rl-stat"><div className="num">{allEntries.length}</div><div className="label">Books Logged</div></div>
              <div className="rl-stat clickable" onClick={() => setShowFinishedList(true)} title="Click to see all finished titles"><div className="num">{finishedAll.length}</div><div className="label">Finished</div></div>
              <div className="rl-stat"><div className="num">{avgRating}</div><div className="label">Avg. Rating</div></div>
              <div className="rl-stat"><div className="num">{abandonRate}%</div><div className="label">Abandon Rate</div></div>
              <div className="rl-stat"><div className="num">{stalledAll.length}</div><div className="label">Stalled Books</div></div>
            </div>

            {stalledAll.length > 0 && (
              <>
                <div className="rl-section-title">
                  Stalled Books — Worth a Conference
                  <span style={{ marginLeft: "auto" }}>
                    <button className="rl-btn small" onClick={() => { if (window.confirm(`Dismiss all ${stalledAll.length} stalled flags? They'll come back only if a book goes quiet for ${STALL_DAYS} more days.`)) handleDismissStalls(stalledAll); }}>Dismiss all</button>
                  </span>
                </div>
                {stalledAll.map((b) => (
                  <div className="rl-checkout-row" key={b.id}>
                    <span className="who">{students.find((s) => s.id === b.studentId)?.name || "Unknown"} — {b.title}</span>
                    <span className="days">{staleDays(b)} days, no update</span>
                    <button className="rl-btn small" style={{ marginLeft: 10 }} onClick={() => handleDismissStalls([b])}>Dismiss</button>
                  </div>
                ))}
              </>
            )}

            <div className="rl-section-title">Genre Trends, Whole Class</div>
            {Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).map(([genre, count]) => (
              <div className="rl-bar-row" key={genre}>
                <div className="rl-bar-label">{genre}</div>
                <div className="rl-bar-track"><div className="rl-bar-fill" style={{ width: `${(count / maxGenreCount) * 100}%` }} /></div>
                <div className="rl-bar-val">{count}</div>
              </div>
            ))}

            {Object.keys(reasonCounts).length > 0 && (
              <>
                <div className="rl-section-title">Why Students Abandon Books</div>
                {Object.entries(reasonCounts).sort((a, b) => b[1] - a[1]).map(([reason, count]) => (
                  <div className="rl-bar-row" key={reason}>
                    <div className="rl-bar-label">{reason}</div>
                    <div className="rl-bar-track"><div className="rl-bar-fill rust" style={{ width: `${(count / maxReasonCount) * 100}%` }} /></div>
                    <div className="rl-bar-val">{count}</div>
                  </div>
                ))}
              </>
            )}

            <div className="rl-section-title">Collection Balance — On Shelf vs. Checked Out</div>
            {Object.entries(shelfGenreCounts).sort((a, b) => b[1] - a[1]).map(([genre, count]) => (
              <div key={genre} style={{ marginBottom: 10 }}>
                <div className="rl-bar-row">
                  <div className="rl-bar-label">{genre}</div>
                  <div className="rl-bar-track"><div className="rl-bar-fill" style={{ width: `${(count / maxShelfCount) * 100}%` }} /></div>
                  <div className="rl-bar-val">{count}</div>
                </div>
                <div className="rl-bar-row">
                  <div className="rl-bar-label" style={{ opacity: 0.6 }}>↳ checked out</div>
                  <div className="rl-bar-track"><div className="rl-bar-fill rust" style={{ width: `${((outGenreCounts[genre] || 0) / maxShelfCount) * 100}%` }} /></div>
                  <div className="rl-bar-val">{outGenreCounts[genre] || 0}</div>
                </div>
              </div>
            ))}

            {checkedOutCopies.length > 0 && (
              <>
                <div className="rl-section-title">
                  Currently Checked Out <span className="rl-count">{checkedOutCopies.length}</span>
                </div>
                <div className="rl-bulk-bar">
                  <button className="rl-btn small rust" onClick={doBulkCheckIn}><RefreshCw size={11} /> Check In All Copies</button>
                </div>
                {checkedOutCopies.map((c) => (
                  <div className="rl-checkout-row" key={c.id}>
                    <span><span className="who">{c.holderName}</span> — {c.title}</span>
                    <span className="days">{daysSince(c.since)} days</span>
                  </div>
                ))}
              </>
            )}

            <div className="rl-section-title">By Student <span style={{ fontWeight: 400, textTransform: "none", letterSpacing: 0, fontFamily: "Georgia, serif", fontSize: 12, color: "var(--ink-soft)", marginLeft: 8 }}>(click a name for details)</span></div>
            <div style={{ display: "flex", gap: 8, margin: "6px 0 10px" }}>
              <button className={`rl-btn small ${studentGrouping === "block" ? "solid" : ""}`} onClick={() => setStudentGrouping("block")}>By block</button>
              <button className={`rl-btn small ${studentGrouping === "all" ? "solid" : ""}`} onClick={() => setStudentGrouping("all")}>All, A&ndash;Z</button>
            </div>
            {(() => {
              const sectionByEmail = {};
              roster.forEach((r) => { if (r.email) sectionByEmail[r.email.toLowerCase()] = (r.section || "").trim(); });
              const lastName = (n) => ((n || "").trim().split(/\s+/).slice(-1)[0] || "").toLowerCase();
              const byLast = (a, b) => lastName(a.name).localeCompare(lastName(b.name)) || (a.name || "").localeCompare(b.name || "");
              const renderRow = (s) => (
                <div className="rl-student-row" key={s.id} style={{ cursor: "pointer" }} onClick={() => setStudentDetailId(s.id)}>
                  <span className="name">{s.name}</span>
                  <span className="meta">
                    {readingLog.filter((b) => b.studentId === s.id && b.status === "reading").length} reading &middot;
                    {" "}{readingLog.filter((b) => b.studentId === s.id && b.status === "finished").length} finished &middot;
                    {" "}{readingLog.filter((b) => b.studentId === s.id && b.status === "abandoned").length} abandoned
                  </span>
                </div>
              );
              if (studentGrouping === "all") return [...scopedStudents].sort(byLast).map(renderRow);
              const groups = {};
              scopedStudents.forEach((s) => {
                const sec = sectionByEmail[(s.email || "").toLowerCase()] || "No block";
                (groups[sec] = groups[sec] || []).push(s);
              });
              const keys = Object.keys(groups).sort((a, b) => (a === "No block") - (b === "No block") || a.localeCompare(b));
              return keys.map((k) => (
                <div key={k}>
                  <div style={{ fontFamily: "'Courier New', monospace", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5, margin: "14px 0 4px", color: "var(--ink-soft)" }}>
                    {k === "No block" ? k : /block/i.test(k) ? k : `${k} Block`} &middot; {groups[k].length}
                  </div>
                  {groups[k].sort(byLast).map(renderRow)}
                </div>
              ));
            })()}
          </>
        )}
      </div>

      {addOpen && <AddBookModal onClose={() => setAddOpen(false)} onSave={addBook} library={library} />}
      {closeOpen && (
        <CloseBookModal
          mode={closeOpen.mode}
          book={reading.find((b) => b.id === closeOpen.id)}
          statusEntries={statusEntries.filter((s) => s.logEntryId === closeOpen.id)}
          onClose={() => setCloseOpen(null)}
          onSave={(data) => closeBook(closeOpen.id, closeOpen.mode, data)}
        />
      )}
      {libAddOpen && <AddLibraryBookModal onClose={() => setLibAddOpen(false)} onSave={handleAddLibraryBook} onBatchAddOne={addLibraryBookQuiet} />}
      {editEntryState && <EditEntryModal book={editEntryState} onClose={() => setEditEntryState(null)} onSave={(updates) => saveEditedEntry(editEntryState.id, updates)} />}
      {reviewsFor && <ReviewsModal title={reviewsFor} reviews={getReviewsForTitle(reviewsFor)} onClose={() => setReviewsFor(null)} />}
      {vaultPreview && isTeacher && (
        <VaultEntryModal
          book={{ id: "preview", title: "Long Way Down (sample)", author: "Jason Reynolds" }}
          onClose={() => setVaultPreview(null)} onSave={async () => setVaultPreview(null)}
          categories={vaultCategories} quickStarters={vaultQuickStarters} thatStatements={vaultThatStatements}
          followUpMinWords={vaultFollowUpMinWords} proofItems={vaultPreview.items} preview={vaultPreview.mode}
        />
      )}
      {teacherExportOpen && isTeacher && (
        <TeacherExportModal
          students={students} roster={roster} readingLog={readingLog} vaultEntries={vaultEntries}
          vaultComments={vaultComments} statusEntries={statusEntries} statusNotes={statusNotes}
          initialSection={teacherSection}
          onDone={(msg) => setExportMsg(msg)} onClose={() => setTeacherExportOpen(false)}
        />
      )}
      {exportOpen && (
        <VaultExportModal
          entries={myVaultEntries} comments={vaultComments} studentName={myName || "Student"}
          onClose={() => setExportOpen(false)}
        />
      )}
      {statusFor && <QuickStatusModal book={statusFor} onClose={() => setStatusFor(null)} onSave={handleQuickStatus} />}
      {editLibraryBookId && library.find((b) => b.id === editLibraryBookId) && (
        <EditLibraryBookModal
          book={library.find((b) => b.id === editLibraryBookId)}
          onClose={() => setEditLibraryBookId(null)}
          onSave={handleUpdateLibraryBook}
          onAddCopies={handleAddCopies}
          onRemoveCopy={handleRemoveCopy}
          onDelete={handleDeleteLibraryBook}
        />
      )}
      {vaultFor && (
        <VaultEntryModal
          book={vaultFor} onClose={() => setVaultFor(null)} onSave={handleAddVaultEntry}
          categories={vaultCategories} quickStarters={vaultQuickStarters} thatStatements={vaultThatStatements}
          followUpMinWords={vaultFollowUpMinWords}
          proofItems={myProofItems}
        />
      )}
      {showFinishedList && (
        <FinishedTitlesModal
          entries={finishedAll}
          students={students}
          onSelectTitle={(title) => { setShowFinishedList(false); setReviewsFor(title); }}
          onClose={() => setShowFinishedList(false)}
        />
      )}
      {studentDetailId && isTeacher && (
        <StudentDetailModal
          student={students.find((s) => s.id === studentDetailId)}
          section={(() => {
            const em = (students.find((s) => s.id === studentDetailId)?.email || "").toLowerCase();
            return roster.find((r) => r.email && r.email.toLowerCase() === em)?.section || "";
          })()}
          entries={readingLog.filter((e) => e.studentId === studentDetailId)}
          statusEntries={statusEntries.filter((e) => e.studentId === studentDetailId)}
          statusNotes={statusNotes.filter((n) => n.studentId === studentDetailId)}
          vaultEntries={vaultEntries.filter((e) => e.studentId === studentDetailId)}
          comments={vaultComments} onAddComment={handleAddComment}
          onEditComment={handleEditComment} onDeleteComment={handleDeleteComment} myUid={uid}
          onClose={() => setStudentDetailId(null)}
        />
      )}
    </div>
  );
}

// Unsaved work in the Check-in and Booktalk/Abandon windows is kept on this
// device as the student types, and cleared only after a successful save.
function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null") || {}; } catch { return {}; }
}
function writeDraft(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}
function clearDraft(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

function QuickStatusModal({ book, onClose, onSave }) {
  const draftKey = `rl-checkin-draft-${book.id}`;
  const draft = readDraft(draftKey);
  const [page, setPage] = useState(draft.page || "");
  const [meaning, setMeaning] = useState(draft.meaning || "");
  const [fixUps, setFixUps] = useState(draft.fixUps || []);
  const [strategy, setStrategy] = useState(draft.strategy || "");
  const [prompt, setPrompt] = useState(draft.prompt || "");
  const [text, setText] = useState(draft.text || "");
  const [saving, setSaving] = useState(false);
  const restored = !!(draft.page || draft.meaning || draft.text);
  useEffect(() => {
    writeDraft(draftKey, { page, meaning, fixUps, strategy, prompt, text });
  }, [draftKey, page, meaning, fixUps, strategy, prompt, text]);

  const struggling = meaning === "A little fuzzy" || meaning === "Lost";
  const strat = CHECKIN_STRATEGIES.find((s) => s.key === strategy);
  // Lost students can save with just their fix-up plan; everyone else practices a strategy.
  const ready = page && meaning && (meaning === "Lost" ? (fixUps.length > 0 || text.trim()) : (strategy && text.trim()));

  async function handleSubmit() {
    if (!ready) return;
    setSaving(true);
    try {
      await onSave({
        logEntryId: book.id, title: book.title, author: book.author, page: parseInt(page, 10),
        meaning, fixUps: struggling ? fixUps : [], strategy, prompt, text,
      });
      clearDraft(draftKey);
    } finally {
      setSaving(false);
    }
  }

  const toggleFix = (m) => setFixUps((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));

  return (
    <div className="rl-overlay">
      <div className="rl-modal" onClick={(e) => e.stopPropagation()} style={{ maxHeight: "90vh", overflowY: "auto" }}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Check-in — {book.title}</h3>
        {restored && <div className="rl-note" style={{ marginBottom: 10 }}>Your unfinished check-in was saved. Pick up where you left off.</div>}
        <div className="rl-field"><label>What page are you on?</label><input type="number" min="0" value={page} onChange={(e) => setPage(e.target.value)} placeholder="e.g. 142" autoFocus /></div>
        <div className="rl-field">
          <label>Is it making sense?</label>
          <div className="rl-note" style={{ marginBottom: 6 }}>{SELF_CHECK_LINE}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {MEANING_OPTIONS.map((m) => (
              <button type="button" key={m.label} className={`rl-btn small ${meaning === m.label ? "solid" : ""}`} onClick={() => setMeaning(m.label)} title={m.hint}>
                {m.label}
              </button>
            ))}
          </div>
          {meaning && <div style={{ fontSize: 12, marginTop: 4, color: "var(--ink-soft, #666)" }}>{MEANING_OPTIONS.find((m) => m.label === meaning)?.hint}</div>}
        </div>
        {struggling && (
          <div className="rl-field">
            <label>What will you try to fix it? (pick any)</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {FIXUP_MOVES.map((m) => (
                <button type="button" key={m} className={`rl-btn small ${fixUps.includes(m) ? "solid" : ""}`} onClick={() => toggleFix(m)}>{m}</button>
              ))}
            </div>
          </div>
        )}
        <div className="rl-field">
          <label>{meaning === "Lost" ? "Practice a strategy (optional)" : "Pick a strategy and think it through"}</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {CHECKIN_STRATEGIES.map((s) => (
              <button type="button" key={s.key} className={`rl-btn small ${strategy === s.key ? "solid" : ""}`} onClick={() => { setStrategy(s.key); setPrompt(""); }}>{s.key}</button>
            ))}
          </div>
        </div>
        {strat && (
          <div className="rl-field">
            <label>Pick a prompt to answer</label>
            <StarterChips items={strat.prompts} selected={prompt} onPick={(p) => setPrompt(p)} />
          </div>
        )}
        {strat && (
          <div className="rl-field">
            <label>{prompt || "Your thinking"}</label>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="A sentence or two is plenty." />
          </div>
        )}
        <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={saving || !ready} onClick={handleSubmit}>
          {saving ? "Saving..." : "Save Check-in"}
        </button>
      </div>
    </div>
  );
}

// A wrap of tappable sentence-starter chips.
function StarterChips({ items, onPick, selected }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {items.map((s) => (
        <button
          type="button" key={s}
          className={`rl-btn small ${selected === s ? "solid" : ""}`}
          style={{ textAlign: "left", height: "auto", whiteSpace: "normal", lineHeight: 1.3, padding: "5px 9px" }}
          onClick={() => onPick(s)}
        >{s}</button>
      ))}
    </div>
  );
}

function VaultEntryModal({ book, onClose, onSave, categories, quickStarters, thatStatements, followUpMinWords, proofItems = [], preview = "" }) {
  // 0 = entry (category + starters), 1 = required "That" statement,
  // 2 = required follow-up question (always the last step)
  // The in-progress entry is saved on this device as the student types, so
  // clicking away, closing the window or a refresh never erases it. It is
  // cleared only when the entry is saved to the Vault.
  const draftKey = `rl-vault-draft-${book.id}`;
  // Teacher preview ("full" = whole flow, "last" = jump to the proofreading screen):
  // nothing is read from or written to the saved drafts, and nothing is saved.
  const previewLast = preview === "last" ? {
    step: 3, page: "42", quote: "Will gets on the elevator with a gun and a list of rules. It stops on every floor.",
    idea: "I think the rules are making his choices for him, not Will. Each person who gets on shows him a different version of the same decision, and he keeps listening instead of getting off.",
    trackingName: (categories[0] || {}).name || "", thatStarter: "I think that",
    thatText: "I think that revenge looks like a choice but acts like a script someone else wrote for him.",
    candidateQuestions: ["What did you notice that you didn't expect?"], chosenQuestion: "What did you notice that you didn't expect?",
    followUpAnswer: "I didn't expect every person on the elevator to already know Will. It made the rules feel older than him.",
  } : {};
  const draft = preview ? previewLast : (() => { try { return JSON.parse(localStorage.getItem(draftKey) || "null") || {}; } catch { return {}; } })();
  const [step, setStep] = useState(draft.step || 0);
  const [page, setPage] = useState(draft.page || "");
  const [date, setDate] = useState(draft.date || todayStr());
  const [quote, setQuote] = useState(draft.quote || "");
  const [idea, setIdea] = useState(draft.idea || "");
  const [trackingName, setTrackingName] = useState(draft.trackingName || "");
  const [saving, setSaving] = useState(false);
  const ideaRef = useRef(null);

  const [candidateQuestions, setCandidateQuestions] = useState(draft.candidateQuestions || []);
  const [chosenQuestion, setChosenQuestion] = useState(draft.chosenQuestion || "");
  const [followUpAnswer, setFollowUpAnswer] = useState(draft.followUpAnswer || "");

  const [thatStarter, setThatStarter] = useState(draft.thatStarter || "");
  const [thatText, setThatText] = useState(draft.thatText || "");
  const restored = !!(draft.quote || draft.idea || draft.thatText);
  // Optional last pass: the student's own proofreading items (set by the teacher).
  const [proofChecked, setProofChecked] = useState(draft.proofChecked || []);
  // Step 3 is a single proofreading pass: there is no way back from it.
  const hasProof = proofItems.length > 0;
  function goToStep2() { setStep(2); }
  function goToProofread() { setStep(3); }
  const toggleProof = (t) => setProofChecked((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  useEffect(() => {
    if (preview) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({
        step, page, date, quote, idea, trackingName, candidateQuestions, chosenQuestion, followUpAnswer, thatStarter, thatText,
        proofChecked,
      }));
    } catch { /* storage full or blocked: typing still works */ }
  }, [draftKey, step, page, date, quote, idea, trackingName, candidateQuestions, chosenQuestion, followUpAnswer, thatStarter, thatText, proofChecked]);

  const tracking = categories.find((t) => t.name === trackingName);
  const canSubmitEntry = page && quote.trim() && idea.trim() && tracking;
  const canSubmitFollowUp = chosenQuestion && followUpAnswer.trim();
  // Thorough entries don't need the follow-up question: if "Your thinking" plus
  // the "that" statement is long enough, the "that" step is the last one.
  // The follow-up question is now always asked (students are reminded to write
  // 3-4 sentences per section instead of being told their entry was too short).
  const skipFollowUp = false;
  // Gentle nudge (never blocks saving): each section has its own word target,
  // weighted toward the analysis sections. Change the numbers here.
  const SECTION_TARGETS = { happening: 20, thinking: 40, that: 30, followUp: 25 };
  const sectionChecks = [
    step === 0 && { label: "What's happening", words: countWords(quote), min: SECTION_TARGETS.happening },
    step === 0 && { label: "Your thinking", words: countWords(idea), min: SECTION_TARGETS.thinking },
    step === 1 && { label: "“That” statement", words: countWords(thatText === thatStarter ? "" : thatText), min: SECTION_TARGETS.that },
    step === 2 && { label: "Follow-up answer", words: countWords(followUpAnswer), min: SECTION_TARGETS.followUp },
    step === 3 && { label: "What's happening", words: countWords(quote), min: SECTION_TARGETS.happening },
    step === 3 && { label: "Your thinking", words: countWords(idea), min: SECTION_TARGETS.thinking },
    step === 3 && { label: "“That” statement", words: countWords(thatText === thatStarter ? "" : thatText), min: SECTION_TARGETS.that },
    step === 3 && { label: "Follow-up answer", words: countWords(followUpAnswer), min: SECTION_TARGETS.followUp },
  ].filter(Boolean).filter((c) => c.words > 0 && c.words < c.min);
  const shortWarning = sectionChecks.length ? (
    <div className="rl-spoiler-hint warn" style={{ marginBottom: 10 }}>
      <AlertTriangle size={12} /> <strong>Mr. Powers will most likely score this 8.5 or below. Do you want to add more to each section?</strong>
      <div style={{ marginTop: 4 }}>
        {sectionChecks.map((c) => <div key={c.label}>{c.label}: {c.words} of {c.min} words</div>)}
      </div>
    </div>
  ) : null;
  // The "That" statement must be finished: blanks replaced, and at least a few
  // words of the student's own added beyond the starter itself.
  const thatDone = thatStarter
    && !hasBlanks(thatText)
    && thatText.trim().split(/\s+/).filter(Boolean).length >= starterWordCount(thatStarter) + 3;

  // Adds a starter to the entry (on its own line if the student already wrote
  // something) and puts the cursor back in the box.
  function insertStarter(text) {
    setIdea((prev) => (prev.trim() ? prev.replace(/\s*$/, "") + "\n" + text : text));
    setTimeout(() => ideaRef.current && ideaRef.current.focus(), 0);
  }

  function pickThatStarter(s) {
    setThatStarter(s);
    setThatText(s);
  }

  function goToFollowUp() {
    setCandidateQuestions(pickFollowUpQuestions(categories, trackingName));
    setChosenQuestion("");
    setFollowUpAnswer("");
    setStep(1);
  }

  async function handleFinalSave() {
    setSaving(true);
    try {
      await onSave({
        logEntryId: book.id, title: book.title, author: book.author,
        page: parseInt(page, 10), date, quote, idea, tags: [trackingName],
        followUpQuestion: skipFollowUp ? "" : chosenQuestion,
        followUpAnswer: skipFollowUp ? "" : followUpAnswer.trim(),
        thatStatement: thatText.trim(),
        proofItems, proofChecked: proofItems.filter((t) => proofChecked.includes(t)),
      });
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rl-overlay">
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Thought Vault — {book.title}</h3>
        {preview && (
          <div className="rl-spoiler-hint warn" style={{ marginBottom: 10, fontWeight: 600 }}>
            Preview as a student. Nothing you do here is saved.
          </div>
        )}
        {restored && step === 0 && !preview && (
          <div className="rl-note" style={{ marginBottom: 10 }}>Your unfinished entry was saved. Pick up where you left off.</div>
        )}
        <div className="rl-note" style={{ marginBottom: 10 }}>Remember: write 3&ndash;4 sentences in each section.</div>

        {step === 0 && (
          <>
            <div className="rl-field"><label>Page</label><input type="number" min="0" value={page} onChange={(e) => setPage(e.target.value)} placeholder="What page are you on?" autoFocus /></div>
            <div className="rl-field"><label>Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="rl-field"><label>What's happening in your book? (required)</label><textarea value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="Summarize the moment, scene, or line you're noticing right now." /></div>

            <div className="rl-field">
              <label>What kind of thinking is this? (pick one)</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {categories.map((t) => (
                  <button
                    type="button" key={t.name}
                    className={`rl-btn ${trackingName === t.name ? "solid" : ""}`}
                    onClick={() => setTrackingName(t.name)}
                  >{t.name}{t.short ? ` (${t.short})` : ""}</button>
                ))}
              </div>
            </div>

            {tracking && (
              <div className="rl-field">
                <label>Try a starter — tap one to add it to your entry</label>
                <StarterChips items={tracking.starters} onPick={insertStarter} />
                <details style={{ marginTop: 8 }}>
                  <summary className="rl-isbn-status" style={{ cursor: "pointer", textTransform: "uppercase" }}>More starters for any moment</summary>
                  <div style={{ marginTop: 6 }}><StarterChips items={quickStarters} onPick={insertStarter} /></div>
                </details>
              </div>
            )}

            <div className="rl-field">
              <label>Your thinking</label>
              <textarea
                ref={ideaRef} value={idea} onChange={(e) => setIdea(e.target.value)}
                placeholder={tracking ? "Tap a starter above, or write your own." : "Pick a kind of thinking above to see sentence starters."}
                style={{ minHeight: 110 }}
              />
              {hasBlanks(idea) && (
                <div className="rl-spoiler-hint warn" style={{ marginTop: 6 }}>
                  <AlertTriangle size={12} /> Finish your sentence — replace the blanks (_____ and . . .) with your own thinking.
                </div>
              )}
            </div>

            {shortWarning}
            <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={!canSubmitEntry} onClick={goToFollowUp}>
              Continue <ChevronRight size={14} />
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <div className="rl-note" style={{ marginBottom: 14 }}>
              Step 1 of 2 — a &ldquo;that&rdquo; statement. It pushes you past retelling and into interpretation:
              finish the sentence with a claim about meaning, then keep going for 3&ndash;4 sentences.
            </div>
            <div className="rl-field">
              <label>Pick a starter</label>
              <StarterChips items={thatStatements} onPick={pickThatStarter} selected={thatStarter} />
            </div>
            {thatStarter && (
              <div className="rl-field">
                <label>Finish the sentence</label>
                <textarea value={thatText} onChange={(e) => setThatText(e.target.value)} autoFocus style={{ minHeight: 80 }} />
                {!thatDone && hasBlanks(thatText) && (
                  <div className="rl-spoiler-hint warn" style={{ marginTop: 6 }}>
                    <AlertTriangle size={12} /> Replace the . . . with your own words to finish it.
                  </div>
                )}
              </div>
            )}
            {shortWarning}
            <div className="rl-btnrow">
              <button className="rl-btn" onClick={() => setStep(0)}>Back</button>
              <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center" }} disabled={saving || !thatDone} onClick={() => (skipFollowUp ? handleFinalSave() : goToStep2())}>
                {skipFollowUp ? (saving ? "Saving..." : "Save to Vault") : <>Continue <ChevronRight size={14} /></>}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="rl-note" style={{ marginBottom: 14 }}>
              Step 2 of 2 — pick whichever question fits best, then answer it in 3&ndash;4 sentences.
            </div>
            <div className="rl-field">
              {candidateQuestions.map((q) => (
                <label key={q} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, marginBottom: 8, fontFamily: "Georgia, serif" }}>
                  <input type="radio" name="followup" checked={chosenQuestion === q} onChange={() => setChosenQuestion(q)} style={{ marginTop: 3 }} /> {q}
                </label>
              ))}
            </div>
            {chosenQuestion && (
              <div className="rl-field"><label>Your answer</label><textarea value={followUpAnswer} onChange={(e) => setFollowUpAnswer(e.target.value)} autoFocus /></div>
            )}
            {shortWarning}
            <div className="rl-btnrow">
              <button className="rl-btn" onClick={() => setStep(1)}>Back</button>
              <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center" }} disabled={saving || !canSubmitFollowUp} onClick={hasProof ? goToProofread : handleFinalSave}>
                {hasProof ? <>Continue to proofread <ChevronRight size={14} /></> : (saving ? "Saving..." : "Save to Vault")}
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="rl-note" style={{ marginBottom: 14 }}>
              Last step &mdash; proofread your whole entry, then save. You get one pass, so fix anything you find right here.
            </div>
            <div className="rl-field">
              <label>Check your entry for</label>
              {proofItems.map((t) => (
                <label key={t} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, marginBottom: 6, fontFamily: "Georgia, serif" }}>
                  <input type="checkbox" checked={proofChecked.includes(t)} onChange={() => toggleProof(t)} style={{ marginTop: 3 }} /> {t}
                </label>
              ))}
              <div className="rl-note" style={{ marginTop: 4, marginBottom: 0 }}>Tick each one after you've checked it.</div>
            </div>
            <div className="rl-field"><label>What's happening</label><textarea value={quote} onChange={(e) => setQuote(e.target.value)} /></div>
            <div className="rl-field"><label>Your thinking</label><textarea value={idea} onChange={(e) => setIdea(e.target.value)} style={{ minHeight: 110 }} /></div>
            <div className="rl-field"><label>Your &ldquo;that&rdquo; statement</label><textarea value={thatText} onChange={(e) => setThatText(e.target.value)} style={{ minHeight: 80 }} /></div>
            <div className="rl-field"><label>{chosenQuestion}</label><textarea value={followUpAnswer} onChange={(e) => setFollowUpAnswer(e.target.value)} /></div>
            {shortWarning}
            <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }}
              disabled={saving || !quote.trim() || !idea.trim() || !thatText.trim() || !followUpAnswer.trim()} onClick={handleFinalSave}>
              {saving ? "Saving..." : "Save to Vault"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}


function FinishedTitlesModal({ entries, students, onSelectTitle, onClose }) {
  const nameFor = (id) => students.find((s) => s.id === id)?.name || "Unknown";
  const sorted = [...entries].sort((a, b) => (a.dateFinished < b.dateFinished ? 1 : -1));

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>All Finished Books <span style={{ fontWeight: 400, fontSize: 13, color: "var(--ink-soft)" }}>({entries.length})</span></h3>
        {sorted.length === 0 ? (
          <div className="rl-empty">No finished books yet.</div>
        ) : (
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {sorted.map((e) => (
              <div className="rl-checkout-row" key={e.id} style={{ cursor: "pointer" }} onClick={() => onSelectTitle(e.title)}>
                <span><span className="who">{e.title}</span> <span style={{ color: "var(--ink-soft)" }}>by {e.author} — {nameFor(e.studentId)}</span></span>
                <span className="days" style={{ color: "var(--brass)" }}>{e.rating}/10</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewsModal({ title, reviews, onClose }) {
  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Reviews — {title}</h3>
        {reviews.length === 0 ? (
          <div className="rl-empty">No reviews yet.</div>
        ) : (
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {reviews.map((r) => (
              <div className="rl-review-item" key={r.id}>
                <div className="who">{r.studentName}</div>
                <Stars value={r.rating} />
                <div className="rl-review" style={{ borderTop: "none", paddingTop: 4 }}>&ldquo;{composeBookTalk(r)}&rdquo;</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// One entry per line -> trimmed, blank lines dropped, duplicates removed.
const splitLines = (t) => [...new Set(t.split("\n").map((l) => l.trim()).filter(Boolean))];

// Teacher-only editor for the Thought Vault's categories, follow-up questions
// and sentence starters. Saved to Firestore (vaultConfig); students read it live.
// Until something is saved here, students see the built-in lists in the code.
function ProofreadingPanel({ students, lists, roster, onSave, onPreview }) {
  const [previewWho, setPreviewWho] = useState("");
  const [previewItems, setPreviewItems] = useState("");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const sectionByEmail = {};
  roster.forEach((r) => { if (r.email) sectionByEmail[r.email.toLowerCase()] = (r.section || "").trim(); });
  const ordered = [...students].sort((a, b) =>
    (sectionByEmail[(a.email || "").toLowerCase()] || "~").localeCompare(sectionByEmail[(b.email || "").toLowerCase()] || "~") || (a.name || "").localeCompare(b.name || ""));

  function load() {
    setText(ordered.map((s) => [s.name, ...((lists.find((l) => l.id === s.id)?.items) || [])].join(" | ")).join("\n"));
    setMsg("");
    setOpen(true);
  }
  async function save() {
    setSaving(true);
    const unknown = [];
    let saved = 0;
    try {
      for (const line of text.split("\n")) {
        const [name, ...items] = line.split("|").map((x) => x.trim());
        if (!name) continue;
        const st = students.find((s) => (s.name || "").trim().toLowerCase() === name.toLowerCase());
        if (!st) { unknown.push(name); continue; }
        const clean = items.filter(Boolean).slice(0, 3);
        const current = (lists.find((l) => l.id === st.id)?.items) || [];
        if (clean.join("\u0001") === current.join("\u0001")) continue; // unchanged
        await onSave(st.id, clean);
        saved += 1;
      }
      setMsg(`Saved ${saved} list${saved === 1 ? "" : "s"}.${unknown.length ? ` Couldn't match: ${unknown.join(", ")}.` : ""}`);
    } catch (err) {
      setMsg("Couldn't save. The Firestore rules may not be published yet. (" + (err.code || err.message) + ")");
    } finally {
      setSaving(false);
    }
  }
  const withList = lists.filter((l) => (l.items || []).length).length;
  const SAMPLE_ITEMS = ["its / it's", "Capitalize book titles", "Check your apostrophes"];
  function previewList() {
    const typed = previewItems.split("|").map((x) => x.trim()).filter(Boolean).slice(0, 3);
    if (typed.length) return typed;
    const saved = previewWho ? (lists.find((l) => l.id === previewWho)?.items || []) : [];
    return saved.length ? saved : SAMPLE_ITEMS;
  }

  return (
    <>
      <div className="rl-section-title">Proofreading Lists <span className="rl-count">{withList}</span></div>
      <div className="rl-card" style={{ marginBottom: 12 }}>
        <div className="rl-note" style={{ marginBottom: 8 }}>
          <strong>Preview as a student.</strong> See what a student sees. Pick a student's list, or type items to try, separated by |. Nothing is saved.
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select value={previewWho} onChange={(e) => setPreviewWho(e.target.value)}>
            <option value="">Sample items</option>
            {ordered.filter((s) => (lists.find((l) => l.id === s.id)?.items || []).length).map((s) => <option key={s.id} value={s.id}>{s.name}'s list</option>)}
          </select>
          <input value={previewItems} onChange={(e) => setPreviewItems(e.target.value)} placeholder="or type: item | item | item" style={{ flex: 1, minWidth: 180 }} />
          <button className="rl-btn" onClick={() => onPreview(previewList(), "last")}>Preview last screen</button>
          <button className="rl-btn" onClick={() => onPreview(previewList(), "full")}>Preview whole entry</button>
        </div>
      </div>
      {!open ? (
        <div style={{ marginBottom: 18 }}>
          <button className="rl-btn" onClick={load}>Edit proofreading lists</button>
          <span style={{ fontSize: 13, marginLeft: 10, color: "var(--ink-soft, #555)" }}>Up to 3 items per student, shown as a last check before they save a Vault entry.</span>
        </div>
      ) : (
        <div className="rl-card" style={{ marginBottom: 18 }}>
          <div className="rl-note" style={{ marginBottom: 8 }}>
            One student per line: <strong>Name | item | item | item</strong>. Use the name exactly as it appears here. At most 3 items; extras are ignored. A name with no items clears that list.
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} style={{ width: "100%", fontFamily: "'Courier New', monospace", fontSize: 12 }} />
          <div className="rl-btnrow" style={{ marginTop: 8 }}>
            <button className="rl-btn" onClick={() => setOpen(false)}>Close</button>
            <button className="rl-btn solid" disabled={saving} onClick={save}>{saving ? "Saving..." : "Save lists"}</button>
          </div>
          {msg && <div className="rl-note" style={{ marginTop: 8, marginBottom: 0 }}>{msg}</div>}
        </div>
      )}
    </>
  );
}

function VaultEditorPanel({ categories, quickStarters, thatStatements, followUpMinWords, isCustom, onSave, onReset }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState([]);
  const [quickText, setQuickText] = useState("");
  const [thatText, setThatText] = useState("");
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function startEditing() {
    setDraft(categories.map((c) => ({
      name: c.name, short: c.short || "", separate: !!c.separate, hidden: !!c.hidden,
      questionsText: c.questions.join("\n"), startersText: c.starters.join("\n"),
    })));
    setQuickText(quickStarters.join("\n"));
    setThatText(thatStatements.join("\n"));
    setNewName("");
    setError("");
    setEditing(true);
  }

  function updateDraft(i, patch) {
    setDraft((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  }

  function addCategory() {
    const name = newName.trim();
    if (!name) return;
    if (draft.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      setError(`"${name}" already exists.`);
      return;
    }
    setDraft((prev) => [...prev, { name, short: "", separate: false, hidden: false, questionsText: "", startersText: "" }]);
    setNewName("");
    setError("");
  }

  async function handleSave() {
    const tracking = draft.map((c) => ({
      name: c.name, short: c.short, separate: c.separate, hidden: c.hidden,
      questions: splitLines(c.questionsText), starters: splitLines(c.startersText),
    }));
    const quick = splitLines(quickText);
    const that = splitLines(thatText);
    const incomplete = tracking.find((c) => !c.hidden && (c.questions.length === 0 || c.starters.length === 0));
    if (incomplete) {
      setError(`"${incomplete.name}" needs at least one question and one starter (or untick "Offer to students").`);
      return;
    }
    if (!tracking.some((c) => !c.hidden)) { setError("At least one category has to be offered to students."); return; }
    if (that.length === 0) { setError("Add at least one “that” statement."); return; }
    setSaving(true);
    setError("");
    try {
      await onSave({ tracking, quickStarters: quick, thatStatements: that, followUpMinWords: 0 });
      setEditing(false);
    } catch (err) {
      setError("Couldn't save — the Firestore rules may not be published yet. (" + (err.code || err.message) + ")");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (!window.confirm("Throw away your edits and go back to the built-in lists from Tracking Your Thinking?")) return;
    try {
      await onReset();
      setEditing(false);
    } catch (err) {
      setError("Couldn't reset (" + (err.code || err.message) + ")");
    }
  }

  const mono = { minHeight: 120, fontFamily: "'Courier New', monospace", fontSize: 12.5 };

  return (
    <div style={{ marginBottom: 22 }}>
      <div className="rl-section-title">
        Vault Questions &amp; Starters
        <span style={{ marginLeft: "auto" }}>
          {!editing && <button className="rl-btn small" onClick={startEditing}>Edit</button>}
        </span>
      </div>

      {!editing ? (
        <div className="rl-note">
          Students see {categories.filter((c) => !c.hidden).length} tracking categories
          ({isCustom ? "your edited version" : "the built-in lists from Tracking Your Thinking"}). Edit the follow-up
          questions and sentence starters for each, plus the &ldquo;more starters&rdquo; and &ldquo;that&rdquo; statements.
        </div>
      ) : (
        <div className="rl-card">
          {draft.map((c, i) => {
            const qCount = splitLines(c.questionsText).length;
            return (
              <div key={c.name} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 14, marginBottom: 14 }}>
                <div className="rl-card-title" style={{ marginBottom: 6 }}>
                  {c.name}{c.short ? ` (${c.short})` : ""}
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontFamily: "Georgia, serif", marginBottom: 8 }}>
                  <input type="checkbox" checked={!c.hidden} onChange={(e) => updateDraft(i, { hidden: !e.target.checked })} />
                  Offer to students
                </label>
                <div className="rl-field">
                  <label>Follow-up questions &mdash; one per line (students see 3 at random){qCount > 0 && qCount < 3 ? ` · only ${qCount}, so they’ll see all of them` : ""}</label>
                  <textarea value={c.questionsText} onChange={(e) => updateDraft(i, { questionsText: e.target.value })} style={mono} />
                </div>
                <div className="rl-field" style={{ marginBottom: 0 }}>
                  <label>Sentence starters &mdash; one per line</label>
                  <textarea value={c.startersText} onChange={(e) => updateDraft(i, { startersText: e.target.value })} style={mono} />
                </div>
              </div>
            );
          })}

          <div className="rl-field">
            <label>Add a category</label>
            <div style={{ display: "flex", gap: 6 }}>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Setting Tracking" />
              <button className="rl-btn" onClick={addCategory} disabled={!newName.trim()}>Add</button>
            </div>
          </div>

          <div className="rl-field">
            <label>&ldquo;More starters for any moment&rdquo; &mdash; one per line</label>
            <textarea value={quickText} onChange={(e) => setQuickText(e.target.value)} style={mono} />
          </div>
          <div className="rl-field">
            <label>&ldquo;That&rdquo; statements (the required last step) &mdash; one per line</label>
            <textarea value={thatText} onChange={(e) => setThatText(e.target.value)} style={mono} />
          </div>

          <div className="rl-note" style={{ marginBottom: 10 }}>
            Category names can&rsquo;t be renamed once students have used them, since the name is saved on each entry.
            To retire one, untick &ldquo;Offer to students.&rdquo; Use &ldquo;_____&rdquo; and &ldquo;. . .&rdquo; for the blanks students fill in.
          </div>
          {error && <div className="rl-spoiler-hint warn" style={{ marginBottom: 10 }}><AlertTriangle size={12} /> {error}</div>}
          <div className="rl-btnrow">
            <button className="rl-btn" onClick={() => setEditing(false)}>Cancel</button>
            {isCustom && <button className="rl-btn rust" onClick={handleReset}>Reset to built-in</button>}
            <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center" }} disabled={saving} onClick={handleSave}>
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RosterPanel({ roster, students, onSave }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const signedInEmails = new Set(students.map((s) => (s.email || "").toLowerCase()));
  const missing = roster.filter((r) => !signedInEmails.has((r.email || "").toLowerCase()));
  const signedInCount = roster.length - missing.length;

  function startEditing() {
    setText(roster.map((r) => [r.email, r.name || "", r.section || ""].join(", ").replace(/(, )+$/, "")).join("\n"));
    setEditing(true);
  }

  async function handleSave() {
    const rows = text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [email, name, section] = line.split(",").map((s) => s.trim());
        return { email: email.toLowerCase(), name: name || null, section: section || null };
      });
    setSaving(true);
    try {
      await onSave(rows);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (roster.length === 0 && !editing) {
    return (
      <div className="rl-card" style={{ marginBottom: 22 }}>
        <div className="rl-card-title" style={{ marginBottom: 6 }}>Set Up Your Class Roster</div>
        <div className="rl-note" style={{ marginBottom: 10 }}>
          Optional, but useful for launch day — paste your class list once and you'll see exactly who's signed in and who still needs a nudge.
        </div>
        <button className="rl-btn solid" onClick={startEditing}>Add Roster</button>
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 22 }}>
      <div className="rl-section-title">
        Class Roster
        <span style={{ marginLeft: "auto" }}>
          <button className="rl-btn small" onClick={startEditing}>{roster.length === 0 ? "Add Roster" : "Edit Roster"}</button>
        </span>
      </div>

      {editing ? (
        <div className="rl-card">
          <div className="rl-field">
            <label>One student per line: email, name, section (name and section both optional)</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"jsmith@nicholsschool.org, Jamie Smith, Period 3\nagarcia@nicholsschool.org, Alex Garcia, Period 3"}
              style={{ minHeight: 160, fontFamily: "'Courier New', monospace", fontSize: 12.5 }}
            />
          </div>
          <div className="rl-btnrow">
            <button className="rl-btn" onClick={() => setEditing(false)}>Cancel</button>
            <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center" }} disabled={saving || !text.trim()} onClick={handleSave}>
              {saving ? "Saving..." : "Save Roster"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="rl-stat-grid">
            <div className="rl-stat"><div className="num">{signedInCount} / {roster.length}</div><div className="label">Signed In</div></div>
          </div>
          {missing.length > 0 && (
            <div className="rl-card">
              <div className="rl-isbn-status" style={{ marginBottom: 6 }}>Haven't signed in yet:</div>
              {missing.map((r) => (
                <div className="rl-checkout-row" key={r.email}>
                  <span>{r.name || r.email}{r.section ? ` — ${r.section}` : ""}</span>
                  <span className="days" style={{ color: "var(--ink-soft)" }}>{r.email}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Teacher feedback and student replies on one Vault entry, oldest first.
function VaultThread({ entry, comments, onAdd, onEdit, onDelete, myUid, replyLabel }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const mine = (c) => onEdit && onDelete && c.authorRole === "teacher" && c.authorId === myUid;
  const thread = comments
    .filter((c) => c.entryId === entry.id)
    .sort((a, b) => ((a.createdAt?.seconds ?? 9e12) - (b.createdAt?.seconds ?? 9e12)) || (a.date < b.date ? -1 : 1));
  async function send() {
    if (!text.trim() || saving) return;
    setSaving(true);
    try { await onAdd(entry, text); setText(""); } finally { setSaving(false); }
  }
  return (
    <div style={{ marginTop: 10, borderTop: "1px dashed var(--line, #ccc)", paddingTop: 8 }}>
      {thread.map((c) => (
        <div key={c.id} className="rl-note" style={{ marginBottom: 6, background: c.authorRole === "teacher" ? undefined : "transparent", borderLeft: c.authorRole === "teacher" ? "3px solid var(--brass)" : "3px solid #aab" }}>
          <strong>{c.authorRole === "teacher" ? `${c.authorName || "Teacher"} (teacher)` : (c.authorName || "Student")}</strong>
          <span style={{ color: "var(--ink-soft, #666)" }}> &middot; {c.date}{c.editedAt ? " (edited)" : ""}</span>
          {mine(c) && editingId !== c.id && (
            <span style={{ float: "right" }}>
              <button type="button" className="rl-btn small" onClick={() => { setEditingId(c.id); setEditText(c.text); }}>Edit</button>
              <button type="button" className="rl-btn small rust" style={{ marginLeft: 4 }} onClick={() => onDelete(c)}>Delete</button>
            </span>
          )}
          <br />
          {editingId === c.id ? (
            <div style={{ marginTop: 4 }}>
              <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3} style={{ width: "100%", fontSize: 13, fontFamily: "inherit" }} />
              <div style={{ marginTop: 4 }}>
                <button type="button" className="rl-btn small solid" disabled={!editText.trim()} onClick={async () => { await onEdit(c, editText); setEditingId(null); }}>Save</button>
                <button type="button" className="rl-btn small" style={{ marginLeft: 4 }} onClick={() => setEditingId(null)}>Cancel</button>
              </div>
            </div>
          ) : c.text}
        </div>
      ))}
      {onAdd && (
        <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
          <textarea
            value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={replyLabel}
            style={{ flex: 1, fontSize: 13, fontFamily: "inherit" }}
          />
          <button className="rl-btn solid" disabled={!text.trim() || saving} onClick={send}>{saving ? "Sending…" : "Send"}</button>
        </div>
      )}
    </div>
  );
}

// ---- Student Vault export -------------------------------------------------
// Plain text, one labeled block per entry, so it pastes or uploads cleanly into
// an AI chat (Flint) or a doc. Teacher conference notes are never included.
function vaultEntryLines(e, n, thread, { studentName, meLabel = "Me" } = {}) {
  const type = e.kind === "checkin" ? "Check-in" : e.kind === "booktalk" ? "Booktalk" : "Thinking";
  const lines = [`ENTRY ${n}: ${e.title}${e.author ? ` by ${e.author}` : ""}`];
  if (studentName) lines.push(`Student: ${studentName}`);
  lines.push(`Type: ${type}${e.kind !== "booktalk" && e.page ? `  |  Page: ${e.page}` : ""}  |  Date: ${e.date || ""}`);
  const tags = (e.tags || []).filter(Boolean);
  if (tags.length) lines.push(`Tags: ${tags.join(", ")}`);
  if (e.kind === "checkin") {
    if (e.meaning) lines.push(`Making sense?: ${e.meaning}`);
    if (e.prompt) lines.push(`Prompt: ${e.prompt}`);
    if ((e.fixUps || []).length) lines.push(`Fix-up plan: ${e.fixUps.join("; ")}`);
  }
  if (e.quote) lines.push(`Quote: "${e.quote}"`);
  if (e.idea) lines.push(`${e.kind === "checkin" ? "Response" : e.kind === "booktalk" ? "Booktalk" : "Idea"}: ${e.idea}`);
  if (e.followUpQuestion) lines.push(`Follow-up question: ${e.followUpQuestion}`);
  if (e.followUpAnswer) lines.push(`Follow-up answer: ${e.followUpAnswer}`);
  if (e.thatStatement) lines.push(`That statement: ${e.thatStatement}`);
  if ((e.proofItems || []).length) lines.push(`Proofreading checked: ${(e.proofChecked || []).length} of ${e.proofItems.length}${(e.proofChecked || []).length ? ` (${e.proofChecked.join("; ")})` : ""}`);
  if (thread.length) {
    lines.push("Comments:");
    thread.forEach((c) => lines.push(`  - ${c.authorName || (c.authorRole === "teacher" ? "Teacher" : meLabel)} (${c.authorRole}, ${c.date || ""}): ${c.text}`));
  }
  return lines;
}
const commentsFor = (comments, id) => comments
  .filter((c) => c.entryId === id)
  .sort((a, b) => ((a.createdAt?.seconds ?? 9e12) - (b.createdAt?.seconds ?? 9e12)) || ((a.date || "") < (b.date || "") ? -1 : 1));

function vaultToText(entries, comments, { studentName, scopeLabel }) {
  const byDate = [...entries].sort((a, b) => ((a.date || "") < (b.date || "") ? -1 : 1));
  const lines = [
    `MY READING VAULT: ${studentName}`,
    `Scope: ${scopeLabel}`,
    `Exported: ${todayStr()}  |  Entries: ${byDate.length}`,
    "",
    "These are my own notes and ideas while reading, in my own words.",
    "=".repeat(40),
    "",
  ];
  byDate.forEach((e, i) => {
    lines.push(...vaultEntryLines(e, i + 1, commentsFor(comments, e.id)), "", "-".repeat(40), "");
  });
  return lines.join("\n");
}

// ---- Teacher export (any combination of class / students / book / tag / dates)
const sortBy = (arr, key) => [...arr].sort((a, b) => ((key(a) || "") < (key(b) || "") ? -1 : (key(a) || "") > (key(b) || "") ? 1 : 0));

function teacherExportText({ dataset, groupBy, scopeLabel, nameFor, sectionFor, log, vault, status, comments, statusNotes }) {
  const out = [
    "READING LOG EXPORT (teacher)",
    `Scope: ${scopeLabel}`,
    `Exported: ${todayStr()}  |  Vault entries: ${vault.length}  |  Books: ${log.length}  |  Check-ins: ${status.length}`,
    "=".repeat(40),
    "",
  ];
  const groupKey = (item, kind) => {
    if (groupBy === "book") return item.title || "Untitled";
    if (groupBy === "date") return "";
    return `${nameFor(item.studentId)}${sectionFor(item.studentId) ? ` (${sectionFor(item.studentId)})` : ""}`;
  };
  const dateOf = { vault: (e) => e.date, log: (e) => e.dateFinished || e.dateStarted, status: (e) => e.date };
  const emit = (title, items, kind, render) => {
    if (!items.length) return;
    out.push(title, "=".repeat(40), "");
    const ordered = groupBy === "date" ? sortBy(items, dateOf[kind]) : sortBy(items, (e) => `${groupKey(e)}${dateOf[kind](e) || ""}`);
    let last = null;
    ordered.forEach((item, i) => {
      const g = groupKey(item);
      if (groupBy !== "date" && g !== last) { out.push(`## ${g}`, ""); last = g; }
      out.push(...render(item, i + 1, groupBy !== "student"), "", "-".repeat(40), "");
    });
  };
  const bookTalk = (e) => (e.hook || e.setup || e.stakes || e.pitch)
    ? [e.hook, e.setup, e.stakes, e.pitch].filter(Boolean).join(" ") : (e.review || "");
  if (dataset === "vault" || dataset === "all") {
    emit("VAULT ENTRIES", vault, "vault", (e, n, showName) =>
      vaultEntryLines(e, n, commentsFor(comments, e.id), { studentName: showName ? nameFor(e.studentId) : "", meLabel: "Student" }));
  }
  if (dataset === "log" || dataset === "all") {
    emit("READING LOG", log, "log", (e, n, showName) => {
      const l = [`BOOK ${n}: ${e.title}${e.author ? ` by ${e.author}` : ""}`];
      if (showName) l.push(`Student: ${nameFor(e.studentId)}`);
      l.push(`Genre: ${e.genre || ""}  |  Status: ${e.status || ""}${e.rating ? `  |  Rating: ${e.rating}/10` : ""}`);
      l.push(`Started: ${e.dateStarted || ""}${e.dateFinished ? `  |  Finished: ${e.dateFinished}` : ""}${e.dateAbandoned ? `  |  Abandoned: ${e.dateAbandoned}` : ""}`);
      const bt = bookTalk(e);
      if (bt) l.push(`Booktalk: ${bt}`);
      if (e.reason) l.push(`Why abandoned: ${e.reason}${e.pagesReadAtAbandon != null ? ` (page ${e.pagesReadAtAbandon})` : ""}`);
      if (e.whyThisBook) l.push(`Why this book: ${e.whyThisBook}`);
      if (e.reflectionToAuthor) l.push(`Reflection to author: ${e.reflectionToAuthor}`);
      if (e.reflectionNextTime) l.push(`Reflection next time: ${e.reflectionNextTime}`);
      return l;
    });
  }
  if (dataset === "status" || dataset === "all") {
    emit("CHECK-INS AND CONFERENCE NOTES (teacher only)", status, "status", (e, n, showName) => {
      const l = [`CHECK-IN ${n}: ${e.title || ""}`];
      if (showName) l.push(`Student: ${nameFor(e.studentId)}`);
      l.push(`Page: ${e.page ?? ""}  |  Date: ${e.date || ""}${e.mood ? `  |  Mood/meaning: ${e.mood}` : ""}${e.enteredByName ? `  |  Entered by: ${e.enteredByName}` : ""}`);
      notesForStatus(e, statusNotes).forEach((t) => l.push(`Conference note: ${t}`));
      return l;
    });
  }
  return out.join("\n");
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function VaultExportModal({ entries, comments, studentName, onClose }) {
  const [scope, setScope] = useState("all"); // all | book | tag
  const [book, setBook] = useState("");
  const [tag, setTag] = useState("");
  const [note, setNote] = useState("");

  const books = [...new Set(entries.map((e) => e.title).filter(Boolean))].sort();
  const tags = [...new Set(entries.flatMap((e) => e.tags || []).filter(Boolean))].sort();
  const chosen = scope === "book" ? book : scope === "tag" ? tag : "";
  const picked = entries.filter((e) => (
    scope === "all" ? true : scope === "book" ? e.title === book : (e.tags || []).includes(tag)
  ));
  const ready = scope === "all" || !!chosen;
  const scopeLabel = scope === "all" ? "All entries" : scope === "book" ? `Book: ${book}` : `Tag: ${tag}`;
  const makeText = () => vaultToText(picked, comments, { studentName, scopeLabel });
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const fileName = `my-vault_${scope === "all" ? "all" : slug(chosen)}_${todayStr()}.txt`;

  async function copy() {
    const text = makeText();
    try {
      await navigator.clipboard.writeText(text);
      setNote(`Copied ${picked.length} ${picked.length === 1 ? "entry" : "entries"}. Now paste it into your chat.`);
    } catch {
      downloadText(fileName, text);
      setNote("Copy was blocked, so I downloaded a file instead.");
    }
  }
  function save() {
    downloadText(fileName, makeText());
    setNote(`Downloaded ${fileName}`);
  }

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Export my Vault</h3>
        <div className="rl-field">
          <label>What do you want to export?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {[["all", "Everything"], ["book", "One book"], ["tag", "One tag"]].map(([k, label]) => (
              <button type="button" key={k} className={`rl-btn small ${scope === k ? "solid" : ""}`} onClick={() => { setScope(k); setNote(""); }}>{label}</button>
            ))}
          </div>
        </div>
        {scope === "book" && (
          <div className="rl-field">
            <label>Book</label>
            <select value={book} onChange={(e) => { setBook(e.target.value); setNote(""); }}>
              <option value="">Choose a book…</option>
              {books.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        )}
        {scope === "tag" && (
          <div className="rl-field">
            <label>Tag</label>
            <select value={tag} onChange={(e) => { setTag(e.target.value); setNote(""); }}>
              <option value="">Choose a tag…</option>
              {tags.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        )}
        <div className="rl-note" style={{ marginBottom: 10 }}>
          {ready ? `${picked.length} ${picked.length === 1 ? "entry" : "entries"} will be included.` : "Choose one above."}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center" }} disabled={!ready || picked.length === 0} onClick={copy}>Copy to paste</button>
          <button className="rl-btn" style={{ flex: 1, justifyContent: "center" }} disabled={!ready || picked.length === 0} onClick={save}>Download .txt</button>
        </div>
        {note && <div className="rl-note" style={{ marginTop: 10, marginBottom: 0 }}>{note}</div>}
      </div>
    </div>
  );
}

function VaultEntryList({ entries, maxHeight = 340, comments = [], onAddComment, onEditComment, onDeleteComment, myUid, replyLabel = "Add a comment" }) {
  const [filter, setFilter] = useState("All");
  if (!entries || entries.length === 0) return null;
  const typeOf = (e) => (e.kind === "checkin" ? "Check-ins" : e.kind === "booktalk" ? "Booktalks" : "Thinking");
  const hasCheckins = entries.some((e) => e.kind === "checkin");
  const shown = filter === "All" ? entries : entries.filter((e) => typeOf(e) === filter);
  return (
    <div style={{ maxHeight, overflowY: "auto" }}>
      {hasCheckins && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
          {["All", "Thinking", "Check-ins", "Booktalks"].map((f) => (
            <button type="button" key={f} className={`rl-btn small ${filter === f ? "solid" : ""}`} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      )}
      {[...shown].sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => (
        <div className="rl-card" key={e.id} style={{ marginBottom: 8 }}>
          <div className="rl-tagrow" style={{ marginTop: 0 }}>
            <span className="rl-genre-tag">{e.title}</span>
            <span>{e.kind === "booktalk" ? "Booktalk" : e.kind === "checkin" ? `Check-in · page ${e.page}` : `page ${e.page}`} &middot; {e.date}</span>
          </div>
          {e.kind === "checkin" && (
            <div className="rl-note" style={{ marginTop: 6, marginBottom: 0 }}>
              {e.meaning && <strong>{e.meaning}</strong>}
              {e.prompt && <div style={{ marginTop: 2 }}>{e.prompt}</div>}
              {(e.fixUps || []).length > 0 && <div style={{ marginTop: 2 }}>Fix-up plan: {e.fixUps.join("; ")}</div>}
            </div>
          )}
          {e.quote && <div className="rl-review" style={{ borderTop: "none", paddingTop: 6, marginTop: 6 }}>&ldquo;{e.quote}&rdquo;</div>}
          <div style={{ fontSize: 13, marginTop: 6 }}>{e.idea}</div>
          {(e.tags || []).length > 0 && (
            <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 4 }}>
              {e.tags.map((t) => <span key={t} className="rl-reason-tag" style={{ background: "var(--brass)" }}>{t}</span>)}
            </div>
          )}
          {e.followUpQuestion && (
            <div className="rl-note" style={{ marginTop: 8, marginBottom: 0 }}>
              <strong>{e.followUpQuestion}</strong><br />{e.followUpAnswer}
            </div>
          )}
          {e.thatStatement && (
            <div className="rl-note" style={{ marginTop: 6, marginBottom: 0, fontStyle: "italic" }}>
              {e.thatStatement}
            </div>
          )}
          {onAddComment && <VaultThread entry={e} comments={comments} onAdd={onAddComment} onEdit={onEditComment} onDelete={onDeleteComment} myUid={myUid} replyLabel={replyLabel} />}
        </div>
      ))}
    </div>
  );
}

// ---- Ready-made teacher reports ------------------------------------------
const REPORTS = [
  { key: "prep", label: "Conference prep sheet", needs: "", desc: "One block per student: current book and page, latest check-in, recent Vault entries, open comments, last conference notes." },
  { key: "reply", label: "Comments awaiting a reply", needs: "", desc: "Entries where the student wrote last, and entries you haven't commented on yet." },
  { key: "struggle", label: "Struggling readers", needs: "", desc: "Check-ins marked Lost or A little fuzzy, with fix-up plans, by student." },
  { key: "booktalks", label: "Booktalk bank (rated 9-10)", needs: "", desc: "Finished books rated 9 or 10 with their booktalks, grouped by book." },
  { key: "quotes", label: "Quote bank", needs: "", desc: "Every saved quote with book, page, student and their thinking." },
  { key: "portfolio", label: "Student portfolio (one student)", needs: "one", desc: "One student's whole year, oldest to newest, with a summary at the top." },
  { key: "strategy", label: "Strategy usage", needs: "", desc: "Counts of each check-in strategy and meaning-meter result, per student." },
  { key: "flint", label: "Flint packet (one student)", needs: "one", desc: "One student's Vault with your instruction text on top, ready to paste into Flint." },
];
const STRATEGY_KEYS = () => CHECKIN_STRATEGIES.map((x) => x.key);
const trunc = (t, n) => { const x = String(t || "").replace(/\s+/g, " ").trim(); return x.length > n ? x.slice(0, n - 1) + "…" : x; };
const ratedHigh = (e) => Number(e.rating) >= 9;

function strategyTable(c) {
  const keys = STRATEGY_KEYS();
  return c.studentIds.map((id) => {
    const mine = c.vault.filter((e) => e.studentId === id && e.kind === "checkin");
    const row = { name: c.nameFor(id), section: c.sectionFor(id), total: mine.length };
    keys.forEach((k) => { row[k] = mine.filter((e) => e.strategy === k).length; });
    row.Fuzzy = mine.filter((e) => e.meaning === "A little fuzzy").length;
    row.Lost = mine.filter((e) => e.meaning === "Lost").length;
    return row;
  });
}

function teacherReportText(report, c) {
  const L = [];
  const H = (t) => { L.push(t, "=".repeat(Math.max(20, t.length)), ""); };
  const head = (t) => { L.push(t); L.push(`Scope: ${c.scopeLabel}`); L.push(`Generated: ${todayStr()}`); L.push("=".repeat(40), ""); };
  const lastOf = (id) => { const t = commentsFor(c.comments, id); return t[t.length - 1]; };
  const nm = (id) => `${c.nameFor(id)}${c.sectionFor(id) ? ` (${c.sectionFor(id)})` : ""}`;
  const byStudent = (items) => c.studentIds.map((id) => [id, items.filter((e) => e.studentId === id)]).filter(([, a]) => a.length);

  if (report === "prep") {
    head("CONFERENCE PREP SHEET (teacher)");
    c.studentIds.forEach((id) => {
      const myLog = c.logAll.filter((e) => e.studentId === id);
      const myVault = sortBy(c.vaultAll.filter((e) => e.studentId === id), (e) => e.date).reverse();
      const myStatus = sortBy(c.statusAll.filter((e) => e.studentId === id), (e) => e.date).reverse();
      L.push(`## ${nm(id)}`, "");
      const reading = myLog.filter((e) => e.status === "reading");
      if (!reading.length) L.push("Reading now: nothing logged as in progress");
      reading.forEach((b) => {
        const st = myStatus.find((x) => x.logEntryId === b.id);
        L.push(`Reading now: ${b.title}${b.author ? ` by ${b.author}` : ""}${st ? ` | page ${st.page} on ${st.date}` : " | no check-in yet"}${b.dateStarted ? ` | started ${b.dateStarted}` : ""}`);
      });
      const fin = myLog.filter((e) => e.status === "finished");
      const avg = fin.length ? (fin.reduce((a, b) => a + (Number(b.rating) || 0), 0) / fin.length).toFixed(1) : "-";
      const lastFin = sortBy(fin, (e) => e.dateFinished).reverse()[0];
      L.push(`Finished: ${fin.length} book${fin.length === 1 ? "" : "s"} | average rating ${avg}${lastFin ? ` | most recent: ${lastFin.title} (${lastFin.dateFinished || ""})` : ""}`);
      const stamps = [...myStatus.map((e) => e.date), ...myVault.map((e) => e.date), ...myLog.map((e) => e.dateStarted), ...myLog.map((e) => e.dateFinished)].filter(Boolean).sort();
      const lastDay = stamps[stamps.length - 1];
      L.push(`Last activity: ${lastDay ? `${lastDay} (${daysSince(lastDay)} days ago)` : "none yet"}`);
      const checks = myVault.filter((e) => e.kind === "checkin").slice(0, 3);
      if (checks.length) L.push(`Recent meaning meter: ${checks.map((e) => `${e.date} ${e.meaning || "-"}${e.strategy ? ` (${e.strategy})` : ""}`).join(" | ")}`);
      const open = myVault.filter((e) => { const l = lastOf(e.id); return l && l.authorRole !== "teacher"; });
      if (open.length) {
        L.push("Waiting on you (student replied last):");
        open.slice(0, 3).forEach((e) => L.push(`  - ${e.title}, ${e.date}: "${trunc(lastOf(e.id).text, 140)}"`));
      }
      const recent = myVault.slice(0, 3);
      if (recent.length) {
        L.push("Latest Vault entries:");
        recent.forEach((e) => L.push(`  - ${e.date} | ${e.title}${e.kind !== "booktalk" && e.page ? ` p.${e.page}` : ""} | ${e.kind === "checkin" ? "Check-in" : e.kind === "booktalk" ? "Booktalk" : "Thinking"}${e.quote ? ` | quote: "${trunc(e.quote, 80)}"` : ""} | ${trunc(e.idea, 160)}`));
      }
      const notes = myStatus.flatMap((e) => notesForStatus(e, c.statusNotes).map((t) => ({ date: e.date, title: e.title, t }))).slice(0, 2);
      if (notes.length) {
        L.push("Last conference notes:");
        notes.forEach((n) => L.push(`  - ${n.date} (${n.title}): ${trunc(n.t, 200)}`));
      }
      L.push("", "-".repeat(40), "");
    });
  } else if (report === "reply") {
    head("COMMENTS AWAITING A REPLY (teacher)");
    const waiting = c.vault.filter((e) => { const l = lastOf(e.id); return l && l.authorRole !== "teacher"; });
    const never = c.vault.filter((e) => e.kind !== "booktalk" && !commentsFor(c.comments, e.id).some((x) => x.authorRole === "teacher"));
    H(`A. Student wrote last (${waiting.length})`);
    byStudent(waiting).forEach(([id, arr]) => {
      L.push(`## ${nm(id)}`);
      sortBy(arr, (e) => e.date).forEach((e) => L.push(`  - ${e.date} | ${e.title} | their entry: ${trunc(e.idea, 120)} | their reply: "${trunc(lastOf(e.id).text, 200)}"`));
      L.push("");
    });
    H(`B. No teacher comment yet (${never.length}; booktalks excluded)`);
    byStudent(never).forEach(([id, arr]) => {
      L.push(`## ${nm(id)} (${arr.length})`);
      sortBy(arr, (e) => e.date).forEach((e) => L.push(`  - ${e.date} | ${e.title}${e.page ? ` p.${e.page}` : ""} | ${trunc(e.idea, 160)}`));
      L.push("");
    });
  } else if (report === "struggle") {
    head("STRUGGLING READERS: Lost or A little fuzzy (teacher)");
    const hits = c.vault.filter((e) => e.kind === "checkin" && (e.meaning === "Lost" || e.meaning === "A little fuzzy"));
    if (!hits.length) L.push("No Lost or fuzzy check-ins in this scope.");
    byStudent(hits).map(([id, arr]) => ({ id, arr }))
      .sort((x, y) => y.arr.filter((e) => e.meaning === "Lost").length - x.arr.filter((e) => e.meaning === "Lost").length)
      .forEach(({ id, arr }) => {
      L.push(`## ${nm(id)}: ${arr.filter((e) => e.meaning === "Lost").length} Lost, ${arr.filter((e) => e.meaning === "A little fuzzy").length} fuzzy`);
      sortBy(arr, (e) => e.date).reverse().forEach((e) => {
        L.push(`  - ${e.date} | ${e.title} p.${e.page ?? ""} | ${e.meaning}`);
        if ((e.fixUps || []).length) L.push(`      Fix-up plan: ${e.fixUps.join("; ")}`);
        if (e.prompt) L.push(`      ${e.strategy || "Strategy"}: ${e.prompt}`);
        if (e.idea) L.push(`      They wrote: ${trunc(e.idea, 220)}`);
      });
      L.push("");
    });
  } else if (report === "booktalks") {
    head("BOOKTALK BANK: finished and rated 9-10 (teacher)");
    const hits = c.log.filter((e) => e.status === "finished" && ratedHigh(e));
    const groups = {};
    hits.forEach((e) => { (groups[e.title] ||= []).push(e); });
    Object.keys(groups).sort().forEach((t) => {
      const g = groups[t];
      L.push(`## ${t}${g[0].author ? ` by ${g[0].author}` : ""}${g[0].genre ? ` [${g[0].genre}]` : ""}`);
      g.forEach((e) => {
        const bt = composeBookTalk(e).trim() || e.review || "(no booktalk written)";
        L.push(`  - ${c.nameFor(e.studentId)}${c.sectionFor(e.studentId) ? ` (${c.sectionFor(e.studentId)})` : ""} | rated ${e.rating} | finished ${e.dateFinished || ""}`);
        L.push(`    ${bt}`);
      });
      L.push("");
    });
    if (!hits.length) L.push("No finished books rated 9 or 10 in this scope.");
  } else if (report === "quotes") {
    head("QUOTE BANK (teacher)");
    const hits = c.vaultFiltered.filter((e) => e.quote);
    const groups = {};
    hits.forEach((e) => { (groups[e.title] ||= []).push(e); });
    Object.keys(groups).sort().forEach((t) => {
      L.push(`## ${t}${groups[t][0].author ? ` by ${groups[t][0].author}` : ""}`);
      sortBy(groups[t], (e) => e.date).forEach((e) => {
        L.push(`  "${e.quote}"`);
        L.push(`    ${e.page ? `p.${e.page} | ` : ""}${c.nameFor(e.studentId)} | ${e.date || ""}${e.idea ? ` | their thinking: ${trunc(e.idea, 200)}` : ""}`);
      });
      L.push("");
    });
    if (!hits.length) L.push("No saved quotes in this scope.");
  } else if (report === "portfolio") {
    const id = c.studentIds[0];
    const fin = c.logAll.filter((e) => e.studentId === id && e.status === "finished");
    const avg = fin.length ? (fin.reduce((a, b) => a + (Number(b.rating) || 0), 0) / fin.length).toFixed(1) : "-";
    const genres = {};
    c.logAll.filter((e) => e.studentId === id).forEach((e) => { if (e.genre) genres[e.genre] = (genres[e.genre] || 0) + 1; });
    const mine = c.vaultAll.filter((e) => e.studentId === id);
    L.push(`STUDENT PORTFOLIO: ${nm(id)}`, `Generated: ${todayStr()}`, "=".repeat(40), "");
    L.push(`Books: ${c.logAll.filter((e) => e.studentId === id).length} logged, ${fin.length} finished, average rating ${avg}`);
    L.push(`Genres: ${Object.entries(genres).sort((a, b) => b[1] - a[1]).map(([g, n]) => `${g} (${n})`).join(", ") || "-"}`);
    L.push(`Vault: ${mine.filter((e) => !e.kind || (e.kind !== "checkin" && e.kind !== "booktalk")).length} thinking entries, ${mine.filter((e) => e.kind === "checkin").length} check-ins, ${mine.filter((e) => e.kind === "booktalk").length} booktalks`, "");
    L.push(teacherExportText({
      dataset: "all", groupBy: "date", scopeLabel: "Whole year", nameFor: c.nameFor, sectionFor: c.sectionFor,
      log: c.logAll.filter((e) => e.studentId === id), vault: mine, status: c.statusAll.filter((e) => e.studentId === id),
      comments: c.comments, statusNotes: c.statusNotes,
    }));
  } else if (report === "strategy") {
    head("STRATEGY USAGE (check-ins)");
    const keys = STRATEGY_KEYS();
    const rows = strategyTable(c);
    const cols = ["Student", "Check-ins", ...keys, "Fuzzy", "Lost"];
    const widths = cols.map((h, i) => Math.max(h.length, i === 0 ? "Class total".length : 0, ...rows.map((r) => String(i === 0 ? r.name : i === 1 ? r.total : r[cols[i]]).length)));
    const fmt = (arr) => arr.map((v, i) => String(v).padEnd(widths[i])).join("  ");
    L.push(fmt(cols), fmt(widths.map((w) => "-".repeat(w))));
    rows.forEach((r) => L.push(fmt([r.name, r.total, ...keys.map((k) => r[k]), r.Fuzzy, r.Lost])));
    const totals = keys.map((k) => rows.reduce((a, r) => a + r[k], 0));
    L.push(fmt(widths.map((w) => "-".repeat(w))), fmt(["Class total", rows.reduce((a, r) => a + r.total, 0), ...totals, rows.reduce((a, r) => a + r.Fuzzy, 0), rows.reduce((a, r) => a + r.Lost, 0)]));
    L.push("", `Strategies nobody has used: ${keys.filter((k, i) => totals[i] === 0).join(", ") || "none"}`);
  } else if (report === "flint") {
    const id = c.studentIds[0];
    const nameOut = c.anonymize ? "Student" : c.nameFor(id);
    const cm = c.comments.map((x) => (c.anonymize ? { ...x, authorName: x.authorRole === "teacher" ? "Teacher" : "Student" } : x));
    const mine = c.vaultFiltered.filter((e) => e.studentId === id);
    if (c.instructions.trim()) L.push(c.instructions.trim(), "", "=".repeat(40), "");
    L.push(vaultToText(mine, cm, { studentName: nameOut, scopeLabel: c.scopeLabel }));
  }
  return L.join("\n");
}

function TeacherExportModal({ students, roster, readingLog, vaultEntries, vaultComments, statusEntries, statusNotes, initialSection = "", onDone, onClose }) {
  const [dataset, setDataset] = useState("vault"); // vault | log | status | all
  const [section, setSection] = useState(initialSection);
  const [picked, setPicked] = useState([]); // student ids; empty = everyone in the section
  const [book, setBook] = useState("");
  const [tag, setTag] = useState("");
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [groupBy, setGroupBy] = useState("student");
  const [note, setNote] = useState("");
  const [report, setReport] = useState(""); // "" = custom export, else a ready-made report key
  const [instructions, setInstructions] = useState("");
  const [anonymize, setAnonymize] = useState(true);

  const sectionByEmail = {};
  roster.forEach((r) => { if (r.email) sectionByEmail[r.email.toLowerCase()] = r.section || ""; });
  const sectionFor = (id) => sectionByEmail[(students.find((s) => s.id === id)?.email || "").toLowerCase()] || "";
  const nameFor = (id) => students.find((s) => s.id === id)?.name || "Unknown";
  const sections = [...new Set(roster.map((r) => r.section).filter(Boolean))].sort();

  const inSection = students.filter((s) => !section || sectionFor(s.id) === section)
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  const allowed = new Set((picked.length ? inSection.filter((s) => picked.includes(s.id)) : inSection).map((s) => s.id));
  const inRange = (d) => (!from || (d || "") >= from) && (!to || (d || "") <= to);

  const usesVault = dataset === "vault" || dataset === "all";
  const log = readingLog.filter((e) => allowed.has(e.studentId) && (!book || e.title === book) && inRange(e.dateFinished || e.dateStarted));
  const vault = vaultEntries.filter((e) => allowed.has(e.studentId) && (!book || e.title === book) && inRange(e.date)
    && (!tag || (e.tags || []).includes(tag))
    && (!type || (type === "Check-ins" ? e.kind === "checkin" : type === "Booktalks" ? e.kind === "booktalk" : !e.kind || (e.kind !== "checkin" && e.kind !== "booktalk"))));
  const status = statusEntries.filter((e) => allowed.has(e.studentId) && (!book || e.title === book) && inRange(e.date));

  // Reports ignore the book/date filters where it makes sense to see the whole picture.
  const logAll = readingLog.filter((e) => allowed.has(e.studentId));
  const vaultAll = vaultEntries.filter((e) => allowed.has(e.studentId));
  const statusAll = statusEntries.filter((e) => allowed.has(e.studentId));
  const vaultBase = vaultEntries.filter((e) => allowed.has(e.studentId) && (!book || e.title === book) && inRange(e.date));
  const rep_ = REPORTS.find((r) => r.key === report);
  const needsOne = rep_?.needs === "one";
  const oneOk = !needsOne || picked.length === 1;
  const studentIds = inSection.filter((s) => allowed.has(s.id)).map((s) => s.id);
  const titles = [...new Set([...readingLog, ...vaultEntries, ...statusEntries].map((e) => e.title).filter(Boolean))].sort();
  const tags = [...new Set(vaultEntries.flatMap((e) => e.tags || []).filter(Boolean))].sort();
  const counts = { vault: vault.length, log: log.length, status: status.length };
  const total = dataset === "all" ? counts.vault + counts.log + counts.status : counts[dataset];

  const scopeBits = [
    section ? `Section ${section}` : "All sections",
    picked.length ? `${picked.length} student${picked.length === 1 ? "" : "s"}` : "all students",
    book && `Book: ${book}`, usesVault && tag && `Tag: ${tag}`, usesVault && type && `Type: ${type}`,
    from && `From ${from}`, to && `To ${to}`,
  ].filter(Boolean);
  const scopeLabel = scopeBits.join("; ");
  const makeText = () => (report
    ? teacherReportText(report, {
      scopeLabel, nameFor, sectionFor, studentIds: needsOne ? picked.slice(0, 1) : studentIds,
      log, vault: vaultBase, vaultFiltered: vault, status, logAll, vaultAll, statusAll,
      comments: vaultComments, statusNotes, instructions, anonymize,
    })
    : teacherExportText({ dataset, groupBy, scopeLabel, nameFor, sectionFor, log, vault, status, comments: vaultComments, statusNotes }));
  const base = report ? `${report}_${(section || "all-sections").toLowerCase()}_${todayStr()}` : `${dataset === "all" ? "reading-data" : dataset === "log" ? "reading-log" : dataset === "status" ? "check-ins" : "vault"}_${(section || "all-sections").toLowerCase()}_${todayStr()}`;
  const reportReady = !report || (oneOk && (studentIds.length > 0 || needsOne));

  function downloadTxt() {
    downloadText(`${base}.txt`, makeText());
    onDone(`Downloaded ${base}.txt.`);
  }
  function downloadStrategyCsv() {
    const keys = STRATEGY_KEYS();
    const rows = strategyTable({ studentIds, vault: vaultBase, nameFor, sectionFor });
    downloadCsv(`strategy-usage_${(section || "all-sections").toLowerCase()}_${todayStr()}.csv`, [
      ["Student", "Section", "Check-ins", ...keys, "A little fuzzy", "Lost"],
      ...rows.map((r) => [r.name, r.section, r.total, ...keys.map((k) => r[k]), r.Fuzzy, r.Lost]),
    ]);
    onDone(`Downloaded strategy usage for ${rows.length} students.`);
  }
  function downloadCsvFiles() {
    const only = dataset === "all" ? ["log", "vault", "status"] : [dataset];
    exportReadingData({ students, roster, readingLog: log, vaultEntries: vault, vaultComments, statusEntries: status, statusNotes, only });
    onDone(`Downloaded ${only.length} CSV file${only.length === 1 ? "" : "s"} (${total} rows).`);
  }
  async function copyText() {
    try { await navigator.clipboard.writeText(makeText()); setNote("Copied. Paste it where you need it."); }
    catch { downloadTxt(); }
  }
  const togglePick = (id) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const chip = (active, label, onClick) => (
    <button type="button" className={`rl-btn small ${active ? "solid" : ""}`} onClick={onClick}>{label}</button>
  );

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" style={{ maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Export data</h3>

        <div className="rl-field">
          <label>Ready-made report</label>
          <select value={report} onChange={(e) => { setReport(e.target.value); setNote(""); }}>
            <option value="">None: custom export</option>
            {REPORTS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          {rep_ && <div className="rl-note" style={{ marginTop: 6, marginBottom: 0 }}>{rep_.desc}</div>}
        </div>

        {!report && (<div className="rl-field">
          <label>What to export</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {chip(dataset === "vault", "Vault entries", () => setDataset("vault"))}
            {chip(dataset === "log", "Reading log (books)", () => setDataset("log"))}
            {chip(dataset === "status", "Check-ins + conference notes", () => setDataset("status"))}
            {chip(dataset === "all", "Everything", () => setDataset("all"))}
          </div>
        </div>)}

        <div className="rl-field">
          <label>Class / section</label>
          <select value={section} onChange={(e) => { setSection(e.target.value); setPicked([]); }}>
            <option value="">All sections</option>
            {sections.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
          </select>
        </div>

        <div className="rl-field">
          <label>Students {picked.length ? `(${picked.length} chosen)` : "(none chosen = everyone above)"}</label>
          <div style={{ maxHeight: 140, overflowY: "auto", border: "1px solid var(--rule, #ddd)", borderRadius: 6, padding: 6 }}>
            {inSection.map((s) => (
              <label key={s.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, padding: "2px 0" }}>
                <input type="checkbox" checked={picked.includes(s.id)} onChange={() => togglePick(s.id)} /> {s.name || s.email}
              </label>
            ))}
          </div>
          {picked.length > 0 && <button type="button" className="rl-btn small" style={{ marginTop: 6 }} onClick={() => setPicked([])}>Clear students</button>}
        </div>

        <div className="rl-field">
          <label>Book</label>
          <select value={book} onChange={(e) => setBook(e.target.value)}>
            <option value="">All books</option>
            {titles.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>

        {needsOne && picked.length !== 1 && (
          <div className="rl-note" style={{ color: "var(--rust, #a33)" }}>This report needs exactly one student ticked above.</div>
        )}
        {report === "flint" && (
          <>
            <div className="rl-field">
              <label>Instructions to put at the top (optional)</label>
              <textarea rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. You are a booktalk planning partner. Use only the Vault below…" />
            </div>
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, marginBottom: 10 }}>
              <input type="checkbox" checked={anonymize} onChange={(e) => setAnonymize(e.target.checked)} /> Replace names with "Student" and "Teacher"
            </label>
          </>
        )}
        {(report === "" ? usesVault : report === "flint" || report === "quotes") && (
          <>
            <div className="rl-field">
              <label>Vault tag</label>
              <select value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">All tags</option>
                {tags.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="rl-field">
              <label>Vault entry type</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {["", "Thinking", "Check-ins", "Booktalks"].map((t) => chip(type === t, t || "All", () => setType(t)))}
              </div>
            </div>
          </>
        )}

        <div className="rl-field">
          <label>Dates (optional)</label>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <span>to</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        {!report && <div className="rl-field">
          <label>Group text file by</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {chip(groupBy === "student", "Student", () => setGroupBy("student"))}
            {chip(groupBy === "book", "Book", () => setGroupBy("book"))}
            {chip(groupBy === "date", "Date (one timeline)", () => setGroupBy("date"))}
          </div>
        </div>}

        <div className="rl-note" style={{ marginBottom: 10 }}>
          {report
            ? (reportReady ? `Report covers ${needsOne ? "1 student" : `${studentIds.length} student${studentIds.length === 1 ? "" : "s"}`}.` : "Choose students to continue.")
            : dataset === "all"
            ? `${counts.vault} Vault entries, ${counts.log} books, ${counts.status} check-ins will be included.`
            : `${total} item${total === 1 ? "" : "s"} will be included.`}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="rl-btn solid" disabled={report ? !reportReady : total === 0} onClick={downloadTxt}>Download .txt</button>
          {(!report || report === "strategy") && (
            <button className="rl-btn" disabled={report ? !reportReady : total === 0} onClick={report === "strategy" ? downloadStrategyCsv : downloadCsvFiles}>Download .csv</button>
          )}
          <button className="rl-btn" disabled={report ? !reportReady : total === 0} onClick={copyText}>Copy text</button>
        </div>
        {note && <div className="rl-note" style={{ marginTop: 10, marginBottom: 0 }}>{note}</div>}
      </div>
    </div>
  );
}

function StudentDetailModal({ student, section = "", entries, statusEntries, statusNotes = [], vaultEntries, comments, onAddComment, onEditComment, onDeleteComment, myUid, onClose }) {
  if (!student) return null;
  const vaultFileBase = () => `vault_${(student.name || "student").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}_${todayStr()}`;
  const downloadVaultTxt = () => downloadText(`${vaultFileBase()}.txt`, vaultToText(vaultEntries, comments, { studentName: student.name || "Student", scopeLabel: "All entries" }));
  const downloadVaultCsv = () => downloadCsv(`${vaultFileBase()}.csv`, [
    VAULT_CSV_HEADER,
    ...[...vaultEntries].sort((a, b) => ((a.date || "") < (b.date || "") ? -1 : 1))
      .map((e) => vaultCsvRow(e, student.name || "", section, commentThread(comments, e.id))),
  ]);
  const finished = entries.filter((e) => e.status === "finished");
  const reading = entries.filter((e) => e.status === "reading");
  const abandoned = entries.filter((e) => e.status === "abandoned");
  const avgRating = finished.length ? (finished.reduce((a, b) => a + b.rating, 0) / finished.length).toFixed(1) : "—";

  const genreCounts = {};
  entries.forEach((e) => { genreCounts[e.genre] = (genreCounts[e.genre] || 0) + 1; });
  const maxGenre = Math.max(1, ...Object.values(genreCounts));

  const reasonCounts = {};
  abandoned.forEach((e) => { if (e.reason) reasonCounts[e.reason] = (reasonCounts[e.reason] || 0) + 1; });

  // Pace: group this student's status check-ins by book, compute pages/day
  // between their first and last check-in for each currently-reading book.
  const byBook = {};
  statusEntries.forEach((e) => {
    byBook[e.logEntryId] = byBook[e.logEntryId] || [];
    byBook[e.logEntryId].push(e);
  });
  const paceRows = Object.entries(byBook).map(([logEntryId, arr]) => {
    const sorted = sortStatusAsc(arr);
    const first = sorted[0], last = sorted[sorted.length - 1];
    if (sorted.length < 2) return null;
    const days = Math.max(1, daysSince(first.date) - daysSince(last.date));
    const pages = last.page - first.page;
    return { title: last.title, pages, days, rate: (pages / days).toFixed(1) };
  }).filter(Boolean);

  const sortedEntries = [...entries].sort((a, b) => (a.dateStarted < b.dateStarted ? 1 : -1));

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>{student.name}</h3>

        <div className="rl-stat-grid">
          <div className="rl-stat"><div className="num">{entries.length}</div><div className="label">Total Books</div></div>
          <div className="rl-stat"><div className="num">{finished.length}</div><div className="label">Finished</div></div>
          <div className="rl-stat"><div className="num">{reading.length}</div><div className="label">Reading Now</div></div>
          <div className="rl-stat"><div className="num">{abandoned.length}</div><div className="label">Abandoned</div></div>
          <div className="rl-stat"><div className="num">{avgRating}</div><div className="label">Avg. Rating</div></div>
        </div>

        {paceRows.length > 0 && (
          <>
            <div className="rl-section-title" style={{ marginTop: 4 }}>Reading Pace</div>
            {paceRows.map((p, i) => (
              <div className="rl-checkout-row" key={i}>
                <span>{p.title}</span>
                <span className="days" style={{ color: "var(--green-deep)" }}>{p.pages} pages / {p.days} days (~{p.rate}/day)</span>
              </div>
            ))}
          </>
        )}

        {statusEntries.length > 0 && (
          <>
            <div className="rl-section-title">Recent Check-Ins</div>
            {sortStatusDesc(statusEntries).slice(0, 8).reverse().map((e) => (
              <div key={e.id}>
                <div className="rl-checkout-row">
                  <span>{e.title} — page {e.page}{e.mood ? ` — ${e.mood}` : ""}</span>
                  <span className="days" style={{ color: "var(--ink-soft)" }}>{e.date}</span>
                </div>
                {notesForStatus(e, statusNotes).map((t, i) => (
                  <div key={i} className="rl-note" style={{ margin: "2px 0 8px" }}>{t}</div>
                ))}
              </div>
            ))}
          </>
        )}

        {vaultEntries && vaultEntries.length > 0 && (
          <>
            <div className="rl-section-title">
              Thought Vault <span className="rl-count">{vaultEntries.length}</span>
              <button className="rl-btn small" style={{ marginLeft: 12 }} onClick={downloadVaultTxt}>Download .txt</button>
              <button className="rl-btn small" style={{ marginLeft: 6 }} onClick={downloadVaultCsv}>Download .csv</button>
            </div>
            <VaultEntryList entries={vaultEntries} maxHeight={520} comments={comments} onAddComment={onAddComment} onEditComment={onEditComment} onDeleteComment={onDeleteComment} myUid={myUid} replyLabel="Comment for this student" />
          </>
        )}

        {Object.keys(genreCounts).length > 0 && (
          <>
            <div className="rl-section-title">Genres</div>
            {Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).map(([genre, count]) => (
              <div className="rl-bar-row" key={genre}>
                <div className="rl-bar-label">{genre}</div>
                <div className="rl-bar-track"><div className="rl-bar-fill" style={{ width: `${(count / maxGenre) * 100}%` }} /></div>
                <div className="rl-bar-val">{count}</div>
              </div>
            ))}
          </>
        )}

        {Object.keys(reasonCounts).length > 0 && (
          <>
            <div className="rl-section-title">Abandon Reasons</div>
            {Object.entries(reasonCounts).map(([reason, count]) => (
              <div className="rl-checkout-row" key={reason}>
                <span>{reason}</span>
                <span className="days">{count}</span>
              </div>
            ))}
          </>
        )}

        <div className="rl-section-title">All Books</div>
        <div style={{ maxHeight: 220, overflowY: "auto" }}>
          {sortedEntries.map((e) => (
            <div className="rl-checkout-row" key={e.id}>
              <span>{e.title} <span style={{ color: "var(--ink-soft)" }}>({e.status}{e.status === "finished" ? `, ${e.rating}/10` : ""})</span></span>
              <span className="days" style={{ color: "var(--ink-soft)" }}>{e.dateStarted}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// A check-in's private note(s): the new teacher-only notes, plus any note that
// was saved on the status doc itself before notes moved to their own collection.
function notesForStatus(e, statusNotes) {
  return [e.note, ...(statusNotes || []).filter((n) => n.statusId === e.id).map((n) => n.text)].filter(Boolean);
}

function ReadingStatusPanel({ uid, myName, isTeacher, students, readingLog, statusEntries, statusNotes = [], onAdd }) {
  const [targetStudentId, setTargetStudentId] = useState(isTeacher ? "" : uid);
  const [logEntryId, setLogEntryId] = useState("");
  const [page, setPage] = useState("");
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const effectiveStudentId = isTeacher ? targetStudentId : uid;
  const candidateBooks = readingLog.filter((e) => e.studentId === effectiveStudentId && e.status === "reading");

  async function handleSubmit() {
    if (!effectiveStudentId || !logEntryId || !page) return;
    const entry = candidateBooks.find((e) => e.id === logEntryId);
    if (!entry) return;
    setSaving(true);
    try {
      await onAdd({ studentId: effectiveStudentId, logEntryId, title: entry.title, page: parseInt(page, 10), date, note, enteredByName: myName });
      setPage("");
      setNote("");
    } finally {
      setSaving(false);
    }
  }

  // Group all check-ins by which book they're tracking, sorted oldest-first,
  // so pace (pages/day) can be computed between consecutive entries.
  const byLogEntry = {};
  statusEntries.forEach((e) => {
    byLogEntry[e.logEntryId] = byLogEntry[e.logEntryId] || [];
    byLogEntry[e.logEntryId].push(e);
  });
  Object.keys(byLogEntry).forEach((k) => { byLogEntry[k] = sortStatusAsc(byLogEntry[k]); });

  const myPace = !isTeacher
    ? candidateBooks.map((book) => {
        const entries = byLogEntry[book.id] || [];
        if (entries.length < 2) return null;
        const first = entries[0], last = entries[entries.length - 1];
        const days = Math.max(1, daysSince(first.date) - daysSince(last.date));
        const pages = last.page - first.page;
        return { title: book.title, pages, days, rate: (pages / days).toFixed(1) };
      }).filter(Boolean)
    : [];

  // Class-wide momentum (teacher only): total pages logged in the last 7
  // days, and which students haven't checked in for a week or more.
  let weeklyPages = 0;
  Object.values(byLogEntry).forEach((arr) => {
    for (let i = 1; i < arr.length; i++) {
      const delta = arr[i].page - arr[i - 1].page;
      if (delta > 0 && daysSince(arr[i].date) <= 7) weeklyPages += delta;
    }
  });
  const lastUpdatePerStudent = {};
  statusEntries.forEach((e) => {
    if (!lastUpdatePerStudent[e.studentId] || e.date > lastUpdatePerStudent[e.studentId]) {
      lastUpdatePerStudent[e.studentId] = e.date;
    }
  });
  const noRecentUpdate = isTeacher
    ? students.filter((s) => !lastUpdatePerStudent[s.id] || daysSince(lastUpdatePerStudent[s.id]) > 7)
    : [];

  const recent = sortStatusDesc(statusEntries)
    .slice(0, 15)
    .reverse()
    .map((e) => ({ ...e, studentName: students.find((s) => s.id === e.studentId)?.name || "Unknown" }));

  return (
    <>
      <div className="rl-section-title">Log a Status Update</div>
      <div className="rl-card" style={{ marginBottom: 22 }}>
        {isTeacher && (
          <div className="rl-field">
            <label>For which student?</label>
            <select value={targetStudentId} onChange={(e) => { setTargetStudentId(e.target.value); setLogEntryId(""); }}>
              <option value="">Choose a student...</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div className="rl-field">
          <label>Which book?</label>
          <select value={logEntryId} onChange={(e) => setLogEntryId(e.target.value)} disabled={!effectiveStudentId}>
            <option value="">{effectiveStudentId ? "Choose a book..." : "Pick a student first"}</option>
            {candidateBooks.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
          {effectiveStudentId && candidateBooks.length === 0 && (
            <div className="rl-isbn-status">No books currently in progress for this student.</div>
          )}
        </div>
        <div className="rl-field"><label>Page</label><input type="number" min="0" value={page} onChange={(e) => setPage(e.target.value)} placeholder="e.g. 142" /></div>
        <div className="rl-field"><label>Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="rl-field"><label>Conference note (optional) — private, students never see this</label><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you talked about, what to follow up on, anything worth flagging." /></div>
        <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={saving || !logEntryId || !page} onClick={handleSubmit}>
          {saving ? "Saving..." : "Log Status Update"}
        </button>
      </div>

      {!isTeacher && myPace.length > 0 && (
        <>
          <div className="rl-section-title">Your Pace</div>
          {myPace.map((p, i) => (
            <div className="rl-checkout-row" key={i}>
              <span>{p.title}</span>
              <span className="days" style={{ color: "var(--green-deep)" }}>{p.pages} pages / {p.days} days (~{p.rate}/day)</span>
            </div>
          ))}
        </>
      )}

      {isTeacher && (
        <>
          <div className="rl-section-title">Class Momentum</div>
          <div className="rl-stat-grid">
            <div className="rl-stat"><div className="num">{weeklyPages}</div><div className="label">Pages This Week</div></div>
            <div className="rl-stat"><div className="num">{noRecentUpdate.length}</div><div className="label">No Update in 7+ Days</div></div>
          </div>
          {noRecentUpdate.length > 0 && (
            <div className="rl-card" style={{ marginBottom: 20 }}>
              {noRecentUpdate.map((s) => (
                <div className="rl-checkout-row" key={s.id}>
                  <span>{s.name}</span>
                  <span className="days">{lastUpdatePerStudent[s.id] ? `${daysSince(lastUpdatePerStudent[s.id])} days ago` : "no check-ins yet"}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="rl-section-title">Recent Check-Ins</div>
      {recent.length === 0 ? (
        <div className="rl-empty">No status updates logged yet.</div>
      ) : (
        <div className="rl-card">
          {recent.map((e) => (
            <div key={e.id}>
              <div className="rl-checkout-row">
                <span><span className="who">{e.studentName}</span> — {e.title}: page {e.page}</span>
                <span className="days" style={{ color: "var(--ink-soft)" }}>{e.date}</span>
              </div>
              {isTeacher && notesForStatus(e, statusNotes).map((t, i) => (
                <div key={i} className="rl-note" style={{ margin: "2px 0 8px" }}>{t}</div>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function WishlistForm({ onSubmit }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  return (
    <div className="rl-card" style={{ marginTop: 4 }}>
      <div className="rl-field"><label>Book Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A book you wish we had..." /></div>
      <div className="rl-field"><label>Author (if known)</label><input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author name" /></div>
      <button className="rl-btn solid" disabled={!title.trim()} onClick={() => { onSubmit(title.trim(), author.trim()); setTitle(""); setAuthor(""); }}>
        Request This Book
      </button>
    </div>
  );
}

function EditEntryModal({ book, onClose, onSave }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [genre, setGenre] = useState(book.genre);
  const [dateStarted, setDateStarted] = useState(book.dateStarted);
  const [dateFinished, setDateFinished] = useState(book.dateFinished || "");
  const [dateAbandoned, setDateAbandoned] = useState(book.dateAbandoned || "");
  const [rating, setRating] = useState(book.rating || 0);
  const [hook, setHook] = useState(book.hook || "");
  const [setup, setSetup] = useState(book.setup || "");
  const [stakes, setStakes] = useState(book.stakes || "");
  const [pitch, setPitch] = useState(book.pitch || "");
  const legacyReview = !book.hook && !book.setup && !book.stakes && !book.pitch ? (book.review || "") : "";
  const isKnownReason = ABANDON_REASONS.includes(book.reason);
  const [reason, setReason] = useState(isKnownReason ? book.reason : ABANDON_OTHER);
  const [customReason, setCustomReason] = useState(isKnownReason ? "" : (book.reason || ""));
  const isOther = reason === ABANDON_OTHER;
  const [reflectionToAuthor, setReflectionToAuthor] = useState(book.reflectionToAuthor || "");
  const [reflectionNextTime, setReflectionNextTime] = useState(book.reflectionNextTime || "");
  const [pagesReadAtAbandon, setPagesReadAtAbandon] = useState(book.pagesReadAtAbandon ?? "");
  const [totalPages, setTotalPages] = useState(book.totalPages ?? "");

  function handleSave() {
    const updates = { title, author, genre, dateStarted, totalPages: totalPages === "" ? null : parseInt(totalPages, 10) };
    if (book.status === "finished") {
      updates.dateFinished = dateFinished;
      updates.rating = rating;
      updates.hook = hook;
      updates.setup = setup;
      updates.stakes = stakes;
      updates.pitch = pitch;
    }
    if (book.status === "abandoned") {
      updates.dateAbandoned = dateAbandoned;
      updates.reason = isOther ? customReason.trim() : reason;
      updates.reflectionToAuthor = reflectionToAuthor;
      updates.reflectionNextTime = reflectionNextTime;
      updates.pagesReadAtAbandon = pagesReadAtAbandon === "" ? null : parseInt(pagesReadAtAbandon, 10);
    }
    onSave(updates);
  }

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Edit Entry</h3>
        <div className="rl-field"><label>Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="rl-field"><label>Author</label><input value={author} onChange={(e) => setAuthor(e.target.value)} /></div>
        <div className="rl-field"><label>Genre</label>
          <select value={genre} onChange={(e) => setGenre(e.target.value)}>
            {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div className="rl-field"><label>Date Started</label><input type="date" value={dateStarted} onChange={(e) => setDateStarted(e.target.value)} /></div>
        <div className="rl-field"><label>Total Pages</label><input type="number" min="1" value={totalPages} onChange={(e) => setTotalPages(e.target.value)} placeholder="e.g. 320" /></div>
        {book.status === "finished" && (
          <>
            <div className="rl-field"><label>Date Finished</label><input type="date" value={dateFinished} onChange={(e) => setDateFinished(e.target.value)} /></div>
            <div className="rl-field">
              <label>Rating (1–10)</label>
              <div className="rl-rating-row">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" className={`rl-rate-pip ${rating >= n ? "on" : ""}`} onClick={() => setRating(n)}>{n}</button>
                ))}
              </div>
            </div>
            {legacyReview && (
              <div className="rl-note" style={{ marginBottom: 10 }}>This was saved before the booktalk format — old review: &ldquo;{legacyReview}&rdquo; Fill in the fields below to replace it.</div>
            )}
            <div className="rl-field"><label>The Hook</label><textarea value={hook} onChange={(e) => setHook(e.target.value)} /></div>
            <div className="rl-field"><label>The Setup</label><textarea value={setup} onChange={(e) => setSetup(e.target.value)} /></div>
            <div className="rl-field"><label>The Stakes</label><textarea value={stakes} onChange={(e) => setStakes(e.target.value)} /></div>
            <div className="rl-field"><label>The Pitch</label><textarea value={pitch} onChange={(e) => setPitch(e.target.value)} /></div>
          </>
        )}
        {book.status === "abandoned" && (
          <>
            <div className="rl-field"><label>Date Abandoned</label><input type="date" value={dateAbandoned} onChange={(e) => setDateAbandoned(e.target.value)} /></div>
            <div className="rl-field"><label>Reason</label>
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {ABANDON_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            {isOther && (
              <div className="rl-field"><label>In your own words</label><textarea value={customReason} onChange={(e) => setCustomReason(e.target.value)} /></div>
            )}
            <div className="rl-field"><label>Pages Read</label><input type="number" min="0" value={pagesReadAtAbandon} onChange={(e) => setPagesReadAtAbandon(e.target.value)} /></div>
            <div className="rl-field"><label>To the author</label><textarea value={reflectionToAuthor} onChange={(e) => setReflectionToAuthor(e.target.value)} /></div>
            <div className="rl-field"><label>Next time</label><textarea value={reflectionNextTime} onChange={(e) => setReflectionNextTime(e.target.value)} /></div>
          </>
        )}
        <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={!title || !author} onClick={handleSave}>
          Save Changes
        </button>
      </div>
    </div>
  );
}

// Searches only the classroom's own shelf (already-loaded data, no API call) —
// used for students starting a new book, so lookup can't wander off to any
// book in the world, only what's actually in the room.
function LibraryOnlyAutocomplete({ value, onChange, onPick, library }) {
  const [open, setOpen] = useState(false);

  const matches = value.trim().length >= 2
    ? library.filter((b) =>
        b.title.toLowerCase().includes(value.trim().toLowerCase()) ||
        b.author.toLowerCase().includes(value.trim().toLowerCase())
      ).slice(0, 6)
    : [];

  function pick(book) {
    onPick(book);
    setOpen(false);
  }

  return (
    <div className="rl-field rl-autocomplete-wrap">
      <label>Title</label>
      <input
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search the classroom shelf..."
        autoComplete="off"
      />
      {open && matches.length > 0 && (
        <div className="rl-autocomplete-list">
          {matches.map((b) => (
            <div key={b.id} className="rl-autocomplete-item" onMouseDown={() => pick(b)}>
              {b.cover ? <img src={b.cover} alt="" /> : null}
              <span><strong>{b.title}</strong><span className="a"> — {b.author}</span></span>
            </div>
          ))}
        </div>
      )}
      {open && value.trim().length >= 2 && matches.length === 0 && (
        <div className="rl-autocomplete-list"><div className="rl-autocomplete-item" style={{ cursor: "default", color: "var(--ink-soft)" }}>Not on the shelf — you can still type the title in manually below if you're reading it from elsewhere.</div></div>
      )}
    </div>
  );
}

function TitleAutocomplete({ value, onChange, onPick }) {
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef(null);

  function handleChange(e) {
    const val = e.target.value;
    onChange(val);
    clearTimeout(debounceRef.current);
    if (val.trim().length < 3) {
      setResults([]);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await searchByTitle(val);
        setResults(r);
        setOpen(r.length > 0);
      } catch {
        setResults([]);
        setOpen(false);
      } finally {
        setSearching(false);
      }
    }, 350);
  }

  function pick(r) {
    onPick(r);
    setOpen(false);
  }

  return (
    <div className="rl-field rl-autocomplete-wrap">
      <label>Title</label>
      <input
        value={value}
        onChange={handleChange}
        onFocus={() => results.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Start typing a title..."
        autoComplete="off"
      />
      {searching && <div className="rl-isbn-status">Searching...</div>}
      {open && (
        <div className="rl-autocomplete-list">
          {results.map((r, i) => (
            <div key={i} className="rl-autocomplete-item" onMouseDown={() => pick(r)}>
              {r.cover ? <img src={r.cover} alt="" /> : null}
              <span><strong>{r.title}</strong>{r.author ? <span className="a"> — {r.author}</span> : null}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function IsbnLookupField({ onFound }) {
  const [isbn, setIsbn] = useState("");
  const [status, setStatus] = useState("");

  async function handleLookup() {
    if (!isbn.trim()) return;
    setStatus("Looking up...");
    try {
      const result = await lookupISBN(isbn.trim());
      if (result) {
        setStatus(`Found: ${result.title}`);
        onFound({ ...result, genre: guessGenre(result.subjects || []) });
      } else {
        setStatus("No match found — enter details manually below.");
      }
    } catch {
      setStatus("Couldn't reach the lookup service — enter details manually below.");
    }
  }

  return (
    <div className="rl-field">
      <label>ISBN (optional — auto-fills title, author, cover)</label>
      <div className="rl-isbn-row">
        <input value={isbn} onChange={(e) => setIsbn(e.target.value)} placeholder="e.g. 9780062498533" />
        <button type="button" className="rl-btn" onClick={handleLookup}><Search size={12} /> Look Up</button>
      </div>
      {status && <div className="rl-isbn-status">{status}</div>}
    </div>
  );
}

function AddBookModal({ onClose, onSave, library }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [genre, setGenre] = useState(GENRES[0]);
  const [dateStarted, setDateStarted] = useState(todayStr());
  const [totalPages, setTotalPages] = useState("");
  const [isbn, setIsbn] = useState(null);
  const [cover, setCover] = useState(null);
  const [whyThisBook, setWhyThisBook] = useState("");
  const [interviewTechniques, setInterviewTechniques] = useState([]);
  const [priorKnowledge, setPriorKnowledge] = useState("");
  const [fromHome, setFromHome] = useState(false);

  function handlePick(book) {
    setFromHome(false); // picked off the classroom shelf, so it isn't from home
    setTitle(book.title);
    setAuthor(book.author);
    setGenre(book.genre);
    setIsbn(book.isbn);
    setCover(book.cover);
    if (book.totalPages) setTotalPages(String(book.totalPages));
  }

  function toggleTechnique(t) {
    setInterviewTechniques((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Start a New Book</h3>
        <LibraryOnlyAutocomplete value={title} onChange={setTitle} onPick={handlePick} library={library} />
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontFamily: "Georgia, serif", margin: "-4px 0 12px" }}>
          <input type="checkbox" checked={fromHome} onChange={(e) => setFromHome(e.target.checked)} />
          This book is from home (it's not a classroom library book)
        </label>
        <div className="rl-field"><label>Author</label><input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author name" /></div>
        <div className="rl-field"><label>Genre</label>
          <select value={genre} onChange={(e) => setGenre(e.target.value)}>
            {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div className="rl-field"><label>Date Started</label><input type="date" value={dateStarted} onChange={(e) => setDateStarted(e.target.value)} /></div>
        <div className="rl-field"><label>Total Pages (optional — powers your progress bar)</label><input type="number" min="1" value={totalPages} onChange={(e) => setTotalPages(e.target.value)} placeholder="e.g. 320" /></div>

        <div className="rl-field"><label>Why this book, now?</label><textarea value={whyThisBook} onChange={(e) => setWhyThisBook(e.target.value)} placeholder="What made you pick this one, today?" /></div>
        <div className="rl-field">
          <label>How did you interview it? (check any that apply)</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px" }}>
            {INTERVIEW_TECHNIQUES.map((t) => (
              <label key={t} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, fontFamily: "Georgia, serif" }}>
                <input type="checkbox" checked={interviewTechniques.includes(t)} onChange={() => toggleTechnique(t)} /> {t}
              </label>
            ))}
          </div>
        </div>
        <div className="rl-field"><label>What do you already know or are familiar with about the story?</label><textarea value={priorKnowledge} onChange={(e) => setPriorKnowledge(e.target.value)} placeholder="Anything you already know — from a movie, a friend, the series, class..." /></div>

        <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={!title || !author} onClick={() => onSave({ title, author, genre, dateStarted, isbn, cover, whyThisBook, interviewTechniques, priorKnowledge, fromHome, totalPages: totalPages ? parseInt(totalPages, 10) : null })}>
          Add to My Log <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

function EditLibraryBookModal({ book, onClose, onSave, onAddCopies, onRemoveCopy, onDelete }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [genre, setGenre] = useState(book.genre);
  const [location, setLocation] = useState(book.location || "");
  const [totalPages, setTotalPages] = useState(book.totalPages ?? "");
  const [addN, setAddN] = useState(1);
  const [saving, setSaving] = useState(false);

  const checkedOutCount = book.copies.filter((c) => c.status === "checked_out").length;

  async function handleSave() {
    setSaving(true);
    try {
      await onSave(book.id, {
        title, author, genre, location: location || null,
        totalPages: totalPages === "" ? null : parseInt(totalPages, 10),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteClick() {
    const warning = checkedOutCount > 0
      ? `${checkedOutCount} ${checkedOutCount === 1 ? "copy is" : "copies are"} currently checked out. Delete "${book.title}" anyway? This can't be undone.`
      : `Delete "${book.title}" and all its copies? This can't be undone.`;
    if (!window.confirm(warning)) return;
    await onDelete(book.id, book.copies.map((c) => c.id));
  }

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Edit Shelf Title</h3>
        <div className="rl-field"><label>Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="rl-field"><label>Author</label><input value={author} onChange={(e) => setAuthor(e.target.value)} /></div>
        <div className="rl-field"><label>Genre</label>
          <select value={genre} onChange={(e) => setGenre(e.target.value)}>
            {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div className="rl-field"><label>Location</label><input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Bin 3, Nonfiction shelf" /></div>
        <div className="rl-field"><label>Total Pages</label><input type="number" min="1" value={totalPages} onChange={(e) => setTotalPages(e.target.value)} /></div>
        <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={saving || !title || !author} onClick={handleSave}>
          {saving ? "Saving..." : "Save Changes"}
        </button>

        <div className="rl-section-title" style={{ marginTop: 20 }}>Copies <span className="rl-count">{book.copies.length}</span></div>
        {book.copies.map((c) => (
          <div className="rl-checkout-row" key={c.id}>
            <span>{c.status === "checked_out" ? "Checked out" : "Available"}</span>
            {c.status === "available" ? (
              <button className="rl-icon-btn danger" title="Remove this copy" onClick={() => onRemoveCopy(c.id)}><Trash2 size={12} /></button>
            ) : (
              <span className="days" style={{ color: "var(--ink-soft)" }}>can't remove — checked out</span>
            )}
          </div>
        ))}
        <div className="rl-btnrow" style={{ marginTop: 10 }}>
          <input type="number" min="1" max="20" value={addN} onChange={(e) => setAddN(Math.max(1, parseInt(e.target.value) || 1))} style={{ width: 60, padding: "6px 9px", border: "1px solid var(--line)", borderRadius: 2 }} />
          <button className="rl-btn" onClick={() => onAddCopies(book.id, addN)}>Add {addN} Cop{addN === 1 ? "y" : "ies"}</button>
        </div>

        <div className="rl-section-title" style={{ marginTop: 20 }}>Danger Zone</div>
        <button className="rl-btn" style={{ width: "100%", justifyContent: "center", borderColor: "var(--rust)", color: "var(--rust)" }} onClick={handleDeleteClick}>
          <Trash2 size={13} /> Delete This Title
        </button>
      </div>
    </div>
  );
}

function AddLibraryBookModal({ onClose, onSave, onBatchAddOne }) {
  const [mode, setMode] = useState("single"); // "single" | "batch"
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [genre, setGenre] = useState(GENRES[0]);
  const [isbn, setIsbn] = useState(null);
  const [cover, setCover] = useState(null);
  const [copies, setCopies] = useState(1);
  const [totalPages, setTotalPages] = useState("");
  const [location, setLocation] = useState("");

  function handleFound(result) {
    setTitle(result.title);
    setAuthor(result.author);
    setGenre(result.genre);
    setIsbn(result.isbn);
    setCover(result.cover);
    if (result.pages) setTotalPages(String(result.pages));
  }

  function handlePick(result) {
    setTitle(result.title);
    setAuthor(result.author);
    setGenre(guessGenre(result.subjects || []));
    setIsbn(result.isbn);
    setCover(result.cover);
  }

  return (
    <div className="rl-overlay" onClick={onClose}>
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Add Title{mode === "batch" ? "s" : ""} to Shelf</h3>
        <div className="rl-btnrow" style={{ marginTop: -4, marginBottom: 14 }}>
          <button className={`rl-btn small ${mode === "single" ? "solid" : ""}`} onClick={() => setMode("single")}>One at a Time</button>
          <button className={`rl-btn small ${mode === "batch" ? "solid" : ""}`} onClick={() => setMode("batch")}>Batch Add</button>
        </div>

        {mode === "single" ? (
          <>
            <TitleAutocomplete value={title} onChange={setTitle} onPick={handlePick} />
            <div className="rl-note" style={{ marginTop: -6, marginBottom: 12 }}>Or look it up by ISBN instead:</div>
            <IsbnLookupField onFound={handleFound} />
            <div className="rl-field"><label>Author</label><input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author name" /></div>
            <div className="rl-field"><label>Genre</label>
              <select value={genre} onChange={(e) => setGenre(e.target.value)}>
                {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div className="rl-field"><label>Number of Copies</label><input type="number" min="1" max="20" value={copies} onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value) || 1))} /></div>
            <div className="rl-field"><label>Location (optional)</label><input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Bin 3, Nonfiction shelf, Room 204 cart" /></div>
            <div className="rl-field">
              <label>Total Pages</label>
              <input type="number" min="1" value={totalPages} onChange={(e) => setTotalPages(e.target.value)} placeholder="e.g. 320" />
              <div className="rl-isbn-status">Auto-filled by ISBN lookup when available — not every book has this data, so check it or fill it in.</div>
            </div>
            <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={!title || !author} onClick={() => onSave({ title, author, genre, isbn, cover, copies, totalPages: totalPages ? parseInt(totalPages, 10) : null, location: location || null })}>
              Add to Shelf <ChevronRight size={14} />
            </button>
          </>
        ) : (
          <BatchAddPanel onAddOne={onBatchAddOne} onDone={onClose} />
        )}
      </div>
    </div>
  );
}

function BatchAddPanel({ onAddOne, onDone }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState([]);
  const [running, setRunning] = useState(false);

  function parseLines() {
    return text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(",").map((s) => s.trim());
        const isbn = parts[0];
        const copies = Math.max(1, parseInt(parts[1], 10) || 1);
        const location = parts[2] || null;
        return { isbn, copies, location };
      });
  }

  async function runBatch() {
    const parsed = parseLines();
    setRows(parsed.map((p) => ({ ...p, status: "pending", message: "" })));
    setRunning(true);
    for (let i = 0; i < parsed.length; i++) {
      const { isbn, copies, location } = parsed[i];
      try {
        const result = await lookupISBN(isbn);
        if (!result) {
          setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: "error", message: "ISBN not found" } : r)));
          continue;
        }
        await onAddOne({
          title: result.title, author: result.author,
          genre: guessGenre(result.subjects || []),
          isbn: result.isbn, cover: result.cover, copies,
          totalPages: result.pages || null, location,
        });
        setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: "ok", message: result.title } : r)));
      } catch {
        setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: "error", message: "Lookup failed" } : r)));
      }
    }
    setRunning(false);
  }

  const doneCount = rows.filter((r) => r.status !== "pending").length;

  return (
    <div>
      <div className="rl-field">
        <label>Paste ISBNs, one per line</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"9780062498533\n9780786838653, 3\n9781442472426, 2, Bin 3"}
          style={{ minHeight: 130, fontFamily: "'Courier New', monospace", fontSize: 12.5 }}
        />
        <div className="rl-isbn-status">Add ", 3" after an ISBN for 3 copies (defaults to 1), and an optional third value for a shelf location — e.g. "..., 2, Bin 3".</div>
      </div>
      <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center" }} disabled={running || !text.trim()} onClick={runBatch}>
        {running ? `Adding... (${doneCount}/${rows.length})` : "Add All to Shelf"}
      </button>
      {rows.length > 0 && (
        <div style={{ marginTop: 12, maxHeight: 220, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 3 }}>
          {rows.map((r, i) => (
            <div className="rl-checkout-row" key={i}>
              <span>{r.status === "ok" ? r.message : r.isbn}</span>
              <span style={{ fontFamily: "'Courier New', monospace", fontSize: 11, color: r.status === "error" ? "var(--rust)" : r.status === "ok" ? "var(--green)" : "var(--ink-soft)" }}>
                {r.status === "pending" ? "…" : r.status === "ok" ? "✓ added" : `✗ ${r.message}`}
              </span>
            </div>
          ))}
        </div>
      )}
      {!running && rows.length > 0 && doneCount === rows.length && (
        <button className="rl-btn" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={onDone}>
          Done — Close
        </button>
      )}
    </div>
  );
}

function CloseBookModal({ mode, book, statusEntries, onClose, onSave }) {
  const isFinish = mode === "finish";
  const draftKey = `rl-close-${mode}-draft-${book?.id}`;
  const draft = readDraft(draftKey);
  const restored = isFinish
    ? !!(draft.rating || draft.hook || draft.setup || draft.stakes || draft.pitch)
    : !!(draft.step || draft.reflectionToAuthor || draft.reflectionNextTime || (draft.checkedTried || []).length);

  // ---- Finish (booktalk) state ----
  const [date, setDate] = useState(draft.date || todayStr());
  const [rating, setRating] = useState(draft.rating || 0);
  const [hook, setHook] = useState(draft.hook || "");
  const [setup, setSetup] = useState(draft.setup || "");
  const [stakes, setStakes] = useState(draft.stakes || "");
  const [pitch, setPitch] = useState(draft.pitch || "");
  const combinedTalk = [hook, setup, stakes, pitch].filter(Boolean).join(" ");
  const sentenceCount = countSentences(combinedTalk);
  const talkSpoiler = spoilerCheck(combinedTalk);
  const canFinish = rating > 0;

  // ---- Abandon (3-step) state ----
  const [step, setStep] = useState(draft.step || 0); // 0 = nudge, 1 = reason, 2 = reflection
  const mostRecentStatus = sortStatusDesc(statusEntries || [])[0];
  const [checkedTried, setCheckedTried] = useState(draft.checkedTried || []);
  const [pagesRead, setPagesRead] = useState(draft.pagesRead ?? (mostRecentStatus ? String(mostRecentStatus.page) : ""));
  const [reason, setReason] = useState(draft.reason || ABANDON_REASONS[0]);
  const [customReason, setCustomReason] = useState(draft.customReason || "");
  const isOther = reason === ABANDON_OTHER;
  const [reflectionToAuthor, setReflectionToAuthor] = useState(draft.reflectionToAuthor || "");
  const [reflectionNextTime, setReflectionNextTime] = useState(draft.reflectionNextTime || "");
  useEffect(() => {
    writeDraft(draftKey, isFinish
      ? { date, rating, hook, setup, stakes, pitch }
      : { date, step, checkedTried, pagesRead, reason, customReason, reflectionToAuthor, reflectionNextTime });
  }, [draftKey, isFinish, date, rating, hook, setup, stakes, pitch, step, checkedTried, pagesRead, reason, customReason, reflectionToAuthor, reflectionNextTime]);
  const canAbandon = (!isOther || customReason.trim().length > 0)
    && reflectionToAuthor.trim().length > 0 && reflectionNextTime.trim().length > 0;

  function toggleTried(item) {
    setCheckedTried((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  }

  // The draft is cleared only once the save succeeds, so a failed save keeps the work.
  function handleFinishSave() {
    Promise.resolve(onSave({ date, rating, hook, setup, stakes, pitch })).then(() => clearDraft(draftKey), () => {});
  }

  function handleAbandonSave() {
    Promise.resolve(onSave({
      date, reason: isOther ? customReason.trim() : reason,
      pagesRead: pagesRead ? parseInt(pagesRead, 10) : null,
      reflectionToAuthor: reflectionToAuthor.trim(),
      reflectionNextTime: reflectionNextTime.trim(),
    })).then(() => clearDraft(draftKey), () => {});
  }

  if (isFinish) {
    return (
      <div className="rl-overlay">
        <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
          <button className="rl-close" onClick={onClose}><X size={18} /></button>
          <h3>Finish This Book — Give It a Booktalk</h3>
          {restored && <div className="rl-note" style={{ marginBottom: 10 }}>Your unfinished booktalk was saved. Pick up where you left off.</div>}
          <div className="rl-note" style={{ marginBottom: 12 }}>Your booktalk is saved in your Vault.</div>
          <div className="rl-field"><label>Date Finished</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="rl-field">
            <label>Rating (1–10)</label>
            <div className="rl-rating-row">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" className={`rl-rate-pip ${rating >= n ? "on" : ""}`} onClick={() => setRating(n)}>{n}</button>
              ))}
            </div>
          </div>
          <div className="rl-field"><label>The Hook — one line that makes someone want to pick this up</label><textarea value={hook} onChange={(e) => setHook(e.target.value)} placeholder="A question, a bold claim, a moment — no spoilers." /></div>
          <div className="rl-field"><label>The Setup — who is this about, and what's their situation?</label><textarea value={setup} onChange={(e) => setSetup(e.target.value)} /></div>
          <div className="rl-field"><label>The Stakes — what's the central problem or question driving the story?</label><textarea value={stakes} onChange={(e) => setStakes(e.target.value)} /></div>
          <div className="rl-field"><label>The Pitch — who'd love this, and why? What did it leave you thinking about?</label><textarea value={pitch} onChange={(e) => setPitch(e.target.value)} /></div>
          <div className="rl-isbn-status" style={{ marginBottom: 8 }}>
            {sentenceCount} sentence{sentenceCount === 1 ? "" : "s"} so far
          </div>
          {talkSpoiler ? (
            <div className="rl-spoiler-hint warn"><AlertTriangle size={12} /> That might give away what happens — double check before you save.</div>
          ) : (
            <div className="rl-spoiler-hint">Save the ending for someone who reads the book themselves.</div>
          )}
          <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} disabled={!canFinish} onClick={handleFinishSave}>
            Save & Finish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rl-overlay">
      <div className="rl-modal" onClick={(e) => e.stopPropagation()}>
        <button className="rl-close" onClick={onClose}><X size={18} /></button>
        <h3>Abandon This Book</h3>
        {restored && <div className="rl-note" style={{ marginBottom: 10 }}>Your unfinished reflection was saved. Pick up where you left off.</div>}

        {step === 0 && (
          <>
            <div className="rl-note" style={{ marginBottom: 12 }}>Before you decide, have you tried any of these?</div>
            {PRE_ABANDON_CHECKLIST.map((item) => (
              <label key={item} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 6, fontFamily: "Georgia, serif" }}>
                <input type="checkbox" checked={checkedTried.includes(item)} onChange={() => toggleTried(item)} /> {item}
              </label>
            ))}
            <div className="rl-field" style={{ marginTop: 14 }}>
              <label>How many pages did you read?</label>
              <input type="number" min="0" value={pagesRead} onChange={(e) => setPagesRead(e.target.value)} placeholder="e.g. 40" />
              {mostRecentStatus && <div className="rl-isbn-status">Pulled from your last Reading Status check-in — change it if that's not right.</div>}
            </div>
            <button className="rl-btn solid" style={{ width: "100%", justifyContent: "center", background: "#A64B2A", borderColor: "#A64B2A" }} onClick={() => setStep(1)}>
              I've Tried Enough — Continue <ChevronRight size={14} />
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <div className="rl-field">
              <label>Why are you abandoning it?</label>
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {ABANDON_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            {isOther && (
              <div className="rl-field">
                <label>In your own words</label>
                <textarea value={customReason} onChange={(e) => setCustomReason(e.target.value)} placeholder="What made you stop reading this one?" />
              </div>
            )}
            <div className="rl-field"><label>Date Abandoned</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="rl-btnrow">
              <button className="rl-btn" onClick={() => setStep(0)}>Back</button>
              <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center", background: "#A64B2A", borderColor: "#A64B2A" }} disabled={isOther && !customReason.trim()} onClick={() => setStep(2)}>
                Continue <ChevronRight size={14} />
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            {book && book.whyThisBook && (
              <div className="rl-note" style={{ marginBottom: 14 }}>
                <strong>What you said when you started this book:</strong><br />
                &ldquo;{book.whyThisBook}&rdquo;
              </div>
            )}
            <div className="rl-field">
              <label>List one specific reason you abandoned this book — address it directly to the author.</label>
              <textarea value={reflectionToAuthor} onChange={(e) => setReflectionToAuthor(e.target.value)} placeholder={`I thought that ${book && book.author ? book.author : "the author"} could have...`} />
            </div>
            <div className="rl-field">
              <label>What could you do differently next time when interviewing a book? List two, be specific.</label>
              <textarea value={reflectionNextTime} onChange={(e) => setReflectionNextTime(e.target.value)} placeholder="Next time I could..." />
            </div>
            <div className="rl-btnrow">
              <button className="rl-btn" onClick={() => setStep(1)}>Back</button>
              <button className="rl-btn solid" style={{ flex: 1, justifyContent: "center", background: "#A64B2A", borderColor: "#A64B2A" }} disabled={!canAbandon} onClick={handleAbandonSave}>
                Mark as Abandoned
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
