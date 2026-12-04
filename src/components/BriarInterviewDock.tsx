import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Mic,
  MicOff,
  Monitor,
  Send,
  Sparkles,
  Square,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  BriarInterviewSession,
  BriarInterviewSummary,
  BriarInterviewTurn,
} from '../types';
import {
  generateNextInterviewQuestion,
  getOpeningInterviewGreeting,
  synthesizeBriarInterviewSession,
} from '../lib/live-gemini';
import { loadIdbValue, saveIdbValue } from '../lib/persistence';

type RecordingChoice = 'camera' | 'screen' | 'audio' | 'none';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatInterviewSessionMarkdown(session: BriarInterviewSession): string {
  const lines: string[] = [
    `# Briar's Virtual Closet Feedback & Style Interview`,
    `- **Started:** ${new Date(session.startedAt).toLocaleString()}`,
    session.completedAt ? `- **Completed:** ${new Date(session.completedAt).toLocaleString()}` : '',
    session.durationSec ? `- **Duration:** ${formatDuration(session.durationSec)}` : '',
    session.recordingMode ? `- **Recording Mode:** ${session.recordingMode}` : '',
    '',
  ].filter(Boolean);

  if (session.summary) {
    const s = session.summary;
    lines.push(`## Executive Summary`, s.executiveSummary, '');
    if (s.selectionProcess.length > 0) {
      lines.push(`## How Briar Selects Outfits`, ...s.selectionProcess.map((b) => `- ${b}`), '');
    }
    if (s.tasteAndFitRules.length > 0) {
      lines.push(`## Personal Taste, Fit & Styling Rules`, ...s.tasteAndFitRules.map((b) => `- ${b}`), '');
    }
    if (s.wardrobeAndPackingHabits.length > 0) {
      lines.push(`## Wardrobe & Trip Packing Habits`, ...s.wardrobeAndPackingHabits.map((b) => `- ${b}`), '');
    }
    if (s.siteFeedbackAndBugs.length > 0) {
      lines.push(`## Site Feedback & Item Fixes`, ...s.siteFeedbackAndBugs.map((b) => `- ${b}`), '');
    }
    if (s.prioritizedFeatureRequests.length > 0) {
      lines.push(`## Top Feature Requests`, ...s.prioritizedFeatureRequests.map((b) => `- ${b}`), '');
    }
    if (s.suggestedChangesForEmail.length > 0) {
      lines.push(`## Planned Updates for Follow-Up Email`, ...s.suggestedChangesForEmail.map((b) => `- ${b}`), '');
    }
  }

  lines.push(`## Full Verbatim Transcript`, '');
  for (const t of session.turns) {
    const speaker = t.role === 'assistant' ? "Robbie's AI Agent" : 'Briar';
    const ctx = t.appContext ? ` _(${t.appContext})_` : '';
    lines.push(`**${speaker}**${ctx}: ${t.text}`, '');
  }
  return lines.join('\n');
}

interface BriarInterviewDockProps {
  isOpen: boolean;
  onClose: () => void;
  currentAppContext: string;
  pastSessions: BriarInterviewSession[];
  onSaveSession: (session: BriarInterviewSession) => void;
}

