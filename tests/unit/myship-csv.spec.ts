import { describe, expect, it } from 'vitest'
import { buildMyshipCsv, findStoreCode } from '../../app/utils/myshipCsv'

const shipment = {
  recipientName: '王小明',
  recipientPhone: '0912345678',
  storeName: '劍潭站',
  storeCode: null,
  shipping: 0,
  cod: 290,
  items: [{ productName: '森野 01' }, { productName: '森野 02' }],
  createdAt: '2026-11-27T16:30:00.000Z'
}

describe('門市店號', () => {
  it('客人填的 6 碼店號直接用', () => {
    expect(findStoreCode('隨便', '123456')).toBe('123456')
  })

  it('沒填時用店名找，忽略「7-11」「門市」', () => {
    expect(findStoreCode('7-11 劍潭站門市', null)).toBe('990536')
  })

  it('店名前面多打縣市可以，但要跟地址一致', () => {
    expect(findStoreCode('台北 劍潭站門市', null)).toBe('990536')
    expect(findStoreCode('臺北市士林區劍潭站', null)).toBe('990536')
    expect(findStoreCode('台中 劍潭站', null)).toBeNull()
  })

  it('找不到就回 null，不做模糊猜測', () => {
    expect(findStoreCode('劍潭', null)).toBeNull()
  })
})

describe('賣貨便 CSV', () => {
  it('照範本欄位輸出，手機保留開頭的 0', () => {
    const { csv, unresolved, outOfRange } = buildMyshipCsv([shipment])
    const [header, row] = csv.slice(1).split('\r\n')

    expect(header).toBe('"＊取件人姓名","＊取件人手機","＊取件門市","* 溫層","＊商品","＊訂單金額","＊運費金額","送出時間"')
    expect(row).toBe('"王小明","=""0912345678""","=""990536""","常溫","森野 01、森野 02",290,0,"2026/11/28 00:30"')
    expect(unresolved).toEqual([])
    expect(outOfRange).toEqual([])
  })

  it('查不到的門市標「人工找」，代收 0 元另外提醒', () => {
    const { csv, unresolved, outOfRange } = buildMyshipCsv([{ ...shipment, storeName: '不存在', cod: 0 }])

    expect(csv).toContain('"不存在 人工找"')
    expect(unresolved).toEqual(['王小明'])
    expect(outOfRange).toEqual(['王小明'])
  })

  it('客人輸入的公式不會被 Excel 執行', () => {
    const { csv } = buildMyshipCsv([{ ...shipment, recipientName: '=1+1' }])

    expect(csv).toContain(`"'=1+1"`)
  })
})
