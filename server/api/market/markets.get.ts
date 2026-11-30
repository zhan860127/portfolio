import { asc, count, desc, ne } from 'drizzle-orm'
import { marketProducts, markets } from '../../database/schema'

/**
 * 活動列表。草稿活動永遠不出現在這裡。
 * 商品數量用一次 group by 取得，不逐場查。
 */
export default defineCachedEventHandler(async () => {
  const db = useDb()
  const now = new Date()

  const rows = await db
    .select()
    .from(markets)
    .where(ne(markets.status, 'draft'))
    .orderBy(asc(markets.sortOrder), desc(markets.startsAt))

  if (rows.length === 0) {
    return []
  }

  const counts = await db
    .select({ marketId: marketProducts.marketId, total: count() })
    .from(marketProducts)
    .groupBy(marketProducts.marketId)

  const countByMarket = new Map(counts.map(row => [row.marketId, Number(row.total)]))

  return rows.map(market => toApiMarket(market, countByMarket.get(market.id) ?? 0, now))
}, {
  /*
   * 活動列表是首頁與市集列表的入口，每次都要兩趟跨洲查詢（實測約 950ms）。
   * 內容只在後台上下架或新增作品時才變，30 秒的落差換掉那兩趟很划算。
   *
   * 代價講清楚：剛在後台按上架之後，前台最多可能要等 30 秒才看得到。
   * 丟錯的情況 Nitro 不會快取，所以故障後下一次仍然會真的重試。
   */
  maxAge: 30,
  name: 'market-list',
  getKey: () => 'all'
})
