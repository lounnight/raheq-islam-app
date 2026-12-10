import {
  Check,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native'

import { AppShell } from '../src/app-shell'
import { font, radius, useAppTheme } from '../src/theme'
import { Badge, Button, Card, Progress, Separator, Txt } from '../src/ui'

// ───────────────────────── المصدر (jsDelivr) ─────────────────────────
const QUESTIONS_URL =
  'https://cdn.jsdelivr.net/gh/Nothamod6R/raheq-data@main/database/questions/questions.json'
const FETCH_TIMEOUT_MS = 30000

type Level = 'easy' | 'medium' | 'hard'
type LevelChoice = Level | 'random'
type Mode = 'solo' | 'multi'
type Stage = 'setup' | 'quiz' | 'result'

type Question = {
  id: number
  level: string
  questionName: string
  answers: string[]
  correctAnswer: number
}

const levelLabels: Record<Level, string> = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' }

const levelOptions: { key: LevelChoice; label: string; subtitle: string }[] = [
  { key: 'easy', label: 'سهل', subtitle: 'أسئلة للمبتدئين' },
  { key: 'medium', label: 'متوسط', subtitle: 'تحدٍّ معتدل' },
  { key: 'hard', label: 'صعب', subtitle: 'أسئلة للمتقدمين' },
  { key: 'random', label: 'عشوائي', subtitle: 'مزيج من كل المستويات' },
]

const countOptions = [10, 20, 30, 50]
const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و']
const MIN_PLAYERS = 2
const MAX_PLAYERS = 6

// ───────────────────────── أدوات مساعدة ─────────────────────────
function shuffle<T>(input: T[]): T[] {
  const arr = [...input]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

async function fetchQuestions(): Promise<Question[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(QUESTIONS_URL, { signal: controller.signal })
    if (!res.ok) throw new Error(`status ${res.status}`)
    const data = await res.json()
    if (!Array.isArray(data)) throw new Error('bad format')
    return data
      .filter(
        (e: any) =>
          e && typeof e === 'object' && typeof e.question_name === 'string' && e.question_name,
      )
      .map((e: any) => ({
        id: Number(e.id) || 0,
        level: typeof e.level === 'string' ? e.level : 'easy',
        questionName: e.question_name as string,
        answers: Array.isArray(e.answers) ? e.answers.map(String) : [],
        correctAnswer: Number(e.correct_answer) || 0,
      }))
  } finally {
    clearTimeout(timer)
  }
}

// ───────────────────────── الشاشة ─────────────────────────
export default function QuestionsScreen() {
  const { colors } = useAppTheme()

  const [allQuestions, setAllQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [stage, setStage] = useState<Stage>('setup')
  const [mode, setMode] = useState<Mode>('solo')
  const [level, setLevel] = useState<LevelChoice>('easy')
  const [questionCount, setQuestionCount] = useState(10)
  const [playerNames, setPlayerNames] = useState<string[]>(['', ''])

  const [quizQuestions, setQuizQuestions] = useState<Question[]>([])
  const [players, setPlayers] = useState<string[]>([])
  const [scores, setScores] = useState<number[]>([])
  const [userAnswers, setUserAnswers] = useState<(number | null)[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [answered, setAnswered] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setAllQuestions(await fetchQuestions())
    } catch {
      setError('تعذّر تحميل الأسئلة')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      if (cancelled) return
      await load()
    }

    void run()

    return () => {
      cancelled = true
    }
  }, [load])

  const counts = useMemo(
    () => ({
      easy: allQuestions.filter((q) => q.level === 'easy').length,
      medium: allQuestions.filter((q) => q.level === 'medium').length,
      hard: allQuestions.filter((q) => q.level === 'hard').length,
      total: allQuestions.length,
    }),
    [allQuestions],
  )

  const poolSize = level === 'random' ? counts.total : counts[level]

  // ───── أفعال ─────
  const startQuiz = () => {
    const pool = level === 'random' ? allQuestions : allQuestions.filter((q) => q.level === level)
    if (pool.length === 0) return
    const picked = shuffle(pool).slice(0, Math.min(questionCount, pool.length))

    const names =
      mode === 'multi'
        ? playerNames.map((n, i) => n.trim() || `اللاعب ${i + 1}`)
        : ['أنت']

    setQuizQuestions(picked)
    setPlayers(names)
    setScores(names.map(() => 0))
    setUserAnswers(picked.map(() => null))
    setCurrentIndex(0)
    setSelected(null)
    setAnswered(false)
    setStage('quiz')
  }

  const currentPlayer = currentIndex % Math.max(1, players.length)

  const selectAnswer = (idx: number) => {
    if (answered) return
    const q = quizQuestions[currentIndex]
    setSelected(idx)
    setAnswered(true)
    setUserAnswers((prev) => prev.map((v, i) => (i === currentIndex ? idx : v)))
    if (idx === q.correctAnswer) {
      setScores((prev) => prev.map((s, i) => (i === currentPlayer ? s + 1 : s)))
    }
  }

  const next = () => {
    if (currentIndex + 1 < quizQuestions.length) {
      setCurrentIndex((v) => v + 1)
      setSelected(null)
      setAnswered(false)
    } else {
      setStage('result')
    }
  }

  const quit = () => setStage('setup')

  const addPlayer = () =>
    setPlayerNames((prev) => (prev.length < MAX_PLAYERS ? [...prev, ''] : prev))
  const removePlayer = (i: number) =>
    setPlayerNames((prev) => (prev.length > MIN_PLAYERS ? prev.filter((_, k) => k !== i) : prev))
  const renamePlayer = (i: number, v: string) =>
    setPlayerNames((prev) => prev.map((n, k) => (k === i ? v : n)))

  // ───── حالات التحميل / الخطأ ─────
  if (loading) {
    return (
      <AppShell>
        <View style={{ paddingVertical: 80, alignItems: 'center', gap: 16 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Txt size="sm" color={colors.mutedForeground}>
            جارٍ تحميل الأسئلة...
          </Txt>
        </View>
      </AppShell>
    )
  }

  if (error) {
    return (
      <AppShell>
        <View style={{ paddingVertical: 80, alignItems: 'center', gap: 16 }}>
          <X size={48} color={colors.mutedForeground} />
          <Txt size="base" color={colors.mutedForeground}>
            {error}
          </Txt>
          <Button title="إعادة المحاولة" onPress={load} />
        </View>
      </AppShell>
    )
  }

  const currentQ = quizQuestions[currentIndex]
  const isLast = currentIndex + 1 >= quizQuestions.length
  const totalScore = scores.reduce((a, b) => a + b, 0)
  const pct = quizQuestions.length ? Math.round((totalScore / quizQuestions.length) * 100) : 0

  const canStart = poolSize > 0

  return (
    <AppShell>
      <View style={{ maxWidth: 768, width: '100%', alignSelf: 'center', gap: 28 }}>
        {stage === 'setup' ? (
          <View style={{ gap: 20 }}>
            {/* إحصائيات */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { label: 'المجموع', value: counts.total },
                { label: 'صعب', value: counts.hard },
                { label: 'متوسط', value: counts.medium },
                { label: 'سهل', value: counts.easy },
              ].map((s) => (
                <View
                  key={s.label}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    paddingVertical: 8,
                    paddingHorizontal: 4,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                  }}
                >
                  <Txt size="lg" weight="bold" style={{ textAlign: 'center' }}>
                    {s.value}
                  </Txt>
                  <Txt size="xs" color={colors.mutedForeground} style={{ textAlign: 'center' }}>
                    {s.label}
                  </Txt>
                </View>
              ))}
            </View>

            {/* نمط اللعب */}
            <Card>
              <Txt size="base" weight="semibold" style={{width:"100%", textAlign: 'right'}}>
                نمط اللعب
              </Txt>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {(
                  [
                    { key: 'solo', label: 'فردي', Icon: User },
                    { key: 'multi', label: 'لعب جماعي', Icon: Users },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = mode === key
                  return (
                    <Button
                      key={key}
                      variant={active ? 'default' : 'outline'}
                      onPress={() => setMode(key)}
                      style={{ flex: 1, height: 52, gap: 8 }}
                    >
                      <Icon size={18} color={active ? colors.primaryForeground : colors.foreground} />
                      <Txt
                        size="sm"
                        weight="medium"
                        color={active ? colors.primaryForeground : colors.foreground}
                      >
                        {label}
                      </Txt>
                    </Button>
                  )
                })}
              </View>
            </Card>

            {/* اللاعبون */}
            {mode === 'multi' ? (
              <Card>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Txt size="base" weight="semibold">
                    اللاعبون
                  </Txt>
                  <Badge variant="secondary">
                    {playerNames.length} / {MAX_PLAYERS}
                  </Badge>
                </View>
                <Txt size="sm" color={colors.mutedForeground} style={{textAlign: 'right'}}>
                  يتناوب اللاعبون على الأسئلة بالترتيب على نفس الجهاز.
                </Txt>
                <View style={{ gap: 10 }}>
                  {playerNames.map((name, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        value={name}
                        onChangeText={(v) => renamePlayer(i, v)}
                        placeholder={`اللاعب ${i + 1}`}
                        placeholderTextColor={colors.mutedForeground}
                        maxLength={16}
                        style={{
                          flex: 1,
                          height: 44,
                          borderWidth: 1,
                          borderColor: colors.input,
                          borderRadius: radius.lg,
                          paddingHorizontal: 12,
                          textAlign: 'right',
                          writingDirection: 'rtl',
                          fontSize: 14,
                          fontFamily: font.regular,
                          color: colors.foreground,
                        }}
                      />
                      <Pressable
                        onPress={() => removePlayer(i)}
                        disabled={playerNames.length <= MIN_PLAYERS}
                        style={{ padding: 8, opacity: playerNames.length <= MIN_PLAYERS ? 0.3 : 1 }}
                      >
                        <Trash2 size={18} color={colors.destructive} />
                      </Pressable>
                    </View>
                  ))}
                </View>
                {playerNames.length < MAX_PLAYERS ? (
                  <Button variant="outline" onPress={addPlayer} style={{ gap: 6, height: '50' }}>
                    <Plus size={16} color={colors.foreground} />
                    <Txt size="sm" weight="medium">
                      إضافة لاعب
                    </Txt>
                  </Button>
                ) : null}
              </Card>
            ) : null}

            {/* المستوى */}
            <Card>
              <Txt size="base" weight="semibold" style={{width:"100%", textAlign: 'right'}}>
                مستوى الأسئلة
              </Txt>
              <View style={{ gap: 10 }}>
                {levelOptions.map((opt) => {
                  const active = level === opt.key
                  const count = opt.key === 'random' ? counts.total : counts[opt.key]
                  return (
                    <Pressable key={opt.key} onPress={() => setLevel(opt.key)}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          padding: 14,
                          borderRadius: radius.xl,
                          borderWidth: active ? 2 : 1,
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: colors.card,
                        }}
                      >
                        <View style={{ flex: 1, gap: 5 }}>
                          <Txt size="base" weight={active ? 'bold' : 'medium'} style={{width:'100%', textAlign: 'right'}}>
                            {opt.label}
                          </Txt>
                          <Txt size="xs" color={colors.mutedForeground} style={{width:'100%', textAlign: 'right'}}>
                            {opt.subtitle}
                          </Txt>
                        </View>
                        {opt.key === 'random' ? (
                          <Shuffle size={16} color={colors.mutedForeground} />
                        ) : null}
                        <Badge variant={active ? 'default' : 'outline'}>{count}</Badge>
                        
                      </View>
                    </Pressable>
                  )
                })}
              </View>
            </Card>

            {/* عدد الأسئلة */}
            <Card>
              <Txt size="base" weight="semibold" style={{width:"100%", textAlign: 'right'}}>
                عدد الأسئلة
              </Txt>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {countOptions.map((n) => {
                  const active = questionCount === n
                  return (
                    <Pressable key={n} onPress={() => setQuestionCount(n)} style={{ flex: 1 }}>
                      <View
                        style={{
                          height: 56,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: radius.xl,
                          borderWidth: active ? 2 : 1,
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: active ? colors.primary : colors.card,
                        }}
                      >
                        <Txt
                          size="lg"
                          weight="bold"
                          color={active ? colors.primaryForeground : colors.foreground}
                        >
                          {n}
                        </Txt>
                      </View>
                    </Pressable>
                  )
                })}
              </View>
              {poolSize > 0 && questionCount > poolSize ? (
                <Txt size="sm" color={colors.mutedForeground}>
                  المتاح في هذا المستوى {poolSize} سؤال فقط، وسيتم استخدامها كلها.
                </Txt>
              ) : null}
            </Card>

            <Button
              disabled={!canStart}
              onPress={startQuiz}
              style={{ height: 56, gap: 8 }}
            >
              <Play size={18} color={colors.primaryForeground} />
              <Txt size="base" weight="bold" color={colors.primaryForeground}>
                {mode === 'multi' ? 'ابدأ التحدي' : 'ابدأ الاختبار'}
              </Txt>
            </Button>
          </View>
        ) : null}

        {/* ═════════════ الاختبار ═════════════ */}
        {stage === 'quiz' && currentQ ? (
          <View style={{ gap: 20 }}>
            <View
              style={{
                flexDirection: 'row-reverse',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <Pressable onPress={quit} style={{ padding: 6 }}>
                <X size={22} color={colors.foreground} />
              </Pressable>
              <Txt size="sm" color={colors.mutedForeground}>
                السؤال {currentIndex + 1} من {quizQuestions.length}
              </Txt>
              <Badge variant="secondary">
                {levelLabels[currentQ.level as Level] ?? currentQ.level}
              </Badge>
            </View>

            <Progress value={((currentIndex + 1) / quizQuestions.length) * 100} />

            {/* لوحة اللاعبين */}
            {mode === 'multi' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {players.map((p, i) => {
                  const active = i === currentPlayer
                  return (
                    <View
                      key={i}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: radius.xl,
                        borderWidth: active ? 2 : 1,
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primary : colors.card,
                      }}
                    >
                      <Txt
                        size="sm"
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.primaryForeground : colors.foreground}
                      >
                        {p}
                      </Txt>
                      <Txt
                        size="sm"
                        weight="bold"
                        color={active ? colors.primaryForeground : colors.primary}
                      >
                        :{scores[i]}
                      </Txt>
                    </View>
                  )
                })}
              </View>
            ) : null}

            {mode === 'multi' ? (
              <Txt size="base" weight="semibold" color={colors.primary} style={{textAlign: 'right'}}>
                الدور على: {players[currentPlayer]}
              </Txt>
            ) : null}

            <Card>
              <Txt size="xl" weight="semibold" lh={32} style={{ textAlign: 'right' }}>
                {currentQ.questionName}
              </Txt>
            </Card>

            <View style={{ gap: 12 }}>
              {currentQ.answers.map((option, index) => {
                const isCorrect = index === currentQ.correctAnswer
                const isChosen = selected === index
                const borderColor = !answered
                  ? colors.border
                  : isCorrect
                    ? colors.primary
                    : isChosen
                      ? colors.destructive
                      : colors.border
                return (
                  <Pressable
                    key={index}
                    onPress={() => selectAnswer(index)}
                    disabled={answered}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        borderRadius: radius.xl,
                        borderWidth: 1.5,
                        borderColor,
                        backgroundColor: colors.card,
                        padding: 14,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: radius.lg,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: 1,
                          borderColor,
                        }}
                      >
                        <Txt size="sm" weight="bold">
                          {letters[index] ?? index + 1}
                        </Txt>
                      </View>
                      <Txt size="sm" weight="medium" lh={24} style={{ flex: 1, textAlign: 'right' }}>
                        {option}
                      </Txt>
                      {answered && isCorrect ? (
                        <Badge variant="default">
                          <Check size={14} color={colors.primaryForeground} />
                        </Badge>
                      ) : null}
                      {answered && isChosen && !isCorrect ? (
                        <Badge variant="destructive">
                          <X size={14} color={colors.primaryForeground} />
                        </Badge>
                      ) : null}
                    </View>
                  </Pressable>
                )
              })}
            </View>

            {/* زر التالي: تحت آخر خيار مباشرة */}
            <Button
              disabled={!answered}
              title={isLast ? 'عرض النتائج' : 'السؤال التالي'}
              onPress={next}
              style={{ height: 52, marginTop: 25 }}
            />
          </View>
        ) : null}

        {/* ═════════════ النتائج ═════════════ */}
        {stage === 'result' ? (
          <View style={{ gap: 24 }}>
            {mode === 'solo' ? (
              <Card>
                <View style={{ alignItems: 'center', gap: 12 }}>
                  <Txt size="sm" color={colors.mutedForeground}>
                    نتيجتك
                  </Txt>
                  <Txt size="5xl" weight="bold">
                    {pct}٪
                  </Txt>
                  <Txt size="base" color={colors.mutedForeground}>
                    {totalScore} / {quizQuestions.length}
                  </Txt>
                  <Txt size="lg" weight="bold" color={colors.primary}>
                    {pct >= 90
                      ? 'ممتاز! أداء رائع'
                      : pct >= 70
                        ? 'جيد جداً! استمر'
                        : pct >= 50
                          ? 'جيد، يمكنك التحسين'
                          : 'تحتاج للمزيد من الدراسة'}
                  </Txt>
                </View>
              </Card>
            ) : (
              <Card>
                <View style={{ alignItems: 'center', gap: 8 }}>
                  <Trophy size={40} color={colors.primary} />
                  <Txt size="sm" color={colors.mutedForeground}>
                    الفائز
                  </Txt>
                  {(() => {
                    const max = Math.max(...scores)
                    const winners = players.filter((_, i) => scores[i] === max)
                    return (
                      <Txt size="2xl" weight="bold">
                        {winners.length > 1 ? `تعادل: ${winners.join(' و ')}` : winners[0]}
                      </Txt>
                    )
                  })()}
                </View>
                <Separator />
                <Txt size="base" weight="semibold">
                  الترتيب
                </Txt>
                <View style={{ gap: 8 }}>
                  {players
                    .map((name, i) => ({ name, score: scores[i] }))
                    .sort((a, b) => b.score - a.score)
                    .map((p, rank) => (
                      <View
                        key={p.name + rank}
                        style={{
                          flexDirection: 'row-reverse',
                          alignItems: 'center',
                          gap: 12,
                          padding: 12,
                          borderRadius: radius.lg,
                          borderWidth: 1,
                          borderColor: rank === 0 ? colors.primary : colors.border,
                          backgroundColor: colors.card,
                        }}
                      >
                        <Badge variant={rank === 0 ? 'default' : 'secondary'}>{rank + 1}</Badge>
                        <Txt size="base" weight="medium" style={{ flex: 1 }}>
                          {p.name}
                        </Txt>
                        <Txt size="base" weight="bold">
                          {p.score} / {Math.ceil(quizQuestions.length / players.length)}
                        </Txt>
                      </View>
                    ))}
                </View>
              </Card>
            )}

            {/* مراجعة الإجابات */}
            <View style={{ gap: 10 }}>
              <Txt size="base" weight="semibold">
                مراجعة الإجابات
              </Txt>
              {quizQuestions.map((q, i) => {
                const ua = userAnswers[i]
                const correct = ua === q.correctAnswer
                return (
                  <View
                    key={q.id + '-' + i}
                    style={{
                      flexDirection: 'row-reverse',
                      gap: 10,
                      padding: 12,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: correct ? colors.primary : colors.destructive,
                      backgroundColor: colors.card,
                    }}
                  >
                    <View style={{ paddingTop: 2 }}>
                      {correct ? (
                        <Check size={18} color={colors.primary} />
                      ) : (
                        <X size={18} color={colors.destructive} />
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt size="sm" weight="semibold" lh={22}>
                        {i + 1}. {q.questionName}
                      </Txt>
                      {mode === 'multi' ? (
                        <Txt size="xs" color={colors.mutedForeground}>
                          {players[i % players.length]}
                        </Txt>
                      ) : null}
                      {!correct ? (
                        <>
                          <Txt size="xs" weight="semibold" color={colors.primary}>
                            الصحيحة: {q.answers[q.correctAnswer]}
                          </Txt>
                          {ua !== null && ua !== undefined ? (
                            <Txt size="xs" color={colors.destructive}>
                              إجابته: {q.answers[ua]}
                            </Txt>
                          ) : null}
                        </>
                      ) : null}
                    </View>
                  </View>
                )
              })}
            </View>

            <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
              <Button variant="outline" onPress={quit} style={{ flex: 1, gap: 6, height: '50'}}>
                <RotateCcw size={16} color={colors.foreground} />
                <Txt size="sm" weight="medium">
                  تغيير الإعدادات
                </Txt>
              </Button>
              <Button onPress={startQuiz} style={{ flex: 1, gap: 6, height: '50' }}>
                <Play size={16} color={colors.primaryForeground} />
                <Txt size="sm" weight="medium" color={colors.primaryForeground}>
                  إعادة الاختبار
                </Txt>
              </Button>
            </View>
          </View>
        ) : null}
      </View>
    </AppShell>
  )
}