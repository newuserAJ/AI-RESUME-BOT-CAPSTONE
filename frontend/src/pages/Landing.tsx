import { useNavigate } from 'react-router-dom';
import { ArrowRight, Mic, FileText, BarChart3, Zap, Shield, Sparkles } from 'lucide-react';

const Landing = () => {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen relative overflow-hidden">
            {/* Animated background orbs */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div
                    className="absolute -top-40 -left-40 w-96 h-96 rounded-full opacity-20 animate-float"
                    style={{ background: 'radial-gradient(circle, #6366f1, transparent 70%)' }}
                />
                <div
                    className="absolute top-1/3 -right-32 w-80 h-80 rounded-full opacity-15 animate-float"
                    style={{ background: 'radial-gradient(circle, #a855f7, transparent 70%)', animationDelay: '2s' }}
                />
                <div
                    className="absolute -bottom-20 left-1/3 w-72 h-72 rounded-full opacity-10 animate-float"
                    style={{ background: 'radial-gradient(circle, #f59e0b, transparent 70%)', animationDelay: '4s' }}
                />
            </div>

            <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Hero */}
                <div className="text-center pt-20 pb-20 md:pt-28 md:pb-28 animate-fade-in">
                    <div
                        className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium mb-8 glass"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        <Zap className="w-4 h-4 text-amber-500" />
                        AI-Powered Interview Preparation
                    </div>

                    <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 leading-[1.1]">
                        <span style={{ color: 'var(--text-primary)' }}>Your Personal</span>
                        <br />
                        <span className="gradient-text">Interview Coach</span>
                    </h1>

                    <p
                        className="text-lg md:text-xl max-w-2xl mx-auto mb-10 leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        Upload your resume, practice with AI-generated questions tailored to your experience,
                        and get instant feedback on your performance — all through voice.
                    </p>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                        <button
                            onClick={() => navigate('/setup')}
                            className="btn-primary text-lg px-8 py-3.5 flex items-center gap-2"
                        >
                            Get Started <ArrowRight className="w-5 h-5" />
                        </button>
                        <a
                            href="#features"
                            className="btn-secondary text-lg px-8 py-3.5"
                        >
                            Learn More
                        </a>
                    </div>
                </div>

                {/* Features */}
                <div id="features" className="pb-24 animate-slide-up" style={{ animationDelay: '0.3s' }}>
                    <h2
                        className="text-3xl font-bold text-center mb-4"
                        style={{ color: 'var(--text-primary)' }}
                    >
                        How It Works
                    </h2>
                    <p
                        className="text-center mb-12 max-w-lg mx-auto"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        Three simple steps to interview-ready confidence
                    </p>

                    <div className="grid md:grid-cols-3 gap-6">
                        {/* Step 1 */}
                        <div className="step-card text-center group">
                            <div className="step-icon bg-primary-500/10 text-primary-500 group-hover:bg-primary-500/20 transition-colors">
                                <FileText className="w-7 h-7" />
                            </div>
                            <h3 className="font-semibold text-lg mb-2" style={{ color: 'var(--text-primary)' }}>
                                1. Upload Resume
                            </h3>
                            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                Our AI extracts your skills, experience, and expertise to generate highly relevant interview questions.
                            </p>
                        </div>

                        {/* Step 2 */}
                        <div className="step-card text-center group">
                            <div className="step-icon bg-purple-500/10 text-purple-500 group-hover:bg-purple-500/20 transition-colors">
                                <Mic className="w-7 h-7" />
                            </div>
                            <h3 className="font-semibold text-lg mb-2" style={{ color: 'var(--text-primary)' }}>
                                2. Voice Interview
                            </h3>
                            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                Answer questions by speaking naturally. The AI listens, transcribes, and reads questions back to you.
                            </p>
                        </div>

                        {/* Step 3 */}
                        <div className="step-card text-center group">
                            <div className="step-icon bg-amber-500/10 text-amber-500 group-hover:bg-amber-500/20 transition-colors">
                                <BarChart3 className="w-7 h-7" />
                            </div>
                            <h3 className="font-semibold text-lg mb-2" style={{ color: 'var(--text-primary)' }}>
                                3. Instant Report
                            </h3>
                            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                Get a comprehensive analysis of answer quality, speech confidence, and actionable improvement tips.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Trust bar */}
                <div className="pb-16 text-center animate-fade-in" style={{ animationDelay: '0.6s' }}>
                    <div className="glass rounded-2xl p-6 inline-flex items-center gap-8 flex-wrap justify-center">
                        <div className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                            <Shield className="w-5 h-5 text-primary-500" />
                            <span className="text-sm font-medium">Privacy-First</span>
                        </div>
                        <div className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                            <Zap className="w-5 h-5 text-amber-500" />
                            <span className="text-sm font-medium">Real-Time Feedback</span>
                        </div>
                        <div className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                            <Sparkles className="w-5 h-5 text-purple-500" />
                            <span className="text-sm font-medium">AI-Powered Analysis</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Landing;
