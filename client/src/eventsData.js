// client/src/eventsData.js
// Every event on the Events page: its category, tier, rules and points.
// Source: the four event brochures (Management Event.pdf, Cultural Event.pdf, E-Sports Events.pdf,
// Sports Events.pdf). The text follows the brochures; only spelling slips were corrected.
//
// The live page reads the events from the database, where the team can edit them in the
// dashboard ("Events & rules"). When EVENTS_VERSION below changes, the server copies this list
// into the database once on its next start (server/src/festEvents.js, applyEventsVersion):
// every event here is updated or added, and events not listed here are taken off the page.
// So: to push a new brochure to the site, edit the list and change EVENTS_VERSION.
//
// The server reads this file too, so keep it plain data: no imports, no JSX.
//   slug     the event's short id, used in the address (?c=management&g=supernova) and in the database.
//            Keep it when an event is renamed, so its registrations stay linked.
//   hook     the one line shown on the card and at the top of the pop-up
//   facts    team size, entry cap and time, as printed in the brochure
//   about    "How it works" in the pop-up; a blank line starts a new paragraph
//   podium   2 when the brochure lists only a 1st and 2nd place (otherwise 1st, 2nd and 3rd)

export const EVENTS_VERSION = '2026-12-08-brochures';

export const CATEGORY_ORDER = ['management', 'cultural', 'sports', 'esports'];

export const TIERS = ['Flagship', 'Tier 1', 'Tier 2'];

// Points for a podium finish, by tier
export const POINTS = {
  'Flagship': [10000, 7000, 5000],
  'Tier 1': [7000, 5000, 3000],
  'Tier 2': [3000, 2000, 1000]
};

// Registered but did not take part
export const NO_SHOW = [['Flagship', -2000], ['Tier 1', -1000], ['Tier 2', -500]];

export const CONDUCT = [
  ['Not cooperating with the Organising Committee', -250],
  ['Not following the event guidelines', -200],
  ['Using inappropriate language or violence', -500]
];

const DAY = 'Further details will be revealed on the day of the event.';

