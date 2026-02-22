'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { HiOutlinePencilAlt, HiOutlineMenuAlt2, HiOutlineX, HiOutlineChatAlt2, HiOutlineSparkles } from 'react-icons/hi'
import { IoSendSharp } from 'react-icons/io5'

const AGENT_ID = '699b0b4909a8b14699050239'

const THEME_VARS = {
  '--background': '0 0% 100%',
  '--foreground': '0 0% 9%',
  '--card': '0 0% 99%',
  '--card-foreground': '0 0% 9%',
  '--primary': '0 0% 9%',
  '--primary-foreground': '0 0% 98%',
  '--secondary': '0 0% 96%',
  '--secondary-foreground': '0 0% 9%',
  '--accent': '0 0% 92%',
  '--accent-foreground': '0 0% 9%',
  '--muted': '0 0% 94%',
  '--muted-foreground': '0 0% 45%',
  '--border': '0 0% 90%',
  '--input': '0 0% 85%',
  '--ring': '0 0% 9%',
  '--radius': '0.875rem',
  '--sidebar-background': '0 0% 98%',
  '--sidebar-border': '0 0% 90%',
} as React.CSSProperties

// --- Data Types ---

interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
  followups?: string[]
}

interface ChatSession {
  id: string
  title: string
  messages: Message[]
  createdAt: number
}

// --- Markdown Renderer ---

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- Typing Indicator ---

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 px-4 py-2">
      <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0">
        <HiOutlineChatAlt2 className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="bg-secondary rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  )
}

// --- Error Boundary ---

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Helper: generate UUID ---

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'id-' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

// --- Helper: format time ---

function formatTime(ts: number): string {
  const d = new Date(ts)
  const hours = d.getHours()
  const minutes = d.getMinutes()
  const ampm = hours >= 12 ? 'PM' : 'AM'
  const h = hours % 12 || 12
  const m = minutes < 10 ? '0' + minutes : minutes
  return `${h}:${m} ${ampm}`
}

// --- Helper: create new session ---

function createNewSession(): ChatSession {
  return {
    id: generateId(),
    title: 'New Chat',
    messages: [],
    createdAt: Date.now(),
  }
}

// --- Starter Prompts ---

const STARTER_PROMPTS = [
  'What can you help me with?',
  'Tell me something interesting',
  'Help me brainstorm ideas',
]

// --- Sample Data ---

const SAMPLE_MESSAGES: Message[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'What can you help me with?',
    timestamp: Date.now() - 120000,
  },
  {
    id: 'sample-2',
    role: 'assistant',
    content:
      "I can help you with a wide range of tasks! Here are some things I'm great at:\n\n- **Answering questions** on various topics\n- **Brainstorming ideas** for projects, writing, or problem-solving\n- **Explaining concepts** in simple terms\n- **Writing assistance** including drafting, editing, and proofreading\n- **Code help** with debugging, explanations, and suggestions\n\nFeel free to ask me anything!",
    timestamp: Date.now() - 110000,
    followups: [
      'Can you help me write a professional email?',
      'Explain how machine learning works',
      'Help me plan a project timeline',
    ],
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'Explain how machine learning works',
    timestamp: Date.now() - 90000,
  },
  {
    id: 'sample-4',
    role: 'assistant',
    content:
      "# Machine Learning Explained\n\nMachine learning is a subset of artificial intelligence that enables computers to **learn from data** without being explicitly programmed.\n\n## How It Works\n\n1. **Data Collection** - Gather relevant training data\n2. **Feature Selection** - Identify important variables\n3. **Model Training** - Feed data to an algorithm that finds patterns\n4. **Evaluation** - Test the model's accuracy on new data\n5. **Prediction** - Use the trained model on real-world inputs\n\n## Types of ML\n\n- **Supervised Learning** - Learns from labeled examples\n- **Unsupervised Learning** - Discovers hidden patterns in unlabeled data\n- **Reinforcement Learning** - Learns by trial and error with rewards\n\nThe key idea is that the model improves its performance as it processes more data, much like how humans learn from experience.",
    timestamp: Date.now() - 80000,
    followups: [
      'What are some real-world applications?',
      'How is deep learning different?',
      'Can I build an ML model without coding experience?',
    ],
  },
]

// --- Main Page ---

