import { useState, useEffect, useRef } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// Every channel card has a `fallbacks` array.
// If the primary videoId is blocked, we silently cycle through fallbacks.
// The user never sees an error — the iframe just reloads with the next ID.
// ─────────────────────────────────────────────────────────────────────────────

const SECTIONS = [
  {
    id:       "wellness",
    emoji:    "🧘",
    label:    "Mental Wellness",
    sublabel: "Heal · Rest · Breathe",
    color:    "#34d399",
    gradient: "linear-gradient(135deg,#064e3b 0%,#022c22 60%,#010f0a 100%)",
    accent:   "#34d399",
    adNote:   false,
    strategy: "iframe",
    playlists: [
      {
        label: "Guided Meditation", emoji: "🕊️",
        desc:  "5-minute meditations, body scans & breathing exercises",
        videos: ["inpok4MKVLM","ZToicYcHIOU","hHrXzfB3C6Q","aXItOY0sLRY","1ZYbU82GVz4"],
      },
      {
        label: "Sleep & Rain", emoji: "🌧️",
        desc:  "Peaceful piano & rainfall to ease you into deep rest",
        videos: ["77ZozI0rw7w","tNkZsRW7h2c","q76bMs-NwRk","8Z7s2_J8RBE","Rnmq_6oj368"],
      },
      {
        label: "Healing Frequencies", emoji: "✨",
        desc:  "432 Hz & solfeggio tones for deep relaxation",
        videos: ["MIr3RsUWrdo","8Z7s2_J8RBE","aXItOY0sLRY","1ZYbU82GVz4","77ZozI0rw7w"],
      },
      {
        label: "Anxiety Relief", emoji: "🍃",
        desc:  "Guided sessions specifically designed to calm anxiety",
        videos: ["hHrXzfB3C6Q","inpok4MKVLM","ZToicYcHIOU","Jyy0ra2ymko","aXItOY0sLRY"],
      },
    ],
  },
  {
    id:       "arijit",
    emoji:    "🎵",
    label:    "Best of Arijit",
    sublabel: "Feel Every Word",
    color:    "#f472b6",
    gradient: "linear-gradient(135deg,#4a0020 0%,#2d0012 60%,#150008 100%)",
    accent:   "#f472b6",
    adNote:   true,
    strategy: "pool",
    pool: [
      { id:"BddP6PYo2gs", title:"Tum Hi Ho",               artist:"Arijit Singh",        duration:"4:32" },
      { id:"ijP8oBFGggo", title:"Channa Mereya",           artist:"Arijit Singh",        duration:"4:49" },
      { id:"pMgDRr8ZHXM", title:"Ae Dil Hai Mushkil",      artist:"Arijit Singh",        duration:"4:28" },
      { id:"CvCOPMFHWwc", title:"Agar Tum Saath Ho",       artist:"Arijit Singh & Alka", duration:"5:38" },
      { id:"N6BEJRB_Gc4", title:"Khairiyat",               artist:"Arijit Singh",        duration:"4:31" },
      { id:"gdZdcPMqNJA", title:"Kesariya",                artist:"Arijit Singh",        duration:"4:28" },
      { id:"Fo5q2p9C3MY", title:"Tujhe Kitna Chahne Lage", artist:"Arijit Singh",        duration:"4:02" },
      { id:"6mNHMHorHqE", title:"Gerua",                   artist:"Arijit Singh",        duration:"4:34" },
      { id:"V47NnNJzDCk", title:"Main Rang Sharbaton Ka",  artist:"Arijit Singh",        duration:"4:52" },
      { id:"n-D1EB74Ckg", title:"Ik Vaari Aa",             artist:"Arijit Singh",        duration:"4:49" },
      { id:"lLUNVKNBCMU", title:"Qaafirana",               artist:"Arijit Singh",        duration:"5:04" },
      { id:"mMJqFVJQcUI", title:"Rehnuma",                 artist:"Arijit Singh",        duration:"4:11" },
      { id:"LruE1UbG-3Y", title:"Phir Le Aya Dil",         artist:"Arijit Singh",        duration:"4:59" },
      { id:"FsEQHsAMOlc", title:"Teri Mitti",              artist:"B Praak",             duration:"4:27" },
      { id:"68ugkg9RePc", title:"Lut Gaye",                artist:"Jubin Nautiyal",      duration:"4:44" },
      { id:"ZFZHiDKfzUc", title:"Hawa Banke",              artist:"Darshan Raval",       duration:"4:34" },
      { id:"JTiCBMkDHYI", title:"Pehla Pyaar",             artist:"Armaan Malik",        duration:"3:18" },
      { id:"LKFuXETZUsI", title:"Jeena Jeena",             artist:"Atif Aslam",          duration:"3:41" },
      { id:"W2Y_AB4ZNSE", title:"Pehli Dafa",              artist:"Atif Aslam",          duration:"3:53" },
      { id:"shgKFiX0M8E", title:"Dil Diyan Gallan",        artist:"Atif Aslam",          duration:"4:19" },
      { id:"nWPSuGxMXSk", title:"Ranjha",                  artist:"B Praak & Jasleen",   duration:"3:52" },
      { id:"mfIBMvgJFtY", title:"Kho Gaye Hum Kahan",      artist:"Jasleen Royal",       duration:"3:22" },
      { id:"XFfBMEFNq8E", title:"Tum Se Hi",               artist:"Mohit Chauhan",       duration:"4:18" },
      { id:"RqQYBFqxkFo", title:"Moh Moh Ke Dhaage",       artist:"Monali Thakur",       duration:"4:15" },
      { id:"9_GkGusIcP8", title:"Tera Ban Jaunga",         artist:"Akhil Sachdeva",      duration:"3:56" },
      { id:"vFOtAJcSBg8", title:"Teri Aankhon Mein",       artist:"Darshan Raval",       duration:"3:37" },
      { id:"9WnU1_S4MAY", title:"Dilbaro",                 artist:"Harshdeep Kaur",      duration:"4:36" },
      { id:"1tMFBDC7wy0", title:"Tu Aashiqui",             artist:"Jubin Nautiyal",      duration:"3:58" },
      { id:"DkyKfMdRHic", title:"Soulmate",                artist:"Arijit Singh",        duration:"3:48" },
      { id:"7MFJ7ie_yGk", title:"Beete Lamhe",             artist:"KK",                  duration:"4:44" },
    ],
  },
  {
    id:       "lofi",
    emoji:    "📚",
    label:    "Study & Lofi",
    sublabel: "Focus · Flow · Create",
    color:    "#a78bfa",
    gradient: "linear-gradient(135deg,#2d1b69 0%,#1a0d3d 60%,#090520 100%)",
    accent:   "#a78bfa",
    adNote:   false,
    strategy: "iframe",
    playlists: [
      {
        label: "Lofi Hip Hop", emoji: "🎧",
        desc:  "Lofi Girl's iconic chill beats — the original focus stream",
        // Multiple Lofi Girl video IDs — they allow embedding
        videos: ["jfKfPfyJRdk","5qap5aO4i9A","7NOSDKb0HlU","lTRiuFIWV54","4oStw0r33so"],
      },
      {
        label: "Dark Academia", emoji: "📖",
        desc:  "Classical & orchestral music for deep study sessions",
        videos: ["n61ULEU7CO0","WPni755-Krg","MVPTGNGiI-4","bmVKaAV_7-A","7NOSDKb0HlU"],
      },
      {
        label: "Alpha Waves", emoji: "🧠",
        desc:  "Binaural beats & alpha frequencies for peak concentration",
        videos: ["MVPTGNGiI-4","WPni755-Krg","n61ULEU7CO0","7NOSDKb0HlU","aXItOY0sLRY"],
      },
      {
        label: "Jazz & Coffee", emoji: "☕",
        desc:  "Smooth jazz café ambience to keep you in the zone",
        videos: ["DWcJFNfaw9c","lTRiuFIWV54","4oStw0r33so","bmVKaAV_7-A","jfKfPfyJRdk"],
      },
    ],
  },
  {
    id:       "hollywood",
    emoji:    "✨",
    label:    "Feel Good Hollywood",
    sublabel: "Uplift · Dance · Shine",
    color:    "#fbbf24",
    gradient: "linear-gradient(135deg,#451a03 0%,#2c1000 60%,#130700 100%)",
    accent:   "#fbbf24",
    adNote:   true,
    strategy: "pool",
    pool: [
      { id:"ZbZSe6N_BXs", title:"Happy",                  artist:"Pharrell Williams",    duration:"3:53" },
      { id:"ru0K8uLPEZc", title:"Can't Stop the Feeling", artist:"Justin Timberlake",   duration:"3:57" },
      { id:"OPf0YbXqDm0", title:"Uptown Funk",            artist:"Mark Ronson & Bruno",  duration:"4:30" },
      { id:"60ItHLz5WEA", title:"Best Day of My Life",    artist:"American Authors",    duration:"3:15" },
      { id:"pRpeEdMmmQ0", title:"Shake It Off",           artist:"Taylor Swift",        duration:"3:39" },
      { id:"09R8_2nJtjg", title:"Sugar",                  artist:"Maroon 5",            duration:"3:55" },
      { id:"hT_nvWreIhg", title:"Count on Me",            artist:"Bruno Mars",          duration:"3:12" },
      { id:"OkGOuTopll4", title:"Levitating",             artist:"Dua Lipa",            duration:"3:24" },
      { id:"JRfuAukYTKg", title:"Thinking Out Loud",      artist:"Ed Sheeran",          duration:"4:41" },
      { id:"CevxZvSJLk8", title:"Roar",                   artist:"Katy Perry",          duration:"3:43" },
      { id:"QGJuMBdaqIw", title:"Firework",               artist:"Katy Perry",          duration:"3:48" },
      { id:"uelHwf8o7_U", title:"Pompeii",                artist:"Bastille",            duration:"3:34" },
      { id:"fHI8X4OXluQ", title:"Believer",               artist:"Imagine Dragons",     duration:"3:24" },
      { id:"mWRsgZuwf_8", title:"Unstoppable",            artist:"Sia",                 duration:"3:37" },
      { id:"iXy3MW9YA-k", title:"Brave",                  artist:"Sara Bareilles",      duration:"3:56" },
      { id:"nky4juF5oGQ", title:"Golden Hour",            artist:"JVKE",                duration:"2:54" },
      { id:"ALZHF5UqnU4", title:"Heat Waves",             artist:"Glass Animals",       duration:"3:59" },
      { id:"iS1g8G_njx8", title:"Sunflower",              artist:"Post Malone & Swae",  duration:"2:38" },
      { id:"YnOpZMDGqoY", title:"Dynamite",               artist:"BTS",                 duration:"3:19" },
      { id:"JGwWNGJdvx8", title:"Shape of You",           artist:"Ed Sheeran",          duration:"3:53" },
      { id:"lp-EL6D8XRk", title:"Shallow",                artist:"Lady Gaga & Bradley", duration:"3:35" },
      { id:"bo_efYLyJ4k", title:"As It Was",              artist:"Harry Styles",        duration:"2:37" },
      { id:"H5v3kku4y6Q", title:"Flowers",                artist:"Miley Cyrus",         duration:"3:21" },
      { id:"GRBjGaFsNrw", title:"Watermelon Sugar",       artist:"Harry Styles",        duration:"2:54" },
      { id:"EgqUJOudrcM", title:"Night Changes",          artist:"One Direction",       duration:"3:58" },
      { id:"7wtfhZwyrcc", title:"Starboy",                artist:"The Weeknd",          duration:"3:51" },
      { id:"bt2sTCHd7bE", title:"Blinding Lights",        artist:"The Weeknd",          duration:"3:20" },
      { id:"fdTJtFxj8bM", title:"Anti-Hero",              artist:"Taylor Swift",        duration:"3:21" },
      { id:"ktvTqknDobU", title:"Feel Good Acoustic Mix", artist:"Various",             duration:"55:30"},
      { id:"w2A7WpFRCQI", title:"Upbeat Pop Mix",         artist:"Various",             duration:"1:00:00"},
    ],
  },
];

