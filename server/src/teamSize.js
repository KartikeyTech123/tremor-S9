// server/src/teamSize.js
// Reads the team size from an event's quick facts ("10–12 Participants per Team", "9 Players + 2 Substitutes
// per Team", "Individual"). It is only a guide for the CL / ACL: teams of any size can be saved.

const SIZE = /(\d+)(?:\s*[-–—]\s*(\d+))?\s+(?:participants?|players?|members?|djs?)\b/i;

/** facts: the event's list of facts. -> { solo, min, max, text }; min and max are null when no size is written. */
export function teamSize(facts = []) {
  for (const fact of facts) {
    if (/^individual\b/i.test(fact)) return { solo: true, min: 1, max: 1, text: fact };
    if (/^cap\b/i.test(fact)) continue;
    const m = SIZE.exec(fact);
    if (!m) continue;
    const min = Number(m[1]);
    const subs = /\+\s*(\d+)\s+substitutes?/i.exec(fact);
    const max = Math.max(min, Number(m[2] || min)) + (subs ? Number(subs[1]) : 0);
    return { solo: max === 1, min, max, text: fact };
  }
  return { solo: false, min: null, max: null, text: '' };
}
