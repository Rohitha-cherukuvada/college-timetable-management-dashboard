const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  deptId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    required: true
  }
}, { timestamps: true });

// Unique section name per department
sectionSchema.index({ name: 1, deptId: 1 }, { unique: true });

module.exports = mongoose.model('Section', sectionSchema);
