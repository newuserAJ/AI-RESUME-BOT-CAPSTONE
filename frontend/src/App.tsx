import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { Sun, Moon, Sparkles, FileText, Mic, BarChart3 } from 'lucide-react';
import Landing from './pages/Landing';
import Home from './pages/Home';
import Interview from './pages/Interview';
import Report from './pages/Report';
import { InterviewContext, InterviewData } from './context/InterviewContext';

/* ── Persistent Navbar ──────────────────────────────── */
const steps = [
  { path: '/setup', label: 'Resume', icon: FileText },
  { path: '/interview', label: 'Interview', icon: Mic },
  { path: '/report', label: 'Report', icon: BarChart3 },
];

function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const isLanding = location.pathname === '/';

  // Determine active step index
  const activeStep = steps.findIndex(s => location.pathname.startsWith(s.path));

  if (isLanding) return null;

  return (
    <nav className="sticky top-0 z-40 glass border-b" style={{ borderColor: 'var(--border-glass)' }}>
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* Brand */}
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 group"
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
            style={{ background: 'linear-gradient(135deg, #6366f1, #a855f7)' }}
          >
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>AI Interview Coach</span>
        </button>

        {/* Step Progress */}
        <div className="flex items-center gap-1 sm:gap-2">
          {steps.map((step, i) => {
            const Icon = step.icon;
            const isActive = i === activeStep;
            const isCompleted = i < activeStep;

            return (
              <div key={step.path} className="flex items-center">
                {i > 0 && (
                  <div
                    className="w-6 sm:w-10 h-0.5 mx-1 rounded-full transition-colors duration-300"
                    style={{
                      background: isCompleted ? '#6366f1' : 'var(--border-glass)',
                    }}
                  />
                )}
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-300"
                  style={{
                    background: isActive ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
                    color: isActive ? '#818cf8' : isCompleted ? '#6366f1' : 'var(--text-muted)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{step.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

/* ── App ────────────────────────────────────────────── */
function App() {
  const [interviewData, setInterviewData] = useState<InterviewData | null>(null);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('prepai-theme');
    return saved === 'dark';
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('prepai-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  return (
    <InterviewContext.Provider value={{ interviewData, setInterviewData }}>
      <Router>
        <div className="min-h-screen transition-colors duration-300" style={{ background: 'var(--bg-primary)' }}>
          <Navbar />

          {/* Dark Mode Toggle — bottom-right switch */}
          <div className="fixed bottom-6 right-6 z-50 print:hidden">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="flex items-center p-1 rounded-full transition-all duration-300 w-20 h-10 relative hover:scale-105"
              aria-label="Toggle theme"
              style={{
                boxShadow: darkMode
                  ? '0 4px 20px rgba(99, 102, 241, 0.3)'
                  : '0 4px 20px rgba(99, 102, 241, 0.2)',
                background: darkMode ? 'rgba(30, 27, 75, 0.9)' : '#e0e7ff',
                border: darkMode ? '1px solid rgba(99, 102, 241, 0.3)' : '1px solid #c7d2fe',
                backdropFilter: 'blur(12px)'
              }}
            >
              {/* Background Icons */}
              <div className="flex justify-between w-full px-1.5 pointer-events-none">
                <Sun className="w-5 h-5 text-amber-500 opacity-80" />
                <Moon className="w-5 h-5 text-indigo-400 opacity-80" />
              </div>

              {/* Sliding Thumb */}
              <div
                className={`absolute top-1 left-1 bg-white w-8 h-8 rounded-full shadow-md transform transition-transform duration-300 flex items-center justify-center ${darkMode ? 'translate-x-10 bg-indigo-500' : 'translate-x-0'
                  }`}
              >
                {darkMode ?
                  <Moon className="w-4 h-4 text-white" /> :
                  <Sun className="w-4 h-4 text-amber-500" />
                }
              </div>
            </button>
          </div>

          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/setup" element={<Home />} />
            <Route path="/interview/:sessionId" element={<Interview />} />
            <Route path="/report/:sessionId" element={<Report />} />
          </Routes>
        </div>
      </Router>
    </InterviewContext.Provider>
  );
}

export default App;