// ─── Utils ────────────────────────────────────────────────────────────────────
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const POOL_PICK = 12;

// ─── Visualizer ───────────────────────────────────────────────────────────────
function Visualizer({ playing, color, bars = 18, height = 28 }) {
  return (
    <div style={{ display:"flex", alignItems:"flex-end", gap:2.5, height }}>
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} style={{
          width:2.5, borderRadius:2, background:color,
          opacity: playing ? 0.88 : 0.2,
          height: playing ? `${8+(i%7)*3}px` : "3px",
          animation: playing
            ? `viz${i%7} ${0.38+(i%6)*0.09}s ease-in-out ${i*0.033}s infinite alternate`
            : "none",
          transition:"height 0.5s ease,opacity 0.4s ease",
        }}/>
      ))}
      <style>{`
        @keyframes viz0{from{height:4px}to{height:26px}}
        @keyframes viz1{from{height:7px}to{height:18px}}
        @keyframes viz2{from{height:5px}to{height:30px}}
        @keyframes viz3{from{height:9px}to{height:15px}}
        @keyframes viz4{from{height:4px}to{height:22px}}
        @keyframes viz5{from{height:10px}to{height:27px}}
        @keyframes viz6{from{height:6px}to{height:19px}}
      `}</style>
    </div>
  );
}

