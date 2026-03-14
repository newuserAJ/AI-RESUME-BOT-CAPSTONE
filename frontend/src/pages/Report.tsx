import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FileText,
  Award,
  TrendingUp,
  MessageCircle,
  Target,
  AlertCircle,
  CheckCircle,
  XCircle,
  Download,
  Home,
  FileDown,
} from 'lucide-react';
import { generateAnalysis, getReport } from '../services/api';

interface ReportData {
  generated_at: string;
  candidate_info: {
    name: string;
    email: string;
    skills: string[];
  };
  interview_summary: {
    total_questions: number;
    questions_answered: number;
  };
  scores: {
    overall_score: number;
    relevance_score: number;
    clarity_score: number;
    depth_score: number;
    confidence_score: number;
    confidence_category: string;
  };
  detailed_analysis: Array<{
    question_id: number;
    relevance_score: number;
    clarity_score: number;
    depth_score: number;
    confidence_score: number;
    speech_confidence?: number;
    answer_quality?: number;
    strengths: string[];
    areas_for_improvement: string[];
    feedback: string;
  }>;
  strengths: string[];
  areas_for_improvement: string[];
  recommendation: {
    verdict: string;
    summary: string;
    score: number;
  };
  confidence_analysis: {
    overall_confidence: number;
    speech_confidence?: number;
    answer_quality?: number;
    category: string;
    interpretation: string;
    per_question_confidence: number[];
  };
}

