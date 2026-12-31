/**
 * 賣貨便「訂單匯入」用的 CSV。前七欄的名稱與順序照匯入範本；
 * 最後的「送出時間」是給自己對單用的，貼進範本時不用帶。
 *
 * 純函式、明確匯入門市清單，單元測試不需要 Nuxt 環境。
 */
import { STORE_LIST } from './storeList'

export interface MyshipShipment {
  recipientName: string
  recipientPhone: string
  storeName: string
  storeCode: string | null
  /** 運費（元） */
  shipping: number
  /** 貨到付款代收（元），已含運費 */
  cod: number
  items: Array<{ productName: string }>
  /** 客人送出寄貨單的時間（ISO 字串） */
  createdAt: string
}

const HEADERS = ['＊取件人姓名', '＊取件人手機', '＊取件門市', '* 溫層', '＊商品', '＊訂單金額', '＊運費金額', '送出時間']

/** 客人打的店名可能帶「7-11」「門市」或用「臺」，比對前先統一。 */
function normalizeStoreName(name: string): string {
  return name
    .normalize('NFKC')
    .replace(/\s/g, '')
    .replace(/7-?(eleven|11)/gi, '')
    .replace(/(門市|店)+$/, '')
    .replace(/臺/g, '台')
}

/**
 * 客人常在店名前面多打的地區寫法，從門市地址推出來。
 * 例：台北市士林區 → 台北、台北市、士林、士林區、台北士林區…
 */
function regionPrefixes(address: string): Set<string> {
  const [, city = '', district = ''] = address
    .replace(/臺/g, '台')
    .match(/^(.{2}[市縣])(.{1,3}?區|.{1,3}?[鄉鎮市])?/) ?? []
  const cities = ['', city, city.slice(0, -1)]
  const districts = ['', district, district.slice(0, -1)]

  return new Set(cities.flatMap(c => districts.map(d => c + d)).filter(Boolean))
}

/**
 * 回傳 6 碼店號；無法確定時回傳 null。
 *
 * 店名要完全相符且唯一：猜錯店號等於把包裹寄到別家，比人工查麻煩得多。
 * 店名前面多打縣市或行政區可以接受，但必須跟該門市的地址一致。
 */
export function findStoreCode(storeName: string, storeCode: string | null): string | null {
  const typed = (storeCode ?? '').normalize('NFKC').trim()

  if (/^\d{6}$/.test(typed)) {
    return typed
  }

  const target = normalizeStoreName(storeName)
  let matches = STORE_LIST.filter(([name]) => normalizeStoreName(name) === target)

  if (matches.length === 0) {
    matches = STORE_LIST.filter(([name, , address]) => {
      const store = normalizeStoreName(name)

      return target.endsWith(store) && regionPrefixes(address).has(target.slice(0, -store.length))
    })
  }

  return matches.length === 1 ? matches[0]![1] : null
}

/**
 * 姓名、店名是客人自由輸入的內容：以 = + - @ 開頭的字串會被 Excel 當公式執行，
 * 前面補一個單引號擋掉。
 */
function textCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value

  return `"${safe.replace(/"/g, '""')}"`
}

/** 台北時間，格式 2026/12/31 22:30。 */
function formatSubmittedAt(value: string): string {
  return new Date(value)
    .toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' })
    .slice(0, 16)
    .replace(/-/g, '/')
}

/** 手機與店號用 ="..." 包起來，否則 Excel 開 CSV 時會把開頭的 0 吃掉。 */
function digitsCell(value: string): string {
  return /^\d+$/.test(value) ? `"=""${value}"""` : textCell(value)
}

export function buildMyshipCsv(shipments: MyshipShipment[]) {
  /** 店號查不到、要人工找的收件人 */
  const unresolved: string[] = []
  /** 超出賣貨便代收範圍（55～20,000 元）的收件人 */
  const outOfRange: string[] = []

  const rows = shipments.map((shipment) => {
    const code = findStoreCode(shipment.storeName, shipment.storeCode)

    if (!code) {
      unresolved.push(shipment.recipientName)
    }

    if (shipment.cod < 55 || shipment.cod > 20000) {
      outOfRange.push(shipment.recipientName)
    }

    return [
      textCell(shipment.recipientName),
      digitsCell(shipment.recipientPhone),
      code ? digitsCell(code) : textCell(`${shipment.storeName} 人工找`),
      textCell('常溫'),
      // 範本上限 200 字
      textCell(shipment.items.map(item => item.productName).join('、').slice(0, 200)),
      shipment.cod - shipment.shipping,
      shipment.shipping,
      textCell(formatSubmittedAt(shipment.createdAt))
    ].join(',')
  })

  // BOM：沒有它 Excel 會用系統編碼開檔，中文變亂碼
  const csv = '\uFEFF' + [HEADERS.map(textCell).join(','), ...rows].join('\r\n') + '\r\n'

  return { csv, unresolved, outOfRange }
}
