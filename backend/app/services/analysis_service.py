"""
Analysis Service - Analyzes interview responses and generates performance reports
"""

import os
from openai import AsyncOpenAI
from typing import List, Dict, Any, Optional
from datetime import datetime

# Initialize AI client based on AI_PROVIDER env var
_ai_provider = os.getenv("AI_PROVIDER", "groq").lower()

client: Optional[AsyncOpenAI] = None
MODEL_NAME: str = "llama-3.1-8b-instant"  # default

if _ai_provider == "groq":
    _api_key = os.getenv("GROQ_API_KEY")
    MODEL_NAME = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")
    if _api_key:
        client = AsyncOpenAI(api_key=_api_key, base_url="https://api.groq.com/openai/v1")
elif _ai_provider == "ollama":
    _base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434/v1")
    MODEL_NAME = os.getenv("OLLAMA_MODEL", "llama3.1")
    client = AsyncOpenAI(api_key="ollama", base_url=_base_url)
else:
    # Fallback to OpenAI
    _api_key = os.getenv("OPENAI_API_KEY")
    MODEL_NAME = os.getenv("OPENAI_MODEL", "gpt-3.5-turbo")
    if _api_key:
        client = AsyncOpenAI(api_key=_api_key)


class AnalysisService:
    """Analyze interview responses and generate comprehensive reports"""

    @staticmethod
    async def analyze_response(question: str, answer: str, skill_area: str) -> Dict[str, Any]:
        """Analyze a single interview response"""
        
        # Return default analysis if no API key
        if not client:
            return {
                "relevance_score": 70,
                "clarity_score": 70,
                "depth_score": 70,
                "strengths": ["Provided a response"],
                "areas_for_improvement": ["Could provide more detail"],
                "feedback": "Thank you for your response."
            }
        
        prompt = f"""Analyze the following interview response and provide a detailed assessment.

Question: {question}
Skill Area: {skill_area}
Candidate's Answer: {answer}

Provide analysis in the following JSON format:
{{
    "relevance_score": <0-100>,
    "clarity_score": <0-100>,
    "depth_score": <0-100>,
    "strengths": ["strength1", "strength2"],
    "areas_for_improvement": ["area1", "area2"],
    "feedback": "Brief constructive feedback"
}}

Only return the JSON, no additional text."""

        try:
            response = await client.chat.completions.create(
                model=MODEL_NAME,
                messages=[
                    {"role": "system", "content": "You are an expert interview coach who provides constructive feedback on interview responses."},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.5,
                max_tokens=500
            )
            
            import json
            analysis_text = response.choices[0].message.content.strip()
            
            # Clean up the response
            if analysis_text.startswith("```"):
                analysis_text = analysis_text.split("```")[1]
                if analysis_text.startswith("json"):
                    analysis_text = analysis_text[4:]
            
            return json.loads(analysis_text)
            
        except Exception as e:
            return {
                "relevance_score": 70,
                "clarity_score": 70,
                "depth_score": 70,
                "strengths": ["Provided a response"],
                "areas_for_improvement": ["Could provide more detail"],
                "feedback": "Thank you for your response."
            }

    @staticmethod
    async def generate_report(
        resume_data: Dict[str, Any],
        questions: List[Dict[str, str]],
        answers: List[Dict[str, str]],
        confidence_scores: List[float],
        overall_confidence: float
    ) -> Dict[str, Any]:
        """Generate comprehensive analysis report"""
        
        # Analyze each response
        response_analyses = []
        for i, (q, a) in enumerate(zip(questions, answers)):
            analysis = await AnalysisService.analyze_response(
                q.get("question", ""),
                a.get("answer", ""),
                q.get("skill_area", "general")
            )
            analysis["question_id"] = q.get("id", i + 1)
            analysis["confidence_score"] = confidence_scores[i] if i < len(confidence_scores) else 50
            response_analyses.append(analysis)
        
        # Calculate overall scores
        avg_relevance = sum(r["relevance_score"] for r in response_analyses) / len(response_analyses) if response_analyses else 0
        avg_clarity = sum(r["clarity_score"] for r in response_analyses) / len(response_analyses) if response_analyses else 0
        avg_depth = sum(r["depth_score"] for r in response_analyses) / len(response_analyses) if response_analyses else 0
        
        # Calculate answer quality score (how good the answers are)
        answer_quality = (avg_relevance + avg_clarity + avg_depth) / 3
        
        # Recalculate confidence: 50% speech confidence + 50% answer quality
        # This ensures bad answers result in lower confidence even if speech was clear
        speech_confidence = overall_confidence  # From frontend (volume, pace, pauses)
        combined_confidence = (speech_confidence * 0.5) + (answer_quality * 0.5)
        
        # Also recalculate per-question confidence with answer quality
        adjusted_confidence_scores = []
        for i, analysis in enumerate(response_analyses):
            speech_conf = confidence_scores[i] if i < len(confidence_scores) else 50
            answer_qual = (analysis["relevance_score"] + analysis["clarity_score"] + analysis["depth_score"]) / 3
            adjusted_conf = (speech_conf * 0.5) + (answer_qual * 0.5)
            adjusted_confidence_scores.append(round(adjusted_conf, 1))
            analysis["confidence_score"] = round(adjusted_conf, 1)
            analysis["speech_confidence"] = round(speech_conf, 1)
            analysis["answer_quality"] = round(answer_qual, 1)
        
        # Determine confidence level category using combined confidence
        confidence_category = AnalysisService._get_confidence_category(combined_confidence)
        
        # Calculate overall performance score
        overall_score = (avg_relevance + avg_clarity + avg_depth + combined_confidence) / 4
        
        # Generate overall recommendation
        recommendation = await AnalysisService._generate_recommendation(
            overall_score, combined_confidence, response_analyses
        )
        
        report = {
            "generated_at": datetime.utcnow().isoformat(),
            "candidate_info": {
                "name": resume_data.get("name", "Candidate"),
                "email": resume_data.get("email", ""),
                "skills": resume_data.get("skills", [])
            },
            "interview_summary": {
                "total_questions": len(questions),
                "questions_answered": len(answers),
                "duration": "N/A"
            },
            "scores": {
                "overall_score": round(overall_score, 1),
                "relevance_score": round(avg_relevance, 1),
                "clarity_score": round(avg_clarity, 1),
                "depth_score": round(avg_depth, 1),
                "confidence_score": round(combined_confidence, 1),
                "confidence_category": confidence_category
            },
            "detailed_analysis": response_analyses,
            "strengths": AnalysisService._aggregate_strengths(response_analyses),
            "areas_for_improvement": AnalysisService._aggregate_improvements(response_analyses),
            "recommendation": recommendation,
            "confidence_analysis": {
                "overall_confidence": round(combined_confidence, 1),
                "speech_confidence": round(speech_confidence, 1),
                "answer_quality": round(answer_quality, 1),
                "category": confidence_category,
                "interpretation": AnalysisService._get_confidence_interpretation(combined_confidence),
                "per_question_confidence": adjusted_confidence_scores
            }
        }
        
        return report

    @staticmethod
    def _get_confidence_category(score: float) -> str:
        """Categorize confidence score"""
        if score >= 80:
            return "Highly Confident"
        elif score >= 60:
            return "Confident"
        elif score >= 40:
            return "Moderately Confident"
        elif score >= 20:
            return "Somewhat Nervous"
        else:
            return "Needs Improvement"

    @staticmethod
    def _get_confidence_interpretation(score: float) -> str:
        """Provide interpretation of confidence score based on speech analysis"""
        if score >= 80:
            return "The candidate spoke with excellent clarity, steady pace, and strong volume throughout the interview. Speech patterns indicated comfort and confidence with the questions."
        elif score >= 60:
            return "The candidate showed good vocal confidence. Minor hesitations or variations in speech pace were present but did not significantly impact delivery."
        elif score >= 40:
            return "The candidate displayed moderate speech confidence. Some pauses or uneven pacing were apparent, which may have slightly affected response delivery."
        elif score >= 20:
            return "The candidate appeared nervous based on speech patterns - frequent pauses, low volume, or rushed speech. Consider practicing more mock interviews to build verbal confidence."
        else:
            return "The candidate showed significant signs of speech nervousness - very low volume, excessive pauses, or irregular pace. Interview preparation and vocal practice are recommended."

    @staticmethod
    def _aggregate_strengths(analyses: List[Dict[str, Any]]) -> List[str]:
        """Aggregate unique strengths from all responses"""
        all_strengths = []
        for analysis in analyses:
            all_strengths.extend(analysis.get("strengths", []))
        # Return unique strengths, max 5
        return list(set(all_strengths))[:5]

    @staticmethod
    def _aggregate_improvements(analyses: List[Dict[str, Any]]) -> List[str]:
        """Aggregate unique areas for improvement"""
        all_improvements = []
        for analysis in analyses:
            all_improvements.extend(analysis.get("areas_for_improvement", []))
        return list(set(all_improvements))[:5]

    @staticmethod
    async def _generate_recommendation(
        overall_score: float,
        confidence: float,
        analyses: List[Dict[str, Any]]
    ) -> Dict[str, str]:
        """Generate overall recommendation"""
        
        if overall_score >= 80:
            verdict = "Strong Candidate"
            summary = "Excellent interview performance with strong responses and high confidence."
        elif overall_score >= 60:
            verdict = "Good Candidate"
            summary = "Solid interview performance with room for minor improvements."
        elif overall_score >= 40:
            verdict = "Potential Candidate"
            summary = "Average performance. Additional assessment may be needed."
        else:
            verdict = "Needs Development"
            summary = "Performance indicates need for further skill development and interview practice."
        
        return {
            "verdict": verdict,
            "summary": summary,
            "score": round(overall_score, 1)
        }
