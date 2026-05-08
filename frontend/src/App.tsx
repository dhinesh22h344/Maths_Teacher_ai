import { useEffect, useState, useRef } from "react";
import {
  signup,
  login,
  fetchMe,
  clearToken,
  setToken,
  uploadSyllabus,
  sendChat,
  listSessions,
  getSession,
  getToken,
  getProgress,
  getTopicMastery,
  getSyllabusTopics,
  exportSessionPdf,
  getFlashcards,
  createFlashcard,
  reviewFlashcard,
  generatePracticeProblem,
  checkPracticeAnswer,
  getLinkedStudents,
  linkStudent,
  listClassrooms,
  createClassroom,
  joinClassroom,
  type User,
  type SessionSummary,
} from "./api";
import { getTimeBasedGreeting } from "./utils";
import { MathContent } from "./components/MathContent";
import { MathInput } from "./components/MathInput";
import { MarkdownContent } from "./components/MarkdownContent";
import { CopyButton } from "./components/CopyButton";
import { useTheme } from "./contexts/ThemeContext";

// Techmondis logo
const TechmondisLogo = ({ className = "h-10 w-10" }: { className?: string }) => (
  <img
    src="/techmondis-logo.png"
    alt="Techmondis"
    className={`object-contain ${className}`}
  />
);