export const BriarInterviewDock: React.FC<BriarInterviewDockProps> = ({
  isOpen,
  onClose,
  currentAppContext,
  pastSessions,
  onSaveSession,
}) => {
  const [stage, setStage] = useState<'setup' | 'live' | 'summary' | 'history'>('setup');
  const [minimized, setMinimized] = useState(false);
  const [recordingChoice, setRecordingChoice] = useState<RecordingChoice>('camera');
  const [voiceSpeakEnabled, setVoiceSpeakEnabled] = useState(true);

  const [sessionId, setSessionId] = useState<string>(() => `briar-int-${Date.now()}`);
  const [startedAt, setStartedAt] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [turns, setTurns] = useState<BriarInterviewTurn[]>([]);
  const [draftText, setDraftText] = useState('');
  const [interimSpeech, setInterimSpeech] = useState('');
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [readyToWrap, setReadyToWrap] = useState(false);
  const [completedSession, setCompletedSession] = useState<BriarInterviewSession | null>(null);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('video/webm');
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [viewingHistorySession, setViewingHistorySession] = useState<BriarInterviewSession | null>(
    null,
  );
  const [historyBlobUrl, setHistoryBlobUrl] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [activeRecordingMode, setActiveRecordingMode] = useState<RecordingChoice>('none');
  const activeRecordingModeRef = useRef<RecordingChoice>('none');

  const speakText = useCallback(
    (text: string) => {
      if (!voiceSpeakEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.02;
        utter.pitch = 1.02;
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find(
            (v) =>
              v.lang.startsWith('en') &&
              (v.name.includes('Samantha') ||
                v.name.includes('Google US English') ||
                v.name.includes('Natural') ||
                v.name.includes('Ava')),
          ) ?? voices.find((v) => v.lang.startsWith('en'));
        if (preferred) utter.voice = preferred;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech synthesis quirks on headless/muted browsers
      }
    },
    [voiceSpeakEnabled],
  );

  const stopMediaEverything = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopMediaEverything();
    };
  }, [stopMediaEverything]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [turns, thinking, interimSpeech]);

  useEffect(() => {
    if (videoPreviewRef.current && mediaStreamRef.current) {
      videoPreviewRef.current.srcObject = mediaStreamRef.current;
    }
  }, [stage, minimized]);

  // Load saved video blob from IndexedDB if viewing a past session recorded on this device
  useEffect(() => {
    let revoked: string | null = null;
    setHistoryBlobUrl(null);
    if (viewingHistorySession?.hasLocalRecording) {
      void loadIdbValue<Blob>(`interview_rec_${viewingHistorySession.id}`).then((blob) => {
        if (blob instanceof Blob) {
          const u = URL.createObjectURL(blob);
          revoked = u;
          setHistoryBlobUrl(u);
        }
      });
    }
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [viewingHistorySession]);

  const startRecordingStream = async (choice: RecordingChoice): Promise<RecordingChoice> => {
    if (choice === 'none' || typeof navigator === 'undefined' || !navigator.mediaDevices) {
      return 'none';
    }
    try {
      let stream: MediaStream;
      if (choice === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: true,
        });
      } else if (choice === 'screen') {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream = new MediaStream([
            ...displayStream.getVideoTracks(),
            ...micStream.getAudioTracks(),
          ]);
        } catch {
          stream = displayStream;
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      mediaStreamRef.current = stream;
      if (videoPreviewRef.current && stream.getVideoTracks().length > 0) {
        videoPreviewRef.current.srcObject = stream;
      }

      if (typeof MediaRecorder !== 'undefined') {
        const candidates =
          choice === 'audio'
            ? ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']
            : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
        const supported = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
        const rec = supported ? new MediaRecorder(stream, { mimeType: supported }) : new MediaRecorder(stream);
        setRecordedMime(rec.mimeType || (choice === 'audio' ? 'audio/webm' : 'video/webm'));
        chunksRef.current = [];
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        rec.start(1000);
        recorderRef.current = rec;
      }
      return choice;
    } catch {
      setMediaNotice(
        'Camera/mic recording was skipped or blocked by browser permissions — continuing in live chat + transcript mode.',
      );
      return 'none';
    }
  };

  const handleStartInterview = async () => {
    setMediaNotice(null);
    const freshId = `briar-int-${Date.now()}`;
    const nowIso = new Date().toISOString();
    setSessionId(freshId);
    setStartedAt(nowIso);
    setElapsedSec(0);
    setReadyToWrap(false);
    setCompletedSession(null);
    if (recordedBlobUrl) {
      URL.revokeObjectURL(recordedBlobUrl);
      setRecordedBlobUrl(null);
    }

    const actualMode = await startRecordingStream(recordingChoice);
    activeRecordingModeRef.current = actualMode;
    setActiveRecordingMode(actualMode);

    const greeting = getOpeningInterviewGreeting();
    const firstTurn: BriarInterviewTurn = {
      id: `turn-${Date.now()}`,
      role: 'assistant',
      text: greeting,
      timestamp: nowIso,
      appContext: currentAppContext,
    };
    setTurns([firstTurn]);
    setStage('live');
    speakText(greeting);

    timerRef.current = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
  };

  const toggleDictation = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMediaNotice('Voice dictation is best in Chrome or Safari — you can also type right in the box below.');
      return;
    }
    if (listening && speechRecRef.current) {
      speechRecRef.current.stop();
      setListening(false);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (ev) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) finalChunk += r[0].transcript;
          else interimChunk += r[0].transcript;
        }
        if (finalChunk) {
          setDraftText((prev) => `${prev ? `${prev.trim()} ` : ''}${finalChunk.trim()}`);
        }
        setInterimSpeech(interimChunk);
      };
      rec.onerror = () => {
        setListening(false);
        setInterimSpeech('');
      };
      rec.onend = () => {
        setListening(false);
        setInterimSpeech('');
      };
      speechRecRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const handleSendAnswer = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const combined = `${draftText} ${interimSpeech}`.trim();
    if (!combined || thinking) return;

    if (listening && speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }
    setDraftText('');
    setInterimSpeech('');

    const nowUserIso = new Date().toISOString();
    const userTurn: BriarInterviewTurn = {
      id: `turn-u-${Date.now()}`,
      role: 'user',
      text: combined,
      timestamp: nowUserIso,
      appContext: currentAppContext,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setThinking(true);

    // Save incremental draft session to overlay + Cloud Sync after every answer so zero notes are ever lost!
    onSaveSession({
      id: sessionId,
      owner: 'briar',
      startedAt,
      updatedAt: nowUserIso,
      durationSec: elapsedSec,
      recordingMode: activeRecordingModeRef.current,
      turns: nextTurns,
    });

    try {
      const { reply, readyToWrap: wrapFlag } = await generateNextInterviewQuestion({
        turns: nextTurns,
        currentAppContext,
      });
      const nowAiIso = new Date().toISOString();
      const aiTurn: BriarInterviewTurn = {
        id: `turn-a-${Date.now()}`,
        role: 'assistant',
        text: reply,
        timestamp: nowAiIso,
        appContext: currentAppContext,
      };
      const withAi = [...nextTurns, aiTurn];
      setTurns(withAi);
      if (wrapFlag) setReadyToWrap(true);
      speakText(reply);

      onSaveSession({
        id: sessionId,
        owner: 'briar',
        startedAt,
        updatedAt: nowAiIso,
        durationSec: elapsedSec,
        recordingMode: activeRecordingModeRef.current,
        turns: withAi,
      });
    } finally {
      setThinking(false);
    }
  };

  const finalizeRecorderBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      const rec = recorderRef.current;
      if (!rec) {
        resolve(chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: recordedMime }) : null);
        return;
      }
      if (rec.state === 'inactive') {
        resolve(chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: recordedMime }) : null);
        return;
      }
      rec.onstop = () => {
        const blob =
          chunksRef.current.length > 0
            ? new Blob(chunksRef.current, { type: rec.mimeType || recordedMime })
            : null;
        resolve(blob);
      };
      try {
        rec.stop();
      } catch {
        resolve(null);
      }
    });

  const handleFinishSession = async () => {
    setSynthesizing(true);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const mediaBlob = await finalizeRecorderBlob();
    if (mediaStreamRef.current) {
      for (const t of mediaStreamRef.current.getTracks()) t.stop();
      mediaStreamRef.current = null;
    }

    let hasBlob = false;
    if (mediaBlob && mediaBlob.size > 0) {
      hasBlob = true;
      await saveIdbValue(`interview_rec_${sessionId}`, mediaBlob);
      setRecordedBlobUrl(URL.createObjectURL(mediaBlob));
    }

    const completedAt = new Date().toISOString();
    const draftSession: BriarInterviewSession = {
      id: sessionId,
      owner: 'briar',
      startedAt,
      updatedAt: completedAt,
      completedAt,
      durationSec: elapsedSec,
      recordingMode: activeRecordingModeRef.current,
      recordingMimeType: hasBlob ? recordedMime : undefined,
      hasLocalRecording: hasBlob,
      turns,
    };

    const summary: BriarInterviewSummary = await synthesizeBriarInterviewSession(draftSession);
    const finalSession: BriarInterviewSession = {
      ...draftSession,
      updatedAt: new Date().toISOString(),
      summary,
    };

    onSaveSession(finalSession);
    setCompletedSession(finalSession);
    setSynthesizing(false);
    setStage('summary');
  };

  const handleCopyMarkdown = async (session: BriarInterviewSession) => {
    const md = formatInterviewSessionMarkdown(session);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 2000);
    } catch {
      window.prompt('Copy interview notes:', md);
    }
  };

  const handleDownloadMarkdown = (session: BriarInterviewSession) => {
    const md = formatInterviewSessionMarkdown(session);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `briar-closet-interview-${session.startedAt.slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  if (minimized && stage === 'live') {
    return (
      <div className="interview-dock interview-dock--minimized" role="region" aria-label="Minimized interview bar">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 16px',
            border: 'none',
            background: 'var(--surface)',
            color: 'var(--ink)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: '#d93025',
              boxShadow: '0 0 0 3px rgba(217,48,37,0.2)',
            }}
          />
          <span>
            Briar’s Live Interview · {formatDuration(elapsedSec)}
          </span>
          <ChevronUp size={15} style={{ color: 'var(--accent)' }} />
        </button>
      </div>
    );
  }

  const activeSummarySession = stage === 'history' ? viewingHistorySession : completedSession;
  const activeVideoDownloadUrl = stage === 'history' ? historyBlobUrl : recordedBlobUrl;

  return (
    <aside className="interview-dock" role="dialog" aria-label="Briar's Feedback & Style Interview Studio">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '12px 15px',
          background: 'var(--accent-soft)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Sparkles size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.2 }}>
              Briar’s Style & App Interview
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-2)', lineHeight: 1.25, marginTop: 2 }}>
              {stage === 'live'
                ? `${activeRecordingMode !== 'none' ? '● Recording · ' : ''}${formatDuration(elapsedSec)} · Browse freely while chatting`
                : 'Robbie’s AI Agent · Sunday User Testing'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {stage === 'live' && (
            <>
              <button
                type="button"
                className="topbar-icon-btn"
                style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
                onClick={() => {
                  const next = !voiceSpeakEnabled;
                  setVoiceSpeakEnabled(next);
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                title={voiceSpeakEnabled ? 'Mute AI spoken voice' : 'Unmute AI spoken voice'}
                aria-label="Toggle AI voice"
              >
                {voiceSpeakEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <button
                type="button"
                className="topbar-icon-btn"
                style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
                onClick={() => setMinimized(true)}
                title="Minimize so you can browse full-screen"
                aria-label="Minimize interview dock"
              >
                <ChevronDown size={15} />
              </button>
            </>
          )}
          {stage !== 'live' && (
            <button
              type="button"
              className="topbar-icon-btn"
              style={{ width: 30, height: 30, minWidth: 30, minHeight: 30 }}
              onClick={onClose}
              aria-label="Close interview studio"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* SETUP STAGE */}
      {stage === 'setup' && (
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 13, overflowY: 'auto' }}>
          <p style={{ fontSize: 13.5, color: 'var(--ink)', lineHeight: 1.48 }}>
            Hi Briar! I’m Robbie’s AI assistant. While you test out your Virtual Closet today, I’d love to do a quick, relaxed interview (~5–8 mins) about how you choose outfits, your personal style, and what you want changed or added.
          </p>

          <div>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--ink-2)',
                marginBottom: 7,
              }}
            >
              How would you like to record this session?
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
              {(
                [
                  { id: 'camera', label: 'Video + Mic Call', icon: <Video size={14} /> },
                  { id: 'screen', label: 'Screen + Mic', icon: <Monitor size={14} /> },
                  { id: 'audio', label: 'Voice Call Only', icon: <Mic size={14} /> },
                  { id: 'none', label: 'Chat Only (No Rec)', icon: <FileText size={14} /> },
                ] as const
              ).map((opt) => {
                const active = recordingChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRecordingChoice(opt.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '9px 11px',
                      borderRadius: 12,
                      border: active ? '1.5px solid var(--accent)' : '1px solid var(--line-strong)',
                      background: active ? 'var(--accent-soft)' : 'var(--bg)',
                      color: active ? 'var(--accent)' : 'var(--ink)',
                      fontSize: 12.5,
                      fontWeight: active ? 600 : 500,
                      textAlign: 'left',
                    }}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 2 }}>
            <button
              id="btn-start-briar-interview"
              type="button"
              className="btn btn--primary"
              style={{ flex: 1 }}
              onClick={() => void handleStartInterview()}
            >
              <Camera size={15} />
              <span>Start Live Interview</span>
            </button>

            {pastSessions.length > 0 && (
              <button
                id="btn-view-past-interviews"
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setViewingHistorySession(pastSessions[0]);
                  setStage('history');
                }}
              >
                <span>Saved Notes ({pastSessions.length})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* LIVE CONVERSATION STAGE */}
      {stage === 'live' && (
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
          {/* Compact Camera / Screen PiP strip when video track is active */}
          {(activeRecordingMode === 'camera' ||
            activeRecordingMode === 'screen') && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 14px',
                background: '#111317',
                color: '#f1f3f4',
              }}
            >
              <video
                ref={videoPreviewRef}
                autoPlay
                muted
                playsInline
                style={{
                  width: 78,
                  height: 54,
                  borderRadius: 8,
                  objectFit: 'cover',
                  background: '#202124',
                  border: '1px solid rgba(255,255,255,0.2)',
                  flexShrink: 0,
                }}
              />
              <div style={{ fontSize: 11.5, lineHeight: 1.35, color: '#dadce0', flex: 1 }}>
                <div style={{ fontWeight: 600, color: '#ffffff' }}>
                  ● Recording {activeRecordingMode === 'screen' ? 'Screen + Audio' : 'Video + Audio'}
                </div>
                <div>Click around any tab or outfit while we talk—you can minimize this box anytime.</div>
              </div>
            </div>
          )}

          {mediaNotice && (
            <div
              style={{
                padding: '7px 13px',
                fontSize: 11.5,
                background: 'var(--g-yellow-50)',
                color: '#202124',
                borderBottom: '1px solid rgba(249,171,0,0.35)',
              }}
            >
              {mediaNotice}
            </div>
          )}

          {/* Transcript Scroll */}
          <div
            ref={chatScrollRef}
            style={{
              padding: '12px 14px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              maxHeight: 280,
              minHeight: 170,
              background: 'var(--bg)',
            }}
          >
            {turns.map((t) => {
              const isAi = t.role === 'assistant';
              return (
                <div
                  key={t.id}
                  style={{
                    alignSelf: isAi ? 'flex-start' : 'flex-end',
                    maxWidth: '89%',
                    padding: '9px 12px',
                    borderRadius: isAi ? '14px 14px 14px 4px' : '14px 14px 4px 14px',
                    background: isAi ? 'var(--surface)' : 'var(--accent)',
                    color: isAi ? 'var(--ink)' : '#ffffff',
                    border: isAi ? '1px solid var(--line)' : 'none',
                    fontSize: 13,
                    lineHeight: 1.45,
                  }}
                >
                  {t.text}
                </div>
              );
            })}
            {thinking && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  padding: '8px 12px',
                  borderRadius: 12,
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  fontSize: 12.5,
                  color: 'var(--ink-2)',
                }}
              >
                Listening & thinking…
              </div>
            )}
          </div>

          {/* Voice + Text Reply Composer */}
          <form
            onSubmit={(e) => void handleSendAnswer(e)}
            style={{
              padding: '10px 12px 12px',
              borderTop: '1px solid var(--line)',
              background: 'var(--surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
              <button
                type="button"
                onClick={toggleDictation}
                title={listening ? 'Stop voice dictation' : 'Speak your answer'}
                aria-label={listening ? 'Stop voice dictation' : 'Speak your answer'}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: listening ? 'none' : '1px solid var(--line-strong)',
                  background: listening ? '#d93025' : 'var(--surface-subtle)',
                  color: listening ? '#ffffff' : 'var(--ink)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {listening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>

              <textarea
                id="briar-interview-input"
                rows={2}
                value={interimSpeech ? `${draftText}${draftText ? ' ' : ''}${interimSpeech}` : draftText}
                onChange={(e) => {
                  setInterimSpeech('');
                  setDraftText(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendAnswer();
                  }
                }}
                placeholder={
                  listening
                    ? 'Listening… speak naturally or type here'
                    : 'Tap the mic to talk or type your thoughts…'
                }
                style={{
                  flex: 1,
                  resize: 'none',
                  padding: '8px 11px',
                  borderRadius: 12,
                  border: '1px solid var(--line-strong)',
                  background: 'var(--bg)',
                  fontSize: 13,
                  lineHeight: 1.38,
                }}
              />

              <button
                id="btn-send-interview-turn"
                type="submit"
                disabled={thinking || !`${draftText} ${interimSpeech}`.trim()}
                className="btn btn--primary btn--sm"
                style={{ height: 38, padding: '0 12px' }}
                aria-label="Send answer"
              >
                <Send size={14} />
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 11.5,
                color: 'var(--ink-2)',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {readyToWrap
                  ? 'All core questions covered — wrap up anytime!'
                  : `Question ${Math.min(turns.filter((t) => t.role === 'assistant').length, 6)} of ~6`}
              </span>

              <button
                id="btn-finish-briar-interview"
                type="button"
                disabled={synthesizing}
                onClick={() => void handleFinishSession()}
                className={readyToWrap ? 'btn btn--green btn--sm' : 'btn btn--sm'}
                style={{ height: 30, padding: '0 11px', fontSize: 12 }}
              >
                <Square size={11} fill="currentColor" />
                <span>{synthesizing ? 'Saving Notes…' : 'Finish & Save Notes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUMMARY / HISTORY STAGE */}
      {(stage === 'summary' || stage === 'history') && activeSummarySession && (
        <div
          style={{
            padding: 15,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            overflowY: 'auto',
            maxHeight: 430,
          }}
        >
          {stage === 'history' && pastSessions.length > 1 && (
            <select
              value={activeSummarySession.id}
              onChange={(e) => {
                const found = pastSessions.find((s) => s.id === e.target.value);
                if (found) setViewingHistorySession(found);
              }}
              style={{
                height: 36,
                borderRadius: 10,
                border: '1px solid var(--line-strong)',
                padding: '0 10px',
                fontSize: 12.5,
                background: 'var(--bg)',
              }}
            >
              {pastSessions.map((s, idx) => (
                <option key={s.id} value={s.id}>
                  Session {pastSessions.length - idx} · {new Date(s.startedAt).toLocaleDateString()} ({s.turns.filter((t) => t.role === 'user').length} answers)
                </option>
              ))}
            </select>
          )}

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'var(--g-green-50)',
              border: '1px solid rgba(30, 142, 62, 0.25)',
              fontSize: 12.5,
              color: '#174ea6',
            }}
          >
            <strong style={{ color: '#137333' }}>Saved & synced!</strong> Briar’s interview notes are saved and synced to Robbie’s Virtual Closet so updates can be built right away.
          </div>

          {activeSummarySession.summary && (
            <div style={{ fontSize: 12.5, lineHeight: 1.48, color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p>{activeSummarySession.summary.executiveSummary}</p>
              {activeSummarySession.summary.prioritizedFeatureRequests.length > 0 && (
                <div>
                  <div style={{ fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase', color: 'var(--ink-2)', marginBottom: 3 }}>
                    Top Requested Updates
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {activeSummarySession.summary.prioritizedFeatureRequests.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => void handleCopyMarkdown(activeSummarySession)}
            >
              {copiedFlag ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedFlag ? 'Copied Notes!' : 'Copy Notes'}</span>
            </button>

            <button
              type="button"
              className="btn btn--sm"
              onClick={() => handleDownloadMarkdown(activeSummarySession)}
            >
              <Download size={14} />
              <span>Download Notes (.md)</span>
            </button>

            {activeVideoDownloadUrl && (
              <a
                href={activeVideoDownloadUrl}
                download={`briar-interview-${activeSummarySession.startedAt.slice(0, 10)}.${recordedMime.includes('mp4') ? 'mp4' : 'webm'}`}
                className="btn btn--sm"
                style={{ textDecoration: 'none' }}
              >
                <Video size={14} />
                <span>Download Recording</span>
              </a>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 4 }}>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => setStage('setup')}
            >
              Start Another Session
            </button>
            <button
              type="button"
              className="btn btn--sm"
              onClick={onClose}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
