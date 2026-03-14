import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Video, VideoOff, Mic, MicOff, ChevronRight, AlertCircle, Volume2, Volume1 } from 'lucide-react';
import { useInterview } from '../context/InterviewContext';
import { startInterview, submitAnswer, completeInterview, getSession, transcribeAudio } from '../services/api';

interface Answer {
  questionId: number;
  answer: string;
  audioBlob?: Blob;
  speechMetrics: {
    avgVolume: number;
    speechRate: number;
    pauseCount: number;
    totalDuration: number;
  };
}

// Speech Recognition types
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

const Interview = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { interviewData, setInterviewData } = useInterview();

  // State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [isBotSpeaking, setIsBotSpeaking] = useState(false);

  // Speech metrics for current answer
  const speechMetricsRef = useRef({
    avgVolume: 0,
    speechRate: 0,
    pauseCount: 0,
    totalDuration: 0,
    volumeSamples: [] as number[],
    wordCount: 0,
    startTime: 0,
    silentFrames: 0,
  });

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const volumeIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isRecordingRef = useRef(false);
  const liveTranscriptionTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hasBrowserSpeechWorkedRef = useRef<boolean>(false);
  const ttsUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // TTS: Speak a question aloud using the browser's built-in SpeechSynthesis
  const speakQuestion = useCallback((text: string) => {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    utterance.lang = 'en-US';

    // Try to pick a natural-sounding voice
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => v.lang.startsWith('en') && v.name.toLowerCase().includes('female'))
      || voices.find(v => v.lang.startsWith('en') && v.name.toLowerCase().includes('google'))
      || voices.find(v => v.lang.startsWith('en'));
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => setIsBotSpeaking(true);
    utterance.onend = () => setIsBotSpeaking(false);
    utterance.onerror = () => setIsBotSpeaking(false);

    ttsUtteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, []);

  // Stop TTS if currently speaking
  const stopBotSpeaking = useCallback(() => {
    window.speechSynthesis.cancel();
    setIsBotSpeaking(false);
  }, []);

  // Load session data if not available
  useEffect(() => {
    const loadSession = async () => {
      if (!interviewData && sessionId) {
        try {
          const data = await getSession(sessionId);
          setInterviewData({
            sessionId: data.session_id,
            candidateName: data.candidate_name,
            parsedData: data.resume_data,
            questions: data.questions,
            totalQuestions: data.questions?.length || 0,
          });
        } catch {
          setError('Session not found. Please upload your resume again.');
        }
      }
      setIsLoading(false);
    };

    loadSession();
  }, [sessionId, interviewData, setInterviewData]);

  // Helper: create a fresh SpeechRecognition instance
  const createRecognition = useCallback(() => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      setError('Speech recognition is not supported in this browser. Please use Chrome.');
      return null;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      hasBrowserSpeechWorkedRef.current = true;
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcript + ' ';
          // Count words for speech rate
          const words = transcript.trim().split(/\s+/).length;
          speechMetricsRef.current.wordCount += words;
        } else {
          interim += transcript;
        }
      }

      if (final) {
        setCurrentTranscript(prev => prev + final);
      }
      setInterimTranscript(interim);
      setIsSpeaking(interim.length > 0 || final.length > 0);
    };

    recognition.onend = () => {
      // Restart if still recording (handles Chrome's automatic timeouts)
      if (isRecordingRef.current) {
        try {
          recognition.start();
        } catch (e) {
          console.log('Recognition restart error:', e);
        }
      }
    };

    recognition.onerror = (event: Event & { error?: string }) => {
      const errorType = (event as { error?: string }).error || 'unknown';
      console.log('Speech recognition error:', errorType);

      // Only show user-facing errors for non-recoverable issues
      if (errorType === 'not-allowed') {
        setError('Microphone access denied. Please allow microphone permissions and try again.');
      } else if (errorType === 'audio-capture') {
        setError('No microphone found. Please connect a microphone and try again.');
      }
      // 'network', 'no-speech', and 'aborted' are transient — onend will auto-restart
    };

    return recognition;
  }, []);

  // Cleanup recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (_) { /* ignore */ }
        recognitionRef.current = null;
      }
    };
  }, []);

  // Start camera and audio
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: true,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      streamRef.current = stream;
      setIsCameraOn(true);

      // Setup audio analysis
      audioContextRef.current = new AudioContext();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      source.connect(analyserRef.current);

      // Setup media recorder for audio
      const audioStream = new MediaStream(stream.getAudioTracks());
      mediaRecorderRef.current = new MediaRecorder(audioStream);

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

    } catch (err) {
      console.error('Error accessing camera:', err);
      setError('Unable to access camera/microphone. Please ensure you have granted permissions.');
    }
  };

  // Stop camera
  const stopCamera = useCallback(() => {
    // Stop recording first if active, to clean up timers and speech recognition
    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (_) { /* ignore */ }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      setIsSpeaking(false);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    if (volumeIntervalRef.current) {
      clearInterval(volumeIntervalRef.current);
    }
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
    }
    if (liveTranscriptionTimerRef.current) {
      clearInterval(liveTranscriptionTimerRef.current);
    }
    stopBotSpeaking();
    setIsCameraOn(false);
  }, []);

  // Start recording answer
  const startRecording = () => {
    if (!isCameraOn) {
      setError('Please enable camera first');
      return;
    }

    // Stop bot speaking before user starts answering
    stopBotSpeaking();

    // Reset state
    hasBrowserSpeechWorkedRef.current = false;
    setCurrentTranscript('');
    setInterimTranscript('');
    audioChunksRef.current = [];
    speechMetricsRef.current = {
      avgVolume: 0,
      speechRate: 0,
      pauseCount: 0,
      totalDuration: 0,
      volumeSamples: [],
      wordCount: 0,
      startTime: Date.now(),
      silentFrames: 0,
    };
    setRecordingTime(0);
    setError(null);

    // Abort any previous recognition instance and create a fresh one
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch (_) { /* ignore */ }
      recognitionRef.current = null;
    }

    const recognition = createRecognition();
    if (recognition) {
      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch (e) {
        console.error('Failed to start speech recognition:', e);
        setError('Failed to start speech recognition. Please refresh and try again.');
      }
    }

    // Start media recorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
      mediaRecorderRef.current.start(100);
    }

    // Start live transcription fallback timer (every 4 seconds)
    liveTranscriptionTimerRef.current = setInterval(async () => {
      if (hasBrowserSpeechWorkedRef.current || !isRecordingRef.current) return;

      const chunks = audioChunksRef.current;
      if (chunks.length === 0) return;

      const audioBlob = new Blob(chunks, { type: 'audio/webm' });
      try {
        const response = await transcribeAudio(audioBlob);
        if (response && response.transcript) {
          const text = response.transcript.trim();
          if (text) {
            setCurrentTranscript(text);
          }
        }
      } catch (err) {
        console.log('Live transcription fallback chunk failed:', err);
      }
    }, 4000);

    // Start volume monitoring
    volumeIntervalRef.current = setInterval(() => {
      if (analyserRef.current) {
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        setVolumeLevel(average);

        // Track volume samples for confidence calculation
        speechMetricsRef.current.volumeSamples.push(average);

        // Detect pauses (low volume)
        if (average < 10) {
          speechMetricsRef.current.silentFrames++;
          if (speechMetricsRef.current.silentFrames === 20) {
            // 2 seconds of silence = 1 pause
            speechMetricsRef.current.pauseCount++;
            speechMetricsRef.current.silentFrames = 0;
          }
        } else {
          speechMetricsRef.current.silentFrames = 0;
        }
      }
    }, 100);

    // Start recording timer
    recordingTimerRef.current = setInterval(() => {
      setRecordingTime(prev => prev + 1);
    }, 1000);

    setIsRecording(true);
    isRecordingRef.current = true;
  };

  // Stop recording answer
  const stopRecording = useCallback(() => {
    isRecordingRef.current = false;

    // Stop speech recognition — abort and discard the instance
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (_) { /* ignore */ }
      recognitionRef.current = null;
    }

    // Stop media recorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }

    // Stop timers
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (volumeIntervalRef.current) {
      clearInterval(volumeIntervalRef.current);
      volumeIntervalRef.current = null;
    }
    if (liveTranscriptionTimerRef.current) {
      clearInterval(liveTranscriptionTimerRef.current);
      liveTranscriptionTimerRef.current = null;
    }

    // Calculate final metrics
    const duration = (Date.now() - speechMetricsRef.current.startTime) / 1000;
    const samples = speechMetricsRef.current.volumeSamples;
    const avgVolume = samples.length > 0
      ? samples.reduce((a, b) => a + b, 0) / samples.length
      : 0;
    const speechRate = duration > 0 ? (speechMetricsRef.current.wordCount / duration) * 60 : 0;

    speechMetricsRef.current.avgVolume = avgVolume;
    speechMetricsRef.current.speechRate = speechRate;
    speechMetricsRef.current.totalDuration = duration;

    setIsRecording(false);
    setIsSpeaking(false);
  }, []);

  // Start interview on component mount
  // Auto-speak the current question whenever it changes
  useEffect(() => {
    if (interviewData && interviewData.questions[currentQuestionIndex]) {
      // Small delay to let voices load on first render
      const timer = setTimeout(() => {
        speakQuestion(interviewData.questions[currentQuestionIndex].question);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [currentQuestionIndex, interviewData, speakQuestion]);

  useEffect(() => {
    if (sessionId && interviewData) {
      startInterview(sessionId).catch(console.error);
    }
  }, [sessionId, interviewData]);

  // Handle answer submission
  const handleSubmitAnswer = async () => {
    if (isRecording) {
      stopRecording();
      // Wait a moment for the recording to finish
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Create audio blob from recorded chunks
    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });

    let finalTranscript = currentTranscript.trim();

    // If SpeechRecognition failed (transcript empty) but we have audio, use backend fallback
    if (!finalTranscript && audioBlob.size > 0) {
      setIsSubmitting(true);
      try {
        const response = await transcribeAudio(audioBlob);
        if (response && response.transcript) {
          finalTranscript = response.transcript.trim();
          setCurrentTranscript(finalTranscript); // update UI
        }
      } catch (err) {
        console.error('Backend transcription failed:', err);
      }
    }

    if (!finalTranscript || !sessionId || !interviewData) {
      setIsSubmitting(false);
      setError('Please record your answer first. No audio was detected.');
      return;
    }

    setIsSubmitting(true);
    const currentQuestion = interviewData.questions[currentQuestionIndex];

    try {
      // Calculate speech confidence (0-100)
      const metrics = speechMetricsRef.current;
      const volumeScore = Math.min(100, (metrics.avgVolume / 40) * 100);
      const rateScore = metrics.speechRate >= 100 && metrics.speechRate <= 160 ? 100 :
        metrics.speechRate < 100 ? (metrics.speechRate / 100) * 100 :
          Math.max(0, 100 - (metrics.speechRate - 160) * 2);
      const pauseScore = Math.max(0, 100 - (metrics.pauseCount * 15));

      const speechConfidence = Math.round(volumeScore * 0.4 + rateScore * 0.3 + pauseScore * 0.3);

      // Submit answer
      await submitAnswer(sessionId, currentQuestion.id, finalTranscript, speechConfidence);

      // Save answer locally
      const newAnswer: Answer = {
        questionId: currentQuestion.id,
        answer: currentTranscript,
        audioBlob,
        speechMetrics: {
          avgVolume: metrics.avgVolume,
          speechRate: metrics.speechRate,
          pauseCount: metrics.pauseCount,
          totalDuration: metrics.totalDuration,
        },
      };
      const updatedAnswers = [...answers, newAnswer];
      setAnswers(updatedAnswers);

      // Move to next question or finish
      if (currentQuestionIndex < interviewData.questions.length - 1) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
        setCurrentTranscript('');
        setInterimTranscript('');
        setRecordingTime(0);
        audioChunksRef.current = [];
      } else {
        // Calculate overall confidence from all answers
        const allSpeechConfidences = updatedAnswers.map(a => {
          const volScore = Math.min(100, (a.speechMetrics.avgVolume / 40) * 100);
          const rateScore = a.speechMetrics.speechRate >= 100 && a.speechMetrics.speechRate <= 160 ? 100 :
            a.speechMetrics.speechRate < 100 ? (a.speechMetrics.speechRate / 100) * 100 :
              Math.max(0, 100 - (a.speechMetrics.speechRate - 160) * 2);
          const pauseScore = Math.max(0, 100 - (a.speechMetrics.pauseCount * 15));
          return volScore * 0.4 + rateScore * 0.3 + pauseScore * 0.3;
        });

        const avgConfidence = Math.round(
          allSpeechConfidences.reduce((a, b) => a + b, 0) / allSpeechConfidences.length
        );

        await completeInterview(sessionId, avgConfidence);
        stopCamera();
        navigate(`/report/${sessionId}`);
      }
    } catch (err) {
      console.error('Error submitting answer:', err);
      setError('Failed to submit answer. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Format time
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      stopBotSpeaking();
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, [stopCamera]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading interview...</p>
        </div>
      </div>
    );
  }

  if (!interviewData) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Session Not Found</h2>
          <p className="text-gray-600 mb-4">Please upload your resume to start a new interview.</p>
          <button onClick={() => navigate('/')} className="btn-primary">
            Go Back Home
          </button>
        </div>
      </div>
    );
  }

  const currentQuestion = interviewData.questions[currentQuestionIndex];
  const progress = ((currentQuestionIndex + 1) / interviewData.questions.length) * 100;

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Voice Interview Session
          </h1>
          <p className="text-gray-600">
            Welcome, {interviewData.candidateName || 'Candidate'} - Speak your answers clearly
          </p>
        </div>

        {/* Progress Bar */}
        <div className="mb-6">
          <div className="flex justify-between text-sm text-gray-600 mb-2">
            <span>Question {currentQuestionIndex + 1} of {interviewData.questions.length}</span>
            <span>{Math.round(progress)}% Complete</span>
          </div>
          <div className="progress-bar">
            <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
            <p className="text-red-700">{error}</p>
            <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">×</button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Video Section */}
          <div className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Video Recording</h2>

            <div className="video-container mb-4 relative">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={isCameraOn ? 'w-full h-full object-cover' : 'hidden'}
              />
              {!isCameraOn && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-800 rounded-lg">
                  <div className="text-center text-white">
                    <VideoOff className="w-16 h-16 mx-auto mb-2 opacity-50" />
                    <p>Camera is off</p>
                    <p className="text-sm text-gray-400 mt-1">Enable camera to start</p>
                  </div>
                </div>
              )}
              {isRecording && (
                <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/50 px-3 py-1 rounded-full">
                  <span className="recording-indicator w-3 h-3 bg-red-500 rounded-full"></span>
                  <span className="text-white text-sm font-medium">{formatTime(recordingTime)}</span>
                </div>
              )}
              {/* Volume indicator */}
              {isRecording && (
                <div className="absolute bottom-4 left-4 right-4">
                  <div className="flex items-center gap-2 bg-black/50 p-2 rounded-lg">
                    <Volume2 className={`w-5 h-5 ${isSpeaking ? 'text-green-400' : 'text-gray-400'}`} />
                    <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-100 ${volumeLevel > 20 ? 'bg-green-500' : 'bg-gray-500'}`}
                        style={{ width: `${Math.min(100, volumeLevel * 2)}%` }}
                      />
                    </div>
                    <span className="text-white text-xs w-16">
                      {isSpeaking ? 'Speaking...' : 'Silent'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Camera Controls */}
            <div className="flex justify-center gap-4 mb-4">
              <button
                onClick={isCameraOn ? stopCamera : startCamera}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${isCameraOn
                  ? 'bg-red-100 text-red-600 hover:bg-red-200'
                  : 'bg-green-100 text-green-600 hover:bg-green-200'
                  }`}
              >
                {isCameraOn ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                {isCameraOn ? 'Stop Camera' : 'Start Camera'}
              </button>
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={!isCameraOn}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${!isCameraOn
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : isRecording
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-blue-100 text-blue-600 hover:bg-blue-200'
                  }`}
              >
                {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                {isRecording ? 'Stop Recording' : 'Start Recording'}
              </button>
            </div>

            {/* Recording Status */}
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              {!isCameraOn ? (
                <p className="text-sm text-gray-500">👆 Click "Start Camera" to begin</p>
              ) : !isRecording ? (
                <p className="text-sm text-gray-500">🎤 Click "Start Recording" and speak your answer</p>
              ) : (
                <p className="text-sm text-green-600 font-medium">
                  {isSpeaking ? '🎤 Listening... keep speaking!' : '⏳ Waiting for you to speak...'}
                </p>
              )}
            </div>
          </div>

          {/* Question & Answer Section */}
          <div className="card">
            <div className="mb-6">
              <span className="inline-block px-3 py-1 bg-primary-100 text-primary-700 rounded-full text-sm font-medium mb-3">
                {currentQuestion.type} • {currentQuestion.skill_area}
              </span>
              <h2 className="text-xl font-semibold text-gray-900">
                {currentQuestion.question}
              </h2>
              <button
                onClick={() => speakQuestion(currentQuestion.question)}
                disabled={isBotSpeaking}
                className={`mt-3 flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${isBotSpeaking
                    ? 'bg-purple-100 text-purple-700 cursor-default'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
              >
                <Volume1 className={`w-4 h-4 ${isBotSpeaking ? 'animate-pulse' : ''}`} />
                {isBotSpeaking ? 'Speaking...' : '🔊 Replay Question'}
              </button>
            </div>

            {/* Transcribed Answer Display */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Your Answer (Voice Transcription)
              </label>
              <div className="min-h-48 max-h-64 p-4 bg-gray-50 rounded-lg border border-gray-200 overflow-y-auto">
                {currentTranscript || interimTranscript ? (
                  <p className="text-gray-800 leading-relaxed">
                    {currentTranscript}
                    <span className="text-blue-500 italic">{interimTranscript}</span>
                  </p>
                ) : (
                  <p className="text-gray-400 italic text-center py-8">
                    {isRecording
                      ? '🎤 Start speaking... your words will appear here in real-time'
                      : '👆 Click "Start Recording" and speak your answer'}
                  </p>
                )}
              </div>
              <div className="flex justify-between text-sm text-gray-500 mt-2">
                <span>{currentTranscript.split(' ').filter(w => w).length} words</span>
                {isRecording && <span className="text-red-500 flex items-center gap-1">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span> Recording
                </span>}
              </div>
            </div>

            <button
              onClick={handleSubmitAnswer}
              disabled={(!currentTranscript.trim() && audioChunksRef.current.length === 0) || isSubmitting}
              className={`w-full py-3 px-6 rounded-lg font-semibold text-white flex items-center justify-center gap-2 transition-all duration-200 ${(!currentTranscript.trim() && audioChunksRef.current.length === 0) || isSubmitting
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-primary-600 hover:bg-primary-700 hover:shadow-lg'
                }`}
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Analyzing...
                </>
              ) : currentQuestionIndex < interviewData.questions.length - 1 ? (
                <>
                  Next Question
                  <ChevronRight className="w-5 h-5" />
                </>
              ) : (
                <>
                  Finish Interview & Get Results
                  <ChevronRight className="w-5 h-5" />
                </>
              )}
            </button>

            {/* Tips */}
            <div className="mt-6 p-4 bg-blue-50 rounded-lg">
              <h4 className="font-medium text-blue-900 mb-2">🎯 Voice Interview Tips</h4>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>• Speak clearly and at a steady pace</li>
                <li>• Look at the camera while speaking</li>
                <li>• Avoid long pauses - they affect confidence score</li>
                <li>• Your speech is transcribed in real-time</li>
                <li>• Confidence is calculated at the end</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Interview;
