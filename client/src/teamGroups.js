// client/src/teamGroups.js
// Group photos of each department's Managers and Members: shown under the Vice Heads on /members
// (components/CoreCommittee.jsx). No names, only the "Managers" and "Members" headings.
//
// Photos live in client/public/images/team-groups/ as "<department>-manager-<n>.webp" and
// "<department>-member-<n>.webp": wide (1600 x 1067), .webp. To add one, put the file there and
// raise the number for that department below. 0 = that heading is not shown.

// Same department ids as in CoreCommittee.jsx
const COUNTS = {
  events: { manager: 2, member: 4 },
  media: { manager: 2, member: 0 },
  technicals: { manager: 1, member: 3 },
  pr: { manager: 1, member: 5 },
  marketing: { manager: 1, member: 2 },
  creative: { manager: 1, member: 2 },
  executions: { manager: 2, member: 4 },
  guest: { manager: 1, member: 3 }
};

const photos = (dept, kind, n) => Array.from({ length: n }, (_, i) => `/images/team-groups/${dept}-${kind}-${i + 1}.webp`);

/** { events: { managers: [src...], members: [src...] }, ... } */
export const TEAM_GROUPS = Object.fromEntries(
  Object.entries(COUNTS).map(([dept, c]) => [dept, { managers: photos(dept, 'manager', c.manager), members: photos(dept, 'member', c.member) }])
);
