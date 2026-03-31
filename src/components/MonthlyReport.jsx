import { useState, useEffect } from "react";
import { auth } from "../firebase";
import { authFetch, getUserClaims } from "../utils/authFetch";

// Simple progress bar component
const Bar = ({ label, value, max = 10, color = "#5c6bc0" }) => (
  <div style={{ marginBottom: "14px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
      <span style={{ fontSize: "0.88rem", color: "var(--text-secondary-color)" }}>{label}</span>
      <span style={{ fontSize: "0.88rem", fontWeight: "700", color }}>
        {value}/{max}
      </span>
    </div>
    <div style={{ background: "var(--border-color)", borderRadius: "8px", height: "8px" }}>
      <div style={{
        width: `${Math.min(100, (value / max) * 100)}%`,
        background: color, borderRadius: "8px", height: "8px",
        transition: "width 0.8s ease",
      }} />
    </div>
  </div>
);

// Sentiment donut-ish display
const SentimentBar = ({ positive = 0, negative = 0, neutral = 0 }) => (
  <div>
    <div style={{ display: "flex", height: "14px", borderRadius: "8px", overflow: "hidden", marginBottom: "10px" }}>
      <div style={{ width: `${positive}%`, background: "#4caf50" }} title={`Positive ${positive}%`} />
      <div style={{ width: `${neutral}%`, background: "#78909c" }} title={`Neutral ${neutral}%`} />
      <div style={{ width: `${negative}%`, background: "#ef5350" }} title={`Negative ${negative}%`} />
    </div>
    <div style={{ display: "flex", gap: "16px", fontSize: "0.82rem" }}>
      <span>🟢 Positive {positive}%</span>
      <span>⚪ Neutral {neutral}%</span>
      <span>🔴 Negative {negative}%</span>
    </div>
  </div>
);

export default function MonthlyReport() {
  const [report, setReport]     = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [limitReached, setLimitReached] = useState(false);
  const [cached, setCached]     = useState(false);
  const [isPaid, setIsPaid]     = useState(false);
  const [month, setMonth]       = useState(new Date().toISOString().slice(0, 7));

  // Build month options — last 6 months
  const monthOptions = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    return d.toISOString().slice(0, 7);
  });

  useEffect(() => {
    getUserClaims().then(c => setIsPaid(c.paid));
  }, []);

  const generateReport = async () => {
    if (!auth.currentUser) { setError("Please log in."); return; }
    setLoading(true);
    setError("");
    setReport(null);

    try {
      const res  = await authFetch('/api/report/generate', {
        method: 'POST',
        body  : JSON.stringify({ month }),
      });
      const data = await res.json();

      if (res.status === 429) {
        setLimitReached(true);
        setError(data.error || "Report limit reached.");
        return;
      }
      if (!res.ok) {
        setError(data.error || "Failed to generate report.");
        return;
      }

      setReport(data.report);
      setCached(data.cached || false);

    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const wellnessColor = (score) => {
    if (score >= 8) return "#4caf50";
    if (score >= 5) return "#ff9800";
    return "#ef5350";
  };

  return (
    <div className="card monthly-report-card">
      <h3>📊 Monthly Wellness Report</h3>
      <p style={{ color: "var(--text-secondary-color)", fontSize: "0.9rem", marginBottom: "20px" }}>
        A deep, personal look at your emotional patterns and growth this month.
        {!isPaid && " Free users get 1 lifetime report."}
      </p>

      {/* Month Selector + Generate */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "20px", flexWrap: "wrap" }}>
        {isPaid && (
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            style={{
              padding: "10px 14px", borderRadius: "10px",
              border: "1.5px solid var(--border-color)",
              background: "var(--input-bg)", color: "var(--text-color)",
              fontSize: "0.9rem",
            }}
          >
            {monthOptions.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        )}
        <button
          onClick={generateReport}
          disabled={loading || limitReached}
          style={{
            flex: 1, padding: "11px 24px", borderRadius: "10px",
            background: loading ? "var(--border-color)" : "var(--primary-color)",
            color: "#fff", border: "none",
            cursor: loading || limitReached ? "not-allowed" : "pointer",
            fontSize: "0.95rem", fontWeight: "600",
          }}
        >
          {loading ? "✨ Generating your report..." : report ? "🔄 Regenerate Report" : "✨ Generate My Report"}
        </button>
      </div>

      {/* Cached notice */}
      {cached && report && (
        <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "16px" }}>
          ⚡ Showing your saved report for {month}
        </p>
      )}

      {/* Error */}
      {error && (
        <div style={{
          padding: "14px 16px", borderRadius: "10px",
          background: limitReached ? "#fff3e0" : "#fef2f2",
          color: limitReached ? "#e65100" : "#c62828",
          fontSize: "0.9rem", marginBottom: "16px",
        }}>
          {error}
          {limitReached && (
            <a href="/pricing" style={{
              display: "block", marginTop: "8px",
              color: "var(--primary-color)", fontWeight: "600",
            }}>
              Upgrade to Plus for monthly reports →
            </a>
          )}
        </div>
      )}

      {/* Report Display */}
      {report && (
        <div style={{ animation: "fadeIn 0.5s ease" }}>

          {/* Crisis Message */}
          {report.crisis_message && (
            <div style={{
              padding: "16px", borderRadius: "12px",
              background: "#e3f2fd", borderLeft: "4px solid #1976d2",
              marginBottom: "20px",
            }}>
              <p style={{ margin: 0, color: "#1565c0", fontSize: "0.95rem" }}>
                {report.crisis_message}
              </p>
              <a href="tel:9152987821" style={{
                display: "inline-block", marginTop: "10px",
                padding: "8px 16px", background: "#1976d2",
                color: "#fff", borderRadius: "8px",
                textDecoration: "none", fontSize: "0.9rem", fontWeight: "600",
              }}>
                📞 iCall — 9152987821
              </a>
            </div>
          )}

          {/* Wellness Score */}
          <div style={{
            textAlign: "center", padding: "24px",
            background: "var(--card-bg-secondary, #f8f9fa)",
            borderRadius: "16px", marginBottom: "20px",
          }}>
            <div style={{
              fontSize: "4rem", fontWeight: "800",
              color: wellnessColor(report.wellness_score),
              lineHeight: 1,
            }}>
              {report.wellness_score}/10
            </div>
            <p style={{ margin: "8px 0 0", color: "var(--text-secondary-color)", fontSize: "0.9rem" }}>
              Monthly Wellness Score
            </p>
          </div>

          {/* Metrics */}
          <div style={{
            background: "var(--card-bg-secondary, #f8f9fa)",
            borderRadius: "14px", padding: "20px", marginBottom: "20px",
          }}>
            <h4 style={{ margin: "0 0 16px 0", color: "var(--text-color)" }}>📈 Your Metrics</h4>
            <Bar label="Stress Level" value={report.metrics?.stress}       color="#ef5350" />
            <Bar label="Hopefulness"  value={report.metrics?.hope}         color="#4caf50" />
            <Bar label="Emotional Stability" value={report.metrics?.emotional_stability} color="#5c6bc0" />
            <Bar label="Self-Awareness" value={report.metrics?.self_awareness} color="#ff9800" />
          </div>

          {/* Sentiment */}
          <div style={{
            background: "var(--card-bg-secondary, #f8f9fa)",
            borderRadius: "14px", padding: "20px", marginBottom: "20px",
          }}>
            <h4 style={{ margin: "0 0 14px 0", color: "var(--text-color)" }}>🎭 Emotional Breakdown</h4>
            <SentimentBar
              positive={report.sentiment_overview?.positive || 0}
              negative={report.sentiment_overview?.negative || 0}
              neutral={report.sentiment_overview?.neutral  || 0}
            />
          </div>

          {/* Mood Trend */}
          {report.mood_trend && (
            <div style={{
              background: "var(--card-bg-secondary, #f8f9fa)",
              borderRadius: "14px", padding: "20px", marginBottom: "20px",
            }}>
              <h4 style={{ margin: "0 0 10px 0" }}>📉 Mood Trend</h4>
              <p style={{ margin: 0, lineHeight: "1.7", color: "var(--text-color)" }}>
                {report.mood_trend}
              </p>
            </div>
          )}

          {/* Emotional Overview */}
          <div style={{
            background: "linear-gradient(135deg, #e8f4fd, #f3e5f5)",
            borderRadius: "14px", padding: "20px", marginBottom: "20px",
            borderLeft: "4px solid #7b1fa2",
          }}>
            <h4 style={{ margin: "0 0 12px 0", color: "#7b1fa2" }}>💜 A Message From Saksham</h4>
            <p style={{ margin: 0, lineHeight: "1.8", color: "#4a148c", fontSize: "0.97rem" }}>
              {report.emotional_overview}
            </p>
          </div>

          {/* Patterns / Suggestions / Strengths */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px", marginBottom: "20px" }}>
            
            {/* Patterns */}
            <div style={{ background: "#fff3e0", borderRadius: "14px", padding: "18px" }}>
              <h4 style={{ margin: "0 0 12px 0", color: "#e65100" }}>🔍 Patterns Noticed</h4>
              <ul style={{ margin: 0, paddingLeft: "18px" }}>
                {(report.patterns_affecting_you || []).map((p, i) => (
                  <li key={i} style={{ marginBottom: "8px", fontSize: "0.9rem", lineHeight: "1.6" }}>{p}</li>
                ))}
              </ul>
            </div>

            {/* Suggestions */}
            <div style={{ background: "#e8f5e9", borderRadius: "14px", padding: "18px" }}>
              <h4 style={{ margin: "0 0 12px 0", color: "#2e7d32" }}>💡 What Could Help</h4>
              <ul style={{ margin: 0, paddingLeft: "18px" }}>
                {(report.what_could_have_helped || []).map((s, i) => (
                  <li key={i} style={{ marginBottom: "8px", fontSize: "0.9rem", lineHeight: "1.6" }}>{s}</li>
                ))}
              </ul>
            </div>

            {/* Strengths */}
            <div style={{ background: "#e3f2fd", borderRadius: "14px", padding: "18px" }}>
              <h4 style={{ margin: "0 0 12px 0", color: "#1565c0" }}>💪 Strengths You Showed</h4>
              <ul style={{ margin: 0, paddingLeft: "18px" }}>
                {(report.strengths_you_showed || []).map((s, i) => (
                  <li key={i} style={{ marginBottom: "8px", fontSize: "0.9rem", lineHeight: "1.6" }}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* HealHub Suggestions */}
          {report.healhub_suggestions?.length > 0 && (
            <div style={{
              background: "var(--card-bg-secondary, #f8f9fa)",
              borderRadius: "14px", padding: "20px", marginBottom: "20px",
            }}>
              <h4 style={{ margin: "0 0 12px 0" }}>✨ HealHub Features That May Help You</h4>
              {report.healhub_suggestions.map((s, i) => (
                <div key={i} style={{
                  padding: "10px 14px", borderRadius: "8px",
                  background: "var(--primary-light, #e8eaf6)",
                  marginBottom: "8px", fontSize: "0.9rem",
                  color: "var(--primary-color)",
                }}>
                  💙 {s}
                </div>
              ))}
            </div>
          )}

          {/* Gentle Encouragement */}
          <div style={{
            background: "linear-gradient(135deg, #fce4ec, #f3e5f5)",
            borderRadius: "14px", padding: "20px",
            borderLeft: "4px solid #c2185b",
          }}>
            <h4 style={{ margin: "0 0 10px 0", color: "#880e4f" }}>💌 A Gentle Note For You</h4>
            <p style={{ margin: 0, lineHeight: "1.8", color: "#4a0726", fontSize: "0.97rem", fontStyle: "italic" }}>
              "{report.gentle_encouragement}"
            </p>
          </div>
        </div>
      )}

      {/* Free tier nudge (before generating) */}
      {!report && !loading && !isPaid && (
        <div style={{
          textAlign: "center", padding: "20px",
          borderRadius: "14px", background: "var(--card-bg-secondary, #f8f9fa)",
          color: "var(--text-secondary-color)", fontSize: "0.9rem",
        }}>
          <p>🌱 Free users get <strong>1 lifetime report</strong>.</p>
          <p>Upgrade to <strong>Plus (₹99/month)</strong> for monthly deep-dive reports.</p>
          <a href="/pricing" style={{
            display: "inline-block", padding: "10px 24px",
            background: "var(--primary-color)", color: "#fff",
            borderRadius: "10px", textDecoration: "none",
            fontSize: "0.9rem", fontWeight: "600",
          }}>
            See Pricing →
          </a>
        </div>
      )}
    </div>
  );
}