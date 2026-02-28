const API_BASE = "/api";

export interface User {
  id: number;
  email: string;
  name: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export function getToken(): string | null {
  return localStorage.getItem("maths_teacher_token");
}

export function setToken(token: string): void {
  localStorage.setItem("maths_teacher_token", token);
}

export function clearToken(): void {
  localStorage.removeItem("maths_teacher_token");
}

export async function signup(email: string, password: string, name?: string): Promise<TokenResponse> {
  const res = await fetch(`${API_BASE}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name: name || null }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Signup failed");
  return data;
}

export async function login(email: string, password: string): Promise<TokenResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Login failed");
  return data;
}

export async function fetchMe(): Promise<User | null> {
  const token = getToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function uploadSyllabus(file: File): Promise<{ id: number; filename: string; message: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/syllabus/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Upload failed");
  return data;
}

export interface ChatOptions {
  topic?: string;
  difficulty?: "easy" | "medium" | "hard";
  explainStyle?: "default" | "eli5" | "exam";
}

export async function sendChat(
  content: string,
  sessionId: number | null,
  options?: ChatOptions
): Promise<{ message: { id: number; role: string; content: string }; session_id: number }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const body: Record<string, unknown> = { content, session_id: sessionId };
  if (options?.topic) body.topic = options.topic;
  if (options?.difficulty) body.difficulty = options.difficulty;
  if (options?.explainStyle) body.explain_style = options.explainStyle;

  // apply a timeout so the UI doesn't hang forever when the backend is down
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000); // 3 min for Ollama cold start + slow models
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out. Is the backend running?");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  let data: { detail?: string | unknown[]; message?: { id: number; role: string; content: string }; session_id?: number };
  try {
    data = await res.json();
  } catch {
    throw new Error(res.ok ? "Invalid response" : `Server error (${res.status}). Is the backend running on port 8000?`);
  }
  if (!res.ok) {
    const detail = data?.detail;
    const msg =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail) && detail[0] && typeof detail[0] === "object" && "msg" in (detail[0] as object)
          ? String((detail[0] as { msg?: string }).msg || "Chat failed")
          : "Chat failed";
    throw new Error(msg);
  }
  return data as { message: { id: number; role: string; content: string }; session_id: number };
}

export async function sendChatStream(
  content: string,
  sessionId: number | null,
  onChunk: (chunk: string) => void,
  options?: ChatOptions
): Promise<number> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const body: Record<string, unknown> = { content, session_id: sessionId };
  if (options?.topic) body.topic = options.topic;
  if (options?.difficulty) body.difficulty = options.difficulty;
  if (options?.explainStyle) body.explain_style = options.explainStyle;
  // streaming also gets a timeout guard
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000); // 2 minutes for streams (slower models)
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timeout);
    if (err.name === "AbortError") {
      throw new Error("Streaming request timed out. Is the backend available?");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  if (!res.ok) {
    let data: { detail?: string | unknown[] } = {};
    try {
      data = await res.json();
    } catch {
      /* non-JSON response */
    }
    const detail = data?.detail;
    const msg = typeof detail === "string" ? detail : Array.isArray(detail) && detail[0] && typeof detail[0] === "object" && "msg" in detail[0]
      ? String((detail[0] as { msg?: string }).msg || "Chat failed")
      : "Chat failed";
    throw new Error(msg || `Server error (${res.status}). Is the backend running?`);
  }
  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");
  const decoder = new TextDecoder();
  let sessionIdOut: number = sessionId ?? 0;
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.chunk) onChunk(data.chunk);
            if (data.done && data.session_id != null) sessionIdOut = data.session_id;
          } catch {
            // ignore parse errors
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  return sessionIdOut;
}

export async function getProgress(): Promise<{ problems_solved: number; current_streak: number; last_active_date: string | null }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/progress`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to fetch progress");
  return res.json();
}

export async function getTopicMastery(): Promise<{ topics: Array<{ topic: string; problems_solved: number; last_practiced: string | null }> }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/progress/topics`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to fetch topic mastery");
  return res.json();
}

export async function getSyllabusTopics(): Promise<{ topics: string[] }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/syllabus/topics`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to fetch topics");
  return res.json();
}

export async function exportSessionPdf(sessionId: number): Promise<Blob> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/export/session/${sessionId}/pdf`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
}

export async function getFlashcards(topic?: string, dueOnly?: boolean): Promise<Array<{ id: number; question: string; answer: string; topic: string | null }>> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const params = new URLSearchParams();
  if (topic) params.set("topic", topic);
  if (dueOnly) params.set("due_only", "true");
  const res = await fetch(`${API_BASE}/flashcards?${params}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to fetch flashcards");
  return res.json();
}

export async function createFlashcard(question: string, answer: string, topic?: string): Promise<{ id: number }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/flashcards`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ question, answer, topic: topic || null }),
  });
  if (!res.ok) throw new Error("Failed to create flashcard");
  return res.json();
}

export async function reviewFlashcard(id: number): Promise<void> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/flashcards/${id}/review`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to review");
}

export async function deleteFlashcard(id: number): Promise<void> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/flashcards/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to delete");
}

export async function generatePracticeProblem(topic?: string): Promise<{ problem: string; topic: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const params = topic ? `?topic=${encodeURIComponent(topic)}` : "";
  const res = await fetch(`${API_BASE}/practice/generate${params}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to generate");
  return res.json();
}

export async function checkPracticeAnswer(problem: string, userAnswer: string, topic?: string): Promise<{ feedback: string; problem: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000); // 60s for model
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/practice/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ problem, user_answer: userAnswer, topic: topic || undefined }),
      signal: controller.signal,
    });
  } catch (err: unknown) {
    clearTimeout(timeout);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Request timed out. Is the backend running? Try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  if (!res.ok) throw new Error("Failed to check");
  return res.json();
}

export async function getLinkedStudents(): Promise<Array<{ id: number; name: string; email: string; problems_solved: number; current_streak: number }>> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/parent/students`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to fetch students");
  return res.json();
}

export async function linkStudent(email: string): Promise<{ message: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/parent/link-student?student_email=${encodeURIComponent(email)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Link failed");
  return data;
}

export async function listClassrooms(): Promise<Array<{ id: number; name: string; join_code: string }>> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/parent/classrooms`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("Failed to fetch classrooms");
  return res.json();
}

export async function createClassroom(name: string): Promise<{ id: number; name: string; join_code: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/parent/classrooms?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to create classroom");
  return res.json();
}

export async function joinClassroom(joinCode: string): Promise<{ message: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/parent/classrooms/join?join_code=${encodeURIComponent(joinCode)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Join failed");
  return data;
}

export interface SessionSummary {
  id: number;
  created_at: string;
  updated_at: string | null;
  message_count: number;
  preview: string | null;
}

export interface SessionWithMessages {
  id: number;
  created_at: string;
  updated_at: string | null;
  messages: { id: number; role: string; content: string }[];
}

export async function listSessions(): Promise<SessionSummary[]> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/chat/sessions`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to fetch sessions");
  return data;
}

export async function getSession(id: number): Promise<SessionWithMessages> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const res = await fetch(`${API_BASE}/chat/sessions/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to fetch session");
  return data;
}
