import { useEffect, useRef, useState } from 'react'
import { Pin } from './Pin'
import { api, boot } from './store'

export function Login() {
  const [step, setStep] = useState<'ask' | 'code'>('ask')
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [code, setCode] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (step === 'code') input.current?.focus() }, [step])

  const go = async (act: () => Promise<void>) => { setBusy(true); setNote(''); try { await act() } catch (e) { setNote(e instanceof TypeError ? 'Can’t reach the desk. Is the internet on?' : (e as Error).message); setCode('') } finally { setBusy(false) } }
  const ask = () => go(async () => { await api('/api/login/send', { method: 'POST' }); setCode(''); setStep('code') })
  const open = (digits: string) => go(async () => { await api('/api/login/verify', { method: 'POST', body: { code: digits } }); await boot() })
  useEffect(() => { if (!busy && note) input.current?.focus() }, [busy, note])

  return (
    <div className="door">
      <form className="door-card" onSubmit={(e) => { e.preventDefault(); if (busy) return; if (step === 'ask') void ask(); else if (code.length === 8) void open(code) }}>
        <span className="sheet-pin"><Pin px={32} /></span>
        <h1>{step === 'ask' ? 'Your desk' : 'Check your email'}</h1>
        {step === 'ask' ? <p>A code will go to your own email. It opens the desk in this browser for a month.</p> : <>
          <label htmlFor="code">Type the eight digits here.</label>
          <input id="code" ref={input} className="code" inputMode="numeric" autoComplete="one-time-code" placeholder="0000 0000" value={code.replace(/^(\d{4})(\d)/, '$1 $2')} readOnly={busy}
            onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 8); setCode(d); if (d.length === 8 && !busy) void open(d) }} />
        </>}
        <p className="door-note" role="alert">{note}</p>
        <div className="door-do">
          {step === 'ask' ? <button className="go" disabled={busy}>{busy ? 'sending…' : 'Email me a code'}</button> : <>
            <button className="go" disabled={busy || code.length < 8}>{busy ? 'one moment…' : 'Open the desk'}</button>
            <button type="button" className="plain" disabled={busy} onClick={() => void ask()}>send another</button>
          </>}
        </div>
      </form>
    </div>
  )
}
