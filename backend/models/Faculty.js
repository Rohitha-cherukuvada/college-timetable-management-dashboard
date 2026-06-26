const mongoose = require('mongoose');

const facultySchema = new mongoose.Schema({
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
  // Phase 3: faculty can teach across departments (home dept stored here)
  // Phase 4: workload limits configured per faculty
  maxPerDay: {
    type: Number,
    default: 4,
    min: 1,
    max: 8
  },
  maxPerWeek: {
    type: Number,
    default: 20,
    min: 1,
    max: 40
  }
}, { timestamps: true });

module.exports = mongoose.model('Faculty', facultySchema);
