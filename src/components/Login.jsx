import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db } from "../firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { supabase } from "../supabase";
import PrivacyPolicyModal from "../components/PrivacyPolicyModal";

//const API_BASE = "http://localhost:5000";
const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:5000";

// ═══════════════════════════════════════════════════════════════
// LOGO SHAPE POINTS — sampled from dolphin mark for particle formation
// ═══════════════════════════════════════════════════════════════
const LOGO_POINTS = [{"x":10.8,"y":-21.6,"e":1},{"x":33.3,"y":22.5,"e":1},{"x":-33.3,"y":37.5,"e":1},{"x":5.2,"y":51.6,"e":1},{"x":1.4,"y":-10.3,"e":1},{"x":42.7,"y":9.4,"e":1},{"x":-10.8,"y":-67.5,"e":1},{"x":-43.6,"y":13.1,"e":1},{"x":1.4,"y":-28.1,"e":1},{"x":-16.4,"y":63.8,"e":1},{"x":-22.0,"y":60.9,"e":1},{"x":33.3,"y":-21.6,"e":1},{"x":-34.2,"y":31.9,"e":1},{"x":-29.5,"y":49.7,"e":1},{"x":-14.5,"y":13.1,"e":1},{"x":-42.7,"y":15.0,"e":1},{"x":-43.6,"y":15.9,"e":1},{"x":36.1,"y":-13.1,"e":1},{"x":-36.1,"y":32.8,"e":1},{"x":13.6,"y":7.5,"e":1},{"x":-7.0,"y":-37.5,"e":1},{"x":3.3,"y":-15.9,"e":1},{"x":18.3,"y":27.2,"e":1},{"x":45.5,"y":-18.8,"e":1},{"x":6.1,"y":48.8,"e":1},{"x":-53.9,"y":-25.3,"e":1},{"x":-1.4,"y":13.1,"e":1},{"x":-40.8,"y":20.6,"e":1},{"x":28.6,"y":-44.1,"e":1},{"x":-6.1,"y":-18.8,"e":1},{"x":-21.1,"y":61.9,"e":1},{"x":-46.4,"y":-36.6,"e":1},{"x":-14.5,"y":-24.4,"e":1},{"x":-28.6,"y":46.9,"e":1},{"x":-50.2,"y":-28.1,"e":1},{"x":35.2,"y":-35.6,"e":1},{"x":20.2,"y":-47.8,"e":1},{"x":-26.7,"y":7.5,"e":1},{"x":-15.5,"y":10.3,"e":1},{"x":-8.0,"y":-14.1,"e":1},{"x":15.5,"y":-46.9,"e":1},{"x":26.7,"y":-38.4,"e":1},{"x":-28.6,"y":9.4,"e":1},{"x":12.7,"y":56.2,"e":1},{"x":8.0,"y":-20.6,"e":1},{"x":-5.2,"y":-71.2,"e":1},{"x":24.8,"y":-46.9,"e":1},{"x":4.2,"y":-6.6,"e":1},{"x":21.1,"y":-17.8,"e":1},{"x":53.9,"y":-13.1,"e":1},{"x":44.5,"y":-22.5,"e":1},{"x":-56.7,"y":4.7,"e":1},{"x":54.8,"y":-15.0,"e":1},{"x":-20.2,"y":-0.9,"e":1},{"x":32.3,"y":-43.1,"e":1},{"x":-36.1,"y":25.3,"e":1},{"x":23.9,"y":-40.3,"e":1},{"x":-32.3,"y":43.1,"e":1},{"x":-17.3,"y":7.5,"e":1},{"x":53.0,"y":-20.6,"e":1},{"x":36.1,"y":14.1,"e":1},{"x":-11.7,"y":-32.8,"e":1},{"x":11.7,"y":54.4,"e":1},{"x":-10.8,"y":17.8,"e":1},{"x":-41.7,"y":-45.9,"e":1},{"x":3.3,"y":-29.1,"e":1},{"x":34.2,"y":-5.6,"e":1},{"x":-15.5,"y":-22.5,"e":1},{"x":7.0,"y":-30.9,"e":1},{"x":37.0,"y":-14.1,"e":1},{"x":52.0,"y":-0.9,"e":1},{"x":-11.7,"y":70.3,"e":1},{"x":31.4,"y":-36.6,"e":1},{"x":2.3,"y":-4.7,"e":1},{"x":34.2,"y":-21.6,"e":1},{"x":7.0,"y":-17.8,"e":1},{"x":9.8,"y":4.7,"e":1},{"x":-36.1,"y":24.4,"e":1},{"x":31.4,"y":17.8,"e":1},{"x":-2.3,"y":9.4,"e":1},{"x":-54.8,"y":12.2,"e":1},{"x":-39.8,"y":19.7,"e":1},{"x":23.9,"y":-45.9,"e":1},{"x":17.3,"y":-11.2,"e":1},{"x":-20.2,"y":63.8,"e":1},{"x":53.9,"y":-6.6,"e":1},{"x":38.0,"y":-32.8,"e":1},{"x":26.7,"y":18.8,"e":1},{"x":11.7,"y":4.7,"e":1},{"x":-3.3,"y":-39.4,"e":1},{"x":17.3,"y":27.2,"e":1},{"x":23.0,"y":-41.2,"e":1},{"x":-51.1,"y":-29.1,"e":1},{"x":-37.0,"y":27.2,"e":1},{"x":-25.8,"y":-60.9,"e":1},{"x":-19.2,"y":-1.9,"e":1},{"x":38.0,"y":14.1,"e":1},{"x":32.3,"y":-36.6,"e":1},{"x":30.5,"y":16.9,"e":1},{"x":-23.9,"y":-60.9,"e":1},{"x":-2.3,"y":-39.4,"e":1},{"x":36.1,"y":-16.9,"e":1},{"x":-19.2,"y":-0.9,"e":1},{"x":-45.5,"y":6.6,"e":1},{"x":47.3,"y":-15.9,"e":1},{"x":-13.6,"y":-25.3,"e":1},{"x":-33.3,"y":-56.2,"e":1},{"x":6.1,"y":16.9,"e":1},{"x":-34.2,"y":39.4,"e":1},{"x":-15.5,"y":-66.6,"e":1},{"x":-38.0,"y":-49.7,"e":1},{"x":-4.2,"y":-21.6,"e":1},{"x":-9.8,"y":18.8,"e":1},{"x":-44.5,"y":11.2,"e":1},{"x":12.7,"y":-22.5,"e":1},{"x":-2.3,"y":-24.4,"e":1},{"x":8.0,"y":51.6,"e":1},{"x":-26.7,"y":51.6,"e":1},{"x":17.3,"y":25.3,"e":1},{"x":-43.6,"y":12.2,"e":1},{"x":18.3,"y":-48.8,"e":1},{"x":35.2,"y":-36.6,"e":1},{"x":-6.1,"y":45.0,"e":1},{"x":-27.7,"y":8.4,"e":1},{"x":-10.8,"y":71.2,"e":1},{"x":-15.5,"y":66.6,"e":1},{"x":9.8,"y":-21.6,"e":1},{"x":36.1,"y":-7.5,"e":1},{"x":1.4,"y":-72.2,"e":1},{"x":-42.7,"y":16.9,"e":1},{"x":-22.0,"y":58.1,"e":1},{"x":23.9,"y":19.7,"e":1},{"x":-0.5,"y":-41.2,"e":1},{"x":54.8,"y":-11.2,"e":1},{"x":-35.2,"y":30.9,"e":1},{"x":-48.3,"y":-33.8,"e":1},{"x":-13.6,"y":-28.1,"e":1},{"x":-39.8,"y":-43.1,"e":1},{"x":10.8,"y":-22.5,"e":1},{"x":24.8,"y":-39.4,"e":1},{"x":-18.3,"y":61.9,"e":1},{"x":-57.7,"y":-6.6,"e":1},{"x":-9.8,"y":-5.6,"e":1},{"x":-49.2,"y":-30.9,"e":1},{"x":-0.5,"y":-26.2,"e":1},{"x":-16.4,"y":10.3,"e":1},{"x":17.3,"y":-15.0,"e":1},{"x":33.3,"y":-4.7,"e":1},{"x":46.4,"y":-18.8,"e":1},{"x":-26.7,"y":-60.0,"e":1},{"x":-52.0,"y":-25.3,"e":1},{"x":-29.5,"y":8.4,"e":1},{"x":33.3,"y":23.4,"e":1},{"x":-8.9,"y":-13.1,"e":1},{"x":19.2,"y":27.2,"e":1},{"x":-7.0,"y":-35.6,"e":1},{"x":19.2,"y":-11.2,"e":1},{"x":-8.0,"y":-34.7,"e":1},{"x":-12.7,"y":-28.1,"e":1},{"x":-11.7,"y":-31.9,"e":1},{"x":6.1,"y":1.9,"e":1},{"x":-7.0,"y":43.1,"e":1},{"x":53.9,"y":-10.3,"e":1},{"x":-39.8,"y":22.5,"e":1},{"x":5.2,"y":-17.8,"e":1},{"x":-52.0,"y":-28.1,"e":1},{"x":-31.4,"y":5.6,"e":1},{"x":-18.3,"y":4.7,"e":1},{"x":-15.5,"y":12.2,"e":1},{"x":-24.8,"y":-59.1,"e":1},{"x":-2.3,"y":-25.3,"e":1},{"x":-10.8,"y":44.1,"e":1},{"x":-54.8,"y":15.0,"e":1},{"x":-7.0,"y":-69.4,"e":1},{"x":-48.3,"y":-31.9,"e":1},{"x":51.1,"y":0.9,"e":1},{"x":-43.6,"y":15.0,"e":1},{"x":25.8,"y":-45.9,"e":1},{"x":4.2,"y":48.8,"e":1},{"x":-8.9,"y":17.8,"e":1},{"x":52.0,"y":-25.3,"e":1},{"x":24.8,"y":3.8,"e":1},{"x":13.6,"y":-21.6,"e":1},{"x":5.2,"y":0.9,"e":1},{"x":-3.3,"y":-38.4,"e":1},{"x":-16.4,"y":66.6,"e":1},{"x":12.7,"y":7.5,"e":1},{"x":-16.4,"y":-65.6,"e":1},{"x":-16.4,"y":-67.5,"e":1},{"x":-8.9,"y":-12.2,"e":1},{"x":-20.2,"y":60.9,"e":1},{"x":-12.7,"y":-66.6,"e":1},{"x":-35.2,"y":35.6,"e":1},{"x":-16.4,"y":-66.6,"e":1},{"x":-37.0,"y":-51.6,"e":1},{"x":-51.1,"y":-25.3,"e":1},{"x":-5.2,"y":8.4,"e":1},{"x":-57.7,"y":-4.7,"e":1},{"x":1.4,"y":-30.0,"e":1},{"x":32.3,"y":-24.4,"e":1},{"x":-3.3,"y":22.5,"e":0},{"x":-37.0,"y":16.9,"e":0},{"x":-51.1,"y":7.5,"e":0},{"x":-38.9,"y":-35.6,"e":0},{"x":-15.5,"y":-64.7,"e":0},{"x":-23.9,"y":53.4,"e":0},{"x":-36.1,"y":-0.9,"e":0},{"x":-8.9,"y":28.1,"e":0},{"x":1.4,"y":-62.8,"e":0},{"x":-46.4,"y":-16.9,"e":0},{"x":-40.8,"y":-32.8,"e":0},{"x":-19.2,"y":-61.9,"e":0},{"x":-46.4,"y":-3.8,"e":0},{"x":-12.7,"y":36.6,"e":0},{"x":-8.0,"y":-32.8,"e":0},{"x":-17.3,"y":42.2,"e":0},{"x":8.0,"y":0.9,"e":0},{"x":-22.0,"y":32.8,"e":0},{"x":-41.7,"y":-7.5,"e":0},{"x":-1.4,"y":-64.7,"e":0},{"x":-53.0,"y":-9.4,"e":0},{"x":-42.7,"y":-28.1,"e":0},{"x":-47.3,"y":2.8,"e":0},{"x":-8.0,"y":36.6,"e":0},{"x":-33.3,"y":-50.6,"e":0},{"x":54.8,"y":-17.8,"e":0},{"x":-22.0,"y":43.1,"e":0},{"x":1.4,"y":41.2,"e":0},{"x":-21.1,"y":40.3,"e":0},{"x":15.5,"y":-20.6,"e":0},{"x":3.3,"y":40.3,"e":0},{"x":-20.2,"y":26.2,"e":0},{"x":-30.5,"y":-39.4,"e":0},{"x":-7.0,"y":-14.1,"e":0},{"x":-27.7,"y":43.1,"e":0},{"x":-37.0,"y":-12.2,"e":0},{"x":22.0,"y":26.2,"e":0},{"x":3.3,"y":-66.6,"e":0},{"x":-44.5,"y":-19.7,"e":0},{"x":-8.9,"y":-63.8,"e":0},{"x":-28.6,"y":-17.8,"e":0},{"x":-40.8,"y":-17.8,"e":0},{"x":-35.2,"y":-36.6,"e":0},{"x":7.0,"y":-1.9,"e":0},{"x":-15.5,"y":-47.8,"e":0},{"x":-41.7,"y":-30.9,"e":0},{"x":-1.4,"y":41.2,"e":0},{"x":-23.9,"y":37.5,"e":0},{"x":-26.7,"y":26.2,"e":0},{"x":-21.1,"y":-49.7,"e":0},{"x":-43.6,"y":-9.4,"e":0},{"x":15.5,"y":5.6,"e":0},{"x":-27.7,"y":-55.3,"e":0},{"x":-53.0,"y":-8.4,"e":0},{"x":-28.6,"y":35.6,"e":0},{"x":-10.8,"y":-63.8,"e":0},{"x":-23.9,"y":35.6,"e":0},{"x":-23.0,"y":30.9,"e":0},{"x":-15.5,"y":36.6,"e":0},{"x":-17.3,"y":-53.4,"e":0},{"x":-26.7,"y":-35.6,"e":0},{"x":-8.9,"y":67.5,"e":0},{"x":-22.0,"y":21.6,"e":0},{"x":-17.3,"y":39.4,"e":0},{"x":-16.4,"y":-60.0,"e":0},{"x":-24.8,"y":46.9,"e":0},{"x":33.3,"y":18.8,"e":0},{"x":-47.3,"y":-13.1,"e":0},{"x":-29.5,"y":29.1,"e":0},{"x":-53.0,"y":-4.7,"e":0},{"x":-38.9,"y":-17.8,"e":0},{"x":-24.8,"y":30.9,"e":0},{"x":4.2,"y":45.0,"e":0},{"x":-23.9,"y":39.4,"e":0},{"x":-47.3,"y":-19.7,"e":0},{"x":-53.9,"y":-4.7,"e":0},{"x":-53.0,"y":-10.3,"e":0},{"x":-54.8,"y":-0.9,"e":0},{"x":-20.2,"y":58.1,"e":0},{"x":-42.7,"y":-29.1,"e":0},{"x":0.5,"y":43.1,"e":0},{"x":-28.6,"y":34.7,"e":0},{"x":-4.2,"y":-69.4,"e":0},{"x":-35.2,"y":-43.1,"e":0},{"x":-28.6,"y":-33.8,"e":0},{"x":8.0,"y":45.0,"e":0},{"x":-29.5,"y":32.8,"e":0},{"x":-36.1,"y":-13.1,"e":0},{"x":-34.2,"y":-8.4,"e":0},{"x":4.2,"y":-66.6,"e":0},{"x":-19.2,"y":-51.6,"e":0},{"x":-31.4,"y":31.9,"e":0},{"x":-16.4,"y":61.9,"e":0},{"x":-33.3,"y":9.4,"e":0},{"x":-11.7,"y":-57.2,"e":0},{"x":-40.8,"y":-5.6,"e":0},{"x":-10.8,"y":66.6,"e":0},{"x":-7.0,"y":-48.8,"e":0},{"x":-15.5,"y":-39.4,"e":0},{"x":-28.6,"y":24.4,"e":0},{"x":-23.0,"y":-37.5,"e":0},{"x":-50.2,"y":-25.3,"e":0},{"x":-8.0,"y":-49.7,"e":0},{"x":-4.2,"y":39.4,"e":0},{"x":-8.9,"y":-58.1,"e":0},{"x":-32.3,"y":-43.1,"e":0},{"x":-26.7,"y":28.1,"e":0},{"x":-17.3,"y":-57.2,"e":0},{"x":-53.0,"y":-6.6,"e":0},{"x":-10.8,"y":15.0,"e":0},{"x":-20.2,"y":-50.6,"e":0},{"x":-30.5,"y":-26.2,"e":0},{"x":-9.8,"y":-66.6,"e":0},{"x":-19.2,"y":30.0,"e":0},{"x":-28.6,"y":31.9,"e":0},{"x":6.1,"y":-2.8,"e":0},{"x":-52.0,"y":-10.3,"e":0},{"x":-32.3,"y":-28.1,"e":0},{"x":21.1,"y":-20.6,"e":0},{"x":-21.1,"y":25.3,"e":0},{"x":-9.8,"y":68.4,"e":0},{"x":-12.7,"y":62.8,"e":0},{"x":-51.1,"y":-15.0,"e":0},{"x":-24.8,"y":-31.9,"e":0},{"x":47.3,"y":-18.8,"e":0},{"x":-32.3,"y":-3.8,"e":0},{"x":11.7,"y":51.6,"e":0},{"x":-38.9,"y":8.4,"e":0},{"x":1.4,"y":35.6,"e":0},{"x":-13.6,"y":-61.9,"e":0},{"x":-23.0,"y":-40.3,"e":0},{"x":-16.4,"y":-45.0,"e":0},{"x":-25.8,"y":-55.3,"e":0},{"x":-30.5,"y":35.6,"e":0},{"x":-38.9,"y":-38.4,"e":0},{"x":-47.3,"y":4.7,"e":0},{"x":-45.5,"y":-2.8,"e":0},{"x":53.0,"y":-26.2,"e":0},{"x":-12.7,"y":-57.2,"e":0},{"x":-33.3,"y":-22.5,"e":0},{"x":-8.9,"y":-45.9,"e":0},{"x":-32.3,"y":-52.5,"e":0},{"x":-23.9,"y":-45.9,"e":0},{"x":-38.9,"y":-2.8,"e":0},{"x":2.3,"y":-71.2,"e":0},{"x":-22.0,"y":-41.2,"e":0},{"x":-34.2,"y":11.2,"e":0},{"x":2.3,"y":-62.8,"e":0},{"x":-11.7,"y":30.0,"e":0},{"x":-31.4,"y":-13.1,"e":0},{"x":-5.2,"y":34.7,"e":0},{"x":-38.9,"y":3.8,"e":0},{"x":-22.0,"y":46.9,"e":0},{"x":-33.3,"y":-45.9,"e":0},{"x":-37.0,"y":-23.4,"e":0},{"x":-21.1,"y":35.6,"e":0},{"x":-22.0,"y":-56.2,"e":0},{"x":-8.0,"y":-68.4,"e":0},{"x":-9.8,"y":41.2,"e":0},{"x":-42.7,"y":-30.9,"e":0},{"x":-21.1,"y":-58.1,"e":0},{"x":-52.0,"y":1.9,"e":0},{"x":-50.2,"y":-10.3,"e":0},{"x":-25.8,"y":47.8,"e":0},{"x":-50.2,"y":9.4,"e":0},{"x":-13.6,"y":40.3,"e":0},{"x":-3.3,"y":37.5,"e":0},{"x":-1.4,"y":37.5,"e":0},{"x":-29.5,"y":-51.6,"e":0},{"x":-29.5,"y":-54.4,"e":0},{"x":-49.2,"y":0.0,"e":0},{"x":-28.6,"y":-37.5,"e":0},{"x":-12.7,"y":28.1,"e":0},{"x":8.0,"y":46.9,"e":0},{"x":-41.7,"y":-1.9,"e":0},{"x":-3.3,"y":21.6,"e":0},{"x":-33.3,"y":-29.1,"e":0},{"x":-26.7,"y":35.6,"e":0},{"x":-40.8,"y":2.8,"e":0},{"x":-18.3,"y":-55.3,"e":0},{"x":-5.2,"y":38.4,"e":0},{"x":-36.1,"y":-35.6,"e":0},{"x":-36.1,"y":-7.5,"e":0},{"x":-25.8,"y":43.1,"e":0},{"x":-27.7,"y":-34.7,"e":0},{"x":-43.6,"y":-35.6,"e":0},{"x":-31.4,"y":-11.2,"e":0},{"x":-43.6,"y":-7.5,"e":0},{"x":-25.8,"y":45.9,"e":0},{"x":-37.0,"y":18.8,"e":0},{"x":-21.1,"y":-57.2,"e":0},{"x":-8.0,"y":-62.8,"e":0},{"x":-6.1,"y":-54.4,"e":0},{"x":-27.7,"y":32.8,"e":0},{"x":-31.4,"y":-42.2,"e":0},{"x":-23.9,"y":27.2,"e":0},{"x":-49.2,"y":9.4,"e":0},{"x":-36.1,"y":-41.2,"e":0},{"x":5.2,"y":-13.1,"e":0},{"x":-11.7,"y":35.6,"e":0}];

