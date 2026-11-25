import { useEffect, useState } from 'react'
import { PracticePage } from './pages/PracticePage'
import { ReducePage } from './pages/ReducePage'
import { useRoute } from './router'
import { initStorage } from './storage/slots'
import { DialogHost } from './ui/dialogs'
import { PieceSprite } from './ui/Logo'

export function App() {
  const route = useRoute()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void initStorage().then(() => setReady(true))
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.page, route.color])

  return (
    <>
      <PieceSprite />
      {ready && (route.page === 'practice' ? <PracticePage color={route.color} /> : <ReducePage color={route.color} />)}
      <DialogHost />
    </>
  )
}
