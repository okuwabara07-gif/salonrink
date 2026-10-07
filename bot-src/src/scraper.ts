import 'dotenv/config'
import { chromium } from 'playwright-extra'
import type { Page, BrowserContext } from 'playwright'
import StealthPlugin from 'puppeteer-extra-plugin-stealth'
import { collectPassRaw, normalizePass, type PassFields, type PassRaw } from './pass'

chromium.use(StealthPlugin())

const LOGIN_URL = 'https://salonboard.com/login/'
const WARMUP_URL = 'https://salonboard.com/CLP/bt/'
const DASHBOARD_URL_BASE = 'https://salonboard.com/CLP/bt/schedule/salonSchedule/'
const PROFILE_DIR_BASE = '/root/salonrink-sync-bot/.profiles'
const DAYS_AHEAD = 21

function formatDateYYYYMMDD(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

export interface Reservation {
  hpb_reservation_id: string
  customer_name: string
  menu_name: string
  start_time: string
  end_time: string
  status: string
  raw_data: any
  pass?: PassFields
}

export interface ScrapeResult {
  shop_name: string
  reservations: Reservation[]
}

let passLayoutMismatch = 0

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function profileDir(hpbSalonId: string): string {
  const safe = hpbSalonId.replace(/[^a-zA-Z0-9_-]/g, '_')
  return `${PROFILE_DIR_BASE}/${safe}`
}

async function ensureLoggedIn(page: Page, loginId: string, password: string, hpbSalonId: string): Promise<void> {
  await page.goto(WARMUP_URL, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {})
  await sleep(2000)
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(1200)

  const title = await page.title()
  if (title.includes('スケジュール')) {
    console.log(`[${hpbSalonId}] Session alive, skip login`)
    return
  }

  const idEl = await page.$('input[name="userId"]')
  const pwEl = await page.$('input[name="password"], #jsiPwInput')
  if (!idEl || !pwEl) throw new Error('Login form not found')

  await idEl.click()
  for (const c of loginId) await page.keyboard.type(c, { delay: 40 + Math.random() * 60 })
  await sleep(300)
  await pwEl.click()
  for (const c of password) await page.keyboard.type(c, { delay: 40 + Math.random() * 60 })
  await sleep(400)

  const btn = await page.$('a.common-CNCcommon__primaryBtn.loginBtnSize') || await page.$('a:has-text("ログイン")')
  if (!btn) throw new Error('Login button not found')

  await Promise.all([
    page.waitForLoadState('domcontentloaded', { timeout: 60000 }).catch(() => {}),
    btn.click(),
  ])
  await sleep(1500)

  const afterTitle = await page.title()
  if (page.url().includes('/login') || afterTitle.includes('ログイン')) {
    throw new Error(`Login failed: ${afterTitle}`)
  }
  console.log(`[${hpbSalonId}] Login OK -> ${afterTitle}`)
}

export async function scrapeReservations(
  hpbSalonId: string,
  loginId: string,
  password: string
): Promise<ScrapeResult> {
  console.log(`[${hpbSalonId}] Starting scrape with auto-login...`)
  if (!loginId || !password) throw new Error(`Missing credentials for salon ${hpbSalonId}`)

  let context: BrowserContext | null = null
  try {
    try { require("fs").rmSync(profileDir(hpbSalonId) + "/SingletonLock", { force: true }); require("fs").rmSync(profileDir(hpbSalonId) + "/SingletonCookie", { force: true }); require("fs").rmSync(profileDir(hpbSalonId) + "/SingletonSocket", { force: true }); } catch (e) {}
    context = await chromium.launchPersistentContext(profileDir(hpbSalonId), {
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 800 },
      locale: 'ja-JP',
      timezoneId: 'Asia/Tokyo',
    })
    const page = context.pages()[0] || await context.newPage()
    await ensureLoggedIn(page, loginId, password, hpbSalonId)

    const allReservations: Reservation[] = []
    passLayoutMismatch = 0
    let shopName = ''
    const today = new Date()

    for (let dayOffset = 0; dayOffset < DAYS_AHEAD; dayOffset++) {
      const targetDate = new Date(today)
      targetDate.setDate(today.getDate() + dayOffset)
      const dateStr = formatDateYYYYMMDD(targetDate)
      await page.goto(`${DASHBOARD_URL_BASE}?date=${dateStr}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await sleep(2000)

      const title = await page.title()
      if (dayOffset === 0) {
        if (title.includes('ログイン')) throw new Error('Session lost after login')
        if (title.includes('エラー') || title.includes('Error')) throw new Error(`Error page: ${title}`)
        shopName = await page.evaluate("(() => { const el = document.querySelector('li.shop_login_name'); return el ? (el.textContent || '').trim() : ''; })()") as string
        console.log(`[${hpbSalonId}] Shop: ${shopName}`)
      }
      const dayReservations = await extractReservations(page, hpbSalonId)
      console.log(`[${hpbSalonId}] [Day ${dayOffset + 1}/${DAYS_AHEAD}] ${dayReservations.length} reservation(s)`)
      allReservations.push(...dayReservations)
    }

    console.log(`[${hpbSalonId}] Total ${allReservations.length} reservation(s)`)
    const passParsed = allReservations.filter((r) => r.pass).length
    const passCheckedOut = allReservations.filter((r) => r.pass?.checkout_status === 'checked_out').length
    console.log(`[PASS] parsed=${passParsed} checked_out=${passCheckedOut} layout_mismatch=${passLayoutMismatch}`)
    return { shop_name: shopName || '不明', reservations: allReservations }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Scraping failed for salon ${hpbSalonId}: ${message}`)
  } finally {
    if (context) await context.close()
  }
}

async function extractReservations(page: Page, hpbSalonId: string): Promise<Reservation[]> {
  await page.waitForSelector('div.panel_reserve, #scheduleItemArea', { timeout: 5000 }).catch(() => null)

  const rawReservations: any[] = await (page.evaluate as any)(() => {
    const doc: any = (globalThis as any).document
    const items = Array.from(doc.querySelectorAll('div.panel_reserve'))
    const getSpan = (parent: any, cls: string): string => {
      const sp = parent.querySelector('span.' + cls)
      return sp ? (sp.textContent || '').trim() : ''
    }
    return items.map((el: any) => {
      const customerEl = el.querySelector('.reserveItemCustomer')
      const customerName = customerEl ? (customerEl.textContent || '').replace(/\s*様\s*$/u, '').trim() : ''
      const reservationId = getSpan(el, 'panel_reserve_id') || el.id.replace('reserve_item_', '')
      const dateStr = getSpan(el, 'panel_reserve_date')
      const startStr = getSpan(el, 'panel_reserve_start')
      const staffId = getSpan(el, 'panel_reserve_stylistId')
      const typeCode = getSpan(el, 'type_code')
      const duration = typeCode ? parseInt(typeCode) : 0
      return { customerName, reservationId, dateStr, startStr, staffId, duration }
    })
  })

  const reservations: Reservation[] = []
  for (const r of rawReservations) {
    if (!r.reservationId || !r.customerName) continue
    let startTime = ''
    let endTime = ''
    if (r.dateStr && r.dateStr.length === 8 && r.startStr && r.startStr.length >= 3) {
      const y = r.dateStr.slice(0, 4)
      const mo = r.dateStr.slice(4, 6)
      const d = r.dateStr.slice(6, 8)
      const startPadded = r.startStr.padStart(4, '0')
      const h = startPadded.slice(0, 2)
      const mi = startPadded.slice(2, 4)
      startTime = `${y}-${mo}-${d}T${h}:${mi}:00+09:00`
      if (r.duration > 0) {
        const startDate = new Date(startTime)
        const endDate = new Date(startDate.getTime() + r.duration * 60000)
        endTime = endDate.toISOString()
      }
    }
    reservations.push({
      hpb_reservation_id: r.reservationId,
      customer_name: r.customerName,
      menu_name: '',
      start_time: startTime,
      end_time: endTime,
      status: 'confirmed',
      raw_data: {
        source: 'salon_board',
        extracted_at: new Date().toISOString(),
        staff_id: r.staffId,
        duration_minutes: r.duration,
      },
    })
  }

  for (let i = 0; i < reservations.length; i++) {
    const r = reservations[i]
    if (!r.hpb_reservation_id) continue
    try {
      const detailUrl = `https://salonboard.com/CLP/bt/reserve/net/reserveDetail/?reserveId=${r.hpb_reservation_id}`
      await page.goto(detailUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await page.waitForTimeout(500)
      const menuName: string = await (page.evaluate as any)(() => {
        const text = ((globalThis as any).document.body.textContent || '').replace(/[ \t\r]+/g, ' ')
        const match = text.match(/\s+メニュー\s+([^\n]+?)(?:\s+HOT\s+PEPPER\s+Beauty|\s+お客様情報|\s+予約者連絡先|\s{3,})/u)
        return match ? match[1].trim() : ''
      }) as string
      if (menuName) r.menu_name = menuName
      try {
        const raw = await (page.evaluate as any)(collectPassRaw) as PassRaw
        const pass = normalizePass(raw)
        if (pass) {
          r.pass = pass
        } else {
          passLayoutMismatch++
          console.log(`[PASS] layout mismatch reserveId=${r.hpb_reservation_id}`)
        }
      } catch (err) {
        console.warn(`[PASS] read failed reserveId=${r.hpb_reservation_id}:`, (err as Error).message)
      }
    } catch (err) {
      console.warn(`[${hpbSalonId}] menu fetch failed for ${r.hpb_reservation_id}:`, (err as Error).message)
    }
  }

  return reservations
}
