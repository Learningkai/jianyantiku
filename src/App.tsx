
import { useEffect, useMemo, useState } from 'react'
import { loadQuestionBank } from './questionBank'
import type { ReviewQuestion } from './types'

const OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F']

type AnswerRecord = {
  choice: string[]
  correct: boolean
}

export default function App() {
  const [questionBank, setQuestionBank] = useState<ReviewQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, AnswerRecord>>({})
  const [multiDraft, setMultiDraft] = useState<Record<string, string[]>>({})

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

  const current = questionBank[index]
  const answeredCount = Object.keys(answers).length
  const total = questionBank.length
  const progress = total === 0 ? 0 : Math.round((answeredCount / total) * 100)
  const completed = total > 0 && answeredCount === total

  const result = useMemo(() => {
    const correct = Object.values(answers).filter((item) => item.correct).length
    const wrong = answeredCount - correct
    const accuracy = answeredCount === 0 ? 0 : Math.round((correct / answeredCount) * 100)
    return { correct, wrong, accuracy }
  }, [answers, answeredCount])

  function handleChoose(option: string) {
    if (!current) return
    if (answers[current.id]) return

    if (!current.isMultiple) {
      const correct = current.answerSet.has(option) && current.answerSet.size === 1
      setAnswers((prev) => ({
        ...prev,
        [current.id]: { choice: [option], correct }
      }))
      return
    }

    setMultiDraft((prev) => {
      const selected = prev[current.id] ?? []
      const exists = selected.includes(option)
      const next = exists ? selected.filter((x) => x !== option) : [...selected, option].sort()
      return {
        ...prev,
        [current.id]: next
      }
    })
  }

  function submitMultipleAnswer() {
    if (!current || !current.isMultiple) return
    if (answers[current.id]) return

    const selected = multiDraft[current.id] ?? []
    if (selected.length === 0) return
    const correct = selected.length === current.answerSet.size && selected.every((x) => current.answerSet.has(x))
    setAnswers((prev) => ({
      ...prev,
      [current.id]: { choice: selected, correct }
    }))
  }

  function goNext() {
    setIndex((prev) => Math.min(prev + 1, total - 1))
  }

  function goPrev() {
    setIndex((prev) => Math.max(prev - 1, 0))
  }

  function restartExam() {
    setAnswers({})
    setMultiDraft({})
    setIndex(0)
  }

  const currentAnswer = current ? answers[current.id] : undefined
  const isLocked = Boolean(currentAnswer)
  const currentDraft = current ? (multiDraft[current.id] ?? []) : []

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>题库刷题系统</h1>
          <p>响应式在线答题 · 即时反馈 · 完成统计</p>
        </div>
        <div className="chip">已答 {answeredCount} / {total}</div>
      </header>

      {!loading && !loadError && total > 0 && (
        <section className="card progress-card">
          <div className="progress-head">
            <span>作答进度</span>
            <strong>{progress}%</strong>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          {!completed && (
            <small>当前第 {index + 1} 题，共 {total} 题</small>
          )}
        </section>
      )}

      {loading && <section className="card empty">题库加载中，请稍候...</section>}
      {loadError && <section className="card empty">{loadError}</section>}

      {!loading && !loadError && completed && (
        <section className="card result-card">
          <h2>答题完成</h2>
          <p>你已完成全部题目，以下是本次成绩统计：</p>
          <div className="stats-grid">
            <div className="card"><span>总题数</span><strong>{total}</strong></div>
            <div className="card"><span>答对</span><strong>{result.correct}</strong></div>
            <div className="card"><span>答错</span><strong>{result.wrong}</strong></div>
            <div className="card"><span>正确率</span><strong>{result.accuracy}%</strong></div>
          </div>
          <div className="result-actions">
            <button onClick={restartExam}>重新开始</button>
          </div>
        </section>
      )}

      {!loading && !loadError && !completed && current && (
        <section className="question card">
          <div className="question-head">
            <div>
              <h2>第 {current.order} 题</h2>
              <small>页面 {current.page}</small>
            </div>
            <div className="question-meta">
              {current.isMultiple ? '多选题' : '单选题'} · 
              题号 {index + 1} / {total}
            </div>
          </div>

          {current.image && (
            <div className="image-wrap">
              <img src={current.image} alt={`第${current.order}题`} />
            </div>
          )}

          <div className="options-grid">
            {OPTIONS.map((option) => {
              const selected = current.isMultiple
                ? (isLocked ? currentAnswer?.choice.includes(option) : currentDraft.includes(option))
                : currentAnswer?.choice.includes(option)
              return (
                <button
                  key={option}
                  className={selected ? 'option selected' : 'option'}
                  disabled={isLocked}
                  onClick={() => handleChoose(option)}
                >
                  {option}
                </button>
              )
            })}
          </div>

          <div className="answer-panel">
            {!currentAnswer && !current.isMultiple && <div>请选择一个选项，系统将立即显示对错与正确答案。</div>}
            {!currentAnswer && current.isMultiple && <div>请选择多个选项后点击“提交答案”，提交后不可更改。</div>}
            {currentAnswer && (
              <>
                <div>你的答案：{currentAnswer.choice.join('、')}</div>
                <div>
                  标准答案：{[...current.answerSet].join('、')}
                  <span className={currentAnswer.correct ? 'ok' : 'bad'}>
                    {currentAnswer.correct ? '（回答正确）' : '（回答错误）'}
                  </span>
                </div>
              </>
            )}
          </div>

          {!isLocked && current.isMultiple && (
            <div className="submit-row">
              <button onClick={submitMultipleAnswer} disabled={currentDraft.length === 0}>提交答案</button>
            </div>
          )}

          <div className="question-actions">
            <button className="ghost" onClick={goPrev} disabled={index === 0}>上一题</button>
            <button onClick={goNext} disabled={index === total - 1}>下一题</button>
          </div>
        </section>
      )}
    </div>
  )
}
