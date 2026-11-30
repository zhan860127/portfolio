/**
 * 複製到剪貼簿。
 *
 * 刻意不在這裡跳通知 —— 全站已經不用彈出式通知了，
 * 回饋由呼叫端自己決定（通常是把按鈕文字換成「已複製」最直覺）。
 *
 * 回傳是否成功，讓呼叫端可以分別處理（例如瀏覽器擋下剪貼簿權限時）。
 */
export async function copyToClipboard(toCopy: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(toCopy)

    return true
  } catch {
    return false
  }
}
