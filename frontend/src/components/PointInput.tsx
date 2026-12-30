import { useState } from 'react'
import { parsePoints, type ParseError, type ParsedPoint } from '../parsePoints'
import { MAX_POINTS, MAX_STOPS } from '../types'

interface Props {
  count: number
  onAdd: (points: ParsedPoint[]) => void
}

export default function PointInput({ count, onAdd }: Props) {
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<ParseError[]>([])

  function submit() {
    const parsed = parsePoints(text)
    const found = [...parsed.errors]
    if (count + parsed.points.length > MAX_POINTS) {
      found.push({ line: 0, message: `En fazla ${MAX_STOPS} durak eklenebilir` })
    }
    setErrors(found)
    // Bir satır bile hatalıysa hiçbiri eklenmez: sessizce nokta kaybolmasın.
    if (found.length === 0 && parsed.points.length > 0) {
      onAdd(parsed.points)
      setText('')
    }
  }

  return (
    <section>
      <label htmlFor="paste">Koordinatları yapıştır (haritaya tıklayarak da ekleyebilirsin)</label>
      <textarea
        id="paste"
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'41.0082, 28.9784, Depo\n41.0369, 28.9850, Müşteri adı'}
      />
      <button onClick={submit} disabled={!text.trim()}>
        Listeye ekle
      </button>
      {errors.length > 0 && (
        <ul className="error" role="alert">
          {errors.map((e) => (
            <li key={`${e.line}-${e.message}`}>
              {e.line > 0 && `Satır ${e.line}: `}
              {e.message}
            </li>
          ))}
          <li>Hiçbir nokta eklenmedi.</li>
        </ul>
      )}
    </section>
  )
}