// ═══════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════
const css = `
  @import url('https://fonts.cdnfonts.com/css/satoshi');
  @import url('https://fonts.cdnfonts.com/css/eina-01');
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,500;0,9..144,700;0,9..144,900;1,9..144,400&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Great+Vibes&display=swap');

  :root {
    --bg:#F9F4F0;--card:#FFFFFF;
    --brand:#5A6993;--brand-deep:#323B52;--brand-light:#A1B0D8;
    --brand-wash:rgba(90,105,147,.06);
    --sage:#7B8F8A;--sage-wash:rgba(123,143,138,.08);
    --peach:#E6A184;--peach-light:#FFD8C2;--peach-wash:rgba(230,161,132,.08);
    --ink:#2D364D;--ink-soft:#4A5568;--muted:#9C8474;
    --sand:#D6D2C4;--sand-light:#EBE7DF;--cloud:#F4F7F9;
    --font:'Satoshi','Eina 01','Plus Jakarta Sans',sans-serif;
    --font-display:'Fraunces',serif;
    --font-brand:'Eina 01','Satoshi','Plus Jakarta Sans',sans-serif;
    --font-script:'Angelica','Great Vibes',cursive;
    --r:16px;--r-md:14px;--r-lg:20px;--r-xl:28px;--r-full:9999px;
    --ease:.2s cubic-bezier(.4,0,.2,1);
    --ease-spring:.4s cubic-bezier(.22,.68,0,1.1);
    --sh-sm:0 1px 3px rgba(45,54,77,.04),0 2px 8px rgba(45,54,77,.04);
    --sh-md:0 2px 8px rgba(45,54,77,.05),0 8px 24px rgba(45,54,77,.06);
    --sh-lg:0 4px 12px rgba(45,54,77,.04),0 16px 48px rgba(45,54,77,.08);
    --sh-input:0 1px 4px rgba(45,54,77,.03);
  }
  .hh-dark {
    --bg:#151820;--card:#1e2230;
    --brand:#8ea4c8;--brand-deep:#a1b0d8;--brand-light:#6b7ea8;
    --brand-wash:rgba(142,164,200,.1);
    --sage:#8faaa3;--sage-wash:rgba(143,170,163,.1);
    --peach:#e8b09a;--peach-light:#3d2e28;--peach-wash:rgba(232,176,154,.08);
    --ink:#e0ddd8;--ink-soft:#b8b2aa;--muted:#9a9088;
    --sand:#4a4640;--sand-light:#2e2c28;--cloud:#1c2030;
    --sh-sm:0 1px 3px rgba(0,0,0,.2),0 2px 8px rgba(0,0,0,.15);
    --sh-md:0 2px 8px rgba(0,0,0,.18),0 8px 24px rgba(0,0,0,.2);
    --sh-lg:0 4px 12px rgba(0,0,0,.15),0 16px 48px rgba(0,0,0,.25);
    --sh-input:0 1px 4px rgba(0,0,0,.15);
  }
  .hh-root *,.hh-root *::before,.hh-root *::after{box-sizing:border-box;margin:0;padding:0}
  .hh-root{font-family:var(--font);min-height:100vh;min-height:100dvh;background:var(--bg);color:var(--ink);position:relative;overflow:hidden;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}

  /* ═══ SPLASH ═══ */
  .hh-splash{position:fixed;inset:0;z-index:100;overflow:hidden}
  .hh-splash canvas{position:absolute;inset:0}
  .hh-splash-ui{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;z-index:2}
  .hh-splash-logo{width:150px;height:auto;opacity:0;transform:scale(.88);filter:drop-shadow(0 0 50px rgba(255,255,255,.08));transition:opacity 1.4s cubic-bezier(.4,0,.2,1),transform 1.4s cubic-bezier(.22,.68,0,1.05)}
  .hh-splash-logo.v{opacity:1;transform:scale(1)}
  .hh-splash-logo.breathe{animation:splBreathe 5s ease-in-out infinite}
  @keyframes splBreathe{0%,100%{transform:scale(1) translateY(0)}50%{transform:scale(1.012) translateY(-3px)}}
  .hh-splash-pulse{position:absolute;width:10px;height:10px;border-radius:50%;border:1.5px solid rgba(255,255,255,.12);opacity:0;pointer-events:none}
  .hh-splash-pulse.go{animation:splPulse 1.8s cubic-bezier(.22,.68,0,1) forwards}
  .hh-splash-pulse.go2{animation:splPulse 1.8s cubic-bezier(.22,.68,0,1) .25s forwards}
  @keyframes splPulse{0%{opacity:.35;transform:scale(1)}100%{opacity:0;transform:scale(45)}}
  .hh-splash-name{font-family:var(--font-brand);font-size:3rem;font-weight:700;color:rgba(255,255,255,.92);letter-spacing:-.04em;margin-top:30px;opacity:0;transform:translateY(26px) scale(.97);transition:opacity .9s cubic-bezier(.22,.68,0,1.05),transform .9s cubic-bezier(.22,.68,0,1.05)}
  .hh-splash-name.v{opacity:1;transform:translateY(0) scale(1)}
  .hh-splash-name span{font-weight:300;color:rgba(255,255,255,.28)}
  .hh-splash-line{width:0;height:1px;margin:14px auto 0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.15),transparent);transition:width 1.2s cubic-bezier(.4,0,.2,1)}
  .hh-splash-line.v{width:200px}
  .hh-splash-tag{font-family:var(--font-script);font-size:1.5rem;color:rgba(255,255,255,.3);margin-top:12px;opacity:0;transform:translateY(10px);transition:opacity 1s ease,transform 1s ease}
  .hh-splash-tag.v{opacity:1;transform:translateY(0)}
  .hh-splash-ui.exit{transition:opacity 1.2s cubic-bezier(.4,0,.2,1),transform 1.2s cubic-bezier(.4,0,.2,1),filter 1s ease;opacity:0;transform:scale(1.05);filter:blur(10px)}

  /* ═══ PAGE ═══ */
  .hh-page{min-height:100vh;min-height:100dvh;display:flex;position:relative;z-index:1;animation:pageIn .6s ease both}
  @keyframes pageIn{from{opacity:0}to{opacity:1}}
  .hh-page::before{content:'';position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(ellipse at 20% 0%,var(--brand-wash) 0%,transparent 50%),radial-gradient(ellipse at 80% 100%,var(--peach-wash) 0%,transparent 50%)}

  /* ═══ DESKTOP HERO ═══ */
  .hh-hero{flex:1;display:flex;flex-direction:column;justify-content:center;padding:60px 56px;position:relative;z-index:1}
  .hh-hero::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(160deg,rgba(90,105,147,.03),rgba(230,161,132,.03))}
  .hh-hero-brand{display:inline-flex;align-items:center;gap:12px;font-family:var(--font-brand);font-size:1.15rem;font-weight:700;color:var(--brand);letter-spacing:-.02em;margin-bottom:48px}
  .hh-hero-brand img{width:34px;height:auto;opacity:.85}
  .hh-hero h1{font-family:var(--font-display);font-size:clamp(2rem,3.4vw,2.8rem);font-weight:700;line-height:1.15;letter-spacing:-.03em;color:var(--ink);margin-bottom:16px}
  .hh-hero h1 em{font-style:italic;color:var(--brand)}
  .hh-hero-sub{font-size:.88rem;color:var(--muted);line-height:1.75;max-width:360px;margin-bottom:36px}
  .hh-feats{display:flex;flex-direction:column;gap:12px;margin-bottom:36px}
  .hh-feat{display:flex;align-items:center;gap:13px;font-size:.84rem;color:var(--ink-soft);font-weight:500}
  .hh-feat-i{width:36px;height:36px;flex-shrink:0;border-radius:10px;background:var(--cloud);border:1px solid var(--sand-light);display:flex;align-items:center;justify-content:center;font-size:.95rem;transition:transform .2s ease}
  .hh-feat:hover .hh-feat-i{transform:scale(1.06) rotate(-2deg)}
  .hh-testi{display:flex;align-items:flex-start;gap:14px;background:var(--card);border:1px solid var(--sand-light);border-radius:var(--r-lg);padding:16px 20px;box-shadow:var(--sh-sm);max-width:360px}
  .hh-testi-av{width:42px;height:42px;flex-shrink:0;border-radius:50%;background:linear-gradient(135deg,var(--cloud),var(--peach-wash));border:1.5px solid var(--sand-light);display:flex;align-items:center;justify-content:center;font-size:1.2rem}
  .hh-testi-t{font-size:.8rem;color:var(--muted);font-style:italic;line-height:1.6}
  .hh-testi-n{font-size:.7rem;color:var(--sand);font-style:normal;margin-top:4px}

  /* ═══ FORM PANEL ═══ */
  .hh-fpanel{width:100%;max-width:460px;min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:40px 36px;position:relative;z-index:1;background:var(--card);border-left:1px solid var(--sand-light)}
  .hh-finner{width:100%;max-width:360px}

  /* ═══ MOBILE ═══ */
  .hh-mob{display:none;padding:0 24px;padding-top:calc(16px + env(safe-area-inset-top,0))}
  .hh-mob-head{text-align:center;padding:24px 0 4px}
  .hh-mob-logo{width:54px;height:auto;margin-bottom:10px;filter:drop-shadow(0 3px 10px rgba(90,105,147,.12));animation:mobLogoIn .7s var(--ease-spring) both}
  @keyframes mobLogoIn{from{opacity:0;transform:scale(.75) translateY(10px)}to{opacity:1;transform:scale(1) translateY(0)}}
  .hh-mob-name{font-family:var(--font-brand);font-size:1.2rem;font-weight:700;color:var(--brand);letter-spacing:-.02em;animation:mobFadeUp .5s var(--ease-spring) .1s both}
  .hh-mob-tag{font-family:var(--font-script);font-size:1.1rem;color:var(--muted);margin-top:1px;animation:mobFadeUp .5s var(--ease-spring) .18s both}
  @keyframes mobFadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
  .hh-mob-card{background:var(--card);border-radius:var(--r-xl);padding:24px 22px 26px;margin-top:16px;box-shadow:var(--sh-lg);border:1px solid var(--sand-light);animation:mobCardIn .5s var(--ease-spring) .12s both}
  @keyframes mobCardIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}

  /* ═══ SHARED FORM ═══ */
  .hh-panel{animation:panelIn .5s var(--ease-spring) both}
  @keyframes panelIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
  .hh-greeting{font-family:var(--font-display);font-size:1.45rem;font-weight:700;color:var(--ink);letter-spacing:-.02em;line-height:1.2;margin-bottom:3px}
  .hh-breath{font-size:.76rem;color:var(--brand-light);font-weight:500;margin-bottom:16px;font-style:italic;opacity:.85}
  .hh-gsub{font-size:.8rem;color:var(--muted);margin-bottom:20px;line-height:1.5}
  .hh-gsub button{all:unset;color:var(--brand);font-weight:700;cursor:pointer;border-bottom:1.5px solid transparent;transition:border-color var(--ease)}
  .hh-gsub button:hover{border-color:var(--brand)}

  .hh-steps{display:flex;gap:5px;margin-bottom:24px}
  .hh-step{flex:1;height:3px;border-radius:var(--r-full);background:var(--sand-light);transition:background .3s ease}
  .hh-step.on{background:var(--brand)}

  .hh-field{margin-bottom:12px}
  .hh-label{display:block;font-size:.66rem;font-weight:700;color:var(--muted);margin-bottom:5px;text-transform:uppercase;letter-spacing:.1em}
  .hh-iw{position:relative}
  .hh-input{width:100%;padding:12px 14px;font-family:var(--font);font-size:.86rem;font-weight:500;background:var(--cloud);color:var(--ink);border:1.5px solid var(--sand-light);border-radius:13px;outline:none;box-shadow:var(--sh-input);transition:border-color .25s ease,box-shadow .25s ease,background .25s ease}
  .hh-input::placeholder{color:var(--sand);font-weight:400}
  .hh-input:focus{border-color:var(--brand-light);background:var(--card);box-shadow:0 0 0 4px var(--brand-wash),0 0 16px rgba(90,105,147,.06),var(--sh-input)}
  .hh-input.has-eye{padding-right:46px}
  .hh-input.err{border-color:#dc2626;box-shadow:0 0 0 3px rgba(220,38,38,.08)}
  .hh-eye{position:absolute;right:3px;top:50%;transform:translateY(-50%);width:38px;height:38px;background:none;border:none;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--sand);transition:color var(--ease),background var(--ease);outline:none}
  .hh-eye:hover{color:var(--muted);background:var(--cloud)}
  .hh-eye:active{transform:translateY(-50%) scale(.92)}
  .hh-eye svg{width:17px;height:17px;display:block}
  .hh-ferr{font-size:.74rem;color:#dc2626;margin-top:4px;display:flex;align-items:center;gap:4px;font-weight:600}
  .hh-str-bars{display:flex;gap:4px;margin-top:6px}
  .hh-sbar{flex:1;height:3px;border-radius:var(--r-full);background:var(--sand-light);transition:background .3s}
  .hh-sbar.w{background:#ef4444}.hh-sbar.f{background:var(--peach)}.hh-sbar.s{background:var(--sage)}
  .hh-str-label{font-size:.7rem;color:var(--muted);margin-top:3px;font-weight:600}
  .hh-forgot{display:flex;justify-content:flex-end;margin-top:-2px;margin-bottom:14px}
  .hh-forgot button{all:unset;font-size:.74rem;color:var(--brand);cursor:pointer;font-weight:600;transition:color var(--ease)}
  .hh-forgot button:hover{text-decoration:underline}

  /* Buttons */
  .hh-btn{width:100%;padding:13px;background:var(--brand);color:#fff;border:none;border-radius:13px;font-family:var(--font);font-weight:700;font-size:.86rem;cursor:pointer;letter-spacing:.01em;box-shadow:0 2px 6px rgba(90,105,147,.18),0 4px 16px rgba(90,105,147,.12);transition:all .2s ease;display:flex;align-items:center;justify-content:center;gap:8px;position:relative;overflow:hidden;-webkit-tap-highlight-color:transparent}
  .hh-btn::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.1) 0%,transparent 50%);pointer-events:none}
  .hh-btn:hover:not(:disabled){background:#4d5c84;transform:translateY(-1px);box-shadow:0 3px 10px rgba(90,105,147,.22),0 6px 24px rgba(90,105,147,.15)}
  .hh-btn:active:not(:disabled){transform:translateY(0) scale(.975)}
  .hh-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
  .hh-ghost{display:flex;align-items:center;justify-content:center;width:100%;padding:12px;margin-top:10px;border:1.5px solid var(--sand-light);border-radius:13px;background:none;font-family:var(--font);font-size:.84rem;font-weight:600;color:var(--muted);cursor:pointer;transition:all var(--ease);-webkit-tap-highlight-color:transparent}
  .hh-ghost:hover{border-color:var(--sand);color:var(--ink);background:var(--cloud)}
  .hh-ghost:active{transform:scale(.975)}
  .hh-social{text-align:center;font-size:.68rem;color:var(--sand);margin-top:8px;font-weight:500}
  .hh-divider{display:flex;align-items:center;gap:14px;margin:16px 0;color:var(--sand);font-size:.68rem;font-weight:600;text-transform:uppercase;letter-spacing:.08em}
  .hh-divider::before,.hh-divider::after{content:'';flex:1;height:1px;background:var(--sand-light)}
  .hh-mentor-btn{width:100%;padding:12px;background:var(--card);color:var(--sage);border:1.5px solid var(--sand-light);border-radius:13px;font-family:var(--font);font-weight:700;font-size:.82rem;cursor:pointer;box-shadow:var(--sh-sm);transition:all .2s ease;display:flex;align-items:center;justify-content:center;gap:9px;-webkit-tap-highlight-color:transparent}
  .hh-mentor-btn:hover:not(:disabled){border-color:var(--sage);background:var(--sage-wash);box-shadow:var(--sh-md);transform:translateY(-1px)}
  .hh-mentor-btn:active:not(:disabled){transform:translateY(0) scale(.975)}
  .hh-mentor-btn:disabled{opacity:.45;cursor:not-allowed}
  .hh-mentor-btn .mi{width:26px;height:26px;border-radius:7px;background:var(--sage-wash);display:flex;align-items:center;justify-content:center;font-size:.75rem}
  .hh-mentor-note{text-align:center;font-size:.68rem;color:var(--sand);margin-top:6px}
  .hh-mentor-note button{all:unset;color:var(--sage);font-weight:700;cursor:pointer}
  .hh-mentor-note button:hover{text-decoration:underline}

  /* Privacy checkbox */
  .hh-privacy{display:flex;align-items:flex-start;gap:10px;margin-top:8px;margin-bottom:14px}
  .hh-privacy input{margin-top:3px;cursor:pointer;accent-color:var(--brand);width:16px;height:16px;flex-shrink:0}
  .hh-privacy label{font-size:.76rem;color:var(--muted);cursor:pointer;line-height:1.4}
  .hh-privacy label span{color:var(--brand);font-weight:700;text-decoration:underline;cursor:pointer}

  /* Trust */
  .hh-trust{display:flex;justify-content:center;gap:6px;margin-top:16px;flex-wrap:wrap;animation:mobFadeUp .4s ease .25s both}
  .hh-trust-item{display:flex;align-items:center;gap:4px;font-size:.62rem;color:var(--muted);font-weight:600;padding:4px 10px;background:var(--cloud);border:1px solid var(--sand-light);border-radius:var(--r-full);white-space:nowrap}
  .hh-trust-item span{font-size:.72rem;line-height:1}

  /* Footer */
  .hh-foot{text-align:center;margin-top:14px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0))}
  .hh-foot-line{font-size:.66rem;color:var(--sand);line-height:1.7}
  .hh-foot-heart{font-size:.72rem;color:var(--peach);margin-top:2px;display:block}
  .hh-fnote{margin-top:20px;text-align:center;font-size:.72rem;color:var(--sand);line-height:1.6}
  .hh-fnote span{color:var(--brand);cursor:pointer;font-weight:600}
  .hh-fnote span:hover{text-decoration:underline}

  /* Alerts */
  .hh-alert{padding:11px 13px;border-radius:12px;font-size:.82rem;line-height:1.5;margin-top:12px;display:flex;align-items:flex-start;gap:8px;font-weight:500;animation:alertIn .25s ease}
  @keyframes alertIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
  .hh-ai{flex-shrink:0}
  .hh-alert.error{background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.15);color:#b91c1c}
  .hh-dark .hh-alert.error{background:rgba(220,38,38,.1);border-color:rgba(220,38,38,.2);color:#f87171}
  .hh-alert.info{background:var(--sage-wash);border:1px solid rgba(123,143,138,.15);color:var(--sage)}
  .hh-alert.success{background:rgba(22,163,74,.06);border:1px solid rgba(22,163,74,.15);color:#166534}
  .hh-dark .hh-alert.success{background:rgba(22,163,74,.1);border-color:rgba(22,163,74,.2);color:#86efac}
  .hh-alert.warning{background:rgba(234,179,8,.06);border:1px solid rgba(234,179,8,.15);color:#92400e}
  .hh-dark .hh-alert.warning{background:rgba(234,179,8,.1);border-color:rgba(234,179,8,.2);color:#fbbf24}

  /* OTP */
  .hh-otp-wrap{display:flex;gap:8px;justify-content:center;margin:20px 0 8px}
  .hh-otp-digit{width:46px;height:54px;text-align:center;font-size:1.4rem;font-weight:700;font-family:var(--font-display);color:var(--ink);background:var(--cloud);border:2px solid var(--sand-light);border-radius:12px;outline:none;transition:border-color .2s,box-shadow .2s,background .2s;caret-color:var(--brand)}
  .hh-otp-digit:focus{border-color:var(--brand-light);background:var(--card);box-shadow:0 0 0 3px var(--brand-wash)}
  .hh-otp-digit.filled{border-color:var(--brand);background:var(--brand-wash);color:var(--brand)}
  .hh-otp-digit.err{border-color:#dc2626;box-shadow:0 0 0 3px rgba(220,38,38,.08);animation:shake .35s ease}
  @keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}
  .hh-resend{text-align:center;font-size:.8rem;color:var(--muted);margin-bottom:18px;font-weight:500}
  .hh-resend button{all:unset;color:var(--brand);font-weight:700;cursor:pointer}
  .hh-resend button:hover{text-decoration:underline}
  .hh-email-chip{display:inline-flex;align-items:center;gap:6px;padding:5px 13px;background:var(--brand-wash);border-radius:var(--r-full);font-size:.82rem;color:var(--brand);font-weight:700;word-break:break-all;margin-bottom:18px}
  .hh-sent{text-align:center}
  .hh-sent-icon{width:70px;height:70px;border-radius:50%;background:var(--sage-wash);border:1.5px solid rgba(123,143,138,.15);display:flex;align-items:center;justify-content:center;font-size:1.8rem;margin:0 auto 18px;animation:bounceIn .45s cubic-bezier(.22,.68,0,1.55) both .05s}
  @keyframes bounceIn{from{transform:scale(.3);opacity:0}to{transform:scale(1);opacity:1}}
  .hh-sent-email{display:inline-block;padding:4px 13px;background:var(--brand-wash);border-radius:var(--r-full);font-size:.82rem;color:var(--brand);font-weight:700;margin:8px 0 18px;word-break:break-all}
  .hh-steps-list{text-align:left;display:flex;flex-direction:column;gap:12px;margin-top:4px}
  .hh-step-row{display:flex;align-items:flex-start;gap:11px;font-size:.84rem;color:var(--muted);line-height:1.5}
  .hh-step-num{width:22px;height:22px;flex-shrink:0;border-radius:50%;background:var(--brand);color:#fff;font-size:.68rem;font-weight:800;display:flex;align-items:center;justify-content:center;margin-top:1px}

  /* Spinner */
  .hh-spin{width:15px;height:15px;flex-shrink:0;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:spin .6s linear infinite;display:inline-block}
  @keyframes spin{to{transform:rotate(360deg)}}

  /* Theme */
  .hh-theme{position:fixed;top:16px;right:16px;z-index:50;width:36px;height:36px;border-radius:12px;border:1.5px solid var(--sand-light);background:var(--card);color:var(--muted);font-size:.9rem;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all var(--ease);box-shadow:var(--sh-sm)}
  .hh-theme:hover{background:var(--cloud);color:var(--ink)}
  .hh-theme:active{transform:scale(.9)}

  /* ═══ RESPONSIVE ═══ */
  @media(max-width:860px){.hh-hero{display:none}.hh-fpanel{display:none}.hh-mob{display:block}.hh-page{flex-direction:column}.hh-theme{top:calc(10px + env(safe-area-inset-top,0));right:12px;width:32px;height:32px;font-size:.85rem}}
  @media(min-width:861px){.hh-mob{display:none!important}}
  @media(max-width:380px){.hh-mob{padding:0 18px;padding-top:calc(12px + env(safe-area-inset-top,0))}.hh-mob-card{padding:20px 18px 24px;border-radius:24px}.hh-greeting{font-size:1.3rem}.hh-mob-logo{width:48px}.hh-otp-digit{width:38px;height:46px;font-size:1.1rem}.hh-otp-wrap{gap:6px}.hh-splash-name{font-size:2.2rem}.hh-splash-tag{font-size:1.2rem}}
  @media(display-mode:standalone){.hh-root{padding-top:env(safe-area-inset-top,0)}.hh-mob{padding-bottom:calc(20px + env(safe-area-inset-bottom,0))}}
`;