export const CATEGORIES = {
  "management": {
    "label": "Management",
    "color": "blue",
    "tag": "Mysteries, markets and mind games",
    "intro": "Eleven events for people who like to out-think the room: a murder to solve, a market to win, bluffs to call, a hunt to survive and a treasure hunt across Worli.",
    "events": [
      {
        "slug": "bluff-bullet",
        "name": "Lucifer's Kill",
        "kind": "bluffing and survival",
        "tier": "Flagship",
        "hook": "Every chamber holds a secret. Every move is a gamble.",
        "facts": [
          "1 participant per team",
          "cap: 20 teams",
          "3 hours"
        ],
        "about": "Step into the arena. Twenty competitors enter the table. Across shifting formats of deception, deduction and calculated risk, your nerve is your greatest weapon. Trust no one. Read everyone.\n\nEnter a high-tension elimination showdown where sharp bluffs, social manipulation and split-second nerve decide who survives the bullet. The trigger is waiting. Can you outplay the room before your luck runs dry? For people who know how to stay one step ahead, make their point and influence the way others think.\n\nA high-stakes psychological and survival elimination event combining bluffing, social deduction and tactical risk-taking. Compete through escalating stages where reading opponents, uncovering hidden motives and managing lives are critical. Outlast the field through sharp deception, strategic item play and composure under pressure.\n\n" + DAY,
        "rules": [
          "Lucifer's Kill is an individual competition. All 20 participants must report on time for the briefing and remain present throughout their active rounds until eliminated or concluded.",
          "Mobile phones and smartwatches must be switched off or kept away during gameplay. Receiving hints, hand signals or outside assistance from spectators or eliminated players is strictly prohibited.",
          "Aggressive behaviour, physical intimidation, peeking at opponents' hands or items, or disrupting active tables will result in immediate removal from the event.",
          "The Game Master and organising team hold the final authority on all game decisions and disputes. Once a call is made, it is final and not open to debate."
        ]
      },
      {
        "slug": "supernova",
        "name": "Supernova",
        "kind": "murder mystery",
        "tier": "Tier 1",
        "hook": "Every story has a dark side. Find the one that matters.",
        "facts": [
          "2 participants per team",
          "cap: 10 teams",
          "3 hours"
        ],
        "about": "Welcome to the Khanna's house. A murder has shattered the silence. Six suspects stand between you and the truth, and every answer raises another question. Bring the partner you trust. Question everyone else.\n\nStep into an investigation where sharp observation, the right questions and a convincing case can put your duo ahead. The clock is running. Can you separate a good story from the truth?\n\nSix suspects, each with a motive and something to conceal. Search the venue for evidence and test what the suspects tell you. Build a case identifying the killer, the method and the motive, supported by evidence.\n\nRounds: Round 1: The Scene · Round 2: The Investigation · Round 3: The Accusation · The Final Reveal.\n\n" + DAY,
        "rules": [
          "Each team must consist of exactly two players. Both must be present throughout the event, from the briefing to the final reveal.",
          "Examine evidence where you find it. Do not damage, conceal or remove it. Hiding evidence from another team leads to disqualification.",
          "Participants are prohibited from using phones to look up answers or contact anyone during the game. Assistance or signals from the audience or other teams are not permitted.",
          "Tampering with evidence or props, copying another team's findings, or disturbing or distracting other teams leads to immediate disqualification.",
          "Each team may submit one written accusation. Once submitted, it cannot be changed.",
          "The Game Master has the final say on all matters. Once a final call is made, it is not open to debate.",
          "Teams must remain until the reveal is complete. Leaving early without permission may affect podium eligibility.",
          DAY
        ]
      },
      {
        "slug": "merchant-s-gambit",
        "name": "The Merchant's Gambit",
        "kind": "trade and market simulation",
        "tier": "Tier 1",
        "hook": "Fortune favours the shrewd.",
        "facts": [
          "2 players per team",
          "cap: 10 teams",
          "2.5 hours"
        ],
        "about": "Welcome to the Trader's Market: a maritime trade and market simulation inspired by the historic trading networks of the Renaissance, where participants compete as merchant houses. Fortunes rise, fortunes fall; only the shrewd can conquer them all.\n\nTeams of two start with a fixed amount of Tremor Currency and trade different commodities, negotiate deals and navigate six market-changing crises, along with missions and manuscripts. Strategise, negotiate and manage your wealth wisely to build the most successful trading empire. The team with the highest final net worth wins.\n\nPodium: 1st place goes to the merchant house with the highest final wealth, 2nd place to the second-highest and 3rd place to the third-highest.\n\n" + DAY,
        "rules": [
          "Each team must consist of exactly 2 players. Both participants must remain present from the event briefing until the official reveal of results.",
          "Each merchant house will be provided with a fixed starting capital at the beginning of the event. Participants must operate within the financial limits and framework established by the organising team.",
          "All trades, investments, auctions and financial dealings must follow the prescribed event rules, which will be revealed on the day of the event.",
          "Unauthorised external assistance or attempts to manipulate or exploit the game system may result in penalties or disqualification.",
          "The organising team reserves the right to introduce additional rules, features or modifications at its discretion. The organising team's decisions regarding gameplay and final valuations will be final and binding."
        ]
      },
      {
        "slug": "sackstorm",
        "name": "Territory Takeover",
        "kind": "raid and territory control",
        "tier": "Tier 1",
        "hook": "Raid. Conquer. Rule.",
        "facts": [
          "2 participants per team",
          "cap: 8 teams",
          "3 hours"
        ],
        "about": "Welcome to the Kingdom of Raiders. Enter the Territory where chaos and teamwork decide who rules the Kingdom. Collect the loot, overpower your enemies and fight your way to victory!\n\nA high-energy team competition involving looting, stealing and territory control. The competition features 3 rounds, with teams getting eliminated as the competition progresses. Each round will feature a unique plot twist, keeping participants on their toes.",
        "rules": [
          "Each team must consist of exactly 2 participants. They must follow the instructions given by the organisers.",
          "Pushing, fighting or snatching sacks directly from another player's hands is strictly prohibited.",
          "Participants must not tamper with game materials or interfere with other teams. All collected loot must be verified by the organisers before counting. Any unfair practice may result in a penalty or disqualification.",
          "Teams eliminated in a round cannot participate in the following round. The eliminated teams will be announced by the organisers after the round.",
          "All participants must follow the instructions given by the organisers and volunteers. The organisers' decisions regarding penalties, elimination and final results will be final and binding.",
          DAY
        ],
        "podium": 2
      },
      {
        "slug": "shadow-hunters",
        "name": "Shadow Hunters",
        "kind": "hunt and survive",
        "tier": "Tier 1",
        "hook": "Run. Hide. Survive. Or hunt them all down.",
        "facts": [
          "1 participant per team",
          "cap: 20 teams",
          "2 hours"
        ],
        "about": "Welcome to the Hunt. Ten players step into the hunting ground. The moment the game begins, nobody stands still. Three hunt. Seven run. Nobody is safe.\n\nOutrun them, outsmart them or track them down. Fast legs will keep you in the game, but only a sharp mind will keep you alive. When the hunt begins, will you be the one chasing, or the one being chased?\n\nHunters chase. Shadows run. Every Shadow who gets caught is out of the game. You can run, but you cannot stay invisible forever. Sooner or later, the Hunters will know where you are. The hunting ground will not stay the same for long. Keep moving, or get cornered.\n\n" + DAY,
        "rules": [
          "Every player enters alone. Hunters and Shadows cannot work together or share information.",
          "Roles are announced at the briefing and cannot be swapped or changed.",
          "Once a Shadow is caught, they are out of the game and must return to the base point straight away.",
          "No pushing, pulling or rough play of any kind. Maintain all traffic and road laws.",
          "Stay inside the play area announced at the briefing. Classrooms, offices, washrooms and restricted areas are off limits.",
          "Players do not need a phone. Volunteers handle all game devices, and their instructions must be followed at all times.",
          "No tips, signals or help from friends, spectators or players who are already out.",
          "The Game Master has the final say on all matters. Once a final call is made, it is not open to debate.",
          DAY
        ]
      },
      {
        "slug": "the-lost-city-of-code",
        "name": "The Lost City of Code",
        "kind": "treasure hunt",
        "tier": "Tier 1",
        "hook": "Every clue brings you closer. Every second takes you further.",
        "facts": [
          "4 participants per team",
          "cap: 20 teams",
          "2.5 hours"
        ],
        "about": "Welcome to the Treasure Hunt. An adventure awaits those who can think fast, follow the clues and race against time. Are you ready to uncover the secrets of the Lost City?\n\nA clue-led adventure across Worli, where every destination reveals a new challenge. A treasure hunt that challenges teams to solve clues and discover their way forward. Each location brings a new challenge and takes teams one step closer to the finish. The event follows a time-based and point-based scoring system.\n\n" + DAY,
        "rules": [
          "Each team must consist of exactly 4 participants. All members must stay together and complete all locations together.",
          "Only one participant per team can use a mobile phone, strictly for Google Maps and navigation. Searching for answers, using AI tools or contacting anyone for help is strictly prohibited. Calling your teammate through the phone during the event is not allowed.",
          "Teams must solve clues independently. Clues and event materials must not be damaged, removed or tampered with. Sharing answers with other teams is prohibited.",
          "Each team's total completion time will be recorded. No outside assistance or unfair methods are allowed. Rule violations may result in time penalties or disqualification.",
          "Participants must behave responsibly and respect public property, businesses and the general public. Pushing, fighting or disturbing other teams is strictly prohibited.",
          "All participants must follow the instructions given by organisers and volunteers. The organisers' decision regarding penalties, disqualification and final results will be final and binding.",
          "Further details will be disclosed on the day of the event."
        ]
      },
      {
        "slug": "beyond-the-canvas",
        "name": "Beyond the Canvas",
        "kind": "face and T-shirt painting",
        "tier": "Tier 1",
        "hook": "One face. One canvas. Two sides. One story.",
        "facts": [
          "2 per team (1 model + 1 artist)",
          "cap: open",
          "2 hours"
        ],
        "about": "Welcome to the Art of Rebirth: a creative experience where face painting and T-shirt painting come together to tell one story. Participants will transform two separate surfaces into one connected artwork. The artwork should flow into each other, expressing a journey from shadow to light, darkness to discovery, or any interpretation of eclipse and rebirth. Let one half begin the story. Let the other bring it to life.\n\nParticipants create one combined artwork using face painting and T-shirt painting. The LEFT side of the face must be painted, while the RIGHT side of the T-shirt must be painted, with both artworks seamlessly connecting to form one cohesive design. Both designs should connect visually or conceptually to form one complete story inspired by Eclipse and Renaissance. Participants may use colours, symbols, patterns and imagery to express their interpretation of the theme.\n\nParticipants will be provided with a plain white T-shirt suitable for painting. The event is open to creative interpretations.\n\nJudging criteria: theme interpretation · creativity and originality · integration between face and T-shirt · artistic execution · overall presentation.\n\n" + DAY,
        "rules": [
          "The final artwork must clearly reflect the Eclipse and Renaissance theme. Both the face and T-shirt designs must work together as one connected concept.",
          "The left side of the face must be painted and the right side of the T-shirt must be painted. Keep the designated sides clear and ensure the two designs visually or conceptually connect.",
          "Only skin-safe, non-toxic face paints intended for cosmetic use may be applied to the face. Acrylic, poster, fabric, oil or other craft paints must not be used on skin.",
          "Participants are responsible for keeping their area clean and disposing of waste appropriately. Any spills or damage must be reported to the organisers.",
          "The judges' decision will be final. The judging criteria will be applied to the completed face-and-T-shirt artwork as a combined piece.",
          "Participants must present their completed artwork for judging before the event ends. The face and T-shirt should be shown together so the complete concept can be evaluated.",
          "At any given point Team Tremor holds the right to modify or change event rules as and when required, with the mutual agreement of all participating teams.",
          "Participants must carry all the required materials for the event. Team Tremor will not entertain any last-minute requests."
        ]
      },
      {
        "slug": "point-break",
        "name": "Off the Bounce",
        "kind": "table tennis, singles",
        "tier": "Tier 2",
        "hook": "One table. One paddle. One champion.",
        "facts": [
          "1 participant per team",
          "cap: 16 teams",
          "3 hours"
        ],
        "about": "Welcome to Table Tennis: a fast, competitive singles table tennis event. Every participant plays alone, every match is a head-to-head contest, and the draw is open knockout: win and move on, lose and you are out. Keep your eye on the ball. Keep your nerve at deuce.\n\nThe tournament is played in open knockout format. Each match is played between two participants. The winner advances to the next round and the loser is eliminated. Format is subject to change on the day of the event.\n\n" + DAY,
        "rules": [
          "The tournament follows an open knockout format. A participant who loses a match is eliminated, except for those beaten in the semi-finals, who play for third place.",
          "Before each match, a coin toss decides who chooses to serve first or receive first, or which end to start at. The participants change ends after every game.",
          "All general table tennis rules apply.",
          "Participants get up to 1 minute of warm-up before the match.",
          "Participants must play fairly and respect their opponent, the referee and the organisers. Abusive language, deliberate delays, damaging equipment or interfering with other matches may lead to a warning, loss of a point or disqualification.",
          "If a participant is injured, they may take a break of up to 5 minutes. If they cannot continue, the opponent will be declared the winner.",
          DAY
        ]
      },
      {
        "slug": "the-renaissance-of-betrayal",
        "name": "Renaissance of Betrayal",
        "kind": "alliances and betrayal",
        "tier": "Tier 2",
        "hook": "Trust is a choice. Betrayal is a strategy.",
        "facts": [
          "2 participants per team",
          "cap: 12 teams",
          "2.5 hours"
        ],
        "about": "Welcome to the Arena of Deception. Every team enters with a plan. Some promises will be made, some alliances will be tested, and not every player will be playing as honestly as they seem. In a game where trust can be your greatest strength or your biggest mistake, every decision matters. Bring a partner, read the room and decide carefully who deserves your trust. Because in this game, betrayal is always a possibility.\n\nBuild alliances, negotiate and make promises with other teams. Put your persuasion and judgement to the test as the event unfolds. Expect shifting loyalties, unexpected decisions and moments where trust is tested. Stay sharp, think strategically and know when to make your move.\n\nRounds: Round 1: Auction for Power · Round 2: The Devil's Deal · Round 3: The Scripted Betrayal.\n\n" + DAY,
        "rules": [
          "Each team must consist of exactly two players from the same participating contingent. Both players must remain present and active throughout all rounds of the event.",
          "All negotiations and discussions must stay civil. Personal attacks, intimidation, physical interference or derogatory remarks toward other participants are prohibited.",
          "The use of mobile phones, smart devices or external resources at any point during the event is prohibited.",
          "Assistance or signals from the audience or non-participating individuals are strictly prohibited.",
          "The organising committee and Game Masters hold the final say on all rulings, tie-breakers and eliminations. Once a final call is made, it is not open to debate.",
          DAY
        ]
      },
      {
        "slug": "the-survivors",
        "name": "Trial by Shadow",
        "kind": "survival challenges",
        "tier": "Tier 2",
        "hook": "When the sun dies, only the cunning thrive.",
        "facts": [
          "1 participant per team",
          "cap: 16 players",
          "2 hours"
        ],
        "about": "Welcome to the Trial for Survival. It is the event where survival depends on your strategy, observation and agility. Every round brings a new challenge, and only the strongest will make it to the final arena. Can you survive till the end and become the Ultimate Survivor?\n\nThe event starts with rounds of challenges testing teamwork, deception, strategy and decision-making. Players face a series of challenges, with eliminations along the way.\n\nRounds: Round 1: The Silent Threat · Round 2: Death and Life · Round 3: The Maze · Round 4: King of the Arena.\n\n" + DAY,
        "rules": [
          "Stay within the designated play area during each round unless the host allows you to leave.",
          "Team Tremor's decisions are final. Disputes must be raised respectfully, and the final decision must be accepted.",
          "No cheating, tampering with game materials or disrupting other participants. Maintain fair play throughout the event.",
          "The use of phones and electronic devices is prohibited.",
          "Play safely and avoid any rough or dangerous behaviour. Take care of game materials and venue property; damage may lead to disqualification.",
          DAY
        ]
      },
      {
        "slug": "eclipse-the-final-night",
        "name": "Eclipse: The Final Night",
        "kind": "secret identities",
        "tier": "Tier 2",
        "hook": "In the game, silence speaks volumes.",
        "facts": [
          "1 participant per team",
          "cap: 20 players",
          "3 hours"
        ],
        "about": "Welcome to the Final Night. The Final Night is a high-energy, live-action game of secret identities, deception and survival. Participants must navigate twists and challenges, using cunning and betrayal to survive the night phase.\n\nThe game unfolds through alternating Night and Day phases. During the Night, secret actions take place and players may be eliminated. During the Day, players discuss, question, form alliances and identify suspicious behaviour. Following the discussion, players vote to eliminate one suspected traitor. The cycle continues until one side fulfils its winning objective.\n\n" + DAY,
        "rules": [
          "No communication is allowed once a round has officially started.",
          "Players may remove blindfolds only when instructed by the moderators.",
          "Participants are strictly prohibited from hinting at or revealing their roles.",
          "Any form of misconduct, rule violation or external signalling may lead to penalties or disqualification.",
          "The decision of the organising and scoring team will be final and binding."
        ]
      }
    ]
  },
  "cultural": {
    "label": "Cultural",
    "color": "pink",
    "tag": "Music, dance and the ramp",
    "intro": "Four stages for singers, dancers, DJs and models. Every event starts online: you send your entry through the Google Form we share, and the shortlisted teams perform live in the final.",
    "events": [
      {
        "slug": "the-rebirth-reveal",
        "name": "Era of Euphoria",
        "kind": "fashion show",
        "tier": "Flagship",
        "hook": "Step into the extraordinary.",
        "facts": [
          "10–12 participants per team",
          "cap: open (on the basis of the online round)",
          "4–6 minutes per team (+1 minute for setup, entry and exit)"
        ],
        "about": "Welcome to the Fashion Show: a celebration of style, confidence and creativity! Showcase your individuality through two rounds, an Online Round followed by the Finale Showcase, where shortlisted teams from Round 1 take the spotlight and own the ramp. One stage. Endless style.\n\nEach team takes the stage styled around their allotted theme. The walk, music and styling should carry the journey from the theme allotted. Poses and expressions bring the performance to life.\n\nRounds: Round 1: Online Round · Round 2: Final Showcase.\n\nJudging criteria: theme interpretation · styling and creativity · ramp presence and AV synergy · crowd engagement.",
        "rules": [
          "Submission of Online Round videos will be facilitated through a Google Form.",
          "The theme for Round 1 is open.",
          "Kindly give your best in the Online Round, as only shortlisted participants will advance to Round 2.",
          "Complete the walk within the allotted time announced at the briefing. Exceeding the slot may affect scores.",
          "Submit soundtracks in MP3 format before the deadline, which will be announced. Teams will walk to their approved track. Backdrop animations must be submitted in MP4 format.",
          "Copying another team's concept, interfering with outfits or props, or disrupting a performance leads to immediate disqualification.",
          "Bare body outfits, low necks, V necks, tube tops, backless, hot shorts and any revealing outfits are prohibited. Mesh and nude bodysuits are not allowed.",
          "Skirts above knee length should be worn with stockings. Costumes should not pose any safety hazards. Avoid sharp objects, pointed accessories or anything that could potentially harm someone.",
          "Not adhering to the costume guidelines can lead to negative marking. The judges' discretion regarding the costumes and Team Tremor's decision is final and binding."
        ]
      },
      {
        "slug": "voices-unplugged",
        "name": "Voices Unplugged",
        "kind": "acoustic group singing",
        "tier": "Tier 1",
        "hook": "Pick your icon, trace their journey, and command the room.",
        "facts": [
          "3–5 participants per team (1 percussionist, 1 guitarist, the rest vocalists)",
          "performance 4–6 minutes",
          "setup and soundcheck 3–5 minutes"
        ],
        "about": "Welcome to the World of Singing. Strings resonate and hands strike rhythm as vocal ensembles celebrate iconic music through acoustic instruments and raw unplugged harmonies. Pick your icon, trace their journey, and command the room.\n\nPerform a live, continuous acoustic mashup dedicated exclusively to a single artist or band. Trace the chosen artist's musical journey by seamlessly connecting songs strictly from their discography. Only acoustic instruments are allowed for your performance.\n\nRounds: 1st Round: Online Round · 2nd Round: Direct Finals.\n\nJudging criteria: mashup execution and tribute arrangement · quality of instrumentals · vocal performance · crowd engagement.",
        "rules": [
          "Submission of Online Round videos will be facilitated through a Google Form.",
          "The theme is open for Round 1.",
          "Kindly give your best in the Online Round, as only shortlisted participants will advance to Round 2.",
          "Each team must submit a small set of maximum 3 minutes through the Google Form given by Team Tremor.",
          "Teams must arrange their own backstage support. Team Tremor will provide a helping hand to an extent.",
          "Sets must be a continuous mashup from a single artist or band's discography and must be clean; explicit lyrics are prohibited.",
          "Team Tremor provides mics and audio cables. Teams must bring their own acoustic instruments (guitars, cajon/hand percussion, etc.). Electric instruments and backing tracks are prohibited.",
          "Strictly adhere to the 4–6 minute performance and 3–5 minute setup/soundcheck windows to avoid negative marking.",
          "Mashup arrangements must be original; copied arrangements incur negative marking.",
          "Misbehaviour toward judges, hosts, Team Tremor volunteers or other teams leads to negative marking or disqualification."
        ]
      },
      {
        "slug": "wrath-of-wav",
        "name": "Wrath of .WAV",
        "kind": "DJ battle",
        "tier": "Tier 1",
        "hook": "Clash of frequencies.",
        "facts": [
          "1 DJ per team",
          "cap: open",
          "8–10 minutes per DJ, strict maximum of 10 minutes"
        ],
        "about": "Welcome to the War of DJs, where music transcends eras, genres and boundaries. DJs take the stage to create a continuous musical experience through creative transitions, powerful drops and unexpected genre fusion. Bring your sound, showcase your creativity and let the audience experience the rebirth of music.\n\nDJs compete in a live DJ battle. Explore genres such as EDM and Techno, representing the Eclipse and Dark Side, to House, Afro, Spanish and Brazilian Phonk, representing the Bright and Rebirth side. Every performance must include at least 1 clearly audible loop and 5 seconds of live scratching.\n\nRounds: 1st Round: Online Round · 2nd Round: Direct Finals.\n\nJudging criteria: track selection · genre compatibility and fusion · live creativity · crowd engagement.",
        "rules": [
          "Each participant will submit their DJ set as an MP3 of maximum 3 minutes through the Google Form given by Team Tremor.",
          "The theme is open for Round 1.",
          "Kindly give your best in the Online Round, as only shortlisted participants will advance to Round 2.",
          "Pre-recorded sets are strictly prohibited. All performances must be mixed live.",
          "Explicit content must comply with college fest guidelines. Any vulgarity or obscenity before, during or after the performance is strictly prohibited.",
          "Exceeding the maximum performance duration will lead to negative marking.",
          "Misbehaviour with Team Tremor, judges, hosts or participants may lead to direct disqualification.",
          "Hate speech or actions against any individual, group, Team Tremor, hosts, participants, judges, religion, caste or culture, before, during or after the performance, will not be entertained and may lead to negative marking or direct disqualification."
        ]
      },
      {
        "slug": "summer-renaissance",
        "name": "Freeze the Floor",
        "kind": "group dance",
        "tier": "Tier 1",
        "hook": "Beyond steps, beyond limits.",
        "facts": [
          "6–8 members per CC (including backstage helpers)",
          "performance 4–6 minutes",
          "stage setup and clearance 1–2 minutes"
        ],
        "about": "Welcome to the Floor. The spotlight cuts through the dark. Crews step onto the dance floor, each armed with precision, stamina and a routine built to stop time itself. Gather your crew, own every beat.\n\nCrews perform a prepared, open-style choreographed routine. Anywhere through the performance, dancers must execute a compulsory 5-second Totality Freeze, holding a complex formation or mid-air stunt in absolute stillness alongside a matching audio pause or slow-motion effect. Immediately following the freeze, the crew must snap back seamlessly into full-energy choreography.\n\nRounds: 1st Round: Online Round · 2nd Round: Direct Finals.\n\nJudging criteria: Totality Freeze · choreography and creativity · energy and stage presence · song selection and mixing · absolute synchronisation.",
        "rules": [
          "Each team must submit a dance routine of maximum 5 minutes through the Google Form given by Team Tremor.",
          "The theme is open for Round 1.",
          "Kindly give your best in the Online Round, as only shortlisted participants will advance to Round 2.",
          "The team must consist of 6 to 8 participants. Teams must arrange their own backstage support.",
          "Executing the 5-second dead-stop Totality Freeze is mandatory. Omitting it incurs heavy negative marking.",
          "Teams must strictly respect the 4 to 6 minute performance window and the 1 to 2 minute stage clearance limit.",
          "Tracks must be submitted in MP3 format 5 days prior to the event. Phone or AUX playback on stage is prohibited. Only clean/radio edits are allowed. Vulgarity, obscenity, profanity or hate speech will not be tolerated. Carrying a pen drive with the tracks on the day is compulsory.",
          "Backdrop animations must be submitted in MP4 format.",
          "Liquids, confetti or heavy props that create stage hazards are prohibited.",
          "Bare body outfits, low necks, V necks, tube tops, backless, hot shorts and any revealing outfits are prohibited. Mesh and nude bodysuits are not allowed."
        ]
      }
    ]
  },
  "sports": {
    "label": "Sports",
    "color": "green",
    "tag": "Courts, fields and the track",
    "intro": "Six events on fields, courts and the track, with cricket as the Flagship. Most events ask you to carry T-shirts in set colours, and no jersey or attire may show your college name, so check the rules before you pack. Further details are shared on the day.",
    "events": [
      {
        "slug": "six-mania",
        "name": "The Winning Edge",
        "kind": "cricket",
        "tier": "Flagship",
        "hook": "Big hits, quick wickets, sharp fielding and last-over thrillers where every delivery matters.",
        "facts": [
          "7 players per team: 5 boys + 2 girls compulsory",
          "cap: 16 colleges",
          "5 overs per innings"
        ],
        "about": "Welcome to the Pitch. Bring your team, step onto the pitch and take on colleges from across Mumbai. Big hits, quick wickets, sharp fielding and last-over thrillers where every delivery matters. Win your match and move one step closer to the trophy. Lose and your tournament journey comes to an end.\n\nCompete against other colleges in a fast-paced cricket tournament. Every match consists of 5 overs per innings, making every delivery crucial. The girls must be part of the playing seven in every match.\n\nRounds: Round of 16 · Quarter-finals · Semi-finals · Bronze match · Finals.",
        "rules": [
          "Every team must have at least 2 girls in its playing seven throughout the tournament. One girl has to bowl one over compulsorily, while the other girl has to bat first.",
          "Standard cricket rules apply. Each bowler can bowl a maximum of 1 over in a match.",
          "In case of a tied match, a Super Over will determine the winner. If the Super Over also ends in a tie, the organisers will announce the deciding procedure before the tournament begins.",
          "The umpire's decision is final. Only the team captain may approach the umpire regarding a clarification. The official scorers' records will be considered final.",
          "Players must bring their own bats. No rubber bats are allowed, and bats are subject to approval by the organisers. The rest will be provided by the college.",
          "Further details, instructions and specific rules will be communicated on the main event day. The organisers' decisions will be final and must be respected by all participants.",
          "Participants must carry 1 BLACK T-shirt and 1 WHITE T-shirt. The jerseys or attire should not disclose the college name.",
          "Format is subject to change according to the participation and will be revealed on the day of the event."
        ]
      },
      {
        "slug": "bend-it-like-bekham",
        "name": "Bend It Like Bekham",
        "kind": "football",
        "tier": "Tier 1",
        "hook": "Quick passes, powerful strikes, last-minute goals and unbelievable saves: every second counts.",
        "facts": [
          "8 participants per team",
          "cap: 16 teams",
          "6 on the field including 1 goalkeeper, 2 substitutes"
        ],
        "about": "Welcome to the Field. Get your team together, lace up your boots. Quick passes, powerful strikes, last-minute goals and unbelievable saves, every second counts. Win your match and move one step closer to the trophy. Lose and your tournament journey comes to an end.\n\nEvery match is a high-intensity knockout battle where only the winning team advances. Quick passing, sharp finishing and solid defending will be the keys to victory.\n\nEach team will have 6 players on the field, including 1 goalkeeper. The remaining 2 players will serve as substitutes.\n\nRounds: Round of 16 · Quarter-finals · Semi-finals · Bronze match · Finals.",
        "rules": [
          "1 boys' team will be accepted per contingent. Mixed teams will NOT be permitted.",
          "Round of 16 and quarter-final matches will be played for 15 minutes (7 minutes per half with a one-minute half-time break).",
          "Semi-finals, the bronze match and the final will be played for 20 minutes (9 minutes per half with a 2-minute half-time break).",
          "Teams are allowed to make rolling substitutions throughout the match. Players may leave and re-enter the game, provided substitutions are made with the referee's permission.",
          "In case of a draw at the end of regulation time, the winner will be decided through a penalty shootout. Each team will take 5 penalty kicks.",
          "Participants MUST carry 1 RED T-shirt and 1 BLUE T-shirt. The jerseys or attire should not disclose the college name.",
          "The tournament follows a straight knockout format. The winning team from each match advances to the next round, while the losing team is eliminated.",
          "Standard football rules apply, with the referee responsible for controlling the match. Fouls, handballs, free kicks, penalties and other decisions will be governed by the referee."
        ]
      },
      {
        "slug": "catch-me-if-you-can",
        "name": "Out of Reach",
        "kind": "kho-kho",
        "tier": "Tier 1",
        "hook": "One team. One chase. Every second counts.",
        "facts": [
          "9 players + 2 substitutes per team",
          "cap: 16 teams"
        ],
        "about": "Welcome to Kho Kho. The traditional Indian sport of speed and strategy is here. Get your team together, step onto the field. Lightning-fast chases, sharp turns, quick reflexes and perfectly timed Kho calls: every move matters. Bring your speed, outsmart your opponents and fight your way to the championship.\n\nCompete against other colleges in an exciting Kho-Kho tournament. The game tests speed, agility, stamina, teamwork and tactical decision-making.",
        "rules": [
          "Each team must consist of 9 players + 2 substitute players.",
          "Each match will consist of 2 innings, with 2 turns of 5 minutes each per team. A 2-minute interval will be provided between innings.",
          "The tournament follows a straight knockout format. Losing teams are eliminated, while winners advance to the next round.",
          "In case of a tie, additional 3-minute turns will be conducted until a winner is decided.",
          "The referee's decision will be final. Only the team captain may approach officials for clarification.",
          "Misconduct, deliberate obstruction or unsporting behaviour may result in penalties or disqualification.",
          "Further details, instructions and specific rules will be communicated on the main event day. The organisers' decisions will be final and must be respected by all participants.",
          "Participants must carry 1 BLACK T-shirt and 1 WHITE T-shirt. The jerseys or attire should not disclose the college name."
        ]
      },
      {
        "slug": "dodge-the-odds",
        "name": "Game of Throws",
        "kind": "dodgeball",
        "tier": "Tier 1",
        "hook": "Quick reflexes, sharp throws and smart teamwork. One team stands victorious!",
        "facts": [
          "6 players per team",
          "cap: 12 teams"
        ],
        "about": "Welcome to the Arena. Step into the arena, dodge incoming throws and take on colleges from across Mumbai. Quick reflexes, sharp throws and smart teamwork will determine who survives till the end. Eliminate your opponents, protect your teammates and fight your way to the trophy. One team stands victorious!\n\nCompete against other colleges in a fast-paced dodgeball tournament. Teams compete against each other by throwing balls to eliminate opposing players while avoiding incoming throws. The last team with players remaining wins the match.\n\nRounds: Quarter-finals · Semi-finals · Bronze match · Finals.\n\n" + DAY,
        "rules": [
          "Each team starts with 6 players on the field. Players must eliminate opponents by hitting them with the ball while avoiding incoming throws.",
          "A player is out if hit by a live thrown ball below the shoulders.",
          "Catching a live thrown ball eliminates the thrower and typically allows a teammate who is already out to re-enter the game.",
          "Players must remain within their designated court boundaries. Stepping outside the court to avoid a throw or gain an advantage will result in elimination.",
          "Each match will have a maximum duration of 10 minutes. The team with the most players remaining at the end wins. If all players of one team are eliminated earlier, the opposing team wins immediately.",
          "Teams may use their registered substitutes in case of injury or other approved circumstances. All substitutions must be approved by the tournament officials.",
          "The referee's decision is final. Only the team captain may approach the referee regarding a clarification.",
          "Further details, instructions and specific rules will be communicated on the main event day. The organisers' decisions will be final and must be followed by all participants."
        ]
      },
      {
        "slug": "speed-demons",
        "name": "Chase the Sprint",
        "kind": "athletics",
        "tier": "Tier 1",
        "hook": "Every second counts, every stride matters and only the fastest make it to the podium!",
        "facts": [
          "individual",
          "max 1 participant per team in each category"
        ],
        "about": "Welcome to the Track. Get ready to sprint, compete and race against colleges from across Mumbai. Push your limits, explode off the starting line and race towards the finish. Every second counts, every stride matters and only the fastest make it to the podium!\n\nThe competition will feature two sprint categories: 100-metre sprint and 200-metre sprint. Boys and girls will compete in separate categories.\n\nStudents can participate in either one or both sprint categories. Each participant must register separately for the events they wish to compete in.\n\nPodium: 1st, 2nd and 3rd place in each category.",
        "rules": [
          "Boys and girls will compete separately in both the 100-metre and 200-metre sprint events.",
          "Any participant who starts running before the official signal will be disqualified.",
          "Participants must stay within their designated lanes throughout the race. Interfering with or obstructing another participant will result in disqualification.",
          "All participants must report to the designated playing area before their scheduled race. Failure to report on time may result in disqualification.",
          "Metal spikes or studs are NOT allowed. Only normal sports shoes will be permitted.",
          "The officials' decisions regarding starts, finishes, timing and disqualifications will be final.",
          "Further details, instructions and specific rules will be communicated on the main event day. The organisers' decisions will be final and must be followed by all participants.",
          "The jerseys or attire should not disclose the college name."
        ]
      },
      {
        "slug": "battle-of-titans",
        "name": "Battle of Titans",
        "kind": "tug of war",
        "tier": "Tier 1",
        "hook": "Every pull brings you closer to victory, but only the strongest team will claim the trophy!",
        "facts": [
          "8 participants per team",
          "cap: open"
        ],
        "about": "Welcome to the Battlefield. Bring your strongest team, grab the rope and take on colleges from across Mumbai. Strength, coordination and teamwork will decide who takes control. Every pull brings you closer to victory, but only the strongest team will claim the trophy!\n\nCompete against other colleges in a team-based strength competition. Two teams compete by pulling opposite ends of a rope, attempting to pull the opposing team across a designated marker. The team that successfully pulls its opponents across the winning line wins the match.\n\nRounds: Quarter-finals · Semi-finals · Bronze match · Finals.",
        "rules": [
          "Each match will be played in a best-of-three format. The team that wins 2 rounds first will advance to the next round.",
          "Both teams must begin behind their respective starting markers. The match will begin only after the referee's signal.",
          "Sitting or lying down while pulling is not allowed.",
          "Wrapping the rope around any body part is strictly prohibited.",
          "Players must not deliberately release the rope to obstruct opponents.",
          "Outside assistance is not permitted.",
          "Teams must report to their designated playing area before their scheduled match. Failure to report on time may result in a walkover being awarded to the opposing team.",
          "The referee's decision is final. Only the team captain may approach the referee regarding a clarification.",
          "The jerseys or attire should not disclose the college name.",
          "Further details, instructions and specific rules will be communicated on the main event day. The organisers' decisions will be final and must be followed by all participants."
        ]
      }
    ]
  },
  "esports": {
    "label": "E-sports",
    "color": "red",
    "tag": "Squads, lobbies and leaderboards",
    "intro": "Four tournaments. BGMI and Valorant are played in teams; Asphalt and Mortal Kombat are played solo. Valorant, Asphalt and Mortal Kombat have a 1st and a 2nd place.",
    "events": [
      {
        "slug": "battlegrounds-mobile",
        "name": "Battlegrounds Mobile",
        "kind": "BGMI",
        "tier": "Flagship",
        "hook": "Who's cooking and who's getting cooked?",
        "facts": [
          "4 players per team (32 participants in total)",
          "8 teams",
          "3 hours, team check-in 30 minutes before the first match"
        ],
        "about": "Welcome to BGMI: a BGMI esports tournament. A high-energy battle of teamwork, strategy, survival and eliminations, where only one college takes the crown.\n\nA squad-based BGMI tournament featuring 8 CCs. Each team comes with a squad of 4 players. Teams compete in custom-room battle royale matches. Match points are awarded for placement and eliminations. The squad with the highest cumulative score in the final stage becomes the champion.\n\nEvent flow: 3 maps, 3 matches. 1st map: Rondo · 2nd map: Erangel · 3rd map: Miramar.",
        "rules": [
          "Team format: each college team must consist of 4 registered players and one nominated captain.",
          "College representation: players must compete for the college/team under which they registered.",
          "Game format: all matches will be conducted in organiser-created BGMI custom rooms using settings announced before the event.",
          "Fair play: hacks, scripts, modified clients, emulators (unless explicitly permitted), teaming and any unfair advantage are prohibited.",
          "Room conduct: room IDs and passwords must not be shared with unauthorised players. Teams must join the correct lobby on time.",
          "Device and network: players are responsible for their devices, battery, game updates and internet connection.",
          "Match integrity: players must not exploit bugs, stream-snipe, intentionally manipulate results or disrupt matches.",
          "Disputes: only the team captain may raise a dispute with the match officials, supported by available evidence.",
          "Penalties: organisers may issue warnings, deduct points or disqualify a team for rule violations. Organiser decisions on match administration are final."
        ]
      },
      {
        "slug": "valorant-championship",
        "name": "Valorant",
        "kind": "2v2 Swiftplay on PC",
        "tier": "Tier 1",
        "hook": "May the best aim win, because excuses won't count.",
        "facts": [
          "2 players per team (24 participants in total)",
          "12 teams",
          "4 hours in total, 10 minutes per match"
        ],
        "about": "Welcome to Valorant: a competitive 2v2 PC VALORANT Swiftplay tournament where teams battle through strategy, teamwork and unexpected challenges.\n\nEvery team begins with 50 HP. Challenge Cards introduce advantages, disadvantages and unexpected twists.\n\nScoring: starting HP is 50 per team. Remaining HP carries forward into subsequent matches. Challenge Cards bring special advantages and disadvantages.",
        "rules": [
          "Team format: each team must consist of two players.",
          "Game format: all matches use private 2v2 Swiftplay lobbies.",
          "Starting HP: every team starts with 50 HP.",
          "HP system: remaining HP carries forward across matches.",
          "Challenge Cards: cards must be used only as instructed.",
          "Card restrictions: exchanging or duplicating cards is prohibited.",
          "Fair play: cheating, exploiting bugs or unsportsmanlike behaviour results in disqualification."
        ],
        "podium": 2
      },
      {
        "slug": "asphalt-racing-tournament",
        "name": "Asphalt",
        "kind": "racing on PS5",
        "tier": "Tier 2",
        "hook": "Let's see who's a racer and who's just pressing buttons.",
        "facts": [
          "individual",
          "16 players, cap: open",
          "4 players per race",
          "2 hours"
        ],
        "about": "Welcome to our Racing Track: a competitive Asphalt Legends racing tournament on PS5 where 16 players compete in high-speed races, with the top performers advancing through each stage until the tournament winner is decided.\n\nFour players compete in each race. The bottom 2 players of each race are eliminated, while the top 2 advance.\n\nRounds: Round 1: Qualifiers · Round 2: Semi-finals · Round 3: Finals.\n\nScoring: the top 2 players of each race advance to the next stage. The final race determines the tournament winner and runner-up.",
        "rules": [
          "Player identification: every player will be assigned a letter name.",
          "Matchups: chits will be drawn to decide race matchups.",
          "Fair play: cheating, intentional disruption or unsportsmanlike behaviour may result in disqualification.",
          "Race settings: the organiser-approved car, track and race settings must be followed by all participants."
        ],
        "podium": 2
      },
      {
        "slug": "mortal-kombat",
        "name": "Mortal Kombat",
        "kind": "fighting game",
        "tier": "Tier 2",
        "hook": "May your combos hit hard and your KOs hit harder!",
        "facts": [
          "individual",
          "16 players, cap: open",
          "4 players per match",
          "2 hours"
        ],
        "about": "Welcome to the Fighting Arena: a competitive Mortal Kombat gaming tournament where 16 players battle through elimination rounds for a place on the podium.\n\nPlayers are assigned an alphabet letter for identification. Opponents are decided through a chit draw.\n\nRounds: Round 1 · Round 2 · Round 3.\n\nScoring: progression is based on match placement. The top 2 qualify for the next round; the bottom 2 are eliminated. The finalists determine the 1st and 2nd positions.",
        "rules": [
          "Opponents will be selected randomly through chits.",
          "Each match will have 4 players.",
          "The top 2 players advance; the bottom 2 are eliminated.",
          "Participants must follow the event coordinators' instructions and maintain fair play."
        ],
        "podium": 2
      }
    ]
  }
};
