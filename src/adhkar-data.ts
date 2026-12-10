export type RawDhikrItem = {
  id: number | string
  text: string
  count?: number
  notes?: string
}

export type RawDhikrCategory = {
  id: number | string
  category: string
  array: RawDhikrItem[]
}

export type DhikrCategory = {
  id: string
  title: string
  items: {
    id: number | string
    text: string
    count: number
    notes?: string
    reference?: string
    explanation?: string
  }[]
}

export type DuaEntry = {
  reference?: string
  text: string
}

// References and explanations for well-known adhkar (e.g. waking up, morning/evening)
const DHIKR_EXTRAS: Record<string, { reference?: string; explanation?: string }> = {
  'الْحَمْدُ للَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ': {
    reference: 'رواه البخاري مع الفتح (11/ 113) برقم 6312، ومسلم (4/ 2083) برقم 2711 عن حذيفة بن اليمان رضي الله عنه.',
    explanation: 'قوله: «الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا»: شبّه النوم بالموت لما فيه من زوال الشعور والحركة الاختيارية، ونبّه على البعث والنشور بعد الموت الأكبر كما يُبعث النائم من نومه، فكان حقيقاً بأن يُحمد سبحانه على هذه النعمة المتجددة، وتذكير العبد بالمعاد والوقوف بين يدي الله تعالى.',
  },
  'لاَ إِلَهَ إِلاَّ اللَّهُ وَحْدَهُ لاَ شَريكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، سُبْحَانَ اللَّهِ، وَالْحَمْدُ للَّهِ، وَلاَ إِلَهَ إِلاَّ اللَّهُ، وَاللَّهُ أَكبَرُ، وَلاَ حَوْلَ وَلاَ قُوَّةَ إِلاَّ بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، رَبِّ اغْفرْ لِي': {
    reference: 'رواه البخاري مع الفتح (3/ 39) برقم 1154 عن عبادة بن الصامت رضي الله عنه، والترمذي وأبو داود وابن ماجه.',
    explanation: 'من تعارّ من الليل (أي استيقظ) فقال هذا الذكر ثم دعا استُجيب له، وإن توضأ وصلى قُبلت صلاته؛ لاشتماله على التوحيد والتمجيد والتسبيح والتحميد والتكبير والحوقلة وطلب المغفرة.',
  },
  'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لي بِذِكْرِهِ': {
    reference: 'رواه الترمذي (5/ 473) برقم 3374 وحسّنه، وصححه الألباني في صحيح الترمذي (3/ 144) عن أبي هريرة رضي الله عنه.',
    explanation: 'شكرٌ لله تعالى على نعمة العافية في الأعضاء وسلامتها، وردّ الروح بعد أن قبضها الله في النوم قبضة الوفاة الصغرى، والتوفيق لذكره سبحانه الذي هو أجلّ النعم وأشرف الغايات.',
  },
}

function cleanTextForLookup(text: string): string {
  return text.replace(/[()﴿﴾]/g, '').trim()
}

const athkarJson = require('./data/athkar.json') as RawDhikrCategory[]
const sunnahJson = require('./data/sna_adaia.json') as DuaEntry[]
const quranJson = require('./data/quran_adaia.json') as DuaEntry[]

export const adhkarCategories: DhikrCategory[] = athkarJson.map((category) => ({
  id: String(category.id ?? category.category),
  title: category.category,
  items: category.array.map((item) => {
    const cleaned = cleanTextForLookup(item.text)
    const extra = DHIKR_EXTRAS[cleaned] ?? DHIKR_EXTRAS[item.text.trim()]
    return {
      id: item.id,
      text: item.text,
      count: Number(item.count ?? 1),
      notes: item.notes,
      reference: extra?.reference,
      explanation: extra?.explanation,
    }
  }),
}))

export const sunnahDuas: DuaEntry[] = sunnahJson
export const quranDuas: DuaEntry[] = quranJson

export function normalizeArabicText(value: string) {
  const text = (value ?? '').trim()
  if (!text) return ''

  return text
    .replace(/[\u0640]/g, '')
    .replace(/[\u0610-\u061A\u064B-\u065F]/g, '')
    .replace(/[\u200C\u200D\uFEFF]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ى]/g, 'ي')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .toLowerCase()
}

export const mainCategoryCards = [
  {
    key: 'adhkar' as const,
    title: 'الأذكار',
    subtitle: 'الأذكار اليومية والصلوات',
    description: 'تصفح أذكار الصباح والمساء والعبادات',
  },
  {
    key: 'sunnah' as const,
    title: 'أدعية من السنة',
    subtitle: 'دعاءٌ مأثورٌ من النبي ﷺ',
    description: 'أدعية مأثورة من السنة النبوية',
  },
  {
    key: 'quran' as const,
    title: 'أدعية من القرآن',
    subtitle: 'دعاءٌ من آيات الله',
    description: 'أدعية وردت في القرآن الكريم',
  },
]

export function matchesSearch(text: string, query: string) {
  const normalizedText = normalizeArabicText(text)
  const normalizedQuery = normalizeArabicText(query)
  return normalizedQuery.length === 0 || normalizedText.includes(normalizedQuery)
}
