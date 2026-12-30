import { getOwnerSalon, NO_SALON_MESSAGE } from '../_lib/ownerSalon'
import ImportForm from './ImportForm'

export const metadata = { title: 'CSV取り込み | SalonRink' }

export default async function ImportPage() {
  const salon = await getOwnerSalon()
  if (!salon) return <main style={{ padding: '48px', fontSize: '16px', color: '#3B4656' }}>{NO_SALON_MESSAGE}</main>
  return <ImportForm salonName={salon.name} />
}