// ─── SVG Eye Icons ─────────────────────────────────────────────
const EyeOpen = () => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>);
const EyeOff = () => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>);

// ─── Helpers ───────────────────────────────────────────────────
function pwStrength(pw) { if (!pw) return 0; let s = 0; if (pw.length >= 6) s++; if (pw.length >= 10) s++; if (/[A-Z]/.test(pw) && /[0-9!@#$%]/.test(pw)) s++; return s; }
function friendlyErr(code) { const m = { "auth/user-not-found":"No account found with this email address.", "auth/wrong-password":"Incorrect password. Please try again.", "auth/invalid-credential":"Incorrect email or password. Please try again.", "auth/email-already-in-use":"An account with this email already exists.", "auth/weak-password":"Password must be at least 6 characters.", "auth/invalid-email":"Please enter a valid email address.", "auth/too-many-requests":"Too many attempts. Please wait a moment and try again.", "auth/network-request-failed":"Network error. Please check your connection.", "auth/user-disabled":"This account has been disabled. Contact support." }; return m[code] || null; }

// ─── OTP Input ─────────────────────────────────────────────────
function OtpInput({ value, onChange, hasError }) {
  const DIGITS = 6;
  const r0=useRef(null),r1=useRef(null),r2=useRef(null),r3=useRef(null),r4=useRef(null),r5=useRef(null);
  const refs=[r0,r1,r2,r3,r4,r5];
  const slots=value.padEnd(DIGITS," ").split("").slice(0,DIGITS);
  const focus=(i)=>{if(i>=0&&i<DIGITS) refs[i].current?.focus()};
  const handleKeyDown=(i,e)=>{if(e.key==="Backspace"){e.preventDefault();if(slots[i].trim()){const n=slots.map((v,idx)=>idx===i?" ":v).join("");onChange(n.trimEnd().replace(/ /g,""));}else if(i>0){const n=slots.map((v,idx)=>idx===i-1?" ":v).join("");onChange(n.trimEnd().replace(/ /g,""));focus(i-1);}}else if(e.key==="ArrowLeft"){e.preventDefault();focus(i-1);}else if(e.key==="ArrowRight"){e.preventDefault();focus(i+1);}};
  const handleChange=(i,e)=>{const raw=e.target.value.replace(/\D/g,"");if(!raw)return;const arr=[...slots];raw.slice(0,DIGITS-i).split("").forEach((d,off)=>{if(i+off<DIGITS)arr[i+off]=d;});onChange(arr.join("").replace(/ /g,""));focus(Math.min(i+raw.length,DIGITS-1));};
  const handlePaste=(e)=>{e.preventDefault();const text=e.clipboardData.getData("text").replace(/\D/g,"").slice(0,DIGITS);if(!text)return;onChange(text);focus(Math.min(text.length,DIGITS-1));};
  return (<div className="hh-otp-wrap" onPaste={handlePaste}>{refs.map((ref,i)=>(<input key={i} ref={ref} className={`hh-otp-digit${slots[i]?.trim()?" filled":""}${hasError?" err":""}`} type="text" inputMode="numeric" maxLength={1} value={slots[i]?.trim()||""} autoFocus={i===0} autoComplete={i===0?"one-time-code":"off"} aria-label={`Digit ${i+1} of ${DIGITS}`} onChange={e=>handleChange(i,e)} onKeyDown={e=>handleKeyDown(i,e)}/>))}</div>);
}

// ═══════════════════════════════════════════════════════════════
// SPLASH CANVAS PARTICLE SYSTEM
// ═══════════════════════════════════════════════════════════════
function useSplashCanvas(canvasRef, onDone) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let W, H, cx, cy, animId, startTime = Date.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const BG = { r: 90, g: 105, b: 147 };
    const BG_DARK = { r: 48, g: 58, b: 92 };
    const T = { FORM:900, FORMED:3500, PULSE:3300, LOGO:3600, SCATTER:4000, NAME:4500, LINE:4900, TAG:5300, BREATHE:4200, EXIT:6500, GONE:7800 };
    const rev = { logo:0,name:0,line:0,tag:0,breathe:0,pulse:0,exit:0,gone:0 };

    function resize() { W=window.innerWidth; H=window.innerHeight; canvas.width=W*dpr; canvas.height=H*dpr; canvas.style.width=W+"px"; canvas.style.height=H+"px"; ctx.setTransform(dpr,0,0,dpr,0,0); cx=W/2; cy=H/2; }
    function noise(x,y,t) { return Math.sin(x*.011+t)*Math.cos(y*.011+t*.7)*.5+Math.sin(x*.017-t*.5)*Math.cos(y*.014+t*.3)*.3; }

    class P {
      constructor(i, lp) {
        this.i=i; this.isLogo=!!lp; this.isEdge=lp?.e===1;
        const a=Math.random()*Math.PI*2, d=300+Math.random()*Math.max(W,H)*.55;
        this.sx=cx+Math.cos(a)*d; this.sy=cy+Math.sin(a)*d;
        if(lp){this.lx=cx+lp.x;this.ly=cy+lp.y-12;}else{this.lx=cx;this.ly=cy;}
        this.or=this.isLogo?(80+Math.random()*75):(135+Math.random()*85);
        this.oa=Math.random()*Math.PI*2; this.os=(.08+Math.random()*.17)*(Math.random()>.5?1:-1);
        this.bs=this.isEdge?(1.6+Math.random()*1.3):this.isLogo?(.9+Math.random()*1.4):(.4+Math.random()*1);
        this.ma=this.isEdge?(.6+Math.random()*.35):this.isLogo?(.35+Math.random()*.4):(.06+Math.random()*.18);
        this.a=0; this.size=this.bs;
        this.cr0={r:190+Math.random()*30,g:200+Math.random()*25,b:235+Math.random()*15};
        this.cr1={r:255,g:255,b:255}; this.cr={...this.cr0};
        this.fd=Math.random()*1500; this.sd=Math.random()*500;
        this.x=this.sx; this.y=this.sy; this.trail=[]; this.tl=this.isEdge?5:this.isLogo?3:2;
        this.evx=(Math.random()-.5)*6; this.evy=(Math.random()-.5)*6;
      }
      update(t) {
        const fe=t-T.FORM-this.fd, fd=T.FORMED-T.FORM, se=t-T.SCATTER-this.sd;
        if(t<T.FORM){const dr=noise(this.sx,this.sy,t*.0007)*20;this.x=this.sx+dr;this.y=this.sy+dr;this.a=this.ma*.05;this.size=this.bs*.35;this.cr={...this.cr0};}
        else if(t<T.SCATTER){if(fe<0){this.a=this.ma*.08;return;}const p=Math.min(fe/fd,1),e=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;this.x=this.sx+(this.lx-this.sx)*e;this.y=this.sy+(this.ly-this.sy)*e;if(p>.9){const s=(p-.9)/.1,w=noise(this.i*10,this.i*7,t*.003)*(1.8*(1-s));this.x+=w;this.y+=w;}const cp=Math.min(p*1.2,1),ce=1-Math.pow(1-cp,2);this.cr.r=this.cr0.r+(this.cr1.r-this.cr0.r)*ce;this.cr.g=this.cr0.g+(this.cr1.g-this.cr0.g)*ce;this.cr.b=this.cr0.b+(this.cr1.b-this.cr0.b)*ce;this.a=this.ma*(.06+e*.94);if(p>.8&&p<.96)this.a=Math.min(this.a*1.35,1);this.size=this.bs*(.45+e*.55);}
        else if(t<T.EXIT){if(se<0){this.x=this.lx;this.y=this.ly;return;}const sp=Math.min(se/1200,1),e=1-Math.pow(1-sp,3);this.oa+=this.os*.016;const w=Math.sin(t*.001+this.i)*4,tx=cx+Math.cos(this.oa)*(this.or+w),ty=cy+Math.sin(this.oa)*(this.or+w)-12;this.x=this.lx+(tx-this.lx)*e;this.y=this.ly+(ty-this.ly)*e;this.a=this.ma*(.35+Math.sin(t*.002+this.i)*.12);this.size=this.bs*.65;const cf=.25;this.cr.r=this.cr1.r+(this.cr0.r-this.cr1.r)*cf;this.cr.g=this.cr1.g+(this.cr0.g-this.cr1.g)*cf;this.cr.b=this.cr1.b+(this.cr0.b-this.cr1.b)*cf;}
        else{this.x+=this.evx;this.y+=this.evy;this.a*=.96;this.size*=.997;}
        this.trail.unshift({x:this.x,y:this.y,a:this.a});if(this.trail.length>this.tl)this.trail.pop();
      }
      draw() {
        if(this.a<.005)return;const c=`${Math.round(this.cr.r)},${Math.round(this.cr.g)},${Math.round(this.cr.b)}`;
        for(let i=1;i<this.trail.length;i++){const ta=this.trail[i].a*(1-i/this.trail.length)*.2;if(ta<.003)continue;ctx.beginPath();ctx.arc(this.trail[i].x,this.trail[i].y,this.size*.4,0,Math.PI*2);ctx.fillStyle=`rgba(${c},${ta})`;ctx.fill();}
        ctx.beginPath();ctx.arc(this.x,this.y,this.size,0,Math.PI*2);ctx.fillStyle=`rgba(${c},${this.a})`;ctx.fill();
        if(this.size>1.1&&this.a>.1){ctx.beginPath();ctx.arc(this.x,this.y,this.size*4,0,Math.PI*2);ctx.fillStyle=`rgba(${c},${this.a*.035})`;ctx.fill();}
      }
    }

    let particles = [];
    function init() { particles=[]; LOGO_POINTS.forEach((pt,i)=>particles.push(new P(i,pt))); for(let i=0;i<90;i++)particles.push(new P(LOGO_POINTS.length+i,null)); }
    function drawBg(t) {
      const p1=Math.min(t/3000,1),e1=1-Math.pow(1-p1,2.5);
      const r=Math.round(BG_DARK.r+(BG.r-BG_DARK.r)*e1),g=Math.round(BG_DARK.g+(BG.g-BG_DARK.g)*e1),b=Math.round(BG_DARK.b+(BG.b-BG_DARK.b)*e1);
      ctx.fillStyle=`rgb(${r},${g},${b})`;ctx.fillRect(0,0,W,H);
      const gi=e1*.08;const grd=ctx.createRadialGradient(cx,cy-12,0,cx,cy-12,420);grd.addColorStop(0,`rgba(130,148,190,${gi})`);grd.addColorStop(.4,`rgba(110,128,170,${gi*.4})`);grd.addColorStop(1,"transparent");ctx.fillStyle=grd;ctx.fillRect(0,0,W,H);
      if(t>T.FORM&&t<T.SCATTER+600){const fp=Math.min((t-T.FORM)/(T.FORMED-T.FORM),1),fo=t>T.SCATTER?Math.max(1-(t-T.SCATTER)/600,0):1,w=fp*fo*.05;const wg=ctx.createRadialGradient(cx,cy-12,0,cx,cy-12,200);wg.addColorStop(0,`rgba(255,255,255,${w})`);wg.addColorStop(.5,`rgba(230,220,195,${w*.25})`);wg.addColorStop(1,"transparent");ctx.fillStyle=wg;ctx.fillRect(0,0,W,H);}
      const v=ctx.createRadialGradient(cx,cy,Math.min(W,H)*.4,cx,cy,Math.max(W,H)*.72);v.addColorStop(0,"transparent");v.addColorStop(1,`rgba(35,42,65,${.3+e1*.08})`);ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
    }
    function drawConns(t) {
      if(t<T.FORM+2000||t>T.SCATTER+200)return;const fi=Math.min((t-T.FORM-2000)/700,1),fo=t>T.SCATTER?Math.max(1-(t-T.SCATTER)/200,0):1,intensity=fi*fo;if(intensity<.01)return;
      for(let i=0;i<LOGO_POINTS.length;i+=2){for(let j=i+1;j<LOGO_POINTS.length;j+=2){const dx=particles[i].x-particles[j].x,dy=particles[i].y-particles[j].y,d=Math.sqrt(dx*dx+dy*dy);if(d<28&&d>2){const a=(1-d/28)*.03*intensity;ctx.beginPath();ctx.moveTo(particles[i].x,particles[i].y);ctx.lineTo(particles[j].x,particles[j].y);ctx.strokeStyle=`rgba(255,255,255,${a})`;ctx.lineWidth=.35;ctx.stroke();}}}
    }
    function orch(t) {
      if(t>=T.PULSE&&!rev.pulse){rev.pulse=1;document.getElementById("spl-p1")?.classList.add("go");document.getElementById("spl-p2")?.classList.add("go","go2");}
      if(t>=T.LOGO&&!rev.logo){rev.logo=1;document.getElementById("spl-logo")?.classList.add("v");}
      if(t>=T.BREATHE&&!rev.breathe){rev.breathe=1;document.getElementById("spl-logo")?.classList.add("breathe");}
      if(t>=T.NAME&&!rev.name){rev.name=1;document.getElementById("spl-name")?.classList.add("v");}
      if(t>=T.LINE&&!rev.line){rev.line=1;document.getElementById("spl-line")?.classList.add("v");}
      if(t>=T.TAG&&!rev.tag){rev.tag=1;document.getElementById("spl-tag")?.classList.add("v");}
      if(t>=T.EXIT&&!rev.exit){rev.exit=1;document.getElementById("spl-ui")?.classList.add("exit");}
      if(t>=T.GONE&&!rev.gone){rev.gone=1;canvas.style.transition="opacity .8s ease";canvas.style.opacity="0";setTimeout(()=>{cancelAnimationFrame(animId);onDone();},800);}
    }
    function loop() { const t=Date.now()-startTime; drawBg(t); particles.forEach(p=>p.update(t)); drawConns(t); particles.forEach(p=>p.draw()); orch(t); animId=requestAnimationFrame(loop); }

    resize(); window.addEventListener("resize", resize); init(); loop();
    return () => { cancelAnimationFrame(animId); window.removeEventListener("resize", resize); };
  }, [canvasRef, onDone]);
}

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════
export default function Login() {
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const [splashDone, setSplashDone] = useState(false);
  const [dark, setDark] = useState(false);
  const [mode, setMode] = useState("login");
  const [loading, setLoad] = useState(false);
  const [alert, setAlert] = useState(null);
  const [ferr, setFerr] = useState({});
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showCf, setShowCf] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpErr, setOtpErr] = useState(false);
  const [resendSecs, setResendSecs] = useState(0);
  const timerRef = useRef(null);
  const [mentorLoading, setMentorLoad] = useState(false);

  const strength = pwStrength(password);
  const strClass = ["","w","f","s"][strength];
  const strLabel = ["","Weak","Fair","Strong"][strength];

  const handleSplashDone = useCallback(() => setSplashDone(true), []);
  useSplashCanvas(splashDone ? { current: null } : canvasRef, handleSplashDone);

  useEffect(() => { if (resendSecs <= 0) { clearInterval(timerRef.current); return; } timerRef.current = setInterval(() => setResendSecs(s => s - 1), 1000); return () => clearInterval(timerRef.current); }, [resendSecs]);

  const flash = (msg, type = "error") => setAlert({ msg, type });
  const clrFerr = (k) => setFerr(p => ({ ...p, [k]: "" }));
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const go = useCallback((m) => { setMode(m); setAlert(null); setFerr({}); setOtp(""); setOtpErr(false); setAgreedToPolicy(false); if (m==="login"||m==="forgot"||m==="sent") { setPassword(""); setConfirm(""); setShowPw(false); setShowCf(false); } }, []);
  const apiPost = async (path, body) => { const res = await fetch(`${API_BASE}${path}`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) }); const data = await res.json(); if (!res.ok || !data.success) throw new Error(data.message || "Request failed."); return data; };

  // ── AUTH HANDLERS (ALL LOGIC PRESERVED EXACTLY) ──
  const handleLogin = async (e) => { e.preventDefault(); if (!agreedToPolicy) return; const errs = {}; if (!email.trim()) errs.email="Email is required."; else if (!emailOk(email)) errs.email="Enter a valid email address."; if (!password) errs.pw="Password is required."; setFerr(errs); if (Object.keys(errs).length) return; setLoad(true); setAlert(null); try { const { user } = await signInWithEmailAndPassword(auth, email.trim(), password); const snap = await getDoc(doc(db, "users", user.uid)); navigate(snap.exists() && snap.data()?.profileCompleted ? "/dashboard" : "/welcome", { replace: true }); } catch (err) { flash(friendlyErr(err.code) || "Incorrect email or password."); } finally { setLoad(false); } };
  const handleMentorLogin = async (e) => { e.preventDefault(); const errs = {}; if (!email.trim()) errs.email="Email is required."; else if (!emailOk(email)) errs.email="Enter a valid email address."; if (!password) errs.pw="Password is required."; setFerr(errs); if (Object.keys(errs).length) return; setMentorLoad(true); setAlert(null); try { const { user } = await signInWithEmailAndPassword(auth, email.trim(), password); const { data: mentor } = await supabase.from("mentors").select("id, is_banned, ban_reason, bio, profile_photo_url").eq("email", user.email).maybeSingle(); if (mentor) { if (mentor.is_banned) { navigate("/mentordashboard", { replace: true }); return; } if (!mentor.bio || !mentor.profile_photo_url) { navigate("/mentor-profile-setup", { replace: true }); return; } navigate("/mentordashboard", { replace: true }); return; } const { data: application } = await supabase.from("mentor_applications").select("status").eq("email", user.email).order("created_at", { ascending: false }).limit(1).maybeSingle(); if (application) { const s = { pending:"⏳ Your application is under review. We'll notify you within 3–5 business days.", interview:"📞 You've been shortlisted! Check your email for interview details.", rejected:"❌ Your application was not approved this time. You may reapply after 6 months." }; flash(s[application.status] || "Application status unknown.", "warning"); return; } navigate("/mentor-verification", { replace: true }); } catch (err) { flash(friendlyErr(err.code) || "Incorrect email or password."); } finally { setMentorLoad(false); } };
  const handleRegisterStep1 = async (e) => { e.preventDefault(); if (!agreedToPolicy) return; const errs = {}; if (!email.trim()) errs.email="Email is required."; else if (!emailOk(email)) errs.email="Enter a valid email address."; if (!password) errs.pw="Password is required."; else if (password.length < 6) errs.pw="Must be at least 6 characters."; if (!confirm) errs.cf="Please confirm your password."; else if (confirm !== password) errs.cf="Passwords do not match."; setFerr(errs); if (Object.keys(errs).length) return; setLoad(true); setAlert(null); try { await apiPost("/api/auth/send-otp", { email: email.trim() }); go("verify-otp"); setResendSecs(60); } catch (err) { flash(err.message || "Failed to send verification code."); } finally { setLoad(false); } };
  const handleVerifyAndCreate = async (e) => { e.preventDefault(); if (otp.length < 6) { setOtpErr(true); flash("Please enter the complete 6-digit code."); return; } if (!password) { flash("Session expired — please go back and re-enter your details."); return; } setLoad(true); setAlert(null); setOtpErr(false); try { await apiPost("/api/auth/verify-otp", { email: email.trim(), otp }); await apiPost("/api/auth/check-verified", { email: email.trim() }); const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password); await setDoc(doc(db, "users", user.uid), { email: user.email, profileCompleted: false, emailVerified: true, createdAt: new Date().toISOString() }, { merge: true }); navigate("/welcome", { replace: true }); } catch (err) { if (err.message?.match(/code|otp|verif|incorrect|expired/i)) setOtpErr(true); flash(friendlyErr(err.code) || err.message || "Verification failed."); } finally { setLoad(false); } };
  const handleResendOtp = async () => { if (resendSecs > 0 || loading) return; setLoad(true); setAlert(null); setOtp(""); setOtpErr(false); try { await apiPost("/api/auth/send-otp", { email: email.trim() }); flash("New code sent — check your inbox 📬", "success"); setResendSecs(60); } catch (err) { flash(err.message || "Failed to resend code."); } finally { setLoad(false); } };
  const handleForgot = async (e) => { e.preventDefault(); const errs = {}; if (!email.trim()) errs.email="Email is required."; else if (!emailOk(email)) errs.email="Enter a valid email address."; setFerr(errs); if (Object.keys(errs).length) return; setLoad(true); setAlert(null); try { await sendPasswordResetEmail(auth, email.trim()); setMode("sent"); } catch (err) { if (err.code === "auth/user-not-found") setMode("sent"); else flash(friendlyErr(err.code) || "Failed to send reset email."); } finally { setLoad(false); } };

  const Eye = ({ show, toggle, label }) => (<button type="button" className="hh-eye" onClick={toggle} tabIndex={-1} aria-label={show ? `Hide ${label}` : `Show ${label}`}>{show ? <EyeOff /> : <EyeOpen />}</button>);

  const PrivacyCheckbox = ({ id }) => (
    <div className="hh-privacy">
      <input type="checkbox" id={id} checked={agreedToPolicy} onChange={e => setAgreedToPolicy(e.target.checked)} />
      <label htmlFor={id}>I have read and agree to the{" "}<span onClick={e => { e.preventDefault(); setShowPolicyModal(true); }}>Privacy Policy</span></label>
    </div>
  );

  // ── Form content (shared between desktop & mobile) ──
  const renderForm = (layoutPrefix) => (
    <>
      {mode === "login" && (
        <div className="hh-panel" key="login">
          <h2 className="hh-greeting">welcome back 👋</h2>
          <p className="hh-breath">take a breath. you're safe here.</p>
          <p className="hh-gsub">don't have an account? <button onClick={() => go("register")}>create one free</button></p>
          <form onSubmit={handleLogin} noValidate>
            <div className="hh-field"><label className="hh-label">Email</label><input className={`hh-input${ferr.email?" err":""}`} type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);clrFerr("email")}}/>{ferr.email&&<div className="hh-ferr">⚠ {ferr.email}</div>}</div>
            <div className="hh-field"><label className="hh-label">Password</label><div className="hh-iw"><input className={`hh-input has-eye${ferr.pw?" err":""}`} type={showPw?"text":"password"} autoComplete="current-password" placeholder="enter your password" value={password} onChange={e=>{setPassword(e.target.value);clrFerr("pw")}}/><Eye show={showPw} toggle={()=>setShowPw(v=>!v)} label="password"/></div>{ferr.pw&&<div className="hh-ferr">⚠ {ferr.pw}</div>}</div>
            <div className="hh-forgot"><button type="button" onClick={()=>go("forgot")}>forgot password?</button></div>
            <PrivacyCheckbox id={`login-privacy-${layoutPrefix}`} />
            <button className="hh-btn" type="submit" disabled={loading||!agreedToPolicy}>{loading?<><span className="hh-spin"/>signing in…</>:"sign in →"}</button>
          </form>
          <div className="hh-social">join a growing community 💚</div>
          <div className="hh-divider">or</div>
          <button type="button" className="hh-mentor-btn" onClick={handleMentorLogin} disabled={mentorLoading}>{mentorLoading?<><span className="hh-spin"/>checking…</>:<><div className="mi">💼</div>continue as mentor</>}</button>
          <p className="hh-mentor-note">not a mentor yet? <button onClick={()=>go("register")}>register first, then apply →</button></p>
          {alert&&<div className={`hh-alert ${alert.type}`}><span className="hh-ai">{alert.type==="error"?"⚠️":alert.type==="warning"?"⚠️":"✅"}</span>{alert.msg}</div>}
        </div>
      )}

      {mode === "register" && (
        <div className="hh-panel" key="register">
          <div className="hh-steps"><div className="hh-step on"/><div className="hh-step"/></div>
          <h2 className="hh-greeting">create account</h2>
          <p className="hh-breath">take a breath. you're safe here.</p>
          <p className="hh-gsub">already have an account? <button onClick={()=>go("login")}>sign in</button></p>
          <form onSubmit={handleRegisterStep1} noValidate>
            <div className="hh-field"><label className="hh-label">Email</label><input className={`hh-input${ferr.email?" err":""}`} type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);clrFerr("email")}}/>{ferr.email&&<div className="hh-ferr">⚠ {ferr.email}</div>}</div>
            <div className="hh-field"><label className="hh-label">Password</label><div className="hh-iw"><input className={`hh-input has-eye${ferr.pw?" err":""}`} type={showPw?"text":"password"} autoComplete="new-password" placeholder="min. 6 characters" value={password} onChange={e=>{setPassword(e.target.value);clrFerr("pw")}}/><Eye show={showPw} toggle={()=>setShowPw(v=>!v)} label="password"/></div>{password&&<><div className="hh-str-bars">{[1,2,3].map(n=><div key={n} className={`hh-sbar${strength>=n?" "+strClass:""}`}/>)}</div><div className="hh-str-label">{strLabel} password</div></>}{ferr.pw&&<div className="hh-ferr">⚠ {ferr.pw}</div>}</div>
            <div className="hh-field"><label className="hh-label">Confirm password</label><div className="hh-iw"><input className={`hh-input has-eye${ferr.cf?" err":""}`} type={showCf?"text":"password"} autoComplete="new-password" placeholder="repeat your password" value={confirm} onChange={e=>{setConfirm(e.target.value);clrFerr("cf")}}/><Eye show={showCf} toggle={()=>setShowCf(v=>!v)} label="confirm"/></div>{ferr.cf&&<div className="hh-ferr">⚠ {ferr.cf}</div>}</div>
            <PrivacyCheckbox id={`register-privacy-${layoutPrefix}`} />
            <button className="hh-btn" type="submit" disabled={loading||!agreedToPolicy}>{loading?<><span className="hh-spin"/>sending code…</>:"continue — verify email →"}</button>
          </form>
          {alert&&<div className={`hh-alert ${alert.type}`}><span className="hh-ai">{alert.type==="error"?"⚠️":"✅"}</span>{alert.msg}</div>}
        </div>
      )}

      {mode === "verify-otp" && (
        <div className="hh-panel" key="verify-otp">
          <div className="hh-steps"><div className="hh-step on"/><div className="hh-step on"/></div>
          <h2 className="hh-greeting">verify your email ✉️</h2>
          <p className="hh-gsub" style={{marginBottom:10}}>we sent a 6-digit code to:</p>
          <div className="hh-email-chip">📧 {email}</div>
          <form onSubmit={handleVerifyAndCreate} noValidate>
            <OtpInput value={otp} onChange={v=>{setOtp(v);setOtpErr(false);setAlert(null)}} hasError={otpErr}/>
            <div className="hh-resend">{resendSecs>0?<>resend code in <strong>{resendSecs}s</strong></>:<>didn't get it? <button type="button" onClick={handleResendOtp} disabled={loading}>resend code</button></>}</div>
            <button className="hh-btn" type="submit" disabled={loading||otp.length<6}>{loading?<><span className="hh-spin"/>verifying…</>:"verify & create account →"}</button>
          </form>
          {alert&&<div className={`hh-alert ${alert.type}`}><span className="hh-ai">{alert.type==="error"?"⚠️":"✅"}</span>{alert.msg}</div>}
          <button className="hh-ghost" onClick={()=>go("register")}>← change email or details</button>
          <div className="hh-fnote">code expires in 5 minutes. check spam if you can't find it.</div>
        </div>
      )}

      {mode === "forgot" && (
        <div className="hh-panel" key="forgot">
          <div className="hh-steps"><div className="hh-step on"/><div className="hh-step"/></div>
          <h2 className="hh-greeting">reset password</h2>
          <p className="hh-gsub">enter your account email and we'll send a secure reset link.</p>
          <form onSubmit={handleForgot} noValidate>
            <div className="hh-field"><label className="hh-label">Email</label><input className={`hh-input${ferr.email?" err":""}`} type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);clrFerr("email")}}/>{ferr.email&&<div className="hh-ferr">⚠ {ferr.email}</div>}</div>
            <button className="hh-btn" type="submit" disabled={loading}>{loading?<><span className="hh-spin"/>sending…</>:"send reset link"}</button>
          </form>
          {alert&&<div className={`hh-alert ${alert.type}`}><span className="hh-ai">⚠️</span>{alert.msg}</div>}
          <button className="hh-ghost" onClick={()=>go("login")}>← back to login</button>
        </div>
      )}

      {mode === "sent" && (
        <div className="hh-panel" key="sent">
          <div className="hh-steps"><div className="hh-step on"/><div className="hh-step on"/></div>
          <div className="hh-sent">
            <div className="hh-sent-icon">📬</div>
            <h2 className="hh-greeting">check your inbox</h2>
            <p style={{fontSize:".84rem",color:"var(--muted)",marginTop:6}}>we sent a password reset link to:</p>
            <span className="hh-sent-email">{email}</span>
            <div className="hh-steps-list">{["Open the email from HealHub in your inbox.",'Click the "Reset password" button inside.',"Choose a new password — and you're back in! 🎉"].map((text,i)=>(<div className="hh-step-row" key={i}><div className="hh-step-num">{i+1}</div><span>{text}</span></div>))}</div>
          </div>
          <div className="hh-alert info" style={{marginTop:16}}><span className="hh-ai">💡</span>Don't see it? Check spam. The link expires in 1 hour.</div>
          <button className="hh-ghost" style={{marginTop:12}} onClick={handleForgot} disabled={loading}>{loading?"resending…":"resend reset link"}</button>
          <button className="hh-ghost" onClick={()=>go("login")}>← back to login</button>
        </div>
      )}
    </>
  );

  return (
    <>
      <style>{css}</style>
      <div className={`hh-root${dark?" hh-dark":""}`}>

        {/* ═══ SPLASH ═══ */}
        {!splashDone && (
          <div className="hh-splash">
            <canvas ref={canvasRef} />
            <div className="hh-splash-ui" id="spl-ui">
              <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"center",width:"180px",height:"220px"}}>
                <div className="hh-splash-pulse" id="spl-p1"/>
                <div className="hh-splash-pulse" id="spl-p2"/>
                <img src="/healhub-logo-white.png" className="hh-splash-logo" id="spl-logo" alt="healhub"/>
              </div>
              <div style={{textAlign:"center"}}>
                <div className="hh-splash-name" id="spl-name">healhub<span>.space</span></div>
                <div className="hh-splash-line" id="spl-line"/>
              </div>
              <div className="hh-splash-tag" id="spl-tag">care that clicks</div>
            </div>
          </div>
        )}

        {/* ═══ THEME ═══ */}
        <button className="hh-theme" onClick={()=>setDark(d=>!d)} aria-label="Toggle theme">{dark?"☀️":"🌙"}</button>

        {/* ═══ PAGE ═══ */}
        <div className="hh-page">
          {/* Desktop hero */}
          <div className="hh-hero">
            <div className="hh-hero-brand"><img src="/healhub-logo-clean.png" alt=""/>healhub.space</div>
            <h1>your space<br/>to <em>heal, grow,</em><br/>and breathe.</h1>
            <p className="hh-hero-sub">a warm, private corner for your mental wellness — track moods, journal freely, and find the support you deserve.</p>
            <div className="hh-feats">{[["🌿","daily mood & diary tracking"],["💬","AI-powered compassionate support"],["🔒","private, secure, always yours"],["🎯","streak goals & mindfulness tools"]].map(([icon,label])=>(<div className="hh-feat" key={label}><div className="hh-feat-i">{icon}</div>{label}</div>))}</div>
            <div className="hh-testi"><div className="hh-testi-av">🌸</div><div><div className="hh-testi-t">"healhub helped me finally feel seen. I journal here every single morning."</div><div className="hh-testi-n">— sarah k., member since 2024</div></div></div>
          </div>

          {/* Desktop form */}
          <div className="hh-fpanel"><div className="hh-finner">{renderForm("desktop")}<div className="hh-foot" style={{paddingBottom:0}}><div className="hh-foot-line">care that clicks. share what heals.</div><div className="hh-foot-line">your space. your thoughts. fully yours.</div><div className="hh-foot-heart">💚 you are not alone</div></div></div></div>

          {/* Mobile */}
          <div className="hh-mob">
            <div className="hh-mob-head">
              <img src="/healhub-logo-clean.png" className="hh-mob-logo" alt="healhub"/>
              <div className="hh-mob-name">healhub.space</div>
              <div className="hh-mob-tag">care that clicks</div>
            </div>
            <div className="hh-mob-card">{renderForm("mobile")}</div>
            <div className="hh-trust">
              <div className="hh-trust-item"><span>🔒</span>encrypted</div>
              <div className="hh-trust-item"><span>🧠</span>no data exploitation</div>
              <div className="hh-trust-item"><span>🚫</span>no personalized ads</div>
            </div>
            <div className="hh-foot"><div className="hh-foot-line">care that clicks share what heals.</div><div className="hh-foot-line">your space. your thoughts. fully yours.</div></div>
          </div>
        </div>
      </div>

      {showPolicyModal && (
        <PrivacyPolicyModal onClose={()=>setShowPolicyModal(false)} onAgree={()=>{setAgreedToPolicy(true);setShowPolicyModal(false);}}/>
      )}
    </>
  );
}