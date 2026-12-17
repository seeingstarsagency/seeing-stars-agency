"use client";

import { useEffect } from "react";

// Old links (emails, bookmarks) point to a section with a hash, like #pricing.
// The artist page now opens one box at a time with ?view=, so send them there.
const MAP = { progress: "steps", steps: "steps", next: "next", files: "files", pricing: "pricing", payments: "payments", songs: "songs", timeline: "timeline", notes: "notes", details: "details" };

export default function HashToView({ base }) {
  useEffect(() => {
    const v = MAP[window.location.hash.slice(1)];
    if (!v) return;
    const q = new URLSearchParams(window.location.search);
    q.set("view", v);
    window.location.replace(`${base}?${q.toString()}`);
  }, [base]);
  return null;
}
