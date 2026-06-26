const express    = require('express');
const Joi        = require('joi');
const mongoose   = require('mongoose');
const router     = express.Router();
const verifyAdmin = require('../middleware/auth.middleware');

const Department = require('../models/Department');
const Faculty    = require('../models/Faculty');
const Subject    = require('../models/Subject');
const Section    = require('../models/Section');
const Timetable  = require('../models/Timetable');

// ── Validation schema ──────────────────────────────────────────────
const deptSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required()
});

function isValidId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// GET all departments
router.get('/', verifyAdmin, async (req, res, next) => {
  try {
    const departments = await Department.find().sort({ name: 1 });
    res.json(departments);
  } catch (err) { next(err); }
});

// POST create department
router.post('/', verifyAdmin, async (req, res, next) => {
  try {
    const { error, value } = deptSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const department = await Department.create({ name: value.name });
    res.status(201).json(department);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Department name already exists' });
    next(err);
  }
});

// PUT update department
router.put('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });

    const { error, value } = deptSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const updated = await Department.findByIdAndUpdate(
      req.params.id, { name: value.name }, { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Department not found' });
    res.json(updated);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Department name already exists' });
    next(err);
  }
});

// DELETE department — cascades to sections, faculties, subjects, timetables
router.delete('/:id', verifyAdmin, async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Invalid ID' });
    const deptId = req.params.id;

    const relatedSections = await Section.find({ deptId });
    const sectionIds = relatedSections.map(s => s._id);

    await Timetable.deleteMany({ sectionId: { $in: sectionIds } });
    await Subject.deleteMany({ deptId });
    await Faculty.deleteMany({ deptId });
    await Section.deleteMany({ deptId });
    await Department.findByIdAndDelete(deptId);

    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
