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

  const user = existing ?? await requireDbUser(event)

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
