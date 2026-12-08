import { useMemo, useRef, useState } from 'react'
import {
  Brain,
  Check,
  Circle,
  Eraser,
  FlaskConical,
  Layers,
  Percent,
  Scale,
  Scan,
  Sparkles,
  Square,
  Target,
  Triangle,
  TriangleAlert,
  WandSparkles,
} from 'lucide-react'
import { Layout } from './components/Layout'
import { ConfusionMatrix } from './components/ConfusionMatrix'
import { DrawingCanvas } from './components/DrawingCanvas'
import {
  CLASS_IDS,
  FEATURE_LABELS,
  classify,
  extractFeatures,
  makeThumbnail,
  meanVector,
  type ClassId,
  type Prediction,
} from './components/features'
import {
  Card,
  Feedback,
  GhostButton,
  Hint,
  PrimaryButton,
  Progress,
  RestartButton,
  ScorePill,
  SectionTitle,
  StatBox,
} from './components/ui'
import { ovaConfig } from './ova.config'

/* ------------------------------------------------------------------ */
/* Configuração das classes                                           */
/* ------------------------------------------------------------------ */

const CLASSES: Array<{
  id: ClassId
  nome: string
  hex: string
  soft: string
  text: string
  Icon: typeof Circle
}> = [
  { id: 'circulo', nome: 'Círculo', hex: '#0369a1', soft: 'border-sky-300 bg-sky-50', text: 'text-sky-800', Icon: Circle },
  { id: 'quadrado', nome: 'Quadrado', hex: '#b45309', soft: 'border-amber-300 bg-amber-50', text: 'text-amber-800', Icon: Square },
  { id: 'triangulo', nome: 'Triângulo', hex: '#6d28d9', soft: 'border-violet-300 bg-violet-50', text: 'text-violet-800', Icon: Triangle },
]

const MAX_EXAMPLES = 60
const POINTS_PER_HIT = 10
const SCORE_TOTAL = 50

type Example = {
  id: string
  label: ClassId
  features: number[]
  thumb: string
}

type FeedbackState = { status: 'correct' | 'wrong' | 'info'; title?: string; text: string }

type Confusion = { matrix: number[][]; correct: number; total: number }

let exampleSeq = 0

function classMeta(id: ClassId) {
  return CLASSES.find((item) => item.id === id) ?? CLASSES[0]
}

function buildPrototypes(examples: Example[], excludeId?: string): Partial<Record<ClassId, number[]>> {
  const prototypes: Partial<Record<ClassId, number[]>> = {}
  for (const id of CLASS_IDS) {
    const vectors = examples
      .filter((example) => example.label === id && example.id !== excludeId)
      .map((example) => example.features)
    if (vectors.length > 0) prototypes[id] = meanVector(vectors)
  }
  return prototypes
}

function evaluate(examples: Example[]): Confusion | null {
  if (examples.length === 0) return null
  const matrix = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]
  let correct = 0

  for (const example of examples) {
    const prediction = classify(example.features, buildPrototypes(examples, example.id))
    if (!prediction) continue
    const realIndex = CLASS_IDS.indexOf(example.label)
    const predictedIndex = CLASS_IDS.indexOf(prediction.label)
    if (realIndex < 0 || predictedIndex < 0) continue
    matrix[realIndex][predictedIndex] += 1
    if (realIndex === predictedIndex) correct += 1
  }

  return { matrix, correct, total: examples.length }
}