// Auth screen
function AuthScreen({
  onSuccess,
  mode,
  onToggle,
}: {
  onSuccess: () => void;
  mode: "login" | "signup";
  onToggle: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = mode === "signup"
        ? await signup(email, password, name || undefined)
        : await login(email, password);
      setToken(res.access_token);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-3d-page flex items-center justify-center p-4">
      <div className="shape-3d shape-3d-1" aria-hidden />
      <div className="shape-3d shape-3d-2" aria-hidden />
      <div className="shape-3d shape-3d-3" aria-hidden />
      <div className="w-full max-w-md relative z-10">
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="logo-frame-3d p-2 rounded-xl">
            <TechmondisLogo className="h-12 w-12 flex-shrink-0" />
          </div>
          <div className="text-left">
            <span className="text-2xl font-extrabold text-white tracking-tight drop-shadow-lg">Techmondis</span>
            <p className="text-sm text-slate-400 font-semibold tracking-wide uppercase">Maths Teacher AI</p>
          </div>
        </div>
        <div className="card-3d p-8">
          <h2 className="text-xl font-semibold text-white mb-6">
            {mode === "signup" ? "Sign Up" : "Log In"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-slate-300 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="input-3d w-full px-4 py-3 text-white placeholder-slate-500"
                placeholder="you@example.com"
              />
            </div>
            {mode === "signup" && (
              <div>
                <label className="block text-sm text-slate-300 mb-1">Name (optional)</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-3d w-full px-4 py-3 text-white placeholder-slate-500"
                  placeholder="e.g. Dhinesh"
                />
              </div>
            )}
            <div>
              <label className="block text-sm text-slate-300 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="input-3d w-full px-4 py-3 text-white placeholder-slate-500"
                placeholder="••••••••"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="btn-3d w-full py-3 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Please wait..." : mode === "signup" ? "Sign Up" : "Log In"}
            </button>
          </form>
          <p className="mt-4 text-center text-slate-400 text-sm">
            {mode === "signup" ? "Already have an account?" : "Don't have an account?"}{" "}
            <button type="button" onClick={onToggle} className="text-[#00d4aa] hover:text-[#00e6b8] hover:underline transition-colors font-medium">
              {mode === "signup" ? "Log In" : "Sign Up"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

function formatSessionDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000) return "Today";
  if (diff < 172800000) return "Yesterday";
  if (diff < 604800000) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
}

const SUGGESTED_QUESTIONS = [
  "Solve x² - 5x + 6 = 0",
  "What is the quadratic formula?",
  "Explain Pythagoras theorem",
  "Find the mean of 5, 8, 10, 12, 15",
  "What is sin 30°?",
  "Simplify (x + 2)(x - 3)",
];

// Chat screen
function ChatScreen({ user }: { user: User }) {
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [syllabusStatus, setSyllabusStatus] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionSearch, setSessionSearch] = useState("");
  const [topic, setTopic] = useState<string>("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [explainStyle, setExplainStyle] = useState<"default" | "eli5" | "exam">("default");
  const [topics, setTopics] = useState<string[]>([]);

  type VoicePhase = "idle" | "greeting" | "listening" | "processing" | "speaking" | "encouraging";
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("greeting");
  const [agentListening, setAgentListening] = useState(false);
  const voicePhaseRef = useRef<VoicePhase>("greeting");
  const recognitionRef = useRef<unknown>(null);
  const micRecRef = useRef<unknown>(null);
  const sendQuestionRef = useRef<(text: string) => void>(() => {});
  const speakOnAnswerRef = useRef(false);
  const [micActive, setMicActive] = useState(false);
  const micActiveRef = useRef(false);
  const [micStatus, setMicStatus] = useState("");

  useEffect(() => { voicePhaseRef.current = voicePhase; }, [voicePhase]);

  const displayName = user.name || user.email.split("@")[0] || "Student";
  const greeting = getTimeBasedGreeting();
  const [progress, setProgress] = useState<{ problems_solved: number; current_streak: number } | null>(null);

  useEffect(() => {
    getProgress().then(setProgress).catch(() => setProgress(null));
  }, [messages.length]);

  const loadSessions = async () => {
    setSessionsLoading(true);
    try {
      const list = await listSessions();
      setSessions(list);
    } catch {
      setSessions([]);
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleOpenSession = async (id: number) => {
    if (id === sessionId) {
      setSessionsOpen(false);
      return;
    }
    setSessionsLoading(true);
    setSessionsOpen(false);
    try {
      const sess = await getSession(id);
      setSessionId(sess.id);
      setMessages(sess.messages.map((m) => ({ role: m.role, content: m.content })));
    } catch {
      // ignore
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleNewChat = () => {
    setSessionId(null);
    setMessages([]);
    setSessionsOpen(false);
    loadSessions();
  };

  useEffect(() => {
    loadSessions();
  }, []);
  useEffect(() => {
    getSyllabusTopics().then((r) => setTopics(r.topics)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!sessionsOpen) return;
    const close = () => setSessionsOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [sessionsOpen]);

  const sendQuestion = async (text: string) => {
    const t = text.trim();
    if (!t || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: t }, { role: "assistant", content: "" }]);
    setLoading(true);
    const opts = {
      topic: topic || undefined,
      difficulty: difficulty === "medium" ? undefined : difficulty,
      explainStyle: explainStyle === "default" ? undefined : explainStyle,
    };
    try {
      // Use non-streaming for reliability (avoids thinking-model and streaming issues)
      const res = await sendChat(t, sessionId, opts);
      setSessionId(res.session_id);
      setMessages((m) => {
        const prev = [...m];
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          prev[prev.length - 1] = { ...last, content: res.message.content };
        }
        return prev;
      });
      if (voicePhaseRef.current === "processing" || speakOnAnswerRef.current) {
        if (voicePhaseRef.current === "processing") setVoicePhase("speaking");
        speakOnAnswerRef.current = false;
        const spk = new SpeechSynthesisUtterance(stripForSpeechVA(res.message.content));
        spk.lang = "en-IN"; spk.rate = 0.9; spk.pitch = 1.05;
        spk.onend = () => {
          // After mic-button answer, return to listening if voice agent is active
          if (voicePhaseRef.current === "speaking") setVoicePhase("listening");
        };
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(spk);
      }
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : "Sorry, something went wrong. Please try again.";
      setMessages((m) => {
        const prev = [...m];
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          prev[prev.length - 1] = { ...last, content: errMsg };
        } else {
          prev.push({ role: "assistant", content: errMsg });
        }
        return prev;
      });
    } finally {
      setLoading(false);
      loadSessions();
    }
  };

  sendQuestionRef.current = sendQuestion;
  const handleSend = () => sendQuestion(input);

  type SpeechRec = { start(): void; stop(): void; continuous: boolean; interimResults: boolean; lang: string; onstart: () => void; onend: () => void; onerror: (e: { error: string }) => void; onresult: (e: { resultIndex: number; results: SpeechRecognitionResultList }) => void };
  type SpeechRecognitionResultList = { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } };

  const getSR = (): (new () => SpeechRec) | null => {
    const win = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  };


  const stripForSpeechVA = (text: string): string =>
    text
      .replace(/\$\$[\s\S]*?\$\$/g, ", math expression, ")
      .replace(/\$[^$]+\$/g, "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/`[^`]+`/g, "")
      .replace(/#{1,6}\s+/g, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  const ENCOURAGE_MSGS = [
    `Excellent, ${displayName}! You are doing great. Ready for the next question?`,
    "Perfect! Keep it up. What is your next maths question?",
    "Well done! You are really getting this. What shall we tackle next?",
    "Fantastic work! You are on a roll. Ask me anything!",
    `Great job, ${displayName}! You are a star student. What is next?`,
  ];

  // Auto-greet on mount → phase effect
  useEffect(() => {
    if (voicePhase !== "greeting") return;
    const advance = () => {
      if (voicePhaseRef.current === "greeting") setVoicePhase("listening");
    };
    const utt = new SpeechSynthesisUtterance(
      `Welcome ${displayName}! I am your AI Maths Teacher. Shall we start your maths session? Go ahead and ask me your first question.`
    );
    utt.lang = "en-IN"; utt.rate = 0.9; utt.pitch = 1.05;
    utt.onend = advance;
    utt.onerror = advance;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
    // Fallback: if browser blocks speech (no user gesture), move on after 3s
    const fallback = setTimeout(advance, 3000);
    return () => clearTimeout(fallback);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voicePhase]);

  // Voice agent listening — uses agentListening (separate from mic button's micActive)
  useEffect(() => {
    if (voicePhase !== "listening") return;
    const SR = getSR();
    if (!SR) return;
    let stopped = false;
    let accumulated = "";

    const startRec = () => {
      const rec = new SR();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onstart = () => setAgentListening(true);
      rec.onresult = (e) => {
        let interim = "";
        let newFinal = "";
        let hasFinal = false;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) { newFinal += t + " "; hasFinal = true; }
          else interim += t;
        }
        if (newFinal) accumulated += newFinal;
        if (hasFinal && accumulated.trim()) {
          stopped = true;
          setAgentListening(false);
          const finalText = accumulated.trim();
          accumulated = "";
          setVoicePhase("processing");
          sendQuestionRef.current(finalText);
          try { rec.stop(); } catch { /* ignore */ }
        }
      };
      rec.onerror = () => { /* let onend handle restart */ };
      rec.onend = () => {
        setAgentListening(false);
        // Auto-restart if still in listening phase
        if (!stopped && voicePhaseRef.current === "listening") {
          setTimeout(() => {
            if (voicePhaseRef.current === "listening") startRec();
          }, 100);
        }
      };
      try { rec.start(); recognitionRef.current = rec; } catch { /* ignore */ }
    };

    startRec();
    return () => {
      stopped = true;
      setAgentListening(false);
      if (recognitionRef.current) {
        try { (recognitionRef.current as SpeechRec).stop(); } catch { /* ignore */ }
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voicePhase]);

  const handleVoiceComplete = () => {
    window.speechSynthesis.cancel();
    setVoicePhase("encouraging");
    const msg = ENCOURAGE_MSGS[Math.floor(Math.random() * ENCOURAGE_MSGS.length)];
    const utt = new SpeechSynthesisUtterance(msg);
    utt.lang = "en-IN"; utt.rate = 0.9;
    utt.onend = () => setVoicePhase("listening");
    utt.onerror = () => setVoicePhase("listening");
    window.speechSynthesis.speak(utt);
  };

  const stopVoiceSession = () => {
    window.speechSynthesis?.cancel();
    setVoicePhase("idle");
    voicePhaseRef.current = "idle";
    setMicActive(false);
    if (recognitionRef.current) {
      try { (recognitionRef.current as SpeechRec).stop(); } catch { /* ignore */ }
    }
  };

  const restartVoiceSession = () => {
    window.speechSynthesis?.cancel();
    if (recognitionRef.current) {
      try { (recognitionRef.current as SpeechRec).stop(); } catch { /* ignore */ }
    }
    setMicActive(false);
    setVoicePhase("greeting");
  };

  // ChatGPT-style mic with visible diagnostics
  const startVoiceInput = async () => {
    // Toggle off if already listening
    if (micActiveRef.current) {
      console.log("[MIC] Stopping...");
      micActiveRef.current = false;
      setMicActive(false);
      setMicStatus("Stopped");
      if (micRecRef.current) {
        try { (micRecRef.current as SpeechRec).stop(); } catch { /* ignore */ }
      }
      setTimeout(() => setMicStatus(""), 2000);
      return;
    }

    // Check browser support
    const SR = getSR();
    if (!SR) {
      const msg = "Browser does not support Speech Recognition. Use Chrome, Edge, or Safari.";
      console.error("[MIC]", msg);
      setMicStatus("❌ " + msg);
      return;
    }

    // Check HTTPS / localhost
    const isSecure = window.isSecureContext;
    if (!isSecure) {
      const msg = "Speech requires HTTPS. Open via http://localhost or use HTTPS.";
      console.error("[MIC]", msg, "URL:", window.location.href);
      setMicStatus("❌ " + msg);
      return;
    }

    // Pre-flight: explicitly request mic permission via getUserMedia
    setMicStatus("Requesting microphone permission...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop()); // release immediately
      console.log("[MIC] Permission granted");
    } catch (err) {
      console.error("[MIC] Permission denied:", err);
      setMicStatus("❌ Microphone permission denied. Allow in browser settings & reload.");
      return;
    }

    let accumulated = "";

    const startNew = () => {
      const rec = new SR();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onstart = () => {
        console.log("[MIC] onstart fired");
        micActiveRef.current = true;
        setMicActive(true);
        setMicStatus("🎤 Listening — speak now");
      };
      rec.onresult = (e) => {
        let interim = "";
        let newFinal = "";
        let hasFinal = false;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) { newFinal += t + " "; hasFinal = true; }
          else interim += t;
        }
        if (newFinal) accumulated += newFinal;
        const display = (accumulated + interim).trim();
        console.log("[MIC] result:", display, "final:", hasFinal);
        setInput(display);
        setMicStatus(`🎤 Heard: "${display.slice(0, 40)}${display.length > 40 ? "..." : ""}"`);
        // Auto-send when speech ends (final result with content)
        if (hasFinal && accumulated.trim()) {
          const finalText = accumulated.trim();
          console.log("[MIC] Auto-sending:", finalText);
          micActiveRef.current = false;
          setMicActive(false);
          setMicStatus("✓ Sending...");
          try { rec.stop(); } catch { /* ignore */ }
          // Small delay so the input visually shows what was captured
          setTimeout(() => {
            setInput("");
            sendQuestionRef.current(finalText);
            setTimeout(() => setMicStatus(""), 1500);
          }, 200);
        }
      };
      rec.onerror = (e: { error: string }) => {
        console.error("[MIC] onerror:", e.error);
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setMicStatus("❌ Microphone blocked. Allow in browser settings & reload.");
          micActiveRef.current = false;
          setMicActive(false);
        } else if (e.error === "no-speech") {
          setMicStatus("⏳ No speech yet — keep speaking...");
        } else if (e.error === "audio-capture") {
          setMicStatus("❌ No microphone found.");
          micActiveRef.current = false;
          setMicActive(false);
        } else if (e.error === "network") {
          setMicStatus("❌ Network error. Check internet connection.");
          micActiveRef.current = false;
          setMicActive(false);
        } else {
          setMicStatus(`⚠️ Error: ${e.error}`);
        }
      };
      rec.onend = () => {
        console.log("[MIC] onend, micActiveRef=", micActiveRef.current);
        if (micActiveRef.current) {
          // auto-restart for continuous listening
          setTimeout(() => {
            if (micActiveRef.current) {
              try { startNew(); } catch (err) {
                console.error("[MIC] restart failed:", err);
                micActiveRef.current = false;
                setMicActive(false);
                setMicStatus("");
              }
            }
          }, 100);
        } else {
          setMicActive(false);
          setTimeout(() => setMicStatus(""), 2000);
        }
      };
      try {
        rec.start();
        micRecRef.current = rec;
        console.log("[MIC] rec.start() called");
      } catch (err) {
        console.error("[MIC] start() threw:", err);
        micActiveRef.current = false;
        setMicActive(false);
        setMicStatus("❌ Could not start: " + String(err));
      }
    };

    startNew();
  };

  const handleExportPdf = async (id: number) => {
    try {
      const blob = await exportSessionPdf(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `session_${id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Export failed");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyllabusStatus("uploading");
    try {
      await uploadSyllabus(file);
      setSyllabusStatus("done");
    } catch {
      setSyllabusStatus("error");
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-700/30">
        <div className="flex items-center gap-4">
          <div className="relative">
            <button
              onClick={() => setSessionsOpen((o) => !o)}
              className="btn-secondary-3d inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-200 transition-all"
            >
              <span>Past sessions</span>
              <span className="text-xs text-slate-500">({sessions.length})</span>
            </button>
            {sessionsOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-80 max-h-[28rem] overflow-hidden flex flex-col dropdown-panel-3d z-50"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-2 border-b border-slate-600/50 flex justify-between items-center flex-shrink-0">
                  <span className="text-sm font-medium text-slate-300">Your sessions</span>
                  <button
                    onClick={handleNewChat}
                    className="text-xs text-[#00d4aa] hover:text-[#00e6b8] font-semibold transition-colors"
                  >
                    + New chat
                  </button>
                </div>
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={(e) => setSessionSearch(e.target.value)}
                  placeholder="Search sessions..."
                  className="mx-2 mt-2 px-3 py-2 rounded-lg input-3d text-sm text-slate-200 placeholder-slate-500"
                />
                <ul className="py-2 overflow-y-auto flex-1">
                {sessionsLoading ? (
                  <li><p className="px-4 py-6 text-slate-500 text-sm">Loading...</p></li>
                ) : (() => {
                  const q = sessionSearch.trim().toLowerCase();
                  const filtered = q ? sessions.filter((s) =>
                    (s.preview || "").toLowerCase().includes(q)
                  ) : sessions;
                  return filtered.length === 0 ? (
                    <li><p className="px-4 py-6 text-slate-500 text-sm">{q ? "No matching sessions" : "No past sessions yet"}</p></li>
                  ) : (
                    filtered.map((s) => (
                      <li key={s.id}>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenSession(s.id)}
                            className={`flex-1 text-left px-4 py-2.5 hover:bg-slate-700/50 transition-colors block ${s.id === sessionId ? "bg-[#00d4aa]/15 text-[#00d4aa]" : "text-slate-300"}`}
                          >
                            <span className="text-xs text-slate-500 block">{formatSessionDate(s.updated_at ?? s.created_at)} • {s.message_count} msg{s.message_count !== 1 ? "s" : ""}</span>
                            <span className="text-sm truncate block">{s.preview || "New session"}</span>
                          </button>
                          <button
                            onClick={() => handleExportPdf(s.id)}
                            className="p-2 text-slate-500 hover:text-[#00d4aa] text-xs"
                            title="Export PDF"
                          >
                            📥
                          </button>
                        </div>
                      </li>
                    ))
                  );
                })()}
                </ul>
              </div>
            )}
          </div>
          <label
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              syllabusStatus === "uploading"
                ? "bg-slate-600/80 text-slate-300 cursor-wait"
                : syllabusStatus === "done"
                  ? "bg-[#00d4aa]/20 text-[#00d4aa] border border-[#00d4aa]/40"
                  : syllabusStatus === "error"
                    ? "bg-red-900/30 text-red-400"
                    : "btn-secondary-3d text-slate-200"
            }`}
          >
            <input
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={handleFileUpload}
              className="hidden"
              disabled={syllabusStatus === "uploading"}
            />
            {syllabusStatus === "uploading"
              ? "Uploading..."
              : syllabusStatus === "done"
                ? "✓ Syllabus uploaded"
                : syllabusStatus === "error"
                  ? "Upload failed"
                  : "Upload syllabus"}
          </label>
        </div>
      </div>

      {/* Voice agent banner */}
      {voicePhase !== "idle" && (
        <div className="relative z-10 flex items-center justify-between px-4 py-2 bg-[#00d4aa]/15 border-b border-[#00d4aa]/30">
          <div className="flex items-center gap-3">
            <span className={`inline-block w-2.5 h-2.5 rounded-full ${
              voicePhase === "greeting" || voicePhase === "speaking" || voicePhase === "encouraging"
                ? "bg-[#00d4aa] animate-ping"
                : (voicePhase === "listening" && agentListening)
                  ? "bg-amber-400 animate-pulse"
                  : "bg-slate-500"
            }`} />
            <span className="text-sm text-[#00d4aa] font-semibold">
              Voice Agent &mdash; {
                voicePhase === "greeting" ? "Greeting..." :
                voicePhase === "listening" ? "Listening... speak your question" :
                voicePhase === "processing" ? "Thinking..." :
                voicePhase === "speaking" ? "Speaking answer..." :
                voicePhase === "encouraging" ? "Encouraging..." : "Ready"
              }
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={restartVoiceSession} className="text-xs text-[#00d4aa] hover:text-[#00e6b8] transition-colors font-medium">
              Restart
            </button>
            <button onClick={stopVoiceSession} className="text-xs text-slate-400 hover:text-red-400 transition-colors">
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Greeting + compact progress */}
      <div className="greeting-3d px-4 py-3 relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-lg text-white font-medium">
            Hey {greeting.toLowerCase()}, <span className="font-bold text-[#00d4aa]">{displayName}</span>!
          </p>
          <p className="text-sm text-slate-400 mt-0.5">
            Ask me any 10th CBSE maths question. Upload your syllabus first for better answers.
          </p>
        </div>
        {progress && (
          <div className="flex gap-4 text-sm">
            <span className="px-3 py-1.5 rounded-lg bg-slate-700/80 text-[#00d4aa] font-medium">
              {progress.problems_solved} solved
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-slate-700/80 text-amber-400 font-medium">
              🔥 {progress.current_streak} day streak
            </span>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 relative z-10 min-h-0">
        {messages.length === 0 && (
          <div className="text-center py-12">
            <p className="text-slate-500 mb-4">No messages yet. Ask a maths question or try one of these:</p>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  disabled={loading}
                  className="btn-secondary-3d px-4 py-2 rounded-xl text-sm text-slate-200 hover:border-[#00d4aa]/40 transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                m.role === "user"
                  ? "bubble-user-3d text-white"
                  : "bubble-assistant-3d text-slate-100"
              }`}
            >
              {m.role === "user" ? (
                <MathContent content={m.content} />
              ) : (
                <MarkdownContent content={m.content} />
              )}
            </div>
            {m.role === "assistant" && m.content && (
              <div className="flex gap-2 mt-2 flex-wrap items-center">
                {voicePhase === "speaking" && i === messages.length - 1 && (
                  <button
                    type="button"
                    onClick={handleVoiceComplete}
                    className="px-5 py-2 rounded-xl bg-[#00d4aa] hover:bg-[#00e6b8] text-slate-900 font-bold text-sm transition-colors shadow-lg"
                  >
                    Complete
                  </button>
                )}
                <CopyButton text={m.content} label="Copy" />
                <span className="text-slate-600">|</span>
                <button
                  type="button"
                  onClick={() => { setInput("I have a doubt, can you explain more?"); }}
                  className="text-xs text-[#00d4aa] hover:text-[#00e6b8] hover:underline transition-colors font-medium"
                >
                  Any doubts?
                </button>
                <span className="text-slate-600">|</span>
                <button
                  type="button"
                  onClick={() => { setInput("Give me a hint"); }}
                  className="text-xs text-[#00d4aa] hover:text-[#00e6b8] hover:underline transition-colors font-medium"
                >
                  Need a hint?
                </button>
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bubble-assistant-3d rounded-2xl px-4 py-3 text-slate-400">
              Thinking...
            </div>
          </div>
        )}
      </div>

      {/* Options + Input */}
      <div className="input-area-3d p-4 relative z-10 flex-shrink-0">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex flex-wrap gap-2 items-center text-sm">
            {topics.length > 0 && (
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="input-3d px-3 py-1.5 rounded-lg text-slate-200 text-sm"
              >
                <option value="">Topic</option>
                {topics.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            )}
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
              className="input-3d px-3 py-1.5 rounded-lg text-slate-200 text-sm"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select
              value={explainStyle}
              onChange={(e) => setExplainStyle(e.target.value as "default" | "eli5" | "exam")}
              className="input-3d px-3 py-1.5 rounded-lg text-slate-200 text-sm"
            >
              <option value="default">Default</option>
              <option value="eli5">Explain like I'm 5</option>
              <option value="exam">Exam style</option>
            </select>
          </div>
          {micStatus && (
            <div className="px-3 py-2 rounded-lg bg-slate-800/80 border border-[#00d4aa]/40 text-sm text-[#00d4aa] font-medium">
              {micStatus}
            </div>
          )}
          <div className="flex gap-2">
            <MathInput
              value={input}
              onChange={setInput}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
              onSubmit={handleSend}
              disabled={loading}
              showSubmit={false}
              placeholder="Ask a maths question, e.g. solve x^2 - 5x + 6 = 0..."
            />
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={loading}
              className={`btn-secondary-3d px-4 py-3 rounded-xl transition-all ${micActive ? "animate-pulse ring-2 ring-red-500 bg-red-500/20" : ""}`}
              title={micActive ? "Click to stop recording" : "Click to start recording"}
            >
              {micActive ? "⏹️" : "🎤"}
            </button>
            <button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="btn-3d px-6 py-3 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed rounded-xl"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (getToken()) {
      fetchMe()
        .then(setUser)
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const onAuthSuccess = async () => {
    const u = await fetchMe();
    setUser(u ?? null);
  };

  if (loading) {
    return (
      <div className="bg-3d-page min-h-screen flex items-center justify-center">
        <div className="shape-3d shape-3d-1" aria-hidden />
        <div className="shape-3d shape-3d-2" aria-hidden />
        <p className="loading-3d text-slate-300 relative z-10 font-semibold">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        mode={authMode}
        onToggle={() => setAuthMode((m) => (m === "login" ? "signup" : "login"))}
        onSuccess={onAuthSuccess}
      />
    );
  }

  return <MainApp user={user} />;
}

type View = "chat" | "dashboard" | "practice" | "flashcards" | "parent";

function MainApp({ user }: { user: User }) {
  const [view, setView] = useState<View>("chat");
  const { theme, setTheme } = useTheme();

  return (
    <div className="bg-3d-page h-screen flex flex-col overflow-hidden">
      <div className="shape-3d shape-3d-1" aria-hidden />
      <div className="shape-3d shape-3d-2" aria-hidden />
      <div className="shape-3d shape-3d-3" aria-hidden />
      <header className="header-3d flex items-center justify-between px-4 py-2 relative z-20 border-b border-slate-700/50">
        <div className="flex items-center gap-4">
          <div className="logo-frame-3d p-1.5 rounded-lg flex-shrink-0">
            <TechmondisLogo className="h-7 w-7" />
          </div>
          <nav className="flex gap-1">
            {(["chat", "dashboard", "practice", "flashcards", "parent"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                  view === v ? "bg-[#00d4aa]/20 text-[#00d4aa]" : "text-slate-400 hover:text-white hover:bg-slate-700/50"
                }`}
              >
                {v === "chat" ? "Chat" : v === "parent" ? "Parent/Teacher" : v}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as "dark" | "light" | "high-contrast")}
            className="input-3d px-3 py-1.5 rounded-lg text-slate-200 text-sm"
            title="Theme"
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="high-contrast">High contrast</option>
          </select>
          <button
            onClick={() => { clearToken(); window.location.reload(); }}
            className="text-sm text-slate-400 hover:text-[#00d4aa] font-medium"
          >
            Logout
          </button>
        </div>
      </header>
      <main className="flex-1 relative z-10 flex flex-col overflow-hidden min-h-0">
        {view === "chat" && <ChatScreen user={user} />}
        {view === "dashboard" && <DashboardScreen user={user} />}
        {view === "practice" && <PracticeScreen />}
        {view === "flashcards" && <FlashcardsScreen />}
        {view === "parent" && <ParentScreen />}
      </main>
    </div>
  );
}

function DashboardScreen({ user }: { user: User }) {
  const [progress, setProgress] = useState<{ problems_solved: number; current_streak: number } | null>(null);
  const [topicMastery, setTopicMastery] = useState<Array<{ topic: string; problems_solved: number }>>([]);

  useEffect(() => {
    getProgress().then(setProgress).catch(() => setProgress({ problems_solved: 0, current_streak: 0 }));
    getTopicMastery().then((r) => setTopicMastery(r.topics)).catch(() => setTopicMastery([]));
  }, []);

  const maxTopic = Math.max(1, ...topicMastery.map((t) => t.problems_solved));

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">
        Hey {user.name || user.email.split("@")[0]}, here&apos;s your progress
      </h1>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="card-3d p-6 rounded-xl">
          <p className="text-slate-400 text-sm font-medium">Problems solved</p>
          <p className="text-4xl font-bold text-[#00d4aa] mt-2">{progress?.problems_solved ?? 0}</p>
        </div>
        <div className="card-3d p-6 rounded-xl">
          <p className="text-slate-400 text-sm font-medium">Current streak</p>
          <p className="text-4xl font-bold text-[#00d4aa] mt-2">🔥 {progress?.current_streak ?? 0} days</p>
        </div>
      </div>
      {topicMastery.length > 0 && (
        <div className="card-3d p-6 rounded-xl">
          <h2 className="text-lg font-semibold text-white mb-4">Topic mastery (10th CBSE)</h2>
          <div className="space-y-3">
            {topicMastery.map((t) => (
              <div key={t.topic}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-200">{t.topic}</span>
                  <span className="text-[#00d4aa]">{t.problems_solved} solved</span>
                </div>
                <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#00d4aa] transition-all"
                    style={{ width: `${(t.problems_solved / maxTopic) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="text-slate-500 text-sm mt-4">Keep solving maths problems to build your streak! Select a topic when asking for better mastery tracking.</p>
    </div>
  );
}

function PracticeScreen() {
  const [problem, setProblem] = useState("");
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(false);
  const [topic, setTopic] = useState("");
  const [currentTopic, setCurrentTopic] = useState<string>("");
  const [topics, setTopics] = useState<string[]>([]);

  useEffect(() => {
    getSyllabusTopics().then((r) => setTopics(r.topics)).catch(() => setTopics([]));
  }, []);

  const loadProblem = async () => {
    setLoading(true);
    setFeedback("");
    try {
      const r = await generatePracticeProblem(topic || undefined);
      setProblem(r.problem);
      setAnswer("");
      setCurrentTopic(r.topic !== "general" ? r.topic : "");
    } finally {
      setLoading(false);
    }
  };

  const handleCheck = async () => {
    if (!problem || !answer.trim()) return;
    setLoading(true);
    try {
      const r = await checkPracticeAnswer(problem, answer.trim(), currentTopic || topic || undefined);
      setFeedback(r.feedback);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProblem();
  }, []);

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">Practice mode</h1>
      {topics.length > 0 && (
        <div className="mb-4">
          <label className="block text-sm text-slate-400 mb-2">Topic (optional)</label>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="input-3d px-4 py-2 rounded-xl text-slate-200"
          >
            <option value="">Any topic</option>
            {topics.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      )}
      <div className="card-3d p-6 rounded-xl space-y-4">
        <p className="text-slate-400 font-medium">Problem:</p>
        <p className="text-xl text-white">{problem || "Loading..."}</p>
        <div>
          <label className="block text-sm text-slate-400 mb-2">Your answer</label>
          <input
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            className="input-3d w-full px-4 py-3 rounded-xl text-white"
            placeholder="Type your answer..."
          />
        </div>
        <div className="flex gap-2">
          <button onClick={handleCheck} disabled={loading || !answer.trim()} className="btn-3d px-6 py-3 rounded-xl text-white font-medium disabled:opacity-50">
            Check answer
          </button>
          <button onClick={loadProblem} disabled={loading} className="btn-secondary-3d px-6 py-3 rounded-xl text-slate-200 font-medium disabled:opacity-50">
            New problem
          </button>
        </div>
        {feedback && (
          <div className="bubble-assistant-3d rounded-xl p-4 text-slate-200">
            <MarkdownContent content={feedback} />
          </div>
        )}
      </div>
    </div>
  );
}

function FlashcardsScreen() {
  const [cards, setCards] = useState<Array<{ id: number; question: string; answer: string; topic: string | null }>>([]);
  const [flipped, setFlipped] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newQ, setNewQ] = useState("");
  const [newA, setNewA] = useState("");

  const load = () => {
    getFlashcards().then(setCards).catch(() => setCards([])).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async () => {
    if (!newQ.trim() || !newA.trim()) return;
    try {
      await createFlashcard(newQ.trim(), newA.trim());
      setNewQ("");
      setNewA("");
      setShowCreate(false);
      load();
    } catch {
      alert("Failed to create");
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-white">Flashcards</h1>
        <button onClick={() => setShowCreate(!showCreate)} className="btn-3d px-4 py-2 rounded-xl text-white text-sm font-medium">
          {showCreate ? "Cancel" : "+ Add card"}
        </button>
      </div>
      {showCreate && (
        <div className="card-3d p-6 rounded-xl mb-6 space-y-4">
          <input
            type="text"
            value={newQ}
            onChange={(e) => setNewQ(e.target.value)}
            placeholder="Question"
            className="input-3d w-full px-4 py-3 rounded-xl text-white"
          />
          <input
            type="text"
            value={newA}
            onChange={(e) => setNewA(e.target.value)}
            placeholder="Answer"
            className="input-3d w-full px-4 py-3 rounded-xl text-white"
          />
          <button onClick={handleCreate} className="btn-3d px-6 py-2 rounded-xl text-white font-medium">
            Create
          </button>
        </div>
      )}
      {loading ? (
        <p className="text-slate-500">Loading...</p>
      ) : cards.length === 0 ? (
        <p className="text-slate-500">No flashcards yet. Add one from a chat answer (copy Q&A) or create manually.</p>
      ) : (
        <div className="space-y-4">
          {cards.map((c) => (
            <div
              key={c.id}
              className="card-3d rounded-xl p-6 cursor-pointer min-h-[120px] flex items-center justify-center relative"
              onClick={() => setFlipped(flipped === c.id ? null : c.id)}
            >
              <p className="text-white text-center">
                {flipped === c.id ? c.answer : c.question}
              </p>
              {flipped === c.id && (
                <button
                  onClick={(e) => { e.stopPropagation(); reviewFlashcard(c.id).then(load); }}
                  className="absolute top-2 right-2 text-xs text-[#00d4aa] hover:underline"
                >
                  ✓ Reviewed
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ParentScreen() {
  const [students, setStudents] = useState<Array<{ name: string; email: string; problems_solved: number; current_streak: number }>>([]);
  const [classrooms, setClassrooms] = useState<Array<{ name: string; join_code: string }>>([]);
  const [linkEmail, setLinkEmail] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [newClassroomName, setNewClassroomName] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getLinkedStudents().then(setStudents).catch(() => setStudents([]));
    listClassrooms().then(setClassrooms).catch(() => setClassrooms([]));
  }, []);

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">Parent / Teacher dashboard</h1>
      <div className="space-y-6">
        <div className="card-3d p-6 rounded-xl">
          <h2 className="text-lg font-semibold text-white mb-4">Link a student</h2>
          <div className="flex gap-2">
            <input
              type="email"
              value={linkEmail}
              onChange={(e) => setLinkEmail(e.target.value)}
              placeholder="Student email"
              className="input-3d flex-1 px-4 py-3 rounded-xl text-white"
            />
            <button
              onClick={async () => {
                try {
                  await linkStudent(linkEmail);
                  setMsg("Linked!");
                  setLinkEmail("");
                  getLinkedStudents().then(setStudents);
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : "Failed");
                }
              }}
              className="btn-3d px-4 py-3 rounded-xl text-white font-medium"
            >
              Link
            </button>
          </div>
          {msg && <p className="text-sm text-slate-400 mt-2">{msg}</p>}
        </div>
        <div className="card-3d p-6 rounded-xl">
          <h2 className="text-lg font-semibold text-white mb-4">Linked students</h2>
          {students.length === 0 ? (
            <p className="text-slate-500">No students linked yet</p>
          ) : (
            <ul className="space-y-2">
              {students.map((s) => (
                <li key={s.email} className="flex justify-between text-slate-200">
                  <span>{s.name} ({s.email})</span>
                  <span className="text-[#00d4aa]">{s.problems_solved} solved • 🔥 {s.current_streak}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card-3d p-6 rounded-xl">
          <h2 className="text-lg font-semibold text-white mb-4">Create classroom</h2>
          <div className="flex gap-2 mb-4">
            <input
              type="text"
              value={newClassroomName}
              onChange={(e) => setNewClassroomName(e.target.value)}
              placeholder="Class name"
              className="input-3d flex-1 px-4 py-3 rounded-xl text-white"
            />
            <button
              onClick={async () => {
                try {
                  const r = await createClassroom(newClassroomName);
                  setClassrooms((prev) => [...prev, { name: r.name, join_code: r.join_code }]);
                  setNewClassroomName("");
                } catch {
                  alert("Failed");
                }
              }}
              className="btn-3d px-4 py-3 rounded-xl text-white font-medium"
            >
              Create
            </button>
          </div>
          <p className="text-sm text-slate-400 mb-2">Or join with code:</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="JOIN CODE"
              className="input-3d flex-1 px-4 py-3 rounded-xl text-white"
            />
            <button
              onClick={async () => {
                try {
                  await joinClassroom(joinCode);
                  setMsg("Joined!");
                  setJoinCode("");
                  listClassrooms().then(setClassrooms);
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : "Failed");
                }
              }}
              className="btn-3d px-4 py-3 rounded-xl text-white font-medium"
            >
              Join
            </button>
          </div>
          {classrooms.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-slate-400">
              {classrooms.map((c) => (
                <li key={c.join_code}>{c.name} — Code: {c.join_code}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
