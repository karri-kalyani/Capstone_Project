
 
from fastapi import FastAPI

from fastapi.middleware.cors import CORSMiddleware
 
from database import connect_db

from routers import mcq, quiz, ingest, results
 
app = FastAPI(title="Auto MCQ Generator API")
 
app.add_middleware(

    CORSMiddleware,

    allow_origins=["http://localhost:5173"],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],

)
 
# Establish MongoDB connection on startup

connect_db()
 
# Existing routers

app.include_router(mcq.router)

app.include_router(quiz.router)

app.include_router(ingest.router)
 
# New results history router (does not change any existing behaviour)

app.include_router(results.router)
 
 
@app.get("/")

def root():

    return {"Group-7": "Welcome to Auto MCQ Generator API!"}

 