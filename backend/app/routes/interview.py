"""
Interview Routes - Handle interview session and answer submission
"""

from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from pydantic import BaseModel
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm.attributes import flag_modified
from datetime import datetime

from app.database import get_db, Interview
from app.services.question_generator import client as ai_client

router = APIRouter()


class AnswerSubmission(BaseModel):
    question_id: int
    answer: str
    confidence_score: float  # From facial analysis (0-100)


class InterviewUpdate(BaseModel):
    answers: List[AnswerSubmission]
    overall_confidence: Optional[float] = None


@router.post("/start/{session_id}")
async def start_interview(session_id: str, db: AsyncSession = Depends(get_db)):
    """Start an interview session"""
    result = await db.execute(
        select(Interview).where(Interview.session_id == session_id)
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if interview.status == "completed":
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    interview.status = "in_progress"
    await db.commit()
    
    return {
        "success": True,
        "session_id": session_id,
        "status": "in_progress",
        "questions": interview.questions,
        "total_questions": len(interview.questions) if interview.questions else 0
    }


@router.post("/submit/{session_id}")
async def submit_answer(
    session_id: str,
    submission: AnswerSubmission,
    db: AsyncSession = Depends(get_db)
):
    """Submit an answer for a specific question"""
    result = await db.execute(
        select(Interview).where(Interview.session_id == session_id)
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if interview.status == "completed":
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    # Update answers
    answers = interview.answers or []
    confidence_scores = interview.confidence_scores or []
    
    # Check if answer for this question already exists
    answer_exists = False
    for i, ans in enumerate(answers):
        if ans.get("question_id") == submission.question_id:
            answers[i] = {
                "question_id": submission.question_id,
                "answer": submission.answer,
                "submitted_at": datetime.utcnow().isoformat()
            }
            confidence_scores[i] = submission.confidence_score
            answer_exists = True
            break
    
    if not answer_exists:
        answers.append({
            "question_id": submission.question_id,
            "answer": submission.answer,
            "submitted_at": datetime.utcnow().isoformat()
        })
        confidence_scores.append(submission.confidence_score)
    
    interview.answers = answers
    interview.confidence_scores = confidence_scores
    flag_modified(interview, "answers")
    flag_modified(interview, "confidence_scores")
    
    # Update status to in_progress if it was pending
    if interview.status == "pending":
        interview.status = "in_progress"
    
    await db.commit()
    
    return {
        "success": True,
        "question_id": submission.question_id,
        "answers_submitted": len(answers),
        "total_questions": len(interview.questions) if interview.questions else 0
    }


@router.post("/complete/{session_id}")
async def complete_interview(
    session_id: str,
    overall_confidence: Optional[float] = None,
    db: AsyncSession = Depends(get_db)
):
    """Mark interview as complete and trigger analysis"""
    result = await db.execute(
        select(Interview).where(Interview.session_id == session_id)
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if interview.status == "completed":
        raise HTTPException(status_code=400, detail="Interview already completed")
    
    # Calculate overall confidence from individual scores if not provided
    if overall_confidence is None and interview.confidence_scores:
        overall_confidence = sum(interview.confidence_scores) / len(interview.confidence_scores)
    
    interview.overall_confidence = overall_confidence or 50.0
    interview.status = "completed"
    interview.completed_at = datetime.utcnow()
    
    await db.commit()
    
    return {
        "success": True,
        "session_id": session_id,
        "status": "completed",
        "overall_confidence": interview.overall_confidence,
        "answers_submitted": len(interview.answers) if interview.answers else 0
    }


@router.get("/status/{session_id}")
async def get_interview_status(session_id: str, db: AsyncSession = Depends(get_db)):
    """Get current interview status"""
    result = await db.execute(
        select(Interview).where(Interview.session_id == session_id)
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="Session not found")
    
    return {
        "session_id": session_id,
        "status": interview.status,
        "answers_submitted": len(interview.answers) if interview.answers else 0,
        "total_questions": len(interview.questions) if interview.questions else 0,
        "overall_confidence": interview.overall_confidence,
        "created_at": interview.created_at.isoformat() if interview.created_at else None,
        "completed_at": interview.completed_at.isoformat() if interview.completed_at else None
    }


@router.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    """Transcribe audio using Groq Whisper (fallback for browser SpeechRecognition)"""
    if not ai_client:
        raise HTTPException(status_code=400, detail="AI provider not configured for transcription")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Empty audio file")

    try:
        transcription = await ai_client.audio.transcriptions.create(
            model="whisper-large-v3-turbo",
            file=(file.filename or "recording.webm", content),
            language="en",
        )
        return {"success": True, "transcript": transcription.text}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")
