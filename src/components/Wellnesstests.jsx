import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

// ─── STORAGE ──────────────────────────────────────────────────────────────────
const STORAGE_KEY = "healhub_wellness_v3";
function loadHistory() {
  try { const r = localStorage.getItem(STORAGE_KEY); return r ? JSON.parse(r) : {}; } catch { return {}; }
}
function saveResult(testId, score, severity, maxScore) {
  try {
    const h = loadHistory();
    if (!h[testId]) h[testId] = [];
    h[testId] = [{ date: new Date().toISOString().slice(0,10), score, severity, maxScore, pct: Math.round((score/maxScore)*100) }, ...h[testId]].slice(0,3);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(h));
  } catch {}
}

// ─── CSS VARS HELPER — works in both light & dark mode ────────────────────────
const C = {
  card:        "var(--card-bg, #ffffff)",
  cardBorder:  "var(--border-color, #e5e7eb)",
  bg:          "var(--bg-secondary, #f9fafb)",
  text:        "var(--text-primary, #111827)",
  textMuted:   "var(--text-muted, #6b7280)",
  textFaint:   "var(--text-faint, #9ca3af)",
  inputBg:     "var(--input-bg, #ffffff)",
};

// ─── TEST DATA ────────────────────────────────────────────────────────────────
const TESTS = [
  {
    id:"depression", title:"Depression Screening", subtitle:"PHQ-9 Inspired Assessment",
    emoji:"🌧️", color:"#4f46e5", lightColor:"rgba(79,70,229,0.08)",
    duration:"6–8 min", category:"mental",
    framework:"Inspired by PHQ-9 validated framework",
    description:"Evaluates mood, energy, and emotional patterns over the past two weeks. Used globally as a frontline mental health screening tool.",
    audience:"All ages · College · Corporate · 50+",
    questions:[
      {text:"Over the last two weeks, how often have you felt little interest or pleasure in activities you normally enjoy?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How frequently have you experienced a persistent low mood, sadness, or a sense of hopelessness?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you noticed significant changes in your sleep — difficulty falling asleep, staying asleep, or sleeping excessively?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How often have you felt unusually fatigued or drained of physical energy, even without significant exertion?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you experienced noticeable changes in your appetite — eating significantly more or less than usual?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How often have you felt like a failure, or found yourself blaming yourself excessively for things outside your control?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you had difficulty concentrating on tasks — whether work, reading, or making everyday decisions?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you or others noticed you move or speak either noticeably slower or more restlessly than usual?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How often have you had thoughts that life isn't worth living, or any thoughts of self-harm?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How frequently have you withdrawn from social situations you once looked forward to?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you found it harder than usual to feel any emotion — as if emotionally numb or disconnected?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
    ],
    maxScore:33,
    severityBands:[
      {max:4,  label:"Minimal",           color:"#10b981", description:"Your responses suggest minimal depressive symptoms. Your emotional health appears stable and well-regulated."},
      {max:9,  label:"Mild",              color:"#f59e0b", description:"Some mild depressive signs are present. These are manageable but worth monitoring and addressing proactively."},
      {max:14, label:"Moderate",          color:"#f97316", description:"Moderate depression indicators are present. This level meaningfully impacts daily functioning and wellbeing."},
      {max:19, label:"Moderately Severe", color:"#ef4444", description:"Moderately severe depression detected. Professional support is strongly recommended at this stage."},
      {max:33, label:"Severe",            color:"#dc2626", description:"Severe depressive symptoms detected. Please reach out to a mental health professional as soon as possible."},
    ],
    tips:{
      low:["Maintain your current healthy habits — consistent sleep, movement, and social connection are your most powerful protective factors.", "Practice daily gratitude journaling — even noting 3 small positives rewires the brain's negativity bias over time.", "Use HealHub's Story section to connect with others navigating similar emotional experiences."],
      mid:["Establish a consistent sleep and wake schedule — irregular sleep is one of the strongest drivers of low mood.", "Try HealHub's Guided Breathing or 5-5-5 Grounding exercises when emotions feel heavy or overwhelming.", "Consider sharing how you feel in HealHub's Community or Chattr — genuine human connection is powerful medicine."],
      high:["Please speak with a mental health professional — your results suggest you would benefit significantly from clinical support.", "Use HealHub's Recovery Roadmap to build structure and small, achievable daily wins.", "Reach out to someone you trust today — isolation amplifies depressive symptoms. HealHub's Chattr connects you with peers who understand."],
    },
    crisis:true,
  },
  {
    id:"anxiety", title:"Anxiety Assessment", subtitle:"GAD-7 Inspired Evaluation",
    emoji:"⚡", color:"#0891b2", lightColor:"rgba(8,145,178,0.08)",
    duration:"5–7 min", category:"mental",
    framework:"Inspired by GAD-7 validated framework",
    description:"Measures the frequency and intensity of anxiety and worry symptoms over the past two weeks. Widely used in clinical, corporate, and academic wellness settings.",
    audience:"All ages · College · Corporate · 50+",
    questions:[
      {text:"How often have you felt an uncontrollable sense of nervousness, anxiety, or persistent worry?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How frequently have you been unable to stop worrying, even when you consciously tried to redirect your thoughts?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you found yourself worrying excessively about many different areas of life simultaneously?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How often have you felt so tense or restless that it was difficult to relax, sit quietly, or wind down?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you experienced physical symptoms of anxiety — racing heart, chest tightness, or muscle tension?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How frequently have you felt irritable or easily agitated — more so than what feels normal for you?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How often has anxiety or worry caused you to avoid certain situations, conversations, or responsibilities?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"Have you experienced difficulty falling or staying asleep because your mind simply wouldn't quieten down?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How often do you anticipate the worst possible outcome in situations, even when evidence doesn't support it?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
      {text:"How significantly has anxiety interfered with your ability to function at work, in study, or in relationships?", options:["Not difficult at all","Somewhat difficult","Very difficult","Extremely difficult"], scores:[0,1,2,3]},
      {text:"How often do you experience a sudden wave of overwhelming fear or dread that feels difficult to control?", options:["Not at all","Several days","More than half the days","Nearly every day"], scores:[0,1,2,3]},
    ],
    maxScore:33,
    severityBands:[
      {max:4,  label:"Minimal",  color:"#10b981", description:"Your anxiety levels appear well within a healthy range. You're managing stress and uncertainty effectively."},
      {max:9,  label:"Mild",     color:"#f59e0b", description:"Mild anxiety symptoms are present. While manageable, developing robust coping strategies now is a wise investment."},
      {max:14, label:"Moderate", color:"#f97316", description:"Moderate anxiety is meaningfully affecting your daily life. Structured support would make a significant difference."},
      {max:33, label:"Severe",   color:"#dc2626", description:"Severe anxiety symptoms detected. Professional evaluation and support is strongly recommended."},
    ],
    tips:{
      low:["Continue practising mindfulness — even 5 minutes of focused breathing daily builds lasting anxiety resilience.", "Use HealHub's Box Breathing exercise proactively, not just when anxious — prevention is more powerful than reaction.", "Engage with HealHub's Community to share effective strategies with others."],
      mid:["Practice the 5-5-5 Grounding technique in HealHub's Exercises section whenever anxiety escalates.", "Reduce caffeine intake and prioritise 7–8 hours of sleep — both directly reduce your baseline anxiety level.", "Consider journaling your worry triggers to identify patterns and reduce their power."],
      high:["Please consult a healthcare provider or therapist — CBT has exceptionally strong evidence for anxiety treatment.", "Use HealHub's Breathing and Grounding tools daily as a complement to professional support.", "Connect with peers on HealHub's Chattr — shared experience with people who understand can reduce the isolation anxiety creates."],
    },
    crisis:false,
  },
  {
    id:"burnout", title:"Burnout Index", subtitle:"MBI-Inspired Professional Wellness Check",
    emoji:"🔥", color:"#b45309", lightColor:"rgba(180,83,9,0.08)",
    duration:"7–9 min", category:"work",
    framework:"Inspired by Maslach Burnout Inventory",
    description:"Evaluates the three core burnout dimensions: emotional exhaustion, depersonalisation, and reduced personal accomplishment. Essential for corporate and academic settings.",
    audience:"Corporate · College · Healthcare · 25–60",
    questions:[
      {text:"How often do you feel emotionally drained by your work or studies by the end of the day?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you feel that you've become more indifferent, detached, or emotionally distant from the people you work with?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel that your work or efforts are making a meaningful, positive difference?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"Do you frequently feel that you're working extremely hard but accomplishing very little of genuine value?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel frustrated, cynical, or resentful about your work, role, or responsibilities?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you struggle to feel enthusiasm or motivation even for tasks you once found genuinely engaging?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel you're 'running on empty' — pushing through the day with no real energy reserves?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you find yourself becoming increasingly cynical or critical of colleagues, classmates, or clients?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel a genuine sense of accomplishment or pride at the end of a working day?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"Do you feel that your personal life — relationships, hobbies, health — is being sacrificed for work demands?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you find yourself going through the motions at work — present physically but disengaged mentally?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you feel that no matter how much you do, it never feels sufficient or genuinely appreciated?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
    ],
    maxScore:48,
    severityBands:[
      {max:12, label:"Low Risk",         color:"#10b981", description:"You're managing your workload effectively. Your energy and professional motivation appear well-balanced."},
      {max:24, label:"Mild Burnout",     color:"#f59e0b", description:"Early burnout indicators are emerging. Proactive recovery strategies are important right now."},
      {max:36, label:"Moderate Burnout", color:"#f97316", description:"Significant burnout is affecting your performance and wellbeing. Structured intervention is needed."},
      {max:48, label:"Severe Burnout",   color:"#dc2626", description:"Severe burnout detected. Immediate rest and professional support are critical priorities."},
    ],
    tips:{
      low:["Schedule non-negotiable recovery time weekly — protect it as seriously as any professional commitment.", "Use HealHub's Daily Challenge to maintain purpose and engagement without overextending.", "Celebrate small wins consciously — burnout prevention is about sustaining meaning, not just managing workload."],
      mid:["Immediately audit your workload — identify and delegate or remove at least one non-essential commitment this week.", "Use HealHub's SoulScape focus room to reclaim deep work sessions and reduce cognitive overload.", "Talk to a mentor or trusted colleague via HealHub's Community before exhaustion deepens further."],
      high:["Take genuine, uninterrupted rest — true recovery requires full psychological detachment from work.", "Speak urgently with your manager, university counsellor, or therapist about workload and expectations.", "Use HealHub's Recovery Roadmap to rebuild sustainable habits and boundaries step by step."],
    },
    crisis:false,
  },
  {
    id:"sleep", title:"Sleep Quality Index", subtitle:"PSQI-Inspired Sleep Health Assessment",
    emoji:"🌙", color:"#7c3aed", lightColor:"rgba(124,58,237,0.08)",
    duration:"5–6 min", category:"lifestyle",
    framework:"Inspired by Pittsburgh Sleep Quality Index",
    description:"Assesses multiple dimensions of sleep health — duration, efficiency, quality, and daytime impact — over the past month.",
    audience:"All ages · College · Corporate · 50+",
    questions:[
      {text:"On average, how long does it typically take you to fall asleep after getting into bed at night?", options:["Under 15 minutes","15–30 minutes","30–60 minutes","Over 60 minutes"], scores:[0,1,2,3]},
      {text:"How would you honestly rate the overall quality of your sleep over the past month?", options:["Very good","Fairly good","Fairly poor","Very poor"], scores:[0,1,2,3]},
      {text:"How many hours of actual sleep do you typically get per night (not total time in bed)?", options:["7 or more hours","6–7 hours","5–6 hours","Less than 5 hours"], scores:[0,1,2,3]},
      {text:"How frequently do you wake up in the middle of the night or earlier than you intended?", options:["Not in the past month","Less than once a week","Once or twice a week","Three or more times a week"], scores:[0,1,2,3]},
      {text:"How often do you experience physical discomfort, pain, or breathing difficulty that disturbs your sleep?", options:["Not in the past month","Less than once a week","Once or twice a week","Three or more times a week"], scores:[0,1,2,3]},
      {text:"How frequently does your mind feel too active, racing, or anxious for you to fall asleep?", options:["Not in the past month","Less than once a week","Once or twice a week","Three or more times a week"], scores:[0,1,2,3]},
      {text:"How much difficulty do you have staying awake during important daytime activities?", options:["No difficulty","Slight difficulty","Moderate difficulty","Significant difficulty"], scores:[0,1,2,3]},
      {text:"How often do you rely on sleep medication — prescription or over-the-counter — to help you sleep?", options:["Not in the past month","Less than once a week","Once or twice a week","Three or more times a week"], scores:[0,1,2,3]},
      {text:"How often do you use screens — phone, laptop, TV — within 30 minutes of attempting to sleep?", options:["Never","Rarely","Sometimes","Almost every night"], scores:[0,1,2,3]},
      {text:"How would you describe your sleep environment — temperature, noise level, light, and comfort?", options:["Optimal for sleep","Mostly adequate","Somewhat disruptive","Very disruptive"], scores:[0,1,2,3]},
      {text:"How often do you wake up feeling genuinely refreshed and restored, ready to engage with the day?", options:["Almost always","Often","Rarely","Almost never"], scores:[3,2,1,0]},
    ],
    maxScore:33,
    severityBands:[
      {max:7,  label:"Good Sleeper",    color:"#10b981", description:"Your sleep patterns are healthy and restorative. Keep protecting your sleep hygiene consistently."},
      {max:14, label:"Mild Disruption", color:"#f59e0b", description:"Some sleep disruption is present. Minor routine adjustments could significantly improve your quality."},
      {max:21, label:"Moderate Issues", color:"#f97316", description:"Your sleep quality is meaningfully impaired and likely affecting daytime functioning and mood."},
      {max:33, label:"Poor Sleep",      color:"#dc2626", description:"Significant sleep disturbance detected. This level carries serious long-term health consequences."},
    ],
    tips:{
      low:["Maintain your consistent sleep and wake schedule — even on weekends. Regularity is the foundation of sleep quality.", "Avoid screens 45 minutes before bed — blue light suppresses melatonin production significantly.", "Use HealHub's Music Therapy section for sleep-inducing ambient soundscapes."],
      mid:["Keep your bedroom exclusively for sleep — remove work materials, devices, and bright lighting.", "Try HealHub's guided breathing exercises 10 minutes before bed to lower nervous system arousal.", "Limit caffeine consumption after 2pm — its 5–7 hour half-life affects sleep quality you may not even notice."],
      high:["Consult a GP or sleep specialist — chronic poor sleep is a medical issue with serious long-term consequences.", "Track your sleep for two weeks: note bedtime, wake time, and quality each morning.", "Use HealHub's Recovery Roadmap to build a structured sleep rehabilitation plan."],
    },
    crisis:false,
  },
  {
    id:"stress", title:"Stress & Overwhelm Scale", subtitle:"PSS-Inspired Perceived Stress Measure",
    emoji:"🌊", color:"#0369a1", lightColor:"rgba(3,105,161,0.08)",
    duration:"5–7 min", category:"mental",
    framework:"Inspired by Cohen's Perceived Stress Scale",
    description:"Measures the degree to which life situations feel uncontrollable, unpredictable, or overloading — the core psychological experience of chronic stress.",
    audience:"All ages · College · Corporate · 50+",
    questions:[
      {text:"How often have you felt unable to control the important things happening in your life?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How frequently have you felt genuinely confident in your ability to handle your personal problems?", options:["Very often","Fairly often","Sometimes","Almost never","Never"], scores:[0,1,2,3,4]},
      {text:"How often have you felt that things in your life were simply piling up to an unmanageable level?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How often have you been able to successfully manage irritations and daily challenges in your life?", options:["Very often","Fairly often","Sometimes","Almost never","Never"], scores:[0,1,2,3,4]},
      {text:"How often have you felt nervous, on edge, or blindsided by unexpected events or demands?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How frequently have you felt on top of things — effectively managing responsibilities without feeling overwhelmed?", options:["Very often","Fairly often","Sometimes","Almost never","Never"], scores:[0,1,2,3,4]},
      {text:"How often have you felt genuinely angered or frustrated by things entirely outside of your control?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How often have you found yourself mentally cataloguing all the things you need to do and feeling paralysed?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How often have you felt that difficulties were so significant and numerous that you simply couldn't overcome them?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How often does physical tension — headaches, tight shoulders, jaw clenching — signal that you're under stress?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
      {text:"How frequently do you find it difficult to mentally 'switch off' from work or responsibilities during personal time?", options:["Never","Almost never","Sometimes","Fairly often","Very often"], scores:[0,1,2,3,4]},
    ],
    maxScore:44,
    severityBands:[
      {max:14, label:"Low Stress",      color:"#10b981", description:"Your stress levels are well-managed. You have effective coping mechanisms and a strong sense of control."},
      {max:28, label:"Moderate Stress", color:"#f59e0b", description:"Moderate stress is present and may be affecting your performance, health, and relationships."},
      {max:44, label:"High Stress",     color:"#dc2626", description:"High perceived stress detected. This level is associated with significant physical and mental health risks."},
    ],
    tips:{
      low:["Your stress resilience is strong — share your strategies with others via HealHub's Community.", "Use HealHub's Daily Challenge to maintain your sense of agency and purposeful accomplishment.", "Practice preventive self-care: don't wait for stress to accumulate before acting on it."],
      mid:["Identify your top 3 stressors and write them down — externalising worries measurably reduces their perceived magnitude.", "Use HealHub's 5-5-5 Grounding Exercise when overwhelm escalates unexpectedly.", "Connect with peers on HealHub's Chattr — social support is one of the strongest buffers against chronic stress."],
      high:["Speak with a counsellor or therapist urgently — high chronic stress has documented cardiovascular and immune consequences.", "Immediately reduce your commitment load where possible — stress is often a signal of systemic overcommitment.", "Use HealHub's Recovery Roadmap to rebuild sustainable boundaries and daily recovery habits."],
    },
    crisis:false,
  },
  {
    id:"social_media", title:"Digital Wellness Check", subtitle:"Bergen Scale-Inspired Assessment",
    emoji:"📱", color:"#7c3aed", lightColor:"rgba(124,58,237,0.08)",
    duration:"5–6 min", category:"lifestyle",
    framework:"Inspired by Bergen Social Media Addiction Scale",
    description:"Evaluates psychological and behavioural markers of problematic digital use — salience, mood modification, tolerance, withdrawal, conflict, and relapse patterns.",
    audience:"College · Young professionals · All ages",
    questions:[
      {text:"How much of your mental bandwidth throughout the day is consumed by thoughts about social media — checking responses, planning content, or mentally scrolling?", options:["Not at all","A little","Moderately","Quite a bit","Extremely"], scores:[0,1,2,3,4]},
      {text:"How frequently do you use social media to escape, numb, or temporarily relieve stress, anxiety, boredom, or sadness?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you find that you need progressively more time on social media to achieve the same level of satisfaction?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel irritable, anxious, or genuinely unsettled when you're unable to access social media?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How significantly has social media use interfered with your relationships, work performance, or academic responsibilities?", options:["Not at all","Slightly","Moderately","Significantly","Severely"], scores:[0,1,2,3,4]},
      {text:"How often do you reach for your phone to check social media automatically — without any conscious intention?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"When you've tried to reduce your social media use, how often have you found yourself returning to previous levels?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you compare your life, body, or career to what you see on social media — and feel worse as a result?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently does social media use interfere with your sleep — either keeping you awake or disrupting wind-down?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel a compulsive need to share your experiences online, even in private or personal moments?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you feel your sense of self-worth has become tied to the validation you receive through likes, shares, or comments?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
    ],
    maxScore:44,
    severityBands:[
      {max:11, label:"Healthy Use",      color:"#10b981", description:"Your digital habits are balanced and unlikely to be causing significant psychological harm."},
      {max:22, label:"Mild Concern",     color:"#f59e0b", description:"Some patterns of problematic use are emerging. Conscious digital boundaries would be beneficial."},
      {max:33, label:"Moderate Concern", color:"#f97316", description:"Your social media use is showing clear addictive patterns that are affecting your daily life."},
      {max:44, label:"High Dependency",  color:"#dc2626", description:"Significant social media dependency detected. This is meaningfully impacting your mental wellbeing."},
    ],
    tips:{
      low:["Keep setting intentional digital boundaries — schedule specific times to check social media.", "Use HealHub's SoulScape focus room during deep work and personal recovery periods.", "Engage meaningfully on HealHub's Feed and Community for purposeful interaction rather than passive consumption."],
      mid:["Implement a 'phone-free hour' every morning and evening — reclaiming these periods creates significant recovery.", "Remove your most problematic apps from your home screen — friction is a powerful reducer of habitual behaviour.", "Replace passive scrolling with HealHub's Games, Music Therapy, or Breathing exercises for healthier stimulation."],
      high:["Consider a structured digital detox — begin with one screen-free day per week and build gradually.", "Speak with a counsellor about the underlying emotional needs social media is fulfilling.", "Connect with real people through HealHub's Chattr for meaningful interaction that passive scrolling rarely provides."],
    },
    crisis:false,
  },
  {
    id:"loneliness", title:"Loneliness & Connection", subtitle:"UCLA Scale-Inspired Assessment",
    emoji:"🫂", color:"#9333ea", lightColor:"rgba(147,51,234,0.08)",
    duration:"5–6 min", category:"mental",
    framework:"Inspired by UCLA Loneliness Scale",
    description:"Evaluates your subjective experience of social isolation — the quality of your connections and the gap between desired and actual sense of belonging.",
    audience:"All ages · College · Corporate · 50+",
    questions:[
      {text:"How often do you feel that you lack genuine companionship — people to share meaningful experiences with?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you feel left out, excluded, or peripheral to the social groups around you?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel isolated from the people around you — even when physically in their presence?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you feel that nobody truly understands you at a deeper, more meaningful level?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you feel that you have people in your life you can genuinely rely on when things become difficult?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How often do you feel that your values, interests, or perspective on life don't align with those around you?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel that you're navigating your most difficult struggles completely alone?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you proactively reach out to maintain and nurture your connections with others?", options:["Very often","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How often do social interactions leave you feeling drained, misunderstood, or more alone than before?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"Do you feel a meaningful sense of belonging — to a group, community, place, or shared purpose?", options:["Strongly yes","Somewhat yes","Uncertain","Mostly no","Not at all"], scores:[0,1,2,3,4]},
      {text:"How often do you feel that the quality and depth of your current relationships meet your emotional needs?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
    ],
    maxScore:44,
    severityBands:[
      {max:11, label:"Well-Connected",      color:"#10b981", description:"You have strong, meaningful social connections and a healthy sense of belonging."},
      {max:22, label:"Mild Loneliness",     color:"#f59e0b", description:"Some social disconnection is present. Nurturing your existing relationships would be genuinely valuable."},
      {max:33, label:"Moderate Loneliness", color:"#f97316", description:"Significant loneliness is affecting your daily emotional wellbeing and sense of self."},
      {max:44, label:"Severe Isolation",    color:"#dc2626", description:"Deep social isolation detected. This has serious, well-documented consequences for both mental and physical health."},
    ],
    tips:{
      low:["Invest in your relationships proactively — meaningful connection requires consistent, intentional nurturing.", "Share your experiences on HealHub's Community to help others who may be struggling with isolation.", "Use HealHub's Feed to stay meaningfully connected with a community that shares your values."],
      mid:["Make one genuine social effort per week — a real conversation, call, or shared activity rather than digital interaction.", "Join HealHub's Chattr to connect with people navigating similar experiences.", "Consider joining a class, club, or community group aligned with something you care about deeply."],
      high:["Speak with a counsellor or therapist — chronic loneliness is a significant health risk that responds well to targeted support.", "Use HealHub's Community and Chattr as a meaningful starting point for connection.", "Start small: even brief, genuine daily interactions have been shown to measurably reduce perceived loneliness."],
    },
    crisis:false,
  },
  {
    id:"focus", title:"Focus & Cognitive Wellness", subtitle:"Attention & Executive Function Assessment",
    emoji:"🧠", color:"#059669", lightColor:"rgba(5,150,105,0.08)",
    duration:"6–8 min", category:"work",
    framework:"Inspired by ADHD-SR & Cognitive Load research",
    description:"Evaluates attention, working memory, task initiation, and executive function — the core cognitive capacities that underpin academic and professional performance.",
    audience:"College · Corporate · Young professionals · 20–50",
    questions:[
      {text:"How often do you find it difficult to sustain attention on a single task without your mind drifting involuntarily?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you make careless errors in your work or studies due to lapses in sustained attention?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you find it genuinely difficult to begin an important task — even when you know it needs to be done?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you lose or misplace important items — keys, documents, phone, or deadlines — due to inattention?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often does your mind feel mentally 'foggy', sluggish, or slow — as though thinking through layers of static?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently are you distracted by external stimuli — background sounds, movement, or device notifications?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you struggle to organise complex tasks and manage your time across multiple responsibilities?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you begin multiple tasks simultaneously but find it difficult to fully complete any of them?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel genuinely mentally exhausted after relatively short periods of cognitive effort?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently does your mind wander during conversations — causing you to miss important details?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often does switching between different tasks or contexts feel mentally jarring or significantly disruptive?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
    ],
    maxScore:44,
    severityBands:[
      {max:11, label:"Sharp Focus",           color:"#10b981", description:"Your cognitive functioning and attentional capacity are working well. Keep protecting your mental resources."},
      {max:22, label:"Mild Challenges",        color:"#f59e0b", description:"Some attention and focus difficulties are present — likely manageable with targeted cognitive strategies."},
      {max:33, label:"Moderate Impact",        color:"#f97316", description:"Focus and cognitive challenges are meaningfully disrupting your productivity and daily functioning."},
      {max:44, label:"Significant Impairment", color:"#dc2626", description:"Significant attentional and cognitive difficulties detected. Professional evaluation may be very beneficial."},
    ],
    tips:{
      low:["Protect your peak cognitive hours fiercely — schedule your most demanding work when your attention is naturally sharpest.", "Use HealHub's SoulScape focus room to create a distraction-minimised deep work environment.", "Practice deliberate single-tasking — multitasking degrades focus capacity and cognitive performance over time."],
      mid:["Try the Pomodoro technique: 25 minutes of focused work followed by a 5-minute break.", "Use HealHub's Eye Rest 20-20-20 exercise regularly to prevent screen-induced cognitive fatigue.", "Reduce digital notifications during focused work — each interruption requires an average of 23 minutes of full recovery."],
      high:["Consult a healthcare provider — ADHD and related attentional challenges are highly treatable when properly identified.", "Prioritise sleep urgently — sleep deprivation is the single most powerful saboteur of cognitive performance.", "Use HealHub's Recovery Roadmap to build structured daily habits that support cognitive function."],
    },
    crisis:false,
  },
  {
    id:"resilience", title:"Emotional Resilience Profile", subtitle:"CD-RISC Inspired Resilience Assessment",
    emoji:"🌱", color:"#16a34a", lightColor:"rgba(22,163,74,0.08)",
    duration:"6–8 min", category:"mental",
    framework:"Inspired by Connor-Davidson Resilience Scale",
    description:"Measures your capacity to adapt, recover, and grow in the face of adversity and challenge. Resilience is one of the strongest long-term predictors of mental wellbeing.",
    audience:"All ages · College · Corporate · 50+",
    questions:[
      {text:"When faced with a significant setback or failure, how quickly do you typically recover your emotional equilibrium?", options:["Very quickly","Fairly quickly","It takes some time","It takes a long time","I struggle significantly"], scores:[4,3,2,1,0]},
      {text:"How strongly do you believe that adversity and hardship can ultimately lead to genuine personal growth?", options:["Very strongly","Fairly strongly","Somewhat","Rarely","Not at all"], scores:[4,3,2,1,0]},
      {text:"When under intense pressure, how well are you able to stay calm and think with clarity?", options:["Very well","Fairly well","Sometimes","Rarely","Not at all"], scores:[4,3,2,1,0]},
      {text:"How confident are you in your ability to handle whatever unexpected challenges life presents to you?", options:["Very confident","Fairly confident","Somewhat confident","Not very confident","Not at all confident"], scores:[4,3,2,1,0]},
      {text:"When your circumstances change unexpectedly, how easily are you able to adapt and move forward?", options:["Very easily","Fairly easily","With some difficulty","With significant difficulty","I find it very hard"], scores:[4,3,2,1,0]},
      {text:"How often do you consciously draw on past experiences and personal strengths to navigate current difficulties?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[4,3,2,1,0]},
      {text:"When things feel chaotic, how well are you able to identify what is within your power and focus there?", options:["Very well","Fairly well","Sometimes","Rarely","Rarely ever"], scores:[4,3,2,1,0]},
      {text:"How strong is your sense that your life has meaning, direction, and purpose — even during difficult periods?", options:["Very strong","Fairly strong","Moderate","Weak","Very weak"], scores:[4,3,2,1,0]},
      {text:"How effectively do you reach out for support from friends, family, or professionals when you need it?", options:["Very effectively","Fairly effectively","Sometimes","Rarely","Never"], scores:[4,3,2,1,0]},
      {text:"How often do you approach new or challenging situations with curiosity rather than fear or avoidance?", options:["Almost always","Often","Sometimes","Rarely","Almost never"], scores:[4,3,2,1,0]},
      {text:"How well do you maintain your sense of identity and self-worth when facing criticism or significant failure?", options:["Very well","Fairly well","Somewhat","With difficulty","Very poorly"], scores:[4,3,2,1,0]},
    ],
    maxScore:44,
    severityBands:[
      {max:14, label:"Low Resilience",        color:"#dc2626", description:"Your resilience reserves appear depleted. Building these skills is among the highest-impact investments in your long-term wellbeing."},
      {max:28, label:"Developing Resilience", color:"#f59e0b", description:"You have foundational resilience but meaningful room to strengthen your recovery and adaptability capacity."},
      {max:37, label:"Good Resilience",       color:"#10b981", description:"You demonstrate solid resilience. With continued intentional practice, you can build even greater adaptive capacity."},
      {max:44, label:"High Resilience",       color:"#059669", description:"You have strong, well-developed resilience — an exceptional psychological asset for navigating life's challenges."},
    ],
    tips:{
      low:["Begin with small, intentional challenges — deliberately expose yourself to minor discomforts and practise recovering. Resilience is a trainable skill, not a fixed trait.", "Use HealHub's Story section to read recovery journeys — vicarious resilience is real and measurably powerful.", "Start HealHub's Recovery Roadmap — structured small wins are the fastest evidence-based path to rebuilding resilience."],
      mid:["Practice cognitive reframing: ask 'What is this situation teaching me?' rather than 'Why is this happening to me?'", "Use HealHub's Daily Challenge to build a consistent record of completing small commitments — this directly builds self-efficacy.", "Connect with mentors in HealHub's Community who embody the resilience qualities you want to develop."],
      high:["Share your resilience strategies on HealHub's Community — teaching others deepens your own mastery.", "Use your resilience capacity in service of others — purpose and contribution are among the most powerful resilience amplifiers.", "Continue investing in your resilience foundations: quality sleep, regular movement, meaningful connection, and clear purpose."],
    },
    crisis:false,
  },
  {
    id:"corporate", title:"Corporate Wellness Check", subtitle:"Work-Life Integration & Professional Health",
    emoji:"💼", color:"#0f766e", lightColor:"rgba(15,118,110,0.08)",
    duration:"7–9 min", category:"work",
    framework:"Based on occupational health & work-life balance research",
    description:"A comprehensive assessment of professional wellbeing — covering psychological safety, workload sustainability, career satisfaction, boundary health, and workplace relationships.",
    audience:"Corporate · Managers · Remote workers · 25–60",
    questions:[
      {text:"How often do you feel that your workload is genuinely sustainable over the long term without compromising your health?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How frequently do you feel psychologically safe at work — able to speak up or admit mistakes without fear?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How often do you feel that your work aligns with your personal values and provides genuine purpose?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How frequently do work-related thoughts, emails, or responsibilities intrude into your personal and family time?", options:["Never","Rarely","Sometimes","Often","Almost always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel genuinely recognised and appreciated for your contributions?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How frequently do you feel that your professional development and growth are being meaningfully supported?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How often do interpersonal tensions or political dynamics at work significantly affect your mental state?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently does the pressure to appear 'always available' via messages or calls feel unmanageable?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you genuinely look forward to going to work — feeling motivated and professionally engaged?", options:["Almost always","Often","Sometimes","Rarely","Almost never"], scores:[0,1,2,3,4]},
      {text:"How frequently does job insecurity, fear of redundancy, or performance pressure cause you significant anxiety?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel that you have genuine autonomy — the ability to make meaningful decisions about your work?", options:["Always","Often","Sometimes","Rarely","Never"], scores:[0,1,2,3,4]},
      {text:"How frequently do you experience physical symptoms — headaches, fatigue, or back pain — that you attribute to work stress?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
    ],
    maxScore:48,
    severityBands:[
      {max:12, label:"Thriving",           color:"#10b981", description:"Your professional wellbeing is strong. You have a healthy relationship with your work and clear, sustainable boundaries."},
      {max:24, label:"Manageable Strain",  color:"#f59e0b", description:"Some professional strain is present. Targeted adjustments to your boundaries and workload would be beneficial."},
      {max:36, label:"Significant Stress", color:"#f97316", description:"Your professional environment is creating significant stress that is spilling into your personal life and health."},
      {max:48, label:"Critical Risk",      color:"#dc2626", description:"Critical professional wellbeing risk detected. Your work situation requires urgent attention and structural change."},
    ],
    tips:{
      low:["Document and celebrate what's working in your professional environment — these conditions are rarer than they seem.", "Mentor others on healthy professional boundaries via HealHub's Community.", "Maintain your boundaries proactively — professional wellbeing erodes gradually, then suddenly."],
      mid:["Have an explicit conversation with your manager about workload expectations — most organisations respond better than employees fear.", "Establish non-negotiable 'offline hours' each day and communicate them clearly to your team.", "Use HealHub's Burnout Index alongside this assessment to get a complete picture of your professional health."],
      high:["Escalate your concerns through appropriate channels — HR, Employee Assistance Programme, or direct leadership conversation.", "Consult an occupational psychologist or career coach — professional burnout has structural causes requiring structural solutions.", "Use HealHub's Recovery Roadmap to rebuild boundaries and connect with peers in HealHub's Community who understand corporate pressure."],
    },
    crisis:false,
  },
  {
    id:"procrastination", title:"Procrastination Assessment", subtitle:"Pure Procrastination Scale Inspired",
    emoji:"⏳", color:"#ca8a04", lightColor:"rgba(202,138,4,0.08)",
    duration:"5–7 min", category:"work",
    framework:"Inspired by Pure Procrastination Scale & self-regulation research",
    description:"Evaluates the frequency, causes, and emotional impact of procrastination — including task avoidance, decision delay, and the psychological cost of chronic postponement.",
    audience:"College · Corporate · All ages · 18–45",
    questions:[
      {text:"How often do you delay starting important tasks even when you know the deadline is approaching?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you find yourself doing low-priority activities to avoid starting something important?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"When you sit down to work, how often do you find yourself checking your phone, browsing, or doing anything other than the task at hand?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel paralysed by perfectionism — waiting until conditions are 'just right' before starting?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you leave decisions unmade for days or weeks, even when a timely decision would clearly be beneficial?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you experience guilt, shame, or self-criticism specifically because of procrastination?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently does procrastination cause you to miss deadlines, underperform, or let others down?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you promise yourself you'll start 'tomorrow' or 'after this one thing' — and then don't?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you feel overwhelmed by the size of a task and therefore avoid starting it at all?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often does procrastination lead to a last-minute rush that increases stress significantly?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you avoid tasks that feel emotionally uncomfortable — even if they are genuinely important?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
    ],
    maxScore:44,
    severityBands:[
      {max:11, label:"Minimal",         color:"#10b981", description:"Procrastination is not significantly impacting your life. You generally manage tasks and decisions effectively."},
      {max:22, label:"Mild",            color:"#f59e0b", description:"Some procrastination patterns are present. Targeted strategies would help you work more consistently."},
      {max:33, label:"Moderate",        color:"#f97316", description:"Procrastination is meaningfully affecting your productivity, stress levels, and sense of self-efficacy."},
      {max:44, label:"Chronic",         color:"#dc2626", description:"Chronic procrastination is significantly impacting your performance, relationships, and mental wellbeing."},
    ],
    tips:{
      low:["Keep using whatever systems are working for you — consistency is the foundation of your current success.", "Try HealHub's Daily Challenge to maintain momentum and build on your existing task completion habits.", "Share your productivity strategies on HealHub's Community — your systems may help others who struggle."],
      mid:["Break every large task into steps of 10 minutes or less — starting is always the hardest part, so make starting easier.", "Use HealHub's SoulScape focus room with a 25-minute Pomodoro session to build focused work momentum.", "Identify the specific emotion driving avoidance — usually it's fear of failure or perfectionism, not laziness. Name it, then start anyway."],
      high:["Recognise that procrastination is an emotional regulation problem, not a time management problem — you're avoiding uncomfortable feelings, not the task itself.", "Speak with a counsellor or coach — chronic procrastination often has roots in anxiety, perfectionism, or ADHD that respond well to targeted support.", "Use HealHub's Recovery Roadmap to build a structured daily routine that removes the need to make motivation-dependent decisions."],
    },
    crisis:false,
  },
  {
    id:"substance", title:"Substance Use Awareness", subtitle:"AUDIT & DAST Inspired Screening",
    emoji:"🌿", color:"#64748b", lightColor:"rgba(100,116,139,0.08)",
    duration:"6–7 min", category:"lifestyle",
    framework:"Inspired by AUDIT & DAST validated frameworks",
    description:"A non-judgmental, private screening for patterns of alcohol and substance use. Designed to raise awareness and support informed decision-making about your health.",
    audience:"All ages · College · Corporate · 50+ · Confidential",
    questions:[
      {text:"How often do you consume alcohol or other recreational substances?", options:["Never","Monthly or less","Two to four times a month","Two to three times a week","Four or more times a week"], scores:[0,1,2,3,4]},
      {text:"When you do use alcohol or substances, how often do you find yourself using more than you initially intended?", options:["Never","Less than monthly","Monthly","Weekly","Daily or almost daily"], scores:[0,1,2,3,4]},
      {text:"How often during the past year have you been unable to stop using alcohol or substances once you started?", options:["Never","Less than monthly","Monthly","Weekly","Daily or almost daily"], scores:[0,1,2,3,4]},
      {text:"How frequently has substance use caused you to miss or underperform at work, school, or family responsibilities?", options:["Never","Less than monthly","Monthly","Weekly","Daily or almost daily"], scores:[0,1,2,3,4]},
      {text:"How often do you use alcohol or substances to cope with stress, anxiety, loneliness, or emotional pain?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently have close family members or friends expressed concern about your substance use?", options:["Never","Once or twice","Several times","Regularly","Very frequently"], scores:[0,1,2,3,4]},
      {text:"How often do you experience physical withdrawal symptoms — shaking, sweating, nausea — when you haven't used recently?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently have you tried to cut down on your use but found it more difficult than expected?", options:["Never","Once or twice","Several times","Many times","I've stopped trying"], scores:[0,1,2,3,4]},
      {text:"How often does substance use interfere with your sleep, appetite, physical health, or mental clarity?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How frequently do you find yourself thinking about when you'll next use — even when you're engaged in other activities?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
      {text:"How often do you feel guilt, shame, or significant regret related to your substance use?", options:["Never","Rarely","Sometimes","Often","Always"], scores:[0,1,2,3,4]},
    ],
    maxScore:44,
    severityBands:[
      {max:8,  label:"Low Risk",      color:"#10b981", description:"Your responses suggest low-risk substance use patterns. Being aware of early patterns is itself a protective factor."},
      {max:19, label:"Moderate Risk", color:"#f59e0b", description:"Some concerning patterns are present. Speaking with a healthcare provider is a sensible and courageous step."},
      {max:30, label:"High Risk",     color:"#f97316", description:"Your responses indicate high-risk patterns that are likely affecting your health, relationships, and daily functioning."},
      {max:44, label:"Dependency Risk",color:"#dc2626", description:"Responses suggest possible dependency. Please speak with a healthcare professional — effective, confidential support is available."},
    ],
    tips:{
      low:["Being aware of your patterns is itself a protective behaviour — continue checking in with yourself honestly.", "Use HealHub's Community for open, non-judgmental conversations about wellbeing and lifestyle choices.", "If you ever feel your use is shifting, HealHub's Chattr connects you with peers who can offer perspective."],
      mid:["Consider speaking with your GP or a counsellor — a single honest conversation can clarify whether your patterns need attention.", "Identify the specific emotions or situations that trigger your use — awareness is the first and most powerful step toward change.", "Use HealHub's Recovery Roadmap to build healthier coping routines that address the needs your current patterns are filling."],
      high:["Please speak with a healthcare provider or addiction counsellor — effective, evidence-based treatments exist and recovery is genuinely achievable.", "Reach out to HealHub's Community for peer support — many people have navigated similar situations and found their way through.", "National helplines in India: iCall 9152987821 · Vandrevala Foundation 1860-2662-345 · NIMHANS 080-46110007."],
    },
    crisis:false,
  },
];

const CATEGORY_FILTERS = [
  {id:"all",      label:"All",          emoji:"🧪"},
  {id:"mental",   label:"Mental",       emoji:"🧠"},
  {id:"work",     label:"Work",         emoji:"💼"},
  {id:"lifestyle",label:"Lifestyle",    emoji:"🌿"},
];

// ─── HELPERS ──────────────────────────────────────────────────────────────────
function getSeverity(test, score) {
  for (const b of test.severityBands) { if (score <= b.max) return b; }
  return test.severityBands[test.severityBands.length - 1];
}
function getTips(test, score) {
  const p = score / test.maxScore;
  if (p <= 0.35) return test.tips.low;
  if (p <= 0.65) return test.tips.mid;
  return test.tips.high;
}

// ─── SCORE ARC — strokeDasharray gauge, always renders correctly ──────────────
function ScoreArc({ pct, color }) {
  // Uses a full circle with rotation trick: semicircle exposed via dasharray
  // circumference of circle r=54 => 2πr ≈ 339.3
  // We only show the top half (180°) = half circumference = 169.6
  const R = 54;
  const circ = 2 * Math.PI * R;
  const half = circ / 2;                          // length of the semicircle track
  const fill = Math.max(0, Math.min(1, pct)) * half; // filled portion
  const displayPct = Math.round(pct * 100);

  // SVG: circle centered at (80,80), rotated -180° so it starts at the left
  return (
    <svg width={170} height={100} viewBox="0 0 170 100" style={{display:"block",margin:"0 auto"}}>
      {/* Track — grey semicircle */}
      <circle
        cx={85} cy={80} r={R}
        fill="none"
        stroke="var(--border-color,#e5e7eb)"
        strokeWidth={12}
        strokeLinecap="round"
        strokeDasharray={`${half} ${circ}`}
        strokeDashoffset={0}
        transform={`rotate(-180 85 80)`}
      />
      {/* Fill — colored portion */}
      <circle
        cx={85} cy={80} r={R}
        fill="none"
        stroke={color}
        strokeWidth={12}
        strokeLinecap="round"
        strokeDasharray={`${fill} ${circ}`}
        strokeDashoffset={0}
        transform={`rotate(-180 85 80)`}
        style={{transition:"stroke-dasharray 0.7s ease"}}
      />
      {/* Score number */}
      <text x={85} y={72} textAnchor="middle" fontSize={26} fontWeight={800} fill={color} fontFamily="Georgia,serif">{displayPct}</text>
      <text x={85} y={88} textAnchor="middle" fontSize={10} fill="var(--text-faint,#9ca3af)" fontFamily="sans-serif">out of 100</text>
    </svg>
  );
}

// ─── RESPONSE CHART ───────────────────────────────────────────────────────────
function ResponseChart({ questions, answers }) {
  return (
    <div>
      <div style={{fontSize:"0.7rem",fontWeight:700,color:C.textMuted,marginBottom:10,textTransform:"uppercase",letterSpacing:"0.06em"}}>Response Breakdown</div>
      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {questions.map((q,i) => {
          const s=q.scores[answers[i]], max=Math.max(...q.scores);
          const pct=max>0?(s/max)*100:0;
          const c=pct<=33?"#10b981":pct<=66?"#f59e0b":"#f97316";
          return (
            <div key={i}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:3,gap:8}}>
                <span style={{fontSize:"0.7rem",color:C.text,flex:1,lineHeight:1.4,opacity:0.8}}>Q{i+1}. {q.text.length>58?q.text.slice(0,58)+"…":q.text}</span>
                <span style={{fontSize:"0.67rem",fontWeight:700,color:c,flexShrink:0}}>{q.options[answers[i]]}</span>
              </div>
              <div style={{height:5,background:C.cardBorder,borderRadius:99}}>
                <div style={{height:"100%",width:`${pct}%`,background:c,borderRadius:99,transition:"width 0.8s ease"}}/>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── SPARKLINE ────────────────────────────────────────────────────────────────
function Sparkline({ history, color }) {
  if (!history||history.length<2) return null;
  const vals=[...history].reverse().map(h=>h.pct);
  const W=130,H=38;
  const pts=vals.map((v,i)=>`${(i/(vals.length-1))*W},${H-(v/100)*H}`).join(" ");
  return (
    <div style={{marginTop:10}}>
      <div style={{fontSize:"0.61rem",color:C.textFaint,fontWeight:700,textTransform:"uppercase",marginBottom:3}}>Trend ({history.length} attempts)</div>
      <svg width={W} height={H}>
        <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
        {vals.map((v,i)=><circle key={i} cx={(i/(vals.length-1))*W} cy={H-(v/100)*H} r={3} fill={color}/>)}
      </svg>
      <div style={{display:"flex",gap:8,marginTop:2}}>
        {[...history].reverse().map((h,i)=>(
          <span key={i} style={{fontSize:"0.59rem",color:C.textFaint}}>{h.date.slice(5)}: <strong style={{color}}>{h.pct}%</strong></span>
        ))}
      </div>
    </div>
  );
}

// ─── WELLNESS DASHBOARD ───────────────────────────────────────────────────────
function WellnessDashboard({ history, onClose }) {
  const done=TESTS.filter(t=>history[t.id]?.length>0);
  if (!done.length) return null;
  return (
    <div style={{background:C.bg,border:`1px solid ${C.cardBorder}`,borderRadius:16,padding:"20px",marginBottom:22}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
        <div>
          <div style={{fontWeight:800,fontSize:"0.92rem",color:C.text}}>📊 Your Wellness Overview</div>
          <div style={{fontSize:"0.68rem",color:C.textFaint,marginTop:2}}>{done.length} of {TESTS.length} completed</div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:C.textFaint,fontSize:"1rem",lineHeight:1,padding:4}}>✕</button>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:9}}>
        {done.map(t=>{
          const last=history[t.id][0];
          const band=getSeverity(t,last.score);
          return (
            <div key={t.id} style={{display:"flex",alignItems:"center",gap:10}}>
              <span style={{fontSize:"0.95rem",width:22,flexShrink:0}}>{t.emoji}</span>
              <span style={{fontSize:"0.74rem",color:C.text,fontWeight:600,width:165,flexShrink:0}}>{t.title}</span>
              <div style={{flex:1,height:6,background:C.cardBorder,borderRadius:99,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${last.pct}%`,background:band.color,borderRadius:99}}/>
              </div>
              <span style={{fontSize:"0.65rem",fontWeight:700,color:band.color,minWidth:90,textAlign:"right"}}>{band.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── DEEP INSIGHT ENGINE ─────────────────────────────────────────────────────
function generateInsights(test, answers) {
  const insights = [];
  const scored = answers.map((a, i) => ({
    score: test.questions[i].scores[a],
    text: test.questions[i].text.toLowerCase()
  }));
  const top = [...scored].sort((a,b)=>b.score-a.score).slice(0,3);
  top.forEach(q => {
    if (q.text.includes("sleep"))
      insights.push("Your responses suggest sleep disruption may be a major contributor to your current wellbeing. Improving sleep quality can significantly reduce emotional distress.");
    if (q.text.includes("worry") || q.text.includes("anxiety"))
      insights.push("Your answers show persistent worry patterns. Cognitive techniques such as reframing negative thoughts and structured worry periods can reduce mental overload.");
    if (q.text.includes("energy") || q.text.includes("fatigue") || q.text.includes("drained"))
      insights.push("Your responses indicate signs of mental and physical exhaustion. This often occurs when recovery time is insufficient relative to emotional or cognitive demands.");
    if (q.text.includes("social") || q.text.includes("alone") || q.text.includes("isolat") || q.text.includes("companion"))
      insights.push("Some of your responses suggest social withdrawal patterns. Increasing meaningful human connection can significantly improve emotional resilience.");
    if (q.text.includes("concentrat") || q.text.includes("focus") || q.text.includes("distract") || q.text.includes("attention"))
      insights.push("Your responses indicate possible cognitive overload or attention fatigue. Reducing digital distractions and using focused work intervals may help restore mental clarity.");
    if (q.text.includes("procrastinat") || q.text.includes("delay") || q.text.includes("avoid") || q.text.includes("begin"))
      insights.push("A pattern of task avoidance is visible in your responses. This is often driven by anxiety or perfectionism rather than laziness — starting very small breaks the cycle.");
    if (q.text.includes("workload") || q.text.includes("burnout") || q.text.includes("exhaust") || q.text.includes("running on empty"))
      insights.push("Your responses point to work-related strain as a significant stressor. Setting clearer boundaries between work and recovery time may be essential right now.");
    if (q.text.includes("hopeless") || q.text.includes("failure") || q.text.includes("worth"))
      insights.push("Some responses suggest negative self-perception patterns. These thoughts are often symptoms rather than facts — and they respond well to structured professional support.");
    if (q.text.includes("substance") || q.text.includes("alcohol") || q.text.includes("cope"))
      insights.push("Your responses suggest using substances as a coping mechanism. Identifying and addressing the underlying emotional triggers is often more effective than managing use alone.");
  });
  if (insights.length === 0)
    insights.push("Your responses show a balanced emotional pattern without any single dominant distress factor. Maintaining healthy routines will help sustain this stability.");
  return [...new Set(insights)].slice(0,3);
}

// ─── RESULT SCREEN ────────────────────────────────────────────────────────────
function ResultScreen({ test, answers, onRetake, onBack }) {
  const navigate=useNavigate();
  const score=answers.reduce((s,ai,i)=>s+test.questions[i].scores[ai],0);
  const pct=score/test.maxScore;
  const sev=getSeverity(test,score);
  const tips=getTips(test,score);
  const hist=loadHistory()[test.id]||[];
  const isCrisis=test.crisis&&score>=test.maxScore*0.67;
  const [copied,setCopied]=useState(false);
  const insights=generateInsights(test,answers);

  useEffect(()=>{ saveResult(test.id,score,sev.label,test.maxScore); },[]);

  function copyResult() {
    const txt=`My ${test.title} result on HealHub:\nScore: ${score}/${test.maxScore} (${Math.round(pct*100)}%)\nSeverity: ${sev.label}\nDate: ${new Date().toLocaleDateString()}\n\nTake your free assessment at HealHub 🌿`;
    navigator.clipboard.writeText(txt).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2200);});
  }

  function shareWhatsApp() {
    const txt=`🌿 *HealHub Wellness Assessment*\n\n*${test.title}*\nScore: ${score}/${test.maxScore} (${Math.round(pct*100)}%)\nResult: *${sev.label}*\n\n${sev.description}\n\nTake your free assessment on HealHub 💚`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`,"_blank");
  }

  // 5 feature cards — no empty space
  const FEATURES=[
    {icon:"🗺️",label:"Recovery Roadmap",desc:"Build a structured path",    route:"/roadmap"},
    {icon:"💬",label:"Chattr",           desc:"Connect with peers",          route:"/chattr"},
    {icon:"🌿",label:"Resources",        desc:"Breathing & grounding",       route:"/resources"},
    {icon:"👥",label:"Community",        desc:"Share & find support",         route:"/community"},
    {icon:"📰",label:"Feed",             desc:"Stories from peers",           route:"/feed"},
  ];

  return (
    <div style={{animation:"fadeUp 0.4s ease forwards"}}>
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}`}</style>

      {isCrisis&&(
        <div style={{background:"#fef2f2",border:"2px solid #fca5a5",borderRadius:14,padding:"14px 18px",marginBottom:20}}>
          <div style={{display:"flex",gap:12,alignItems:"flex-start"}}>
            <span style={{fontSize:"1.4rem"}}>🆘</span>
            <div>
              <div style={{fontWeight:800,color:"#dc2626",marginBottom:3,fontSize:"0.9rem"}}>Please reach out for support today</div>
              <div style={{fontSize:"0.81rem",color:"#991b1b",lineHeight:1.65}}>Your responses suggest significant distress. Please speak with a mental health professional or someone you trust. You do not have to navigate this alone.</div>
              <div style={{marginTop:7,fontSize:"0.76rem",fontWeight:700,color:"#dc2626"}}>🇮🇳 iCall: 9152987821 · Vandrevala: 1860-2662-345 · AASRA: 9820466627</div>
            </div>
          </div>
        </div>
      )}

      {/* Score card — severity color only on label, not entire card */}
      <div style={{background:C.card,border:`1.5px solid ${C.cardBorder}`,borderTop:`4px solid ${test.color}`,borderRadius:16,padding:"22px 20px",marginBottom:16,display:"flex",gap:20,alignItems:"center",flexWrap:"wrap"}}>
        <div style={{flexShrink:0}}>
          <ScoreArc pct={pct} color={sev.color}/>
          <div style={{textAlign:"center",marginTop:6}}>
            <span style={{background:sev.color+"18",color:sev.color,borderRadius:99,padding:"4px 16px",fontSize:"0.73rem",fontWeight:800,border:`1.5px solid ${sev.color}35`,display:"inline-block"}}>{sev.label}</span>
          </div>
        </div>
        <div style={{flex:1,minWidth:180}}>
          <div style={{fontSize:"0.65rem",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",color:C.textFaint,marginBottom:6}}>{test.title} · {test.framework}</div>
          <p style={{fontFamily:"Georgia,serif",fontSize:"clamp(0.87rem,1.7vw,1rem)",color:C.text,lineHeight:1.78,margin:"0 0 10px"}}>{sev.description}</p>
          <span style={{background:C.bg,color:C.textMuted,borderRadius:99,padding:"4px 14px",fontSize:"0.71rem",fontWeight:600,border:`1px solid ${C.cardBorder}`,display:"inline-block"}}>Score: {score} / {test.maxScore}</span>
          <Sparkline history={hist} color={test.color}/>
        </div>
      </div>

      {/* Chart */}
      <div style={{background:C.bg,border:`1px solid ${C.cardBorder}`,borderRadius:14,padding:"18px",marginBottom:16}}>
        <ResponseChart questions={test.questions} answers={answers}/>
      </div>

      {/* Tips */}
      <div style={{marginBottom:16}}>
        <div style={{fontSize:"0.7rem",fontWeight:700,color:C.textMuted,marginBottom:10,textTransform:"uppercase",letterSpacing:"0.06em"}}>💡 Personalised Recommendations</div>
        <div style={{display:"flex",flexDirection:"column",gap:9}}>
          {tips.map((tip,i)=>(
            <div key={i} style={{background:C.card,border:`1px solid ${C.cardBorder}`,borderLeft:`4px solid ${test.color}`,borderRadius:11,padding:"13px 15px",display:"flex",gap:12}}>
              <span style={{fontSize:"1rem",flexShrink:0}}>{["🎯","🛠️","🤝"][i]}</span>
              <p style={{margin:0,fontSize:"0.84rem",color:C.text,lineHeight:1.72,opacity:0.9}}>{tip}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Deep Insights */}
      {insights.length>0&&(
        <div style={{marginBottom:16}}>
          <div style={{fontSize:"0.7rem",fontWeight:700,color:C.textMuted,marginBottom:10,textTransform:"uppercase",letterSpacing:"0.06em"}}>🔍 Deep Insights From Your Responses</div>
          <div style={{background:C.bg,border:`1px solid ${C.cardBorder}`,borderRadius:14,padding:"16px 18px",display:"flex",flexDirection:"column",gap:12}}>
            {insights.map((ins,i)=>(
              <div key={i} style={{display:"flex",gap:12,alignItems:"flex-start"}}>
                <span style={{width:24,height:24,borderRadius:"50%",background:test.color+"18",border:`1.5px solid ${test.color}30`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:"0.7rem",fontWeight:800,color:test.color,flexShrink:0}}>
                  {i+1}
                </span>
                <p style={{margin:0,fontSize:"0.83rem",color:C.text,lineHeight:1.72,opacity:0.88}}>{ins}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HealHub features — 5 cards, fills evenly, no orphan gap */}
      <div style={{marginBottom:16}}>
        <div style={{fontSize:"0.7rem",fontWeight:700,color:C.textMuted,marginBottom:10,textTransform:"uppercase",letterSpacing:"0.06em"}}>🌿 Continue Your Wellness Journey</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:9}}>
          {FEATURES.map((f,i)=>(
            <button key={i} onClick={()=>navigate(f.route)}
              style={{background:C.card,border:`1px solid ${C.cardBorder}`,borderRadius:13,padding:"13px 8px",cursor:"pointer",textAlign:"center",transition:"all 0.18s",fontFamily:"inherit",display:"flex",flexDirection:"column",alignItems:"center",gap:5}}>
              <span style={{fontSize:"1.4rem"}}>{f.icon}</span>
              <span style={{fontWeight:700,fontSize:"0.73rem",color:C.text,lineHeight:1.2}}>{f.label}</span>
              <span style={{fontSize:"0.63rem",color:C.textFaint,lineHeight:1.3}}>{f.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div style={{background:C.bg,border:`1px solid ${C.cardBorder}`,borderRadius:11,padding:"11px 14px",marginBottom:16,fontSize:"0.7rem",color:C.textFaint,lineHeight:1.65}}>
        <strong style={{color:C.textMuted}}>⚠️ Disclaimer:</strong> This is a self-report screening tool for wellness awareness only — not a clinical diagnosis. Please consult a qualified mental health professional for formal evaluation and personalised treatment.
      </div>

      {/* Actions */}
      <div style={{display:"flex",gap:9,flexWrap:"wrap"}}>
        <button className="btn primary-btn" onClick={onRetake} style={{fontSize:"0.83rem"}}>🔄 Retake</button>
        <button className="btn secondary-btn" onClick={onBack} style={{fontSize:"0.83rem"}}>← All Tests</button>
        <button className="btn secondary-btn" onClick={()=>navigate("/roadmap")} style={{fontSize:"0.83rem"}}>🗺️ Roadmap</button>
        <button className="btn secondary-btn" onClick={copyResult} style={{fontSize:"0.83rem"}}>{copied?"✅ Copied!":"📋 Copy"}</button>
        <button onClick={shareWhatsApp}
          style={{fontSize:"0.83rem",padding:"8px 16px",borderRadius:10,border:"none",background:"#25D366",color:"white",fontWeight:700,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6,transition:"opacity 0.15s"}}
          onMouseEnter={e=>e.currentTarget.style.opacity="0.85"}
          onMouseLeave={e=>e.currentTarget.style.opacity="1"}>
          <svg width={15} height={15} viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
          WhatsApp
        </button>
      </div>
    </div>
  );
}

// ─── TEST PLAYER ──────────────────────────────────────────────────────────────
function TestPlayer({ test, onComplete, onBack }) {
  const [qIdx,setQIdx]         = useState(0);
  const [answers,setAnswers]   = useState(Array(test.questions.length).fill(null));
  const [selected,setSelected] = useState(null);
  const [skipping,setSkipping] = useState(false);
  const total=test.questions.length;
  const q=test.questions[qIdx];
  const minsLeft=Math.ceil(((total-qIdx)/total)*parseInt(test.duration));

  useEffect(()=>{ setSelected(answers[qIdx]??null); setSkipping(false); },[qIdx]);

  function advance(sel) {
    const na=[...answers]; na[qIdx]=sel; setAnswers(na);
    if (qIdx<total-1) setQIdx(qIdx+1);
    else onComplete(na);
  }

  function skip() {
    // use 0 as skipped score, move on
    advance(0);
  }

  function prev() {
    if (qIdx>0) { const na=[...answers]; na[qIdx]=selected; setAnswers(na); setQIdx(qIdx-1); }
  }

  return (
    <div>
      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
        <button onClick={onBack} style={{background:"none",border:"none",cursor:"pointer",fontSize:"0.78rem",color:C.textFaint,fontWeight:600,padding:0}}>← Back</button>
        <div style={{display:"flex",gap:7,alignItems:"center"}}>
          <span style={{fontSize:"0.68rem",color:C.textFaint,background:C.bg,padding:"3px 11px",borderRadius:99,border:`1px solid ${C.cardBorder}`}}>Q {qIdx+1} / {total}</span>
          <span style={{fontSize:"0.68rem",color:test.color,background:test.lightColor,padding:"3px 11px",borderRadius:99,fontWeight:700}}>{minsLeft} min left</span>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{height:4,background:C.cardBorder,borderRadius:99,marginBottom:22,overflow:"hidden"}}>
        <div style={{height:"100%",width:`${(qIdx/total)*100}%`,background:test.color,borderRadius:99,transition:"width 0.35s ease"}}/>
      </div>

      {/* Question */}
      <div style={{background:test.lightColor,border:`1px solid ${test.color}20`,borderRadius:16,padding:"22px 20px",marginBottom:18}}>
        <div style={{fontSize:"0.62rem",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",color:test.color,marginBottom:8}}>{test.framework}</div>
        <p style={{fontFamily:"Georgia,serif",fontSize:"clamp(0.94rem,2vw,1.08rem)",lineHeight:1.82,color:C.text,margin:0}}>{q.text}</p>
      </div>

      {/* Options — auto-advance 280ms after tap */}
      <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:22}}>
        {q.options.map((opt,i)=>{
          const isSel=selected===i;
          return (
            <button key={i} onClick={()=>{ setSelected(i); setTimeout(()=>advance(i),280); }}
              style={{padding:"11px 16px",borderRadius:12,textAlign:"left",border:isSel?`2px solid ${test.color}`:`1.5px solid ${C.cardBorder}`,background:isSel?test.lightColor:C.card,cursor:"pointer",transition:"all 0.14s",display:"flex",alignItems:"center",gap:11,fontFamily:"inherit",width:"100%"}}
              onMouseEnter={e=>{ if(!isSel){ e.currentTarget.style.borderColor=test.color+"66"; e.currentTarget.style.background=test.lightColor; }}}
              onMouseLeave={e=>{ if(!isSel){ e.currentTarget.style.borderColor=C.cardBorder; e.currentTarget.style.background=C.card; }}}>
              <span style={{width:20,height:20,borderRadius:"50%",flexShrink:0,border:isSel?`2px solid ${test.color}`:`2px solid ${C.cardBorder}`,background:isSel?test.color:"transparent",display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.14s"}}>
                {isSel&&<span style={{width:6,height:6,borderRadius:"50%",background:"white",display:"block"}}/>}
              </span>
              <span style={{fontSize:"0.87rem",color:isSel?test.color:C.text,fontWeight:isSel?700:400,lineHeight:1.4}}>{opt}</span>
            </button>
          );
        })}
      </div>

      {/* Navigation — Skip is now functional */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <button className="btn secondary-btn" onClick={prev} disabled={qIdx===0}
          style={{opacity:qIdx===0?0.3:1,fontSize:"0.82rem",minWidth:80}}>← Prev</button>

        <div style={{display:"flex",gap:3}}>
          {test.questions.map((_,i)=>(
            <div key={i} style={{width:i===qIdx?16:5,height:5,borderRadius:99,background:i<qIdx?test.color:i===qIdx?test.color:C.cardBorder,opacity:i===qIdx?1:i<qIdx?0.6:0.4,transition:"all 0.22s"}}/>
          ))}
        </div>

        <button className="btn secondary-btn" onClick={skip}
          style={{fontSize:"0.82rem",minWidth:80,opacity:0.7}}>
          {qIdx===total-1?"Finish →":"Skip →"}
        </button>
      </div>
    </div>
  );
}

// ─── TEST CARD — fixed equal-height button alignment ─────────────────────────
function TestCard({ test, onStart, lastResult }) {
  return (
    <div style={{background:C.card,border:`1.5px solid ${C.cardBorder}`,borderRadius:18,overflow:"hidden",transition:"all 0.2s",cursor:"pointer",display:"flex",flexDirection:"column"}}
      onMouseEnter={e=>{e.currentTarget.style.borderColor=test.color;e.currentTarget.style.transform="translateY(-3px)";e.currentTarget.style.boxShadow=`0 10px 28px ${test.color}20`;}}
      onMouseLeave={e=>{e.currentTarget.style.borderColor=C.cardBorder;e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.boxShadow="none";}}
      onClick={()=>onStart(test)}>
      {/* Color bar */}
      <div style={{height:4,background:test.color,flexShrink:0}}/>
      {/* Content — flex grow so button always sits at bottom */}
      <div style={{padding:"18px 16px",display:"flex",flexDirection:"column",flex:1}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
          <span style={{fontSize:"1.9rem"}}>{test.emoji}</span>
          {lastResult&&(
            <span style={{fontSize:"0.61rem",fontWeight:700,padding:"2px 9px",borderRadius:99,background:test.lightColor,color:test.color,border:`1px solid ${test.color}25`,flexShrink:0}}>
              Last: {lastResult.severity}
            </span>
          )}
        </div>
        <div style={{fontWeight:800,fontSize:"0.88rem",color:C.text,marginBottom:2}}>{test.title}</div>
        <div style={{fontSize:"0.65rem",color:test.color,fontWeight:600,marginBottom:7}}>{test.subtitle}</div>
        <p style={{fontSize:"0.74rem",color:C.textMuted,lineHeight:1.6,margin:"0 0 12px",flex:1}}>{test.description}</p>
        <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:14}}>
          {[`⏱ ${test.duration}`,`${test.questions.length} Q`,test.audience.split("·")[0].trim()].map(tag=>(
            <span key={tag} style={{fontSize:"0.6rem",color:C.textFaint,background:C.bg,border:`1px solid ${C.cardBorder}`,borderRadius:99,padding:"2px 8px"}}>{tag}</span>
          ))}
        </div>
        {/* Button always at bottom, same height across all cards */}
        <button className="btn primary-btn"
          style={{width:"100%",fontSize:"0.79rem",padding:"10px 0",background:test.color,borderColor:test.color,borderRadius:10,fontWeight:700,cursor:"pointer",color:"white",border:"none",letterSpacing:"0.01em"}}
          onClick={e=>{e.stopPropagation();onStart(test);}}>
          {lastResult?"Retake Assessment →":"Begin Assessment →"}
        </button>
      </div>
    </div>
  );
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function WellnessTests() {
  const [view,       setView]      = useState("grid");
  const [activeTest, setActiveTest]= useState(null);
  const [answers,    setAnswers]   = useState(null);
  const [history,    setHistory]   = useState(loadHistory);
  const [catFilter,  setCatFilter] = useState("all");
  const [showDash,   setShowDash]  = useState(true);

  const completed=TESTS.filter(t=>history[t.id]?.length>0).length;
  const filtered =catFilter==="all"?TESTS:TESTS.filter(t=>t.category===catFilter);

  function startTest(t)   { setActiveTest(t); setAnswers(null); setView("taking"); window.scrollTo({top:0,behavior:"smooth"}); }
  function completeTest(a){ setAnswers(a); setView("result"); setHistory(loadHistory()); window.scrollTo({top:0,behavior:"smooth"}); }
  function goBack()       { setView("grid"); setActiveTest(null); setAnswers(null); }

  return (
    <div className="card animate-in" style={{marginTop:0}}>

      {view==="grid"&&(
        <>
          <div style={{marginBottom:20}}>
            <h2 style={{marginBottom:6}}>🧪 Mental Wellness Assessments</h2>
            <p style={{color:C.textMuted,fontSize:"0.875rem",margin:"0 0 12px"}}>
              Research-grounded screenings for depression, anxiety, burnout, and more. Each result includes a personalised report, visual breakdown, and tailored HealHub recommendations.
            </p>
            <div style={{display:"flex",gap:7,flexWrap:"wrap",marginBottom:14}}>
              {[{l:`📋 ${TESTS.length} Assessments`,c:"#6b7280"},{l:"🔬 Research-based",c:"#059669"},{l:"🔒 100% Private",c:"#7c3aed"},{l:"📊 Detailed Reports",c:"#0891b2"},{l:`✅ ${completed}/${TESTS.length} Completed`,c:"#16a34a"}].map(b=>(
                <span key={b.l} style={{fontSize:"0.68rem",fontWeight:700,color:b.c,background:b.c+"12",border:`1px solid ${b.c}20`,borderRadius:99,padding:"3px 11px"}}>{b.l}</span>
              ))}
            </div>
            <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
              {CATEGORY_FILTERS.map(cat=>(
                <button key={cat.id} onClick={()=>setCatFilter(cat.id)}
                  style={{padding:"6px 16px",borderRadius:99,border:catFilter===cat.id?`2px solid var(--primary-color,#7c3aed)`:`1.5px solid ${C.cardBorder}`,background:catFilter===cat.id?"var(--primary-light,#ede9fe)":C.card,color:catFilter===cat.id?"var(--primary-color,#7c3aed)":C.textMuted,fontWeight:catFilter===cat.id?700:500,fontSize:"0.78rem",cursor:"pointer",transition:"all 0.16s",fontFamily:"inherit"}}>
                  {cat.emoji} {cat.label}
                </button>
              ))}
            </div>
          </div>

          {showDash&&completed>0&&<WellnessDashboard history={history} onClose={()=>setShowDash(false)}/>}

          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))",gap:14}}>
            {filtered.map(test=>(
              <TestCard key={test.id} test={test} onStart={startTest} lastResult={history[test.id]?.[0]}/>
            ))}
          </div>

          <div style={{marginTop:16,padding:"12px 16px",background:C.bg,border:`1px solid ${C.cardBorder}`,borderRadius:12,fontSize:"0.7rem",color:C.textFaint,lineHeight:1.65}}>
            <strong style={{color:C.textMuted}}>⚠️ Important:</strong> These assessments are wellness screening tools only — not clinical diagnoses. Results are stored exclusively on your device and never shared. If you are in crisis, please contact a mental health professional immediately.
          </div>
        </>
      )}

      {view==="taking"&&activeTest&&(
        <TestPlayer test={activeTest} onComplete={completeTest} onBack={goBack}/>
      )}

      {view==="result"&&activeTest&&answers&&(
        <ResultScreen test={activeTest} answers={answers} onRetake={()=>startTest(activeTest)} onBack={goBack}/>
      )}
    </div>
  );
}