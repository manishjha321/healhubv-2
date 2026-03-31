/**
 * MoodTrendChart.jsx
 *
 * Displays a LineChart of the user's mood over the last 30 days.
 * Data comes from /api/report/mood-trend which aggregates quickNotes
 * and diaryEntry moods into a daily numeric score (0-10).
 *
 * Score mapping (defined in server.js MOOD_SCORES):
 *  excited/happy/grateful = 9-10 (most positive)
 *  calm/hopeful = 7-8
 *  neutral/tired = 4-5
 *  sad/lonely = 3
 *  anxious/overwhelmed = 2
 *  angry = 1, crisis = 0
 *
 * Used in: Insight.jsx (inside report section)
 */

import { useState, useEffect }   from 'react';
import { authFetch }             from '../utils/authFetch';
import { auth }                  from '../firebase';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Area, AreaChart,
} from 'recharts';

// Colour band for mood score zones
const getMoodColor = (score) => {
  if (score >= 7) return '#4caf50';   // green — positive
  if (score >= 4) return '#ff9800';   // amber — neutral
  return '#ef5350';                   // red — low
};

// Custom tooltip showing date + score + dominant mood
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{
      background: '#fff', border: '1px solid #e0e0e0',
      borderRadius: '10px', padding: '10px 14px',
      fontSize: '0.83rem', boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
    }}>
      <div style={{ fontWeight: 700, marginBottom: '4px' }}>{label}</div>
      <div style={{ color: getMoodColor(d.moodScore) }}>
        Score: <strong>{d.moodScore}/10</strong>
      </div>
      {d.dominantMood && (
        <div style={{ color: '#666', marginTop: '2px' }}>
          Mood: {d.dominantMood}
        </div>
      )}
      <div style={{ color: '#aaa', fontSize: '0.75rem', marginTop: '2px' }}>
        {d.entryCount} {d.entryCount === 1 ? 'entry' : 'entries'}
      </div>
    </div>
  );
};

export default function MoodTrendChart({ days = 30 }) {
  const [trendData, setTrendData] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [activeDays, setActiveDays] = useState(days);

  const loadTrend = async (d) => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError('');
    try {
      const res  = await authFetch(`/api/report/mood-trend?days=${d}`);
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Failed to load mood data.'); return; }
      setTrendData(data.trendData || []);
    } catch {
      setError('Network error loading mood trend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTrend(activeDays); }, [activeDays]);

  // Average mood score for the period
  const avgScore = trendData.length
    ? Math.round(trendData.reduce((s, d) => s + d.moodScore, 0) / trendData.length * 10) / 10
    : null;

  // Trend direction (compare first half vs second half)
  let trendLabel = null;
  if (trendData.length >= 4) {
    const half = Math.floor(trendData.length / 2);
    const firstHalfAvg  = trendData.slice(0, half).reduce((s, d) => s + d.moodScore, 0) / half;
    const secondHalfAvg = trendData.slice(half).reduce((s, d) => s + d.moodScore, 0) / (trendData.length - half);
    const diff = secondHalfAvg - firstHalfAvg;
    if      (diff >  0.5) trendLabel = { text: '↗ Improving',   color: '#4caf50' };
    else if (diff < -0.5) trendLabel = { text: '↘ Declining',   color: '#ef5350' };
    else                  trendLabel = { text: '→ Stable',       color: '#ff9800' };
  }

  if (loading) return (
    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
      Loading mood trend...
    </div>
  );

  if (error) return (
    <div style={{ padding: '16px', color: '#c62828', fontSize: '0.9rem' }}>{error}</div>
  );

  if (trendData.length === 0) return (
    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
      No mood data yet for this period. Write some diary entries or quick notes to see your trend! 📝
    </div>
  );

  return (
    <div>
      {/* Header row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {avgScore !== null && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: getMoodColor(avgScore), lineHeight: 1 }}>
                {avgScore}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>avg/10</div>
            </div>
          )}
          {trendLabel && (
            <div style={{
              padding: '4px 12px', borderRadius: '20px',
              background: `${trendLabel.color}18`,
              color: trendLabel.color, fontSize: '0.82rem', fontWeight: 700,
            }}>
              {trendLabel.text}
            </div>
          )}
        </div>

        {/* Day range picker */}
        <div style={{ display: 'flex', gap: '6px' }}>
          {[7, 14, 30].map(d => (
            <button
              key={d}
              onClick={() => setActiveDays(d)}
              style={{
                padding: '5px 14px', borderRadius: '8px',
                border: activeDays === d ? '2px solid var(--primary-color, #5c6bc0)' : '1.5px solid var(--border-color)',
                background: activeDays === d ? 'var(--primary-light, #e8eaf6)' : 'transparent',
                color: activeDays === d ? 'var(--primary-color, #5c6bc0)' : 'var(--text-secondary-color)',
                cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600,
              }}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div style={{ width: '100%', height: 220 }}>
        <ResponsiveContainer>
          <AreaChart data={trendData} margin={{ top: 5, right: 10, bottom: 5, left: -20 }}>
            <defs>
              <linearGradient id="moodGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#5c6bc0" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#5c6bc0" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color, #e0e0e0)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: 'var(--text-muted, #9e9e9e)' }}
              tickLine={false}
              axisLine={false}
              interval={activeDays === 7 ? 0 : activeDays === 14 ? 1 : 4}
            />
            <YAxis
              domain={[0, 10]}
              tick={{ fontSize: 11, fill: 'var(--text-muted, #9e9e9e)' }}
              tickLine={false}
              axisLine={false}
              ticks={[0, 2, 4, 6, 8, 10]}
            />
            <Tooltip content={<CustomTooltip />} />
            {/* Reference lines for mood zones */}
            <ReferenceLine y={7} stroke="#4caf5030" strokeDasharray="4 2" />
            <ReferenceLine y={4} stroke="#ff980030" strokeDasharray="4 2" />
            <Area
              type="monotone"
              dataKey="moodScore"
              stroke="#5c6bc0"
              strokeWidth={2.5}
              fill="url(#moodGradient)"
              dot={{ r: 4, fill: '#5c6bc0', strokeWidth: 2, stroke: '#fff' }}
              activeDot={{ r: 6, fill: '#5c6bc0', stroke: '#fff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Zone legend */}
      <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', marginTop: '10px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        <span><span style={{ color: '#4caf50', fontWeight: 700 }}>■</span> 7-10 Positive</span>
        <span><span style={{ color: '#ff9800', fontWeight: 700 }}>■</span> 4-6 Neutral</span>
        <span><span style={{ color: '#ef5350', fontWeight: 700 }}>■</span> 0-3 Low</span>
      </div>
    </div>
  );
}