const Report = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [report, setReport] = useState<ReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchReport = async () => {
      if (!sessionId) return;

      try {
        let response;
        try {
          response = await getReport(sessionId);
        } catch {
          response = await generateAnalysis(sessionId);
        }
        setReport(response.report);
      } catch (err) {
        console.error('Error fetching report:', err);
        setError('Failed to generate report. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchReport();
  }, [sessionId]);

  const getScoreColor = (score: number) => {
    if (score >= 80) return '#22c55e';
    if (score >= 60) return '#6366f1';
    if (score >= 40) return '#f59e0b';
    return '#ef4444';
  };

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'rgba(34, 197, 94, 0.1)';
    if (score >= 60) return 'rgba(99, 102, 241, 0.1)';
    if (score >= 40) return 'rgba(245, 158, 11, 0.1)';
    return 'rgba(239, 68, 68, 0.1)';
  };

  const getVerdictStyle = (verdict: string) => {
    if (verdict.includes('Strong')) return { bg: 'rgba(34, 197, 94, 0.08)', border: 'rgba(34, 197, 94, 0.2)', icon: <CheckCircle className="w-8 h-8 text-green-500" /> };
    if (verdict.includes('Good')) return { bg: 'rgba(99, 102, 241, 0.08)', border: 'rgba(99, 102, 241, 0.2)', icon: <CheckCircle className="w-8 h-8 text-primary-500" /> };
    if (verdict.includes('Potential')) return { bg: 'rgba(245, 158, 11, 0.08)', border: 'rgba(245, 158, 11, 0.2)', icon: <AlertCircle className="w-8 h-8 text-amber-500" /> };
    return { bg: 'rgba(239, 68, 68, 0.08)', border: 'rgba(239, 68, 68, 0.2)', icon: <XCircle className="w-8 h-8 text-red-500" /> };
  };

  const downloadReport = () => {
    if (!report) return;

    const reportText = `
AI INTERVIEW ANALYSIS REPORT
============================
Generated: ${new Date(report.generated_at).toLocaleString()}

CANDIDATE INFORMATION
---------------------
Name: ${report.candidate_info.name}
Email: ${report.candidate_info.email}
Skills: ${report.candidate_info.skills.join(', ')}

INTERVIEW SUMMARY
-----------------
Total Questions: ${report.interview_summary.total_questions}
Questions Answered: ${report.interview_summary.questions_answered}

PERFORMANCE SCORES
------------------
Overall Score: ${report.scores.overall_score}%
Relevance Score: ${report.scores.relevance_score}%
Clarity Score: ${report.scores.clarity_score}%
Depth Score: ${report.scores.depth_score}%
Speech Confidence Score: ${report.scores.confidence_score}% (${report.scores.confidence_category})

STRENGTHS
---------
${report.strengths.map(s => `• ${s}`).join('\n')}

AREAS FOR IMPROVEMENT
---------------------
${report.areas_for_improvement.map(a => `• ${a}`).join('\n')}

RECOMMENDATION
--------------
Verdict: ${report.recommendation.verdict}
${report.recommendation.summary}

SPEECH CONFIDENCE ANALYSIS
--------------------------
${report.confidence_analysis.interpretation}
    `.trim();

    const blob = new Blob([reportText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-report-${sessionId}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadAsPdf = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500 mx-auto mb-4"></div>
          <p style={{ color: 'var(--text-secondary)' }}>Generating your analysis report...</p>
          <p className="text-sm mt-2" style={{ color: 'var(--text-muted)' }}>This may take a moment</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Error</h2>
          <p className="mb-4" style={{ color: 'var(--text-secondary)' }}>{error || 'Report not available'}</p>
          <button onClick={() => navigate('/setup')} className="btn-primary">
            Go Back Home
          </button>
        </div>
      </div>
    );
  }

  const verdictStyle = getVerdictStyle(report.recommendation.verdict);

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-5xl mx-auto animate-fade-in">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
              Interview Analysis Report
            </h1>
            <p style={{ color: 'var(--text-secondary)' }}>
              Generated on {new Date(report.generated_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex gap-3 mt-4 md:mt-0 flex-wrap">
            <button onClick={downloadAsPdf} className="btn-primary flex items-center gap-2">
              <FileDown className="w-4 h-4" />
              Download PDF
            </button>
            <button onClick={downloadReport} className="btn-secondary flex items-center gap-2">
              <Download className="w-4 h-4" />
              Download TXT
            </button>
            <button onClick={() => navigate('/setup')} className="btn-secondary flex items-center gap-2">
              <Home className="w-4 h-4" />
              New Interview
            </button>
          </div>
        </div>

        {/* Recommendation Card */}
        <div
          className="card mb-6 animate-slide-up"
          style={{ background: verdictStyle.bg, borderColor: verdictStyle.border }}
        >
          <div className="flex items-start gap-4">
            {verdictStyle.icon}
            <div>
              <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>{report.recommendation.verdict}</h2>
              <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>{report.recommendation.summary}</p>
              <p className="text-2xl font-bold mt-2" style={{ color: 'var(--text-primary)' }}>
                Overall Score: {report.recommendation.score}%
              </p>
            </div>
          </div>
        </div>

        {/* Score Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          {[
            { label: 'Overall', score: report.scores.overall_score, icon: Award },
            { label: 'Relevance', score: report.scores.relevance_score, icon: Target },
            { label: 'Clarity', score: report.scores.clarity_score, icon: MessageCircle },
            { label: 'Depth', score: report.scores.depth_score, icon: FileText },
            { label: 'Confidence', score: report.scores.confidence_score, icon: TrendingUp },
          ].map(({ label, score, icon: Icon }) => (
            <div key={label} className="card text-center">
              <Icon className="w-7 h-7 mx-auto mb-2" style={{ color: getScoreColor(score) }} />
              <p className="text-sm mb-1" style={{ color: 'var(--text-muted)' }}>{label}</p>
              <p className="text-2xl font-bold" style={{ color: getScoreColor(score) }}>
                {score}%
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {/* Strengths */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <CheckCircle className="w-5 h-5 text-green-500" />
              Strengths
            </h3>
            <ul className="space-y-2">
              {report.strengths.map((strength, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="w-2 h-2 bg-green-500 rounded-full mt-2 flex-shrink-0" />
                  <span style={{ color: 'var(--text-secondary)' }}>{strength}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Areas for Improvement */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Areas for Improvement
            </h3>
            <ul className="space-y-2">
              {report.areas_for_improvement.map((area, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="w-2 h-2 bg-amber-500 rounded-full mt-2 flex-shrink-0" />
                  <span style={{ color: 'var(--text-secondary)' }}>{area}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Speech Confidence Analysis */}
        <div className="card mb-6">
          <h3 className="text-lg font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            🎤 Speech Confidence Analysis
          </h3>
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <div className="text-center p-6 rounded-2xl" style={{ background: getScoreBg(report.confidence_analysis.overall_confidence) }}>
              <p className="text-4xl font-bold" style={{ color: getScoreColor(report.confidence_analysis.overall_confidence) }}>
                {report.confidence_analysis.overall_confidence}%
              </p>
              <p className="text-sm font-medium mt-1" style={{ color: 'var(--text-secondary)' }}>
                {report.confidence_analysis.category}
              </p>
            </div>
            <div className="flex-1">
              <p className="leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>
                {report.confidence_analysis.interpretation}
              </p>
              {report.confidence_analysis.speech_confidence !== undefined && (
                <div className="grid grid-cols-2 gap-4 p-4 rounded-xl" style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)' }}>
                  <div className="text-center">
                    <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>Speech Delivery</p>
                    <p className="text-xl font-bold" style={{ color: getScoreColor(report.confidence_analysis.speech_confidence) }}>
                      {report.confidence_analysis.speech_confidence}%
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Volume, pace, pauses</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>Answer Quality</p>
                    <p className="text-xl font-bold" style={{ color: getScoreColor(report.confidence_analysis.answer_quality || 0) }}>
                      {report.confidence_analysis.answer_quality}%
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Relevance, clarity, depth</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Per-question confidence chart */}
          {report.confidence_analysis.per_question_confidence.length > 0 && (
            <div className="mt-6">
              <h4 className="text-sm font-medium mb-3" style={{ color: 'var(--text-muted)' }}>Confidence per Question</h4>
              <div className="flex items-end gap-2 h-32">
                {report.confidence_analysis.per_question_confidence.map((score, index) => (
                  <div key={index} className="flex-1 flex flex-col items-center">
                    <div
                      className="w-full rounded-t-lg transition-all duration-500"
                      style={{
                        height: `${score}%`,
                        background: `linear-gradient(to top, ${getScoreColor(score)}, ${getScoreColor(score)}88)`,
                      }}
                    />
                    <span className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>Q{index + 1}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Detailed Analysis */}
        <div className="card mb-6">
          <h3 className="text-lg font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            Detailed Question Analysis
          </h3>
          <div className="space-y-4">
            {report.detailed_analysis.map((analysis, index) => {
              const avgScore = Math.round((analysis.relevance_score + analysis.clarity_score + analysis.depth_score) / 3);
              return (
                <div key={index} className="p-4 rounded-xl" style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)' }}>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium" style={{ color: 'var(--text-primary)' }}>Question {analysis.question_id}</h4>
                    <span
                      className="px-3 py-1 rounded-full text-sm font-medium"
                      style={{ background: getScoreBg(avgScore), color: getScoreColor(avgScore) }}
                    >
                      Avg: {avgScore}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mb-3">
                    {[
                      { label: 'Relevance', score: analysis.relevance_score },
                      { label: 'Clarity', score: analysis.clarity_score },
                      { label: 'Depth', score: analysis.depth_score },
                    ].map(({ label, score }) => (
                      <div key={label} className="text-center">
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{label}</p>
                        <p className="font-semibold" style={{ color: getScoreColor(score) }}>{score}%</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{analysis.feedback}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Candidate Info */}
        <div className="card">
          <h3 className="text-lg font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            Candidate Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Name</p>
              <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{report.candidate_info.name || 'N/A'}</p>
            </div>
            <div>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Email</p>
              <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{report.candidate_info.email || 'N/A'}</p>
            </div>
            <div className="md:col-span-2">
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Skills</p>
              <div className="flex flex-wrap gap-2 mt-1">
                {report.candidate_info.skills.map((skill, index) => (
                  <span
                    key={index}
                    className="px-2.5 py-1 rounded-lg text-sm font-medium"
                    style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#818cf8' }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Report;
