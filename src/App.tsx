import { useEffect, useMemo, useState } from 'react'
import { loadQuestionBank } from './questionBank'
import type { FilterMode, UserChoiceMap } from './types'
import type { ReviewQuestion } from './types'

const OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F']
const LS_KEYS = {
  choices: 'exam-review-pro:choices',
  favorites: 'exam-review-pro:favorites',
  countdown: 'exam-review-pro:countdown'
}

function equalChoices(choice: string[], answerSet: Set<string>) {
  if (choice.length !== answerSet.size) return false
  return choice.every((x) => answerSet.has(x))
}

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function App() {
  const [questionBank, setQuestionBank] = useState<ReviewQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [choices, setChoices] = useState<UserChoiceMap>(() => {
    const raw = localStorage.getItem(LS_KEYS.choices)
    if (!raw) return {}
    try {
      return JSON.parse(raw) as UserChoiceMap
    } catch {
      return {}
    }
  })
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    const raw = localStorage.getItem(LS_KEYS.favorites)
    if (!raw) return new Set<string>()
    try {
      return new Set<string>(JSON.parse(raw) as string[])
    } catch {
      return new Set<string>()
    }
  })
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [shuffle, setShuffle] = useState(false)
  const [showAnswer, setShowAnswer] = useState(true)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [countdownSeconds, setCountdownSeconds] = useState<number>(() => {
    const raw = localStorage.getItem(LS_KEYS.countdown)
    const n = raw ? Number(raw) : 0
    return Number.isFinite(n) ? Math.max(0, n) : 0
  })
  const [customMinutes, setCustomMinutes] = useState(60)

  useEffect(() => {
    let active = true
    loadQuestionBank()
      .then((data) => {
        if (!active) return
        setQuestionBank(data)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(error instanceof Error ? error.message : '题库加载失败')
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(LS_KEYS.choices, JSON.stringify(choices))
  }, [choices])

  useEffect(() => {
    localStorage.setItem(LS_KEYS.favorites, JSON.stringify([...favorites]))
  }, [favorites])

  useEffect(() => {
    localStorage.setItem(LS_KEYS.countdown, String(countdownSeconds))
  }, [countdownSeconds])

  useEffect(() => {
    const timer = setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (countdownSeconds <= 0) return
    const timer = setInterval(() => {
      setCountdownSeconds((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdownSeconds])

  const orderedQuestions = useMemo(() => {
    if (!shuffle) return questionBank
    const cloned = [...questionBank]
    for (let i = cloned.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[cloned[i], cloned[j]] = [cloned[j], cloned[i]]
    }
    return cloned
  }, [shuffle, questionBank])

  const visibleQuestions = useMemo(() => {
    return orderedQuestions.filter((q) => {
      const selected = choices[q.id] ?? []
      const answered = selected.length > 0
      const isCorrect = equalChoices(selected, q.answerSet)
      const isWrong = answered && !isCorrect

      if (filterMode === 'all') return true
      if (filterMode === 'wrong') return isWrong
      if (filterMode === 'unanswered') return !answered
      return favorites.has(q.id)
    })
  }, [orderedQuestions, choices, filterMode, favorites])

  useEffect(() => {
    if (index >= visibleQuestions.length) {
      setIndex(Math.max(0, visibleQuestions.length - 1))
    }
  }, [index, visibleQuestions.length])

  const current = visibleQuestions[index]

  const stats = useMemo(() => {
    const total = questionBank.length
    let answered = 0
    let correct = 0
    let wrong = 0

    for (const q of questionBank) {
      const selected = choices[q.id] ?? []
      if (selected.length === 0) continue
      answered += 1
      if (equalChoices(selected, q.answerSet)) {
        correct += 1
      } else {
        wrong += 1
      }
    }

    return {
      total,
      answered,
      correct,
      wrong,
      accuracy: answered === 0 ? 0 : Math.round((correct / answered) * 100)
    }
  }, [choices, questionBank])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!current) return
      const key = event.key.toUpperCase()
      if (key === 'ARROWRIGHT') {
        setIndex((prev) => Math.min(prev + 1, visibleQuestions.length - 1))
      }
      if (key === 'ARROWLEFT') {
        setIndex((prev) => Math.max(prev - 1, 0))
      }
      if (key === 'F') {
        setFavorites((prev) => {
          const next = new Set(prev)
          if (next.has(current.id)) next.delete(current.id)
          else next.add(current.id)
          return next
        })
      }
      if (OPTIONS.includes(key)) {
        handleChoose(key)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current, visibleQuestions.length, choices])

  function handleChoose(option: string) {
    if (!current) return
    setChoices((prev) => {
      const currentChoice = prev[current.id] ?? []
      if (!current.isMultiple) {
        return { ...prev, [current.id]: [option] }
      }

      const exists = currentChoice.includes(option)
      const nextChoice = exists
        ? currentChoice.filter((x) => x !== option)
        : [...currentChoice, option].sort()

      return { ...prev, [current.id]: nextChoice }
    })
  }

  function clearCurrent() {
    if (!current) return
    setChoices((prev) => ({ ...prev, [current.id]: [] }))
  }

  function resetAllProgress() {
    setChoices({})
    setFavorites(new Set<string>())
    setElapsedSeconds(0)
    setCountdownSeconds(0)
    setIndex(0)
  }

  const currentChoice = current ? choices[current.id] ?? [] : []
  const isCurrentCorrect = current ? equalChoices(currentChoice, current.answerSet) : false

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>题库复习系统 Pro</h1>
          <p>专业刷题 · 智能筛选 · 数据化复习</p>
        </div>
        <div className="timers">
          <div className="chip">学习时长 {formatTime(elapsedSeconds)}</div>
          <div className={`chip ${countdownSeconds === 0 ? '' : 'chip-warn'}`}>
            考试倒计时 {formatTime(countdownSeconds)}
          </div>
        </div>
      </header>

      <section className="stats-grid">
        <div className="card"><span>总题量</span><strong>{stats.total}</strong></div>
        <div className="card"><span>已作答</span><strong>{stats.answered}</strong></div>
        <div className="card"><span>正确率</span><strong>{stats.accuracy}%</strong></div>
        <div className="card"><span>错题数</span><strong>{stats.wrong}</strong></div>
      </section>

      <section className="toolbar card">
        <div className="toolbar-group">
          <label>题目筛选</label>
          <select value={filterMode} onChange={(e) => { setFilterMode(e.target.value as FilterMode); setIndex(0) }}>
            <option value="all">全部题目</option>
            <option value="wrong">仅错题</option>
            <option value="unanswered">仅未答</option>
            <option value="favorited">仅收藏</option>
          </select>
        </div>

        <div className="toolbar-group">
          <label>考试计时</label>
          <div className="inline">
            <input
              type="number"
              min={1}
              max={300}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(Number(e.target.value) || 60)}
            />
            <button onClick={() => setCountdownSeconds(customMinutes * 60)}>开始</button>
            <button className="ghost" onClick={() => setCountdownSeconds(0)}>清空</button>
          </div>
        </div>

        <div className="toolbar-group toolbar-actions">
          <button onClick={() => { setShuffle((prev) => !prev); setIndex(0) }}>
            {shuffle ? '关闭乱序' : '开启乱序'}
          </button>
          <button className="ghost" onClick={() => setShowAnswer((prev) => !prev)}>
            {showAnswer ? '隐藏答案' : '显示答案'}
          </button>
          <button className="danger" onClick={resetAllProgress}>重置记录</button>
        </div>
      </section>

      {loading && (
        <section className="card empty">题库加载中，请稍候...</section>
      )}

      {loadError && (
        <section className="card empty">{loadError}</section>
      )}

      {!loading && !loadError && !current && (
        <section className="card empty">
          当前筛选下没有题目，请切换筛选条件。
        </section>
      )}

      {!loading && !loadError && current && (
        <section className="question card">
          <div className="question-head">
            <div>
              <h2>第 {current.order} 题</h2>
              <small>页面 {current.page} · {current.isMultiple ? '多选题' : '单选题'}</small>
            </div>
            <div className="question-meta">
              <button
                className={favorites.has(current.id) ? 'favorite active' : 'favorite'}
                onClick={() => {
                  setFavorites((prev) => {
                    const next = new Set(prev)
                    if (next.has(current.id)) next.delete(current.id)
                    else next.add(current.id)
                    return next
                  })
                }}
              >
                {favorites.has(current.id) ? '已收藏' : '收藏'}
              </button>
              <span>{index + 1} / {visibleQuestions.length}</span>
            </div>
          </div>

          {current.image && (
            <div className="image-wrap">
              <img src={current.image} alt={`第${current.order}题`} />
            </div>
          )}

          <div className="options-grid">
            {OPTIONS.map((option) => {
              const selected = currentChoice.includes(option)
              return (
                <button
                  key={option}
                  className={selected ? 'option selected' : 'option'}
                  onClick={() => handleChoose(option)}
                >
                  {option}
                </button>
              )
            })}
          </div>

          <div className="answer-panel">
            <div>我的答案：{currentChoice.length === 0 ? '未作答' : currentChoice.join('、')}</div>
            {showAnswer && (
              <div>
                标准答案：{[...current.answerSet].join('、')}
                {currentChoice.length > 0 && (
                  <span className={isCurrentCorrect ? 'ok' : 'bad'}>
                    {isCurrentCorrect ? '（回答正确）' : '（回答错误）'}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="question-actions">
            <button onClick={() => setIndex((prev) => Math.max(prev - 1, 0))}>上一题</button>
            <button className="ghost" onClick={clearCurrent}>清空本题答案</button>
            <button onClick={() => setIndex((prev) => Math.min(prev + 1, visibleQuestions.length - 1))}>下一题</button>
          </div>
        </section>
      )}

      <footer className="footer-tip">
        快捷键：A-F 选择选项，← / → 切题，F 收藏当前题
      </footer>
    </div>
  )
}
