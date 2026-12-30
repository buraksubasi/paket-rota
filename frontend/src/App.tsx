import { useEffect, useState } from 'react'
import { checkHealth, optimizeRoute, type RouteResponse } from './api'
import PointInput from './components/PointInput'
import PointList from './components/PointList'
import RouteMap from './components/RouteMap'
import RouteResult from './components/RouteResult'
import type { ParsedPoint } from './parsePoints'
import { loadPoints, savePoints } from './storage'
import { MAX_POINTS, type Point } from './types'

const newId = () => Math.random().toString(36).slice(2, 10)

export default function App() {
  const [points, setPoints] = useState<Point[]>(loadPoints)
  const [result, setResult] = useState<{ key: string; data: RouteResponse }>()
  const [error, setError] = useState<{ key: string; message: string }>()
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [fitKey, setFitKey] = useState(0)
  const [online, setOnline] = useState<boolean>()

  useEffect(() => savePoints(points), [points])
  useEffect(() => void checkHealth().then(setOnline), [])

  // Koordinat veya sıra değişince anahtar değişir; eski rota ve hata kendiliğinden gizlenir.
  const key = points.map((p) => `${p.id}:${p.lat},${p.lng}`).join('|')
  const route = result?.key === key ? result.data : undefined
  const message = error?.key === key ? error.message : undefined

  const addPoints = (added: ParsedPoint[]) =>
    setPoints((current) =>
      [...current, ...added.map((p) => ({ ...p, id: newId() }))].slice(0, MAX_POINTS),
    )

  async function calculate() {
    setLoading(true)
    setError(undefined)
    try {
      const data = await optimizeRoute(points)
      setResult({ key, data })
      setFitKey((k) => k + 1)
      setOnline(true)
    } catch (e) {
      setError({ key, message: (e as Error).message })
      setOnline(await checkHealth())
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="layout">
      <aside className="panel">
        <header>
          <h1>Paket Rota Planlayıcı</h1>
          {online !== undefined && (
            <span className={online ? 'status ok' : 'status down'}>
              {online ? 'Sunucu bağlı' : 'Sunucu yok'}
            </span>
          )}
        </header>

        <PointInput
          count={points.length}
          onAdd={(added) => {
            addPoints(added)
            setFitKey((k) => k + 1)
          }}
        />

        <button className="primary" onClick={calculate} disabled={loading || points.length < 2}>
          {loading ? 'Hesaplanıyor…' : 'Rotayı hesapla'}
        </button>
        {points.length < 2 && <p className="hint">En az 1 base ve 1 durak ekleyin.</p>}
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}

        {route && (
          <RouteResult route={route} points={points} selected={selected} onSelect={setSelected} />
        )}

        <PointList
          points={points}
          onRename={(id, name) =>
            setPoints((current) => current.map((p) => (p.id === id ? { ...p, name } : p)))
          }
          onRemove={(id) => setPoints((current) => current.filter((p) => p.id !== id))}
          onMakeBase={(id) =>
            setPoints((current) => [
              ...current.filter((p) => p.id === id),
              ...current.filter((p) => p.id !== id),
            ])
          }
          onClear={() => {
            if (confirm('Tüm noktalar silinsin mi?')) setPoints([])
          }}
          selected={selected}
          onSelect={setSelected}
        />
      </aside>

      <main className="map">
        <RouteMap
          points={points}
          route={route}
          selected={selected}
          fitKey={fitKey}
          onSelect={setSelected}
          onMapClick={(lat, lng) => addPoints([{ lat, lng, name: '' }])}
        />
      </main>
    </div>
  )
}
