export const site = {
  name: 'رحيق الإسلام',
  tagline: 'نورٌ في كل يوم',
  description: 'منصة إسلامية لقراءة القرآن الكريم والأحاديث النبوية والأذكار، ومعرفة أوقات الصلاة في أي مكان.',
  instagramUrl: 'https://www.instagram.com/raheq.islam',
  instagramLabel: 'تابعنا على Instagram',
  supportEmail: 'mohammed.dev18@hotmail.com',
  copyright: '© 2026 رحيق الإسلام. جميع الحقوق محفوظة.',
}

export const navItems = [
  { href: '/', label: 'الرئيسية', icon: 'home' },
  { href: '/quran', label: 'القرآن الكريم', icon: 'book-open' },
  { href: '/hadith', label: 'الأحاديث', icon: 'scroll-text' },
  { href: '/adhkar', label: 'الأذكار', icon: 'heart' },
  { href: '/allah-names', label: 'أسماء الله الحسنى', icon: 'flower-2' },
  { href: '/questions', label: 'الأسئلة', icon: 'list-checks' },
  { href: '/prayer', label: 'أوقات الصلاة', icon: 'clock' },
  { href: '/hijri', label: 'التقويم الهجري', icon: 'calendar-days' },
] as const

export const quickAccess = [
  { key: 'quran', title: 'القرآن الكريم', subtitle: 'اقرأ وتدبر', route: '/quran' },
  { key: 'hadith', title: 'الأحاديث', subtitle: 'من السنة النبوية', route: '/hadith' },
  { key: 'adhkar', title: 'الأذكار', subtitle: 'حصّن يومك', route: '/adhkar' },
  { key: 'allah', title: 'أسماء الله', subtitle: 'الاسماء وشروحها', route: '/allah-names' },
  { key: 'questions', title: 'الأسئلة', subtitle: 'الأسئلة والإجابات', route: '/questions' },
  { key: 'prayer', title: 'أوقات الصلاة', subtitle: 'مواقيت مدينتك', route: '/prayer' },
  { key: 'hijri', title: 'التقويم الهجري', subtitle: 'التاريخ الهجري', route: '/hijri' },
]

export const curatedHadith = [
  {
    id: 'intention',
    text: 'إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
    narrator: 'عَنْ عُمَرَ بْنِ الْخَطَّابِ',
    grade: 'صحيح',
    book: 'صحيح البخاري',
    number: 1,
  },
  {
    id: 'mercy',
    text: 'الرَّاحِمُونَ يَرْحَمُهُمُ الرَّحْمَنُ، ارْحَمُوا مَنْ فِي الْأَرْضِ يَرْحَمْكُمْ مَنْ فِي السَّمَاءِ',
    narrator: 'عَنْ عَبْدِ اللهِ بْنِ عَمْرٍو',
    grade: 'صحيح',
    book: 'صحيح مسلم',
    number: 2599,
  },
  {
    id: 'tongue',
    text: 'مَنْ كَانَ يُؤْمِنُ بِاللهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ',
    narrator: 'عَنْ أَبِي هُرَيْرَةَ',
    grade: 'صحيح',
    book: 'صحيح البخاري',
    number: 6018,
  },
]

export const arabicNames = [
  { name: 'الرَّحْمٰن', translation: 'الرحمن', meaning: 'المتسع في رحمته لكل الخلق' },
  { name: 'الرَّحِيم', translation: 'الرحيم', meaning: 'الرحمـة الواسعة للمؤمنين' },
  { name: 'المَلِك', translation: 'الملك', meaning: 'مالك الرقاب والملكوت كله' },
  { name: 'الْقُدُّوس', translation: 'القدوس', meaning: 'المتعالي عن كل عيب ونقص' },
  { name: 'السَّلَام', translation: 'السلام', meaning: 'المعطي الأمن والسلام' },
  { name: 'المُؤْمِن', translation: 'المؤمن', meaning: 'من يُؤمن عباده ويعطيهم الأمان' },
  { name: 'الْمُهَيْمِن', translation: 'المهيمن', meaning: 'المسيطر والمتكفل' },
  { name: 'الْعَزِيز', translation: 'العزيز', meaning: 'الذي لا يُغلب ولا يذل' },
  { name: 'الْجَبَّار', translation: 'الجبار', meaning: 'الذي يقهر ويتجاوز عن التكبر' },
  { name: 'الْمُتَكَبِّر', translation: 'المتكبر', meaning: 'الذي لا يساويه أحد' },
]

export type DhikrItem = {
  id: number | string
  text: string
  count: number
  reference?: string
  notes?: string
}

export type DhikrCategory = {
  id: string
  title: string
  items: DhikrItem[]
}

export type DhikrCollection = {
  id: 'sunnah' | 'quran' | 'athkar'
  title: string
  subtitle: string
  description: string
  categories: DhikrCategory[]
}

