import { eq } from 'drizzle-orm'
import { users } from '../database/schema'

/**
 * 目前登入者的權威資料（主要是 role）。
 * session 裡的 role 只是舊 cookie 的快取，舊 session 可能根本沒這個欄位，
 * 所以前台判斷要不要顯示後台入口時以這支為準。
 */
export default defineEventHandler(async (event) => {
  const session = await getUserSession(event)

  if (!session?.user) {
    return { loggedIn: false, user: null }
  }

  const email = (session.user as { email?: string }).email

  /*
   * 這支每次載入頁面都會被打，所以先用「讀取」試一次。
   *
   * requireDbUser 走的是 upsert —— 只為了讀一個 role 就寫一次資料庫，
   * 而這個專案的 function 與資料庫跨洲，一次往返就是幾百毫秒，
   * 寫入又比讀取貴。真的查不到人（例如第一次登入）才退回 upsert 補上。
   */
  const [existing] = email
    ? await useDb()
        .select()
        .from(users)
        .where(eq(users.email, email.trim().toLowerCase()))
        .limit(1)
    : []

  /*
   * 只讀的快路徑把一層自我修復弄丟了，所以這裡補回來。
   *
   * ADMIN_EMAILS 的作用是「每次取得使用者時重新確認種子管理員的 role」。
   * 原本每次都走 upsert，所以資料列的 role 萬一落後（被改過、或是在設定
   * ADMIN_EMAILS 之前就建立的），下一次呼叫就會自己補回 admin。
   * 純讀取會讓那層修復失效 —— 實際踩到過：role 停在 user，後台全部 404。
   *
   * 所以只有「讀得到，而且 role 已經與 ADMIN_EMAILS 一致」才用快路徑。
   */
  const stale = !existing || (isSeedAdminEmail(existing.email) && existing.role !== 'admin')
  const user = stale ? await requireDbUser(event) : existing

  return {
    loggedIn: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatarUrl,
      role: user.role,
      isAdmin: isAdmin(user)
    }
  }
})
