const mongoose = require('mongoose');

const STAFF_WORK_TYPES = [
  'social_media',
  'whatsapp',
  'sales',
  'operations',
  'calling',
  'packaging',
  'other'
];
const TASK_STATUSES = ['pending', 'in_progress', 'done'];
const TASK_PRIORITIES = ['urgent', 'high', 'medium', 'low'];

const staffTaskRecordSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'medium' },
    assigneeId: { type: String, required: true, trim: true, index: true },
    workType: { type: String, enum: STAFF_WORK_TYPES, required: true },
    scheduledDate: { type: String, required: true, trim: true, index: true },
    scheduledTime: { type: String, default: '' },
    dueTime: { type: String, default: '' },
    status: { type: String, enum: TASK_STATUSES, default: 'pending' },
    createdById: { type: String, required: true, trim: true },
    storeName: { type: String, lowercase: true, default: 'plantsingarden', index: true },
    assignedChannel: { type: String, default: '' }, // e.g. @plantsingarden or WhatsApp Line 1
    checklist: [
      {
        id: { type: String },
        text: { type: String },
        done: { type: Boolean, default: false }
      }
    ],
    comments: [
      {
        id: { type: String },
        authorId: { type: String },
        authorName: { type: String },
        text: { type: String },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    completedAt: { type: Date }
  },
  {
    timestamps: true,
    collection: 'staff_tasks',
  }
);

staffTaskRecordSchema.methods.toClientJSON = function () {
  return {
    id: this.id,
    title: this.title,
    description: this.description || undefined,
    priority: this.priority || 'medium',
    assigneeId: this.assigneeId,
    workType: this.workType,
    scheduledDate: this.scheduledDate,
    scheduledTime: this.scheduledTime || undefined,
    dueTime: this.dueTime || undefined,
    status: this.status,
    createdById: this.createdById,
    assignedChannel: this.assignedChannel || undefined,
    checklist: Array.isArray(this.checklist) ? this.checklist : [],
    comments: Array.isArray(this.comments) ? this.comments : [],
    completedAt: this.completedAt || undefined,
  };
};

module.exports = mongoose.model('StaffTaskRecord', staffTaskRecordSchema);