export const adhkarCollections: DhikrCollection[] = [
  {
    id: 'sunnah',
    title: 'أدعية من السنة',
    subtitle: 'دعاءٌ مأثورٌ من النبي ﷺ',
    description: 'اختَر دعاءً من السنة النبوية، ثم اقرأه واستظهره في وقتك.',
    categories: [
      {
        id: 'daily-duas',
        title: 'أدعية يومية',
        items: [
          {
            id: 1,
            text: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ',
            count: 1,
            reference: 'البخاري 6363',
          },
          {
            id: 2,
            text: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ',
            count: 3,
            reference: 'صححه الألباني',
          },
          {
            id: 3,
            text: 'اللَّهُمَّ اهدِنِي فِيمَنْ هَدَيْتَ، وَعَافِنِي فِيمَنْ عَافَيْتَ، وَتَوَلَّنِي فِيمَنْ تَوَلَّيْتَ، وَبَارِكْ لِي فِيمَا أَعْطَيْتَ، وَقِنِي شَرَّ مَا قَضَيْتَ، فَإِنَّكَ تَقْضِي وَلَا يُقْضَى عَلَيْكَ',
            count: 1,
            reference: 'أحمد 1723',
          },
        ],
      },
      {
        id: 'seeking-Allah',
        title: 'دعاء الاستعاذة والعافية',
        items: [
          {
            id: 4,
            text: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ النَّارِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ، وَمِنْ شَرِّ فِتْنَةِ الْمَسِيحِ الدَّجَّالِ',
            count: 1,
            reference: 'مسلم 2867',
          },
          {
            id: 5,
            text: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عِلْمٍ لَا يَنْفَعُ، وَمِنْ قَلْبٍ لَا يَخْشَعُ، وَمِنْ نَفْسٍ لَا تَشْبَعُ، وَمِنْ دَعْوَةٍ لَا يُسْمَعُ',
            count: 1,
            reference: 'صحيح',
          },
          {
            id: 6,
            text: 'اللَّهُمَّ اغْفِرْ لِي، وَارْحَمْنِي، وَاهْدِنِي، وَعَافِنِي، وَارْزُقْنِي',
            count: 1,
            reference: 'مسلم 2696',
          },
        ],
      },
    ],
  },
  {
    id: 'quran',
    title: 'أدعية من القرآن',
    subtitle: 'دعاءٌ من آيات الله',
    description: 'مختلفة من القرآن الكريم للرجوع إليها في الشدة والفرح.',
    categories: [
      {
        id: 'tawbah',
        title: 'دعاء التوبة والهداية',
        items: [
          {
            id: 1,
            text: 'رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ',
            count: 1,
            reference: 'البقرة 127',
          },
          {
            id: 2,
            text: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَدُنْكَ رَحْمَةً إِنَّكَ أَنْتَ الْوَهَّابُ',
            count: 1,
            reference: 'آل عمران 8',
          },
          {
            id: 3,
            text: 'رَبَّنَا اغْفِرْ لَنَا ذُنُوبَنَا وَإِسْرَافَنَا فِي أَمْرِنَا وَثَبِّتْ أَقْدَامَنَا وَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
            count: 1,
            reference: 'آل عمران 147',
          },
        ],
      },
      {
        id: 'provision',
        title: 'دعاء الرزق والطمأنينة',
        items: [
          {
            id: 4,
            text: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
            count: 1,
            reference: 'البقرة 201',
          },
          {
            id: 5,
            text: 'رَبِّ اشْرَحْ لِي صَدْرِي * وَيَسِّرْ لِي أَمْرِي * وَاحْلُلْ عُقْدَةً مِنْ لِسَانِي * يَفْقَهُوا قَوْلِي',
            count: 1,
            reference: 'طه 25-28',
          },
          {
            id: 6,
            text: 'رَبِّ زِدْنِي عِلْمًا',
            count: 1,
            reference: 'طه 114',
          },
        ],
      },
    ],
  },
  {
    id: 'athkar',
    title: 'الأذكار',
    subtitle: 'أذكار الصباح والمساء',
    description: 'أذكار الصباح والمساء مع المسبحة الصغيرة.',
    categories: [
      {
        id: 'morning',
        title: 'أذكار الصباح',
        items: [
          {
            id: 1,
            text: 'اللَّهُمَّ بِكَ أَصْبَحْنَا وَبِكَ أَمْسَيْنَا وَبِكَ نَحْيَا وَبِكَ نَمُوتُ وَإِلَيْكَ النُّشُورُ',
            count: 1,
          },
          {
            id: 2,
            text: 'أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ وَعَلَى كَلِمَةِ الْإِخْلَاصِ',
            count: 3,
          },
          {
            id: 3,
            text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
            count: 100,
          },
        ],
      },
      {
        id: 'evening',
        title: 'أذكار المساء',
        items: [
          {
            id: 4,
            text: 'اللَّهُمَّ بِكَ أَمْسَيْنَا وَبِكَ أَصْبَحْنَا وَبِكَ نَحْيَا وَبِكَ نَمُوتُ وَإِلَيْكَ الْمَصِيرُ',
            count: 1,
          },
          {
            id: 5,
            text: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
            count: 3,
          },
          {
            id: 6,
            text: 'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
            count: 7,
          },
        ],
      },
    ],
  },
]

export const dhikrCategories = adhkarCollections[0].categories

export const sampleQuestions = [
  { id: 1, question: 'ما حكم الاستعانة بالله في أمور الدنيا؟', answer: 'الاستعانة بالله من أعظم التوجهات الشرعية، فهي عبادة ومناجاة مع الرب في كل شأن، مع التوكل عليه والالتزام بالأسباب المشروعة.', level: 'easy' },
  { id: 2, question: 'كيف نعرف السنة في العبادة؟', answer: 'تُعرف السنة من القرآن والسنة النبوية الصحيحة، مع التزام أهل العلم ومنهجهم في فهم الدين واتباع النبي ﷺ.', level: 'medium' },
  { id: 3, question: 'ما المقصود بالحياء في الإسلام؟', answer: 'الحياء خلق جميل يحث على الكمال والبعد عن المحرمات، كما أنه من خلق المؤمن الذي يشحذ العزيمة نحو الطاعات.', level: 'hard' },
]

export const prayerTimes = [
  { name: 'الفجر', time: '04:55', isNext: false },
  { name: 'الشروق', time: '06:12', isNext: false },
  { name: 'الظهر', time: '12:31', isNext: true },
  { name: 'العصر', time: '15:53', isNext: false },
  { name: 'المغرب', time: '18:44', isNext: false },
  { name: 'العشاء', time: '20:14', isNext: false },
]
