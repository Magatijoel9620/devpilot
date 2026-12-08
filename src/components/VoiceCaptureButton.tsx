"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";

type SpeechAlternative = { transcript: string };
type SpeechResult = { 0: SpeechAlternative; isFinal: boolean };
type SpeechResultList = { length: number; [index: number]: SpeechResult };
type SpeechRecognitionEventLike = { resultIndex: number; results: SpeechResultList };
type SpeechRecognitionErrorLike = { error: string };
type RecognitionLike = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
};
type SpeechRecognitionConstructor = new () => RecognitionLike;

type SpeechWindow = Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };

export default function VoiceCaptureButton({ onTranscript, onMessage }: { onTranscript: (value: string) => void; onMessage?: (message: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<RecognitionLike | null>(null);

  useEffect(() => {
    const speechWindow = window as SpeechWindow;
    setSupported(Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition));
    return () => { recognitionRef.current?.stop(); };
  }, []);

  const toggle = () => {
    const speechWindow = window as SpeechWindow;
    const Constructor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Constructor) { onMessage?.("Voice capture is not supported in this browser. You can still type your task."); return; }
    if (listening) { recognitionRef.current?.stop(); return; }
    const recognition = new Constructor();
    recognition.lang = "en-KE";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from({ length: event.results.length }, (_, index) => event.results[index]?.[0]?.transcript ?? "").join(" ").trim();
      if (transcript) onTranscript(transcript);
    };
    recognition.onerror = (event) => onMessage?.(event.error === "not-allowed" ? "Microphone permission was denied. Allow microphone access to use voice capture." : `Voice capture stopped: ${event.error}.`);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try { recognition.start(); setListening(true); }
    catch { setListening(false); onMessage?.("Voice capture could not start. Check microphone access and try again."); }
  };

  return <div className="voice-capture-control"><button type="button" className={`btn btn-secondary voice-capture-button ${listening ? "is-listening" : ""}`} onClick={toggle} aria-pressed={listening} aria-label={listening ? "Stop voice capture" : "Start voice capture"}><span className="voice-capture-pulse" />{listening ? <MicOff size={14}/> : <Mic size={14}/>} {listening ? "Listening…" : "Speak task"}</button><span role="status" aria-live="polite">{supported ? "Voice input is optional; review the transcript before saving." : "Voice input is not available in this browser."}</span></div>;
}
