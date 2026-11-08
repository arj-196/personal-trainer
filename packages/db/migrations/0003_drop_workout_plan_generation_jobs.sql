-- Workout Plans are now created in Claude coaching sessions and published through
-- the MCP endpoint, so the in-app generation job queue is gone (see docs/adr/0004).
DROP TABLE IF EXISTS workout_plan_generation_jobs;
