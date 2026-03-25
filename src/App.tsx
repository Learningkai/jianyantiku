import { useEffect, useMemo, useState } from 'react'
import { loadQuestionBank } from './questionBank'
import type { ReviewQuestion } from './types'

const OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F']

type Mode = 'practice' | 'exam'

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${h > 0 ? String(h).padStart(2, '0') + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function App() {
  const [questionBank, setQuestionBank] = useState<ReviewQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  
  // App State
  const [mode, setMode] = useState<Mode>('practice')
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [index, setIndex] = useState(0)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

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
    return () => { active = false }
  }, [])

  const total = questionBank.length
  const current = questionBank[index]
  const answeredCount = Object.keys(answers).filter(k => answers[k].length > 0).length

  // Timer
  useEffect(() => {
    if (loading || isSubmitted || total === 0) return
    const timer = window.setInterval(() => setElapsedSeconds(p => p + 1), 1000)
    return () => window.clearInterval(timer)
  }, [loading, isSubmitted, total])

  // Keyboard navigation
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (loading || !current) return
      const k = e.key.toUpperCase()
      if (k === 'ARROWRIGHT') setIndex(p => Math.min(p + 1, total - 1))
      if (k === 'ARROWLEFT') setIndex(p => Math.max(p - 1, 0))
      // Options selection via keyboard
      if (OPTIONS.includes(k) && !isSubmitted) {
        handleOptionClick(k)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loading, current, total, isSubmitted, answers])

  function handleOptionClick(opt: string) {
    if (!current || isSubmitted) return
    
    setAnswers(prev => {
      const currentAns = prev[current.id] || []
      let nextAns: string[] = []
      
      if (current.isMultiple) {
        if (currentAns.includes(opt)) {
          nextAns = currentAns.filter(x => x !== opt)
        } else {
          nextAns = [...currentAns, opt].sort()
        }
      } else {
        nextAns = [opt]
      }
      return { ...prev, [current.id]: nextAns }
    })
  }

  function submitExam() {
    if (window.confirm('确定要交卷并查看成绩吗？')) {
      setIsSubmitted(true)
      setIndex(0) // Go back to first question to review
    }
  }

  function resetAll() {
    if (window.confirm('确定要清空所有记录重新开始吗？')) {
      setAnswers({})
      setIndex(0)
      setElapsedSeconds(0)
      setIsSubmitted(false)
    }
  }

  function changeMode(newMode: Mode) {
    if (Object.keys(answers).length > 0) {
      if (!window.confirm('切换模式将清空当前答题进度，确定吗？')) return
    }
    setMode(newMode)
    setAnswers({})
    setIndex(0)
    setElapsedSeconds(0)
    setIsSubmitted(false)
  }

  // Calculate stats
  const stats = useMemo(() => {
    let correct = 0
    let wrong = 0
    let missed = 0
    questionBank.forEach(q => {
      const ans = answers[q.id] || []
      if (ans.length === 0) {
        missed++
        return
      }
      const isCorrect = ans.length === q.answerSet.size && ans.every(x => q.answerSet.has(x))
      if (isCorrect) correct++
      else wrong++
    })
    const accuracy = (correct + wrong) > 0 ? Math.round((correct / (correct + wrong)) * 100) : 0
    return { correct, wrong, missed, accuracy }
  }, [answers, questionBank])

  if (loading) return <div className="full-center">题库加载中...</div>
  if (loadError) return <div className="full-center text-danger">{loadError}</div>

  const currentAns = current ? (answers[current.id] || []) : []
  // In practice mode, if it's single choice, we consider it "answered" the moment it's clicked.
  // Wait, practice mode immediate feedback logic:
  // If user has selected something, show feedback. Multiple choice shows feedback instantly too?
  // Let's show feedback dynamically in practice mode whenever there is a selection.
  const showFeedback = isSubmitted || (mode === 'practice' && currentAns.length > 0)
  
  const isCurrentCorrect = current && currentAns.length === current.answerSet.size && currentAns.every(x => current.answerSet.has(x))

  return (
    <div className="layout">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1 className="brand-title">Smart Exam Pro</h1>
          <div className="mode-toggle">
            <button className={mode === 'practice' ? 'active' : ''} onClick={() => changeMode('practice')}>练习模式</button>
            <button className={mode === 'exam' ? 'active' : ''} onClick={() => changeMode('exam')}>考试模式</button>
          </div>
        </div>

        <div className="sidebar-stats">
          <div className="stat-timer">
            <span className="icon">⏱</span> {formatTime(elapsedSeconds)}
          </div>
          <div className="stat-progress">进度: {answeredCount} / {total}</div>
        </div>

        <div className="sidebar-grid">
          {questionBank.map((q, i) => {
            const ans = answers[q.id] || []
            const hasAns = ans.length > 0
            const isCorrect = ans.length === q.answerSet.size && ans.every(x => q.answerSet.has(x))
            
            let statusClass = 'unanswered'
            if (isSubmitted || (mode === 'practice' && hasAns)) {
              statusClass = hasAns ? (isCorrect ? 'correct' : 'wrong') : 'missed'
            } else if (hasAns) {
              statusClass = 'answered'
            }

            return (
              <button
                key={q.id}
                className={`grid-item ${statusClass} ${i === index ? 'current' : ''}`}
                onClick={() => setIndex(i)}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
        
        <div className="sidebar-footer">
          {!isSubmitted && mode === 'exam' && (
            <button className="btn-primary full-width" onClick={submitExam}>交卷并查看成绩</button>
          )}
          {isSubmitted && (
            <div className="result-brief">
              <div className="score-row">得分：<strong>{stats.correct}</strong> / {total}</div>
              <div className="score-row">正确率：{stats.accuracy}%</div>
            </div>
          )}
          <button className="btn-ghost full-width mt-2" onClick={resetAll}>重新开始</button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main-area">
        <header className="main-header">
          <div className="q-meta">
            <span className="q-badge">{current?.isMultiple ? '多选题' : '单选题'}</span>
            <span className="q-page">所在页: {current?.page}</span>
          </div>
          <div className="q-nav">
             <button onClick={() => setIndex(p=>Math.max(0, p-1))} disabled={index===0}>上一题</button>
             <button onClick={() => setIndex(p=>Math.min(total-1, p+1))} disabled={index===total-1} className="btn-primary">下一题</button>
          </div>
        </header>

        <div className="main-scroll">
          {current && (
            <div className="question-card">
              <h2 className="q-title">第 {index + 1} 题</h2>
              
              {current.image && (
                <div className="q-image">
                  <img src={current.image} alt={`Question ${index+1}`} />
                </div>
              )}

              <div className="q-options">
                {OPTIONS.map(opt => {
                  const isSelected = currentAns.includes(opt)
                  const isStandard = current.answerSet.has(opt)
                  
                  let optClass = 'option-btn'
                  if (isSelected) optClass += ' selected'
                  
                  // Show correct/wrong visualization
                  if (showFeedback) {
                    if (isStandard) optClass += ' highlight-correct'
                    else if (isSelected && !isStandard) optClass += ' highlight-wrong'
                  }

                  return (
                    <button
                      key={opt}
                      className={optClass}
                      onClick={() => handleOptionClick(opt)}
                      disabled={isSubmitted}
                    >
                      <span className="opt-letter">{opt}</span>
                    </button>
                  )
                })}
              </div>

              {showFeedback && (
                <div className={`feedback-panel ${isCurrentCorrect ? 'panel-correct' : 'panel-wrong'}`}>
                  <div className="fb-row">
                    <span>标准答案：<strong>{[...current.answerSet].join('、')}</strong></span>
                    {currentAns.length > 0 && (
                      <span className="fb-status">
                        {isCurrentCorrect ? '✅ 回答正确' : '❌ 回答错误'}
                      </span>
                    )}
                  </div>
                  <div className="fb-row">
                    你的作答：{currentAns.length > 0 ? currentAns.join('、') : '未作答'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
