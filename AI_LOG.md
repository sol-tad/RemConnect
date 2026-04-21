## AI Tools Used

ChatGPT (GPT-5) and Edge Copilot  — used for architecture guidance, backend logic suggestions, and debugging
Claude and GitHub Copilot — used for code completion and small boilerplate generation
## Prompts
Prompt 1 – Backend structure

"Generate a clean Node.js Express project using MVC structure for a certification pipeline system with MongoDB."

Prompt 2 – Database design

"Design Mongoose schemas for candidates, assessments, attempts, enrollments, courses, and certificates."

Prompt 3 – Assessment logic

"How to implement MCQ assessment scoring in Node.js with pass/fail threshold and validation?"

Prompt 4 – Cooldown mechanism

"How do I enforce a retry cooldown (1 minute) after a failed attempt in a backend system?"

Prompt 5 – Enrollment gating

"How to restrict access to a resource unless a condition (assessment passed) is met?"

Prompt 6 – LMS logic

"How to track course completion and progress for a user in MongoDB?"

Prompt 7 – Certificate issuance

"How to implement atomic operations in MongoDB when creating a certificate after completing all courses?"

Prompt 8 – API design

"Design REST endpoints for assessment, enrollment, course completion, and certificate verification."

Prompt 9 – Frontend dashboard

"Generate a simple HTML + JS dashboard to interact with backend APIs (no frameworks)."


## AI Mistakes & Fixes

- AI suggested storing cooldown in memory → I changed it to MongoDB so it persists.
- AI did not handle atomic certificate creation → I added rollback logic.
- AI generated overly complex service layer → I simplified it for clarity.
- AI forgot to validate assessment submission → I added validation.

## Decisions & Learnings

- I prioritized backend logic over UI as required.
- I used a single dashboard endpoint to simplify frontend data fetching.
- I implemented atomic certificate issuance to ensure consistency.
- I chose simple HTML instead of React to save time.