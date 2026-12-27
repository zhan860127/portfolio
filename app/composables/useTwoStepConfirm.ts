/**
 * 兩段式確認，用來取代 window.confirm。
 *
 * 第一次點擊把那顆按鈕切換成「再按一次」，第二次才真的執行；
 * 幾秒內沒有動作就自動解除。不可逆的操作仍然有一道關卡，
 * 但不會跳出瀏覽器的對話框把整個畫面擋住。
 *
 * key 要能唯一識別「哪一列的哪一個動作」，例如 `${orderId}:${action}`，
 * 否則同一頁上的兩顆按鈕會互相解除對方的待確認狀態。
 */

/** 幾秒內沒有第二次點擊就自動解除，避免按鈕一直停在待確認狀態 */
const ARM_TIMEOUT = 5000

export function useTwoStepConfirm(timeoutMs: number = ARM_TIMEOUT) {
  const armedKey = ref<string | null>(null)

  let timer: ReturnType<typeof setTimeout> | undefined

  function disarm() {
    clearTimeout(timer)
    armedKey.value = null
  }

  function isArmed(key: string) {
    return armedKey.value === key
  }

  /**
   * 回傳 true 代表這次是「確認」，可以執行。
   * 回傳 false 代表這是第一次點擊，已經進入待確認狀態。
   */
  function confirmStep(key: string): boolean {
    if (isArmed(key)) {
      disarm()

      return true
    }

    clearTimeout(timer)
    armedKey.value = key
    timer = setTimeout(() => (armedKey.value = null), timeoutMs)

    return false
  }

  onScopeDispose(disarm)

  return { armedKey: readonly(armedKey), isArmed, confirmStep, disarm }
}
