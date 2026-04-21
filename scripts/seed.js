'use strict';
/**
 * Seed script — populates the database with:
 *   - 2 candidates (Alemu, Bereket)
 *   - 1 assessment with 5 MCQ questions
 *   - 1 learning track: "Voice Agent Certification Track"
 *   - 3 courses: Voice Fundamentals, De-escalation Techniques, Client Communication
 *
 * Run: npm run seed
 *
 * NOTE: This script is idempotent — it clears existing seed data before re-inserting,
 * so it is safe to run multiple times during development.
 */
require('dotenv').config();
const mongoose = require('mongoose');

const Candidate = require('../src/models/Candidate');
const Question = require('../src/models/Question');
const Assessment = require('../src/models/Assessment');
const AssessmentAttempt = require('../src/models/AssessmentAttempt');
const LearningTrack = require('../src/models/LearningTrack');
const Course = require('../src/models/Course');
const Enrollment = require('../src/models/Enrollment');
const CourseCompletion = require('../src/models/CourseCompletion');
const Certificate = require('../src/models/Certificate');
const EventLog = require('../src/models/EventLog');

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('[SEED] Connected to MongoDB');

  // ── Clear ALL collections for a truly clean slate ────────────────────────
  await Promise.all([
    Candidate.deleteMany({}),
    Question.deleteMany({}),
    Assessment.deleteMany({}),
    AssessmentAttempt.deleteMany({}),
    LearningTrack.deleteMany({}),
    Course.deleteMany({}),
    Enrollment.deleteMany({}),
    CourseCompletion.deleteMany({}),
    Certificate.deleteMany({}),
    EventLog.deleteMany({}),
  ]);
  console.log('[SEED] Cleared all collections');

  // ── Candidates ────────────────────────────────────────────────────────────
  const [alemu, bereket] = await Candidate.insertMany([
    { name: 'Alemu Bekele', email: 'alemu@example.com', status: 'pending' },
    { name: 'Bereket Haile', email: 'bereket@example.com', status: 'pending' },
  ]);
  console.log('[SEED] Candidates created:', alemu.name, '|', bereket.name);

  // ── Questions ─────────────────────────────────────────────────────────────
  // 5 MCQs — correct answers are: A, B, C, A, B
  // Alemu's failing scenario: gets only 2 right (40%) → fail
  // Bereket's passing scenario: gets 4 right (80%) → pass
  const questions = await Question.insertMany([
    {
      text: 'What is the primary goal of a voice agent during a customer interaction?',
      options: [
        { label: 'A', text: 'Resolve the customer issue efficiently and empathetically' },
        { label: 'B', text: 'Minimize call duration at all costs' },
        { label: 'C', text: 'Transfer the call immediately' },
        { label: 'D', text: 'Follow a strict script without deviation' },
      ],
      correct_answer: 'A',
    },
    {
      text: 'Which technique is most effective when a customer becomes aggressive?',
      options: [
        { label: 'A', text: 'Match their tone to show empathy' },
        { label: 'B', text: 'Use a calm, steady voice and acknowledge their frustration' },
        { label: 'C', text: 'Put them on hold immediately' },
        { label: 'D', text: 'Escalate to a supervisor right away' },
      ],
      correct_answer: 'B',
    },
    {
      text: 'What does active listening require from a voice agent?',
      options: [
        { label: 'A', text: 'Interrupting frequently to show engagement' },
        { label: 'B', text: 'Multitasking during the conversation' },
        { label: 'C', text: 'Fully concentrating and providing thoughtful responses' },
        { label: 'D', text: 'Repeating the same question multiple times' },
      ],
      correct_answer: 'C',
    },
    {
      text: 'When should a voice agent use open-ended questions?',
      options: [
        { label: 'A', text: 'To gather detailed information and encourage the customer to elaborate' },
        { label: 'B', text: 'When the customer seems in a hurry' },
        { label: 'C', text: 'Only during complaint calls' },
        { label: 'D', text: 'Never, closed questions are always preferred' },
      ],
      correct_answer: 'A',
    },
    {
      text: 'Which of the following best describes professional communication with a client?',
      options: [
        { label: 'A', text: 'Using industry jargon to demonstrate expertise' },
        { label: 'B', text: 'Speaking clearly, respectfully, and at an appropriate pace' },
        { label: 'C', text: 'Keeping responses as short as possible' },
        { label: 'D', text: 'Avoiding any form of small talk' },
      ],
      correct_answer: 'B',
    },
  ]);
  console.log('[SEED] Questions created:', questions.length);

  // ── Assessment ────────────────────────────────────────────────────────────
  const assessment = await Assessment.create({
    title: 'Voice Agent Certification Assessment',
    description:
      'A 5-question assessment covering voice fundamentals, de-escalation, and client communication. Pass mark: 70%.',
    questions: questions.map((q) => q._id),
    passing_score_percent: 70,
    duration_minutes: 10,
  });
  console.log('[SEED] Assessment created:', assessment.title);

  // ── Learning Track ────────────────────────────────────────────────────────
  const track = await LearningTrack.create({
    name: 'Voice Agent Certification Track',
    description:
      'A structured learning path designed to certify voice agents in customer communication and de-escalation.',
    assessment: assessment._id,
  });

  // ── Courses (created after track so we can reference track._id) ───────────
  const courses = await Course.insertMany([
    {
      title: 'Voice Fundamentals',
      description: 'Core principles of effective voice communication in a call centre environment.',
      track: track._id,
      sequence_order: 1,
    },
    {
      title: 'De-escalation Techniques',
      description: 'Evidence-based strategies to calm difficult conversations and resolve conflict.',
      track: track._id,
      sequence_order: 2,
    },
    {
      title: 'Client Communication',
      description: 'Professional communication skills for building rapport and trust with clients.',
      track: track._id,
      sequence_order: 3,
    },
  ]);

  // Link courses back to the track
  track.courses = courses.map((c) => c._id);
  await track.save();
  console.log('[SEED] Track created:', track.name);
  console.log('[SEED] Courses created:', courses.map((c) => c.title).join(', '));

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log('\n=== SEED COMPLETE ===');
  console.log('Candidates:');
  console.log(`  Alemu  → _id: ${alemu._id}  (email: ${alemu.email})`);
  console.log(`  Bereket → _id: ${bereket._id}  (email: ${bereket.email})`);
  console.log(`Assessment _id: ${assessment._id}`);
  console.log(`Track      _id: ${track._id}`);
  console.log('Courses:');
  courses.forEach((c) => console.log(`  [${c.sequence_order}] ${c.title} → _id: ${c._id}`));
  console.log(
    '\nTIP: Copy the IDs above and use them in the API calls described in README.md\n'
  );

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('[SEED] Fatal error:', err.message);
  process.exit(1);
});
