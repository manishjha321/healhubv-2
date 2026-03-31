/**
 * AdminSpaceManager.jsx
 * Place at: src/components/AdminSpaceManager.jsx
 *
 * Used inside AdminPanel.jsx as the Spaces tab.
 * Passes currentUser.id to every RPC as p_admin_id
 * since get_my_feed_user_id() returns NULL with Firebase auth.
 */

import { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabase";
import { TAGS } from "../utils/moderation";

const EMOJI_OPTIONS = ["🏡","💚","🌿","🧠","💙","🌸","⚡","🌊","🔥","✨","🎯","🤝","💪","🌱","🦋"];
const COLOR_OPTIONS = ["#6366f1","#8b5cf6","#ec4899","#f43f5e","#f97316","#eab308","#22c55e","#14b8a6","#06b6d4","#3b82f6"];

export default function AdminSpaceManager({ currentUser }) {
  const adminId = currentUser?.id;

  const [view,         setView]         = useState("list");
  const [spaces,       setSpaces]       = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [spaceSearch,  setSpaceSearch]  = useState("");
  const [error,        setError]        = useState(null);
  const [success,      setSuccess]      = useState(null);

  // Create form
  const [name,         setName]         = useState("");
  const [description,  setDescription]  = useState("");
  const [rules,        setRules]        = useState(["","",""]);
  const [tag,          setTag]          = useState(null);
  const [emoji,        setEmoji]        = useState("🏡");
  const [color,        setColor]        = useState("#6366f1");
  const [weeklyPrompt, setWeeklyPrompt] = useState("");
  const [modSearch,    setModSearch]    = useState("");
  const [modResults,   setModResults]   = useState([]);
  const [selectedMod,  setSelectedMod]  = useState(null);
  const [creating,     setCreating]     = useState(false);

  // Assign mod
  const [assignSpaceId, setAssignSpaceId] = useState(null);
  const [assignSearch,  setAssignSearch]  = useState("");
  const [assignResults, setAssignResults] = useState([]);
  const [assigning,     setAssigning]     = useState(false);

  // ── Load spaces ──────────────────────────────────────────────────────────────
  const loadSpaces = useCallback(async () => {
    if (!adminId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase.rpc("get_all_spaces_admin", {
        p_admin_id: adminId,
        p_search:   spaceSearch || null,
        p_limit:    50,
        p_offset:   0,
      });
      if (error) throw error;
      setSpaces(data || []);
    } catch (err) {
      setError("Failed to load spaces: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [adminId, spaceSearch]);

  useEffect(() => { loadSpaces(); }, [loadSpaces]);

  // ── Search users ─────────────────────────────────────────────────────────────
  const searchUsers = useCallback(async (query, setResults) => {
    if (!adminId || !query.trim()) { setResults([]); return; }
    try {
      const { data, error } = await supabase.rpc("search_users_admin", {
        p_admin_id: adminId,
        p_query:    query.trim(),
        p_limit:    8,
      });
      if (error) throw error;
      setResults(data || []);
    } catch (err) {
      console.error("searchUsers:", err);
    }
  }, [adminId]);

  useEffect(() => { searchUsers(modSearch,    setModResults);    }, [modSearch,    searchUsers]);
  useEffect(() => { searchUsers(assignSearch, setAssignResults); }, [assignSearch, searchUsers]);

  // ── Create space ─────────────────────────────────────────────────────────────
  const handleCreate = async () => {
    if (!name.trim())        return setError("Space name is required.");
    if (!description.trim()) return setError("Description is required.");
    if (!adminId)            return setError("Not logged in.");

    setCreating(true);
    setError(null);
    try {
      const { error } = await supabase.rpc("admin_create_space", {
        p_admin_id:      adminId,
        p_name:          name.trim(),
        p_description:   description.trim(),
        p_rules:         rules.filter(r => r.trim()),
        p_tag:           tag || null,
        p_avatar_emoji:  emoji,
        p_color:         color,
        p_weekly_prompt: weeklyPrompt.trim() || null,
        p_is_private:    false,
        // If mod selected use their ID, else admin becomes mod
        p_moderator_id:  selectedMod?.id || adminId,
      });
      if (error) throw error;

      setSuccess(`Space "${name}" created! Moderator: @${selectedMod?.username || currentUser?.username}`);
      setView("list");
      setName(""); setDescription(""); setRules(["","",""]); setTag(null);
      setEmoji("🏡"); setColor("#6366f1"); setWeeklyPrompt("");
      setSelectedMod(null); setModSearch("");
      loadSpaces();
    } catch (err) {
      setError(err.message?.includes("unique") || err.message?.includes("duplicate")
        ? "A space with this name already exists."
        : "Failed to create space: " + err.message);
    } finally {
      setCreating(false);
    }
  };

  // ── Assign moderator ─────────────────────────────────────────────────────────
  const handleAssign = async (userId, username) => {
    if (!assignSpaceId || !adminId) return;
    setAssigning(true);
    setError(null);
    try {
      const { error } = await supabase.rpc("admin_assign_moderator", {
        p_admin_id:   adminId,
        p_space_id:   assignSpaceId,
        p_new_mod_id: userId,
      });
      if (error) throw error;
      setSuccess(`@${username} is now the moderator.`);
      setView("list");
      setAssignSpaceId(null); setAssignSearch(""); setAssignResults([]);
      loadSpaces();
    } catch (err) {
      setError("Failed to assign: " + err.message);
    } finally {
      setAssigning(false);
    }
  };

  // ── Archive space ────────────────────────────────────────────────────────────
  const handleArchive = async (spaceId, spaceName) => {
    if (!window.confirm(`Archive "${spaceName}"?`)) return;
    try {
      const { error } = await supabase.rpc("admin_archive_space", {
        p_admin_id: adminId,
        p_space_id: spaceId,
      });
      if (error) throw error;
      setSuccess(`"${spaceName}" archived.`);
      loadSpaces();
    } catch (err) {
      setError("Failed to archive: " + err.message);
    }
  };

  const assignSpaceName = assignSpaceId ? spaces.find(s => s.id === assignSpaceId)?.name : "";

  return (
    <div>
      {/* Header */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
        <h3 style={{ margin:0, fontSize:"1rem", fontWeight:700, color:"var(--text-color)" }}>
          🏡 Space Management
        </h3>
        {view === "list" && (
          <button onClick={() => { setView("create"); setError(null); setSuccess(null); }} style={primaryBtn}>
            + Create Space
          </button>
        )}
      </div>

      {error   && <Alert msg={error}   color="#ef4444" bg="rgba(239,68,68,0.08)"   border="rgba(239,68,68,0.2)"   onClose={() => setError(null)} />}
      {success && <Alert msg={"✅ " + success} color="#16a34a" bg="rgba(34,197,94,0.08)" border="rgba(34,197,94,0.2)" onClose={() => setSuccess(null)} />}

      {/* ── LIST ──────────────────────────────────────────────────── */}
      {view === "list" && (
        <>
          <input value={spaceSearch} onChange={e => setSpaceSearch(e.target.value)}
            placeholder="🔍 Search by name or moderator…" style={inputStyle} />

          {loading ? (
            <p style={{ color:"var(--text-muted)", textAlign:"center", padding:24, fontSize:"0.85rem" }}>Loading…</p>
          ) : spaces.length === 0 ? (
            <p style={{ color:"var(--text-muted)", textAlign:"center", padding:24, fontSize:"0.85rem" }}>
              No spaces yet — create one above.
            </p>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:10 }}>
              {spaces.map(space => (
                <div key={space.id} style={{
                  padding:"12px 14px", borderRadius:10,
                  border:"1px solid var(--border-color)",
                  background: space.is_archived ? "rgba(0,0,0,0.02)" : "var(--card-bg-color)",
                  opacity: space.is_archived ? 0.55 : 1,
                }}>
                  <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                    <div style={{
                      width:36, height:36, borderRadius:8, flexShrink:0, fontSize:18,
                      background:`${space.color||"#6366f1"}18`,
                      display:"flex", alignItems:"center", justifyContent:"center",
                    }}>{space.avatar_emoji || "🏡"}</div>

                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:5, flexWrap:"wrap" }}>
                        <span style={{ fontWeight:700, fontSize:"0.875rem", color:"var(--text-color)" }}>
                          {space.name}
                        </span>
                        {space.is_archived    && <Badge label="Archived"  bg="#f3f4f6"  color="var(--text-muted)" />}
                        {space.is_private     && <Badge label="Private"   bg="#fef3c7"  color="#d97706" />}
                        {space.moderated_mode && <Badge label="Moderated" bg="#fee2e2"  color="#ef4444" />}
                      </div>
                      <div style={{ fontSize:"0.72rem", color:"var(--text-muted)", marginTop:2 }}>
                        🛡️ @{space.moderator_username} · {space.member_count} members · {space.post_count} posts
                      </div>
                    </div>

                    {!space.is_archived && (
                      <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                        <button onClick={() => { setAssignSpaceId(space.id); setView("assign"); setError(null); setSuccess(null); }}
                          style={outlineBtn("var(--primary-color)")}>👤 Change Mod</button>
                        <button onClick={() => handleArchive(space.id, space.name)}
                          style={outlineBtn("#ef4444")}>Archive</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ── CREATE ────────────────────────────────────────────────── */}
      {view === "create" && (
        <div>
          <button onClick={() => { setView("list"); setError(null); }} style={{ ...outlineBtn("var(--text-muted)"), marginBottom:16 }}>
            ← Back
          </button>

          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>

            {/* Emoji + Color */}
            <div style={{ display:"flex", gap:16, flexWrap:"wrap" }}>
              <div style={{ flex:1, minWidth:160 }}>
                <label style={labelStyle}>Emoji</label>
                <div style={{ display:"flex", gap:5, flexWrap:"wrap", marginTop:5 }}>
                  {EMOJI_OPTIONS.map(e => (
                    <button key={e} onClick={() => setEmoji(e)} style={{
                      width:32, height:32, borderRadius:7, fontSize:16, cursor:"pointer",
                      border: emoji===e ? `2px solid ${color}` : "1px solid var(--border-color)",
                      background: emoji===e ? `${color}15` : "transparent",
                    }}>{e}</button>
                  ))}
                </div>
              </div>
              <div>
                <label style={labelStyle}>Color</label>
                <div style={{ display:"flex", gap:5, flexWrap:"wrap", marginTop:5, maxWidth:110 }}>
                  {COLOR_OPTIONS.map(c => (
                    <button key={c} onClick={() => setColor(c)} style={{
                      width:24, height:24, borderRadius:"50%", background:c, cursor:"pointer",
                      border: color===c ? "2.5px solid var(--text-color)" : "2px solid transparent",
                      outline: color===c ? `2px solid ${c}` : "none", outlineOffset:2,
                    }} />
                  ))}
                </div>
              </div>
            </div>

            <Field label="Space Name *">
              <input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Anxiety Support" maxLength={50} style={inputStyle} />
            </Field>

            <Field label="Description *">
              <textarea value={description} onChange={e=>setDescription(e.target.value)} rows={2} maxLength={300}
                placeholder="What is this space about?" style={{ ...inputStyle, resize:"none" }} />
            </Field>

            <Field label="Topic Tag">
              <div style={{ display:"flex", gap:5, flexWrap:"wrap", marginTop:5 }}>
                {TAGS.map(t => (
                  <button key={t.label} onClick={() => setTag(tag===t.label ? null : t.label)} style={{
                    padding:"3px 10px", borderRadius:20, cursor:"pointer", fontFamily:"inherit",
                    border: tag===t.label ? `1.5px solid ${t.color}` : "1.5px solid var(--border-color)",
                    background: tag===t.label ? `${t.color}18` : "transparent",
                    color: tag===t.label ? t.color : "var(--text-muted)",
                    fontSize:"0.75rem", fontWeight:600,
                  }}>{t.emoji} {t.label}</button>
                ))}
              </div>
            </Field>

            <Field label="Rules (up to 5)">
              <div style={{ display:"flex", flexDirection:"column", gap:6, marginTop:5 }}>
                {rules.map((rule, i) => (
                  <div key={i} style={{ display:"flex", gap:6, alignItems:"center" }}>
                    <span style={{ fontSize:"0.75rem", color:"var(--text-muted)", width:16, flexShrink:0 }}>{i+1}.</span>
                    <input value={rule} onChange={e => { const n=[...rules]; n[i]=e.target.value; setRules(n); }}
                      placeholder={`Rule ${i+1}…`} maxLength={100} style={{ ...inputStyle, flex:1 }} />
                    {rules.length > 1 && (
                      <button onClick={() => setRules(rules.filter((_,j)=>j!==i))}
                        style={{ background:"none", border:"none", cursor:"pointer", color:"var(--text-muted)", fontSize:14 }}>✕</button>
                    )}
                  </div>
                ))}
                {rules.length < 5 && (
                  <button onClick={() => setRules([...rules,""])} style={{
                    padding:"5px 10px", borderRadius:7, border:"1.5px dashed var(--border-color)",
                    background:"transparent", color:"var(--text-muted)", fontSize:"0.78rem",
                    cursor:"pointer", fontFamily:"inherit", alignSelf:"flex-start",
                  }}>+ Add rule</button>
                )}
              </div>
            </Field>

            <Field label="Weekly Prompt (optional)">
              <input value={weeklyPrompt} onChange={e=>setWeeklyPrompt(e.target.value)}
                placeholder="e.g. What helped you this week?" maxLength={150} style={inputStyle} />
            </Field>

            <Field label="Assign Moderator (optional — defaults to you)">
              {selectedMod ? (
                <div style={{ marginTop:5, padding:"8px 12px", borderRadius:8, background:"var(--primary-light)", border:"1px solid var(--primary-color)", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <span style={{ fontSize:"0.85rem", fontWeight:700, color:"var(--primary-color)" }}>🛡️ @{selectedMod.username}</span>
                  <button onClick={() => { setSelectedMod(null); setModSearch(""); }}
                    style={{ background:"none", border:"none", cursor:"pointer", color:"var(--primary-color)", fontSize:13 }}>✕ Change</button>
                </div>
              ) : (
                <>
                  <input value={modSearch} onChange={e=>setModSearch(e.target.value)}
                    placeholder="Search by username…" style={{ ...inputStyle, marginTop:5 }} />
                  {modResults.length > 0 && (
                    <div style={{ marginTop:4, border:"1px solid var(--border-color)", borderRadius:8, overflow:"hidden" }}>
                      {modResults.map(u => (
                        <button key={u.id} onClick={() => { setSelectedMod(u); setModSearch(""); setModResults([]); }}
                          style={{ display:"block", width:"100%", textAlign:"left", padding:"9px 12px", background:"none", border:"none", cursor:"pointer", fontFamily:"inherit", fontSize:"0.82rem", borderBottom:"1px solid var(--border-color)" }}
                          onMouseEnter={e=>e.currentTarget.style.background="var(--bg-secondary)"}
                          onMouseLeave={e=>e.currentTarget.style.background="none"}
                        >
                          <strong>@{u.username}</strong>
                          <span style={{ marginLeft:8, color:"var(--text-muted)", fontSize:"0.72rem" }}>{u.follower_count} followers</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </Field>

            <button onClick={handleCreate} disabled={creating} style={{
              padding:"10px 0", borderRadius:10, border:"none",
              background:color, color:"#fff", fontWeight:700, fontSize:"0.9rem",
              cursor: creating ? "not-allowed" : "pointer",
              opacity: creating ? 0.7 : 1, fontFamily:"inherit",
            }}>
              {creating ? "Creating…" : "✨ Create Space"}
            </button>
          </div>
        </div>
      )}

      {/* ── ASSIGN MOD ────────────────────────────────────────────── */}
      {view === "assign" && (
        <div>
          <button onClick={() => { setView("list"); setAssignSpaceId(null); setError(null); }}
            style={{ ...outlineBtn("var(--text-muted)"), marginBottom:16 }}>← Back</button>

          <div style={{ padding:"12px 14px", borderRadius:10, background:"var(--primary-light)", border:"1px solid var(--primary-color)", marginBottom:16 }}>
            <div style={{ fontSize:"0.85rem", color:"var(--primary-color)", fontWeight:700 }}>
              Changing moderator for: <strong>{assignSpaceName}</strong>
            </div>
            <div style={{ fontSize:"0.72rem", color:"var(--primary-color)", marginTop:2, opacity:0.8 }}>
              Current moderator becomes a regular member — not removed from the space.
            </div>
          </div>

          <label style={labelStyle}>Search user by username</label>
          <input value={assignSearch} onChange={e=>setAssignSearch(e.target.value)}
            placeholder="Type a username…" style={{ ...inputStyle, marginTop:5, marginBottom:8 }} autoFocus />

          {assignResults.length > 0 && (
            <div style={{ border:"1px solid var(--border-color)", borderRadius:10, overflow:"hidden" }}>
              {assignResults.map(u => (
                <div key={u.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", borderBottom:"1px solid var(--border-color)", background:"var(--card-bg-color)" }}>
                  <div style={{ width:32, height:32, borderRadius:"50%", flexShrink:0, background:"var(--primary-light)", color:"var(--primary-color)", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700, fontSize:"0.8rem" }}>
                    {u.username[0]?.toUpperCase()}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:"0.875rem", fontWeight:700, color:"var(--text-color)", display:"flex", gap:5, alignItems:"center" }}>
                      @{u.username}
                      {u.is_admin  && <Badge label="Admin"  bg="#fee2e2" color="#ef4444" />}
                      {u.is_banned && <Badge label="Banned" bg="#f3f4f6" color="var(--text-muted)" />}
                    </div>
                    <div style={{ fontSize:"0.72rem", color:"var(--text-muted)" }}>
                      {u.follower_count} followers · {u.moderated_spaces_count} spaces moderated
                    </div>
                  </div>
                  <button onClick={() => handleAssign(u.id, u.username)} disabled={assigning || u.is_banned} style={{
                    padding:"6px 14px", borderRadius:8, border:"none", flexShrink:0, fontFamily:"inherit",
                    background: u.is_banned ? "var(--border-color)" : "var(--primary-color)",
                    color: u.is_banned ? "var(--text-muted)" : "#fff",
                    fontWeight:700, fontSize:"0.78rem",
                    cursor: (assigning || u.is_banned) ? "not-allowed" : "pointer",
                  }}>
                    {assigning ? "…" : "Assign"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {assignSearch && assignResults.length === 0 && (
            <p style={{ textAlign:"center", padding:20, color:"var(--text-muted)", fontSize:"0.82rem" }}>
              No users found for "{assignSearch}"
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Mini components ───────────────────────────────────────────────────────────
const Badge = ({ label, bg, color }) => (
  <span style={{ fontSize:"0.62rem", background:bg, color, padding:"1px 6px", borderRadius:10, fontWeight:700 }}>{label}</span>
);

const Alert = ({ msg, color, bg, border, onClose }) => (
  <div style={{ padding:"9px 14px", marginBottom:12, borderRadius:8, background:bg, border:`1px solid ${border}`, color, fontSize:"0.82rem", display:"flex", justifyContent:"space-between", gap:8 }}>
    <span>{msg}</span>
    <button onClick={onClose} style={{ background:"none", border:"none", cursor:"pointer", color, flexShrink:0 }}>✕</button>
  </div>
);

const Field = ({ label, children }) => (
  <div>
    <label style={labelStyle}>{label}</label>
    {children}
  </div>
);

const inputStyle = {
  width:"100%", padding:"8px 12px", borderRadius:8,
  border:"1.5px solid var(--border-color)",
  background:"var(--bg-secondary)", color:"var(--text-color)",
  fontSize:"0.82rem", fontFamily:"inherit", outline:"none", boxSizing:"border-box",
};

const labelStyle = {
  display:"block", fontSize:"0.72rem", fontWeight:700,
  color:"var(--text-muted)", textTransform:"uppercase", letterSpacing:"0.04em", marginBottom:4,
};

const primaryBtn = {
  padding:"7px 16px", borderRadius:8, border:"none",
  background:"var(--primary-color)", color:"#fff",
  fontWeight:700, fontSize:"0.82rem", cursor:"pointer", fontFamily:"inherit",
};

const outlineBtn = (color) => ({
  padding:"5px 10px", borderRadius:7, cursor:"pointer", fontFamily:"inherit",
  border:`1.5px solid ${color}40`, background:`${color}10`,
  color, fontSize:"0.75rem", fontWeight:600,
});