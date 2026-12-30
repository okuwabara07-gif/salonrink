import { getOwnerSalon, NO_SALON_MESSAGE } from '../_lib/ownerSalon'
import RequestList from './RequestList'

export const metadata = { title: '会員証の申し込み | SalonRink' }

export default async function RequestsPage() {
  const salon = await getOwnerSalon()
  if (!salon) return <main style={{ padding: '48px', fontSize: '16px', color: '#3B4656' }}>{NO_SALON_MESSAGE}</main>
  return <RequestList salonId={salon.id} salonName={salon.name} />
}
