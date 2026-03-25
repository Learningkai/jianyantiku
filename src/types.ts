export type RawQuestion = {
  id: string
  page: number
  image?: string
  answer: string
  isMultiple: boolean
  displayIdx: number
}

export type ReviewQuestion = {
  id: string
  order: number
  page: number
  image?: string
  answerSet: Set<string>
  isMultiple: boolean
}

export type UserChoiceMap = Record<string, string[]>

export type FilterMode = 'all' | 'wrong' | 'unanswered' | 'favorited'