export default function Page() {
  // Persistent user ID
  const userIdRef = useRef<string>('')
  const [isInitialized, setIsInitialized] = useState(false)

  // Chat state
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sampleData, setSampleData] = useState(false)
  const [inputValue, setInputValue] = useState('')

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Initialize on mount
  useEffect(() => {
    userIdRef.current = generateId()
    const initial = createNewSession()
    setSessions([initial])
    setActiveSessionId(initial.id)
    setIsInitialized(true)
  }, [])

  // Get current session
  const currentSession = sessions.find((s) => s.id === activeSessionId)
  const displayMessages = sampleData ? SAMPLE_MESSAGES : (currentSession?.messages ?? [])

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages.length, loading])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 160) + 'px'
    }
  }, [inputValue])

  // --- Handlers ---

  const handleNewChat = useCallback(() => {
    const newSession = createNewSession()
    setSessions((prev) => [newSession, ...prev])
    setActiveSessionId(newSession.id)
    setInputValue('')
    setSidebarOpen(false)
    setSampleData(false)
  }, [])

  const handleSwitchSession = useCallback((sessionId: string) => {
    setActiveSessionId(sessionId)
    setSidebarOpen(false)
    setSampleData(false)
  }, [])

  const addMessageToSession = useCallback(
    (sessionId: string, msg: Message) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s
          const updatedMessages = [...s.messages, msg]
          const title =
            s.messages.length === 0 && msg.role === 'user'
              ? msg.content.length > 40
                ? msg.content.slice(0, 40) + '...'
                : msg.content
              : s.title
          return { ...s, messages: updatedMessages, title }
        })
      )
    },
    []
  )

  const handleSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || loading || !activeSessionId) return

      setSampleData(false)
      setInputValue('')

      // Reset textarea height
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
      }

      // Add user message
      const userMsg: Message = {
        id: generateId(),
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      }
      addMessageToSession(activeSessionId, userMsg)

      // Call agent
      setLoading(true)
      try {
        const result = await callAIAgent(trimmed, AGENT_ID, {
          user_id: userIdRef.current,
          session_id: activeSessionId,
        })

        if (result.success) {
          const responseText =
            result.response?.result?.response ||
            result.response?.message ||
            result.response?.result?.text ||
            (typeof result.response?.result === 'string' ? result.response.result : '') ||
            'I received your message but could not format a response.'

          const followups = Array.isArray(result.response?.result?.suggested_followups)
            ? result.response.result.suggested_followups
            : []

          const assistantMsg: Message = {
            id: generateId(),
            role: 'assistant',
            content: responseText,
            timestamp: Date.now(),
            followups: followups.length > 0 ? followups : undefined,
          }
          addMessageToSession(activeSessionId, assistantMsg)
        } else {
          const errorMsg: Message = {
            id: generateId(),
            role: 'system',
            content: result.error || 'Something went wrong. Please try again.',
            timestamp: Date.now(),
          }
          addMessageToSession(activeSessionId, errorMsg)
        }
      } catch (err) {
        const errorMsg: Message = {
          id: generateId(),
          role: 'system',
          content: 'A network error occurred. Please check your connection and try again.',
          timestamp: Date.now(),
        }
        addMessageToSession(activeSessionId, errorMsg)
      } finally {
        setLoading(false)
      }
    },
    [loading, activeSessionId, addMessageToSession]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSend(inputValue)
      }
    },
    [handleSend, inputValue]
  )

  if (!isInitialized) {
    return (
      <div style={THEME_VARS} className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground text-sm">Loading...</div>
      </div>
    )
  }

  return (
    <ErrorBoundary>
      <div style={{ ...THEME_VARS, letterSpacing: '-0.01em', lineHeight: '1.55' } as React.CSSProperties} className="min-h-screen bg-background text-foreground font-sans flex">
        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/20 z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed lg:static top-0 left-0 z-40 h-full w-72 border-r flex flex-col transition-transform duration-300 ease-in-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
          style={{ background: 'hsl(0 0% 98%)', borderColor: 'hsl(0 0% 90%)' }}
        >
          {/* Sidebar Header */}
          <div className="p-4 flex items-center justify-between border-b" style={{ borderColor: 'hsl(0 0% 90%)' }}>
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Chats</h2>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleNewChat}
                className="h-8 w-8 rounded-lg hover:bg-accent"
                title="New Chat"
              >
                <HiOutlinePencilAlt className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(false)}
                className="h-8 w-8 rounded-lg hover:bg-accent lg:hidden"
              >
                <HiOutlineX className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Sessions List */}
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-0.5">
              {sessions.map((session) => (
                <button
                  key={session.id}
                  onClick={() => handleSwitchSession(session.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-colors truncate ${session.id === activeSessionId ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'}`}
                >
                  {session.title}
                </button>
              ))}
            </div>
          </ScrollArea>

          {/* Agent Info */}
          <div className="p-4 border-t" style={{ borderColor: 'hsl(0 0% 90%)' }}>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
              <span className="text-xs text-muted-foreground truncate">Chat Agent</span>
              {loading && (
                <span className="ml-auto text-xs text-muted-foreground animate-pulse">Active</span>
              )}
            </div>
          </div>
        </aside>

        {/* Main Chat Area */}
        <main className="flex-1 flex flex-col min-w-0 h-screen" style={{ background: 'linear-gradient(135deg, hsl(0 0% 99%) 0%, hsl(210 10% 98%) 35%, hsl(0 0% 98%) 70%, hsl(220 8% 99%) 100%)' }}>
          {/* Header */}
          <header className="h-14 flex items-center justify-between px-4 border-b bg-background/80 backdrop-blur-md flex-shrink-0" style={{ borderColor: 'hsl(0 0% 90%)' }}>
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(true)}
                className="h-8 w-8 rounded-lg lg:hidden"
              >
                <HiOutlineMenuAlt2 className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-2">
                <HiOutlineChatAlt2 className="w-5 h-5 text-foreground" />
                <h1 className="text-base font-semibold tracking-tight">Chat Assistant</h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-xs text-muted-foreground">Sample Data</span>
                <button
                  role="switch"
                  aria-checked={sampleData}
                  onClick={() => setSampleData((v) => !v)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${sampleData ? 'bg-primary' : 'bg-muted'}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform shadow-sm ${sampleData ? 'translate-x-[18px]' : 'translate-x-[3px]'}`} />
                </button>
              </label>
            </div>
          </header>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-3xl mx-auto w-full px-4 py-6">
              {displayMessages.length === 0 && !loading ? (
                /* Welcome State */
                <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
                  <div className="backdrop-blur-xl bg-white/75 border border-white/20 rounded-[0.875rem] shadow-md p-8 max-w-md w-full text-center">
                    <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-5">
                      <HiOutlineChatAlt2 className="w-7 h-7 text-foreground" />
                    </div>
                    <h2 className="text-xl font-semibold tracking-tight mb-2">Chat Assistant</h2>
                    <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                      A general-purpose conversational AI assistant. Ask questions, brainstorm ideas, or explore topics together.
                    </p>
                    <div className="space-y-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          onClick={() => handleSend(prompt)}
                          disabled={loading}
                          className="w-full flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm text-left transition-all hover:bg-accent hover:shadow-sm active:scale-[0.98]"
                          style={{ borderColor: 'hsl(0 0% 90%)' }}
                        >
                          <HiOutlineSparkles className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                          <span className="text-foreground">{prompt}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* Message List */
                <div className="space-y-4">
                  {displayMessages.map((msg) => {
                    if (msg.role === 'user') {
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[80%] md:max-w-[70%]">
                            <div className="bg-primary text-primary-foreground px-4 py-3 rounded-2xl rounded-br-sm shadow-sm">
                              <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-1 text-right pr-1">
                              {formatTime(msg.timestamp)}
                            </p>
                          </div>
                        </div>
                      )
                    }

                    if (msg.role === 'system') {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl max-w-[80%]">
                            <p className="text-sm">{msg.content}</p>
                          </div>
                        </div>
                      )
                    }

                    // Assistant message
                    return (
                      <div key={msg.id} className="flex justify-start">
                        <div className="max-w-[85%] md:max-w-[75%]">
                          <div className="flex items-start gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center flex-shrink-0 mt-0.5">
                              <HiOutlineChatAlt2 className="w-3.5 h-3.5 text-muted-foreground" />
                            </div>
                            <div>
                              <div className="bg-secondary text-secondary-foreground px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm">
                                {renderMarkdown(msg.content)}
                              </div>
                              <p className="text-[10px] text-muted-foreground mt-1 pl-1">
                                {formatTime(msg.timestamp)}
                              </p>
                              {/* Suggested Follow-ups */}
                              {Array.isArray(msg.followups) && msg.followups.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5 pl-1">
                                  {msg.followups.map((fu, idx) => (
                                    <button
                                      key={idx}
                                      onClick={() => handleSend(fu)}
                                      disabled={loading}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition-all hover:bg-accent hover:shadow-sm active:scale-[0.97] disabled:opacity-50"
                                      style={{ borderColor: 'hsl(0 0% 90%)' }}
                                    >
                                      <HiOutlineSparkles className="w-3 h-3 text-muted-foreground" />
                                      <span className="text-foreground">{fu}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}

                  {/* Typing Indicator */}
                  {loading && <TypingIndicator />}
                </div>
              )}

              {/* Scroll anchor */}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input Bar */}
          <div className="flex-shrink-0 border-t bg-background/80 backdrop-blur-md px-4 py-3" style={{ borderColor: 'hsl(0 0% 90%)' }}>
            <div className="max-w-3xl mx-auto w-full">
              <div className="flex items-end gap-2 bg-secondary rounded-2xl border px-3 py-2 shadow-sm" style={{ borderColor: 'hsl(0 0% 90%)' }}>
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type your message..."
                  disabled={loading}
                  rows={1}
                  className="flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50 min-h-[36px] max-h-[160px] py-1.5 leading-relaxed"
                />
                <Button
                  size="icon"
                  onClick={() => handleSend(inputValue)}
                  disabled={loading || !inputValue.trim()}
                  className="h-8 w-8 rounded-xl flex-shrink-0 mb-0.5"
                >
                  <IoSendSharp className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground text-center mt-2">
                Press Enter to send, Shift+Enter for a new line
              </p>
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
