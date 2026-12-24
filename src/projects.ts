export type Shot = { id: string; w: number; h: number; cap: string }

export type Project = {
  id: string
  name: string
  kind: string
  line: string
  fact?: string
  why: string
  does: string[]
  how: string
  stack: string[]
  note?: string
  links: { label: string; href: string }[]
  shots: Shot[]
  /** Card frame, and the text on it. */
  frame: string
  ink: string
  /** Its name in two halves, set huge in the sky on both sides of its card. */
  sky: [string, string]
}

const wide = { w: 3840, h: 2400 }
const sat = { w: 3800, h: 2375 }

export const projects: Project[] = [
  {
    id: 'sat',
    name: 'One for All SAT',
    kind: 'Web app, live',
    line: 'A free practice app for the digital SAT.',
    fact: '200+ students practise on it.',
    why: 'I wanted students to be able to prepare for the SAT for free, in an app that feels like the real Bluebook test, so test day feels familiar.',
    does: [
      '2,100+ questions, each with a step-by-step solution',
      'Full timed tests that adapt like the real one and end in a 400–1600 score',
      'Hard questions tell you the trap they set',
      'A real Desmos calculator beside the Math questions',
      'Live 1v1 battles against another student',
      'Light, Dark and Minecraft-style themes',
    ],
    how: 'I designed and built it alone. The pages are React and TypeScript. Accounts, scores and battles run on Cloudflare Workers with a D1 database.',
    stack: ['React', 'TypeScript', 'Vite', 'Cloudflare Workers', 'D1'],
    note: 'The student and scores in these pictures are made up.',
    links: [{ label: 'Open oneforallsat.com', href: 'https://oneforallsat.com' }],
    shots: [
      { id: 'sat-1', ...sat, cap: 'Home in the Minecraft-style theme. The sky, grass and dirt are drawn in code.' },
      { id: 'sat-2', ...sat, cap: 'The same page in Dark, for studying at night.' },
      { id: 'sat-3', ...sat, cap: 'A practice question.' },
      { id: 'sat-4', ...sat, cap: 'The score report after a full test.' },
      { id: 'sat-5', ...sat, cap: 'The leaderboard. Nicknames only.' },
    ],
    frame: '#12506B',
    ink: '#FFF6E0',
    sky: ['ONE FOR', 'ALL SAT'],
  },
  {
    id: 'eyeside',
    name: 'EyeSide',
    kind: 'Hackathon build, Banao Express 2026',
    line: 'A talking guide for people who can’t see. It opens from a WhatsApp link.',
    why: 'Millions of people in Pakistan live with blindness or low vision. The apps that could help need an install and an account, few of them speak Urdu, and they don’t know our bank notes or medicines. With EyeSide, someone in the family sends one link and it starts talking.',
    does: [
      'Says what is ahead, which side it is on and how far, in Urdu or English',
      'Vibrates more as you get closer',
      'Describe: tells you about the scene in front of you',
      'Read: reads bank notes, medicines and signs aloud',
      'Works by voice, and with TalkBack',
      'Live guidance keeps working offline',
    ],
    how: 'Object detection runs on the phone itself, about three times a second, with TensorFlow.js. Describe and Read use Gemini. I built it in a 72-hour buildathon.',
    stack: ['React', 'TypeScript', 'TensorFlow.js', 'Gemini'],
    note: 'It never replaces a cane or a guide.',
    links: [
      { label: 'Open EyeSide', href: 'https://eyeside-six.vercel.app' },
      { label: 'Code', href: 'https://github.com/dev-flowstate/eyeside' },
    ],
    shots: [
      { id: 'eyeside-1', ...wide, cap: 'The start page is mostly one button, because the person tapping it may not see it.' },
      { id: 'eyeside-2', ...wide, cap: 'The cover.' },
      { id: 'eyeside-4', w: 1080, h: 1440, cap: 'On a phone, in Urdu and English.' },
      { id: 'eyeside-3', w: 1076, h: 1435, cap: 'Guiding: Describe, Read and Pause, each as big as it can be.' },
    ],
    frame: '#0C0C0C',
    ink: '#FFE04D',
    sky: ['EYE', 'SIDE'],
  },
  {
    id: 'bloodpk',
    name: 'BloodPk',
    kind: 'Web platform, live',
    line: 'Finds verified blood donors in your city.',
    why: 'When someone needs blood, the family is scared and in a hurry. They should know where to tap without reading a paragraph, and be able to trust the person they reach.',
    does: [
      'Two clear paths: Find a Donor or Become a Donor',
      'Search by city and blood type',
      'A donor’s contact details are shared only with their consent',
      'The leaderboard counts only donations an admin has checked',
      'Hospital and blood bank directories',
    ],
    how: 'Next.js and TypeScript, with Prisma and a PostgreSQL database. One red, plenty of white, and plain words instead of fine print.',
    stack: ['Next.js', 'TypeScript', 'Prisma', 'PostgreSQL'],
    note: 'BloodPk brings people together. Medical decisions stay with doctors.',
    links: [{ label: 'Open bloodpk.com', href: 'https://www.bloodpk.com' }],
    shots: [
      { id: 'bloodpk-1', ...wide, cap: 'The first screen has two choices.' },
      { id: 'bloodpk-2', ...wide, cap: 'How it works, and why people can trust it.' },
      { id: 'bloodpk-3', ...wide, cap: 'One account can donate, ask for blood, or both.' },
    ],
    frame: '#D3122E',
    ink: '#FFFFFF',
    sky: ['BLOOD', 'PK'],
  },
  {
    id: 'fog',
    name: 'AI Fog Vision',
    kind: 'Hackathon build, Banao Express 2026',
    line: 'Helps you see the road through fog and smog.',
    why: 'Winter fog and smog make the roads here dangerous. I wanted to see how much of the road a normal camera could bring back.',
    does: [
      'Clears haze from a photo, a video or a live camera',
      'Marks the edges of the lane and says how sure it is',
      'Spots cars, people and bikes',
      'Rates how bad the fog is',
      'Slide between before and after',
    ],
    how: 'The haze removal and lane finding are classic computer vision, and the object detection is YOLO11n. Next.js in front, Python and FastAPI behind it, with 85 automatic tests.',
    stack: ['Next.js', 'Python', 'FastAPI', 'OpenCV', 'YOLO11n'],
    note: 'It is an aid to look at, not a certified safety system. It never steers or brakes. The analysis runs on my own computer, so it is only switched on for demos.',
    links: [
      { label: 'Open AI Fog Vision', href: 'https://ai-fog-vision.vercel.app' },
      { label: 'Code', href: 'https://github.com/dev-flowstate/ai-fog-vision' },
    ],
    shots: [
      { id: 'fog-1', ...wide, cap: 'Drag the line to see the road with and without the fog. This scene is computer-made.' },
      { id: 'fog-2', ...wide, cap: 'One picture, before and after, and how sure it is about each edge of the lane.' },
      { id: 'fog-3', w: 1920, h: 1080, cap: 'The live camera page.' },
    ],
    frame: '#C9FF2E',
    ink: '#10131A',
    sky: ['FOG', 'VISION'],
  },
  {
    id: 'water',
    name: 'Team Water',
    kind: 'Web and Android app, with a non-profit',
    line: 'Finds the nearest working water filtration plant in Faisalabad.',
    why: 'Knowing there is a filtration plant somewhere is not enough. People need the one that is close, open and clean. Most people in Faisalabad read Urdu first, so the whole app works in Urdu too.',
    does: [
      'Search by area in English, Urdu or Roman Urdu',
      'Shows the distance, the travel time and the way there',
      'Every page flips to right-to-left Urdu',
      'Report a closed or dirty plant, then track the report',
      'A dashboard where the non-profit checks reports and updates plants',
    ],
    how: 'It began as a hackathon project in September 2026. Node.js, SQLite and OpenStreetMap, with an Android app made from the same site.',
    stack: ['Node.js', 'SQLite', 'OpenStreetMap', 'Capacitor'],
    note: 'The water-quality values are sample data, not real tests.',
    links: [
      { label: 'Open Team Water', href: 'https://team-water.vercel.app' },
      { label: 'Code', href: 'https://github.com/dev-flowstate/TeamWater' },
    ],
    shots: [
      { id: 'water-2', ...wide, cap: 'Home in Urdu. The picture and the layout mirror too.' },
      { id: 'water-1', ...wide, cap: 'Home in English.' },
      { id: 'water-4', w: 2400, h: 1500, cap: 'The map in Urdu, one plant at a time.' },
      { id: 'water-3', w: 2400, h: 1500, cap: 'The same plant in English.' },
    ],
    frame: '#1F44D6',
    ink: '#FFFFFF',
    sky: ['TEAM', 'WATER'],
  },
  {
    id: 'lahore',
    name: 'Lahore ki Sair',
    kind: 'Class project, 3D map',
    line: 'A trip around Lahore that you play on a 3D map.',
    why: 'For a class project on Lahore, I turned the city into a trip: go to a place, collect its stamp, and keep the album at the end.',
    does: [
      '14 places to visit, each with a postage stamp to collect',
      'Day, dusk and night over the whole city',
      'Photos and notes for every stop',
      'A magazine-style album to flip through',
      'Drawn like Pakistani truck art',
    ],
    how: 'React and three.js, on top of OpenStreetMap data.',
    stack: ['React', 'three.js', 'OpenStreetMap', 'Cloudflare Workers'],
    links: [{ label: 'Take the trip', href: 'https://lahore-ki-sair.one-for-all-sat-worker.workers.dev' }],
    shots: [
      { id: 'lahore-1', ...wide, cap: 'The whole trip by day. Drawn tiles stand in for the photos here.' },
      { id: 'lahore-2', ...wide, cap: 'Closer in, over the old city.' },
      { id: 'lahore-3', ...wide, cap: 'The same streets at night.' },
    ],
    frame: '#F23D86',
    ink: '#FFF4CF',
    sky: ['LAHORE', 'KI SAIR'],
  },
  {
    id: 'pos',
    name: 'Perfume Shop POS',
    kind: 'Windows app, for AR Fragrances',
    line: 'A till and stock system for a perfume shop. It needs no internet.',
    why: 'A perfume shop sells by the millilitre. One bulk bottle fills 3, 6, 12 and 50 ml ones, and each size needs its own count. AR Fragrances needed a till that understands that.',
    does: [
      'Sells attar by the ml, with separate stock for every bottle size',
      'Prints thermal and A4 receipts',
      'Works out the real profit from average cost',
      'Keeps a record of every refund',
      'Backs itself up every day, and updates never touch the shop’s data',
    ],
    how: 'Electron, React and SQLite, shipped as a Windows installer. Everything stays on the shop’s own computer.',
    stack: ['Electron', 'React', 'SQLite'],
    note: 'The numbers in these pictures are demo data.',
    links: [{ label: 'Code', href: 'https://github.com/dev-flowstate/perfume-shop-pos' }],
    shots: [
      { id: 'pos-1', w: 2160, h: 1350, cap: 'The dashboard in the Meadow theme.' },
      { id: 'pos-2', w: 2160, h: 1350, cap: 'Selling: tap a bottle, pick a size, check out.' },
      { id: 'pos-3', w: 2160, h: 1350, cap: 'Attar, with the stock left in every size.' },
      { id: 'pos-4', w: 2160, h: 1350, cap: 'The dashboard in Dark.' },
    ],
    frame: '#55702A',
    ink: '#FBF6DF',
    sky: ['PERFUME', 'SHOP'],
  },
  {
    id: 'fazaia',
    name: 'Fazaia LMS',
    kind: 'School system, web, Android and iPhone',
    line: 'Fees, marks, attendance and homework for a whole school.',
    why: 'Fazaia Education System School in Islamabad needed one system for admins, teachers, students and parents. The fee slip had to match the bank’s paper voucher, so I rebuilt it in the app, with all three copies.',
    does: [
      'Four kinds of account: admin, teacher, student and parent',
      'Fee vouchers that match the paper ones',
      'Attendance, marks, homework and timetables',
      'Charts that show how each class is doing',
      'A guided tour for first-time users',
    ],
    how: 'One React codebase for the website, the Android app and the iPhone app, with Supabase behind it.',
    stack: ['React', 'Supabase', 'Capacitor'],
    note: 'It is private to the school, so there is no link. Every name and number in these pictures is made up.',
    links: [],
    shots: [
      { id: 'fazaia-1', ...wide, cap: 'What an admin sees.' },
      { id: 'fazaia-2', ...wide, cap: 'What a student sees.' },
      { id: 'fazaia-3', ...wide, cap: 'The timetable.' },
      { id: 'fazaia-4', ...wide, cap: 'The fee voucher, in three copies like the paper one.' },
    ],
    frame: '#FFCB3D',
    ink: '#1C1A14',
    sky: ['FAZAIA', 'LMS'],
  },
  {
    id: 'easify',
    name: 'Easify',
    kind: 'A-Level study site',
    line: 'A-Levels made easy: past papers, sorted by topic.',
    why: 'Past papers mix every topic together. I wanted students to practise one topic at a time until they have it.',
    does: [
      'Past-paper questions sorted by topic, in five subjects',
      'Multiple-choice tests',
      'A study timer, streaks and grade goals',
      'A leaderboard and a community page',
      'Light and dark themes',
    ],
    how: 'Written by hand in HTML, CSS and JavaScript, with Supabase behind it. A tool I made, Photo Fuse, cuts each paper into single questions for it.',
    stack: ['HTML', 'CSS', 'JavaScript', 'Supabase'],
    note: 'The live site is resting at the moment, so there is no link.',
    links: [],
    shots: [
      { id: 'easify-1', ...wide, cap: 'The front page in Dark.' },
      { id: 'easify-2', ...wide, cap: 'The student dashboard.' },
      { id: 'easify-3', ...wide, cap: 'One subject, broken into topics.' },
    ],
    frame: '#0B7F5C',
    ink: '#EFFFF4',
    sky: ['EASI', 'FY'],
  },
  {
    id: 'clips',
    name: 'Clip Studio',
    kind: 'Windows app, open source',
    line: 'Paste a YouTube link, get captioned Shorts back.',
    fact: 'It has brought my Shorts 100K views.',
    why: 'I run two YouTube channels, and cutting Shorts by hand is slow. So I built software that finds the good moments and edits them for me.',
    does: [
      'Reads YouTube’s most-replayed graph to find the best moments',
      'Crops to the person who is speaking',
      'Writes captions word by word, in 10 styles',
      'Adds B-roll next to the clip',
      'Asks every question up front, then runs on its own',
    ],
    how: 'Python and Tkinter, with FFmpeg for the video and Whisper for the words.',
    stack: ['Python', 'Tkinter', 'FFmpeg', 'Whisper'],
    links: [{ label: 'Code', href: 'https://github.com/dev-flowstate/Youtube-video-link-to-shorts.' }],
    shots: [
      { id: 'clips-1', w: 1180, h: 792, cap: 'The app: a link goes in at the top, Shorts come out.' },
      { id: 'clips-2', w: 1080, h: 1920, cap: 'Ten caption styles.' },
      { id: 'clips-3', w: 1080, h: 1920, cap: 'It looks for the moments people replay.' },
      { id: 'clips-4', w: 1080, h: 1920, cap: 'Then one button does the rest.' },
    ],
    frame: '#12C6D6',
    ink: '#0B1416',
    sky: ['CLIP', 'STUDIO'],
  },
]

export const more = [
  { name: 'SAT Smart Mistake Sheet', line: 'An Excel log that finds your weak topics.', href: 'https://github.com/dev-flowstate/SAT-Smart-Mistake-Sheet' },
  { name: 'Photo Fuse + PDF Cleaner', line: 'Cuts a past paper into one picture per question.', href: 'https://github.com/dev-flowstate/Photo-Fuse-tool' },
  { name: 'A-Level P3 Graphs', line: 'Every graph shape in Paper 3, in one place.', href: 'https://github.com/dev-flowstate/Alevel-Math-P3-graphs' },
  { name: 'Your Daily Podcast Clips and DCLONE', line: 'My two YouTube channels: podcast Shorts and gaming.', href: '' },
]
