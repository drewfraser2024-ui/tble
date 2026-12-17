'use client';

import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useEffect, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';

interface VoiceToTextButtonProps {
  onTranscript: (text: string) => void;
}

export default function VoiceToTextButton({ onTranscript }: VoiceToTextButtonProps) {
  const { isListening, transcript, isSupported, startListening, stopListening, setTranscript } =
    useSpeechRecognition();

  // The browser Web Speech API isn't available inside the iOS/Android WKWebView
  // the native app runs in, so detect the native app and hide the button there.
  // (Native voice input will ship via a Capacitor speech plugin in a future app update.)
  // useSyncExternalStore gives a server value of false and the real client value
  // without a hydration mismatch or a setState-in-effect.
  const isNativeApp = useSyncExternalStore(
    () => () => {},
    () => Capacitor.isNativePlatform(),
    () => false,
  );

  useEffect(() => {
    if (transcript) {
      onTranscript(transcript);
      setTranscript('');
    }
  }, [transcript, onTranscript, setTranscript]);

  // Only show the mic where it actually works: not in the native app, and only
  // in browsers that support speech recognition. Elsewhere, render nothing so
  // there's no dead/greyed-out button.
  if (isNativeApp || !isSupported) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={isListening ? stopListening : startListening}
      title={isListening ? 'Stop recording' : 'Start voice input'}
      className={`p-2 rounded-full transition-colors ${
        isListening
          ? 'bg-pink text-white voice-pulse'
          : 'bg-turquoise/15 text-turquoise hover:bg-turquoise/25'
      }`}
    >
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
      </svg>
    </button>
  );
}
