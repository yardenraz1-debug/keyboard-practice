// Famous chord progressions by style, written as roman numerals relative to the key's tonic
// (major-scale steps; flats and sharps written out: ♭VII, #i°7). Used by the progression helper to
// recognize a progression, continue it, and offer it as a ready-made starting point.
//
// Numerals: upper case = major (I, V7, IVmaj7, I69, V13, V7b9, V9sus4), lower case = minor (ii, ii7, vi9),
// ° = diminished (vii°, #iv°7), ø7 = half-diminished.

export type Style = "basic" | "pop" | "rock" | "blues" | "jazz" | "soul" | "mizrahi";

export const STYLES: { id: Style; he: string; icon: string; about: string }[] = [
  { id: "basic", he: "בסיסי", icon: "🎼", about: "הרמוניה קלאסית: טוניקה, סובדומיננטה ודומיננטה, קדנצות" },
  { id: "pop", he: "פופ", icon: "🎤", about: "לופים של ארבעה אקורדים, sus ו-add9, מינור מושאל" },
  { id: "rock", he: "רוק", icon: "🎸", about: "♭VII, ♭VI ו-♭III, אקורדי כוח, קדנצה מיקסולידית" },
  { id: "blues", he: "בלוז", icon: "🎷", about: "ספטאקורדים על I, IV ו-V, בלוז 12 תיבות, הירידה V-IV-I" },
  { id: "jazz", he: "ג'אז", icon: "🎺", about: "ספטאקורדים, ii-V-I, תחליף טריטון, דלת אחורית, מוקטני מעבר" },
  { id: "soul", he: "גוספל וסול", icon: "🙌", about: "נונות ו-13, IV-iv-I, I-I7, 1-4-7-3-6-2-5-1, ניאו-סול" },
  { id: "mizrahi", he: "מזרחי ופלמנקו", icon: "🪘", about: "מינור הרמוני, קדנצה אנדלוסית, ♭II וחיג'אז" },
];

export interface Pattern {
  id: string;
  he: string;
  en: string;
  styles: Style[];
  /** Written for a minor key (numerals relative to the minor tonic). */
  minor: boolean;
  steps: string[];
  /** Repeats as a loop (any starting point counts). */
  loop: boolean;
  about: string;
  example?: string;
  /** In a minor key, put the pattern's tonic this many semitones above the key's tonic (Hijaz on V). */
  inMinorKey?: number;
}

