const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  deptId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    required: true
  },
  facId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Faculty',
    default: null
  },
  // Phase 4: lab subjects span 3 consecutive periods
  isLab: {
    type: Boolean,
    default: false
  },
  // Phase 4: how many periods per week this subject needs (used by auto-generator)
  periodsPerWeek: {
    type: Number,
    default: 4,
    min: 1,
    max: 20
  }
}, { timestamps: true });

module.exports = mongoose.model('Subject', subjectSchema);
