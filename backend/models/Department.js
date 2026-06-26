const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    unique: true,   // Phase 2: prevent duplicate department names
    maxlength: 100
  }
}, { timestamps: true });

module.exports = mongoose.model('Department', departmentSchema);
