"""
Celery configuration for the AI verification engine.
"""

import os

broker_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
result_backend = os.getenv("REDIS_URL", "redis://localhost:6379/0")

task_serializer = "json"
accept_content = ["json"]
result_serializer = "json"
timezone = "Asia/Kolkata"
enable_utc = True

# Retry settings
task_acks_late = True
task_reject_on_worker_lost = True
worker_prefetch_multiplier = 1

# Task routes
task_routes = {
    "app.workers.verification_worker.verify_reel_task": {"queue": "verification"},
}
