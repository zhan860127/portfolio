import { asc, eq } from 'drizzle-orm'
import { marketCategories, marketProducts, markets } from '../../../database/schema'
// Nitro 的自動匯入沒有把這個模組的輸出帶進正式 build（本機 dev 正常，
// 線上是 ReferenceError: ... is not defined）。明確匯入，不依賴自動匯入。
import { toApiCategory } from '../../../utils/categories'

/**
 * 單一活動 + 全部商品（含這位使用者的追蹤 / 訂單 / 候補狀態）。
 *
 * 全螢幕瀏覽器一次就把整場商品拿齊，之後左右切換不再打 API ——
 * 需求 14 要求「避免切換商品時重複請求 API」，做法就是在這裡一次給完。
 */
export default defineEventHandler(async (event) => {
  const marketId = requireUuid(getRouterParam(event, 'id'), 'market id')
  const db = useDb()
  const now = new Date()

  /*
   * 三個查詢彼此沒有相依（商品與分類都只需要路由上的 marketId），
   * 序列跑等於把三段跨太平洋的延遲相加。活動不存在時會白跑兩個查詢，
   * 但 404 是罕見情況，不值得為它把常見路徑拖慢。
   */
  const [[market], products, categories] = await Promise.all([
    db
      .select()
      .from(markets)
      .where(eq(markets.id, marketId))
      .limit(1),
    db
      .select()
      .from(marketProducts)
      .where(eq(marketProducts.marketId, marketId))
      .orderBy(asc(marketProducts.sortOrder), asc(marketProducts.createdAt)),
    db
      .select()
      .from(marketCategories)
      .orderBy(asc(marketCategories.sortOrder), asc(marketCategories.name))
  ])

  if (!market || !isMarketVisible(market)) {
    throw createError({ statusCode: 404, statusMessage: 'Market not found' })
  }

  const userId = await optionalUserId(event)
  const viewer = await buildViewerContext(products.map(product => product.id), userId, now)

  // 分類一次撈完再在記憶體裡配對，不要每件商品各查一次
  const categoryById = new Map(categories.map(category => [category.id, category]))

  return {
    market: toApiMarket(market, products.length, now),
    /**
     * 只回傳「這場市集真的有作品」的分類，而且帶件數。
     * 空分類的膠囊點下去是一片空白，對客人只有干擾。
     */
    categories: categories
      .map(category => toApiCategory(
        category,
        products.filter(product => product.categoryId === category.id).length
      ))
      .filter(category => category.productCount > 0),
    uncategorizedCount: products.filter(product => product.categoryId === null).length,
    products: products.map(product => toApiMarketProduct(
      product,
      market,
      viewer,
      now,
      product.categoryId ? categoryById.get(product.categoryId) ?? null : null
    ))
  }
})
