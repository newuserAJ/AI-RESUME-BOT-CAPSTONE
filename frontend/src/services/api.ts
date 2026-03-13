import axios from 'axios';

const API_BASE_URL = '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Resume API
export const uploadResume = async (file: File, numQuestions: number = 5) => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post(`/resume/upload?num_questions=${numQuestions}`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const getSession = async (sessionId: string) => {
  const response = await api.get(`/resume/session/${sessionId}`);
  return response.data;
};

// Interview API
export const startInterview = async (sessionId: string) => {
  const response = await api.post(`/interview/start/${sessionId}`);
  return response.data;
};

export const submitAnswer = async (
  sessionId: string,
  questionId: number,
  answer: string,
  confidenceScore: number
) => {
  const response = await api.post(`/interview/submit/${sessionId}`, {
    question_id: questionId,
    answer,
    confidence_score: confidenceScore,
  });
  return response.data;
};

export const completeInterview = async (sessionId: string, overallConfidence?: number) => {
  const params = overallConfidence ? `?overall_confidence=${overallConfidence}` : '';
  const response = await api.post(`/interview/complete/${sessionId}${params}`);
  return response.data;
};

export const getInterviewStatus = async (sessionId: string) => {
  const response = await api.get(`/interview/status/${sessionId}`);
  return response.data;
};

export const transcribeAudio = async (audioBlob: Blob) => {
  const formData = new FormData();
  formData.append('file', audioBlob, 'recording.webm');

  const response = await api.post('/interview/transcribe', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Analysis API
export const generateAnalysis = async (sessionId: string) => {
  const response = await api.post(`/analysis/generate/${sessionId}`);
  return response.data;
};

export const getReport = async (sessionId: string) => {
  const response = await api.get(`/analysis/report/${sessionId}`);
  return response.data;
};

export const getSummary = async (sessionId: string) => {
  const response = await api.get(`/analysis/summary/${sessionId}`);
  return response.data;
};

export default api;
