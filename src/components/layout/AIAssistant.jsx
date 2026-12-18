import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import { assistantReply } from '../../services/aiService'
import { assistantSampleQuestions } from '../../data/mock/ai'
import { useAuth } from '../../context/AuthContext'

export default function AIAssistant() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, loading])

  const send = async (text) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    setMessages((items) => [...items, { role: 'user', text: trimmed }])
    setInput('')
    setLoading(true)
    const response = await assistantReply(trimmed)
    setLoading(false)
    setMessages((items) => [
      ...items,
      {
        role: 'assistant',
        text: response.success ? response.data.reply : 'The property assistant is unavailable right now.',
        label: response.success ? response.data.label : '',
      },
    ])
  }

  return (
    <>
      {open ? (
        <div className="fixed bottom-[76px] right-3 z-[60] flex max-h-[540px] w-[calc(100vw-24px)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl animate-fade-in sm:bottom-24 sm:right-6">
          <div className="flex items-center gap-3 bg-brand px-4 py-3.5 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
              <Bot className="h-5 w-5 text-blue-200" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold">Property Assistant</p>
              <p className="text-[10px] text-blue-200">Workspace guide · advisory only</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Close assistant">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div ref={scrollRef} className="min-h-[220px] flex-1 space-y-3 overflow-y-auto bg-surface px-3 py-4">
            <div className="rounded-xl rounded-tl-sm bg-surface2 p-3 text-[11.5px] leading-relaxed text-muted">
              Hello {user?.name?.split(' ')[0]}. I can help you navigate Rentora&apos;s property workflows. This assistant does not
              provide legal or financial advice.
            </div>
            {messages.length === 0 ? (
              <div className="space-y-1.5">
                <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Try asking</p>
                {assistantSampleQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => send(question)}
                    className="block w-full rounded-lg border border-line bg-surface px-3 py-2 text-left text-[11px] font-medium text-ink transition hover:border-accent/30 hover:bg-accent-soft"
                  >
                    {question}
                  </button>
                ))}
              </div>
            ) : null}
            {messages.map((message, index) => (
              <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2.5 text-[11.5px] leading-relaxed ${
                    message.role === 'user'
                      ? 'rounded-br-sm bg-brand text-white'
                      : 'rounded-tl-sm border border-line bg-surface2 text-ink'
                  }`}
                >
                  {message.text}
                  {message.label ? <p className="mt-1.5 text-[9px] font-medium text-muted">{message.label}</p> : null}
                </div>
              </div>
            ))}
            {loading ? (
              <div className="flex items-center gap-1.5 rounded-lg bg-surface2 px-3 py-2.5 text-[11px] text-muted">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted" />
                Preparing response…
              </div>
            ) : null}
          </div>
          <form
            className="flex items-center gap-2 border-t border-line p-2.5"
            onSubmit={(event) => {
              event.preventDefault()
              send(input)
            }}
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about the platform…"
              className="input h-9 flex-1 py-1.5 text-[11.5px]"
              aria-label="Message the property assistant"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-white disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          <p className="border-t border-line bg-surface2/60 px-3 py-1.5 text-center text-[9px] text-muted">
            Assistant responses are informational guides and not legal or financial advice.
          </p>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-[76px] right-3 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-3.5 text-[12px] font-semibold text-white shadow-lift transition hover:-translate-y-0.5 hover:bg-brand-600 sm:bottom-6 sm:right-6"
        aria-label="Open property assistant"
      >
        {open ? <X className="h-4 w-4" /> : <Sparkles className="h-4 w-4 text-blue-300" />}
        <span className="hidden sm:inline">{open ? 'Close' : 'Assistant'}</span>
      </button>
    </>
  )
}
