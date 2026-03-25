import { useEffect, useMemo, useState } from 'react'
import { loadQuestionBank } from './questionBank'
import type { ReviewQuestion } from './types'

const OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F']
const LS_KEY = 'smart-exam-pro-v5'

type Mode = 'practice' | 'exam' | 'random'
type FilterType = 'all' | 'wrong' | 'favorite' | 'unanswered'

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
}

function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
  }
  return arr
}

const defaultState = {
  mode: 'practice' as Mode,
  isSubmitted: false,
  answers: {} as Record<string, string[]>,
  favorites: {} as Record<string, boolean>,
  practiceRevealed: {} as Record<string, boolean>,
  elapsedSeconds: 0,
  randomIds: [] as string[]
}

export default function App() {
  const [questionBank, setQuestionBank] = useState<ReviewQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  
  const [appState, setAppState] = useState<typeof defaultState>(() => {
    try {
      const raw = localStorage.getItem(LS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        return { ...defaultState, ...parsed }
      }
    } catch {}
    return defaultState
  })

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(appState))
  }, [appState])

  const updateState = (updates: Partial<typeof defaultState>) => {
    setAppState((p) => ({ ...p, ...updates }))
  }

  const [filter, setFilter] = useState<FilterType>('all')
  const [index, setIndex] = useState(0)

  const { mode, isSubmitted, answers, favorites, practiceRevealed, elapsedSeconds, randomIds } = appState
  const isPracticeLike = mode === 'practice' || mode === 'random'

  useEffect(() => {
    let active = true
    loadQuestionBank()
      .then((data) => {
        if (!active) return
        setQuestionBank(data)
        
        // 当恢复状态为随机模式但无有效随机序列时，重新生成
        if (appState.mode === 'random' && (appState.randomIds.length === 0 || appState.randomIds.length !== data.length)) {
          setAppState(p => ({ ...p, randomIds: shuffleArray(data.map(q => q.id)) }))
        }

        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(error instanceof Error ? error.message : '题库加载失败')
        setLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (loading || isSubmitted || questionBank.length === 0) return
    const timer = window.setInterval(() => setAppState((p) => ({...p, elapsedSeconds: p.elapsedSeconds + 1})), 1000)
    return () => window.clearInterval(timer)
  }, [loading, isSubmitted, questionBank.length])

  const displayQuestions = useMemo(() => {
    let filtered = questionBank.filter((q) => {
      const ans = answers[q.id] || []
      const hasAns = ans.length > 0
      const isCorrect = hasAns && ans.length === q.answerSet.size && ans.every((x: string) => q.answerSet.has(x))
      
      if (filter === 'favorite') return favorites[q.id]
      if (filter === 'unanswered') return !hasAns
      if (filter === 'wrong') {
        if (mode === 'exam' && !isSubmitted) return false
        return hasAns && !isCorrect
      }
      return true
    })

    if (mode === 'random' && randomIds.length > 0) {
      filtered.sort((a, b) => {
        const idxA = randomIds.indexOf(a.id)
        const idxB = randomIds.indexOf(b.id)
        return idxA - idxB
      })
    }
    
    return filtered
  }, [questionBank, answers, favorites, filter, mode, isSubmitted, randomIds])

  useEffect(() => {
    if (displayQuestions.length > 0 && index >= displayQuestions.length) {
      setIndex(Math.max(0, displayQuestions.length - 1))
    }
  }, [displayQuestions.length, index])

  const current = displayQuestions[index]
  const answeredCount = Object.keys(answers).filter(k => answers[k].length > 0).length
  const total = questionBank.length

  const stats = useMemo(() => {
    let correct = 0
    let wrong = 0
    let missed = 0
    questionBank.forEach((q) => {
      const ans = answers[q.id] || []
      if (ans.length === 0) {
        missed++
        return
      }
      const isCorrect = ans.length === q.answerSet.size && ans.every((x: string) => q.answerSet.has(x))
      if (isCorrect) correct++
      else wrong++
    })
    const accuracy = (correct + wrong) > 0 ? Math.round((correct / (correct + wrong)) * 100) : 0
    return { correct, wrong, missed, accuracy }
  }, [answers, questionBank])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (loading || !current) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      const k = e.key.toUpperCase()
      if (k === 'ARROWRIGHT') setIndex(p => Math.min(p + 1, displayQuestions.length - 1))
      if (k === 'ARROWLEFT') setIndex(p => Math.max(p - 1, 0))
      if (k === 'F') updateState({ favorites: { ...favorites, [current.id]: !favorites[current.id] } })
      if (OPTIONS.includes(k) && !isSubmitted) handleOptionClick(k)
      if (e.key === 'Enter' && !isSubmitted && isPracticeLike && current.isMultiple) {
        updateState({ practiceRevealed: { ...practiceRevealed, [current.id]: true } })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loading, current, displayQuestions.length, isSubmitted, answers, favorites, practiceRevealed, isPracticeLike])

  function handleOptionClick(opt: string) {
    if (!current || isSubmitted) return
    if (isPracticeLike && practiceRevealed[current.id]) return

    const currentAns = answers[current.id] || []
    let nextAns: string[] = []
    let willReveal = false
    
    if (current.isMultiple) {
      if (currentAns.includes(opt)) {
        nextAns = currentAns.filter((x: string) => x !== opt)
      } else {
        nextAns = [...currentAns, opt].sort()
      }
    } else {
      nextAns = [opt]
      willReveal = true
    }

    const newAnswers = { ...answers, [current.id]: nextAns }
    const newRevealed = { ...practiceRevealed }
    if (willReveal && isPracticeLike) {
      newRevealed[current.id] = true
    }

    updateState({ answers: newAnswers, practiceRevealed: newRevealed })
  }

  function submitExam() {
    if (window.confirm('确定要交卷并查看成绩吗？')) {
      setFilter('all')
      updateState({ isSubmitted: true })
      setIndex(0)
    }
  }

  function resetAll() {
    if (window.confirm(`确定要清空 [${getModeName(mode)}] 的记录并重新开始吗？`)) {
      setFilter('all')
      setIndex(0)
      const newRandomIds = mode === 'random' ? shuffleArray(questionBank.map(q => q.id)) : [];
      setAppState({ 
        ...defaultState, 
        mode, 
        favorites, 
        randomIds: newRandomIds 
      })
    }
  }

  function enterMode(newMode: Mode) {
    if (newMode === mode) return;
    if (Object.keys(answers).length > 0) {
      if (!window.confirm(`切换到【${getModeName(newMode)}】将清空当前的答题进度（个人收藏会保留），确定吗？`)) return;
    }
    
    let newRandomIds = appState.randomIds;
    if (newMode === 'random') {
      newRandomIds = shuffleArray(questionBank.map(q => q.id));
    }
    
    setFilter('all')
    setIndex(0)
    setAppState({ 
      ...defaultState, 
      mode: newMode, 
      favorites,
      randomIds: newRandomIds 
    })
  }

  function getModeName(m: Mode) {
    if (m === 'practice') return '顺序练习';
    if (m === 'random') return '随机刷题';
    return '模拟考试';
  }

  if (loading) return <div className="full-center">题库加载中...</div>
  if (loadError) return <div className="full-center text-danger">{loadError}</div>

  const currentAns = current ? (answers[current.id] || []) : []
  const showFeedback = isSubmitted || (isPracticeLike && practiceRevealed[current?.id])
  const isCurrentCorrect = current && currentAns.length === current.answerSet.size && currentAns.every((x: string) => current.answerSet.has(x))

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <h2>📚 考题训练中心</h2>
        </div>

        <div className="sidebar-menu">
          <button className={`menu-btn ${mode === 'practice' ? 'active' : ''}`} onClick={() => enterMode('practice')}>📖 顺序练习</button>
          <button className={`menu-btn ${mode === 'random' ? 'active' : ''}`} onClick={() => enterMode('random')}>🎲 随机刷题</button>
          <button className={`menu-btn ${mode === 'exam' ? 'active' : ''}`} onClick={() => enterMode('exam')}>🏆 模拟考试</button>
        </div>

        <div className="sidebar-stats">
          <div className="stat-timer"><span className="icon">⏱</span> {formatTime(elapsedSeconds)}</div>
          <div className="stat-progress">已答: {answeredCount} / {total}</div>
        </div>

        <div className="sidebar-controls">
          <select value={filter} onChange={e => {setFilter(e.target.value as FilterType); setIndex(0);}}>
            <option value="all">全部题目</option>
            <option value="unanswered">仅看未答</option>
            <option value="favorite">我的收藏</option>
            {(isSubmitted || isPracticeLike) && <option value="wrong">仅看错题</option>}
          </select>
        </div>

        <div className="sidebar-jump">
          <button onClick={() => setIndex(p=>Math.max(0, p-1))} disabled={index===0}>上一题 (←)</button>
          <button onClick={() => setIndex(p=>Math.min(displayQuestions.length-1, p+1))} disabled={index===displayQuestions.length-1} className="btn-primary">下一题 (→)</button>
        </div>

        <div className="sidebar-grid">
          {displayQuestions.map((q, i) => {
            const ans = answers[q.id] || []
            const hasAns = ans.length > 0
            const isCorrect = ans.length === q.answerSet.size && ans.every((x: string) => q.answerSet.has(x))
            const isRevealed = isSubmitted || (isPracticeLike && practiceRevealed[q.id])
            
            let statusClass = 'unanswered'
            if (isRevealed) {
              statusClass = hasAns ? (isCorrect ? 'correct' : 'wrong') : 'missed'
            } else if (hasAns) {
              statusClass = 'answered'
            }

            return (
              <button
                key={q.id}
                title={`标准第 ${q.order} 题`}
                className={`grid-item ${statusClass} ${i === index ? 'current' : ''} ${favorites[q.id] ? 'starred' : ''}`}
                onClick={() => setIndex(i)}
              >
                {mode === 'random' ? (i + 1) : q.order}
              </button>
            )
          })}
          {displayQuestions.length === 0 && (
            <div className="empty-text">当前筛选无题目匹配</div>
          )}
        </div>
        
        <div className="sidebar-footer">
          {!isSubmitted && mode === 'exam' && (
            <button className="btn-primary full-width" onClick={submitExam}>交卷并查看成绩</button>
          )}
          <button className="btn-ghost full-width mt-2" onClick={resetAll}>重新开始【{getModeName(mode)}】</button>
        </div>
      </aside>

      <main className="main-area">
        {isSubmitted && mode === 'exam' && index === 0 && (
          <div className="report-card-container">
            <div className="report-card">
              <h2>🎉 考试完成</h2>
              <div className="report-stats">
                <div className="r-stat"><span>得分</span><strong>{stats.correct}</strong></div>
                <div className="r-stat"><span>错题</span><strong className="text-danger">{stats.wrong}</strong></div>
                <div className="r-stat"><span>未答</span><strong>{stats.missed}</strong></div>
                <div className="r-stat"><span>正确率</span><strong className="text-primary">{stats.accuracy}%</strong></div>
              </div>
            </div>
          </div>
        )}

        {current ? (
          <>
            <header className="main-header">
              <div className="q-meta">
                <span className="q-badge">{current.isMultiple ? '多选题' : '单选题'}</span>
                <span className="q-page">
                  {mode === 'random' ? `第 ${index + 1} 题` : `第 ${current.order} 题`} / 共 {displayQuestions.length} 题
                  {mode === 'random' && <span className="q-origin text-muted" style={{marginLeft: '8px', fontSize: '12px'}}>(参考原题号: {current.order})</span>}
                </span>
              </div>
              <div className="main-actions">
                <button 
                  className={`btn-icon ${favorites[current.id] ? 'active' : ''}`}
                  onClick={() => updateState({ favorites: { ...favorites, [current.id]: !favorites[current.id] } })}
                >
                  {favorites[current.id] ? '★ 取消收藏 (F)' : '☆ 收藏本题 (F)'}
                </button>
              </div>
            </header>

            <div className="main-scroll">
              <div className="question-card">
                
                {current.image && (
                  <div className="q-image">
                    <img src={current.image} alt={`Question ${current.order}`} />
                  </div>
                )}

                <div className="q-options">
                  {OPTIONS.map(opt => {
                    const isSelected = currentAns.includes(opt)
                    const isStandard = current.answerSet.has(opt)
                    
                    let optClass = 'option-btn'
                    if (isSelected) optClass += ' selected'
                    
                    if (showFeedback) {
                      if (isStandard) optClass += ' highlight-correct'
                      else if (isSelected && !isStandard) optClass += ' highlight-wrong'
                    }

                    return (
                      <button
                        key={opt}
                        className={optClass}
                        onClick={() => handleOptionClick(opt)}
                        disabled={isSubmitted || (isPracticeLike && practiceRevealed[current.id])}
                      >
                        <span className="opt-letter">{opt}</span>
                      </button>
                    )
                  })}
                </div>

                {!showFeedback && current.isMultiple && isPracticeLike && (
                  <div className="action-row">
                    <button 
                      className="btn-primary btn-large" 
                      disabled={currentAns.length === 0}
                      onClick={() => updateState({ practiceRevealed: { ...practiceRevealed, [current.id]: true } })}
                    >
                      确认选择 (Enter)
                    </button>
                  </div>
                )}

                {showFeedback && (
                  <div className={`feedback-panel ${isCurrentCorrect ? 'panel-correct' : 'panel-wrong'}`}>
                    <div className="fb-row">
                      <span>标准答案：<strong>{[...current.answerSet].join('、')}</strong></span>
                      {currentAns.length > 0 ? (
                        <span className="fb-status">
                          {isCurrentCorrect ? '✅ 回答正确' : '❌ 回答错误'}
                        </span>
                      ) : (
                        <span className="fb-status text-danger">⚠️ 未作答</span>
                      )}
                    </div>
                    <div className="fb-row">
                      你的作答：{currentAns.length > 0 ? currentAns.join('、') : '无'}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="full-center">此筛选条件下没有匹配的题目了</div>
        )}
      </main>
    </div>
  )
}
