from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import List, Optional

app = FastAPI()

# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")

# In-memory storage
topics = []
currentDay = 1
lastStudiedSubject = None

class Topic(BaseModel):
    name: str
    subject: str
    difficulty: int
    estimatedHours: float
    completedHours: float = 0.0
    deadlineDay: int

class GeneratePlanRequest(BaseModel):
    hoursAvailable: float

class UpdateProgressRequest(BaseModel):
    topicName: str
    hours: float

@app.get("/", response_class=HTMLResponse)
def home():
    with open("templates/index.html") as f:
        return f.read()

@app.post("/add_topic")
def add_topic(topic: Topic):
    # Check if topic already exists
    for t in topics:
        if t['name'] == topic.name:
            raise HTTPException(status_code=400, detail="Topic already exists")
    topics.append(topic.dict())
    return {"message": "Topic added successfully"}

@app.get("/topics")
def get_topics():
    return {
        "topics": topics,
        "currentDay": currentDay,
        "lastStudiedSubject": lastStudiedSubject
    }

def calculate_score(topic, day, last_subject):
    remaining = topic['estimatedHours'] - topic['completedHours']
    if remaining <= 0:
        return -9999 # Already completed

    # urgency calculation
    days_left = topic['deadlineDay'] - day + 1
    if days_left <= 0:
        urgency = 100 # Overdue or due today
    else:
        urgency = 1 / days_left

    score = (topic['difficulty'] * 2) + (urgency * 5) + remaining

    # Adjustments
    if topic['subject'] == last_subject:
        score -= 1
    if remaining <= 1:
        score += 2

    return score

def getNextTopic(topics_list, day, last_subject):
    best_topic = None
    highest_score = -99999

    for topic in topics_list:
        remaining = topic['estimatedHours'] - topic['completedHours']
        if remaining > 0:
            score = calculate_score(topic, day, last_subject)
            if score > highest_score:
                highest_score = score
                best_topic = topic

    if best_topic:
        return {
            "topic": best_topic,
            "score": highest_score,
            "explanation": {
                "difficulty": best_topic['difficulty'],
                "urgency": 1 / max(1, best_topic['deadlineDay'] - day + 1),
                "remaining": best_topic['estimatedHours'] - best_topic['completedHours']
            }
        }
    return None

@app.post("/generate_plan")
def generate_plan(req: GeneratePlanRequest):
    hours_available = req.hoursAvailable
    plan = []
    
    # We create a temporary copy of topics and state to simulate the day
    # without actually committing the completed hours globally until the user "updates progress" separately.
    # However, the prompt says "Update completedHours" in generateDayPlan. So we will update it in-place.
    # But wait, if they don't actually study it? Let's just create a plan and update it.
    
    global lastStudiedSubject
    temp_last_subject = lastStudiedSubject

    # Deep copy to purely simulate plan generation or actually update?
    # "Loop until hoursAvailable = 0, Pick best topic, Assign max 2 hours per topic, Update completedHours, Return plan list"
    
    while hours_available > 0:
        best = getNextTopic(topics, currentDay, temp_last_subject)
        if not best:
            break # No more topics

        topic = best['topic']
        remaining = topic['estimatedHours'] - topic['completedHours']
        
        # Assign max 2 hours per topic, or whatever is remaining/available
        hours_to_assign = min(2, remaining, hours_available)
        
        if hours_to_assign <= 0:
            break

        # Record in plan
        plan.append({
            "name": topic['name'],
            "subject": topic['subject'],
            "assignedHours": hours_to_assign,
            "explanation": best['explanation'],
            "score": best['score']
        })

        # Update in-memory state for loop progression
        topic['completedHours'] += hours_to_assign
        hours_available -= hours_to_assign
        temp_last_subject = topic['subject']

    # Update global last studided
    if plan:
        lastStudiedSubject = temp_last_subject

    return {"plan": plan, "remainingHours": hours_available}

@app.post("/update_progress")
def update_progress(req: UpdateProgressRequest):
    global lastStudiedSubject
    for t in topics:
        if t['name'] == req.topicName:
            t['completedHours'] += req.hours
            # Cap at estimated
            if t['completedHours'] > t['estimatedHours']:
                t['completedHours'] = t['estimatedHours']
            lastStudiedSubject = t['subject']
            return {"message": "Progress updated"}
    raise HTTPException(status_code=404, detail="Topic not found")

@app.post("/next_day")
def next_day():
    global currentDay
    currentDay += 1
    return {"message": "Advanced to next day", "currentDay": currentDay}
