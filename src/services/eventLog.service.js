'use strict';
const EventLog = require('../models/EventLog');

/**
 * Append an entry to the event log. Fire-and-forget internally but
 * awaited by callers who care about ordering (e.g., certification).
 */
async function logEvent(candidateId, eventType, metadata = {}) {
  await EventLog.create({ candidate: candidateId, event_type: eventType, metadata });
}

/**
 * Return the full audit timeline for a candidate, most-recent first.
 */
async function getTimeline(candidateId) {
  return EventLog.find({ candidate: candidateId })
    .sort({ created_at: -1 })
    .lean();
}

module.exports = { logEvent, getTimeline };
