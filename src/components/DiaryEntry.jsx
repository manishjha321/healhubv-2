import { useState } from "react";
import { auth } from "../firebase";
import { authFetch } from "../utils/authFetch";

export default function DiaryEntry({ onEntrySaved }) {
  const [title, setTitle]       = useState("");
  const [text, setText]         = useState("");
  const [insight, setInsight]   = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [limitReached, setLimitReached] = useState(false);
  const [saved, setSaved]       = useState(false);

  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

  const handleSave = async () => {
    if (!text.trim() || loading) return;

    if (!auth.currentUser) {
      setError("Please log in to save your diary entry.");
      return;
    }

    setLoading(true);
    setError("");
    setInsight(null);
    setSaved(false);

    try {
      const res  = await authFetch('/api/diary/analyze', {
        method: 'POST',
        body  : JSON.stringify({ text, title }),
      });
      const data = await res.json();

      if (res.status === 429) {
        setLimitReached(true);
        setError(data.error || "Monthly limit reached.");
        return;
      }

      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }

      setInsight(data);
      setSaved(true);
      if (onEntrySaved) onEntrySaved(data);

    } catch {
      setError("Network error. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const handleNewEntry = () => {
    setTitle("");
    setText("");
    setInsight(null);
    setError("");
    setSaved(false);
    setLimitReached(false);
  };

  const MOOD_COLORS = {
    happy: "#4caf50", grateful: "#66bb6a", hopeful: "#26a69a", calm: "#42a5f5",
    neutral: "#78909c", tired: "#8d6e63", sad: "#5c6bc0", anxious: "#ef5350",
    overwhelmed: "#e53935", angry: "#d32f2f", crisis: "#1976d2",
  };

  return (
    <div className="card diary-entry-card">
      <h3>📓 Diary Entry</h3>
      <p style={{ color: "var(--text-secondary-color)", fontSize: "0.9rem", marginBottom: "20px" }}>
        Take your time. Write what's on your mind — Saksham is listening. 💙
      </p>

      {!saved ? (
        <>
          {/* Title */}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Give your entry a title (optional)..."
            style={{
              width       : "100%", padding: "10px 16px",
              borderRadius: "10px", border: "1.5px solid var(--border-color)",
              background  : "var(--input-bg)", color: "var(--text-color)",
              fontSize    : "0.95rem", marginBottom: "12px", boxSizing: "border-box",
            }}
          />

          {/* Text Area */}
          <div style={{ position: "relative" }}>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Today I felt... What happened was... I've been thinking about..."
              rows={8}
              style={{
                width       : "100%", padding: "14px 16px",
                borderRadius: "12px", border: "1.5px solid var(--border-color)",
                background  : "var(--input-bg)", color: "var(--text-color)",
                fontSize    : "0.95rem", resize: "vertical",
                boxSizing   : "border-box", lineHeight: "1.7",
              }}
            />
            <span style={{
              position: "absolute", bottom: "10px", right: "12px",
              fontSize: "0.75rem", color: "var(--text-muted)",
            }}>
              {wordCount} words
            </span>
          </div>

          {/* Save Button */}
          <button
            onClick={handleSave}
            disabled={!text.trim() || loading || limitReached}
            style={{
              marginTop  : "12px", padding: "12px 24px",
              borderRadius: "10px",
              background : loading ? "var(--border-color)" : "var(--primary-color)",
              color      : "#fff", border: "none",
              cursor     : loading || !text.trim() ? "not-allowed" : "pointer",
              fontSize   : "0.95rem", fontWeight: "600", width: "100%",
            }}
          >
            {loading ? "Saksham is reading... 💭" : "Save & Get Insight"}
          </button>

          {/* Error */}
          {error && (
            <div style={{
              marginTop: "12px", padding: "12px 16px", borderRadius: "10px",
              background: limitReached ? "#fff3e0" : "#fef2f2",
              color: limitReached ? "#e65100" : "#c62828", fontSize: "0.9rem",
            }}>
              {error}
              {limitReached && (
                <a href="/pricing" style={{
                  display: "block", marginTop: "8px",
                  color: "var(--primary-color)", fontWeight: "600",
                }}>
                  Upgrade to Plus for unlimited diary insights →
                </a>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Saved State — Show Insight */}
          <div style={{
            background  : insight?.isCrisis ? "#e3f2fd" : "var(--card-bg-secondary, #f8f9fa)",
            borderRadius: "14px",
            padding     : "20px",
            borderLeft  : `4px solid ${MOOD_COLORS[insight?.mood] || "#78909c"}`,
            marginBottom: "16px",
            animation   : "fadeIn 0.4s ease",
          }}>
            {/* Entry Title */}
            {title && (
              <h4 style={{ margin: "0 0 8px 0", color: "var(--text-color)" }}>
                📝 {title}
              </h4>
            )}

            {/* Mood Badge */}
            {insight?.mood && (
              <span style={{
                display     : "inline-block", padding: "4px 14px",
                borderRadius: "20px", marginBottom: "12px",
                background  : MOOD_COLORS[insight.mood] || "#78909c",
                color       : "#fff", fontSize: "0.8rem", fontWeight: "600",
              }}>
                {insight.mood}
              </span>
            )}

            {/* AI Insight */}
            <p style={{
              margin: 0, fontSize: "0.97rem",
              color: "var(--text-color)", lineHeight: "1.8",
            }}>
              {insight?.insight}
            </p>

            {/* Crisis Actions */}
            {insight?.isCrisis && (
              <div style={{ marginTop: "16px" }}>
                <p style={{ fontSize: "0.9rem", color: "#1565c0", marginBottom: "10px" }}>
                  💙 If you're in immediate distress, please reach out:
                </p>
                <a href="tel:9152987821" style={{
                  display: "inline-block", padding: "10px 20px",
                  background: "#1976d2", color: "#fff",
                  borderRadius: "8px", textDecoration: "none",
                  fontSize: "0.9rem", fontWeight: "600", marginRight: "10px",
                }}>
                  📞 iCall — 9152987821
                </a>
                <a href="/community" style={{
                  display: "inline-block", padding: "10px 20px",
                  background: "#e3f2fd", color: "#1976d2",
                  borderRadius: "8px", textDecoration: "none",
                  fontSize: "0.9rem", fontWeight: "600",
                }}>
                  💬 HealHub Community
                </a>
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={handleNewEntry}
              style={{
                flex: 1, padding: "10px",
                borderRadius: "10px", border: "1.5px solid var(--border-color)",
                background: "transparent", color: "var(--text-color)",
                cursor: "pointer", fontSize: "0.9rem", fontWeight: "600",
              }}
            >
              ✏️ Write Another Entry
            </button>
            <a
              href="/insight"
              style={{
                flex: 1, padding: "10px",
                borderRadius: "10px", background: "var(--primary-color)",
                color: "#fff", textDecoration: "none",
                fontSize: "0.9rem", fontWeight: "600",
                textAlign: "center", display: "flex",
                alignItems: "center", justifyContent: "center",
              }}
            >
              📊 View Your Report
            </a>
          </div>
        </>
      )}
    </div>
  );
}