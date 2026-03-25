import os

app_tsx = '''import { useEffect, useMemo, useState } from 'react'
import { loadQuestionBank } from './questionBank'
import type { ReviewQuestion } from './types'

const OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F']

type Mode = 'practice' | 'exam'

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return ${h > 0 ? String(h).padStart(2, '0') + ':' : ''}:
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
                className={grid-item  }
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
                  <img src={current.image} alt={Question } />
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
                <div className={eedback-panel }>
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
'''

styles_css = '''
:root {
  --bg: #f3f4f6;
  --surface: #ffffff;
  --sidebar-w: 320px;
  
  --primary: #4f46e5;
  --primary-hover: #4338ca;
  --primary-light: #e0e7ff;
  
  --text-main: #111827;
  --text-muted: #6b7280;
  --border: #e5e7eb;
  
  --correct: #10b981;
  --correct-bg: #d1fae5;
  --wrong: #ef4444;
  --wrong-bg: #fee2e2;
  --answered: #93c5fd;
  
  --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: Inter, system-ui, -apple-system, 'PingFang SC', sans-serif;
  background: var(--bg);
  color: var(--text-main);
  overflow: hidden;
}

.layout {
  display: flex;
  height: 100vh;
  width: 100vw;
}

/* Sidebar */
.sidebar {
  width: var(--sidebar-w);
  background: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  z-index: 10;
  box-shadow: var(--shadow-sm);
}

.sidebar-header {
  padding: 24px 20px;
  border-bottom: 1px solid var(--border);
}

.brand-title {
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 16px;
  color: var(--primary);
}

.mode-toggle {
  display: flex;
  background: var(--bg);
  border-radius: 8px;
  padding: 4px;
}

.mode-toggle button {
  flex: 1;
  border: none;
  background: transparent;
  padding: 8px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-toggle button.active {
  background: var(--surface);
  color: var(--primary);
  box-shadow: var(--shadow-sm);
}

.sidebar-stats {
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
  border-bottom: 1px solid var(--border);
  background: #f8fafc;
}

.stat-timer {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.sidebar-grid {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
  align-content: start;
}

.grid-item {
  aspect-ratio: 1;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  color: var(--text-muted);
}

.grid-item:hover {
  border-color: var(--primary);
}

.grid-item.current {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-light);
}

.grid-item.answered {
  background: var(--answered);
  color: #fff;
  border-color: var(--answered);
}

.grid-item.correct {
  background: var(--correct);
  color: #fff;
  border-color: var(--correct);
}

.grid-item.wrong {
  background: var(--wrong);
  color: #fff;
  border-color: var(--wrong);
}

.grid-item.missed {
  background: var(--border);
  color: #fff;
}

.sidebar-footer {
  padding: 20px;
  border-top: 1px solid var(--border);
  background: #f8fafc;
}

/* Base Buttons */
button {
  outline: none;
}

.btn-primary {
  background: var(--primary);
  color: #fff;
  border: none;
  padding: 10px 16px;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-primary:hover:not(:disabled) {
  background: var(--primary-hover);
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-ghost {
  background: transparent;
  color: var(--text-muted);
  border: 1px solid var(--border);
  padding: 10px 16px;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

.btn-ghost:hover {
  background: var(--border);
  color: var(--text-main);
}

.full-width {
  width: 100%;
}

.mt-2 {
  margin-top: 12px;
}

.result-brief {
  background: #fff;
  border: 1px solid var(--border);
  padding: 16px;
  border-radius: 8px;
  margin-bottom: 12px;
}

.score-row {
  margin: 4px 0;
  font-size: 14px;
}

.score-row strong {
  font-size: 20px;
  color: var(--primary);
}

/* Main Area */
.main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--bg);
}

.main-header {
  height: 64px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 32px;
  flex-shrink: 0;
}

.q-meta {
  display: flex;
  gap: 12px;
  align-items: center;
}

.q-badge {
  background: var(--primary-light);
  color: var(--primary-hover);
  padding: 4px 10px;
  border-radius: 100px;
  font-size: 12px;
  font-weight: 600;
}

.q-page {
  color: var(--text-muted);
  font-size: 13px;
}

.q-nav {
  display: flex;
  gap: 12px;
}

.q-nav button {
  padding: 8px 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-weight: 500;
  cursor: pointer;
  color: var(--text-main);
}

.q-nav button.btn-primary {
  background: var(--primary);
  color: #fff;
  border-color: var(--primary);
}

.q-nav button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.main-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 40px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.question-card {
  max-width: 800px;
  width: 100%;
  background: var(--surface);
  border-radius: 16px;
  padding: 40px;
  box-shadow: var(--shadow-md);
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.q-title {
  font-size: 24px;
  font-weight: 600;
  color: var(--text-main);
}

.q-image img {
  max-width: 100%;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.q-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(80px, 1fr));
  gap: 16px;
}

.option-btn {
  background: var(--surface);
  border: 2px solid var(--border);
  border-radius: 12px;
  min-height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 700;
  color: var(--text-main);
  cursor: pointer;
  transition: all 0.2s;
}

.option-btn:hover:not(:disabled) {
  border-color: var(--primary);
  background: var(--primary-light);
}

.option-btn.selected {
  border-color: var(--primary);
  background: var(--primary);
  color: #fff;
}

.option-btn:disabled {
  cursor: default;
}

/* Feedback Highlights */
.option-btn.highlight-correct {
  border-color: var(--correct);
  background: var(--correct) !important;
  color: #fff !important;
  box-shadow: 0 0 0 4px var(--correct-bg);
}

.option-btn.highlight-wrong {
  border-color: var(--wrong);
  background: var(--wrong) !important;
  color: #fff !important;
  opacity: 0.8;
}

.feedback-panel {
  padding: 20px;
  border-radius: 12px;
  font-size: 15px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-correct {
  background: var(--correct-bg);
  border: 1px solid #a7f3d0;
  color: #065f46;
}

.panel-wrong {
  background: var(--wrong-bg);
  border: 1px solid #fecaca;
  color: #991b1b;
}

.fb-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.full-center {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  color: var(--text-muted);
}

.text-danger {
  color: var(--wrong);
}

@media (max-width: 768px) {
  .layout {
    flex-direction: column;
  }
  .sidebar {
    width: 100%;
    height: 200px;
    flex-shrink: 0;
  }
  .main-header {
    padding: 0 16px;
  }
  .main-scroll {
    padding: 16px;
  }
  .question-card {
    padding: 24px;
  }
}
'''

with open('src/App.tsx', 'w', encoding='utf-8') as f:
    f.write(app_tsx)

with open('src/styles.css', 'w', encoding='utf-8') as f:
    f.write(styles_css)

print("Files rewritten successfully.")
