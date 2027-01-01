// client/src/vhods.js
// The Vice Heads of Department, team by team: shown under the HODs on /members (components/CoreCommittee.jsx).
// Their names are typed in the dashboard, "Vice Heads of Department" tab (components/VhodsPanel.jsx), and saved in the database.
//
//   id     never change it: the saved name belongs to this id ("department-photo number")
//   file   the name of the original photo, so the team can find it
//
// To add someone: put a square photo (about 800px, .webp) in client/public/images/team-vhods/ and add a line here.
// The order here is the order on the page until the team changes it in the dashboard.

const v = (id, file, photo) => ({ id, file, photo });

// Same department ids as in CoreCommittee.jsx
export const VHODS = {
  events: [
    v('events-09312', 'DSC09312', '/images/team-vhods/events-09312.webp'),
    v('events-09363', 'DSC09363', '/images/team-vhods/events-09363.webp'),
    // id kept from when this photo was in PR, so the name typed for it (Manas Surti) stays
    v('pr-1317', 'WhatsApp Image 2026-12-19 at 1.17.04 PM', '/images/team-vhods/pr-1317.webp'),
    v('events-09430', 'DSC09430', '/images/team-vhods/events-09430.webp')
  ],
  media: [
    v('media-00143', 'DSC00143 aYUSH', '/images/team-vhods/media-00143.webp'),
    v('media-00157', 'DSC00157 shreyas', '/images/team-vhods/media-00157.webp'),
    v('media-00313', 'DSC00313 kri', '/images/team-vhods/media-00313.webp'),
    v('media-00370', 'DSC00370 pras', '/images/team-vhods/media-00370.webp'),
    v('media-7625', 'IMG_7625', '/images/team-vhods/media-7625.webp')
  ],
  technicals: [
    v('technicals-08678', 'DSC08678', '/images/team-vhods/technicals-08678.webp'),
    v('technicals-08685', 'DSC08685', '/images/team-vhods/technicals-08685.webp')
  ],
  pr: [
    v('pr-00028', 'DSC00028', '/images/team-vhods/pr-00028.webp'),
    v('pr-09935', 'DSC09935', '/images/team-vhods/pr-09935.webp'),
    v('pr-09987', 'DSC09987', '/images/team-vhods/pr-09987.webp'),
    v('pr-1230', 'WhatsApp Image 2026-12-30 at 12.27.22 AM', '/images/team-vhods/pr-1230.webp')
  ],
  marketing: [
    v('marketing-08393', 'DSC08393', '/images/team-vhods/marketing-08393.webp'),
    v('marketing-08409', 'DSC08409', '/images/team-vhods/marketing-08409.webp'),
    v('marketing-08436', 'DSC08436', '/images/team-vhods/marketing-08436.webp'),
    v('marketing-08458', 'DSC08458', '/images/team-vhods/marketing-08458.webp')
  ],
  creative: [
    v('creative-08749', 'DSC08749', '/images/team-vhods/creative-08749.webp'),
    v('creative-08758', 'DSC08758', '/images/team-vhods/creative-08758.webp'),
    v('creative-0874', 'DSC0874', '/images/team-vhods/creative-0874.webp')
  ],
  executions: [
    v('executions-08836', 'DSC08836', '/images/team-vhods/executions-08836.webp'),
    v('executions-08863', 'DSC08863', '/images/team-vhods/executions-08863.webp'),
    v('executions-08909', 'DSC08909', '/images/team-vhods/executions-08909.webp'),
    v('executions-08946', 'DSC08946', '/images/team-vhods/executions-08946.webp'),
    v('executions-08959', 'DSC08959 final', '/images/team-vhods/executions-08959.webp'),
    v('executions-09003', 'DSC09003', '/images/team-vhods/executions-09003.webp')
  ],
  guest: [
    v('guest-09121', 'DSC09121', '/images/team-vhods/guest-09121.webp'),
    v('guest-09137', 'DSC09137', '/images/team-vhods/guest-09137.webp')
  ]
};

/** A department's people in the order saved in the dashboard (list of ids). New photos come last. */
export function inOrder(list, order = []) {
  const place = (m) => { const i = order.indexOf(m.id); return i < 0 ? order.length : i; };
  return [...list].sort((a, b) => place(a) - place(b));
}
