// client/src/teamGroups.js
// Group photos of each department's Managers and Members: shown under the Vice Heads on /members
// (components/CoreCommittee.jsx). No names, only the "Managers" and "Members" headings.
//
// Photos live in client/public/images/team-groups/, .webp, cropped by hand (each keeps its own shape).
// To add one, put the file there and add its address below. Write every address out in full: the
// build adds a version (?v=...) to each one it can see, so a photo replaced under the same name shows
// at once instead of the old copy from the browser's cache. An empty list = that heading is not shown.

// Same department ids as in CoreCommittee.jsx
export const TEAM_GROUPS = {
  events: {
    managers: ['/images/team-groups/events-manager-1.webp', '/images/team-groups/events-manager-2.webp'],
    members: [
      '/images/team-groups/events-member-1.webp', '/images/team-groups/events-member-2.webp',
      '/images/team-groups/events-member-3.webp', '/images/team-groups/events-member-4.webp'
    ]
  },
  media: {
    managers: ['/images/team-groups/media-manager-1.webp', '/images/team-groups/media-manager-2.webp'],
    members: []
  },
  technicals: {
    managers: ['/images/team-groups/technicals-manager-1.webp'],
    members: [
      '/images/team-groups/technicals-member-1.webp', '/images/team-groups/technicals-member-2.webp',
      '/images/team-groups/technicals-member-3.webp'
    ]
  },
  pr: {
    managers: ['/images/team-groups/pr-manager-1.webp'],
    members: [
      '/images/team-groups/pr-member-1.webp', '/images/team-groups/pr-member-2.webp', '/images/team-groups/pr-member-3.webp',
      '/images/team-groups/pr-member-4.webp', '/images/team-groups/pr-member-5.webp'
    ]
  },
  marketing: {
    managers: ['/images/team-groups/marketing-manager-1.webp'],
    members: ['/images/team-groups/marketing-member-1.webp', '/images/team-groups/marketing-member-2.webp']
  },
  creative: {
    managers: ['/images/team-groups/creative-manager-1.webp'],
    members: ['/images/team-groups/creative-member-1.webp', '/images/team-groups/creative-member-2.webp']
  },
  executions: {
    managers: ['/images/team-groups/executions-manager-1.webp', '/images/team-groups/executions-manager-2.webp'],
    members: [
      '/images/team-groups/executions-member-1.webp', '/images/team-groups/executions-member-2.webp',
      '/images/team-groups/executions-member-3.webp', '/images/team-groups/executions-member-4.webp'
    ]
  },
  guest: {
    managers: ['/images/team-groups/guest-manager-1.webp'],
    members: [
      '/images/team-groups/guest-member-1.webp', '/images/team-groups/guest-member-2.webp',
      '/images/team-groups/guest-member-3.webp'
    ]
  }
};
