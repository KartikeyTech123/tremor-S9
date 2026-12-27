// client/src/pastChairs.js
// Each season's year, theme and its chairpersons (CP and co-CP), shown on /archive (pages/Archive.jsx).
// Themes are typed in the dashboard (same tab); a theme written here shows until one is typed there.
// Names and themes from the "Tremor EX - CP & Themes" list. Names can be corrected in the dashboard, tab "Past chairpersons"
// (components/PastChairsPanel.jsx); a name saved there replaces the one written here.
//
//   id     never change it: a name saved in the dashboard belongs to this id ("s" + season + "-" + letter)
//   photo  a square photo (600px .webp) in client/public/images/past-cps/, or null when there is none yet
//   name   the name shown until one is saved in the dashboard
//
// To add a photo: put it in client/public/images/past-cps/ and write its address on the person's line.

const p = (id, name, photo = null) => ({ id, name, photo });

export const FOUNDED = '2018';
export const FOUNDERS = 'Gaurav Khatri & Ronak Mulani';

export const PAST_CHAIRS = {
  1: { year: '2019', theme: 'A Journey from Trash to Treasure', people: [p('s1-a', 'Gaurav Khatri', '/images/past-cps/s1-a.webp'), p('s1-b', 'Ronak Mulani', '/images/past-cps/s1-b.webp')] },
  2: { year: '2020', theme: 'From Trash to Treasure', people: [p('s2-a', 'Shimaila Azim', '/images/past-cps/s2-a.webp'), p('s2-b', 'Montu Jain', '/images/past-cps/s2-b.webp')] },
  3: { year: '2021', theme: 'From Trash to Treasure', people: [p('s3-a', 'Yuvraj Souda', '/images/past-cps/s3-a.webp'), p('s3-b', 'Anshika Bhargava')] },
  4: { year: '2022', theme: 'From Trash to Treasure', people: [p('s4-b', 'Sabah Pirkhan', '/images/past-cps/s4-b.webp'), p('s4-a', 'Garima Mishra', '/images/past-cps/s4-a.webp')] },
  5: { year: '2023', theme: 'From Trash to Treasure', people: [p('s5-b', 'Saanya Bhatia', '/images/past-cps/s5-b.webp'), p('s5-a', 'Abhishek Bholla', '/images/past-cps/s5-a.webp')] },
  6: { year: '2024', theme: 'Temporal Aura: Past, Present & Beyond', people: [p('s6-a', 'Manan Khandelwal', '/images/past-cps/s6-a.webp'), p('s6-b', 'Simran Bhayani', '/images/past-cps/s6-b.webp')] },
  7: { year: '2025', theme: 'Mumbai Euphoria: Feel the Hustle, Chase the Dream, Live the Euphoria', people: [p('s7-a', 'Ashwin Nagwekar', '/images/past-cps/s7-a.webp'), p('s7-b', 'Renuka Raulgaonkar')] },
  8: { year: '2026', theme: 'Infinity Rewired: Escape the Reality, Enter the Tremverse', people: [p('s8-a', 'Gayatri Swain', '/images/past-cps/s8-a.webp')] },
  9: { year: '2027', theme: 'Eclipse: Age of Renaissance', people: [p('s9-a', 'Neel Dave', '/images/past-cps/s9-a.webp'), p('s9-b', 'Adidev Singh', '/images/past-cps/s9-b.webp')] }
};

export const chairLabel = (people) => (people.length > 1 ? 'Chairpersons' : 'Chairperson');
/** A season's theme: the one typed in the dashboard, else the one written above */
export const themeOf = (season, saved = {}) => saved[season] || PAST_CHAIRS[season]?.theme || '';
/** The name to show: the one saved in the dashboard, else the one written above */
export const nameOf = (person, saved = {}) => saved[person.id] || person.name;
