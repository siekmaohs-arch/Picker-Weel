import { ToolId } from '../types/wheel';

export type GuideMode = 'offline' | 'online' | 'hybrid';

export interface ToolGuideItem {
  id: ToolId | 'access';
  titleKm: string;
  titleEn: string;
  mode: GuideMode;
  stepsKm: [string, string, string];
  stepsEn: [string, string, string];
  tipKm: string;
  tipEn: string;
}

export const TOOL_GUIDES: ToolGuideItem[] = [
  {
    id: 'picker',
    titleKm: 'កង់បង្វិលឈ្មោះ (Picker Wheel)',
    titleEn: 'Picker Wheel',
    mode: 'offline',
    stepsKm: [
      'វាយ ឬបិទភ្ជាប់ឈ្មោះសិស្សនៅផ្ទាំងបញ្ជីខាងស្ដាំ (ឬនាំចូលពី Excel/CSV)។',
      'ចុចកណ្ដាលកង់ ឬចុច Spacebar ដើម្បីបង្វិលជ្រើសឈ្មោះដោយចៃដន្យ។',
      'អាចលាក់ឈ្មោះអ្នកឈ្នះ ឬរក្សាទុកបញ្ជីឈ្មោះលើ Browser សម្រាប់ប្រើពេលក្រោយ។',
    ],
    stepsEn: [
      'Type or paste names in the right panel (or import from Excel/CSV).',
      'Click the wheel center or press Spacebar to spin randomly.',
      'Hide winners to avoid repeats, or save rosters locally in your browser.',
    ],
    tipKm: 'ប្រើបាន ១០០% ដោយគ្មានអ៊ីនធឺណិត (Offline)។',
    tipEn: 'Works 100% offline with no internet required.',
  },
  {
    id: 'team',
    titleKm: 'ចែកក្រុម (Team Picker)',
    titleEn: 'Team Picker Wheel',
    mode: 'offline',
    stepsKm: [
      'បញ្ចូលឈ្មោះសិស្សទាំងអស់នៅបញ្ជីខាងស្ដាំ រួចជ្រើសចំនួនក្រុម ឬចំនួននាក់ក្នុងមួយក្រុម។',
      'ចុច Auto Spin ដើម្បីបង្វិលចែកក្រុមម្ដងម្នាក់ៗ ឬចែកភ្លាមៗ (Instant Split)។',
      'អាចប្ដូរឈ្មោះក្រុម ឬថតវីដេអូ (.webm) ចែកក្រុមទុកចាក់បង្ហាញសិស្ស។',
    ],
    stepsEn: [
      'Enter student names, then choose team count or members per team.',
      'Use Auto Spin for dramatic assignment or Instant Split for one click.',
      'Rename teams freely or record a .webm assignment video.',
    ],
    tipKm: 'ប្រើបាន Offline និងរក្សាទុកបញ្ជីលើ Browser ស្វ័យប្រវត្តិ។',
    tipEn: 'Works offline and auto-saves your roster locally.',
  },
  {
    id: 'fishing',
    titleKm: 'ស្ទូចត្រី (Fishing Picker)',
    titleEn: 'Fishing Picker',
    mode: 'offline',
    stepsKm: [
      'បញ្ចូលឈ្មោះសិស្សនៅបញ្ជីខាងស្ដាំ ដើម្បីឱ្យឈ្មោះក្លាយជាត្រីហែលក្នុងស្រះ។',
      'ចុចលើស្រះ ឬចុច Spacebar ដើម្បីទម្លាក់សន្ទូចស្ទូចឈ្មោះសិស្ស។',
      'បើក Auto Fish ដើម្បីស្ទូចជាបន្តបន្ទាប់ ឬចុច Release All ដើម្បីលែងត្រីចូលវិញ។',
    ],
    stepsEn: [
      'Add student names in the panel so they swim as fish in the pond.',
      'Click the pond or press Spacebar to cast the hook and pick a student.',
      'Toggle Auto Fish for continuous picks or Release All to reset.',
    ],
    tipKm: 'ស័ក្ដិសមសម្រាប់ហៅសិស្សឆ្លើយសំណួរឱ្យកាន់តែសប្បាយ។',
    tipEn: 'Great for making cold-calling fun on a projector.',
  },
  {
    id: 'swim',
    titleKm: 'ហ្គេមហែលទឹកប្រណាំង (Swim Race)',
    titleEn: 'Swimming Race Game',
    mode: 'offline',
    stepsKm: [
      'បញ្ចូលឈ្មោះសិស្សនៅផ្ទាំងខាងស្ដាំ រួចជ្រើសចម្ងាយ (25m / 50m / 100m) និងចំនួនជួរ។',
      'ចុច "ចាប់ផ្ដើមប្រណាំង!" ឬ Spacebar ដើម្បីរាប់ថយក្រោយ 3-2-1-ទៅ! និងហែលប្រណាំងដណ្ដើមជើងឯក។',
      'ពេលចប់ការប្រណាំង អាចមើលតារាងចំណាត់ថ្នាក់ លាក់អ្នកឈ្នះ ឬច្របល់ជុំថ្មីចៃដន្យបានភ្លាម។',
    ],
    stepsEn: [
      'Add student names on the right, then pick distance (25m / 50m / 100m) and lanes.',
      'Press Start Race or Spacebar for the 3-2-1-GO countdown and animated race.',
      'View the podium times, hide the winner, or shuffle a fresh random heat.',
    ],
    tipKm: 'ប្រើបាន ១០០% Offline — មានសំឡេងកញ្ចែ និងទឹកខ្ទាតដ៏រស់រវើក។',
    tipEn: 'Works 100% offline with whistle and splash sound effects.',
  },
  {
    id: 'reading',
    titleKm: 'អានតាមពណ៌ (Color Reading)',
    titleEn: 'Color Reading',
    mode: 'offline',
    stepsKm: [
      'បញ្ចូលអត្ថបទ ឬជ្រើសអត្ថបទគំរូ រួចកំណត់ល្បឿនអានតាមកម្រិតសិស្ស។',
      'ចុចចាប់ផ្ដើម ដើម្បីឱ្យពណ៌រំលេចពាក្យតាមលំដាប់ជួយសិស្សអានតាម។',
      'អាចសាកល្បងហ្គេមអានពាក្យតាមពណ៌ ដើម្បីវាស់ភាពស្ទាត់របស់សិស្ស។',
    ],
    stepsEn: [
      'Enter text or pick a passage, then set your reading pace.',
      'Press Start to highlight words in color as students read aloud.',
      'Try the built-in color word game to practice fluency.',
    ],
    tipKm: 'ប្រើបាន Offline ទាំងស្រុងសម្រាប់ថ្នាក់បឋម និងអនុវិទ្យាល័យ។',
    tipEn: 'Works completely offline for literacy sessions.',
  },
  {
    id: 'timer',
    titleKm: 'នាឡិកាកំណត់ម៉ោង (Stopwatch & Timer)',
    titleEn: 'Stopwatch & Timer',
    mode: 'offline',
    stepsKm: [
      'ជ្រើសរវាងរាប់ឡើង (Stopwatch) ឬរាប់ថយក្រោយ (Countdown Timer)។',
      'កំណត់នាទី/វិនាទីសម្រាប់លំហាត់ ឬការប្រឡង រួចចុច Start។',
      'ពេលដល់ម៉ោង នឹងមានសំឡេងរោទិ៍ និងកាំជ្រួចអបអរ (Confetti)។',
    ],
    stepsEn: [
      'Switch between Count-Up Stopwatch and Countdown Timer.',
      'Set minutes/seconds for group tasks or quizzes, then click Start.',
      'An alarm and confetti play when time runs out.',
    ],
    tipKm: 'ប្រើ Fullscreen ដើម្បីឱ្យសិស្សអង្គុយក្រោយមើលឃើញច្បាស់។',
    tipEn: 'Use Fullscreen so students in the back can read the clock.',
  },
  {
    id: 'cards',
    titleKm: 'បើកសន្លឹកបៀរ (Card Flip Game)',
    titleEn: 'Card Flip Game',
    mode: 'offline',
    stepsKm: [
      'ប្រើបញ្ជីឈ្មោះសិស្ស ឬពាក្យនៅផ្ទាំងខាងស្ដាំជាមាតិកាលើសន្លឹកបៀរ។',
      'ជ្រើសរបៀបបើករើសឈ្មោះ (Flip Pick) ឬហ្គេមផ្គូផ្គង (Memory Match)។',
      'ចុចលើសន្លឹកបៀរដើម្បីបើក និងសម្គាល់ឈ្មោះដែលបានរើសរួច។',
    ],
    stepsEn: [
      'Your right-panel entries automatically populate the card deck.',
      'Pick Flip Reveal mode or Memory Match pairs mode.',
      'Click any card to flip it open and track picked items.',
    ],
    tipKm: 'ប្រើបាន Offline ១០០%។',
    tipEn: 'Works 100% offline.',
  },
  {
    id: 'wayground',
    titleKm: 'Wayground (មេរៀន & សំណួរ)',
    titleEn: 'Wayground Studio',
    mode: 'hybrid',
    stepsKm: [
      'ជ្រើសមេរៀនដែលមានស្រាប់ ឬចុច Create ដើម្បីបង្កើតសំណួរ (គាំទ្ររូបមន្ត MathType)។',
      'លេងផ្ទាល់លើអេក្រង់ថ្នាក់រៀន ឬហាត់រៀនប័ណ្ណពាក្យ Flashcards បានភ្លាម (Offline)។',
      'ចង់ចែក Link/QR ឱ្យសិស្សចូលលេងតាមទូរសព្ទ៖ គ្រូត្រូវចូលគណនី & បាន Admin អនុម័តសិន។',
    ],
    stepsEn: [
      'Pick a starter lesson or click Create with MathType equation support.',
      'Play live on your screen or study Flashcards right away (offline).',
      'To share QR/Links to student phones, sign in and be Admin-approved first.',
    ],
    tipKm: 'សិស្សបើក Link/QR ចូលលេងបានដោយមិនបាច់ Login ទេ។',
    tipEn: 'Students join shared links/QR codes with no login required.',
  },
  {
    id: 'baamboozle',
    titleKm: 'Baamboozle (ហ្គេមប្រកួតក្រុម)',
    titleEn: 'Baamboozle Team Game',
    mode: 'hybrid',
    stepsKm: [
      'ជ្រើសហ្គេម ឬបង្កើតសំណួរថ្មី (គាំទ្រ MathType) រួចជ្រើស ២–៤ ក្រុម។',
      'ចុចក្រឡាលេខដើម្បីបើកសំណួរ ឬ Power-Ups → ចុច Check → ជ្រើស Okay! ឬ Oops!។',
      'ចង់ដាក់ Link/QR ឱ្យសិស្សបើកលេង៖ គ្រូត្រូវចូលគណនី & បាន Admin អនុម័តសិន។',
    ],
    stepsEn: [
      'Pick a game or create your own (with MathType), then choose 2–4 teams.',
      'Tap tiles to reveal questions or Power-Ups → Check → Okay! or Oops!.',
      'To share QR/Links for students, sign in and get Admin approval first.',
    ],
    tipKm: 'ស័ក្ដិសមសម្រាប់លេងប្រកួតក្រុមលើអេក្រង់ Projector តែមួយ (Offline)។',
    tipEn: 'Ideal for one-screen team trivia on a classroom projector (offline).',
  },
  {
    id: 'menti',
    titleKm: 'ស្ទង់មតិ Menti (Live Poll)',
    titleEn: 'Menti Live Poll',
    mode: 'online',
    stepsKm: [
      'ចូលគណនី Google (ត្រូវបាន Admin អនុម័តរួច) ដើម្បីបង្កើតសំណួរស្ទង់មតិ។',
      'ជ្រើសប្រភេទជម្រើស (MCQ, Word Cloud, Scale 1–5 ឬ Open Text) រួចបង្កើតបន្ទប់។',
      'បង្ហាញ QR Code ឬលេខកូដឱ្យសិស្សស្កេនបោះឆ្នោតផ្ទាល់ (Real-time)។',
    ],
    stepsEn: [
      'Sign in with an Admin-approved Google account to create a poll.',
      'Pick MCQ, Word Cloud, Scale 1–5, or Open Text and open the room.',
      'Show the QR code or join code for students to vote live.',
    ],
    tipKm: 'ត្រូវការអ៊ីនធឺណិត • សិស្សបោះឆ្នោតបានដោយមិនបាច់ Login។',
    tipEn: 'Requires internet • Students vote with no login needed.',
  },
  {
    id: 'kahoot',
    titleKm: 'Kahoot! (ហ្គេមសំណួរ)',
    titleEn: 'Kahoot! Quiz Studio',
    mode: 'online',
    stepsKm: [
      'បង្កើត ឬជ្រើសសំណួរនៅក្នុង Discover/Make (ឬហាត់ Flashcards Offline បាន)។',
      'ចុច Host Live PIN (ត្រូវការគណនីដែលបាន Admin អនុម័ត) ដើម្បីបង្កើតលេខ PIN ៦ ខ្ទង់។',
      'សិស្សវាយលេខ PIN ឬស្កេន QR ចូលប្រកួតដណ្ដើមពិន្ទុលើតារាងចំណាត់ថ្នាក់។',
    ],
    stepsEn: [
      'Pick or create a quiz in Discover/Make (Flashcards work offline too).',
      'Launch a 6-digit Live PIN room (requires Admin-approved account).',
      'Students enter the PIN or scan QR to compete on the leaderboard.',
    ],
    tipKm: 'ត្រូវការអ៊ីនធឺណិតសម្រាប់លេង Live PIN ច្រើនទូរសព្ទ។',
    tipEn: 'Requires internet for live multi-device PIN gameplay.',
  },
  {
    id: 'forms',
    titleKm: 'Google Form (Exit Ticket)',
    titleEn: 'Google Form (Exit Ticket)',
    mode: 'online',
    stepsKm: [
      'ចូលគណនី Google (បាន Admin អនុម័ត) ដើម្បីរៀបចំសំណួរ ឬ Exit Ticket។',
      'ចែករំលែក Link ឬ QR Code ឱ្យសិស្សបំពេញចម្លើយពីទូរសព្ទ។',
      'ពិនិត្យចម្លើយសិស្សផ្ទាល់ និងទាញយកជាឯកសារ CSV/Excel បានភ្លាម។',
    ],
    stepsEn: [
      'Sign in with an Admin-approved account to build your Exit Ticket.',
      'Share the Link or QR Code so students can submit from their phones.',
      'Review live responses and export results to CSV/Excel.',
    ],
    tipKm: 'ត្រូវការអ៊ីនធឺណិត • មានតែម្ចាស់ទម្រង់ប៉ុណ្ណោះដែលមើលចម្លើយសិស្សបាន។',
    tipEn: 'Requires internet • Only the form owner can view submissions.',
  },
  {
    id: 'access',
    titleKm: 'គណនី Admin & User (ការចុះឈ្មោះ & អនុម័ត)',
    titleEn: 'Admin & User Accounts',
    mode: 'online',
    stepsKm: [
      'គ្រូថ្មី (User) ចុចប៊ូតុង "ចូលគណនី / Sign In" ខាងលើ → ចូលដោយ Gmail (Google)។',
      'គណនីថ្មីនឹងរង់ចាំ Admin ចុច "អនុម័ត (Approve)" (អាចបំពេញឈ្មោះសាលាដើម្បីឱ្យ Admin ស្គាល់)។',
      'ពេលអនុម័តរួច User អាចដាក់ Link & QR ឱ្យសិស្សចូលលេង ហើយ Admin តាមដានបានគ្រប់តំណ។',
    ],
    stepsEn: [
      'New teachers click "Sign In" on the top bar and continue with Google.',
      'New accounts wait for Admin approval (add your school/note to help identify you).',
      'Once approved, teachers can publish Student Links/QR tracked by Admin.',
    ],
    tipKm: 'សិស្សមិនចាំបាច់ចុះឈ្មោះទេ • ចុច "កែឈ្មោះ" ក្នុងផ្ទាំងគណនីដើម្បីប្ដូរឈ្មោះបង្ហាញ។',
    tipEn: 'Students never need to sign up • Click "Edit Name" to update your display name.',
  },
];

export function getGuideForTool(toolId: ToolId): ToolGuideItem {
  const exact = TOOL_GUIDES.find((g) => g.id === toolId);
  if (exact) return exact;
  // Other wheel variants (yesno, number, letter, country, etc.) share the Picker Wheel guide
  return TOOL_GUIDES[0];
}
