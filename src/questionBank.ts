import type { RawQuestion, ReviewQuestion } from './types'

function parseQuestions(parsed: RawQuestion[]) {
  return parsed
    .filter((item) => item?.id && item?.answer)
    .map((item, index) => {
      const normalized = item.answer
        .replace(/，/g, ',')
        .split(/[\s,]+/)
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)

      return {
        id: item.id,
        order: item.displayIdx ?? index + 1,
        page: item.page,
        image: item.image,
        answerSet: new Set(normalized),
        isMultiple: item.isMultiple
      }
    })
    .sort((a, b) => a.order - b.order)
}

export async function loadQuestionBank(): Promise<ReviewQuestion[]> {
  const response = await fetch('/data/Exam_Marking_1774450495510.json')
  if (!response.ok) {
    throw new Error(`题库加载失败: ${response.status}`)
  }

  const parsed = (await response.json()) as RawQuestion[]
  return parseQuestions(parsed)
}