/* ------------------------------------------------------------------ */
/* App                                                                */
/* ------------------------------------------------------------------ */

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [examples, setExamples] = useState<Example[]>([])
  const [prototypes, setPrototypes] = useState<Partial<Record<ClassId, number[]>> | null>(null)
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  const [lastFeatures, setLastFeatures] = useState<number[] | null>(null)
  const [confusion, setConfusion] = useState<Confusion | null>(null)
  const [gabarito, setGabarito] = useState<ClassId | null>(null)
  const [hasDrawing, setHasDrawing] = useState(false)
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [score, setScore] = useState(0)
  const [hits, setHits] = useState(0)
  const [tests, setTests] = useState(0)

  const counts = useMemo(
    () => ({
      circulo: examples.filter((example) => example.label === 'circulo').length,
      quadrado: examples.filter((example) => example.label === 'quadrado').length,
      triangulo: examples.filter((example) => example.label === 'triangulo').length,
    }),
    [examples],
  )

  const countsList = CLASS_IDS.map((id) => counts[id])
  const minCount = Math.min(...countsList)
  const maxCount = Math.max(...countsList)
  const allClassesPresent = minCount > 0
  const imbalanced = allClassesPresent && maxCount >= minCount * 10
  const biggestClass = CLASSES.find((item) => counts[item.id] === maxCount)
  const smallestClass = CLASSES.find((item) => counts[item.id] === minCount)

  const clearCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    setHasDrawing(false)
    setPrediction(null)
    setLastFeatures(null)
  }

  const saveExample = (label: ClassId) => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (examples.length >= MAX_EXAMPLES) {
      setFeedback({
        status: 'info',
        text: `A galeria aceita no máximo ${MAX_EXAMPLES} exemplos. Reinicie para começar uma nova coleção.`,
      })
      return
    }
    const features = extractFeatures(canvas)
    if (!features) {
      setFeedback({
        status: 'info',
        text: 'Não encontrei tinta suficiente. Desenhe um formato maior, com traço contínuo e mais centralizado no quadro.',
      })
      return
    }
    const next: Example = {
      id: `e${++exampleSeq}`,
      label,
      features,
      thumb: makeThumbnail(canvas),
    }
    const updated = [...examples, next]
    setExamples(updated)
    setPrototypes(null)
    setConfusion(null)
    setPrediction(null)
    setFeedback({
      status: 'info',
      title: `Exemplo salvo como ${classMeta(label).nome}`,
      text: `A classe ${classMeta(label).nome} agora tem ${updated.filter((example) => example.label === label).length} exemplo(s). Clique em "Treinar modelo" para recalcular os protótipos.`,
    })
    clearCanvas()
  }

  const simulateImbalance = () => {
    const donor = examples[0]
    if (!donor) {
      setFeedback({ status: 'info', text: 'Salve pelo menos um exemplo antes de simular o desbalanceamento.' })
      return
    }
    const copies: Example[] = Array.from({ length: 9 }, () => ({
      id: `e${++exampleSeq}`,
      label: donor.label,
      features: [...donor.features],
      thumb: donor.thumb,
    }))
    setExamples((current) => [...current, ...copies].slice(0, MAX_EXAMPLES))
    setPrototypes(null)
    setConfusion(null)
    setPrediction(null)
    setFeedback({
      status: 'info',
      title: 'Desbalanceamento simulado',
      text: `Copiei o primeiro exemplo mais 9 vezes. Veja o alerta de desbalanceamento: quando uma classe tem muitos mais exemplos, o modelo tende a "puxar" as previsões para ela.`,
    })
  }

  const train = () => {
    if (examples.length < 2) {
      setFeedback({
        status: 'info',
        text: 'Salve pelo menos 2 exemplos (de preferência um de cada classe) antes de treinar.',
      })
      return
    }
    const nextPrototypes = buildPrototypes(examples)
    const nextConfusion = evaluate(examples)
    setPrototypes(nextPrototypes)
    setConfusion(nextConfusion)
    setPrediction(null)

    const missing = CLASSES.filter((item) => counts[item.id] === 0)
    if (missing.length > 0) {
      setFeedback({
        status: 'info',
        title: 'Modelo treinado, mas faltam classes',
        text: `O modelo aprendeu só com ${examples.length} exemplo(s). Sem exemplos de ${missing
          .map((item) => item.nome)
          .join(', ')}, ele nunca vai prever essas classes. É a versão visual de "dados incompletos geram um modelo limitado".`,
      })
      return
    }
    setFeedback({
      status: 'correct',
      title: 'Modelo treinado',
      text: `Protótipos calculados com ${examples.length} exemplos (${CLASSES.map(
        (item) => `${item.nome}: ${counts[item.id]}`,
      ).join(' · ')}). Precisão nos exemplos salvos: ${
        nextConfusion ? Math.round((nextConfusion.correct / Math.max(nextConfusion.total, 1)) * 100) : 0
      }%.`,
    })
  }

  const predict = () => {
    if (!prototypes) {
      setFeedback({ status: 'info', text: 'Treine o modelo antes de prever. Sem exemplos, não há protótipos para comparar.' })
      return
    }
    const canvas = canvasRef.current
    if (!canvas) return
    const features = extractFeatures(canvas)
    if (!features) {
      setFeedback({
        status: 'info',
        text: 'Não encontrei tinta suficiente. Desenhe um formato maior, com traço contínuo, antes de clicar em Prever.',
      })
      return
    }

    const next = classify(features, prototypes)
    if (!next) {
      setFeedback({ status: 'info', text: 'O modelo ainda não tem protótipos suficientes para comparar.' })
      return
    }
    setPrediction(next)
    setLastFeatures(features)

    if (!gabarito) {
      setFeedback({
        status: 'info',
        title: `Previsão: ${classMeta(next.label).nome}`,
        text: `Confiança de ${Math.round(next.confidence * 100)}%. Escolha a classe que você realmente desenhou (gabarito) para validar o teste e ganhar pontos.`,
      })
      return
    }

    setTests((value) => value + 1)

    if (next.label === gabarito) {
      const maxed = score >= SCORE_TOTAL
      setScore((value) => Math.min(SCORE_TOTAL, value + POINTS_PER_HIT))
      setHits((value) => Math.min(5, value + 1))
      setFeedback({
        status: 'correct',
        title: `Acertou: ${classMeta(next.label).nome}`,
        text: `O modelo previu ${classMeta(next.label).nome} com ${Math.round(
          next.confidence * 100,
        )}% de confiança e bateu com o seu gabarito. ${
          maxed ? 'Você já está com a pontuação máxima!' : `+${POINTS_PER_HIT} pontos.`
        }`,
      })
      return
    }

    setFeedback({
      status: 'wrong',
      title: 'O modelo errou',
      text: `Você desenhou um ${classMeta(gabarito).nome}, mas o modelo previu ${classMeta(next.label).nome} com ${Math.round(
        next.confidence * 100,
      )}% de confiança. Com poucos exemplos, ou com exemplos pouco variados, o protótipo fica "torto": treine mais uma vez com outros desenhos.`,
    })
  }

  const restart = () => {
    setExamples([])
    setPrototypes(null)
    setPrediction(null)
    setLastFeatures(null)
    setConfusion(null)
    setGabarito(null)
    setFeedback(null)
    setScore(0)
    setHits(0)
    setTests(0)
    clearCanvas()
  }

  const predictedClass = prediction ? classMeta(prediction.label) : null
  const PredictedIcon = predictedClass?.Icon ?? Circle

  return (
    <Layout>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <span className="chip bg-brand-100 text-brand-700">Bloco F · Inteligência Artificial</span>
          <h2 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">{ovaConfig.tituloCurto}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{ovaConfig.subtitulo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScorePill score={score} total={SCORE_TOTAL} />
          <RestartButton onClick={restart} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="min-w-0 space-y-4">
          <Card>
            <SectionTitle
              icon={<WandSparkles size={18} />}
              title="Área de desenho"
              hint="Desenhe com o mouse ou o dedo e ensine o modelo"
            />

            <DrawingCanvas canvasRef={canvasRef} onChange={() => setHasDrawing(true)} empty={!hasDrawing} />

            <div className="mt-3 flex flex-wrap gap-2">
              <GhostButton type="button" onClick={clearCanvas} aria-label="Limpar a área de desenho">
                <Eraser size={16} aria-hidden="true" /> Limpar desenho
              </GhostButton>
              <span className="chip bg-slate-100 text-slate-600">Traço grosso · 256 × 256</span>
            </div>

            <p className="mt-3 text-xs font-black uppercase tracking-wide text-slate-500">
              Salvar o desenho como exemplo de:
            </p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {CLASSES.map((item) => {
                const Icon = item.Icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => saveExample(item.id)}
                    aria-label={`Salvar desenho como exemplo de ${item.nome}`}
                    className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-2 text-xs font-black transition hover:-translate-y-0.5 hover:shadow active:scale-[0.98] ${item.soft} ${item.text}`}
                  >
                    <Icon size={16} aria-hidden="true" /> {item.nome}
                  </button>
                )
              })}
            </div>

            {feedback ? (
              <div className="mt-3">
                <Feedback status={feedback.status} title={feedback.title}>
                  {feedback.text}
                </Feedback>
              </div>
            ) : (
              <div className="mt-3">
                <Hint>
                  Comece com pelo menos 2 exemplos de cada classe, variando tamanho e posição. Desenhos muito diferentes
                  entre si ensinam melhor o conceito de "círculo" do que cópias idênticas.
                </Hint>
              </div>
            )}
          </Card>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <SectionTitle
                icon={<Layers size={18} />}
                title="Galeria de exemplos"
                hint={`${examples.length} exemplo(s) salvos · agrupados por classe`}
              />
              <span className="chip bg-brand-50 text-brand-700">{examples.length}/{MAX_EXAMPLES}</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {CLASSES.map((item) => {
                const items = examples.filter((example) => example.label === item.id)
                const Icon = item.Icon
                return (
                  <div key={item.id} className={`rounded-xl border-2 p-2 ${item.soft}`}>
                    <p className={`flex items-center justify-between text-xs font-black ${item.text}`}>
                      <span className="flex items-center gap-1">
                        <Icon size={13} aria-hidden="true" /> {item.nome}
                      </span>
                      <span className="rounded-full bg-white/80 px-1.5 py-0.5 font-mono text-[10px]">{items.length}</span>
                    </p>
                    {items.length === 0 ? (
                      <p className="mt-2 text-[10px] font-semibold text-slate-500">Nenhum exemplo ainda</p>
                    ) : (
                      <div className="mt-1.5 flex max-h-[104px] flex-wrap gap-1 overflow-y-auto">
                        {items.map((example, index) => (
                          <img
                            key={example.id}
                            src={example.thumb}
                            alt={`Exemplo ${index + 1} de ${item.nome}`}
                            width={44}
                            height={44}
                            className="h-11 w-11 rounded-md border border-white bg-white object-contain shadow-sm"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <PrimaryButton type="button" onClick={train} aria-label="Treinar o modelo com os exemplos salvos">
                <Brain size={16} aria-hidden="true" /> Treinar modelo
              </PrimaryButton>
              <GhostButton
                type="button"
                onClick={simulateImbalance}
                aria-label="Simular desbalanceamento duplicando um exemplo nove vezes"
              >
                <Scale size={16} aria-hidden="true" /> Simular desbalanceamento
              </GhostButton>
            </div>

            {imbalanced ? (
              <div className="mt-3">
                <Feedback status="wrong" title="Desbalanceamento detectado">
                  A classe <strong>{biggestClass?.nome}</strong> tem {maxCount} exemplos, enquanto{' '}
                  <strong>{smallestClass?.nome}</strong> tem apenas {minCount}. Com dados desbalanceados, o modelo tende a
                  prever a classe majoritária quase sempre — é um viés nos dados, não no "cérebro" da máquina. Equilibre a
                  quantidade de exemplos de cada classe.
                </Feedback>
              </div>
            ) : (
              <div className="mt-3">
                <Hint>
                  O balanceamento ajuda: com contagens parecidas, cada protótipo representa melhor a sua classe. O botão
                  "Simular desbalanceamento" duplica um exemplo 9 vezes para você ver o efeito.
                </Hint>
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <SectionTitle icon={<Brain size={18} />} title="Modelo" hint="Protótipo médio de cada classe" />
              <span className={`chip ${prototypes ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                {prototypes ? 'Treinado' : 'Não treinado'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {CLASSES.map((item) => (
                <StatBox
                  key={item.id}
                  label={item.nome}
                  value={prototypes?.[item.id] ? `${counts[item.id]} ex.` : '—'}
                  tone={prototypes?.[item.id] ? 'good' : 'default'}
                />
              ))}
            </div>

            {confusion ? (
              <div className="mt-3">
                <ConfusionMatrix
                  labels={CLASSES.map((item) => item.nome)}
                  matrix={confusion.matrix}
                  correct={confusion.correct}
                  total={confusion.total}
                />
              </div>
            ) : (
              <div className="mt-3 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center">
                <Scan size={22} className="mx-auto text-slate-400" aria-hidden="true" />
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  Salve exemplos e clique em "Treinar modelo" para ver a matriz de confusão.
                </p>
              </div>
            )}

            {confusion && confusion.total > 0 && confusion.correct / confusion.total < 0.6 ? (
              <div className="mt-3">
                <Feedback status="info" title="Precisão baixa">
                  O modelo acertou {Math.round((confusion.correct / confusion.total) * 100)}% dos exemplos salvos. Poucos
                  exemplos, desenhos muito parecidos ou desenhos muito "bagunçados" pioram a generalização. Tente desenhar
                  com mais clareza e variar tamanho e posição.
                </Feedback>
              </div>
            ) : null}
          </Card>

          <Card>
            <SectionTitle
              icon={<Target size={18} />}
              title="Testar o modelo"
              hint="Desenhe, escolha o gabarito e clique em Prever"
            />

            <p className="text-xs font-black uppercase tracking-wide text-slate-500">O que você desenhou?</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {CLASSES.map((item) => {
                const active = gabarito === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGabarito(active ? null : item.id)}
                    aria-label={`Definir gabarito como ${item.nome}`}
                    className={`min-h-[40px] rounded-lg border-2 px-2 py-1.5 text-xs font-black transition ${
                      active ? `${item.soft} ${item.text}` : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {item.nome}
                  </button>
                )
              })}
              <button
                type="button"
                aria-pressed={gabarito === null}
                onClick={() => setGabarito(null)}
                aria-label="Testar sem gabarito"
                className={`min-h-[40px] rounded-lg border-2 px-2 py-1.5 text-xs font-black transition ${
                  gabarito === null ? 'border-slate-400 bg-slate-100 text-slate-800' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                }`}
              >
                Sem gabarito
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <PrimaryButton type="button" onClick={predict} aria-label="Prever a classe do desenho atual">
                <Sparkles size={16} aria-hidden="true" /> Prever
              </PrimaryButton>
              <GhostButton type="button" onClick={clearCanvas} aria-label="Limpar desenho para testar outro">
                <Eraser size={16} aria-hidden="true" /> Limpar
              </GhostButton>
            </div>

            {prediction && predictedClass ? (
              <div className="mt-3 rounded-xl border-2 p-3" style={{ borderColor: predictedClass.hex }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">O modelo acha que é</p>
                    <p className="flex items-center gap-1.5 text-xl font-black" style={{ color: predictedClass.hex }}>
                      <PredictedIcon size={20} aria-hidden="true" /> {predictedClass.nome}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">Confiança</p>
                    <p className="text-xl font-black text-slate-900">{Math.round(prediction.confidence * 100)}%</p>
                  </div>
                </div>

                <div className="mt-2 space-y-1.5">
                  {prediction.probs.map((prob) => {
                    const meta = classMeta(prob.label)
                    return (
                      <div key={prob.label}>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                          <span>{meta.nome}</span>
                          <span className="font-mono">{Math.round(prob.value * 100)}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${Math.round(prob.value * 100)}%`, backgroundColor: meta.hex }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <Hint>
                  A previsão compara o seu desenho com o protótipo médio de cada classe e transforma as distâncias em
                  porcentagens. Confiança alta não é garantia de acerto: um modelo treinado com poucos exemplos pode estar
                  muito "confiante" e ainda assim errar.
                </Hint>
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-2">
              <StatBox label="Testes" value={tests} />
              <StatBox label="Acertos" value={hits} tone="good" />
              <StatBox label="Aproveitamento" value={tests ? `${Math.round((hits / tests) * 100)}%` : '—'} tone="warn" />
            </div>

            <div className="mt-3">
              <Progress value={Math.min(hits, 5)} max={5} label="Testes corretos (até 50 pontos)" />
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <SectionTitle icon={<Percent size={18} />} title="Como o modelo enxerga o desenho" hint="Características extraídas de cada imagem" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FEATURE_LABELS.map((label, index) => (
              <div key={label} className="rounded-xl bg-slate-50 px-2 py-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
                <p className="font-mono text-sm font-black text-slate-800">
                  {lastFeatures ? `${Math.round((lastFeatures[index] ?? 0) * 100)}%` : '—'}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] font-semibold leading-relaxed text-slate-500">
            O modelo não "vê" a forma como nós: ele recebe números (aspecto, densidade, preenchimento, simetrias e
            cantos estimados) e compara com a média dos exemplos de cada classe. É por isso que um desenho torto pode
            confundir a previsão.
          </p>
        </Card>

        <Card>
          <SectionTitle icon={<FlaskConical size={18} />} title="Limitações e vieses" hint="O que a IA aprende depende do que você ensina" />
          <ul className="space-y-2 text-xs font-semibold leading-relaxed text-slate-700">
            <li className="flex gap-2">
              <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                <strong>Poucos exemplos:</strong> com 1 ou 2 desenhos por classe, o protótipo representa só aquela versão.
                O modelo erra mais em traços diferentes.
              </span>
            </li>
            <li className="flex gap-2">
              <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                <strong>Exemplos parecidos demais:</strong> se todos os círculos foram desenhados no mesmo lugar e tamanho,
                o modelo aprende "círculo daquele jeito", não o conceito.
              </span>
            </li>
            <li className="flex gap-2">
              <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                <strong>Desbalanceamento:</strong> quando uma classe tem muito mais exemplos, as previsões puxam para ela —
                um viés nos dados.
              </span>
            </li>
            <li className="flex gap-2">
              <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                <strong>Confiança não é certeza:</strong> 90% significa "perto do protótipo", e não "acertou". Sempre vale
                testar com exemplos novos.
              </span>
            </li>
          </ul>
          {hits >= 5 ? (
            <div className="mt-3">
              <Feedback status="correct" title="Treinador experiente">
                Você acertou 5 testes e completou os {SCORE_TOTAL} pontos. Experimente reiniciar e treinar com poucos
                exemplos: veja como a precisão cai.
              </Feedback>
            </div>
          ) : null}
        </Card>
      </div>
    </Layout>
  )
}
