import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, FileText, Sparkles, ArrowRight, AlertCircle } from 'lucide-react';
import { uploadResume } from '../services/api';
import { useInterview } from '../context/InterviewContext';

const Home = () => {
  const navigate = useNavigate();
  const { setInterviewData } = useInterview();
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [numQuestions, setNumQuestions] = useState(5);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && (droppedFile.name.endsWith('.pdf') || droppedFile.name.endsWith('.docx'))) {
      setFile(droppedFile);
      setError(null);
    } else {
      setError('Please upload a PDF or DOCX file');
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await uploadResume(file, numQuestions);

      setInterviewData({
        sessionId: response.session_id,
        candidateName: response.candidate_name,
        parsedData: response.parsed_data,
        questions: response.questions,
        totalQuestions: response.total_questions,
      });

      navigate(`/interview/${response.session_id}`);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to upload resume. Please try again.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">

        {/* Header */}
        <div className="text-center mb-10 animate-fade-in">
          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium mb-4 glass"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Sparkles className="w-4 h-4 text-primary-500" />
            Step 1 of 3
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3" style={{ color: 'var(--text-primary)' }}>
            Upload Your Resume
          </h1>
          <p style={{ color: 'var(--text-secondary)' }} className="text-lg">
            Our AI will analyze it and generate personalized interview questions.
          </p>
        </div>

        {/* Upload Card */}
        <div className="card animate-slide-up">
          {/* Drag and Drop Zone */}
          <div
            className={`relative rounded-2xl p-10 text-center transition-all duration-300 cursor-pointer ${isDragging
              ? 'scale-[1.02]'
              : ''
              }`}
            style={{
              border: `2px dashed ${isDragging ? '#6366f1' : file ? '#22c55e' : 'var(--border-glass)'
                }`,
              background: isDragging
                ? 'rgba(99, 102, 241, 0.05)'
                : file
                  ? 'rgba(34, 197, 94, 0.05)'
                  : 'transparent',
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept=".pdf,.docx"
              onChange={handleFileSelect}
              className="hidden"
              id="file-upload"
            />
            <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center justify-center">
              {file ? (
                <FileText className="w-12 h-12 mb-4 text-green-500" />
              ) : (
                <Upload
                  className={`w-12 h-12 mb-4 transition-transform duration-300 ${isDragging ? 'animate-bounce text-primary-500' : ''
                    }`}
                  style={{ color: isDragging ? undefined : 'var(--text-muted)' }}
                />
              )}
              {file ? (
                <div>
                  <p className="text-lg font-semibold text-green-500">{file.name}</p>
                  <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                    File selected — click to change
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-lg font-medium" style={{ color: 'var(--text-primary)' }}>
                    Drag & drop your resume
                  </p>
                  <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                    or click to browse · PDF, DOCX supported
                  </p>
                </div>
              )}
            </label>
          </div>

          {/* Number of Questions */}
          <div className="mt-6">
            <label htmlFor="num-questions" className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
              Number of Interview Questions
            </label>
            <select
              id="num-questions"
              value={numQuestions}
              onChange={(e) => setNumQuestions(Number(e.target.value))}
              className="input-field"
            >
              <option value={3}>3 Questions — Quick Warm-up</option>
              <option value={5}>5 Questions — Standard Screening</option>
              <option value={7}>7 Questions — Thorough Interview</option>
              <option value={10}>10 Questions — Comprehensive Practice</option>
            </select>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mt-4 p-3 rounded-xl flex items-center gap-2" style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
              <p className="text-red-500 text-sm">{error}</p>
            </div>
          )}

          {/* Submit Button */}
          <button
            onClick={handleUpload}
            disabled={!file || isLoading}
            className={`w-full mt-8 py-3.5 px-6 rounded-xl font-semibold text-white flex items-center justify-center gap-2 transition-all duration-300 ${!file || isLoading
              ? 'opacity-40 cursor-not-allowed'
              : 'hover:scale-[1.02]'
              }`}
            style={{
              background: !file || isLoading
                ? 'var(--text-muted)'
                : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              boxShadow: !file || isLoading ? 'none' : '0 4px 15px rgba(99, 102, 241, 0.35)',
            }}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Analyzing Resume...
              </span>
            ) : (
              <>
                Start Interview <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Home;