export const PATTERNS: Pattern[] = [
  // ---- pop ----
  { id: "axis", he: "ציר הפופ", en: "I-V-vi-IV (Axis)", styles: ["pop", "rock"], minor: false, steps: ["I", "V", "vi", "IV"], loop: true, about: "ארבעת האקורדים הכי נפוצים בפופ. מתחילים גם מ-vi: vi-IV-I-V נשמע עצוב יותר" },
  { id: "doowop", he: "שנות ה-50 (Doo-wop)", en: "I-vi-IV-V", styles: ["pop", "soul"], minor: false, steps: ["I", "vi", "IV", "V"], loop: true, about: "הלופ של שירי שנות ה-50, וגם המהלך הנפוץ בגוספל ו-R&B עכשווי", example: "Stand By Me" },
  { id: "canon", he: "הקנון של פכלבל", en: "I-V-vi-iii-IV-I-IV-V", styles: ["pop", "basic"], minor: false, steps: ["I", "V", "vi", "iii", "IV", "I", "IV", "V"], loop: true, about: "בס יורד בצעדים, חוזר שוב ושוב. בסיס להרבה שירי פופ", example: "Canon in D" },
  { id: "royal", he: "הדרך המלכותית", en: "IVmaj7-V7-iii7-vi (Royal Road)", styles: ["pop", "soul"], minor: false, steps: ["IVmaj7", "V7", "iii7", "vi"], loop: true, about: "המהלך האהוב בפופ היפני. נגמר ב-vi, ולכן מושך להמשיך: ii-V-I סוגר אותו" },
  { id: "pop-minor", he: "פופ מינורי", en: "i-♭VI-♭III-♭VII", styles: ["pop", "rock"], minor: true, steps: ["i", "bVI", "bIII", "bVII"], loop: true, about: "אותם ארבעה אקורדים של ציר הפופ, מתחילים מהמינור: אפי ונוגה" },
  { id: "i-vii-vi-vii", he: "i-♭VII-♭VI-♭VII", en: "i-♭VII-♭VI-♭VII", styles: ["pop", "rock"], minor: true, steps: ["i", "bVII", "bVI", "bVII"], loop: true, about: "כמו הקדנצה האנדלוסית, אבל חוזר ל-♭VII במקום לרדת לדומיננטה" },
  // ---- basic / classical ----
  { id: "i-iv-v", he: "שלושת האקורדים", en: "I-IV-V-I", styles: ["basic", "rock", "pop", "blues"], minor: false, steps: ["I", "IV", "V", "I"], loop: false, about: "טוניקה, סובדומיננטה, דומיננטה וחזרה הביתה: הבסיס של הכל" },
  { id: "full-cadence", he: "קדנצה מלאה", en: "I-ii-V-I", styles: ["basic", "jazz"], minor: false, steps: ["I", "ii", "V", "I"], loop: false, about: "יציאה מהבית, הכנה, דומיננטה וחזרה. ii מחליף את IV ומוביל חלק ל-V" },
  { id: "circle", he: "מעגל הקווינטות", en: "I-IV-vii°-iii-vi-ii-V-I", styles: ["basic"], minor: false, steps: ["I", "IV", "vii°", "iii", "vi", "ii", "V", "I"], loop: false, about: "כל אקורד יורד קווינטה לבא אחריו. נשמע בלתי נמנע" },
  { id: "minor-cadence", he: "מינור הרמוני", en: "i-iv-V-i", styles: ["basic", "mizrahi"], minor: true, steps: ["i", "iv", "V", "i"], loop: false, about: "במינור הדומיננטה מז'ורית (מהסולם ההרמוני), ולכן הסיום חזק. נפוץ מאוד בשירים ישראליים ומזרחיים" },
  // ---- rock ----
  { id: "mixolydian", he: "רוק מיקסולידי", en: "I-♭VII-IV", styles: ["rock", "pop"], minor: false, steps: ["I", "bVII", "IV"], loop: true, about: "♭VII במקום V: צליל רוק קלאסי, גדול ופתוח" },
  { id: "aeolian", he: "♭VI-♭VII-I", en: "♭VI-♭VII-I", styles: ["rock", "pop"], minor: false, steps: ["bVI", "bVII", "I"], loop: false, about: "עלייה של שני אקורדים מושאלים אל הבית: סיום אפי ומנצח" },
  { id: "double-plagal", he: "פלגאלי כפול", en: "♭VII-IV-I", styles: ["rock"], minor: false, steps: ["bVII", "IV", "I"], loop: false, about: "שתי ירידות של קוורטה עד הבית, בלי דומיננטה בכלל" },
  { id: "plagal-chain", he: "שרשרת פלגאלית", en: "♭VI-♭III-♭VII-IV-I", styles: ["rock"], minor: false, steps: ["bVI", "bIII", "bVII", "IV", "I"], loop: false, about: "ארבע ירידות של קוורטה מהצד המושאל ועד הבית" },
  { id: "hard-rock", he: "רוק כבד", en: "i-♭VII-♭VI", styles: ["rock"], minor: true, steps: ["i", "bVII", "bVI"], loop: true, about: "ירידה במדרגות במינור, עם אקורדי כוח זה רוק כבד" },
  // ---- blues ----
  { id: "blues12", he: "בלוז 12 תיבות", en: "12-bar blues", styles: ["blues", "rock"], minor: false, steps: ["I7", "I7", "I7", "I7", "IV7", "IV7", "I7", "I7", "V7", "IV7", "I7", "I7"], loop: true, about: "שלוש שורות של ארבע תיבות: I, אחר כך IV ו-I, ואז V-IV-I. הרבה פעמים התיבה האחרונה היא V7, שמחזירה להתחלה" },
  { id: "blues12-quick", he: "בלוז 12 עם רביעית מהירה", en: "Quick-change blues", styles: ["blues"], minor: false, steps: ["I7", "IV7", "I7", "I7", "IV7", "IV7", "I7", "I7", "V7", "IV7", "I7", "I7"], loop: true, about: "כמו הבלוז הרגיל, אבל קופצים ל-IV כבר בתיבה השנייה" },
  { id: "blues8", he: "בלוז 8 תיבות", en: "8-bar blues", styles: ["blues"], minor: false, steps: ["I7", "V7", "IV7", "IV7", "I7", "V7", "I7", "V7"], loop: true, about: "גרסה קצרה של הבלוז" },
  { id: "jazz-blues", he: "בלוז ג'אזי", en: "Jazz blues", styles: ["blues", "jazz"], minor: false, steps: ["I7", "IV7", "I7", "IV7", "#iv°7", "I7", "VI7", "ii7", "V7", "I7", "VI7", "ii7", "V7"], loop: true, about: "בלוז עם תוספות ג'אז: מוקטן מעבר בתיבה 6, ו-ii-V במקום V-IV בסוף" },
  { id: "minor-blues", he: "בלוז מינורי", en: "Minor blues", styles: ["blues", "jazz"], minor: true, steps: ["i7", "iv7", "i7", "bVI7", "V7", "i7"], loop: true, about: "בלוז במינור: הירידה ♭VI7-V7 בשורה האחרונה נותנת את הצבע הכהה" },
  // ---- jazz ----
  { id: "ii-v-i", he: "ii-V-I", en: "ii-V-I", styles: ["jazz", "soul"], minor: false, steps: ["ii7", "V7", "Imaj7"], loop: false, about: "המהלך החשוב בג'אז: הטרצה של כל אקורד הופכת לספטימה של הבא", example: "Autumn Leaves, Satin Doll" },
  { id: "ii-v-i-minor", he: "ii-V-i מינורי", en: "iiø7-V7b9-i", styles: ["jazz", "mizrahi"], minor: true, steps: ["iiø7", "V7b9", "i7"], loop: false, about: "הגרסה המינורית: ii חצי מוקטן ודומיננטה עם נונה קטנה" },
  { id: "turnaround", he: "טרנאראונד I-vi-ii-V", en: "I-vi-ii-V turnaround", styles: ["jazz", "soul", "pop"], minor: false, steps: ["Imaj7", "vi7", "ii7", "V7"], loop: true, about: "מסובב חזרה להתחלה. הטרנאראונד הכי נפוץ בג'אז ובגוספל" },
  { id: "turnaround-sec", he: "טרנאראונד עם דומיננטה משנית", en: "I-VI7-ii-V", styles: ["jazz"], minor: false, steps: ["Imaj7", "VI7", "ii7", "V7"], loop: true, about: "vi הופך ל-VI7 (הדומיננטה של ii): יותר משיכה" },
  { id: "iii-vi-ii-v", he: "iii-vi-ii-V-I", en: "iii-vi-ii-V-I", styles: ["jazz", "soul"], minor: false, steps: ["iii7", "vi7", "ii7", "V7", "Imaj7"], loop: false, about: "ארבע ירידות של קווינטה עד הבית" },
  { id: "rhythm-bridge", he: "שרשרת דומיננטות", en: "III7-VI7-II7-V7 (Rhythm changes bridge)", styles: ["jazz", "blues"], minor: false, steps: ["III7", "VI7", "II7", "V7", "I"], loop: false, about: "כל דומיננטה נפתרת לדומיננטה הבאה בקווינטה יורדת. הגשר של \"רית'ם צ'יינג'ס\"", example: "I Got Rhythm" },
  { id: "tritone", he: "ii-♭II-I (תחליף טריטון)", en: "ii-♭II7-I", styles: ["jazz", "soul"], minor: false, steps: ["ii7", "bII7", "Imaj7"], loop: false, about: "♭II7 במקום V7: אותה טריטון בפנים, והבס יורד בחצאי טונים" },
  { id: "backdoor", he: "הדלת האחורית", en: "iv7-♭VII7-I (Backdoor)", styles: ["jazz", "soul"], minor: false, steps: ["iv7", "bVII7", "Imaj7"], loop: false, about: "חוזרים הביתה מטון שלם מתחת במקום מהדומיננטה: רך ומפתיע" },
  { id: "passing-dim", he: "מוקטן מעבר", en: "I-#i°7-ii-V", styles: ["jazz", "soul"], minor: false, steps: ["Imaj7", "#i°7", "ii7", "V7"], loop: true, about: "המוקטן מחבר את I ל-ii בבס שעולה בחצאי טונים" },
  { id: "dim-turnaround", he: "טרנאראונד עם מוקטן יורד", en: "I-♭iii°7-ii-V", styles: ["jazz"], minor: false, steps: ["Imaj7", "biii°7", "ii7", "V7"], loop: true, about: "מוקטן שיורד בחצי טון אל ii" },
  { id: "dameron", he: "טרנאראונד של טאד דמרון", en: "I-♭III-♭VI-♭II7", styles: ["jazz"], minor: false, steps: ["Imaj7", "bIIImaj7", "bVImaj7", "bII7"], loop: true, about: "גרסה כרומטית של I-vi-ii-V עם תחליפים" },
  { id: "coltrane", he: "שינויי קולטריין", en: "Coltrane changes", styles: ["jazz"], minor: false, steps: ["Imaj7", "bIII7", "bVImaj7", "VII7", "IIImaj7", "V7", "Imaj7"], loop: false, about: "שלושה מרכזים טונאליים במרחק טרצה גדולה, כל אחד עם הדומיננטה שלו. מתקדם", example: "Countdown" },
  // ---- gospel, soul, R&B ----
  { id: "gospel-circle", he: "1-4-7-3-6-2-5-1", en: "Gospel circle", styles: ["soul", "jazz"], minor: false, steps: ["Imaj7", "IVmaj7", "viiø7", "iii7", "vi7", "ii7", "V7", "Imaj7"], loop: false, about: "\"מספר הטלפון\" של הגוספל: מעגל הקווינטות עם ספטאקורדים. אפשר להפוך את iii, vi ו-ii לדומיננטות" },
  { id: "iv-iv-i", he: "IV-iv-I", en: "IV-iv-I", styles: ["soul", "pop", "rock"], minor: false, steps: ["IV", "iv", "I"], loop: false, about: "IV הופך למינור רגע לפני הבית: הרפיה רגשית וחמה" },
  { id: "i-i7-iv-iv", he: "I-I7-IV-iv", en: "I-I7-IV-iv", styles: ["soul", "pop"], minor: false, steps: ["I", "I7", "IV", "iv"], loop: true, about: "I7 מושך ל-IV, ואז IV מתרכך למינור. קלאסיקה של סול ופופ" },
  { id: "neo-soul", he: "ניאו-סול", en: "Imaj9-vi9-ii9-V13", styles: ["soul", "jazz"], minor: false, steps: ["Imaj9", "vi9", "ii9", "V13"], loop: true, about: "הטרנאראונד I-vi-ii-V עם נונות ו-13: רך ועשיר" },
  { id: "gospel-walk", he: "3-4-#4-5", en: "iii-IV-#iv°-V", styles: ["soul"], minor: false, steps: ["iii7", "IVmaj7", "#iv°7", "V7"], loop: false, about: "הבס עולה בחצאי טונים אל הדומיננטה. טרנאראונד גוספל מסורתי" },
  { id: "rnb-minor", he: "R&B מינורי", en: "i7-♭VImaj7-♭III-♭VII", styles: ["soul", "pop"], minor: true, steps: ["i7", "bVImaj7", "bIII", "bVII"], loop: true, about: "לופ מינורי חלק, ה-maj7 על ♭VI נותן צבע רך" },
  // ---- mizrahi / flamenco ----
  { id: "andalusian", he: "קדנצה אנדלוסית", en: "i-♭VII-♭VI-V (Andalusian)", styles: ["mizrahi", "rock", "basic"], minor: true, steps: ["i", "bVII", "bVI", "V"], loop: true, about: "ארבעה אקורדים בירידה עד הדומיננטה המז'ורית. הצליל של הפלמנקו, נפוץ גם בשירים מזרחיים", example: "פלמנקו" },
  { id: "hijaz", he: "חיג'אז", en: "I-♭II-I (Hijaz / Phrygian dominant)", styles: ["mizrahi"], minor: false, steps: ["I", "bII", "I"], loop: true, about: "הלוך ושוב חצי טון מעל אקורד מז'ורי: הצליל של מקאם חיג'אז (פרייגיש, \"אהבה רבה\"). במינור זה קורה על הדומיננטה (E-F-E בלה מינור)", inMinorKey: 7 },
  { id: "hijaz-full", he: "חיג'אז עם iv", en: "I-♭II-iv-I", styles: ["mizrahi"], minor: false, steps: ["I", "bII", "iv", "bII", "I"], loop: false, about: "האקורדים המרכזיים של סולם החיג'אז: I, ♭II ו-iv", inMinorKey: 7 },
  { id: "phrygian-cadence", he: "קדנצה פריגית", en: "iv-♭III-♭II-I", styles: ["mizrahi"], minor: false, steps: ["iv", "bIII", "bII", "I"], loop: false, about: "הקדנצה האנדלוסית כשהדומיננטה היא הבית: ירידה בחצי טון אחרון אל אקורד מז'ורי", inMinorKey: 7 },
  { id: "mizrahi-minor", he: "מינור מזרחי", en: "i-iv-♭VII-♭III-♭VI-V", styles: ["mizrahi"], minor: true, steps: ["i", "iv", "bVII", "bIII", "bVI", "V", "i"], loop: false, about: "מעגל הקווינטות במינור, עם דומיננטה מז'ורית (מהמינור ההרמוני) לפני החזרה הביתה" },
];

export const patternById = (id: string) => PATTERNS.find((p) => p.id === id);
