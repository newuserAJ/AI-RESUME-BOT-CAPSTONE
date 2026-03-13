"""
AI Question Generator - Generates interview questions based on resume content
"""

import os
from openai import AsyncOpenAI
from typing import List, Dict, Any, Optional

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


class QuestionGenerator:
    """Generate interview questions based on resume content using AI"""

    @staticmethod
    async def generate_questions(resume_data: Dict[str, Any], num_questions: int = 5) -> List[Dict[str, str]]:
        """Generate interview questions based on parsed resume data"""
        
        # Build context from resume
        skills = ", ".join(resume_data.get("skills", []))
        experience = "\n".join(resume_data.get("experience", [])[:5])
        education = "\n".join(resume_data.get("education", [])[:3])
        summary = resume_data.get("summary", "")
        raw_text = resume_data.get("raw_text", "")[:3000]  # Limit context size
        name = resume_data.get("name", "the candidate")
        
        prompt = f"""Based on the following resume, generate {num_questions} personalized interview questions.

IMPORTANT: Each question MUST directly reference specific details from the resume such as:
- Specific skills mentioned (e.g., "I see you have experience with Python and Django...")
- Specific companies or projects they worked on (e.g., "Tell me about your role at [Company Name]...")
- Specific achievements or responsibilities (e.g., "You mentioned you led a team of 5 developers...")
- Specific technologies, tools, or frameworks listed
- Educational background if relevant

Resume Information:
- Candidate Name: {name}
- Skills: {skills}
- Summary: {summary}
- Experience: {experience}
- Education: {education}

Full Resume Text:
{raw_text}

Generate {num_questions} PERSONALIZED interview questions that:
1. MUST reference specific content from the resume (skills, projects, companies, achievements)
2. Include a mix of technical and behavioral questions
3. Are open-ended to allow detailed responses
4. Show the interviewer has read and understood the resume

Example of a GOOD personalized question: "I see you worked with React and Node.js at ABC Company. Can you walk me through how you implemented the real-time notification system you mentioned?"

Example of a BAD generic question: "Tell me about your experience with web development."

Return the questions in the following JSON format:
[
    {{"id": 1, "question": "Your personalized question referencing specific resume content here", "type": "technical/behavioral/situational", "skill_area": "relevant skill"}},
    ...
]

Only return the JSON array, no additional text."""

        # If no API key, return fallback questions
        if not client:
            return QuestionGenerator._get_fallback_questions(resume_data, num_questions)
        
        try:
            response = await client.chat.completions.create(
                model=MODEL_NAME,
                messages=[
                    {"role": "system", "content": "You are an expert interviewer who creates highly personalized interview questions based on candidate resumes. You always reference specific details from the resume in your questions to show you've thoroughly reviewed the candidate's background."},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=2000
            )
            
            import json
            questions_text = response.choices[0].message.content.strip()
            
            # Clean up the response in case it has markdown code blocks
            if questions_text.startswith("```"):
                questions_text = questions_text.split("```")[1]
                if questions_text.startswith("json"):
                    questions_text = questions_text[4:]
            
            questions = json.loads(questions_text)
            return questions
            
        except Exception as e:
            # Fallback questions if AI fails
            return QuestionGenerator._get_fallback_questions(resume_data, num_questions)

    @staticmethod
    def _get_fallback_questions(resume_data: Dict[str, Any], num_questions: int) -> List[Dict[str, str]]:
        """Generate fallback questions if AI is unavailable - still personalized based on resume"""
        skills = resume_data.get("skills", [])
        experience = resume_data.get("experience", [])
        name = resume_data.get("name", "")
        
        questions = []
        question_id = 1
        
        # Personalized intro question
        if name:
            questions.append({
                "id": question_id, 
                "question": f"Hi {name}, thank you for joining us today. Can you start by telling me about yourself and what drew you to your current career path?", 
                "type": "behavioral", 
                "skill_area": "introduction"
            })
        else:
            questions.append({
                "id": question_id, 
                "question": "Tell me about yourself and your professional journey so far.", 
                "type": "behavioral", 
                "skill_area": "introduction"
            })
        question_id += 1
        
        # Skill-specific questions
        for i, skill in enumerate(skills[:3]):  # Top 3 skills
            if question_id > num_questions:
                break
            questions.append({
                "id": question_id, 
                "question": f"I noticed you have experience with {skill}. Can you describe a specific project where you applied this skill and what the outcome was?", 
                "type": "technical", 
                "skill_area": skill
            })
            question_id += 1
        
        # Experience-based question
        if experience and question_id <= num_questions:
            exp_text = experience[0][:100] if experience else "your previous role"
            questions.append({
                "id": question_id, 
                "question": f"Looking at your experience, can you walk me through your responsibilities and key achievements in your most recent position?", 
                "type": "behavioral", 
                "skill_area": "experience"
            })
            question_id += 1
        
        # Problem-solving question with skill context
        if skills and question_id <= num_questions:
            primary_skill = skills[0] if skills else "your technical skills"
            questions.append({
                "id": question_id, 
                "question": f"Describe a challenging problem you encountered while working with {primary_skill}. How did you approach solving it?", 
                "type": "situational", 
                "skill_area": "problem-solving"
            })
            question_id += 1
        
        # Fill remaining with general but relevant questions
        additional_questions = [
            {"question": "What project from your resume are you most proud of and why?", "type": "behavioral", "skill_area": "achievement"},
            {"question": "How do you stay updated with the latest developments in your field?", "type": "behavioral", "skill_area": "learning"},
            {"question": "Where do you see yourself professionally in the next 3-5 years?", "type": "behavioral", "skill_area": "career goals"},
            {"question": "Describe a time when you had to learn a new technology or skill quickly. How did you approach it?", "type": "situational", "skill_area": "adaptability"},
        ]
        
        for q in additional_questions:
            if question_id > num_questions:
                break
            questions.append({
                "id": question_id,
                "question": q["question"],
                "type": q["type"],
                "skill_area": q["skill_area"]
            })
            question_id += 1
        
        return questions[:num_questions]