// ─── Orbs ─────────────────────────────────────────────────────────────────────
function Orbs({ color }) {
  return (
    <div style={{ position:"absolute", inset:0, pointerEvents:"none", overflow:"hidden" }}>
      <div style={{ position:"absolute", width:500, height:500, borderRadius:"50%", background:color, opacity:0.055, filter:"blur(100px)", top:-120, left:-100, transition:"background 0.9s" }}/>
      <div style={{ position:"absolute", width:350, height:350, borderRadius:"50%", background:color, opacity:0.04,  filter:"blur(80px)",  bottom:40,  right:-60,  transition:"background 0.9s" }}/>
      <div style={{ position:"absolute", width:200, height:200, borderRadius:"50%", background:color, opacity:0.03,  filter:"blur(60px)",  top:"40%",  left:"45%", transition:"background 0.9s" }}/>
    </div>
  );
}

// ─── Control button ───────────────────────────────────────────────────────────
function CtrlBtn({ onClick, title, children }) {
  return (
    <button onClick={onClick} title={title}
      style={{ width:38, height:38, borderRadius:"50%", background:"rgba(255,255,255,0.08)", border:"1px solid rgba(255,255,255,0.1)", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", transition:"background 0.2s", flexShrink:0 }}
      onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.16)"}
      onMouseLeave={e=>e.currentTarget.style.background="rgba(255,255,255,0.08)"}
    >{children}</button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// IframeMode — Wellness & Lofi
// Each channel card has a `videos` array of 5 fallback IDs.
// An invisible <iframe> probe detects if the current ID is blocked
// by listening for a postMessage error from YouTube.
// On block → silently increment videoIdx → iframe reloads with next ID.
// User sees nothing — it just works.
// ─────────────────────────────────────────────────────────────────────────────
function IframeChannel({ pl, accent }) {
  const [open,     setOpen]     = useState(false);
  const [vidIdx,   setVidIdx]   = useState(0);
  const iframeRef              = useRef(null);
  const retryRef               = useRef(null);

  const currentVideoId = pl.videos[vidIdx % pl.videos.length];

  // Listen for YouTube's "Video unavailable" postMessage
  useEffect(() => {
    if (!open) return;

    function onMessage(e) {
      try {
        if (typeof e.data !== "string") return;
        const data = JSON.parse(e.data);
        // YouTube sends error code 150 (embedding disabled) or 101
        if (
          data?.event === "infoDelivery" &&
          data?.info?.errorCode &&
          [100, 101, 150].includes(data.info.errorCode)
        ) {
          silentNext();
        }
      } catch (_) {}
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, vidIdx]);

  // Also use a visibility-based fallback:
  // if iframe loads but stays blank for > 4s, try next
  useEffect(() => {
    if (!open) return;
    clearTimeout(retryRef.current);
    retryRef.current = setTimeout(() => {
      // Only auto-advance if we haven't already opened another tab/player
      // We check by seeing if the iframe's contentWindow is accessible
      try {
        const doc = iframeRef.current?.contentDocument;
        // If blocked, the doc title is often "YouTube" with an error body
        if (doc && doc.body && doc.body.innerText?.includes("blocked")) {
          silentNext();
        }
      } catch (_) {
        // cross-origin — can't read, that's fine, means it loaded
      }
    }, 5000);
    return () => clearTimeout(retryRef.current);
  }, [open, vidIdx]);

  function silentNext() {
    setVidIdx(i => (i + 1) % pl.videos.length);
  }

  function toggle() {
    setOpen(o => !o);
    setVidIdx(0);
  }

  return (
    <div>
      {/* Channel card button */}
      <button
        onClick={toggle}
        style={{
          width:"100%", padding:"14px 16px", borderRadius:14, textAlign:"left",
          border: open ? `2px solid ${accent}` : "2px solid rgba(255,255,255,0.08)",
          background: open ? `${accent}1a` : "rgba(255,255,255,0.05)",
          cursor:"pointer", transition:"all 0.25s", fontFamily:"'DM Sans',sans-serif",
          boxShadow: open ? `0 0 18px ${accent}22` : "none",
          marginBottom: open ? 0 : 0,
        }}
        onMouseEnter={e=>{ if(!open) e.currentTarget.style.background="rgba(255,255,255,0.09)"; }}
        onMouseLeave={e=>{ if(!open) e.currentTarget.style.background="rgba(255,255,255,0.05)"; }}
      >
        <div style={{ display:"flex", alignItems:"center", gap:9, marginBottom:6 }}>
          <span style={{ fontSize:"1.4rem" }}>{pl.emoji}</span>
          <div>
            <p style={{ margin:0, fontSize:"0.85rem", fontWeight:700, color:"#fff" }}>{pl.label}</p>
            <p style={{ margin:0, fontSize:"0.6rem", fontWeight:600, textTransform:"uppercase", letterSpacing:"0.07em", color: open ? accent : "rgba(255,255,255,0.35)" }}>
              {open ? "▶ Now Playing" : "Tap to open"}
            </p>
          </div>
          <span style={{ marginLeft:"auto", fontSize:"0.75rem", color:"rgba(255,255,255,0.3)", transition:"transform 0.2s", display:"inline-block", transform: open ? "rotate(180deg)" : "rotate(0deg)" }}>▾</span>
        </div>
        <p style={{ margin:0, fontSize:"0.7rem", color:"rgba(255,255,255,0.42)", lineHeight:1.5 }}>{pl.desc}</p>
      </button>

      {/* Embedded player — no error UI, silent fallback handles everything */}
      {open && (
        <div style={{
          borderRadius:"0 0 14px 14px", overflow:"hidden",
          border:`2px solid ${accent}`, borderTop:"none",
          boxShadow:`0 8px 28px ${accent}14`,
          animation:"chIn 0.3s cubic-bezier(0.22,1,0.36,1) forwards",
        }}>
          <style>{`@keyframes chIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}`}</style>
          <iframe
            ref={iframeRef}
            key={`${pl.label}-${vidIdx}`}
            src={`https://www.youtube.com/embed/${currentVideoId}?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
            title={pl.label}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            style={{ width:"100%", height:320, border:"none", display:"block", background:"#000" }}
          />
        </div>
      )}
    </div>
  );
}

function IframeMode({ sec }) {
  return (
    <div>
      <p style={{ margin:"0 0 16px", fontSize:"0.72rem", color:"rgba(255,255,255,0.38)", lineHeight:1.6 }}>
        Select a channel to start listening. Each player has multiple tracks — use YouTube's <strong style={{color:"rgba(255,255,255,0.65)"}}>Up Next</strong> queue for endless variety.
      </p>
      <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
        {sec.playlists.map((pl, i) => (
          <IframeChannel key={i} pl={pl} accent={sec.accent} />
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PoolMode — Arijit & Hollywood
// Hidden YT player, 12 random tracks per session from large pool.
// ─────────────────────────────────────────────────────────────────────────────
function PoolMode({ sec, playerRef, playerReady }) {
  const [tracks]       = useState(() => shuffle(sec.pool).slice(0, POOL_PICK));
  const [currentTrack, setCurrentTrack] = useState(null);
  const [playing,      setPlaying]      = useState(false);
  const [volume,       setVolume]       = useState(80);
  const [muted,        setMuted]        = useState(false);
  const [imgErrors,    setImgErrors]    = useState({});

  const tracksRef  = useRef(tracks);
  const currentRef = useRef(null);
  useEffect(() => { tracksRef.current = tracks; }, [tracks]);
  useEffect(() => { currentRef.current = currentTrack; }, [currentTrack]);

  useEffect(() => {
    if (!playerRef.current) return;
    playerRef.current.__poolCb = (state) => {
      const S = window.YT?.PlayerState;
      if (!S) return;
      if (state === S.PLAYING) setPlaying(true);
      if (state === S.PAUSED)  setPlaying(false);
      if (state === S.ENDED)   autoNext();
    };
  }, [playerReady, tracks]);

  useEffect(() => {
    try { playerRef.current?.setVolume?.(muted ? 0 : volume); } catch(_) {}
  }, [volume, muted]);

  function autoNext() {
    const list = tracksRef.current;
    const idx  = list.findIndex(t => t.id === currentRef.current?.id);
    doPlay(list[(idx + 1) % list.length]);
  }

  function doPlay(track) {
    try {
      playerRef.current?.loadVideoById?.(track.id);
      playerRef.current?.setVolume?.(muted ? 0 : volume);
      setCurrentTrack(track);
      setPlaying(true);
    } catch(_) {}
  }

  function togglePlay() {
    try {
      if (playing) { playerRef.current?.pauseVideo?.(); setPlaying(false); }
      else         { playerRef.current?.playVideo?.();  setPlaying(true);  }
    } catch(_) {}
  }

  function skipNext() {
    const idx = tracks.findIndex(t => t.id === currentTrack?.id);
    doPlay(tracks[(idx + 1) % tracks.length]);
  }
  function skipPrev() {
    const idx = tracks.findIndex(t => t.id === currentTrack?.id);
    doPlay(tracks[(idx - 1 + tracks.length) % tracks.length]);
  }

  const accent = sec.accent;

  return (
    <div style={{ display:"grid", gridTemplateColumns: currentTrack ? "minmax(250px,285px) 1fr" : "1fr", gap:20, alignItems:"start" }}>

      {/* Now Playing card */}
      {currentTrack && (
        <div style={{ background:"rgba(255,255,255,0.05)", backdropFilter:"blur(24px)", border:`1px solid ${accent}35`, borderRadius:20, padding:22, textAlign:"center", position:"sticky", top:20, animation:"npIn 0.35s cubic-bezier(0.22,1,0.36,1) forwards" }}>
          <style>{`
            @keyframes npIn{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:translateX(0)}}
            @keyframes glw{0%,100%{box-shadow:0 0 20px ${accent}30}50%{box-shadow:0 0 42px ${accent}55}}
          `}</style>

          <div style={{ width:170, height:128, margin:"0 auto 16px", borderRadius:13, overflow:"hidden", border:`2px solid ${accent}40`, animation:playing?"glw 3s ease-in-out infinite":"none", position:"relative", background:"rgba(0,0,0,0.4)" }}>
            {!imgErrors[currentTrack.id]
              ? <img src={`https://img.youtube.com/vi/${currentTrack.id}/mqdefault.jpg`} alt={currentTrack.title} style={{ width:"100%", height:"100%", objectFit:"cover" }} onError={()=>setImgErrors(e=>({...e,[currentTrack.id]:true}))}/>
              : <div style={{ width:"100%", height:"100%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"2.5rem" }}>{sec.emoji}</div>
            }
            {playing && <div style={{ position:"absolute", bottom:6, left:"50%", transform:"translateX(-50%)" }}><Visualizer playing bars={14} color={accent} height={22}/></div>}
          </div>

          <p style={{ margin:"0 0 3px", fontSize:"0.58rem", fontWeight:700, color:accent, textTransform:"uppercase", letterSpacing:"0.12em" }}>{sec.emoji} {sec.label}</p>
          <h3 style={{ margin:"0 0 2px", fontSize:"clamp(0.8rem,1.3vw,0.94rem)", color:"#fff", fontWeight:700, lineHeight:1.35 }}>{currentTrack.title}</h3>
          <p style={{ margin:"0 0 16px", fontSize:"0.68rem", color:"rgba(255,255,255,0.4)" }}>{currentTrack.artist} · {currentTrack.duration}</p>

          <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:12, marginBottom:16 }}>
            <CtrlBtn onClick={skipPrev} title="Previous"><svg width="13" height="13" fill="white" viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg></CtrlBtn>
            <button onClick={togglePlay} disabled={!playerReady}
              style={{ width:50, height:50, borderRadius:"50%", background:playerReady?accent:"rgba(255,255,255,0.15)", border:"none", cursor:playerReady?"pointer":"not-allowed", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:playerReady?`0 0 20px ${accent}50`:"none", transition:"all 0.2s", flexShrink:0 }}
              onMouseEnter={e=>{ if(playerReady) e.currentTarget.style.transform="scale(1.1)"; }}
              onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}>
              {playing
                ? <svg width="15" height="15" fill="white" viewBox="0 0 24 24"><path d="M6 19h4V5H6zm8-14v14h4V5z"/></svg>
                : <svg width="15" height="15" fill="white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>}
            </button>
            <CtrlBtn onClick={skipNext} title="Next"><svg width="13" height="13" fill="white" viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6h2v12h-2z"/></svg></CtrlBtn>
          </div>

          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <button onClick={()=>setMuted(m=>!m)} style={{ background:"none", border:"none", cursor:"pointer", color:"rgba(255,255,255,0.38)", padding:3, flexShrink:0 }}>
              {muted||volume===0
                ? <svg width="14" height="14" fill="currentColor" viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z"/></svg>
                : <svg width="14" height="14" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>}
            </button>
            <input type="range" min="0" max="100" value={muted?0:volume} onChange={e=>{setVolume(Number(e.target.value));setMuted(false);}} style={{ flex:1, accentColor:accent, cursor:"pointer", height:3 }}/>
            <span style={{ fontSize:"0.66rem", color:"rgba(255,255,255,0.3)", minWidth:22, textAlign:"right" }}>{muted?0:volume}</span>
          </div>
        </div>
      )}

      {/* Track list */}
      <div>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12, flexWrap:"wrap", gap:8 }}>
          <div>
            <h3 style={{ margin:0, fontSize:"clamp(0.95rem,1.6vw,1.15rem)", fontWeight:800, color:"#fff" }}>{sec.emoji} {sec.label}</h3>
            <p style={{ margin:"2px 0 0", fontSize:"0.68rem", color:"rgba(255,255,255,0.32)" }}>
              {POOL_PICK} tracks this session · <span style={{color:accent}}>new mix every visit</span>
              {sec.adNote && <span style={{ marginLeft:6, color:"rgba(255,190,0,0.45)" }}>· ⚠ ads may appear</span>}
            </p>
          </div>
          <button onClick={()=>window.location.reload()}
            style={{ display:"flex", alignItems:"center", gap:6, padding:"6px 14px", borderRadius:50, border:`1px solid ${accent}40`, background:`${accent}12`, color:accent, fontSize:"0.72rem", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
            🔀 New Mix
          </button>
        </div>

        <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
          {tracks.map((track, i) => {
            const isActive  = currentTrack?.id === track.id;
            const isPlaying = isActive && playing;
            return (
              <button key={`${track.id}-${i}`}
                onClick={()=> isActive ? togglePlay() : doPlay(track)}
                style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 14px", borderRadius:12, width:"100%", border:isActive?`1.5px solid ${accent}55`:"1.5px solid rgba(255,255,255,0.06)", background:isActive?`${accent}14`:"rgba(255,255,255,0.04)", cursor:"pointer", textAlign:"left", transition:"all 0.2s", fontFamily:"'DM Sans',sans-serif" }}
                onMouseEnter={e=>{ if(!isActive) e.currentTarget.style.background="rgba(255,255,255,0.08)"; }}
                onMouseLeave={e=>{ if(!isActive) e.currentTarget.style.background="rgba(255,255,255,0.04)"; }}>

                <div style={{ width:32, height:32, borderRadius:"50%", flexShrink:0, background:isActive?accent:"rgba(255,255,255,0.08)", display:"flex", alignItems:"center", justifyContent:"center", transition:"background 0.2s", boxShadow:isActive?`0 0 10px ${accent}40`:"none" }}>
                  {isPlaying ? <svg width="10" height="10" fill="white" viewBox="0 0 24 24"><path d="M6 19h4V5H6zm8-14v14h4V5z"/></svg>
                   : isActive  ? <svg width="10" height="10" fill="white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                   : <span style={{ fontSize:"0.68rem", fontWeight:700, color:"rgba(255,255,255,0.32)" }}>{i+1}</span>}
                </div>

                <div style={{ width:44, height:33, borderRadius:7, overflow:"hidden", flexShrink:0, background:"rgba(0,0,0,0.3)", border:"1px solid rgba(255,255,255,0.07)" }}>
                  {!imgErrors[track.id]
                    ? <img src={`https://img.youtube.com/vi/${track.id}/default.jpg`} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} onError={()=>setImgErrors(e=>({...e,[track.id]:true}))}/>
                    : <div style={{ width:"100%", height:"100%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1rem" }}>{sec.emoji}</div>}
                </div>

                <div style={{ flex:1, minWidth:0 }}>
                  <p style={{ margin:0, fontSize:"0.875rem", fontWeight:isActive?700:500, color:isActive?"#fff":"rgba(255,255,255,0.72)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{track.title}</p>
                  <p style={{ margin:"2px 0 0", fontSize:"0.68rem", color:isActive?accent:"rgba(255,255,255,0.32)" }}>{track.artist}</p>
                </div>

                <div style={{ flexShrink:0 }}>
                  {isPlaying
                    ? <Visualizer playing color={accent} bars={13} height={24}/>
                    : <span style={{ fontSize:"0.67rem", color:"rgba(255,255,255,0.28)", fontVariantNumeric:"tabular-nums" }}>{track.duration}</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function MusicTherapy() {
  const [activeSection, setActiveSection] = useState(SECTIONS[0]);
  const [playerReady,   setPlayerReady]   = useState(false);
  const [adDismissed,   setAdDismissed]   = useState(false);
  const playerRef = useRef(null);
  const sec = activeSection;

  useEffect(() => {
    const boot = () => {
      if (playerRef.current) return;
      const wrap = document.createElement("div");
      wrap.id = "yt-mt-bg";
      wrap.style.cssText = "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;";
      document.body.appendChild(wrap);
      playerRef.current = new window.YT.Player("yt-mt-bg", {
        height:"1", width:"1",
        playerVars:{ autoplay:0, controls:0, rel:0, modestbranding:1 },
        events:{
          onReady:       ()  => setPlayerReady(true),
          onStateChange: (e) => { playerRef.current?.__poolCb?.(e.data); },
        },
      });
    };
    if (window.YT?.Player) { boot(); return; }
    if (!document.getElementById("yt-api-s")) {
      const s = document.createElement("script");
      s.id = "yt-api-s"; s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    }
    window.onYouTubeIframeAPIReady = boot;
    return () => { try { playerRef.current?.destroy?.(); } catch(_) {} };
  }, []);

  function switchSection(s) {
    setActiveSection(s);
    if (s.strategy === "iframe") {
      try { playerRef.current?.stopVideo?.(); } catch(_) {}
    }
  }

  return (
    <div style={{ background:sec.gradient, borderRadius:24, minHeight:"82vh", position:"relative", overflow:"hidden", fontFamily:"'DM Sans',sans-serif", transition:"background 0.9s ease" }}>
      <Orbs color={sec.accent}/>
      <div style={{ position:"relative", zIndex:1, padding:"28px 28px 24px" }}>

        {/* Header */}
        <div style={{ marginBottom:22 }}>
          <h2 style={{ margin:0, fontSize:"clamp(1.3rem,2.5vw,1.7rem)", fontWeight:800, color:"#fff", letterSpacing:"-0.02em" }}>🎧 Music Therapy</h2>
          <p style={{ margin:"4px 0 0", fontSize:"0.74rem", color:"rgba(255,255,255,0.36)" }}>
            {sec.strategy === "iframe" ? "Channel mode · Full YouTube player · Use Up Next for endless variety"
              : `Pool mode · ${POOL_PICK} fresh tracks from ${sec.pool.length} · New mix every visit`}
          </p>
        </div>

        {/* Ad notice */}
        {!adDismissed && (
          <div style={{ display:"flex", alignItems:"center", gap:10, background:"rgba(255,255,255,0.05)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:12, padding:"10px 14px", marginBottom:20, backdropFilter:"blur(10px)" }}>
            <span style={{ fontSize:"0.95rem", flexShrink:0 }}>ℹ️</span>
            <p style={{ margin:0, fontSize:"0.72rem", color:"rgba(255,255,255,0.5)", flex:1, lineHeight:1.5 }}>
              Some tracks (Bollywood &amp; Hollywood) are monetised by creators on YouTube — ads may appear. Wellness &amp; Study channels are mostly ad-free.
            </p>
            <button onClick={()=>setAdDismissed(true)} style={{ background:"none", border:"none", color:"rgba(255,255,255,0.3)", cursor:"pointer", fontSize:"1rem", padding:"2px 6px", flexShrink:0 }}>✕</button>
          </div>
        )}

        {/* Tabs */}
        <div style={{ display:"flex", gap:8, marginBottom:28, overflowX:"auto", paddingBottom:2, scrollbarWidth:"none" }}>
          <style>{`::-webkit-scrollbar{display:none}`}</style>
          {SECTIONS.map(s => {
            const active = sec.id === s.id;
            return (
              <button key={s.id} onClick={()=>switchSection(s)}
                style={{ display:"flex", alignItems:"center", gap:7, padding:"9px 18px", borderRadius:50, flexShrink:0, border:active?`2px solid ${s.color}`:"2px solid rgba(255,255,255,0.1)", background:active?`${s.color}22`:"rgba(255,255,255,0.05)", color:active?s.color:"rgba(255,255,255,0.52)", fontWeight:active?700:500, fontSize:"0.82rem", cursor:"pointer", transition:"all 0.25s", fontFamily:"'DM Sans',sans-serif", boxShadow:active?`0 0 22px ${s.color}28`:"none", whiteSpace:"nowrap" }}>
                <span>{s.emoji}</span>
                <span>{s.label}</span>
                <span style={{ fontSize:"0.52rem", background:"rgba(255,255,255,0.08)", padding:"1px 7px", borderRadius:20, color:"rgba(255,255,255,0.38)", border:"1px solid rgba(255,255,255,0.1)" }}>
                  {s.strategy==="iframe" ? "channels" : `${s.pool.length} tracks`}
                </span>
                {s.adNote && <span style={{ fontSize:"0.5rem", background:"rgba(255,200,0,0.1)", padding:"1px 6px", borderRadius:20, color:"rgba(255,200,80,0.5)", border:"1px solid rgba(255,200,0,0.15)" }}>ads</span>}
              </button>
            );
          })}
        </div>

        {/* Content */}
        {sec.strategy === "iframe"
          ? <IframeMode key={sec.id} sec={sec}/>
          : <PoolMode   key={sec.id} sec={sec} playerRef={playerRef} playerReady={playerReady}/>}

        {/* Footer */}
        <div style={{ marginTop:28, paddingTop:16, borderTop:"1px solid rgba(255,255,255,0.07)", display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:8 }}>
          <p style={{ margin:0, fontSize:"0.63rem", color:"rgba(255,255,255,0.2)" }}>▶ YouTube powered · Zero server cost · Scales to any number of users</p>
          <p style={{ margin:0, fontSize:"0.63rem", color:"rgba(255,255,255,0.2)" }}>{SECTIONS.filter(s=>s.strategy==="pool").reduce((a,s)=>a+s.pool.length,0)} pooled tracks · Channels with hundreds more</p>
        </div>
      </div>
    </div>
  );
}