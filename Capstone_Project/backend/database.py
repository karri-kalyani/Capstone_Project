from pymongo import MongoClient
from dotenv import load_dotenv
import os

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME", "mcq_generator")  # default fallback name

client = None
db = None

def connect_db():
    """Initialize MongoDB connection and verify connectivity."""
    global client, db

    if not MONGO_URI:
        raise Exception("MONGO_URI not found in .env file")

    try:
        client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
        client.admin.command("ping")  # quick connectivity check
        db = client[DB_NAME]
        print(f"Connected to MongoDB database: {DB_NAME}")
    except Exception as e:
        print(" MongoDB connection failed:", e)
        db = None  # avoids crashes if connection fails

# Auto-connect when this file is imported
connect_db()
