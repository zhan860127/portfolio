/**
 * 後台動作的結果回饋。
 *
 * 取代彈出式通知（toast）：訊息直接留在版面裡的狀態列，
 * 不會蓋住內容、不會自己飄走、連續操作時也不會疊成一落。
 *
 * 成功的結果其實多半不需要文字 —— 列表那一列的狀態會當場改掉，
 * 那本身就是回饋。這裡主要承接「看不到結果的事」：錯誤、
 * 批次的統計、以及「取消之後作品直接保留給候補第一順位」這種副作用。
 */

export type FeedbackTone = 'success' | 'error' | 'info'

export interface ActionFeedback {
  tone: FeedbackTone
  title: string
  detail?: string
  /** 用來讓同一句話再次出現時也能觸發畫面更新 */
  at: number
}

/** 成功訊息會自己淡出；錯誤留著，因為那通常需要人去處理。 */
const SUCCESS_TIMEOUT = 6000

export function useActionFeedback() {
  const feedback = ref<ActionFeedback | null>(null)

  let timer: ReturnType<typeof setTimeout> | undefined

  function clear() {
    clearTimeout(timer)
    feedback.value = null
  }

  function show(tone: FeedbackTone, title: string, detail?: string) {
    clearTimeout(timer)
    feedback.value = { tone, title, detail, at: Date.now() }

    if (tone !== 'error') {
      timer = setTimeout(() => (feedback.value = null), SUCCESS_TIMEOUT)
    }
  }

  onScopeDispose(() => clearTimeout(timer))

  return {
    feedback: readonly(feedback),
    succeed: (title: string, detail?: string) => show('success', title, detail),
    fail: (title: string, detail?: string) => show('error', title, detail),
    inform: (title: string, detail?: string) => show('info', title, detail),
    clear
  }
}
