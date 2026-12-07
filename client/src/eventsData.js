// client/src/eventsData.js
// Every event on the Events page: its category, tier, rules and points. Source: BROCHURE_1.pdf.
// To change a rule or a line of text, edit it here and rebuild. Nothing else needs touching.
//
// The server reads this file too (server/src/routes/students.js) to check which events a student
// can register for, so keep it plain data: no imports, no JSX.
//   slug     the event's short id, used in the address (?c=management&g=supernova) and in the database
//   hook     the one friendly line shown on the card and at the top of the pop-up
//   facts    team size, entry cap and time, as printed in the brochure
//   podium   2 when the brochure lists only a 1st and 2nd place (otherwise 1st, 2nd and 3rd)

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

export const CATEGORIES = {
  "management": {
    "label": "Management",
    "color": "blue",
    "tag": "Mysteries, markets and mind games",
    "intro": "Ten events for people who like to out-think the room: a murder to solve, a market to win, bluffs to call and a treasure hunt across Worli.",
    "events": [
      {
        "slug": "beyond-the-canvas",
        "name": "Beyond the Canvas",
        "kind": "face and T-shirt painting",
        "tier": "Tier 2",
        "hook": "Half a face, half a T-shirt, one story. You have two hours to make them meet.",
        "facts": [
          "team of 2 (1 model + 1 artist)",
          "open cap",
          "2 hours"
        ],
        "about": "One artwork across two surfaces: the left side of the face and the right side of the T-shirt (and the reverse) must join into one story on eclipse and rebirth. Judged on theme interpretation, creativity and originality, integration between face and T-shirt, artistic execution and overall presentation.",
        "rules": [
          "The artwork must clearly reflect the Eclipse and Renaissance theme, and face and T-shirt must work as one concept.",
          "Only skin-safe, non-toxic cosmetic face paint on skin. Acrylic, poster, fabric, oil or craft paint must never touch skin.",
          "Teams bring all their materials. Team Tremor supplies only 1 plain white T-shirt.",
          "Keep your area clean and report spills or damage.",
          "Present the finished face and T-shirt together before the event ends.",
          "Judges' decision is final. Team Tremor may change rules with the agreement of all participating teams."
        ]
      },
      {
        "slug": "supernova",
        "name": "Supernova",
        "kind": "murder mystery",
        "tier": "Tier 1",
        "hook": "Someone is dead and six people had a reason. Work out who did it, and how, before time runs out.",
        "facts": [
          "team of 2",
          "10 teams",
          "2.5 hours"
        ],
        "about": "A murder, six suspects, each with a motive. Teams search the venue for evidence, question suspects and build a case naming the killer, the method and the motive. Rounds: The Scene, The Investigation, The Accusation, then The Reveal.",
        "rules": [
          "Exactly two players, both present from briefing to final reveal.",
          "Examine evidence where you find it; do not damage, hide or remove it. Hiding evidence from another team means disqualification.",
          "No phones to look up answers or contact anyone. No help or signals from the audience or other teams.",
          "Tampering with evidence or props, copying another team's findings or distracting other teams means immediate disqualification.",
          "One written accusation per team; it cannot be changed after submission.",
          "The Game Master's call is final. Leaving before the reveal without permission may affect podium eligibility."
        ]
      },
      {
        "slug": "bluff-bullet",
        "name": "Bluff & Bullet",
        "tier": "Tier 1",
        "hook": "Twenty players, a handful of lives and nobody telling the truth. Keep a straight face.",
        "facts": [
          "individual",
          "20 players",
          "3 hours"
        ],
        "about": "A psychological elimination game of bluffing, social deduction and risk, played in escalating stages where players manage their lives and use items.",
        "rules": [
          "All 20 players report on time for the briefing and stay through their active rounds until eliminated or finished.",
          "Phones and smartwatches switched off or kept away. No hints, hand signals or help from spectators or eliminated players.",
          "Aggression, physical intimidation, peeking at opponents' hands or items, or disrupting a table means immediate removal.",
          "The Game Master and organising team decide all disputes; a call is final."
        ]
      },
      {
        "slug": "merchant-s-gambit",
        "name": "Merchant's Gambit",
        "tier": "Tier 1",
        "hook": "Everyone starts with the same purse. Finish the voyage richer than the rest.",
        "facts": [
          "team of 2",
          "8 teams",
          "2 hours"
        ],
        "about": "A maritime trading and market simulation in three phases. Each merchant house starts with fixed capital. Podium goes by final wealth: highest is 1st, second-highest is 2nd, third-highest is 3rd.",
        "rules": [
          "Exactly two players, present from briefing to the official reveal of results.",
          "Stay within the financial limits and framework set by the organisers.",
          "Trades, investments and auctions follow rules revealed on the day.",
          "Outside help, or trying to manipulate or exploit the game, can bring penalties or disqualification.",
          "The organisers may add rules or changes. Their decisions on gameplay and final valuations are binding."
        ]
      },
      {
        "slug": "sackstorm",
        "name": "Sackstorm",
        "tier": "Tier 1",
        "hook": "Grab sacks, steal sacks, hold your ground. Every round changes the rules.",
        "facts": [
          "team of 2",
          "8 teams",
          "2 hours"
        ],
        "about": "Sack collection, stealing and territory control over 3 rounds. Teams are eliminated as rounds pass, and each round has its own twist.",
        "rules": [
          "Exactly two participants per team, following the organisers' instructions.",
          "No pushing, fighting or snatching sacks from another player's hands.",
          "No tampering with game materials or interfering with other teams. Organisers verify all collected sacks before counting. Unfair play means a penalty or disqualification.",
          "A team eliminated in a round cannot play the next one; organisers announce eliminations after each round.",
          "Organisers' decisions on penalties, elimination and final results are binding."
        ]
      },
      {
        "slug": "shadow-hunters",
        "name": "Shadow Hunters",
        "tier": "Flagship",
        "hook": "Three hunters, seven shadows and a playing field that refuses to stay still.",
        "facts": [
          "individual",
          "10 players",
          "2 hours"
        ],
        "about": "Three hunters chase and seven shadows run. A caught shadow is out. The play area shifts during the game, and the full plan is revealed only on the day.",
        "rules": [
          "Every player enters alone. Hunters and shadows cannot work together or share information.",
          "Roles are announced at the briefing and cannot be swapped.",
          "A caught shadow is out and returns to the base point at once.",
          "No pushing, pulling or rough play. Follow traffic and road laws.",
          "Stay inside the announced play area. Classrooms, offices, washrooms and restricted areas are off limits.",
          "No phone needed; volunteers handle all game devices and must be obeyed.",
          "No tips, signals or help from friends, spectators or players already out. The Game Master's call is final."
        ]
      },
      {
        "slug": "point-break",
        "name": "Point Break",
        "kind": "table tennis, singles",
        "tier": "Tier 2",
        "hook": "One table, one opponent at a time. Win and you stay, lose and you sit down.",
        "facts": [
          "individual",
          "open cap",
          "3 hours"
        ],
        "about": "Open knockout: the winner of each match moves on, the loser is out.",
        "rules": [
          "Semi-final losers play for third place. If entries are not a power of two, organisers give byes at random.",
          "A coin toss before each match decides who serves or receives first, or which end to start at. Players change ends after every game, and in the deciding game when the first player reaches 5 points.",
          "General table tennis rules apply. Up to 1 minute of warm-up.",
          "Abusive language, deliberate delays, damaging equipment or interfering with other matches can mean a warning, loss of a point or disqualification.",
          "An injured player may take a break of up to 5 minutes; if they cannot continue, the opponent wins."
        ]
      },
      {
        "slug": "the-renaissance-of-betrayal",
        "name": "The Renaissance of Betrayal",
        "tier": "Tier 2",
        "hook": "Make friends, make deals, then decide who you betray first.",
        "facts": [
          "team of 2 from the same contingent",
          "8 teams",
          "1.5 hours"
        ],
        "about": "Teams build alliances, negotiate and make promises, with shifting loyalties. Rounds: First Impression, Devil's Deal, The Scripted Betrayal.",
        "rules": [
          "Exactly two players from one contingent, present and active in every round.",
          "Negotiations stay civil: no personal attacks, intimidation, physical interference or derogatory remarks.",
          "No phones, smart devices or outside resources in active rounds unless permitted.",
          "No help or signals from the audience.",
          "The organising committee and Game Masters decide rulings, tie-breakers and eliminations; calls are final.",
          "Eliminated teams stay at the venue until the event ends and winners are announced."
        ]
      },
      {
        "slug": "the-survivors",
        "name": "The Survivors",
        "tier": "Tier 2",
        "hook": "Sixteen of you start. Each round thins the crowd until one is left standing.",
        "facts": [
          "individual",
          "16 players",
          "2 hours"
        ],
        "about": "Rounds of challenges testing teamwork, observation, deception, strategy and decisions, with eliminations along the way. Rounds: The Silent Threat, Death and Life, The Maze, King of the Arena.",
        "rules": [
          "Listen to the host's rules before each game and stay in the play area unless allowed to leave.",
          "The host's and volunteers' decisions are final; raise disputes respectfully.",
          "No cheating, tampering with game materials or disrupting others. No phones or outside help during a round.",
          "Play safely. Damage to materials or venue property may mean disqualification."
        ]
      },
      {
        "slug": "the-lost-city-of-code",
        "name": "The Lost City of Code",
        "kind": "treasure hunt",
        "tier": "Tier 1",
        "hook": "Follow the clues across Worli as a team of four. The clock never stops.",
        "facts": [
          "team of 4",
          "8 teams",
          "2.5 hours"
        ],
        "about": "A clue-led treasure hunt across Worli. Each stop is a new challenge. Scoring is both time-based and point-based, and each team's total completion time is recorded.",
        "rules": [
          "Exactly 4 participants, staying together through every location.",
          "One player per team may use a phone, only for Google Maps. No searching for answers, no AI tools, no contacting anyone, and no calling a teammate.",
          "Solve clues on your own. Do not damage, remove or tamper with clues or materials. Do not share answers.",
          "Rule violations can bring time penalties or disqualification.",
          "Respect public property, businesses and the public. No pushing, fighting or disturbing other teams.",
          "Follow organisers and volunteers; their decisions on penalties, disqualification and results are binding."
        ]
      }
    ]
  },
  "cultural": {
    "label": "Cultural",
    "color": "pink",
    "tag": "Music, dance and the ramp",
    "intro": "Four stages for singers, dancers, DJs and models. Every event starts online: you send a video through the Google Form we share, and the shortlisted teams perform live in the final.",
    "events": [
      {
        "slug": "the-rebirth-reveal",
        "name": "The Rebirth Reveal",
        "kind": "fashion",
        "tier": "Flagship",
        "hook": "One colour, one emotion and one walk from eclipse to rebirth.",
        "facts": [
          "team of 10–12",
          "open cap",
          "4–6 minutes per team, plus 1 minute for setup, entry and exit"
        ],
        "about": "Each team walks in one colour and one emotion, and the walk, music and styling carry the journey from eclipse to rebirth. Rounds: online round (theme open), then the final showcase. Judged on theme interpretation, styling and creativity, ramp presence and AV synergy, and crowd engagement.",
        "rules": [
          "Each look is built around one colour and one emotion, and is complete before stepping on stage.",
          "Finish the walk inside the slot announced at the briefing; overrunning may affect scores.",
          "Soundtracks go in before the announced deadline. Teams walk only to their approved track.",
          "Copying another team's concept, interfering with outfits or props, or disrupting a performance means immediate disqualification.",
          "Judges' call is final. Teams stay until results are announced; leaving early without permission may affect podium eligibility."
        ]
      },
      {
        "slug": "voices-unplugged",
        "name": "Voices Unplugged",
        "kind": "acoustic group singing",
        "tier": "Tier 1",
        "hook": "Pick an artist you love and turn their songs into one acoustic tribute.",
        "facts": [
          "3–5 members per CC",
          "performance 4–6 minutes, setup and soundcheck 3–5 minutes"
        ],
        "about": "One live, continuous acoustic mashup dedicated to a single artist or band, joining songs strictly from that artist's discography. Rounds: online round, then direct finals. Judged on mashup execution and tribute arrangement, quality of instrumentals, vocal performance and crowd engagement.",
        "rules": [
          "Round 1: a set of at most 3 minutes through the Google Form; theme open.",
          "At most 5 members including backstage helpers: 1 percussionist, 1 guitarist, the rest vocalists. Teams arrange their own backstage support.",
          "The mashup comes from one artist or band only; mixing artists means negative marking.",
          "Team Tremor provides mics and audio cables. Teams bring their own acoustic instruments (guitars, cajon or hand percussion). Electric instruments and backing tracks are prohibited.",
          "Stay inside the 4–6 minute performance and 3–5 minute setup windows or face negative marking.",
          "Arrangements must be original; copied arrangements mean negative marking.",
          "Misbehaviour toward judges, hosts, volunteers or other teams means negative marking or disqualification. No vulgarity, obscenity, hate speech or profanity; change explicit lyrics beforehand."
        ]
      },
      {
        "slug": "wrath-of-wav",
        "name": "Wrath of .WAV",
        "kind": "DJ battle",
        "tier": "Tier 1",
        "hook": "Ten minutes on the decks, from dark techno to bright phonk. Make the floor move.",
        "facts": [
          "open cap",
          "1 DJ per CC in the final",
          "8–10 minutes per DJ, strict maximum 10"
        ],
        "about": "A live DJ battle. Genres run from EDM and techno (the eclipse, dark side) to house, afro, Spanish and Brazilian phonk (the bright, rebirth side). Every set needs at least one clearly audible loop and 5 seconds of live scratching. Rounds: online round, then direct finals. Judged on track selection, genre compatibility and fusion, live creativity and crowd engagement.",
        "rules": [
          "Round 1: a DJ set of at most 3 minutes through the Google Form; theme open.",
          "Pre-recorded sets are prohibited; everything is mixed live.",
          "Explicit content must follow college fest guidelines. No vulgarity or obscenity before, during or after the set.",
          "Going over the maximum duration means negative marking.",
          "Misbehaviour toward Team Tremor, judges, hosts or participants may mean direct disqualification.",
          "Hate speech or actions against any person, group, Team Tremor, hosts, judges, religion, caste or culture may mean negative marking or direct disqualification."
        ]
      },
      {
        "slug": "summer-renaissance",
        "name": "Summer Renaissance",
        "kind": "group dance",
        "tier": "Tier 1",
        "hook": "Full-energy choreography, then five seconds of perfect stillness. Nail the freeze.",
        "facts": [
          "6–8 members per CC including backstage helpers",
          "performance 4–6 minutes, stage setup and clearance 1–2 minutes"
        ],
        "about": "A prepared open-style routine with a compulsory 5-second \"Totality Freeze\": a complex formation or mid-air stunt held perfectly still with a matching audio pause or slow-motion effect, then straight back into full-energy choreography. Rounds: online round (a set of at most 5 minutes, theme open), then direct finals. Judged on the Totality Freeze, choreography and creativity, energy and stage presence, song selection and mixing, and synchronisation.",
        "rules": [
          "6 to 8 members including backstage helpers; crews arrange their own backstage support.",
          "Leaving out the Totality Freeze means heavy negative marking.",
          "Keep to the 4–6 minute performance and 1–2 minute clearance windows.",
          "Tracks are sent as MP3 five days before the event. No phone or AUX playback on stage. Only clean or radio edits; no vulgarity, obscenity, profanity or hate speech.",
          "No liquids, confetti or heavy props that create stage hazards."
        ]
      }
    ]
  },
  "sports": {
    "label": "Sports",
    "color": "green",
    "tag": "Courts, fields and the track",
    "intro": "Seven events on courts, fields and the track, with cricket and football as the Flagships. Some matches ask for a black and a white T-shirt with no college name on them, so check the rules before you pack. Match details are shared on the day.",
    "events": [
      {
        "slug": "rally-raiders",
        "name": "Rally Raiders",
        "kind": "pickleball, doubles",
        "tier": "Tier 1",
        "hook": "Pickleball doubles with a partner from another college. Find your rhythm fast.",
        "facts": [
          "team of 2",
          "12 teams"
        ],
        "about": "Pairs from different colleges play across the net. Rounds: league phase, semi-finals, final. The points table and full match briefing are shared on the event day.",
        "rules": [
          "Scoring: rally scoring, so every rally wins a point whichever side served. Games go to 15 and must be won by 2. One golden point decides a tied game.",
          "Serves are underhand and hit diagonally. The non-volley zone (the kitchen) must be respected: no volleys from inside it.",
          "The referee settles every call. Only the playing pair may raise a dispute during a match. The scorer's sheet is the official score.",
          "Carry 1 black and 1 white T-shirt."
        ]
      },
      {
        "slug": "six-mania",
        "name": "Six Mania",
        "kind": "cricket",
        "tier": "Flagship",
        "hook": "Five overs an innings and sixteen colleges. There is no time for a slow start.",
        "facts": [
          "16 colleges",
          "at least 7 players, 5 boys and 2 girls",
          "5 overs per innings"
        ],
        "about": "Rounds: round of 16, quarter-finals, semi-finals, bronze match, final.",
        "rules": [
          "Girls must be in the playing side in every match. One girl must bowl one over and the other must bat first.",
          "Standard cricket rules. Each bowler bowls at most 1 over in a match.",
          "A tied match goes to a Super Over. If that also ties, the organisers announce the deciding method before the tournament.",
          "The umpire's decision is final. Only the captain may ask the umpire for clarification. Official scorers' records are final.",
          "Bring your own bats, no rubber bats, subject to organiser approval. The college provides the rest.",
          "Carry 1 black and 1 white T-shirt."
        ]
      },
      {
        "slug": "bend-it-like-bekham",
        "name": "Bend It Like Bekham",
        "kind": "football",
        "tier": "Flagship",
        "hook": "Six-a-side football, straight knockout. One bad game and you are out.",
        "facts": [
          "16 teams",
          "8 players per team: 6 on the field including the goalkeeper, plus 2 substitutes"
        ],
        "about": "Straight knockout. Rounds: round of 16, quarter-finals, semi-finals, bronze match, final.",
        "rules": [
          "One boys' team per contingent. Mixed teams are not allowed.",
          "Round of 16 and quarter-finals last 15 minutes (7 minutes a half, 1 minute break). Semi-finals, bronze match and final last 20 minutes (9 minutes a half, 2 minute break).",
          "Rolling substitutions are allowed with the referee's permission.",
          "A draw goes to a penalty shootout of 5 kicks per team.",
          "Standard football rules; the referee decides fouls, handballs, free kicks and penalties.",
          "Yellow and red cards are issued for misconduct. A player sent off with a red card cannot be replaced in that match.",
          "Carry 1 black and 1 white T-shirt."
        ]
      },
      {
        "slug": "catch-me-if-you-can",
        "name": "Catch Me If You Can",
        "kind": "kho-kho",
        "tier": "Tier 1",
        "hook": "Kho-kho the way you played it in school, only faster and louder.",
        "facts": [
          "open cap",
          "8 players per team, all from the same college"
        ],
        "about": "Straight knockout; losing teams are out.",
        "rules": [
          "Each match has 2 innings of 2 turns of 5 minutes per team, with a 2 minute interval between innings.",
          "A tie is settled with extra 3-minute turns until there is a winner.",
          "The referee's decision is final. Only the captain may approach officials.",
          "Misconduct, deliberate obstruction or unsporting behaviour may bring penalties or disqualification.",
          "Carry 1 black and 1 white T-shirt."
        ]
      },
      {
        "slug": "dodge-the-odds",
        "name": "Dodge the Odds",
        "kind": "dodgeball",
        "tier": "Tier 1",
        "hook": "Throw hard, duck harder. Eight teams, four rounds.",
        "facts": [
          "team of 8",
          "8 teams"
        ],
        "about": "Rounds: quarter-finals, semi-finals, bronze match, final.",
        "rules": [
          "Each team starts with 8 players on court and eliminates opponents by hitting them with the ball.",
          "A player is out if hit below the shoulders by a live thrown ball. Catching a live throw eliminates the thrower and usually lets an eliminated teammate return.",
          "Stay inside the court. Stepping out to dodge a throw or gain an advantage means elimination.",
          "A match lasts at most 10 minutes; the team with more players left wins. If one team is fully eliminated earlier, the other wins at once.",
          "Registered substitutes may play for an injury or other approved reason, with officials' approval.",
          "The referee's decision is final. Only the captain may ask for clarification."
        ]
      },
      {
        "slug": "speed-demons",
        "name": "Speed Demons",
        "kind": "athletics",
        "tier": "Tier 1",
        "hook": "Fifty metres or a hundred. Just you, your lane and the finish line.",
        "facts": [
          "individual",
          "at most 2 per college in each category"
        ],
        "about": "Two sprints, 50 m and 100 m, each run separately for boys and girls, so there are four podiums. A student may enter one or both sprints but must register separately for each.",
        "rules": [
          "Starting before the official signal means disqualification.",
          "Stay in your lane. Interfering with or blocking another runner means disqualification.",
          "Report to the track before your race; arriving late may mean disqualification.",
          "No metal spikes or studs; normal sports shoes only.",
          "Officials' decisions on starts, finishes, timing and disqualification are final.",
          "Carry 1 black and 1 white T-shirt."
        ]
      },
      {
        "slug": "battle-of-titans",
        "name": "Battle of Titans",
        "kind": "tug of war",
        "tier": "Tier 1",
        "hook": "Eight of you on one rope, pulling in one direction. Hold on.",
        "facts": [
          "team of 8",
          "8 teams"
        ],
        "about": "Rounds: quarter-finals, semi-finals, bronze match, final.",
        "rules": [
          "Each match is best of three; the first team to win 2 rounds advances.",
          "Teams start behind their markers and pull only after the referee's signal.",
          "No sitting or lying down while pulling. No wrapping the rope around any body part. No deliberately letting go of the rope to obstruct opponents.",
          "No outside help.",
          "Report to the playing area before your match; failing to do so may give opponents a walkover.",
          "The referee's decision is final. Only the captain may ask for clarification.",
          "Carry 1 black and 1 white T-shirt."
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
        "tier": "Tier 1",
        "hook": "Drop in with your squad across three maps. Where you finish and who you take down both count.",
        "facts": [
          "squad of 4 plus a nominated captain",
          "8 college teams (proposed), 32 players",
          "3 hours, team check-in 30 minutes before the first match"
        ],
        "about": "Custom-room battle royale over 3 matches on 3 maps: Rondo, Erangle, Miramar. Match points are given for placement and for eliminations; the squad with the highest cumulative score in the final stage is champion.",
        "rules": [
          "Each college team has 4 registered players and one captain, and plays for the college it registered under.",
          "All matches are in organiser-made custom rooms with settings announced before the event.",
          "Hacks, scripts, modified clients, emulators (unless explicitly allowed), teaming and any unfair advantage are prohibited.",
          "Room IDs and passwords are not shared with unauthorised players. Teams join the right lobby on time.",
          "Players are responsible for their devices, battery, game updates and internet connection.",
          "No exploiting bugs, stream-sniping, manipulating results or disrupting matches.",
          "Only the captain may raise a dispute with match officials, with evidence.",
          "Organisers may warn, deduct points or disqualify a team. Their decisions on match administration are final."
        ]
      },
      {
        "slug": "valorant-championship",
        "name": "Valorant Championship",
        "tier": "Tier 1",
        "hook": "2v2 Swiftplay where every lost fight costs HP you never get back.",
        "facts": [
          "team of 2",
          "12 teams, 24 players",
          "4 hours in total, 10 minutes per match"
        ],
        "about": "A 2v2 Swiftplay tournament in private lobbies. Every team starts with 50 HP, and remaining HP carries into later matches. Challenge Cards bring advantages, disadvantages and twists.",
        "rules": [
          "Each team has exactly two players.",
          "Cards are used only as instructed. Exchanging or duplicating cards is prohibited.",
          "Cheating, exploiting bugs or unsportsmanlike behaviour means disqualification."
        ],
        "podium": 2
      },
      {
        "slug": "asphalt-racing-tournament",
        "name": "Asphalt Racing Tournament",
        "tier": "Tier 2",
        "hook": "Four racers per race and only two go through. Hold your line to the final.",
        "facts": [
          "individual",
          "16 players, open cap",
          "2 hours"
        ],
        "about": "Asphalt Legends races of 4 players. The top 2 of each race advance and the bottom 2 are out. Rounds: qualifiers, semi-finals, finals. The final race decides the winner and runner-up.",
        "rules": [
          "Every player is given a letter name, and chits decide who races whom.",
          "Everyone uses the organiser-approved car, track and race settings.",
          "Cheating, deliberately disrupting a race or unsportsmanlike behaviour may mean disqualification."
        ],
        "podium": 2
      },
      {
        "slug": "mortal-kombat",
        "name": "Mortal Kombat",
        "tier": "Tier 2",
        "hook": "Four fighters per match, two move on. Finish it.",
        "facts": [
          "individual",
          "16 players, open cap",
          "2 hours"
        ],
        "about": "Matches of 4 players over 3 rounds. The top 2 of each match advance and the bottom 2 are out. The finalists decide 1st and 2nd place.",
        "rules": [
          "Players are given a letter for identification, and chits decide opponents at random.",
          "Follow the event coordinators' instructions and play fair."
        ],
        "podium": 2
      }
    ]
  }
};